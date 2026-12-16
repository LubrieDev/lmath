import { constNodo, funcNodo, opNodo, simboloNodo, terminos, factores, valorConstanteFactor, type Nodo } from "./nodo";

const pelar = (n: Nodo): Nodo => n.type === "ParenthesisNode" ? pelar(n.content) : n;
const suma = (a: Nodo, b: Nodo) => opNodo("+", "add", [a, b]);
const producto = (a: Nodo, b: Nodo) => opNodo("*", "multiply", [a, b]);
type Trig = "sin" | "cos";

// Only exact, finite scalar syntax. Keeping the original coefficient/phase tree
// avoids approximating pi or a written fraction while collecting a common factor.
function escalar(n: Nodo): boolean {
  n = pelar(n);
  if (n.type === "ConstantNode") return Number.isFinite(n.value);
  if (n.type === "SymbolNode") return ["pi", "e", "tau", "phi"].includes(n.name);
  if (n.type !== "OperatorNode" || !["+", "-", "*", "/"].includes(n.op) || !n.args.every(escalar)) return false;
  try { return Number.isFinite(n.evaluate()); } catch { return false; }
}

interface Armonico {
  fn: Trig; variable: Nodo; k: number; fase: Nodo | null; amplitud: Nodo;
}

/** Positive integer harmonics of one real symbol, with an exact common scalar
 * phase and amplitude. Restricted-domain arguments are not rewritten. */
function armonico(n: Nodo): Armonico | null {
  const fs = factores(n);
  const trig = fs.filter(f => !escalar(f.nodo));
  if (trig.length !== 1 || trig[0].exp !== 1) return null;
  let amplitud = constNodo(1);
  for (const f of fs.filter(f => f !== trig[0]))
    amplitud = f.exp === -1 ? opNodo("/", "divide", [amplitud, f.nodo])
      : amplitud.type === "ConstantNode" && amplitud.value === 1 ? f.nodo : producto(amplitud, f.nodo);
  n = trig[0].nodo;
  n = pelar(n);
  if (n.type !== "FunctionNode" || n.args.length !== 1 ||
      (n.fn?.name !== "sin" && n.fn?.name !== "cos")) return null;
  const ts = terminos(n.args[0]);
  const variables = ts.filter(t => !escalar(t.nodo));
  if (variables.length !== 1 || variables[0].signo !== 1) return null;
  const constantes = ts.filter(t => escalar(t.nodo));
  const fase = constantes.length ? constantes.map(t => t.signo === 1 ? t.nodo : opNodo("-", "unaryMinus", [t.nodo])).reduce(suma) : null;
  const arg = pelar(variables[0].nodo);
  if (arg.type === "SymbolNode") return { fn: n.fn.name, variable: arg, k: 1, fase, amplitud };
  if (arg.op === "*" && arg.args.length === 2) {
    for (const [a, b] of [[arg.args[0], arg.args[1]], [arg.args[1], arg.args[0]]]) {
      const k = valorConstanteFactor(a), variable = pelar(b);
      if (variable.type === "SymbolNode" && k !== null && Number.isSafeInteger(k) && k > 0 && k <= 1000000)
        return { fn: n.fn.name, variable, k, fase, amplitud };
    }
  }
  return null;
}

function angulo(k: number, variable: Nodo): Nodo {
  // Los promedios de los índices enteros solo introducen mitades exactas.
  if (k === 1) return variable;
  return Number.isInteger(k) ? producto(constNodo(k), variable)
    : opNodo("/", "divide", [angulo(2 * k, variable), constNodo(2)]);
}

/** Empareja extremos mediante sin(a)+sin(b) y cos(a)+cos(b).
 * Al repetirlo sobre la suma de cosenos se obtiene un producto sin cocientes:
 * sin(x)+...+sin(7x) = sin(4x)·(1+2cos(2x)·(1+2cos(x))).
 * Las identidades valen en todo R: no aparece el agujero de sin(x/2)=0. */
function serie(fn: Trig, inicio: number, paso: number, cantidad: number, variable: Nodo, fase: Nodo | null = null): Nodo {
  const conFase = (k: number) => fase ? suma(angulo(k, variable), fase) : angulo(k, variable);
  if (cantidad === 1) return funcNodo(simboloNodo(fn), [conFase(inicio)]);
  const mitad = Math.floor(cantidad / 2);
  const centro = funcNodo(simboloNodo(fn), [conFase(inicio + (cantidad - 1) * paso / 2)]);
  const pares = serie("cos", cantidad % 2 ? paso : paso / 2, paso, mitad, variable);
  // Constante al final, como simplify: repetir la simplificación no cambia el orden.
  const factor = cantidad % 2 ? suma(producto(constNodo(2), pares), constNodo(1)) : producto(constNodo(2), pares);
  return producto(centro, factor);
}

/** Compact complete 3..64-term progressions with matching signs, a common phase
 * and equal or symmetric scalar amplitudes, only when both calls and length fall.
 * Collect all terms first so an early three-term rewrite cannot hide a group of
 * seven. Other functions and unmatched groups keep their original meaning. */
export function compactarSumasTrigonometricas(n: Nodo): Nodo {
  const raiz = pelar(n);
  if (raiz.type !== "OperatorNode" || !["+", "-"].includes(raiz.op) || raiz.args.length !== 2)
    return n.map(h => compactarSumasTrigonometricas(h));
  let cambio = false;
  const ts = terminos(raiz).map(t => {
    const nodo = compactarSumasTrigonometricas(t.nodo);
    if (nodo.toString() !== t.nodo.toString()) cambio = true;
    return { ...t, nodo };
  });
  const grupos = new Map<string, (Armonico & { i: number })[]>();
  ts.forEach((t, i) => {
    const h = armonico(t.nodo);
    if (!h) return;
    const clave = `${h.fn}:${h.variable.name}:${t.signo}:${h.fase?.toString() ?? ""}`;
    const grupo = grupos.get(clave) ?? [];
    grupo.push({ ...h, i }); grupos.set(clave, grupo);
  });
  const omitidos = new Set<number>();
  for (const grupo of grupos.values()) {
    if (grupo.length < 3 || grupo.length > 64) continue;
    const orden = [...grupo].sort((a, b) => a.k - b.k);
    const paso = orden[1].k - orden[0].k;
    if (paso <= 0 || orden.some((h, i) => h.k !== orden[0].k + i * paso)) continue;
    const primero = orden[0];
    const iguales = orden.every(h => h.amplitud.toString() === primero.amplitud.toString());
    let candidato: Nodo;
    if (iguales) {
      candidato = serie(primero.fn, primero.k, paso, orden.length, primero.variable, primero.fase);
      if (!(primero.amplitud.type === "ConstantNode" && primero.amplitud.value === 1))
        candidato = producto(primero.amplitud, candidato);
    } else {
      // A symmetric weighted progression also factors without introducing a
      // denominator: 2sin(x)+3sin(2x)+2sin(3x)=sin(2x)(3+4cos(x)).
      if (!orden.every((h, i) => h.amplitud.toString() === orden[orden.length - 1 - i].amplitud.toString())) continue;
      const medio = (primero.k + orden[orden.length - 1].k) / 2;
      const centro = serie(primero.fn, medio, paso, 1, primero.variable, primero.fase);
      const pares: Nodo[] = [];
      for (let j = 0; j < Math.floor(orden.length / 2); j++) {
        const a = orden[j].amplitud;
        const doble = a.type === "ConstantNode" && Number.isSafeInteger(2 * a.value) ? constNodo(2 * a.value) : producto(constNodo(2), a);
        pares.push(producto(doble, serie("cos", medio - orden[j].k, paso, 1, primero.variable)));
      }
      if (orden.length % 2) pares.push(orden[Math.floor(orden.length / 2)].amplitud);
      candidato = producto(centro, compactarSumasTrigonometricas(pares.reduce(suma)));
    }
    const original = grupo.map(h => ts[h.i].nodo).reduce(suma);
    const largo = (m: Nodo) => m.toString().replace(/\s/g, "").length;
    if (candidato.filter(m => m.type === "FunctionNode").length >= grupo.length || largo(candidato) >= largo(original)) continue;
    ts[grupo[0].i].nodo = candidato;
    cambio = true;
    grupo.slice(1).forEach(h => omitidos.add(h.i));
  }
  if (!cambio) return n;
  const restantes = ts.filter((_, i) => !omitidos.has(i));
  return restantes.slice(1).reduce((a, t) => opNodo(t.signo === 1 ? "+" : "-", t.signo === 1 ? "add" : "subtract", [a, t.nodo]),
    restantes[0].signo === 1 ? restantes[0].nodo : opNodo("-", "unaryMinus", [restantes[0].nodo]));
}
