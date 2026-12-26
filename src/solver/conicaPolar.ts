import { parse, type FunctionNode, type MathNode, type SymbolNode } from "mathjs";
import { compilarCampo } from "../algebra/evaluador";
import { expresionPolar } from "../engine/parsing/construirObjeto";
import { ecuacionAPolinomio } from "../math/extraer";
import type { Polinomio2 } from "../math/polinomio2";

const PRUEBAS = [[1.37, -0.83], [-2.19, 3.41], [0.61, 0.27], [-0.71, -5.13]] as const;
const cerca = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-10 * Math.max(1, Math.abs(a), Math.abs(b));

/** `±θ + c` como su signo y el texto de `c`, o `null` si el argumento es otro. */
function desfase(arg: MathNode): { signo: 1 | -1; c: string; nulo: boolean } | null {
  const f = arg.compile(), en = (theta: number): number => Number(f.evaluate({ theta })), c = en(0);
  const signo = en(1) > c ? 1 : -1;
  if (![0.37, 1, -2.3, 4.19].every((t) => cerca(en(t), signo * t + c))) return null;
  const texto = arg.transform((n) => (n as SymbolNode).isSymbolNode && (n as SymbolNode).name === "theta" ? parse("0") : n).toString();
  return { signo, c: `(${texto})`, nulo: c === 0 };
}

/** `r(θ)` con `cos θ` escrito como `x` y `sin θ` como `y`, o `null` si `θ` aparece de otra forma. */
function enCosenos(exprR: string): string | null {
  const razon = (n: FunctionNode): MathNode => {
    const d = desfase(n.args[0]), nombre = n.fn.name;
    if (!d) return n;
    const { signo: s, c, nulo } = d;
    const cos = nulo ? "x" : `(x*cos${c}-(${s})*y*sin${c})`, sen = nulo ? `(${s}*y)` : `((${s})*y*cos${c}+x*sin${c})`;
    const formas: Readonly<Record<string, string>> = {
      cos, sin: sen, sec: `(1/${cos})`, csc: `(1/${sen})`, tan: `(${sen}/${cos})`, cot: `(${cos}/${sen})`,
    };
    return parse(formas[nombre]);
  };
  const cambiado = parse(exprR).transform((n) => {
    const f = n as FunctionNode;
    return f.isFunctionNode && ["cos", "sin", "sec", "csc", "tan", "cot"].includes(f.fn.name) && f.args.length === 1 ? razon(f) : n;
  });
  let ajeno = false;
  cambiado.traverse((n, ruta) => {
    const s = n as SymbolNode;
    if (s.isSymbolNode && ruta !== "fn" && !["x", "y", "pi", "e"].includes(s.name)) ajeno = true;
  });
  return ajeno ? null : cambiado.toString({ parenthesis: "all" });
}

interface Termino { readonly i: number; readonly j: number; readonly tex: string }
const potencia = (letra: string, n: number): string => n === 0 ? "" : `*${letra}^${n}`;
const terminos = (p: Polinomio2): Termino[] => p.flatMap((fila, j) => fila.flatMap((k, i) => k.n === 0n ? [] : [{ i, j, tex: `(${k.n}/${k.d})${potencia("x", i)}${potencia("y", j)}` }]));
const suma = (ts: readonly Termino[]): string => ts.length ? ts.map((t) => t.tex).join("+") : "0";
/** El grado común de los términos, o `null` si no lo hay. */
function gradoUnico(ts: readonly Termino[]): number | null {
  const grados = new Set(ts.map(({ i, j }) => i + j));
  return grados.size === 1 ? [...grados][0] : null;
}

function racional(expr: string): string | null | undefined {
  const leida = ecuacionAPolinomio(`${expr} = 0`);
  if (!leida) return undefined;
  const N = terminos(leida.p), D = terminos(leida.denominador), gn = gradoUnico(N), gd = gradoUnico(D);
  if (N.length === 0) return null;
  if (gd === 0) return gn === 0 ? `x^2+y^2 = ((${suma(N)})/(${suma(D)}))^2` : gn === 1 ? `x^2+y^2 = (${suma(N)})/(${suma(D)})` : null;
  if (gn !== null && gd === gn + 1) return `${suma(D)} = ${suma(N)}`;
  const libre = D.filter(({ i, j }) => i + j === 0), resto = D.filter(({ i, j }) => i + j > 0);
  return gn === 0 && libre.length === 1 && gradoUnico(resto) === 1 ? `(${suma(libre)})^2*(x^2+y^2) = (${suma(N)}-(${suma(resto)}))^2` : null;
}

/** Con `√3` o `π` dentro: las mismas formas, reconocidas por lo que valen en unos pocos puntos. */
function irracional(expr: string): string | null {
  const E = compilarCampo(expr), afin = (f: (x: number, y: number) => number): boolean => {
    const c = f(0, 0), a = f(1, 0) - c, b = f(0, 1) - c;
    return Number.isFinite(c) && PRUEBAS.every(([x, y]) => cerca(f(x, y), c + a * x + b * y));
  };
  const valor = (x: number, y: number): number => Number(E(x, y)), inverso = (x: number, y: number): number => 1 / valor(x, y);
  const en0 = expr.replace(/\b[xy]\b/g, "0");
  if (afin(valor)) {
    const c = valor(0, 0), constante = cerca(valor(1, 0), c) && cerca(valor(0, 1), c);
    return constante ? c === 0 ? null : `x^2+y^2 = (${expr})^2` : cerca(c, 0) ? `x^2+y^2 = ${expr}` : null;
  }
  return afin(inverso) && !cerca(inverso(0, 0), 0) ? `(1/(${en0}))^2*(x^2+y^2) = (1-(1/(${expr})-1/(${en0})))^2` : null;
}

/** La ecuación en `x` e `y` de una curva `r = f(θ)` que puede ser una cónica, o `null`. */
export function cartesianaDePolar(ecuacion: string): string | null {
  const exprR = expresionPolar(ecuacion);
  if (exprR === null) return null;
  try {
    const expr = enCosenos(exprR);
    if (expr === null) return null;
    const exacta = racional(expr);
    return exacta === undefined ? irracional(expr) : exacta;
  } catch { return null; }
}
