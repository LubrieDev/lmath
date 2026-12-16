import { producto, cociente, potencia, resta, rac, type Racional } from "../../math/racional";
import { parse, SymbolNode } from "mathjs";
import { opNodo, type Nodo } from "./nodo";
import { reducirRadicales } from "./radicales";
import { racionalizarFracciones } from "./fracciones";
import { constanteExacta } from "../../math/simbolico/constanteExacta";
import { radicalDecimalViable } from "../potenciaRacional";

const nodoDe = (s: string): Nodo => parse(s) as unknown as Nodo;
const ENTERO_SEGURO = BigInt(Number.MAX_SAFE_INTEGER);
const representable = (r: Racional): boolean =>
  r.n >= -ENTERO_SEGURO && r.n <= ENTERO_SEGURO && r.d <= ENTERO_SEGURO;

function conservarExponenteDecimal(base: Nodo, exp: Nodo): boolean {
  const decimal = exp.filter(v => v.type === "ConstantNode" && !Number.isInteger(v.value)).length > 0;
  const r = decimal ? constanteExacta(exp) : null;
  return !!r && r.d > 1n && !radicalDecimalViable(r, base.toString(), exp.toString());
}

/** Reduce aritmética racional sin pasar por double. Las raíces irracionales se
 * conservan como árboles; nunca se reconocen a partir de un decimal aproximado. */
export function normalizarConstantesExactas(n: Nodo): Nodo {
  if (n.type === "ConstantNode" && String(n.value).replace(/[^0-9]/g, "").length > 12) return n;
  const racional = constanteExacta(n);
  if (racional && representable(racional))
    return nodoDe(racional.d === 1n ? String(racional.n) : `${racional.n}/${racional.d}`);
  // Solo racionalizar exponentes decimales que den un radical legible y
  // con el mismo dominio. La política se comparte con la presentación.
  const m = n.map((h, path) => {
    if (n.type === "OperatorNode" && n.op === "^" && path === "args[1]") {
      const e = constanteExacta(h);
      if (e && conservarExponenteDecimal(n.args[0], h)) {
        // Reducir 1-2.01 a -1.01, conservando la presentación decimal
        // cuando el radical no compensa. Un literal se mantiene intacto.
        if (h.type === "ConstantNode") return h;
        const v = Number(e.n)/Number(e.d);
        return Number.isFinite(v) ? nodoDe(String(v)) : h;
      }
    }
    return normalizarConstantesExactas(h);
  });
  if (m.type === "OperatorNode" && m.op === "^" && m.args.length === 2) {
    const base = constanteExacta(m.args[0]), exponente = constanteExacta(m.args[1]);
    if (base && base.n === base.d && exponente) return nodoDe("1");
    if (conservarExponenteDecimal(m.args[0], m.args[1])) return m;
    // Si u es un monomio radical real no nulo y u² es racional, entonces
    // u^(2k) = (u²)^k y u^(2k+1) = u*(u²)^k, también para k negativo.
    // Conserva el signo de u y deja visibles los recíprocos al conjugador.
    if (!base && exponente?.d === 1n && exponente.n >= -64n && exponente.n <= 64n) {
      const cuadrado = cuadradoRacional(m.args[0]);
      if (cuadrado && cuadrado.n > 0n && representable(cuadrado)) {
        const k = Math.floor(Number(exponente.n) / 2);
        const coef = k < 0 ? potencia(cociente(rac(1n), cuadrado), -k) : potencia(cuadrado, k);
        if (representable(coef)) {
          const factor = nodoDe(coef.d === 1n ? String(coef.n) : `${coef.n}/${coef.d}`);
          return exponente.n % 2n === 0n ? factor : opNodo("*", "multiply", [factor, m.args[0]]);
        }
      }
    }
    // Potencias de constantes positivas: a^(p/q) = raíz_q(a^p). El presupuesto
    // limita tanto el tamaño de los enteros como el trabajo de extraer factores.
    if (base && base.n > 0n && exponente && exponente.d > 1n && exponente.d <= 12n &&
        exponente.n >= -12n && exponente.n <= 12n) {
      const potencia = constanteExacta(nodoDe(`(${m.args[0].toString()})^(${exponente.n})`));
      if (potencia) {
        const rad = potencia.n * potencia.d ** (exponente.d - 1n);
        if (rad > 0n && rad <= 1000000000n) {
          const raiz = exponente.d === 2n ? `sqrt(${rad})` : `nthRoot(${rad},${exponente.d})`;
          return racionalizarFracciones(reducirRadicales(nodoDe(potencia.d === 1n ? raiz : `(${raiz})/(${potencia.d})`)));
        }
      }
    }
  }
  if (m.op === "/" && m.args.length === 2) {
    const inversa = inversaConRaiz(m.args[1]);
    if (inversa && !constanteExacta(m.args[1]))
      return opNodo("*", "multiply", [m.args[0], inversa]);
  }
  if (m.type === "FunctionNode" && m.fn?.name === "sqrt") {
    const r = constanteExacta(m.args[0]);
    if (r && r.n > 0n && r.d > 1n && r.n * r.d <= 1000000000n)
      return racionalizarFracciones(reducirRadicales(nodoDe(`sqrt(${r.n * r.d})/${r.d}`)));
  }
  return reducirRadicales(m);
}

function inversaConRaiz(n: Nodo): Nodo | null {
  if (n.type === "ParenthesisNode") return inversaConRaiz(n.content);
  const r = constanteExacta(n);
  if (r) return r.n === 0n ? null : nodoDe(`${r.d}/(${r.n})`);
  if (n.type === "FunctionNode" && n.fn?.name === "sqrt") {
    const rad = constanteExacta(n.args[0]);
    if (rad && rad.n > 0n) return nodoDe(`sqrt(${n.args[0].toString()})/(${n.args[0].toString()})`);
  }
  if (n.op === "*" && n.args.length === 2) {
    const a = inversaConRaiz(n.args[0]), b = inversaConRaiz(n.args[1]);
    if (a && b) return opNodo("*", "multiply", [a, b]);
  }
  return null;
}

/** Cuadrado racional de un monomio de radicales constantes, sin aproximarlo. */
function cuadradoRacional(n: Nodo): Racional | null {
  if (n.type === "ParenthesisNode") return cuadradoRacional(n.content);
  const r = constanteExacta(n);
  if (r) return producto(r, r);
  if (n.type === "FunctionNode" && n.fn?.name === "sqrt") {
    const rad = constanteExacta(n.args[0]);
    return rad && rad.n > 0n ? rad : null;
  }
  if (n.op === "-" && n.args.length === 1) return cuadradoRacional(n.args[0]);
  if ((n.op === "*" || n.op === "/") && n.args.length === 2) {
    const a = cuadradoRacional(n.args[0]), b = cuadradoRacional(n.args[1]);
    if (a && b && (n.op !== "/" || b.n !== 0n))
      return n.op === "*" ? producto(a, b) : cociente(a, b);
  }
  return null;
}

/** Candidata por conjugados. El consumidor decide si mejora la presentación.
 * Solo racionaliza constantes reales y con diferencia de cuadrados no nula. */
export function racionalizarBinomiosConstantes(n: Nodo): Nodo {
  const inversa = (d: Nodo): Nodo | null => {
    if (d.type === "ParenthesisNode") return inversa(d.content);
    if (d.op === "*" && d.args.length === 2) {
      const a = inversa(d.args[0]), b = inversa(d.args[1]);
      if (a || b) return opNodo("*", "multiply", [
        a ?? nodoDe(`1/(${d.args[0].toString()})`), b ?? nodoDe(`1/(${d.args[1].toString()})`),
      ]);
    }
    if ((d.op !== "+" && d.op !== "-") || d.args?.length !== 2) return null;
    const a = cuadradoRacional(d.args[0]), b = cuadradoRacional(d.args[1]);
    if (!a || !b) return null;
    const delta = resta(a, b);
    if (delta.n === 0n || !representable(delta)) return null;
    const conjugado = opNodo(d.op === "+" ? "-" : "+", d.op === "+" ? "subtract" : "add", d.args);
    return nodoDe(`(${conjugado.toString()})/(${delta.n}/${delta.d})`);
  };
  const m = n.map(racionalizarBinomiosConstantes);
  if (m.op === "/" && m.args.length === 2) {
    const inv = inversa(m.args[1]);
    if (inv) return opNodo("*", "multiply", [m.args[0], inv]);
  }
  return m;
}

/** Ejecuta álgebra formal sin permitir que mathjs evalúe raíces constantes a
 * decimales. Los símbolos temporales son locales y se restauran antes de salir. */
export function contieneConstantesAlgebraicas(n: Nodo): boolean {
  return n.filter(m => (m.type === "ConstantNode" && Number.isFinite(m.value) && !Number.isInteger(m.value)
      && String(m.value).replace(/[^0-9]/g, "").length <= 12) ||
    (((m.type === "FunctionNode" && ["sqrt", "cbrt", "nthRoot"].includes(m.fn?.name)) ||
    (m.type === "OperatorNode" && m.op === "^")) &&
    !m.filter((x, path) => x.isSymbolNode === true && path !== "fn").length)).length > 0;
}

/** En derivación, solo se oculta el exponente constante de una potencia decimal
 * dependiente de la variable; la base debe seguir visible a la regla de la cadena. */
export function conConstantesExactas(
  n: Nodo, transformar: (n: Nodo) => Nodo, conservarPotencias = false, variableDerivacion?: string,
): Nodo {
  const valores = new Map<string, Nodo>(), nombres = new Map<string, string>();
  const usados = new Set(n.filter((x: Nodo) => x.isSymbolNode === true).map((x: Nodo) => x.name));
  let exponentesProtegidos = false;
  const ocultar = (m: Nodo): Nodo => {
    const clave = m.toString();
    let nombre = nombres.get(clave);
    if (!nombre) {
      let i = valores.size;
      do { nombre = `_lmathConstante${i++}`; } while (usados.has(nombre));
      usados.add(nombre); nombres.set(clave, nombre); valores.set(nombre, m);
    }
    return new SymbolNode(nombre) as unknown as Nodo;
  };
  const proteger = (m: Nodo): Nodo => {
    const esRaiz = m.type === "FunctionNode" && ["sqrt", "cbrt", "nthRoot"].includes(m.fn?.name);
    const esPotencia = m.type === "OperatorNode" && m.op === "^";
    const decimalProtegido = esPotencia && conservarExponenteDecimal(m.args[0], m.args[1]);
    const racional = esRaiz || esPotencia ? constanteExacta(m) : null;
    if (decimalProtegido && variableDerivacion &&
        m.args[0].filter(x => x.isSymbolNode === true && x.name === variableDerivacion).length) {
      // Para derivar u(x)^a, solo a es constante. Ocultar la potencia completa
      // borraría u'(x). El exponente simbólico evita además que mathjs convierta
      // 1.2 - 1 en 1/5 y añada la rama negativa que el decimal no admite.
      exponentesProtegidos = true;
      return opNodo("^", "pow", [proteger(m.args[0]), ocultar(m.args[1])]);
    }
    if (decimalProtegido || (conservarPotencias && esPotencia) || ((esRaiz || esPotencia) && !m.filter((x: Nodo, path: string) => x.isSymbolNode === true && path !== "fn").length && (!racional || !representable(racional)))) {
      return ocultar(m);
    }
    return m.map(proteger);
  };
  const exacta = contieneConstantesAlgebraicas(n);
  const protegido = proteger(exacta ? normalizarConstantesExactas(n) : n);
  const resultado = transformar(protegido).transform((m: Nodo) =>
    m.isSymbolNode && valores.has(m.name) ? valores.get(m.name)! : m);
  // Restaurar a y reducir a-1 mediante aritmética exacta, sin ruido de doubles.
  // La política compartida conserva decimales cuando el radical no compensa.
  return combinarRaicesConstantes(exponentesProtegidos ? normalizarConstantesExactas(resultado) : resultado);
}

/** Limpieza estructural: no evalúa constantes irracionales ni cancela variables. */
export function limpiarFormaExacta(n: Nodo, reciprocos = true): Nodo {
  const m = n.type === "ParenthesisNode" ? limpiarFormaExacta(n.content, reciprocos) : n.map(h => limpiarFormaExacta(h, reciprocos));
  if (m.type !== "OperatorNode") return m;
  if (m.op === "+") {
    const positivo = quitarMenos(m.args[1]);
    if (positivo) return opNodo("-", "subtract", [m.args[0], positivo]);
  }
  if (reciprocos && m.op === "^" && m.args.length === 2) {
    if (conservarExponenteDecimal(m.args[0], m.args[1])) return m;
    const e = constanteExacta(m.args[1]);
    if (e && e.n < 0n && e.d > 1n && e.d <= 1000000n)
      return nodoDe(`1/((${m.args[0].toString()})^(${-e.n}/${e.d}))`);
  }
  return m;
}

function quitarMenos(n: Nodo): Nodo | null {
  if (n.op === "-" && n.args.length === 1) return n.args[0];
  if (n.type === "ConstantNode" && n.value < 0) return nodoDe(String(-n.value));
  if ((n.op === "/" || n.op === "*") && n.args.length === 2) {
    const a = quitarMenos(n.args[0]);
    if (a) return opNodo(n.op, n.op === "/" ? "divide" : "multiply", [a,n.args[1]]);
  }
  return null;
}

function combinarRaicesConstantes(n: Nodo): Nodo {
  const m = n.map(combinarRaicesConstantes);
  if (m.op !== "*") return m;
  const factores: Nodo[] = [];
  const recoger = (v: Nodo) => {
    if (v.type === "ParenthesisNode") recoger(v.content);
    else if (v.op === "*") v.args.forEach(recoger);
    else factores.push(v);
  };
  recoger(m);
  let rad: Racional = rac(1n), cantidad = 0;
  const otros: Nodo[] = [];
  for (const f of factores) {
    const r = f.type === "FunctionNode" && f.fn?.name === "sqrt" ? constanteExacta(f.args[0]) : null;
    if (r && r.n > 0n) { rad = producto(rad,r); cantidad++; }
    else otros.push(f);
  }
  if (cantidad < 2 || rad.n * rad.d > 1000000000n) return m;
  const raiz = normalizarConstantesExactas(nodoDe(`sqrt(${rad.n}/${rad.d})`));
  return [raiz,...otros].reduce((a,b) => opNodo("*","multiply",[a,b]));
}
