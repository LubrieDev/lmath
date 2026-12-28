import type { Aviso, Paso } from "../../desarrollo/contratos";
import { primitivo, resolverEcuacion } from "../../desarrollo/polinomios";
import type { Racional } from "../../math/racional";
import { construirPiezas, trayectoria } from "../composicion";
import { cerosDeCurva, enLoDibujado, nivelDeObjeto, paresMedidos, tramoVisible } from "../cortes";
import { NOMBRES_EJE, type Caja, type Componentes, type Eje, type Escena3D, type Objeto3D, type Vec3 } from "../contratos";
import { EJES_DE } from "../mallas";
import { conNivel } from "../niveles";
import { escribir, leerPrograma, transformar } from "../programa";
import { coeficiente, constanteP, derivarP, esPolinomio, fraccionesDe, gradoP, restaP, sumaP, potenciaP, valorP, variable, variablesP, type Poli } from "./algebra";
import type { Dato } from "./contratos";
import { deValor, propuestas } from "./reconocer";
import { estudiarCuadrica, type Cuadrica } from "./cuadrica";
import { evaluable } from "./evaluar";
import { leerExpresion } from "./expresion";
import { estudiarPuntoPlano, estudiarPuntos, type Plano } from "./medidas";
import {
  cifra, combinacionLatex, entero, entre, igualA, mas, menos, numero, opuesto, por, raiz, seAnula, seEscribe, signoIgual, soloFraccion, ternaMedida, type Numero,
} from "./numero";
import { cortarPlanos, cortarRectaPlano, cortarRectas, medirPuntoRecta, pieEnPlano, resolverPlanos, type Encuentro, type RectaT } from "./planos";
import { exacta } from "./rectas";
import { casosLatex, combinaciones, ecuacionLatex, igualTerna, muestrasDeRecta, reducido, seccionPlana, sumaV, vecDe, type RectaN, type Seccion } from "./secciones";
import type { Superficie } from "./tangente";
import { escalarV, rectaLatex, restaV, terna, type Terna } from "./vector";
import { estudiarCoordenadas } from "./coordenadas";
import { noTras } from "../../algebra/patronAislado";

export interface Hallazgo { readonly entre: readonly number[]; readonly datos: readonly Dato[]; readonly pasos: readonly Paso[] }

interface Lamina { readonly tex: string; readonly F: Poli | null; readonly cuadrica: Cuadrica | null; readonly plano: Plano | null }
type Ficha = { readonly i: number; readonly o: Objeto3D } & (
  | { readonly clase: "punto"; readonly en: Terna; readonly tex: string }
  | { readonly clase: "recta"; readonly recta: RectaT }
  | { readonly clase: "lamina"; readonly lamina: Lamina; readonly s: Superficie | null }
  | { readonly clase: "curva"; readonly componentes: Componentes; readonly parametro: string });

const MAX_CORTES = 8, MAX_PUNTOS = 6;
const CERO = entero(0), DOS = entero(2);
const letraDe = (p: string): string => p.length > 1 ? `\\${p} ` : p;

function laminaDe(o: Objeto3D, s: Superficie | null, plano: Plano | undefined): Lamina | null {
  if (plano) return { tex: plano.tex, F: s?.F.poli ?? null, cuadrica: null, plano };
  if (o.coordenadas) {
    const c = estudiarCoordenadas(o.coordenadas);
    if (!c || !esPolinomio(c.poli)) return { tex: c?.tex ?? "", F: null, cuadrica: null, plano: null };
    return conPoli(c.poli, ecuacionLatex(c.poli));
  }
  if (o.tipo === "cuerpo") {
    const c = o.cuerpo;
    if (c.clase !== "esfera") return { tex: "", F: null, cuadrica: null, plano: null };
    const C = exacta(c.centro.escrito), r2 = c.radio !== null ? (() => { const r = exacta([c.radio, "0", "0"])[0]; return por(r, r); })() : (() => { const v = restaV(exacta(c.por!.escrito), C); return v.map((k) => por(k, k)).reduce(mas); })();
    if (!r2.x || C.some((v) => !v.x)) return null;
    const F = NOMBRES_EJE.reduce<Poli>((p, v, i) => sumaP(p, potenciaP(restaP(variable(v), constanteP(C[i].x!)), 2)!), constanteP(opuesto(r2).x!));
    return conPoli(F, ecuacionLatex(F));
  }
  if (!conNivel(o)) return o.tipo === "parametrica" ? { tex: "", F: null, cuadrica: null, plano: null } : null;
  const F = s?.F.poli && esPolinomio(s.F.poli) ? s.F.poli : null, tex = s ? s.eje !== null ? `${NOMBRES_EJE[s.eje]}=${s.f.tex ?? "f"}` : F ? ecuacionLatex(F) : `${s.F.tex ?? "F"}=0` : "";
  return F ? conPoli(F, tex) : { tex, F: null, cuadrica: null, plano: null };
}
function conPoli(F: Poli, tex: string): Lamina {
  const cuadrica = estudiarCuadrica(F), unico = cuadrica?.nombre === "plano" ? cuadrica.planos![0] : null;
  return { tex, F, cuadrica, plano: unico ? reducido(unico.n, unico.k) : null };
}

/** `F(P + t·d)` como polinomio en `t`. */
function enLaRecta(F: Poli, { en, dir }: RectaN): Numero[] {
  let suma: Numero[] = [];
  for (const t of F) {
    let q: Numero[] = [numero(0, t.c)];
    for (const { a, k } of t.m) {
      const e = NOMBRES_EJE.indexOf(a.clave as typeof NOMBRES_EJE[number]) as Eje;
      for (let i = 0; i < k; i++) { const r: Numero[] = Array.from({ length: q.length + 1 }, () => CERO); q.forEach((c, j) => { r[j] = mas(r[j], por(c, en[e])); r[j + 1] = mas(r[j + 1], por(c, dir[e])); }); q = r; }
    }
    suma = Array.from({ length: Math.max(suma.length, q.length) }, (_, i) => mas(suma[i] ?? CERO, q[i] ?? CERO));
  }
  while (suma.length && seAnula(suma[suma.length - 1])) suma.pop();
  return suma;
}
const polinomioLatexT = (c: readonly Numero[]): string => combinacionLatex(c.map((k, i) => [k, i === 0 ? "" : i === 1 ? "t" : `t^{${i}}`] as const).reverse());

interface Raices { readonly ts: readonly Numero[]; readonly pasos: readonly Paso[] }
function resolverEnT(c: readonly Numero[]): Raices | null {
  const f = c.map((k) => k.x && soloFraccion(k.x));
  if (f.every((k): k is Racional => !!k)) {
    const r = resolverEcuacion(primitivo(f), "t");
    return { ts: r.raices.map((k) => deValor(k.valor, k.exacto)), pasos: r.pasos };
  }
  if (c.length === 2) { const t = entre(opuesto(c[0]), c[1]); return { ts: [t], pasos: [{ reglas: ["despejar"], tex: `t${igualA(t)}` }] }; }
  if (c.length !== 3) return null;
  const [k, b, a] = c, d = menos(por(b, b), por(entero(4), por(a, k))), general: Paso = { reglas: ["formulaGeneral"], tex: `t=\\frac{${cifra(opuesto(b))}\\pm\\sqrt{${cifra(d)}}}{${cifra(por(DOS, a))}}` };
  if (d.n < 0 && !seAnula(d)) return { ts: [], pasos: [{ ...general, aviso: "sinReales" }] };
  const m = raiz(d), ts = seAnula(d) ? [entre(opuesto(b), por(DOS, a))] : [menos(opuesto(b), m), mas(opuesto(b), m)].map((v) => entre(v, por(DOS, a)));
  return { ts, pasos: [general, { tex: ts.map((t, i) => `t${ts.length > 1 ? `_{${i + 1}}` : ""}${igualA(t)}`).join(",\\quad ") }] };
}
const evaluarT = (c: readonly Numero[], t: Numero): Numero => c.reduceRight((s, k) => mas(por(s, t), k), CERO);

const nada = (aviso: Aviso, pasos: readonly Paso[]): Encuentro => ({ datos: [{ rotulo: "corte", aviso }], muestras: [], pasos: pasos.length ? [...pasos.slice(0, -1), { ...pasos[pasos.length - 1], aviso }] : [] });
/** Los puntos hallados, uno por renglón. */
function enPuntos(ps: readonly Terna[], pasos: readonly Paso[], tangente: boolean, avisos: readonly Aviso[] = []): Encuentro {
  const vistos = ps.slice(0, MAX_PUNTOS), nombre = (i: number): string => ps.length > 1 ? `P_{${i + 1}}` : "P";
  return {
    muestras: [], datos: [
      ...vistos.map((p, i): Dato => ({ ...(ps.length > 1 ? { tex: nombre(i) } : { rotulo: "punto" as const }), valor: ternaMedida(p) })), ...(tangente ? [{ rotulo: "corte", aviso: "tangentes" } as Dato] : []),
      ...[...avisos, ...(ps.length > MAX_PUNTOS ? ["parcial" as const] : [])].map((aviso): Dato => ({ rotulo: "corte", aviso })),
    ],
    pasos: [...pasos, { reglas: ["sustituirAtras"], tex: vistos.map((p, i) => `${nombre(i)}${igualTerna(p)}`).join("\\\\[4pt] "), ...(ps.length === 1 ? { corte: "unPunto" as const } : {}), ...(tangente ? { aviso: "tangentes" as const } : {}) }],
  };
}

function cortarRectaLamina(r: RectaT, l: Lamina, o: Objeto3D): Encuentro | null {
  if (l.plano) return cortarRectaPlano(r, l.plano);
  if (!l.F) return null;
  const c = enLaRecta(l.F, r), inicio: Paso[] = [{ apartado: "interseccion", tex: `${r.tex}\\\\[4pt] ${l.tex}` }];
  if (c.length === 0) return nada("contenida", [...inicio, { reglas: ["sustituir"], tex: "0=0" }]);
  const sustituida: Paso = { reglas: ["sustituir"], tex: c.length === 1 ? `${cifra(c[0])}\\neq 0` : `${polinomioLatexT(c)}=0` };
  if (c.length === 1) return nada("noSeCortan", [...inicio, sustituida]);
  const R = resolverEnT(c);
  if (!R) return null;
  const pasos = [...inicio, sustituida, ...R.pasos];
  if (R.ts.length === 0) return nada("noSeCortan", pasos);
  const buenos = R.ts.filter((t) => t.n >= r.tramo[0] - 1e-9 && t.n <= r.tramo[1] + 1e-9), derivada = c.slice(1).map((k, i) => por(k, entero(i + 1)));
  if (buenos.length === 0) return nada("fueraDelTramo", pasos);
  const puntos = buenos.map((t) => sumaV(r.en, escalarV(r.dir, t))), dentro = puntos.filter((p) => estaEn(o, vecDe(p)));
  return dentro.length ? enPuntos(dentro, pasos, buenos.some((t) => seAnula(evaluarT(derivada, t))), dentro.length < puntos.length ? ["recortada"] : []) : nada("recortada", pasos);
}

function estaEn(o: Objeto3D, p: Vec3): boolean {
  const G = nivelDeObjeto(o);
  return enLoDibujado(o, p) && (!G || Math.abs(G(...p)) < 1e-6 * (1 + p[0] ** 2 + p[1] ** 2 + p[2] ** 2));
}

/** Dónde atraviesa una curva una superficie: los ceros se buscan con números y su forma exacta se comprueba. */
function cortarCurva(c: Extract<Ficha, { clase: "curva" }>, l: Lamina, s: Superficie | null, o: Objeto3D, caja: Caja): Encuentro | null {
  if (c.o.tipo !== "curva") return null;
  const r = trayectoria(c.componentes, [c.parametro]), lado = Math.max(...caja.map(([a, b]) => b - a)), G = nivelDeObjeto(o);
  if (!G) return null;
  const letra = letraDe(c.parametro), enX = c.componentes.map((texto) => { const p = leerPrograma(texto); return p && evaluable(escribir(transformar(p, (q) => q.clase === "nombre" && q.nombre === c.parametro ? { clase: "nombre", nombre: "x" } : null))); });
  const ts = cerosDeCurva((t) => r(t), c.o.rango, o, lado).filter((t) => estaEn(o, r(t)) && enLoDibujado(c.o, r(t)));
  const escritas = c.componentes.map((texto, i) => { const f = leerExpresion(texto.replace(noTras(/[A-Za-z\\]/, new RegExp(`${c.parametro}(?![A-Za-z])`, "g")), "x")); return f?.tex ? `${NOMBRES_EJE[i]}=${f.tex.replace(noTras(/[A-Za-z\\]/, /x(?![A-Za-z])/g), letra.trim())}` : ""; });
  const apertura: Paso = { apartado: "interseccion", tex: [...(escritas.every(Boolean) ? [escritas.join(",\\;")] : []), ...(l.tex ? [l.tex] : [])].join("\\\\[4pt] ") };
  if (ts.length === 0) return nada("noSeCortan", [apertura]);
  const exacto = (t: number): { t: Numero; en: Terna } => {
    const punto = (v: Numero): Terna => terna((i) => enX[i]?.en([v, v, v]) ?? numero(r(v.n)[i]));
    for (const x of propuestas(t)) {
      const v = numero(t, x), en = punto(v), w = l.F ? valorP(l.F, new Map(NOMBRES_EJE.map((k, i) => [k as string, en[i]]))) : s?.F.en(en) ?? numero(NaN);
      if (w.x !== null && w.x.length === 0) return { t: v, en };
    }
    return { t: numero(t), en: r(t).map((v) => numero(v)) as unknown as Terna };
  };
  const hallados = ts.map(exacto), h = 1e-4 * (c.o.rango[1] - c.o.rango[0]);
  const roza = ts.some((t) => G(...r(t - h)) * G(...r(t + h)) > 0);
  return enPuntos(hallados.map((k) => k.en), [apertura, { reglas: ["sustituir"], tex: hallados.map((k, i) => `${letra}${hallados.length > 1 ? `_{${i + 1}}` : ""}${igualA(k.t)}`).slice(0, MAX_PUNTOS).join(",\\quad "), ...(hallados.every((k) => k.t.x) ? {} : { aviso: "numerica" as const }) }], roza);
}

/** Dos superficies polinómicas: se busca un plano que contenga la curva y se corta con él. */
function cortarLaminas(a: Lamina, b: Lamina): Encuentro | null {
  if (a.plano && b.plano) return cortarPlanos(a.plano, b.plano);
  const textos = [a.tex, b.tex];
  if (a.plano || b.plano) {
    const [q, p] = a.plano ? [b, a.plano] : [a, b.plano!];
    return q.F && q.cuadrica ? deSecciones([seccionPlana(q.F, q.cuadrica, textos, p)], []) : null;
  }
  if (!a.F || !b.F || !a.cuadrica || !b.cuadrica) return null;
  const apertura: Paso = { apartado: "interseccion", tex: casosLatex(textos) }, fraccion = (k: Numero): string => cifra(k) === "1" ? "" : cifra(k);
  for (const { k, resta } of combinaciones(a.F, b.F)) {
    const combinada: Paso = { reglas: ["restarEcuaciones"], formulas: [`(1)${k.n < 0 ? "+" : "-"}${fraccion(k.n < 0 ? opuesto(k) : k)}(2)`], tex: resta.length === 0 ? "0=0" : gradoP(resta) === 0 ? `${cifra(coeficiente(resta, {}))}\\neq 0` : ecuacionLatex(resta) };
    if (resta.length === 0) return nada("coincidentes", [apertura, combinada]);
    if (gradoP(resta) === 0) return nada("noSeCortan", [apertura, combinada]);
    const q = estudiarCuadrica(resta);
    if (q?.nombre === "vacia") return nada("noSeCortan", [apertura, combinada]);
    if (!q?.planos) continue;
    const planos = q.planos.map(({ n, k: c }) => reducido(n, c)), doble = gradoP(resta) === 2 && planos.length === 1, base = a.cuadrica.nombre === "esfera" || b.cuadrica.nombre !== "esfera" && a.F.length <= b.F.length ? a : b;
    const puestos: Paso = { ...combinada, ...(planos.length > 1 || doble ? { tex: `${combinada.tex}\\;\\Rightarrow\\;${planos.map((p) => p.tex).join(",\\quad ")}` } : {}) };
    return deSecciones(planos.map((p) => seccionPlana(base.F!, base.cuadrica!, [base.tex, p.tex], p)), [apertura, puestos], planos, doble);
  }
  return null;
}
function deSecciones(todas: readonly Seccion[], antes: readonly Paso[], planos: readonly Plano[] = [], doble = false): Encuentro {
  const hay = todas.flatMap((s, i) => s.corte ? [{ s, plano: planos[i] }] : []), pasos = [...antes, ...todas.flatMap((s, i) => antes.length ? s.pasos.map((p, k): Paso => k === 0 ? { tex: p.tex, ...(i > 0 || todas.length > 1 ? { reglas: ["caso"] } : {}) } : p) : s.pasos)];
  if (hay.length === 0) return { datos: [{ rotulo: "corte", aviso: "noSeCortan" }], pasos, muestras: [] };
  const roza = doble || hay.every(({ s }) => s.tangente);
  return {
    muestras: hay.flatMap(({ s }) => s.muestras), pasos,
    datos: [
      ...hay.flatMap(({ s, plano }): Dato[] => [{ rotulo: "corte", corte: s.corte! }, ...(plano ? [{ rotulo: "plano" as const, valor: plano.tex }] : []), ...s.datos]),
      ...(roza ? [{ rotulo: "corte", aviso: "tangentes" } as Dato] : []),
    ],
  };
}

/** `z = f`, `z = g` con `f - g` de una sola variable: planos perpendiculares a su eje. */
function cortarDespejadas(a: Superficie, b: Superficie): Encuentro | null {
  if (a.eje === null || a.eje !== b.eje || !a.f.poli || !b.f.poli) return null;
  const f = a.f.poli, resta = restaP(f, b.f.poli), v = [...variablesP(resta)], [ea, eb] = EJES_DE[a.eje];
  if (v.length !== 1 || !esPolinomio(resta) || !esPolinomio(f)) return null;
  const e = NOMBRES_EJE.indexOf(v[0] as typeof NOMBRES_EJE[number]) as Eje, otro = e === ea ? eb : ea, c = Array.from({ length: gradoP(resta) + 1 }, (_, i) => coeficiente(resta, i ? { [v[0]]: i } : {}));
  if (f.some((t) => (t.m.find((k) => k.a.clave === NOMBRES_EJE[otro])?.k ?? 0) > 1) || !fraccionesDe(resta)) return null;
  const R = resolverEcuacion(primitivo(c.map((k) => soloFraccion(k.x!)!)), v[0]), letra = NOMBRES_EJE[a.eje];
  const pasos: Paso[] = [{ apartado: "interseccion", tex: casosLatex([`${letra}=${a.f.tex}`, `${letra}=${b.f.tex}`]) }, { reglas: ["igualar"], tex: ecuacionLatex(resta) }, ...R.pasos];
  if (R.raices.length === 0) return nada("noSeCortan", pasos);
  const rectas = R.raices.map((k): RectaN => {
    const x = deValor(k.valor, k.exacto), altura = (w: Numero): Numero => valorP(f, new Map([[v[0], x], [NOMBRES_EJE[otro], w]])), z = altura(CERO);
    return { en: terna((i) => i === e ? x : i === a.eje ? z : CERO), dir: terna((i) => i === otro ? entero(1) : i === a.eje ? menos(altura(entero(1)), z) : CERO) };
  });
  const derivada = derivarP(resta, v[0]), dobles = R.raices.map((k) => derivada && seAnula(valorP(derivada, new Map([[v[0], deValor(k.valor, k.exacto)]]))));
  return {
    muestras: rectas.flatMap(muestrasDeRecta), pasos: [...pasos, { reglas: ["parametricas"], tex: rectas.map((r) => rectaLatex(r.en, r.dir)).join("\\\\[4pt] "), corte: "recta" }],
    datos: [...rectas.flatMap((r, i): Dato[] => [{ rotulo: "corte", corte: "recta" }, { rotulo: "parametricas", valor: rectaLatex(r.en, r.dir) }, ...(dobles[i] ? [{ rotulo: "corte", aviso: "tangentes" } as Dato] : [])])],
  };
}

/** Lo que se ve en el dibujo cuando no hay una forma que nombrar. */
function buscarEnCaja(escena: Escena3D, a: Ficha, b: Ficha, caja: Caja, la: Lamina, lb: Lamina): Encuentro | null {
  const o = (f: Ficha): Superficie | null => f.clase === "lamina" ? f.s : null, piezas = construirPiezas({ ...escena, objetos: [a.o, b.o], tangentes: [], distancias: [], aspecto: new Set(["intersections"]) }, caja, false).filter((p) => p.tinta);
  const curvas = piezas.filter((p) => p.clase === "curva").length, puntos = piezas.flatMap((p) => p.clase === "punto" ? [p.en] : []);
  const pasos: Paso[] = la.tex && lb.tex ? [{ apartado: "interseccion", tex: casosLatex([la.tex, lb.tex]) }] : [];
  if (curvas === 0 && puntos.length === 0) return nivelDeObjeto(a.o) || nivelDeObjeto(b.o) ? { datos: [{ rotulo: "corte", aviso: "noSeCortan" }, { rotulo: "corte", aviso: "enLaCaja" }], pasos: pasos.map((p) => ({ ...p, aviso: "enLaCaja" })), muestras: [] } : null;
  const sa = o(a), sb = o(b), exactos = puntos.map((p): Terna => {
    const Fs = [la.F, lb.F], en = (l: number, q: Terna): Numero => Fs[l] ? valorP(Fs[l], new Map(NOMBRES_EJE.map((k, i) => [k, q[i]]))) : (l ? sb : sa)?.F.en(q) ?? numero(NaN);
    const [xs, ys, zs] = p.map((v) => { const r = Math.round(v * 1e6) / 1e6; return propuestas(Math.abs(r - v) < 1e-5 && Math.abs(r * 60 - Math.round(r * 60)) < 1e-3 ? Math.round(r * 60) / 60 : v).map((x) => numero(v, x)); });
    for (const x of xs) for (const y of ys) for (const z of zs) if ([0, 1].every((l) => en(l, [x, y, z]).x?.length === 0)) return [x, y, z];
    return p.map((v) => numero(v)) as unknown as Terna;
  });
  const resta = sa?.eje != null && sa.eje === sb?.eje && sa.f.poli && sb.f.poli ? restaP(sa.f.poli, sb.f.poli) : null, proyeccion = resta && esPolinomio(resta) && gradoP(resta) > 0 ? ecuacionLatex(resta) : null;
  return {
    muestras: [], pasos: [...pasos, ...(proyeccion ? [{ reglas: ["igualar"], tex: proyeccion, aviso: "sinForma" } as Paso] : [])], datos: [
      ...(curvas ? [{ rotulo: "corte", corte: "sinNombre" } as Dato] : []), ...(proyeccion ? [{ rotulo: "proyeccion", valor: proyeccion } as Dato] : []),
      ...exactos.slice(0, MAX_PUNTOS).map((p): Dato => ({ rotulo: "punto", valor: ternaMedida(p) })), ...(curvas ? [] : [{ rotulo: "corte", aviso: "tangentes" } as Dato]),
    ],
  };
}

/** Avisa si la solución de las ecuaciones cae, entera o en parte, fuera de lo que se dibuja. */
function conRecorte(e: Encuentro, objetos: readonly Objeto3D[]): Encuentro {
  if (e.muestras.length === 0) return e;
  const dentro = e.muestras.filter((p) => objetos.every((o) => estaEn(o, p))).length;
  if (dentro === e.muestras.length) return e;
  return dentro ? { ...e, datos: [...e.datos, { rotulo: "corte", aviso: "recortada" }] } : { ...e, datos: [{ rotulo: "corte", aviso: "noSeCortan" }], pasos: e.pasos.length ? [...e.pasos.slice(0, -1), { ...e.pasos[e.pasos.length - 1], aviso: "noSeCortan" }] : [] };
}

/** Las ecuaciones de los planos como las lee `_matrix`: con las tres incógnitas a la vista en la primera. */
function sistemaDe(planos: readonly Plano[]): string[] {
  if (planos.length < 2 || !planos.every((p) => [...p.normal, p.independiente].every(seEscribe))) return [];
  const usa = (p: Plano): number => p.normal.filter((v) => !seAnula(v)).length, vistas = new Set<number>();
  return [...planos].sort((a, b) => usa(b) - usa(a)).map((p) => {
    const suyas = [0, 1, 2].filter((i) => !seAnula(p.normal[i as Eje])), suelta = suyas.length === 1 && !vistas.has(suyas[0]);
    suyas.forEach((i) => vistas.add(i));
    // `x = 1` a solas le daría un valor a `x` en lugar de plantear una ecuación.
    return suelta ? `${p.tex.replace(/=/, `+0${NOMBRES_EJE[(suyas[0] + 1) % 3]}=`)}` : p.tex;
  });
}

export function estudiarEncuentros(
  escena: Escena3D, superficies: readonly (Superficie | null)[], planos: ReadonlyMap<number, Plano>, usados: ReadonlySet<string>, caja: Caja,
): { readonly hallazgos: readonly Hallazgo[]; readonly sistema: readonly string[] } {
  const fichas = escena.objetos.flatMap((o, i): Ficha[] => {
    if (o.tipo === "punto") return [{ i, o, clase: "punto", en: exacta(o.escrito), tex: o.nombre ?? "P" }];
    if (o.tipo === "recta") {
      const en = exacta(o.escrito[0]), dir = o.extremos ? restaV(exacta(o.extremos[1].escrito), exacta(o.extremos[0].escrito)) : exacta(o.escrito[1]);
      return [{ i, o, clase: "recta", recta: { en, dir, tramo: o.tramo, tex: rectaLatex(en, dir) } }];
    }
    if (o.tipo === "curva") return [{ i, o, clase: "curva", componentes: o.componentes, parametro: o.parametro }];
    if (o.tipo === "cuerpo" && o.cuerpo.clase === "barrido") return [];
    const lamina = laminaDe(o, superficies[i], planos.get(i));
    return lamina ? [{ i, o, clase: "lamina", lamina, s: superficies[i] }] : [];
  });
  const hallazgos: Hallazgo[] = [], poner = (entre: readonly number[], e: Encuentro | null): void => { if (e?.datos.length) hallazgos.push({ entre, datos: e.datos, pasos: e.pasos }); };
  const medir = (a: Ficha, b: Ficha): Encuentro | null => {
    if (a.clase !== "punto" && b.clase === "punto") return medir(b, a);
    if (a.clase === "punto") {
      if (b.clase === "punto") return { ...estudiarPuntos(a, b), muestras: [] };
      if (b.clase === "recta") return medirPuntoRecta(a, b.recta);
      if (b.clase !== "lamina" || !b.lamina.plano) return null;
      const d = estudiarPuntoPlano(a, b.lamina.plano), pie = pieEnPlano(a, b.lamina.plano);
      return { datos: [...d.datos, ...pie.datos], pasos: [...d.pasos, ...pie.pasos], muestras: [] };
    }
    return cruzar(a, b);
  };
  const cruzar = (a: Ficha, b: Ficha): Encuentro | null => {
    const orden = { punto: 0, recta: 1, curva: 2, lamina: 3 };
    if (orden[a.clase] > orden[b.clase]) return cruzar(b, a);
    if (a.clase === "recta" && b.clase === "recta") return cortarRectas(a.recta, b.recta);
    if (b.clase !== "lamina" || a.clase === "punto") return null;
    if (a.clase === "recta") return cortarRectaLamina(a.recta, b.lamina, b.o) ?? cortarRectaNumerica(a, b, caja);
    if (a.clase === "curva") return cortarCurva(a, b.lamina, b.s, b.o, caja);
    const e = cortarLaminas(a.lamina, b.lamina) ?? (a.s && b.s ? cortarDespejadas(a.s, b.s) : null);
    return e ? conRecorte(e, [a.o, b.o]) : buscarEnCaja(escena, a, b, caja, a.lamina, b.lamina);
  };
  const de = (i: number): Ficha | undefined => fichas.find((f) => f.i === i), hechos = new Set<string>();
  for (const [a, b] of paresMedidos(escena)) {
    const A = de(a), B = de(b);
    if (!A || !B) continue;
    hechos.add(`${Math.min(a, b)},${Math.max(a, b)}`);
    poner([a, b], medir(A, B));
  }
  const llanas = fichas.flatMap((f) => f.clase === "lamina" && f.lamina.plano ? [{ f, plano: f.lamina.plano }] : []);
  if (llanas.length > 2) poner(llanas.map((p) => p.f.i), conRecorte(resolverPlanos(llanas.map((p) => p.plano)), llanas.map((p) => p.f.o)));
  const sueltas = fichas.filter((f) => !(f.clase === "punto" && usados.has(f.tex)));
  sueltas.forEach((a, k) => sueltas.slice(k + 1).forEach((b) => {
    if (hallazgos.length >= MAX_CORTES || a.clase === "punto" && b.clase === "punto" || hechos.has(`${a.i},${b.i}`)) return;
    poner([a.i, b.i], a.clase === "punto" || b.clase === "punto" ? medir(a, b) : cruzar(a, b));
  }));
  return { hallazgos, sistema: sistemaDe(llanas.map((p) => p.plano)) };
}

/** Una recta con una superficie que no es polinómica: los ceros, dentro de la caja. */
function cortarRectaNumerica(a: Extract<Ficha, { clase: "recta" }>, b: Extract<Ficha, { clase: "lamina" }>, caja: Caja): Encuentro | null {
  if (a.o.tipo !== "recta" || !nivelDeObjeto(b.o)) return null;
  const { recta } = a, o = a.o, tramo = tramoVisible(o, caja), componentes = o.en.map((v, i) => `(${v})+t*(${o.direccion[i]})`) as unknown as Componentes;
  if (!tramo) return null;
  const r = trayectoria(componentes, ["t"]), ts = cerosDeCurva((t) => r(t), tramo, b.o, Math.max(...caja.map(([p, q]) => q - p))).filter((t) => estaEn(b.o, r(t)));
  const inicio: Paso[] = [{ apartado: "interseccion", tex: b.lamina.tex ? `${recta.tex}\\\\[4pt] ${b.lamina.tex}` : recta.tex }];
  if (ts.length === 0) return { datos: [{ rotulo: "corte", aviso: "noSeCortan" }, { rotulo: "corte", aviso: "enLaCaja" }], pasos: [{ ...inicio[0], aviso: "enLaCaja" }], muestras: [] };
  const puntos = ts.map((t) => {
    for (const x of propuestas(t)) { const v = numero(t, x), p = sumaV(recta.en, escalarV(recta.dir, v)), w = b.s?.F.en(p); if (w?.x?.length === 0) return { t: v, p }; }
    return { t: numero(t), p: r(t).map((v) => numero(v)) as unknown as Terna };
  });
  return enPuntos(puntos.map((k) => k.p), [...inicio, { reglas: ["sustituir"], tex: puntos.slice(0, MAX_PUNTOS).map((k, i) => `t${puntos.length > 1 ? `_{${i + 1}}` : ""}${signoIgual(k.t)}${cifra(k.t)}`).join(",\\quad "), aviso: "enLaCaja" }], false);
}
