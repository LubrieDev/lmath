import type { Paso } from "../../desarrollo/contratos";
import { POLAR } from "../condiciones";
import type { Coordenadas } from "../contratos";
import { leerPrograma } from "../programa";
import type { Dato } from "./contratos";
import {
  constanteDe, constanteP, escalarP, esPolinomio, gradoP, inversoP, poliLatex, polinomioDe, potenciaP, productoP, restaP, sumaP, variable, type Atomo, type Poli, type Termino,
} from "./algebra";
import type { Estudio } from "./medidas";
import {
  agrupar, cifra, entero, entre, funcionX, igualA, negadoX, numero, PI, productoX, deFraccion, seAnula, seEscribe, signoIgual, sumaX, UNIDAD, type Numero,
} from "./numero";
import { modulo, type Terna } from "./vector";
import { noTras } from "../../algebra/patronAislado";

const [X, Y, Z, R, RHO] = ["x", "y", "z", "r", "rho"].map(variable);
const TODAS = ["x", "y", "z", "r", "rho", "theta", POLAR];
const uno = constanteP(UNIDAD);
const entreP = (a: Poli, b: Poli): Poli => productoP(a, inversoP(b)!);

/** El múltiplo entero de un ángulo que es un polinomio: `2` en `2\theta`. */
function multiplo(de: Poli, angulo: string): number | null {
  const [t] = de;
  if (de.length !== 1 || t.m.length !== 1 || t.m[0].a.clave !== angulo || t.m[0].k !== 1) return null;
  const v = numero(0, t.c).n;
  return Number.isInteger(v) && Math.abs(v) <= 8 ? v : null;
}
function deMoivre(c: Poli, s: Poli, n: number): readonly [Poli, Poli] {
  let [a, b]: [Poli, Poli] = [uno, []];
  for (let i = Math.abs(n); i > 0; i--) [a, b] = [restaP(productoP(a, c), productoP(b, s)), sumaP(productoP(a, s), productoP(b, c))];
  return [a, n < 0 ? escalarP(b, negadoX(UNIDAD)) : b];
}

function razon(a: Atomo): Poli | null {
  for (const [angulo, cos, sin] of [["theta", entreP(X, R), entreP(Y, R)], [POLAR, entreP(Z, RHO), entreP(R, RHO)]] as const) {
    const n = multiplo(a.de, angulo);
    if (n === null) continue;
    const [c, s] = deMoivre(cos, sin, n);
    if (a.clase === "cos") return c;
    if (a.clase === "sin") return s;
    if (a.clase === "tan") { const i = inversoP(c); return i && productoP(s, i); }
  }
  return null;
}
function cambiar(p: Poli, f: (a: Atomo) => Poli | null): Poli | null {
  let suma: Poli = [];
  for (const t of p) {
    let q: Poli | null = constanteP(t.c);
    for (const { a, k } of t.m) { const v = f(a), w = v && potenciaP(v, k); q = q && w && productoP(q, w); }
    if (!q) return null;
    suma = sumaP(suma, q);
  }
  return suma;
}

const exponente = (t: Termino, v: string): number => t.m.find((f) => f.a.clave === v)?.k ?? 0;
const veces = (v: string, k: number): Poli => potenciaP(variable(v), k)!;
/** Quita `v` de un polinomio: `v²` se sustituye y, si quedan potencias impares, se despeja y se eleva. */
function quitar(p: Poli, v: string, cuadrado: Poli): { p: Poli; previa: Poli; signo: Poli | null; elevada: boolean } | null {
  const ks = p.map((t) => exponente(t, v)), menor = Math.min(...ks);
  if (ks.every((k) => k === 0)) return { p, previa: p, signo: null, elevada: false };
  const paridad = new Set(ks.map((k) => Math.abs(k) % 2)), sube = menor < 0 || menor > 0 && paridad.size === 1 && menor % 2 === 1 ? -menor : 0;
  let q = productoP(p, veces(v, sube));
  if (new Set(q.map((t) => Math.abs(exponente(t, v)) % 2)).size === 1 && q.some((t) => exponente(t, v) % 2 !== 0)) q = productoP(q, veces(v, 1));
  const par = sustituir(q.filter((t) => exponente(t, v) % 2 === 0), v, cuadrado), impar = sustituir(productoP(q.filter((t) => exponente(t, v) % 2 !== 0), veces(v, -1)), v, cuadrado);
  if (!par || !impar) return null;
  if (impar.length === 0) return { p: par, previa: q, signo: null, elevada: false };
  const k = constanteDe(impar), i = k && inversoP(impar);
  return { p: restaP(productoP(productoP(impar, impar), cuadrado), productoP(par, par)), previa: q, signo: i ? escalarP(productoP(par, i), negadoX(UNIDAD)) : null, elevada: true };
}
function sustituir(p: Poli, v: string, cuadrado: Poli): Poli | null {
  let suma: Poli = [];
  for (const t of p) {
    const k = exponente(t, v), w = potenciaP(cuadrado, k / 2);
    if (!w) return null;
    suma = sumaP(suma, productoP([{ c: t.c, m: t.m.filter((f) => f.a.clave !== v) }], w));
  }
  return suma;
}

/** `r^2=2y`: a la izquierda lo que lleva la coordenada que se va a quitar. */
function repartir(p: Poli, dentro: (t: Termino) => boolean): string {
  const izq = p.filter(dentro), der = escalarP(p.filter((t) => !dentro(t)), negadoX(UNIDAD));
  if (izq.length === 0) return `${poliLatex(p)}=0`;
  const vuelta = numero(0, izq[0].c).n < 0 ? negadoX(UNIDAD) : UNIDAD;
  return `${poliLatex(escalarP(izq, vuelta))}=${der.length ? poliLatex(escalarP(der, vuelta)) : "0"}`;
}
const esLetra = (p: Poli, v: string): boolean => p.length === 1 && p[0].m.length === 1 && p[0].m[0].a.clave === v && p[0].m[0].k === 1 && numero(0, p[0].c).n === 1;
const escribirAngulos = (s: string): string => s.replace(noTras(/[a-zA-Z\\]/, /(theta|polar|rho)(?![a-zA-Z])/g), (_, v: string) => v === POLAR ? "\\phi " : `\\${v} `)
  .replace(/\\left\((\\(?:theta|phi) )\\right\)/g, "$1").replace(/ +(?=[\^=}]|$)/g, "");
/** `p ≥ 0`, sin factores que solo cambian el sentido. */
function positivo(p: Poli): string {
  const [t] = p, v = numero(0, t.c);
  if (p.length === 1 && t.m.length === 1) return `${poliLatex([{ c: UNIDAD, m: t.m }])}${v.n > 0 ? "\\ge " : "\\le "}0`;
  return `${poliLatex(p)}\\ge 0`;
}

export interface Cartesiana { readonly poli: Poli; readonly tex: string; readonly condicion: string | null; readonly pasos: readonly Paso[] }

const FORMULAS = {
  cilindricas: "x=r\\cos\\theta,\\;y=r\\sin\\theta,\\;r^{2}=x^{2}+y^{2}",
  esfericas: "x=\\rho\\sin\\phi\\cos\\theta,\\;y=\\rho\\sin\\phi\\sin\\theta,\\;z=\\rho\\cos\\phi",
} as const;

export function estudiarCoordenadas({ sistema, lados }: Coordenadas): Cartesiana | null {
  const [a, b] = lados.map((l) => { const p = leerPrograma(l); return p && polinomioDe(p, TODAS); });
  if (!a || !b) return null;
  const escrita = escribirAngulos(`${poliLatex(a)}=${poliLatex(b)}`), pasos: Paso[] = [{ apartado: "coordenadas", formulas: [FORMULAS[sistema]], tex: escrita }];
  let p = restaP(a, b), signo: Poli | null = null;
  const angulo = (["theta", POLAR] as const).find((v) => esLetra(a, v) || esLetra(b, v)), valor = angulo && constanteDe(esLetra(a, angulo) ? b : a);
  if (angulo) {
    const c = valor && funcionX("cos", [valor]), s = valor && funcionX("sin", [valor]);
    if (!c || !s) return null;
    const v = numero(0, valor), letra = angulo === POLAR ? "\\phi" : "\\theta";
    if (angulo === "theta") {
      const coseno = numero(0, c), seno = numero(0, s), otra = seAnula(coseno), t = otra ? null : entre(seno, coseno);
      if (t && !t.x) return null;
      p = otra ? X : restaP(Y, escalarP(X, t!.x!));
      pasos.push({ tex: otra ? `\\cos\\theta=0\\;\\Rightarrow\\;x=0` : `\\frac{y}{x}=\\tan\\left(${cifra(v)}\\right)=${cifra(t!)}` });
      const positiva = otra ? seno.n > 0 : coseno.n > 0;
      return cerrar(p, `${otra ? "y" : "x"}${positiva ? "\\ge " : "\\le "}0`);
    }
    if (c.length === 0) return cerrar(Z, null);
    const i = inversoP(constanteP(c)), k = i && constanteDe(escalarP(i, s));
    if (!k) return null;
    p = restaP(R, escalarP(Z, k));
    pasos.push({ tex: `\\frac{r}{z}=\\tan${letra}=\\tan\\left(${cifra(v)}\\right)\\;\\Rightarrow\\;${repartir(p, (t) => exponente(t, "r") !== 0)}` });
  }
  const sin = cambiar(p, (at) => at.clase === "var" ? ["theta", POLAR].includes(at.clave) ? null : [{ c: UNIDAD, m: [{ a: at, k: 1 }] }] : at.de && ["cos", "sin", "tan"].includes(at.clase) ? razon(at) : null);
  if (!sin) return null;
  const giraba = poliLatex(sin) !== poliLatex(p);
  p = sin;
  let elevada = false;
  for (const [v, cuadrado] of [["rho", sumaP(productoP(R, R), productoP(Z, Z))], ["r", sumaP(productoP(X, X), productoP(Y, Y))]] as const) {
    if (elevada && p.some((t) => exponente(t, v) % 2 !== 0)) return null;
    const q = quitar(p, v, cuadrado);
    if (!q) return null;
    if (q.previa.some((t) => exponente(t, v) !== 0) && (q.elevada || giraba && (v === "rho" || sistema === "cilindricas"))) {
      const tex = escribirAngulos(repartir(q.previa, (t) => exponente(t, v) !== 0));
      if (tex !== escrita && pasos[pasos.length - 1].tex.split("\\Rightarrow\\;").pop() !== tex) pasos.push({ tex });
    }
    if (q.elevada) { elevada = true; if (q.signo && !constanteDe(q.signo)) signo = q.signo; }
    signo = signo && sustituir(signo, v, cuadrado);
    p = q.p;
  }
  const bajo = Math.min(0, ...p.flatMap((t) => t.m.map((f) => f.k)));
  if (bajo < 0) for (const v of ["x", "y", "z"]) { const k = Math.min(0, ...p.map((t) => exponente(t, v))); if (k < 0) p = productoP(p, veces(v, -k)); }
  if (elevada) pasos.push({ reglas: ["cuadrado"], tex: "" });
  return cerrar(p, signo && positivo(signo));

  function cerrar(q: Poli, condicion: string | null): Cartesiana | null {
    if (!esPolinomio(q) || q.length === 0) return null;
    const poli = numero(0, q[0].c).n < 0 ? escalarP(q, negadoX(UNIDAD)) : q, suelto = poli.filter((t) => t.m.length === 0), resto = poli.filter((t) => t.m.length > 0);
    const tex = `${poliLatex(resto)}=${suelto.length ? poliLatex(escalarP(suelto, negadoX(UNIDAD))) : "0"}`, entera = condicion ? `${tex},\\quad ${condicion}` : tex;
    const ultimo = pasos[pasos.length - 1];
    if (ultimo.tex === "") pasos[pasos.length - 1] = { reglas: ["cuadrado", "cartesiana"], tex: entera };
    else pasos.push({ reglas: ["cartesiana"], tex: entera });
    return gradoP(poli) > 6 || tex.length > 150 ? null : { poli, tex, condicion, pasos };
  }
}

const VUELTA = productoX(PI, deFraccion({ n: 2n, d: 1n }));
function anguloDe(a: Numero, b: Numero, largo: Numero): Numero {
  const n = Math.atan2(b.n, a.n), c = entre(a, largo).x, x = c && funcionX("acos", [c]);
  return numero(n < -1e-15 ? n + 2 * Math.PI : n, x && (n < -1e-15 ? sumaX(VUELTA, negadoX(x)) : x));
}
const terna = (v: readonly Numero[]): string => `${v.every(seEscribe) ? "" : "\\approx "}\\left(${v.map(cifra).join(",\\;")}\\right)`;

export function estudiarPosicion(p: Terna): Estudio {
  const [x, y, z] = p, r = modulo([x, y, entero(0)]), rho = modulo(p);
  if (seAnula(rho)) return { datos: [], pasos: [] };
  const theta = seAnula(r) ? entero(0) : anguloDe(x, y, r), polar = numero(Math.acos(z.n / rho.n), ((c) => c && funcionX("acos", [c]))(entre(z, rho).x));
  const datos: Dato[] = [{ rotulo: "cilindricas", valor: terna([r, theta, z]) }, { rotulo: "esfericas", valor: terna([rho, theta, polar]) }];
  const cuadrado = (v: Numero): string => `${/^\d+$/.test(cifra(v)) ? cifra(v) : agrupar(cifra(v))}^{2}`;
  return { datos, pasos: [
    { apartado: "coordenadas", reglas: ["cilindricas"], formulas: ["r=\\sqrt{x^{2}+y^{2}},\\;\\tan\\theta=\\frac{y}{x}"], tex: `r=\\sqrt{${cuadrado(x)}+${cuadrado(y)}}${igualA(r)}${seAnula(r) ? "" : `,\\quad \\theta${igualA(theta)}`}` },
    { tex: `\\left(r,\\theta,z\\right)${signoIgual(r, theta, z)}${terna([r, theta, z]).replace("\\approx ", "")}` },
    { reglas: ["esfericas"], formulas: ["\\rho=\\sqrt{x^{2}+y^{2}+z^{2}},\\;\\cos\\phi=\\frac{z}{\\rho}"], tex: `\\rho${igualA(rho)},\\quad \\phi${igualA(polar)}` },
    { tex: `\\left(\\rho,\\theta,\\phi\\right)${signoIgual(rho, theta, polar)}${terna([rho, theta, polar]).replace("\\approx ", "")}` },
  ] };
}
