import type { Aviso, Paso } from "../../desarrollo/contratos";
import { listaALatex } from "../../engine/analysis/formatoNumero";
import { NOMBRES_EJE, type Caja, type Escena3D, type Objeto3D, type Punto3D, type Rango, type Vec3 } from "../contratos";
import { leerEscena3D } from "../lectura";
import { EJES_DE } from "../mallas";
import { conNivel, type ConNivel } from "../niveles";
import { contactos } from "../tangencia";
import type { Dato, Examen, SeccionExamen } from "./contratos";
import { estudiarCriticos, type Criticos } from "./criticos";
import { estudiarCuadrica, nivelDe, type Cuadrica } from "./cuadrica";
import { constante } from "./evaluar";
import { expresionDe, leerExpresion } from "./expresion";
import { estudiarPunto, estudiarPuntoPlano, estudiarPuntos, estudiarVector, estudiarVectores, type Estudio, type Nombrado, type Plano } from "./medidas";
import { cifra, medida, numero, ternaMedida } from "./numero";
import { estudiarTangente, precisar, type Superficie } from "./tangente";
import { ORIGEN, restaV, terna } from "./vector";
import { estudiarCoordenadas, estudiarPosicion } from "./coordenadas";
import { estudiarEncuentros } from "./encuentros";
import { estudiarCampo } from "./campos";
import { estudiarCurva } from "./curvas";
import { estudiarGradiente, estudiarLigadura } from "./gradiente";
import { estudiarArea, estudiarVolumen } from "./integrales";
import { estudiarPlano, estudiarRecta, exacta } from "./rectas";
import { estudiarPoliedro } from "./regiones";
import { estudiarCuerpo } from "./solidos";
import { gradoP, polinomioDe } from "./algebra";
import { leerPrograma } from "../programa";
import { condicionesDe, cumple } from "../recorte";
import { noTras } from "../../algebra/patronAislado";

const MAX_PAREJAS = 6;

function superficieDe(o: ConNivel): Superficie | null {
  const f = leerExpresion(o.expr);
  if (!f || o.tipo === "implicita") return f && { F: f, f, eje: null };
  const v = NOMBRES_EJE[o.eje], F = f.poli ? expresionDe(nivelDe(v, f.poli)) : leerExpresion(`${v}-(${o.expr})`);
  return F && { F, f, eje: o.eje };
}

function datosCuadrica(q: Cuadrica): Dato[] {
  const plano = q.nombre === "plano", datos: Dato[] = [{ rotulo: "tipo", figura: q.nombre }];
  if (!plano) datos.push({ rotulo: "canonica", valor: q.canonica });
  if (q.centro) datos.push({ rotulo: "centro", valor: ternaMedida(q.centro) });
  if (q.vertice) datos.push({ rotulo: "vertice", valor: ternaMedida(q.vertice) });
  if (q.normal) datos.push({ rotulo: "vectorNormal", valor: ternaMedida(q.normal) });
  if (q.radio) datos.push({ rotulo: plano ? "distanciaOrigen" : "radio", valor: medida(q.radio) });
  if (q.semiejes) datos.push({ rotulo: "semiejes", valor: `${q.semiejes.every((s) => s.x) ? "" : "\\approx "}${q.semiejes.map(cifra).join(",\\;")}` });
  if (q.eje) datos.push({ rotulo: "eje", valor: q.eje });
  return datos;
}
const datosCriticos = (c: Criticos): Dato[] => [
  ...c.puntos.map((p): Dato => ({ rotulo: p.clase, valor: ternaMedida(p.en) })),
  ...(c.lugares.length ? [{ rotulo: "criticos" as const, valor: c.lugares.join(",\\quad ") }] : []),
  ...c.avisos.filter((a: Aviso) => a === "enLaCaja" || a === "parcial").map((aviso): Dato => ({ rotulo: "criticos", aviso })),
];

const tramoLatex = (r: Rango): string => `\\left[${listaALatex(r)}\\right]`;
const enRecorte = (o: Objeto3D, p: readonly { readonly n: number }[]): boolean => o.recorte.every(([a, b], e) => p[e].n >= a && p[e].n <= b) && cumple(condicionesDe(o), [p[0].n, p[1].n, p[2].n]);
const entero = (o: Objeto3D): boolean => o.condiciones.length === 0 && o.recorte.every((r) => r.every((v) => !Number.isFinite(v)));

interface Parcial { readonly datos: Dato[]; readonly pasos: Paso[]; readonly marcas: Vec3[]; readonly plano?: Plano }
function examinarSuperficie(o: ConNivel, s: Superficie, caja: Caja): Parcial {
  const { F, eje, f } = s, q = F.poli && estudiarCuadrica(F.poli), datos: Dato[] = q ? datosCuadrica(q) : [], pasos: Paso[] = q ? [...q.pasos] : [];
  const ejes = eje === null ? [0, 1, 2] : EJES_DE[eje], letra = eje === null ? "F" : NOMBRES_EJE[eje];
  for (const e of ejes) {
    const valor = f.derivar(e)?.tex;
    if (valor) datos.push({ tex: `\\frac{\\partial ${letra}}{\\partial ${NOMBRES_EJE[e]}}`, valor });
  }
  if (q?.nombre === "plano" && q.normal && F.poli) {
    const plano: Plano = { tex: q.canonica, normal: q.normal, independiente: q.planos![0].k };
    return { datos, pasos: [...pasos, ...estudiarPuntoPlano({ tex: "O", en: ORIGEN }, plano).pasos.slice(-2)], marcas: [], plano };
  }
  const c = eje === null ? null : estudiarCriticos(f, eje, caja);
  if (!c) return { datos, pasos, marcas: [] };
  const puntos = c.puntos.filter((p) => enRecorte(o, p.en));
  return {
    datos: [...datos, ...datosCriticos({ ...c, puntos })], pasos: [...pasos, ...c.pasos],
    marcas: puntos.map((p): Vec3 => [p.en[0].n, p.en[1].n, p.en[2].n]).filter((p) => p.every((v, e) => v >= caja[e][0] && v <= caja[e][1])),
  };
}

/** La superficie, primero en cartesianas y después como cualquier otra. */
function examinarCurvilinea(o: Objeto3D, s: Superficie | null, caja: Caja): Parcial {
  const c = estudiarCoordenadas(o.coordenadas!), previa = conNivel(o) && s && o.tipo === "superficie" && noTras(/[a-z]/, /[xyzr](?![a-z])/).test(o.linea) ? examinarSuperficie(o, s, caja) : NADA;
  if (!c) return previa.datos.length || o.tipo !== "parametrica" ? previa : { ...previa, datos: rangosDe(o) };
  const q = previa.datos.some((d) => d.rotulo === "tipo") ? null : estudiarCuadrica(c.poli), condicion = c.condicion ? `,\\quad ${c.condicion}` : "";
  return {
    datos: [{ rotulo: "cartesiana", valor: `${c.tex}${condicion}` }, ...(q ? datosCuadrica(q).filter((d) => d.valor !== c.tex) : []), ...previa.datos],
    pasos: [...c.pasos, ...(q?.pasos ?? []), ...previa.pasos], marcas: previa.marcas,
  };
}
const rangosDe = (o: Extract<Objeto3D, { tipo: "parametrica" }>): Dato[] => o.parametros.flatMap((p, i) => o.rangos[i].every(Number.isFinite) ? [{ tex: p === "polar" ? "\\phi" : ["theta", "rho"].includes(p) ? `\\${p}` : p, valor: tramoLatex(o.rangos[i]) }] : []);

/** De una región se dice qué superficie la cierra en cada línea. */
function examinarRegion(o: Objeto3D, conPlanos: boolean): Parcial {
  const datos: Dato[] = [], pasos: Paso[] = [];
  for (const texto of o.condiciones) {
    const p = leerPrograma(texto), poli = p && polinomioDe(p, NOMBRES_EJE), q = poli && estudiarCuadrica(poli);
    if (q && (conPlanos || q.nombre !== "plano")) { datos.push(...datosCuadrica(q)); pasos.push(...q.pasos); }
  }
  return { datos, pasos, marcas: [] };
}

const deEstudio = (e: Estudio): Parcial => ({ datos: [...e.datos], pasos: [...e.pasos], marcas: [] });

const NADA: Parcial = { datos: [], pasos: [], marcas: [] };
function examinarObjeto(o: Objeto3D, s: Superficie | null, caja: Caja, soloPlanos: boolean, triedros: Escena3D["triedros"]): Parcial {
  if (o.coordenadas) return examinarCurvilinea(o, s, caja);
  if (o.tipo === "implicita" && o.plano) {
    const e = estudiarPlano(o.plano), distancia = estudiarPuntoPlano({ tex: "O", en: ORIGEN }, e.plano);
    return { datos: [...e.datos, { rotulo: "distanciaOrigen", valor: distancia.datos[0].valor }], pasos: [...e.pasos, ...distancia.pasos.slice(-2)], marcas: [], plano: e.plano };
  }
  if (conNivel(o)) {
    if (!s) return NADA;
    const r = examinarSuperficie(o, s, caja), area = o.tipo === "superficie" ? estudiarArea(o) : null;
    return area ? { ...r, datos: [...r.datos, ...area.datos], pasos: [...r.pasos, ...area.pasos] } : r;
  }
  if (o.tipo === "recta") return deEstudio(estudiarRecta(o));
  if (o.tipo === "cuerpo") return entero(o) ? deEstudio(estudiarCuerpo(o.cuerpo)) : NADA;
  if (o.tipo === "region") return examinarRegion(o, soloPlanos);
  if (o.tipo === "punto") {
    const en = exacta(o.escrito), p = estudiarPunto({ tex: o.nombre ?? "P", en }), q = estudiarPosicion(en);
    return { datos: [...p.datos, ...q.datos], pasos: [...p.pasos, ...q.pasos], marcas: [] };
  }
  if (o.tipo === "vector") return deEstudio(estudiarVector({ tex: o.nombre ? `\\vec{${o.nombre}}` : "\\vec{v}", en: exacta(o.escrito[1]) }, exacta(o.escrito[0]), exacta(o.escrito[1])));
  if (o.tipo === "parametrica") return { ...NADA, datos: rangosDe(o) };
  return deEstudio(o.tipo === "campo" ? estudiarCampo(o.componentes, o.nombre) : estudiarCurva(o, triedros));
}

/** Los puntos que una orden ya usa: su recta, su plano o su cuerpo dicen de ellos lo que importa. */
function puntosUsados(escena: Escena3D): ReadonlySet<string> {
  const de = (o: Objeto3D): readonly (Punto3D | null)[] => {
    if (o.tipo === "recta") return o.extremos ?? [];
    if (o.tipo === "implicita" && o.plano) return o.plano.clase === "puntos" ? o.plano.puntos : [o.plano.punto];
    if (o.tipo !== "cuerpo") return [];
    const c = o.cuerpo;
    switch (c.clase) {
      case "esfera": return [c.centro, c.por];
      case "cilindro": case "cono": case "tronco": return [c.desde, c.hasta];
      case "regular": return [c.centro];
      case "piramide": return [...c.base, c.cima];
      case "troncoPiramide": return [...c.base, c.cima];
      case "prisma": return [...c.base, ...c.tapa];
      case "barrido": return [];
    }
  };
  return new Set(escena.objetos.flatMap(de).flatMap((p) => p?.nombre ? [p.nombre] : []));
}

function parejas(escena: Escena3D, usados: ReadonlySet<string>): { titulo: string; estudio: Estudio }[] {
  const lista: { titulo: string; estudio: Estudio }[] = [], vectores: Nombrado[] = [], puntos: Nombrado[] = [];
  const sinNombre = (tipo: string): number => escena.objetos.filter((o) => o.tipo === tipo).length;
  escena.objetos.forEach((o) => {
    if (o.tipo === "vector") vectores.push({ tex: o.nombre ? `\\vec{${o.nombre}}` : sinNombre("vector") > 1 ? `\\vec{v}_{${vectores.length + 1}}` : "\\vec{v}", en: restaV(exacta(o.escrito[1]), exacta(o.escrito[0])) });
    if (o.tipo === "punto" && !usados.has(o.nombre ?? "")) puntos.push({ tex: o.nombre ?? (sinNombre("punto") > 1 ? `P_{${puntos.length + 1}}` : "P"), en: exacta(o.escrito) });
  });
  vectores.forEach((a, i) => vectores.slice(i + 1).forEach((b) => lista.push({ titulo: `${a.tex},\\quad ${b.tex}`, estudio: estudiarVectores(a, b) })));
  if (escena.distancias.length === 0) puntos.forEach((a, i) => puntos.slice(i + 1).forEach((b) => lista.push({ titulo: `${a.tex},\\quad ${b.tex}`, estudio: estudiarPuntos(a, b) })));
  return lista.slice(0, MAX_PAREJAS);
}

/** `source`: la caja en JSON en la primera línea y, debajo, el bloque con los parámetros ya sustituidos. */
export function examinar(source: string): Examen {
  const corte = source.indexOf("\n"), caja = JSON.parse(source.slice(0, corte)) as Caja, escena = leerEscena3D(source.slice(corte + 1));
  const secciones: SeccionExamen[] = [], pasos: Paso[] = [], marcas: Vec3[] = [], planos = new Map<number, Plano>();
  const superficies = escena.objetos.map((o) => conNivel(o) ? superficieDe(o) : null);
  const usados = puntosUsados(escena), regiones = escena.objetos.filter((o) => o.tipo === "region"), poliedro = regiones.length ? estudiarPoliedro(regiones) : null, soloPlanos = regiones.every((o) => o.condiciones.every((c) => { const p = leerPrograma(c), q = p && polinomioDe(p, NOMBRES_EJE); return q && gradoP(q) <= 1; }));
  escena.objetos.forEach((o, indice) => {
    if (o.tipo === "punto" && usados.has(o.nombre ?? "")) return;
    if (poliedro && o.tipo === "region" && o !== regiones[0]) return;
    const r = poliedro && o.tipo === "region" ? deEstudio(poliedro) : examinarObjeto(o, superficies[indice], caja, soloPlanos, escena.triedros), volumen = !poliedro && o === regiones[0] ? estudiarVolumen(regiones) : null;
    if (volumen) { r.datos.push(...volumen.datos); r.pasos.push(...volumen.pasos); }
    if (r.plano) planos.set(indice, r.plano);
    secciones.push({ clase: "objeto", indice, datos: r.datos });
    pasos.push(...r.pasos); marcas.push(...r.marcas);
  });
  escena.tangentes.forEach((t, indice) => {
    const c = contactos(escena.objetos, t, caja), s = c && superficies[c.indice];
    if (!s) return;
    const escritos = t.escrito.map(constante), datos: Dato[] = [];
    if (c.puntos.length === 0) {
      secciones.push({ clase: "tangente", indice, datos: [{ rotulo: "punto", valor: ternaMedida(escritos) }, { rotulo: t.normal ? "rectaNormal" : "planoTangente", aviso: "fueraDeSuperficie" }] });
      pasos.push({ apartado: "tangente", tex: ternaMedida(escritos), aviso: "fueraDeSuperficie" });
    }
    for (const [i, p] of c.puntos.entries()) {
      const en = precisar(s, terna((e) => e === c.libre ? numero(p[e]) : escritos[e]), c.libre), r = estudiarTangente(s, en, i > 0);
      if (r.plano) datos.push({ rotulo: "punto", valor: ternaMedida(r.plano.en) }, ...(t.normal ? [] : [{ rotulo: "planoTangente", valor: r.plano.plano } as const]), { rotulo: "rectaNormal", valor: r.plano.recta });
      else datos.push({ rotulo: "punto", valor: ternaMedida(en) }, { rotulo: t.normal ? "rectaNormal" : "planoTangente", aviso: r.aviso });
      pasos.push(...(t.normal ? r.pasos.filter((q) => !q.reglas?.some((regla) => regla === "planoTangente" || regla === "simplificar")) : r.pasos));
    }
    if (datos.length) secciones.push({ clase: "tangente", indice, datos });
  });
  const altura = superficies.find((s, i) => s?.eje === 2 && escena.objetos[i].tipo === "superficie");
  // Lo que se pide con una orden va delante de lo que se cuenta de la superficie sin pedirlo.
  const pedidos = altura ? [...escena.gradientes.map((g) => estudiarGradiente(altura.f, g)), ...escena.ligaduras.map((l) => estudiarLigadura(altura.f, l, caja))] : [];
  secciones.unshift(...pedidos.map(({ titulo, estudio }, indice): SeccionExamen => ({ clase: "pareja", indice, titulo, datos: estudio.datos })));
  pasos.unshift(...pedidos.flatMap((p) => p.estudio.pasos));
  marcas.push(...pedidos.flatMap((p) => p.marcas));
  const { hallazgos, sistema } = estudiarEncuentros(escena, superficies, planos, usados, caja);
  secciones.unshift(...hallazgos.map(({ entre, datos }, indice): SeccionExamen => ({ clase: "pareja", indice, entre, datos })));
  pasos.unshift(...hallazgos.flatMap((h) => h.pasos));
  parejas(escena, usados).forEach(({ titulo, estudio }, indice) => { secciones.push({ clase: "pareja", indice, titulo, datos: estudio.datos }); pasos.push(...estudio.pasos); });
  return { secciones: secciones.filter((s) => s.datos.length > 0), pasos, marcas, sistema };
}
