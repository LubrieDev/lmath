import type { Aviso, Paso } from "../../desarrollo/contratos";
import type { Rango, Vec3 } from "../contratos";
import type { Dato } from "./contratos";
import { anguloLatex, pasoModulo, type Nombrado, type Plano } from "./medidas";
import {
  absoluto, cifra, combinacionLatex, conCoeficiente, entero, entre, igualA, medida, menos, opuesto, por, seAnula, signoIgual, ternaLatex, ternaMedida, type Numero,
} from "./numero";
import { casosLatex, igualTerna, muestrasDeRecta, simplificarPunto, sumaV, vecDe, type RectaN } from "./secciones";
import { determinanteLatex, direccionSimple, escalarDesarrollado, escalarV, esNuloV, modulo, productoCruz, productoEscalar, rectaLatex, restaV, terna, type Terna } from "./vector";
import { noTras } from "../../algebra/patronAislado";

/** Lo que tienen en común dos o más objetos; `muestras` va vacío si nada depende de los recortes. */
export interface Encuentro { readonly datos: readonly Dato[]; readonly pasos: readonly Paso[]; readonly muestras: readonly Vec3[]; readonly recta?: RectaN; readonly punto?: Terna }
export interface RectaT extends RectaN { readonly tex: string; readonly tramo: Rango }

const CERO = entero(0);
const X = ["x", "y", "z"] as const;
const paralelas = (a: Terna, b: Terna): boolean => esNuloV(productoCruz(a, b));
const enT = ({ en, dir }: RectaN, t: Numero): Terna => sumaV(en, escalarV(dir, t));
const enTramo = (t: Numero, [a, b]: Rango): boolean => t.n >= a - 1e-9 && t.n <= b + 1e-9;
const entera = (r: RectaT): boolean => !r.tramo.some(Number.isFinite);
const vacio = (aviso: Aviso, ...pasos: Paso[]): Encuentro => ({ datos: [{ rotulo: "corte", aviso }], pasos, muestras: [] });
const cola = (k: Numero): string => seAnula(k) ? "" : `${k.n < 0 ? "+" : "-"}${cifra(absoluto(k))}`;

const anguloEntre = (a: Terna, b: Terna): Numero => entre(absoluto(productoEscalar(a, b)), por(modulo(a), modulo(b)));
const pasoAngulo = (a: string, b: string, u: Terna, v: Terna, funcion: "\\cos" | "\\sin"): Paso => {
  const c = anguloEntre(u, v), angulo = funcion === "\\cos" ? anguloLatex(c) : complemento(c);
  return { reglas: ["angulo"], formulas: [`${funcion}\\theta=\\frac{\\left|${a}\\cdot ${b}\\right|}{\\left|${a}\\right|\\left|${b}\\right|}`], tex: `${funcion}\\theta=\\frac{${cifra(absoluto(productoEscalar(u, v)))}}{${cifra(modulo(u))}\\cdot ${cifra(modulo(v))}}${igualA(c)},\\quad \\theta${angulo.startsWith("\\approx") ? "" : "="}${angulo}` };
};
function complemento(s: Numero): string {
  const m = /^(-?\d+)\^\{\\circ\}$/.exec(anguloLatex(s));
  return m ? `${90 - Number(m[1])}^{\\circ}` : anguloLatex(s).replace("\\arccos", "\\arcsin").replace(/\\approx -?[\d.]+/, `\\approx ${cifra({ n: Math.asin(Math.min(1, s.n)) * 180 / Math.PI, x: null })}`);
}

/** Un punto común a dos planos no paralelos, haciendo cero una coordenada. */
function puntoComun(a: Plano, b: Plano, d: Terna): { readonly en: Terna; readonly cero: number } {
  const lista = ([2, 1, 0] as const).filter((i) => !seAnula(d[i])).map((i) => {
    const [j, k] = ([0, 1, 2] as const).filter((e) => e !== i), det = menos(por(a.normal[j], b.normal[k]), por(a.normal[k], b.normal[j]));
    const vj = entre(menos(por(a.independiente, b.normal[k]), por(a.normal[k], b.independiente)), det), vk = entre(menos(por(a.normal[j], b.independiente), por(a.independiente, b.normal[j])), det);
    return { en: terna((e) => e === i ? CERO : e === j ? vj : vk), cero: i };
  });
  return lista.find(({ en }) => simplificarPunto(en, d) === en) ?? lista[0];
}
const conCero = ({ normal, independiente }: Plano, i: number): string => `${combinacionLatex(normal.map((v, e) => [e === i ? CERO : v, X[e]] as const))}=${cifra(independiente)}`;

export function cortarPlanos(a: Plano, b: Plano): Encuentro {
  const apertura: Paso = { apartado: "interseccion", tex: casosLatex([a.tex, b.tex]) }, normales: Paso = { reglas: ["vectorNormal"], tex: `\\vec{n}_{1}${igualTerna(a.normal)},\\quad \\vec{n}_{2}${igualTerna(b.normal)}` };
  if (paralelas(a.normal, b.normal)) {
    const i = b.normal.findIndex((v) => !seAnula(v)) as 0 | 1 | 2, r = entre(a.normal[i], b.normal[i]), resta = menos(a.independiente, por(r, b.independiente)), m = modulo(a.normal), d = entre(absoluto(resta), m);
    if (seAnula(resta)) return vacio("coincidentes", apertura, { ...normales, aviso: "coincidentes" });
    return { datos: [{ rotulo: "corte", aviso: "paralelos" }, { rotulo: "distancia", valor: medida(d) }], muestras: [], pasos: [
      apertura, { ...normales, aviso: "paralelos" },
      { reglas: ["distancia"], formulas: ["d=\\frac{\\left|k_{1}-k_{2}\\right|}{\\left|\\vec{n}\\right|}"], tex: `d=\\frac{${cifra(absoluto(resta))}}{${cifra(m)}}${signoIgual(d) === "=" && cifra(m) === "1" ? `=${cifra(d)}` : igualA(d)}` },
    ] };
  }
  const cruz = productoCruz(a.normal, b.normal), dir = direccionSimple(cruz), { en, cero } = puntoComun(a, b, dir), recta: RectaN = { en, dir }, tex = rectaLatex(en, dir), simple = dir.every((v, i) => seAnula(menos(v, cruz[i])));
  const angulo = anguloLatex(anguloEntre(a.normal, b.normal));
  return {
    recta, muestras: muestrasDeRecta(recta),
    datos: [{ rotulo: "corte", corte: "recta" }, { rotulo: "vectorDirector", valor: ternaMedida(dir) }, { rotulo: "parametricas", valor: tex }, { rotulo: "angulo", valor: angulo }],
    pasos: [
      apertura, normales,
      { reglas: ["vectorDirector"], tex: `\\vec{d}=\\vec{n}_{1}\\times\\vec{n}_{2}=${determinanteLatex(a.normal, b.normal)}${igualTerna(cruz)}${simple ? "" : `\\;\\Rightarrow\\;\\vec{d}${igualTerna(dir)}`}` },
      { reglas: ["sustituir"], tex: `${X[cero]}=0:\\quad ${casosLatex([conCero(a, cero), conCero(b, cero)])}\\;\\Rightarrow\\;P${igualTerna(en)}` },
      { reglas: ["parametricas"], formulas: ["X=P+t\\,\\vec{d}"], tex, corte: "recta" },
      pasoAngulo("\\vec{n}_{1}", "\\vec{n}_{2}", a.normal, b.normal, "\\cos"),
    ],
  };
}

export function resolverPlanos(planos: readonly Plano[]): Encuentro {
  type Fila = readonly [Numero, Numero, Numero, Numero];
  const escribirFila = (f: Fila): string => { const izq = combinacionLatex(f.slice(0, 3).map((v, i) => [v, X[i]] as const)); return `${izq || "0"}${signoIgual(...f)}${cifra(f[3])}`; };
  const nula = (f: Fila): boolean => f.slice(0, 3).every(seAnula), simple = (f: Fila): Fila => {
    if (nula(f)) return [CERO, CERO, CERO, seAnula(f[3]) ? CERO : f[3]];
    const n: Terna = [f[0], f[1], f[2]], s = direccionSimple(n), i = n.findIndex((v) => !seAnula(v)) as 0 | 1 | 2;
    return [...s, por(f[3], entre(s[i], n[i]))];
  };
  let filas: Fila[] = planos.map(({ normal, independiente }) => [...normal, independiente]);
  const pasos: Paso[] = [{ apartado: "interseccion", reglas: ["sistema"], tex: casosLatex(planos.map((p) => p.tex)) }], pivotes: number[] = [];
  const cerrar = (aviso: Aviso): Encuentro => { pasos[pasos.length - 1] = { ...pasos[pasos.length - 1], aviso }; return { datos: [{ rotulo: "corte", aviso }], pasos, muestras: [] }; };
  for (let c = 0; c < 3 && pivotes.length < filas.length; c++) {
    const r = pivotes.length, candidatas = filas.slice(r).filter((f) => !seAnula(f[c])), p = candidatas.find((f) => /^-?1$/.test(cifra(f[c]))) ?? candidatas[0];
    if (!p) continue;
    const resto = filas.slice(r).filter((f) => f !== p), cambia = resto.some((f) => !seAnula(f[c]));
    filas = [...filas.slice(0, r), p, ...resto.map((f) => { if (seAnula(f[c])) return f; const k = entre(f[c], p[c]); return simple(f.map((v, i) => i === c ? CERO : menos(v, por(k, p[i]))) as unknown as Fila); })];
    pivotes.push(c);
    const imposible = filas.find((f) => nula(f) && !seAnula(f[3]));
    if (cambia) {
      filas = filas.filter((f) => !(nula(f) && seAnula(f[3])));
      pasos.push({ reglas: ["eliminar"], formulas: [X[c]], tex: casosLatex(filas.map((f) => nula(f) && !seAnula(f[3]) ? `0=${cifra(f[3])}` : escribirFila(f))) });
    }
    if (imposible) return cerrar("sinSolucion");
  }
  if (pivotes.length === 3) {
    const v: Numero[] = [CERO, CERO, CERO], renglones: string[] = [];
    for (let i = 2; i >= 0; i--) {
      const f = filas[i], c = pivotes[i], resto = [0, 1, 2].filter((j) => j > c).reduce((s, j) => menos(s, por(f[j], v[j])), f[3]);
      v[c] = entre(resto, f[c]);
      renglones.push(`${X[c]}${signoIgual(v[c])}${cifra(v[c])}`);
    }
    const punto = terna((i) => v[i]);
    return {
      punto, muestras: [vecDe(punto)], datos: [{ rotulo: "corte", corte: "unPunto" }, { rotulo: "punto", valor: ternaMedida(punto) }],
      pasos: [...pasos, { reglas: ["sustituirAtras"], tex: renglones.join(",\\quad ") }, { reglas: ["comprobar"], tex: casosLatex(planos.map((p) => `${escalarDesarrollado(p.normal, punto)}${signoIgual(p.independiente, ...punto)}${cifra(p.independiente)}`)) }, { tex: ternaMedida(punto), corte: "unPunto" }],
    };
  }
  if (pivotes.length === 1) return cerrar("coincidentes");
  const [a, b] = filas.map((f): Plano => ({ tex: escribirFila(f), normal: [f[0], f[1], f[2]], independiente: f[3] })), r = cortarPlanos(a, b);
  return { ...r, datos: r.datos.filter((d) => d.rotulo !== "angulo"), pasos: [...pasos.slice(0, -1), { ...pasos[pasos.length - 1], aviso: "infinitas" }, ...r.pasos.slice(1, -1)] };
}

export function cortarRectaPlano(r: RectaT, plano: Plano): Encuentro {
  const { normal: n, independiente: k } = plano, nd = productoEscalar(n, r.dir), resta = menos(k, productoEscalar(n, r.en));
  const inicio: Paso[] = [{ apartado: "interseccion", tex: `${r.tex}\\\\[4pt] ${plano.tex}` }], directo: Paso = { reglas: ["escalar"], tex: `\\vec{n}\\cdot\\vec{d}=${escalarDesarrollado(n, r.dir)}${igualA(nd)}` };
  if (seAnula(nd)) {
    if (seAnula(resta)) return vacio("contenida", ...inicio, directo, { reglas: ["sustituir"], tex: `${escalarDesarrollado(n, r.en)}=${cifra(k)}`, aviso: "contenida" });
    const m = modulo(n), d = entre(absoluto(resta), m);
    return { datos: [{ rotulo: "corte", aviso: "paralelos" }, { rotulo: "distancia", valor: medida(d) }], muestras: [], pasos: [...inicio, { ...directo, aviso: "paralelos" },
      { reglas: ["distancia"], formulas: ["d=\\frac{\\left|\\vec{n}\\cdot P-k\\right|}{\\left|\\vec{n}\\right|}"], tex: `d=\\frac{\\left|${escalarDesarrollado(n, r.en)}${cola(k)}\\right|}{${cifra(m)}}${igualA(d)}` }] };
  }
  const t = entre(resta, nd), punto = enT(r, t), sustituida = combinacionLatex([[nd, "t"], [productoEscalar(n, r.en), ""]]);
  const pasos: Paso[] = [...inicio, { reglas: ["sustituir"], tex: `${sustituida}${signoIgual(nd, k)}${cifra(k)}` }, { reglas: ["despejar"], tex: `t${igualA(t)}` }];
  if (!enTramo(t, r.tramo)) return vacio("fueraDelTramo", ...pasos.slice(0, -1), { ...pasos[pasos.length - 1], aviso: "fueraDelTramo" });
  return {
    punto, muestras: [vecDe(punto)], datos: [{ rotulo: "corte", corte: "unPunto" }, { rotulo: "punto", valor: ternaMedida(punto) }, { rotulo: "angulo", valor: complemento(anguloEntre(n, r.dir)) }],
    pasos: [...pasos, { reglas: ["sustituirAtras"], tex: `P${igualTerna(punto)}`, corte: "unPunto" }, pasoAngulo("\\vec{n}", "\\vec{d}", n, r.dir, "\\sin")],
  };
}

export function cortarRectas(a: RectaT, b: RectaT): Encuentro {
  const inicio: Paso[] = [{ apartado: "interseccion", tex: `${a.tex}\\\\[4pt] ${b.tex.replace(noTras(/[a-z\\]/, /t(?![a-z])/g), "s")}` }], w = restaV(b.en, a.en), c = productoCruz(a.dir, b.dir);
  const directores: Paso = { reglas: ["vectorDirector"], tex: `\\vec{d}_{1}${igualTerna(a.dir)},\\quad \\vec{d}_{2}${igualTerna(b.dir)}` }, une = `\\overrightarrow{P_{1}P_{2}}`, unen: Paso = { reglas: ["vectorEntre"], tex: `${une}${igualTerna(w)}` };
  if (esNuloV(c)) {
    const wd = productoCruz(w, a.dir), d = entre(modulo(wd), modulo(a.dir));
    if (esNuloV(wd)) return vacio("coincidentes", ...inicio, { ...directores, aviso: "coincidentes" });
    const datos: Dato[] = [{ rotulo: "corte", aviso: "paralelos" }];
    if (!entera(a) || !entera(b)) return { datos, pasos: [...inicio, { ...directores, aviso: "paralelos" }], muestras: [] };
    return { datos: [...datos, { rotulo: "distancia", valor: medida(d) }], muestras: [], pasos: [...inicio, { ...directores, aviso: "paralelos" }, unen,
      { reglas: ["distancia"], formulas: [`d=\\frac{\\left|${une}\\times\\vec{d}_{1}\\right|}{\\left|\\vec{d}_{1}\\right|}`], tex: `d=\\frac{${cifra(modulo(wd))}}{${cifra(modulo(a.dir))}}${igualA(d)}` }] };
  }
  const cc = productoEscalar(c, c), mixto = productoEscalar(w, c), t = entre(productoEscalar(productoCruz(w, b.dir), c), cc), s = entre(productoEscalar(productoCruz(w, a.dir), c), cc);
  const cruz: Paso = { reglas: ["vectorial"], tex: `\\vec{d}_{1}\\times\\vec{d}_{2}=${determinanteLatex(a.dir, b.dir)}${igualTerna(c)}` }, prueba: Paso = { reglas: ["escalar"], tex: `${une}\\cdot(\\vec{d}_{1}\\times\\vec{d}_{2})${igualA(mixto)}` };
  const angulo: Dato = { rotulo: "angulo", valor: anguloLatex(anguloEntre(a.dir, b.dir)) }, pasoA = pasoAngulo("\\vec{d}_{1}", "\\vec{d}_{2}", a.dir, b.dir, "\\cos"), P = enT(a, t), Q = enT(b, s);
  if (!seAnula(mixto)) {
    const datos: Dato[] = [{ rotulo: "corte", aviso: "seCruzan" }];
    if (!entera(a) || !entera(b)) return { datos: [...datos, angulo], pasos: [...inicio, directores, cruz, unen, { ...prueba, aviso: "seCruzan" }, pasoA], muestras: [] };
    const d = entre(absoluto(mixto), modulo(c));
    return { datos: [...datos, { rotulo: "distancia", valor: medida(d) }, { rotulo: "pie", valor: [P, Q].map(ternaMedida).join(",\\;") }, angulo], muestras: [], pasos: [...inicio, directores, cruz, unen, { ...prueba, aviso: "seCruzan" },
      { reglas: ["distancia"], formulas: [`d=\\frac{\\left|${une}\\cdot(\\vec{d}_{1}\\times\\vec{d}_{2})\\right|}{\\left|\\vec{d}_{1}\\times\\vec{d}_{2}\\right|}`], tex: `d=\\frac{${cifra(absoluto(mixto))}}{${cifra(modulo(c))}}${igualA(d)}` },
      { reglas: ["pie"], tex: `t${igualA(t)},\\quad s${igualA(s)}\\;\\Rightarrow\\;Q_{1}${igualTerna(P)},\\quad Q_{2}${igualTerna(Q)}` }, pasoA] };
  }
  const dentro = enTramo(t, a.tramo) && enTramo(s, b.tramo), pasos: Paso[] = [...inicio, directores, cruz, unen, prueba, { reglas: ["igualar"], tex: `t${igualA(t)},\\quad s${igualA(s)}`, ...(dentro ? {} : { aviso: "fueraDelTramo" as const }) }];
  if (!dentro) return vacio("fueraDelTramo", ...pasos);
  return { punto: P, muestras: [vecDe(P)], datos: [{ rotulo: "corte", corte: "unPunto" }, { rotulo: "punto", valor: ternaMedida(P) }, angulo], pasos: [...pasos, { reglas: ["sustituirAtras"], tex: `P${igualTerna(P)}`, corte: "unPunto" }, pasoA] };
}

export function medirPuntoRecta(p: Nombrado, r: RectaT): Encuentro {
  const w = restaV(p.en, r.en), dd = productoEscalar(r.dir, r.dir), libre = entre(productoEscalar(w, r.dir), dd), [a, b] = r.tramo;
  const t = libre.n < a ? entero(a) : libre.n > b ? entero(b) : libre, Q = enT(r, t), v = restaV(p.en, Q), d = modulo(v), nombre = `\\overrightarrow{Q${p.tex}}`;
  const inicio: Paso[] = [
    { apartado: "distancia", tex: `${p.tex}${igualTerna(p.en)}\\\\[4pt] ${r.tex}` }, { reglas: ["vectorEntre"], tex: `\\overrightarrow{P${p.tex}}=${ternaLatex(p.en)}-${ternaLatex(r.en)}${igualTerna(w)}` },
    { reglas: ["pie"], formulas: [`t=\\frac{\\overrightarrow{P${p.tex}}\\cdot\\vec{d}}{\\vec{d}\\cdot\\vec{d}}`], tex: `t=\\frac{${cifra(productoEscalar(w, r.dir))}}{${cifra(dd)}}${igualA(libre)}${t === libre ? "" : `\\;\\Rightarrow\\;t=${cifra(t)}`},\\quad Q${igualTerna(Q)}` },
  ];
  if (esNuloV(v)) return vacio("pertenece", ...inicio.slice(0, 2), { ...inicio[2], aviso: "pertenece" });
  return { datos: [{ rotulo: "distancia", valor: medida(d) }, { rotulo: "pie", valor: ternaMedida(Q) }], muestras: [], pasos: [...inicio, { reglas: ["distancia"], formulas: [`d=\\left|${nombre}\\right|`], tex: pasoModulo("d", v) }] };
}

export function pieEnPlano(p: Nombrado, { normal: n, independiente: k }: Plano): { readonly datos: readonly Dato[]; readonly pasos: readonly Paso[] } {
  const resta = menos(productoEscalar(n, p.en), k);
  if (seAnula(resta)) return { datos: [{ rotulo: "corte", aviso: "pertenece" }], pasos: [] };
  const t = entre(opuesto(resta), productoEscalar(n, n)), Q = sumaV(p.en, escalarV(n, t));
  return { datos: [{ rotulo: "pie", valor: ternaMedida(Q) }], pasos: [{ reglas: ["pie"], formulas: [`Q=${p.tex}-\\frac{\\vec{n}\\cdot ${p.tex}-k}{\\left|\\vec{n}\\right|^{2}}\\,\\vec{n}`], tex: `Q=${ternaLatex(p.en)}${t.n < 0 ? "-" : "+"}${conCoeficiente(absoluto(t), ternaLatex(n))}${igualTerna(Q)}` }] };
}
