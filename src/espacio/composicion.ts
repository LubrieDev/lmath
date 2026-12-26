import type { EstiloLinea } from "../engine/parsing/estiloLinea";
import { esPlano } from "./analisis";
import { generatrices } from "./barridos";
import { CAJA_CAMPO, contorno, mallarCampo, triedroDe } from "./campos";
import { compilar3D, variablesDe, type Funcion3 } from "./compilar";
import { NOMBRES_EJE, type Caja, type Componentes, type Eje, type Escena3D, type Malla, type Objeto3D, type Rango, type Vec3 } from "./contratos";
import { cortarLaminas, cruceDeRectas, masCorto, paresMedidos, perforar, planoDe, puntoComun, tramoVisible, type Lamina } from "./cortes";
import { zonaDeInteres } from "./interes";
import { completar, DIVISIONES_PARAMETRICA, EJES_DE, mallaExplicita, mallaImplicita, mallaParametrica, mallarExplicita, mallarImplicita, mallarParametrica, situar, tramosDeCurva } from "./mallas";
import { alturaDe, funcionDe, type Superficie } from "./niveles";
import { condicionesDe, cumple, limitar, limitarTramos, tramoEnCaja } from "./recorte";
import { extensionDeRegion, fronterasDe, mallarRegion } from "./region";
import { extremosDeCuerpo, mallarCuerpo } from "./solidos";
import { gradiente, tangencias } from "./tangencia";
import { bordeDeMalla, nivelesDeMalla } from "./trazos";
import { norma, escalar, finito, sumar } from "./vectores";

export interface Nivel { readonly z: number; readonly tramos: Float32Array }
interface PiezaComun { readonly objeto: Objeto3D | null; readonly color: number; readonly estilo: EstiloLinea | null; readonly recorte: Caja; /** Sale de varios objetos: va en tinta y no en el color de ninguno. */ readonly tinta?: true }
export type Pieza3D =
  /** `lineas`: ejes cuya malla se dibuja encima, o `uv` si la marcan sus parámetros. */
  | PiezaComun & { readonly clase: "superficie"; readonly malla: Malla; readonly lineas: readonly Eje[] | "uv"; readonly tenue?: true; /** Se deja ver lo que hay detrás: es un cuerpo, no una lámina. */ readonly solida?: true;
    readonly borde: Float32Array; readonly niveles: readonly Nivel[] }
  | PiezaComun & { readonly clase: "curva"; readonly tramos: Float32Array; readonly nombre: string | null }
  | PiezaComun & { readonly clase: "punto"; readonly en: Vec3; readonly nombre: string | null }
  | PiezaComun & { readonly clase: "vector"; readonly desde: Vec3; readonly hasta: Vec3; readonly nombre: string | null };

const SEMILADO = 5;
export const SIN_RECORTE: Caja = [[-Infinity, Infinity], [-Infinity, Infinity], [-Infinity, Infinity]];

export function trayectoria(componentes: Componentes, parametros: readonly string[]): (u: number, v?: number) => Vec3 {
  const [x, y, z] = componentes.map((c) => compilar3D(c, parametros)!);
  return (u, v = 0) => [x(u, v, 0), y(u, v, 0), z(u, v, 0)];
}

const cortar = (a: Rango, b: Rango): Rango => [Math.max(a[0], b[0]), Math.min(a[1], b[1])];
const cortarCaja = (a: Caja, b: Caja): Caja => [cortar(a[0], b[0]), cortar(a[1], b[1]), cortar(a[2], b[2])];
const vacia = (c: Caja): boolean => c.some(([a, b]) => !(a < b));

class Extension {
  readonly ejes: ([number, number] | null)[] = [null, null, null];
  eje(e: number, ...vs: number[]): void {
    for (const v of vs) {
      if (!Number.isFinite(v)) continue;
      const r = this.ejes[e];
      if (r) { r[0] = Math.min(r[0], v); r[1] = Math.max(r[1], v); } else this.ejes[e] = [v, v];
    }
  }
  punto(p: Vec3): void { if (finito(p)) p.forEach((v, e) => this.eje(e, v)); }
  malla({ posiciones: p, indices }: Malla): void { for (const i of indices) for (let e = 0; e < 3; e++) this.eje(e, p[3 * i + e]); }
}

/** El intervalo de alturas que importa: una espiga junto a un polo no decide la escala. */
function alturasUtiles(valores: number[]): Rango | null {
  const v = valores.filter(Number.isFinite).sort((a, b) => a - b);
  if (v.length === 0) return null;
  const q = (p: number): number => v[Math.round(p * (v.length - 1))];
  const min = v[0], max = v[v.length - 1], bajo = q(0.04), alto = q(0.96), util = alto - bajo;
  if (!(max - min > 6 * util) || util === 0) return [min, max];
  return [min < bajo - 1.5 * util ? Math.min(q(0.08), bajo + 0.5 * util) : min, max > alto + 1.5 * util ? Math.max(q(0.92), alto - 0.5 * util) : max];
}

type Parametrica = Extract<Objeto3D, { tipo: "parametrica" }>;
/** Los rangos que no acaban, cerrados con lo que cabe en la caja. */
export function rangosEnCaja({ parametros, rangos }: Parametrica, caja: Caja): readonly [Rango, Rango] {
  const lejos = (ejes: readonly Eje[]): number => Math.hypot(...ejes.map((e) => Math.max(Math.abs(caja[e][0]), Math.abs(caja[e][1]))));
  const [a, b] = rangos.map((r, i): Rango => {
    if (r.every(Number.isFinite)) return r;
    const e = (NOMBRES_EJE as readonly string[]).indexOf(parametros[i]), tope = lejos(parametros[i] === "r" ? [0, 1] : [0, 1, 2]);
    return cortar(r, e >= 0 ? caja[e] : [-tope, tope]);
  });
  return [a, b];
}

/** Entre qué alturas anda la superficie en la parte que se queda, con holgura para el borde. */
function alturasDonde(f: (a: number, b: number) => number, queda: (a: number, b: number, h: number) => boolean, ra: Rango, rb: Rango): Rango {
  const N = 90;
  let min = Infinity, max = -Infinity;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const a = ra[0] + (ra[1] - ra[0]) * i / N, b = rb[0] + (rb[1] - rb[0]) * j / N, h = f(a, b);
    if (Number.isFinite(h) && queda(a, b, h)) { min = Math.min(min, h); max = Math.max(max, h); }
  }
  const aire = 0.3 * (max - min) || 1;
  return min <= max ? [min - aire, max + aire] : [-1, 1];
}

function extenderImplicita(ext: Extension, acotadas: Extension, sinFin: Extension, f: Funcion3, gs: readonly Funcion3[], recorte: Caja, fijos: readonly (Rango | null)[]): void {
  for (const h of [SEMILADO, 4 * SEMILADO, SEMILADO / 10]) {
    const lado: Rango = [-h, h];
    const caja = cortarCaja([fijos[0] ?? lado, fijos[1] ?? lado, fijos[2] ?? lado], recorte);
    if (vacia(caja)) continue;
    const malla = limitar(mallaImplicita(f, caja, 26), gs, caja, 0.4);
    if (malla.indices.length === 0) continue;
    const suya = new Extension();
    suya.malla(malla);
    suya.ejes.forEach((r, e) => {
      if (!r) return;
      const seSale = !fijos[e] && (r[0] <= -h * 0.999 || r[1] >= h * 0.999);
      for (const destino of seSale ? [sinFin] : [ext, acotadas]) destino.eje(e, ...r);
    });
    return;
  }
}

export function pasoBonito(largo: number, cuantos = 5): number {
  const bruto = largo / cuantos, base = 10 ** Math.floor(Math.log10(bruto)), k = bruto / base;
  return base * (k < 1.5 ? 1 : k < 3.5 ? 2 : k < 7.5 ? 5 : 10);
}

/** Lo que conviene ver de los cortes que salen de una cuenta, si no aleja demasiado la vista. */
function puntosDeCorte(escena: Escena3D): Vec3[] {
  const { objetos } = escena, rectas = objetos.flatMap((o) => o.tipo === "recta" ? [o] : []), cerca = (p: Vec3 | null): p is Vec3 => p !== null && norma(p) <= 4 * SEMILADO;
  const comunes = escena.aspecto.has("intersections") ? [puntoComun(objetos.flatMap((o) => planoDe(o) ?? [])), ...rectas.flatMap((a, i) => rectas.slice(i + 1).map((b) => cruceDeRectas(a, b)))] : [];
  const pies = paresMedidos(escena).flatMap(([a, b]) => masCorto(objetos[a], objetos[b]) ?? []);
  return [...comunes.filter(cerca), ...(escena.distancias.length ? pies : pies.filter(cerca))];
}

/** Lo que ha de medir cada lado frente al mayor para que `encajar` respete las proporciones. */
const LADO_MINIMO = { suelo: 0.32, alto: 0.78 };
/** La caja de la vista: lo que fije el encabezado y, en lo demás, lo que ocupa el dibujo. */
const ALREDEDOR = 1.5;
type Tramo2 = ReturnType<typeof contorno>[number];
/** Los puntos de `g = 0` donde f deja de subir o bajar al recorrerla: allí los dos gradientes van en la misma dirección. */
function criticosLigados(f: (x: number, y: number) => number, g: (x: number, y: number) => number, tramos: readonly Tramo2[]): (readonly [number, number])[] {
  const cruce = ([x, y]: readonly [number, number]): number => { const [a, b] = gradiente(f, [x, y, 0]), [c, d] = gradiente(g, [x, y, 0]); return (a * d - b * c) / ((Math.hypot(a, b) || 1) * (Math.hypot(c, d) || 1)); };
  const vistos: (readonly [number, number])[] = [];
  for (const [a, b] of tramos) {
    const [p, q] = [cruce(a), cruce(b)], largo = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!(p * q <= 0 || Math.min(Math.abs(p), Math.abs(q)) < 1e-7) || Math.max(Math.abs(p), Math.abs(q)) < 1e-6 || Math.abs(p - q) > 1) continue;
    const t = p / (p - q), en = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])] as const;
    if (vistos.every((v) => Math.hypot(v[0] - en[0], v[1] - en[1]) > 3 * largo)) vistos.push(en);
  }
  return vistos;
}
/** Dónde mirar una superficie de la que se piden derivadas: junto a sus puntos o alrededor de la curva que la ata, no donde sea más alta. */
function zonaDeDerivadas(escena: Escena3D, natural: number | null): readonly [Rango, Rango] | null {
  if (natural !== null && !escena.ligaduras.length && escena.gradientes.every(({ en }) => en.every((v) => Math.abs(v) < natural))) return null;
  const suelo = escena.objetos.find(esAltura), alta = suelo && alturaDe(suelo);
  const ejes: [Rango | null, Rango | null] = [null, null], meter = (e: number, a: number, b: number): void => { const r = ejes[e]; ejes[e] = r ? [Math.min(r[0], a), Math.max(r[1], b)] : [a, b]; };
  for (const { en } of escena.gradientes) en.forEach((v, e) => meter(e, v - ALREDEDOR, v + ALREDEDOR));
  for (const { expr } of escena.ligaduras) {
    const g = funcionDe(expr), f = (x: number, y: number): number => g(x, y, 0);
    const mirado = [SEMILADO, 4 * SEMILADO, 20 * SEMILADO].map((h) => ({ h, lados: contorno(f, [[-h, h], [-h, h], [0, 1]], 90) })).find((c) => c.lados.length);
    if (!mirado) continue;
    const { h, lados } = mirado, abierta = lados.some((l) => l.some((p) => Math.max(Math.abs(p[0]), Math.abs(p[1])) > h * (1 - 1e-9)));
    const centros = abierta && alta ? criticosLigados(alta, f, lados) : [];
    if (centros.length) { centros.forEach((p) => p.forEach((v, e) => meter(e, v - ALREDEDOR, v + ALREDEDOR))); continue; }
    [0, 1].forEach((e) => { const vs = lados.flatMap((l) => l.map((p) => p[e])), [a, b] = [Math.min(...vs), Math.max(...vs)], aire = Math.max(0.12 * (b - a), 0.05 * Math.abs(a)); meter(e, a - aire, b + aire); });
  }
  return ejes[0] && ejes[1] ? [ejes[0], ejes[1]] : null;
}
export function calcularCaja(escena: Escena3D, limites: readonly (Rango | null)[] | null): Caja {
  const fijos = limites ?? [null, null, null], ext = new Extension(), acotadas = new Extension(), sinFin = new Extension();
  const trazar = (r: (t: number) => Vec3, [a, b]: Rango, n: number): void => {
    for (let i = 0; i <= n; i++) ext.punto(r(a + (b - a) * i / n));
  };
  const intereses = new Map(escena.objetos.map((o) => [o, o.tipo === "superficie" && !EJES_DE[o.eje].some((e) => fijos[e])
    ? zonaDeInteres(alturaDe(o), SEMILADO) : null] as const));
  const semilados = [...intereses.values()].flatMap((z) => z ? [z.semilado] : []);
  const semilado = semilados.length ? Math.max(...semilados) : SEMILADO;
  const cerca = zonaDeDerivadas(escena, semilados.length ? semilado : null);
  const cubo = (h: number): Caja => [fijos[0] ?? [-h, h], fijos[1] ?? [-h, h], fijos[2] ?? [-h, h]];
  const fronteras = fronterasDe(escena.objetos), region = fronteras.length ? extensionDeRegion(fronteras, SEMILADO, fijos) : null;
  region?.forEach((r, e) => { if (r) ext.eje(e, ...r); });
  for (const o of escena.objetos) {
    const gs = condicionesDe(o);
    if (o.tipo === "punto") ext.punto(o.en);
    else if (o.tipo === "vector") { ext.punto(o.desde); ext.punto(o.hasta); }
    else if (o.tipo === "recta") for (const s of o.extremos ? [Math.max(o.tramo[0], -0.35), Math.min(o.tramo[1], 1.35)] : [Math.max(o.tramo[0], -1), 0, Math.min(o.tramo[1], 1)]) ext.punto(sumar(o.en, escalar(o.direccion, s)));
    else if (o.tipo === "cuerpo") extremosDeCuerpo(o.cuerpo).forEach((p) => ext.punto(p));
    else if (o.tipo === "region") continue;
    else if (o.tipo === "campo") { if (escena.objetos.every((q) => q.tipo === "campo")) CAJA_CAMPO.forEach((r, e) => ext.eje(e, ...cortar(r, o.recorte[e]))); }
    else if (o.tipo === "curva") {
      const r = trayectoria(o.componentes, [o.parametro]);
      trazar((t) => { const p = r(t); return cumple(gs, p) ? p : [NaN, NaN, NaN]; }, o.rango, 400);
    } else if (o.tipo === "parametrica") {
      const r = trayectoria(o.componentes, o.parametros), [ru, rv] = rangosEnCaja(o, cubo(SEMILADO)), malla = new Extension();
      malla.malla(limitar(mallaParametrica(r, ru, rv, 32), gs, cubo(SEMILADO), 0.4));
      // Un cilindro que no acaba no decide su altura: la toma de su ancho.
      const suelta = (e: number): boolean => o.parametros.some((p, i) => p === NOMBRES_EJE[e] && o.componentes[e] === p && !o.rangos[i].every(Number.isFinite)
        && !o.componentes.some((c, k) => k !== e && variablesDe(c)?.has(p)));
      malla.ejes.forEach((visto, e) => { if (visto && !suelta(e)) ext.eje(e, ...visto); });
    } else if (o.tipo === "implicita") extenderImplicita(ext, acotadas, sinFin, funcionDe(o.expr), gs, o.recorte, fijos);
    else {
      const f = alturaDe(o), [ea, eb] = EJES_DE[o.eje], N = 60, valores: number[] = [];
      const [ra, rb] = [ea, eb].map((e) => cortar(fijos[e] ?? (o.eje === 2 ? cerca?.[e as 0 | 1] : null) ?? [-semilado, semilado], o.recorte[e]));
      if (!(ra[0] < ra[1] && rb[0] < rb[1])) continue;
      if (gs.length) {
        const alto = cortar(o.recorte[o.eje], fijos[o.eje] ?? alturasDonde(f, (a, b, h) => cumple(gs, situar(o.eje, a, b, h)), ra, rb)), malla = mallaExplicita(f, o.eje, ra, rb, alto, 64);
        const cajon = [ra, rb, alto].reduce<Rango[]>((c, r, i) => { c[[ea, eb, o.eje][i]] = r; return c; }, []) as unknown as Caja;
        const cortada = limitar(malla, gs, cajon, 0.4);
        if (cortada.indices.length) { ext.malla(cortada); continue; }
      }
      for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
        const a = ra[0] + (ra[1] - ra[0]) * i / N, b = rb[0] + (rb[1] - rb[0]) * j / N, h = f(a, b);
        if (!Number.isFinite(h)) continue;
        ext.eje(ea, a); ext.eje(eb, b);
        // Las esquinas del cuadrado quedan más lejos que sus lados y aplastarían la parte central.
        if (!semilados.length || Math.hypot(a, b) <= semilado * 1.001) valores.push(h);
      }
      const util = alturasUtiles(valores), interes = intereses.get(o)?.alturas;
      if (util) ext.eje(o.eje, ...cortar(interes ? cortar(util, interes) : util, o.recorte[o.eje]));
    }
  }
  sinFin.ejes.forEach((r, e) => {
    const corta = acotadas.ejes[e], aire = corta ? 0.25 * (corta[1] - corta[0]) : 0;
    if (r) ext.eje(e, ...(corta ? cortar(r, [corta[0] - aire, corta[1] + aire]) : r));
  });
  for (const { en } of escena.tangentes) en.forEach((v, e) => ext.eje(e, v));
  if (cerca) {
    cerca.forEach((r, e) => ext.eje(e, ...r));
    const suelo = escena.objetos.find(esAltura), alta = suelo && alturaDe(suelo);
    if (alta) for (const g of escena.ligaduras.map(({ expr }) => funcionDe(expr))) contorno((x, y) => g(x, y, 0), [...cerca, [0, 1]], 48).forEach(([[x, y]]) => ext.punto([x, y, alta(x, y)]));
  }
  puntosDeCorte(escena).forEach((p) => ext.punto(p));
  const largos = ext.ejes.map((r, e) => fijos[e] ? fijos[e]![1] - fijos[e]![0] : r ? r[1] - r[0] : 0);
  const mayor = Math.max(...largos) || 2, conCuerpo = !limites && (acotadas.ejes.every(Boolean) || escena.objetos.some((o) => o.tipo === "cuerpo"));
  return ext.ejes.map((visto, e): Rango => {
    if (fijos[e]) return fijos[e]!;
    let [a, b] = visto ?? [-mayor / 2, mayor / 2];
    // Un eje sin apenas recorrido (un plano, un punto) recibe volumen; si no, no habría caja.
    if (b - a < 1e-6 * mayor) { a -= 0.2 * mayor; b += 0.2 * mayor; }
    // Un cuerpo se enseña con su forma: un lado mucho menor que los otros los deformaría.
    const minimo = conCuerpo ? Math.max(LADO_MINIMO.suelo * mayor, e < 2 ? LADO_MINIMO.alto * largos[2] : 0) : 0;
    if (b - a < minimo) { const falta = (minimo - b + a) / 2; a -= falta; b += falta; }
    // El origen entra si queda cerca: sin él un vector no se ve salir de ningún sitio.
    if (a > 0 && a < b - a) a = 0;
    if (b < 0 && -b < b - a) b = 0;
    const paso = pasoBonito(b - a) / 2, holgura = 1e-3 * paso;
    const redondo = (v: number): number => Number(v.toPrecision(12));
    return [redondo(Math.floor((a + holgura + 0.02 * paso) / paso) * paso), redondo(Math.ceil((b - holgura - 0.02 * paso) / paso) * paso)];
  }) as unknown as Caja;
}

/** Medio lado del plano tangente, en partes de la caja, y largo de su normal en el espacio normalizado. */
const MEDIO_PLANO = 0.22, LARGO_NORMAL = 0.42;
const CURVAS_DE_NIVEL = 9;
/** Las curvas de nivel delatan antes que la sombra los triángulos grandes. */
const FINURA_NIVELES = 3;

function alturasDeNivel(escena: Escena3D, [, , [a, b]]: Caja): number[] {
  if (!escena.aspecto.has("contours") && !escena.aspecto.has("floor")) return [];
  const paso = pasoBonito(b - a, CURVAS_DE_NIVEL), alturas: number[] = [];
  for (let k = Math.floor(a / paso) + 1; k * paso < b - 1e-6 * paso; k++) alturas.push(k * paso);
  return alturas;
}

const esAltura = (o: Objeto3D): o is Superficie => o.tipo === "superficie" && o.eje === 2;
export function* componerPiezas(escena: Escena3D, caja: Caja, rapido: boolean): Generator<void, Pieza3D[]> {
  const piezas: Pieza3D[] = [];
  const n = rapido ? 64 : 256, nParametrica = rapido ? 64 : 128, nImplicita = rapido ? 28 : 48;
  const alturas = alturasDeNivel(escena, caja), finura = (rapido ? 0.5 : 1) * (alturas.length ? FINURA_NIVELES : 1);
  const vestir = (malla: Malla, recorte: Caja, conNiveles = true) => ({
    malla, borde: bordeDeMalla(malla, cortarCaja(caja, recorte)),
    niveles: conNiveles ? nivelesDeMalla(malla, 2, alturas).map((tramos, k): Nivel => ({ z: alturas[k], tramos })).filter((v) => v.tramos.length > 0) : [],
  });
  const juntar = (a: Float32Array, b: Float32Array): Float32Array => { const r = new Float32Array(a.length + b.length); r.set(a); r.set(b, a.length); return r; };
  for (const [i, objeto] of escena.objetos.entries()) {
    const comun = { objeto, color: objeto.estilo?.color ?? i, estilo: objeto.estilo, recorte: objeto.recorte }, gs = condicionesDe(objeto);
    const lamina = (malla: Malla, lineas: readonly Eje[] | "uv"): void => { piezas.push({ ...comun, clase: "superficie", lineas, ...vestir(limitar(malla, gs, caja, rapido ? 0.5 : 1), objeto.recorte) }); };
    const dentro = cortarCaja(caja, objeto.recorte);
    if (objeto.tipo === "punto") piezas.push({ ...comun, clase: "punto", en: objeto.en, nombre: objeto.nombre });
    else if (objeto.tipo === "vector") piezas.push({ ...comun, clase: "vector", desde: objeto.desde, hasta: objeto.hasta, nombre: objeto.nombre });
    else if (objeto.tipo === "curva")
      piezas.push({ ...comun, clase: "curva", nombre: null, tramos: limitarTramos(tramosDeCurva(trayectoria(objeto.componentes, [objeto.parametro]), objeto.rango, rapido ? 300 : 900), gs) });
    else if (objeto.tipo === "recta") {
      const tramo = tramoEnCaja(objeto.en, objeto.direccion, objeto.tramo, dentro), en = (s: number): Vec3 => sumar(objeto.en, escalar(objeto.direccion, s));
      if (tramo) piezas.push({ ...comun, clase: "curva", nombre: objeto.nombre, tramos: limitarTramos(tramosDeCurva((s) => en(s), tramo, gs.length ? 200 : 1), gs) });
    } else if (objeto.tipo === "cuerpo") {
      const { malla, aristas } = mallarCuerpo(objeto.cuerpo, rapido ? 48 : 128), vestida = vestir(limitar(malla, gs, caja, rapido ? 0.5 : 1), objeto.recorte);
      piezas.push({ ...comun, clase: "superficie", lineas: [], solida: true, ...vestida, borde: juntar(vestida.borde, limitarTramos(aristas, gs)) });
      const giro = objeto.cuerpo.clase === "barrido" ? generatrices(objeto.cuerpo, caja, rapido ? 80 : 240) : null;
      for (const curva of giro?.curvas ?? []) piezas.push({ ...comun, estilo: { ...objeto.estilo, grosor: "thick" }, clase: "curva", nombre: null, tramos: tramosDe(curva) });
      if (giro) piezas.push({ ...comun, objeto: null, tinta: true, estilo: { trazo: "dashed", grosor: "thin" }, clase: "curva", nombre: null, tramos: tramosDe(giro.eje) });
    } else if (objeto.tipo === "region") continue;
    else if (objeto.tipo === "campo") {
      const malla = mallarCampo(objeto.componentes, dentro, (p) => cumple(gs, p));
      if (malla.indices.length) piezas.push({ ...comun, clase: "superficie", lineas: [], malla, borde: new Float32Array(), niveles: [] });
    }
    else if (objeto.tipo === "parametrica")
      lamina(yield* mallarParametrica(trayectoria(objeto.componentes, objeto.parametros), ...rangosEnCaja(objeto, caja), nParametrica, finura), "uv");
    else {
      if (vacia(dentro)) continue;
      if (objeto.tipo === "implicita") {
        const f = funcionDe(objeto.expr), plano = esPlano(f) ? despejarPlano((p) => f(...p), dentro) : null;
        lamina(plano ? yield* mallarExplicita(plano.altura, plano.eje, dentro[EJES_DE[plano.eje][0]], dentro[EJES_DE[plano.eje][1]], dentro[plano.eje], 2)
          : yield* mallarImplicita(f, dentro, nImplicita), plano ? EJES_DE[plano.eje] : [0, 1, 2]);
      } else {
        const [a, b] = EJES_DE[objeto.eje];
        lamina(yield* mallarExplicita(alturaDe(objeto), objeto.eje, dentro[a], dentro[b], caja[objeto.eje], n, finura), [a, b]);
      }
    }
    yield;
  }
  const fronteras = fronterasDe(escena.objetos);
  if (fronteras.length) for (const { objeto: i, malla } of yield* mallarRegion(fronteras, caja, nImplicita, finura, true)) {
    const objeto = escena.objetos[i ?? fronteras[0].objeto];
    piezas.push({
      objeto, color: objeto.estilo?.color ?? i ?? fronteras[0].objeto, estilo: objeto.estilo, recorte: SIN_RECORTE, clase: "superficie", lineas: [], ...vestir(malla, SIN_RECORTE, i !== null),
      ...(i === null ? { tenue: true } : { solida: true }),
    });
  }
  yield* componerCortes(escena, caja, rapido, piezas);
  const escala = encajar(caja).escala;
  for (const [i, t] of escena.tangentes.entries()) for (const { en, normal } of tangencias(escena.objetos, t, caja)) {
    const comun = { objeto: null, color: t.estilo?.color ?? escena.objetos.length + i, estilo: t.estilo, recorte: SIN_RECORTE };
    const contacto: Pieza3D = { ...comun, clase: "punto", en, nombre: null };
    if (t.normal) {
      const tramo = tramoEnCaja(en, normal, [-Infinity, Infinity], caja);
      piezas.push(contacto);
      if (tramo) piezas.push({ ...comun, clase: "curva", nombre: null, tramos: tramosDeCurva((s) => sumar(en, escalar(normal, s)), tramo, 1) });
      continue;
    }
    const { eje, altura } = despejarPlano(([x, y, z]) => normal[0] * (x - en[0]) + normal[1] * (y - en[1]) + normal[2] * (z - en[2]), caja), [a, b] = EJES_DE[eje];
    const lado = (e: Eje): Rango => { const l = MEDIO_PLANO * (caja[e][1] - caja[e][0]); return [en[e] - l, en[e] + l]; };
    piezas.push({ ...comun, clase: "superficie", lineas: [], tenue: true, ...vestir(yield* mallarExplicita(altura, eje, lado(a), lado(b), caja[eje], 2), SIN_RECORTE, false) });
    const largo = Math.hypot(...normal.map((v, e) => v * escala[e]));
    piezas.push({ ...comun, clase: "vector", desde: en, hasta: sumar(en, escalar(normal, LARGO_NORMAL / largo)), nombre: null });
    piezas.push(contacto);
  }
  componerDerivadas(escena, caja, rapido, piezas);
  return piezas;
}

/** Las flechas del gradiente y del triedro, y la curva a la que se ciñe una ligadura. */
const LARGO_DERIVADA = 0.55;
function componerDerivadas(escena: Escena3D, caja: Caja, rapido: boolean, piezas: Pieza3D[]): void {
  const { escala } = encajar(caja), base = escena.objetos.length + escena.tangentes.length, superficie = escena.objetos.find(esAltura), alta = superficie && alturaDe(superficie);
  const comun = (i: number, estilo: EstiloLinea | null) => ({ objeto: null, color: estilo?.color ?? base + i, estilo, recorte: SIN_RECORTE });
  const flecha = (c: ReturnType<typeof comun>, en: Vec3, v: Vec3, nombre: string): void => {
    const largo = Math.hypot(...v.map((k, e) => k * escala[e]));
    if (largo > 1e-9) piezas.push({ ...c, clase: "vector", desde: en, hasta: sumar(en, escalar(v, LARGO_DERIVADA / largo)), nombre });
  };
  if (superficie && alta) escena.gradientes.forEach(({ en: [x, y], direccion, estilo }, i) => {
    const en: Vec3 = [x, y, alta(x, y)], c = comun(i, estilo);
    if (!finito(en)) return;
    const [fx, fy] = gradiente((a, b) => alta(a, b), [x, y, 0]);
    piezas.push({ ...c, clase: "punto", en, nombre: null });
    if (!Number.isFinite(fx + fy)) return;
    flecha(c, en, [fx, fy, 0], "\\nabla f");
    if (!direccion) return;
    const [u, v] = direccion.en, l = Math.hypot(u, v);
    flecha({ ...c, color: estilo?.color ?? base + i + 1 }, en, [u / l, v / l, (fx * u + fy * v) / l], "u");
  });
  if (superficie && alta) for (const { expr, estilo } of escena.ligaduras) {
    const g = funcionDe(expr), dentro = (p: Vec3): boolean => p.every((v, e) => v >= caja[e][0] - 1e-9 && v <= caja[e][1] + 1e-9), tramos: number[] = [], lados = contorno((x, y) => g(x, y, 0), caja, rapido ? 80 : 240);
    for (const lado of lados) { const [a, b] = lado.map(([x, y]): Vec3 => [x, y, alta(x, y)]); if (dentro(a) && dentro(b)) tramos.push(...a, ...b, 0); }
    piezas.push({ objeto: null, color: estilo?.color ?? 0, estilo, recorte: SIN_RECORTE, ...(estilo?.color === undefined ? { tinta: true as const } : {}), clase: "curva", nombre: null, tramos: new Float32Array(tramos) });
    for (const [x, y] of criticosLigados(alta, (a, b) => g(a, b, 0), lados)) { const en: Vec3 = [x, y, alta(x, y)]; if (dentro(en)) piezas.push({ ...comun(1, estilo), clase: "punto", en, nombre: null }); }
  }
  const curvas = escena.objetos.flatMap((o) => o.tipo === "curva" ? [o] : []);
  escena.triedros.forEach(({ en: t, estilo }, i) => {
    const curva = curvas.find((o) => t >= o.rango[0] - 1e-9 && t <= o.rango[1] + 1e-9), marco = curva && triedroDe(trayectoria(curva.componentes, [curva.parametro]), t);
    if (!marco) return;
    ([["T", marco.tangente], ["N", marco.normal], ["B", marco.binormal]] as const).forEach(([nombre, v], k) => flecha({ ...comun(i, estilo), color: estilo?.color ?? base + k }, marco.en, v, nombre));
    piezas.push({ ...comun(i, estilo), tinta: true, clase: "punto", en: marco.en, nombre: null });
  });
}

/** La malla marca sus vértices en divisiones de cada rango. */
function porDivisiones(o: Parametrica, caja: Caja): (u: number, v: number) => Vec3 {
  const r = trayectoria(o.componentes, o.parametros), [[a, b], [c, d]] = rangosEnCaja(o, caja);
  return (u, v) => r(a + (b - a) * u / DIVISIONES_PARAMETRICA, c + (d - c) * v / DIVISIONES_PARAMETRICA);
}
const MAX_CORTES = 10;
const tramosDe = (ps: readonly Vec3[]): Float32Array => {
  let largo = 0;
  return new Float32Array(ps.slice(1).flatMap((b, i) => { const a = ps[i], previo = largo; largo += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); return [...a, ...b, previo]; }));
};
function* componerCortes(escena: Escena3D, caja: Caja, rapido: boolean, piezas: Pieza3D[]): Generator<void, void> {
  const { objetos } = escena, lado = Math.max(...caja.map(([a, b]) => b - a)), vistos: Vec3[] = [];
  const comun = { objeto: null, color: 0, recorte: SIN_RECORTE, tinta: true } as const, FINO: EstiloLinea = { grosor: "thin" };
  const marcar = (en: Vec3): void => {
    if (!en.every((v, e) => v >= caja[e][0] - 1e-6 * lado && v <= caja[e][1] + 1e-6 * lado) || vistos.some((v) => Math.hypot(...v.map((x, e) => x - en[e])) < 1e-6 * lado)) return;
    vistos.push(en);
    piezas.push({ ...comun, estilo: null, clase: "punto", en, nombre: null });
  };
  if (escena.aspecto.has("intersections")) {
    const laminas = piezas.flatMap((p): Lamina[] => p.clase !== "superficie" || p.tenue || !p.objeto || p.objeto.tipo === "region" || !p.malla.indices.length ? []
      : [{ objeto: p.objeto, malla: p.malla, trayectoria: p.objeto.tipo === "parametrica" ? porDivisiones(p.objeto, caja) : null }]);
    const pares = laminas.flatMap((a, i) => laminas.slice(i + 1).map((b) => [a, b] as const)).slice(0, MAX_CORTES);
    for (const [a, b] of pares) {
      const corte = cortarLaminas(a, b, caja, rapido);
      for (const curva of corte?.curvas ?? []) piezas.push({ ...comun, estilo: FINO, clase: "curva", nombre: null, tramos: tramosDe(curva) });
      corte?.puntos.forEach(marcar);
      yield;
    }
    const comunes = puntoComun(objetos.flatMap((o) => planoDe(o) ?? []));
    if (comunes) marcar(comunes);
    const rectas = objetos.flatMap((o) => o.tipo === "recta" ? [o] : []);
    rectas.forEach((a, i) => rectas.slice(i + 1).forEach((b) => { const p = cruceDeRectas(a, b); if (p) marcar(p); }));
    for (const o of objetos) {
      const tramo = o.tipo === "recta" ? tramoVisible(o, caja) : o.tipo === "curva" ? o.rango : null;
      if (!tramo || o.tipo !== "recta" && o.tipo !== "curva") continue;
      const r = o.tipo === "recta" ? (s: number): Vec3 => sumar(o.en, escalar(o.direccion, s)) : trayectoria(o.componentes, [o.parametro]), gs = condicionesDe(o);
      for (const l of laminas) for (const p of perforar((t) => r(t), tramo, l.objeto, lado)) if (cumple(gs, p)) marcar(p);
      yield;
    }
  }
  const pares = escena.distancias.length || escena.aspecto.has("intersections") ? paresMedidos(escena) : [];
  for (const [i, [a, b]] of pares.entries()) {
    const corto = masCorto(objetos[a], objetos[b]);
    if (!corto) continue;
    piezas.push({ ...comun, estilo: { trazo: "dashed", grosor: "thin", ...escena.distancias[i]?.estilo }, clase: "curva", tramos: tramosDe(corto), nombre: pares.length > 1 ? `d_{${i + 1}}` : "d" });
    corto.forEach((p, k) => { if (objetos[k ? b : a].tipo !== "punto") marcar(p); });
  }
}

export const construirPiezas = (escena: Escena3D, caja: Caja, rapido: boolean): Pieza3D[] => completar(componerPiezas(escena, caja, rapido));

/** Un plano `f = 0` despejado en el eje en el que menos se inclina: dos triángulos exactos. */
function despejarPlano(f: (p: Vec3) => number, caja: Caja): { readonly eje: Eje; readonly altura: (a: number, b: number) => number } {
  const d = f([0, 0, 0]), k = [f([1, 0, 0]) - d, f([0, 1, 0]) - d, f([0, 0, 1]) - d];
  const pesos = k.map((v, e) => Math.abs(v) * (caja[e][1] - caja[e][0])), eje = pesos.lastIndexOf(Math.max(...pesos)) as Eje, [a, b] = EJES_DE[eje];
  return { eje, altura: (x, y) => -(d + k[a] * x + k[b] * y) / k[eje] };
}

/** Lleva la caja al espacio normalizado: el lado mayor del suelo mide 2 y la proporción real se respeta mientras no aplaste nada. */
export interface Encaje { readonly escala: Vec3; readonly centro: Vec3; readonly mitad: Vec3 }

export function encajar(caja: Caja): Encaje {
  const largos = caja.map(([a, b]) => b - a), suelo = Math.max(largos[0], largos[1]);
  const lado = (r: number, min: number, max: number, si: number): number => r >= min && r <= max ? r : si;
  const mitad: Vec3 = [
    lado(largos[0] / suelo, 0.3, 1, 0.5), lado(largos[1] / suelo, 0.3, 1, 0.5), lado(largos[2] / suelo, 0.3, 1.3, 0.72),
  ];
  return {
    mitad,
    escala: [2 * mitad[0] / largos[0], 2 * mitad[1] / largos[1], 2 * mitad[2] / largos[2]],
    centro: [(caja[0][0] + caja[0][1]) / 2, (caja[1][0] + caja[1][1]) / 2, (caja[2][0] + caja[2][1]) / 2],
  };
}

export const aNormal = (e: Encaje, p: Vec3): Vec3 =>
  [(p[0] - e.centro[0]) * e.escala[0], (p[1] - e.centro[1]) * e.escala[1], (p[2] - e.centro[2]) * e.escala[2]];
export const aMundo = (e: Encaje, p: Vec3): Vec3 =>
  [p[0] / e.escala[0] + e.centro[0], p[1] / e.escala[1] + e.centro[1], p[2] / e.escala[2] + e.centro[2]];
