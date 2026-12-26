import { evaluarConstante } from "../algebra/evaluador";
import { separarEstilosLinea } from "../engine/parsing/estiloLinea";
import { redondearCoordenada } from "../geometria/lector";
import { leerTerna } from "./combinacion";
import { separarCondiciones } from "./condiciones";
import { NOMBRES_EJE, type Caja, type Eje, type Escena3D, type Objeto3D, type Vec3 } from "./contratos";
import { planoDe } from "./cortes";
import { leerEscena3D } from "./lectura";
import { alturaDe, conNivel, nivel } from "./niveles";
import { bajarPorEje, contactos, ejeEmpinado } from "./tangencia";
import { escalar, finito, norma, punto, restar, sumar } from "./vectores";

/** Un trozo de la línea y lo que mide un número escrito ahí. */
interface Hueco { readonly ini: number; readonly fin: number; readonly n: number }
/** `orden`: cuál de las ternas de la línea es. */
interface AsaComun { readonly linea: number; readonly orden: number; readonly nombre: string | null; readonly en: Vec3 }
export type Asa =
  /** Un punto, el extremo de un vector o el sitio de un contacto; `null` en las coordenadas que no se pueden mover. */
  | AsaComun & { readonly clase: "punto"; readonly huecos: readonly (Hueco | null)[] }
  /** `enEspacio`: el punto se escribe con sus tres coordenadas y al moverlo hay que buscarlo otra vez en la superficie. */
  | AsaComun & { readonly clase: "contacto"; readonly huecos: readonly (Hueco | null)[]; readonly enEspacio: Superficie | null }
  /** Un plano que se desliza por su normal: solo cambia el número que hay a un lado de su ecuación. */
  | AsaComun & { readonly clase: "plano"; readonly ecuacion: string; readonly hueco: Hueco; readonly normal: Vec3 };

interface Superficie { readonly escena: Escena3D; readonly indice: number; readonly caja: Caja }

const FLECHA = /\\(?:to|rightarrow)(?![a-zA-Z])|->|→/g;
const CONTACTO = /^\s*(?:tangent|normal|gradient)\s*:\s*/;
const NOMBRE = /(?:\\vec\s*\{?\s*)?([a-zA-Z](?:_?\{?\w+\}?)?)\s*\}?\s*=\s*$/;

/** El número escrito entre `ini` y `fin`; `null` si no lo es o si lo mueve un parámetro. */
function huecoEn(linea: string, ini: number, fin: number, poner: (s: string) => string): Hueco | null {
  const cruda = linea.slice(ini, fin), escrito = cruda.trim(), n = escrito && poner(escrito) === escrito ? evaluarConstante(escrito) : null;
  const desde = ini + cruda.length - cruda.trimStart().length;
  return n !== null && Number.isFinite(n) ? { ini: desde, fin: desde + escrito.length, n } : null;
}
/** Los trozos de `linea` entre `ini` y `fin` que separan las comas de fuera. */
function partes(linea: string, ini: number, fin: number): [number, number][] {
  const r: [number, number][] = [];
  let prof = 0, desde = ini;
  for (let i = ini; i < fin; i++) {
    if ("([{".includes(linea[i])) prof++;
    else if (")]}".includes(linea[i])) prof--;
    else if (linea[i] === "," && prof === 0) { r.push([desde, i]); desde = i + 1; }
  }
  return [...r, [desde, fin]];
}

function deTerna(linea: string, ini: number, fin: number, poner: (s: string) => string): { en: Vec3; huecos: (Hueco | null)[] } | null {
  const texto = linea.slice(ini, fin), terna = leerTerna(poner(texto)), en = terna?.map((c) => evaluarConstante(c));
  if (!en?.every((v): v is number => v !== null && Number.isFinite(v))) return null;
  const abre = ini + texto.indexOf("("), cierra = linea.lastIndexOf(")", fin - 1), derecha = /\\right\s*$/.exec(linea.slice(abre, cierra));
  return { en: [en[0], en[1], en[2]], huecos: partes(linea, abre + 1, derecha ? abre + derecha.index : cierra).map(([a, b]) => huecoEn(linea, a, b, poner)) };
}

function asasDeTernas(cruda: string, expr: string, base: number, linea: number, poner: (s: string) => string): Asa[] {
  const igual = expr.lastIndexOf("="), ini = base + igual + 1, fin = base + expr.length, nombre = igual < 0 ? null : NOMBRE.exec(expr.slice(0, igual + 1))?.[1] ?? null;
  const flechas = [...cruda.slice(ini, fin).matchAll(FLECHA)];
  if (flechas.length > 1) return [];
  const trozos = flechas.length ? [[ini, ini + flechas[0].index!], [ini + flechas[0].index! + flechas[0][0].length, fin]] : [[ini, fin]];
  return trozos.flatMap(([a, b], orden): Asa[] => {
    const t = deTerna(cruda, a, b, poner);
    return t && t.huecos.some(Boolean) ? [{ clase: "punto", linea, orden, nombre, ...t }] : [];
  });
}

function asaDePlano(cruda: string, expr: string, base: number, linea: number, caja: Caja, poner: (s: string) => string): Asa[] {
  const igual = expr.indexOf("=");
  if (igual < 0 || expr.lastIndexOf("=") !== igual) return [];
  const derecha = huecoEn(cruda, base + igual + 1, base + expr.length, poner), hueco = derecha ?? huecoEn(cruda, base, base + igual, poner);
  const [objeto, otro] = hueco ? leerEscena3D(cruda, poner).objetos : [], plano = objeto && !otro ? planoDe(objeto) : null;
  if (!hueco || !plano || objeto.tipo === "implicita" && objeto.plano) return [];
  // Con el número a la izquierda, la ecuación leída es `número − resto`.
  const normal = objeto.tipo === "implicita" && !derecha ? escalar(plano.n, -1) : plano.n;
  const en = esquinaDe(plano, caja);
  return en ? [{ clase: "plano", linea, orden: 0, nombre: null, ecuacion: expr.trim(), en, normal, hueco }] : [];
}
/** El punto del plano en la arista de la caja con x, y, z más altas: siempre el mismo al girar. */
function esquinaDe({ n, k }: { n: Vec3; k: number }, caja: Caja): Vec3 | null {
  let mejor: Vec3 | null = null, valor = -Infinity;
  for (const e of [0, 1, 2]) for (const s of [0, 1, 2, 3]) {
    const p: [number, number, number] = [0, 0, 0], otros = [0, 1, 2].filter((i) => i !== e);
    otros.forEach((i, j) => { p[i] = caja[i][s >> j & 1]; });
    p[e] = (k - otros.reduce((r, i) => r + n[i] * p[i], 0)) / n[e];
    const lado = caja[e][1] - caja[e][0];
    if (!Number.isFinite(p[e]) || p[e] < caja[e][0] - 1e-9 * lado || p[e] > caja[e][1] + 1e-9 * lado) continue;
    const v = p.reduce((r, x, i) => r + [1, 1.1, 1.2][i] * (x - caja[i][0]) / (caja[i][1] - caja[i][0]), 0);
    if (v > valor + 1e-9) { valor = v; mejor = [p[0], p[1], p[2]]; }
  }
  return mejor;
}

/** Lo que se puede agarrar en la figura, con el trozo de la nota que cambia al moverlo. */
export function asasDe(source: string, escena: Escena3D, caja: Caja, poner: (s: string) => string): Asa[] {
  const asas: Asa[] = [];
  source.split("\n").forEach((cruda, linea) => {
    const limpia = separarEstilosLinea(cruda).source, contacto = CONTACTO.exec(limpia);
    if (contacto) {
      const dentro = /^\((.*)\)\s*$/.exec(limpia.slice(contacto[0].length)), ini = contacto[0].length + (dentro ? 1 : 0);
      const trozos = partes(limpia, ini, dentro ? ini + dentro[1].length : limpia.length), sitio = trozos.slice(0, /^\s*gradient/.test(limpia) ? 2 : 3);
      const escrito = sitio.map(([i, f]) => poner(limpia.slice(i, f)).trim()), en = escrito.map((v) => evaluarConstante(v)), huecos = sitio.map((s) => huecoEn(limpia, ...s, poner));
      if (en.length < 2 || !en.every((v): v is number => v !== null) || !(en.length === 3 ? huecos.every(Boolean) : huecos.some(Boolean))) return;
      const c = contactos(escena.objetos, { en, escrito, estilo: null }, caja), enEspacio = c && en.length === 3 ? { escena, indice: c.indice, caja } : null;
      asas.push(...(c?.puntos ?? []).slice(0, 1).map((p): Asa => ({ clase: "contacto", linea, orden: 0, nombre: null, en: p, huecos, enEspacio })));
      return;
    }
    const { expr } = separarCondiciones(limpia), base = cruda.indexOf(expr);
    if (!expr || base < 0) return;
    const ternas = asasDeTernas(cruda, expr, base, linea, poner);
    asas.push(...(ternas.length ? ternas : asaDePlano(cruda, expr, base, linea, caja, poner)));
  });
  return asas;
}

/** La misma asa después de moverla: su línea y su lugar en ella no cambian. */
export const mismaAsa = (a: Asa, b: Asa): boolean => a.linea === b.linea && a.clase === b.clase && a.orden === b.orden;

/** Por dónde se puede llevar: los ejes de las coordenadas libres. */
export const ejesLibres = (a: Asa): Eje[] => a.clase === "plano" ? [] : ([0, 1, 2] as const).filter((e) => a.huecos[e]);

const tocaA = ({ escena, indice, caja }: Superficie, escrito: readonly string[]): boolean => {
  const c = contactos(escena.objetos, { en: escrito.map(Number), escrito, estilo: null }, caja);
  return c?.indice === indice && c.puntos.length > 0;
};
/** Las tres coordenadas de un punto de la superficie cercano: dos redondeadas y la otra con las cifras que hacen falta para dar con él. */
function escribirEnSuperficie(s: Superficie, en: Vec3, porPixel: Vec3, quieto: Eje | null = null): string[] | null {
  const objeto = s.escena.objetos[s.indice];
  if (!conNivel(objeto)) return null;
  const F = nivel(objeto), libre = ejeEmpinado(F, en, (e) => e !== quieto), lejos = Math.max(...s.caja.map(([a, b]) => b - a)) / 4;
  for (const fino of libre === null ? [] : [1, 0.1, 0.01]) {
    const base = en.map((v, e) => e === libre ? v : Number(redondearCoordenada(v, porPixel[e] * fino))) as unknown as Vec3, q = bajarPorEje(F, base, libre!, lejos);
    if (!q) continue;
    const corto = String(Number(q[libre!].toFixed(6))), exacto = Math.abs(Number(corto) - q[libre!]) < 1e-9 && corto.length < 7;
    const cifras = Math.max(3, 1 - Math.floor(Math.log10(porPixel[libre!]))), escrito = q.map((v, e) => e !== libre ? String(v) : exacto ? corto : v.toFixed(cifras));
    if (norma(restar(q, en)) < lejos && tocaA(s, escrito)) return escrito;
  }
  return null;
}

/**
 * La nota con el asa llevada a `destino`; `porPixel` es lo que mide un píxel en cada eje y decide cuánto se redondea.
 * `por`: el eje por el que se pide moverla, cuando es uno solo.
 */
export function moverAsa(source: string, asa: Asa, destino: Vec3, porPixel: Vec3, por: Eje | null = null): string {
  const cambios: { hueco: Hueco; texto: string }[] = [];
  const poner = (hueco: Hueco, v: number, px: number): void => {
    if (Math.abs(v - hueco.n) > 1e-9 * (1 + Math.abs(hueco.n))) cambios.push({ hueco, texto: redondearCoordenada(v, px) });
  };
  if (asa.clase === "plano") poner(asa.hueco, asa.hueco.n + punto(asa.normal, restar(destino, asa.en)), Math.max(...asa.normal.map((n, e) => Math.abs(n) * porPixel[e])));
  else if (asa.clase === "contacto" && asa.enEspacio) escribirEnSuperficie(asa.enEspacio, destino, porPixel, por)?.forEach((texto, e) => {
    const hueco = asa.huecos[e]!;
    if (Number(texto) !== hueco.n) cambios.push({ hueco, texto });
  });
  else for (const e of ejesLibres(asa)) poner(asa.huecos[e]!, destino[e], porPixel[e]);
  const lineas = source.split("\n");
  for (const { hueco, texto } of cambios.sort((a, b) => b.hueco.ini - a.hueco.ini)) lineas[asa.linea] = lineas[asa.linea].slice(0, hueco.ini) + texto + lineas[asa.linea].slice(hueco.fin);
  return lineas.join("\n");
}

/** Dónde queda un punto de la figura, en la recta `p + s·d` más cercana al rayo; `null` si se mira a lo largo de ella. */
export function enRecta(p: Vec3, d: Vec3, origen: Vec3, dir: Vec3): Vec3 | null {
  const w = restar(p, origen), dd = punto(d, d), dr = punto(d, dir), rr = punto(dir, dir), det = dd * rr - dr * dr;
  return det < 4e-3 * dd * rr ? null : sumar(p, escalar(d, (dr * punto(dir, w) - rr * punto(d, w)) / det));
}
export function enPlano(p: Vec3, e: Eje, origen: Vec3, dir: Vec3): Vec3 | null {
  const k = (p[e] - origen[e]) / dir[e], q = sumar(origen, escalar(dir, k));
  return k > 0 && finito(q) ? [0, 1, 2].map((i) => i === e ? p[e] : q[i]) as unknown as Vec3 : null;
}

const igualLinea = (a: string, b: string): boolean => separarEstilosLinea(a).source.replace(/\s/g, "") === b.replace(/\s/g, "");
export const estaEscrita = (source: string, linea: string): boolean => source.split(/\r?\n/).some((l) => igualLinea(l, linea));
/** Añade la línea al final o la quita si ya está. */
export const alternarLinea = (source: string, linea: string): string => estaEscrita(source, linea)
  ? source.split(/\r?\n/).filter((l) => !igualLinea(l, linea)).join("\n") : `${source.replace(/\s+$/, "")}\n${linea}`;

export interface Peticiones { readonly tangente: string | null; readonly gradiente: string | null; readonly cortes: readonly string[] }
export function peticionesEn(escena: Escena3D, objeto: Objeto3D, en: Vec3, porPixel: Vec3, caja: Caja): Peticiones {
  const redondo = en.map((v, e) => redondearCoordenada(v, porPixel[e])), cortes = NOMBRES_EJE.map((n, e) => `${n} = ${redondo[e]}`);
  if (!conNivel(objeto)) return { tangente: null, gradiente: null, cortes };
  const superficie = { escena, indice: escena.objetos.indexOf(objeto), caja };
  if (objeto.tipo === "superficie" && objeto.eje === 2) {
    const sitio = redondo.slice(0, 2), h = alturaDe(objeto)(Number(sitio[0]), Number(sitio[1]));
    const primera = escena.objetos.find((o) => o.tipo === "superficie" && o.eje === 2) === objeto, dicho = Number.isFinite(h) && tocaA(superficie, sitio) ? sitio.join(", ") : null;
    return { tangente: dicho, gradiente: primera && !planoDe(objeto) ? dicho : null, cortes };
  }
  return { tangente: escribirEnSuperficie(superficie, en, porPixel)?.join(", ") ?? null, gradiente: null, cortes };
}
