import { type Expresion, entero, potencia } from "../nucleo/expresion";
import { fichaDe } from "../registro/catalogo";
import { type Consulta, type ContextoSimbolico, type Dictamen, type Propiedad } from "./contrato";
import { analizarSupuestos, prepararSupuestos, consultarEnRama, agregarDictamenes, intervaloDeSimbolo, type RamaSupuestos } from "./condiciones";
import { FalloProveedor, RecursosExactos } from "./exactos/recursos";
import {compararConstantesElementales} from "../numeros/compararElementales";

// Dominio abstracto de signos: nunca confundir no demostrado con falso.
const NEG = 1, CERO = 2, POS = 4, TODOS = 7;
const SIGNOS: Readonly<Partial<Record<Propiedad, number>>> = /* @__PURE__ */ (() => ({
  negativo: NEG, cero: CERO, positivo: POS, noNegativo: CERO | POS,
  noPositivo: NEG | CERO, noCero: NEG | POS,
}))();
interface Hechos { readonly definida: Dictamen; readonly signos: number; readonly entero: Dictamen }
const desconocidos: Hechos = { definida: "desconocido", signos: TODOS, entero: "desconocido" };
const conjuncion = (ds: readonly Dictamen[]): Dictamen =>
  ds.includes("refutado") ? "refutado" : ds.every(d => d === "demostrado") ? "demostrado" : "desconocido";

function mascaraSimbolo(nombre: string, c: ContextoSimbolico): number {
  return c.supuestos.filter(s => s.simbolo === nombre)
    .reduce((m, s) => m & (SIGNOS[s.propiedad] ?? TODOS), TODOS);
}

/** Detección completa de contradicciones SOLO en los predicados unarios de
 * signo de este fragmento. No pretende decidir sistemas de condiciones. */
export function supuestosConsistentes(c: ContextoSimbolico): boolean {
  return c.supuestos.every(s => mascaraSimbolo(s.simbolo, c) !== 0) &&
    (!c.condiciones || analizarSupuestos(c).estado !== "inconsistente");
}

function consultaSigno(m: number, deseados: number): Dictamen {
  if ((m & deseados) === 0) return "refutado";
  return (m & ~deseados) === 0 ? "demostrado" : "desconocido";
}

function combinarSignos(a: number, b: number, producto: boolean): number {
  let resultado = 0;
  for (const sa of [NEG, CERO, POS]) for (const sb of [NEG, CERO, POS]) {
    if (!(a & sa) || !(b & sb)) continue;
    if (producto) resultado |= sa === CERO || sb === CERO ? CERO : sa === sb ? POS : NEG;
    else resultado |= sa === CERO ? sb : sb === CERO ? sa : sa === sb ? sa : TODOS;
  }
  return resultado;
}

interface Entorno { readonly rama: RamaSupuestos; readonly recursos: RecursosExactos }
function hechos(e: Expresion, c: ContextoSimbolico, entorno?: Entorno): Hechos {
  const h = hechosBase(e, c, entorno);
  if (!entorno || h.definida !== "demostrado") return h;
  let signos = h.signos, enteroInferido = h.entero;
  try {
    for (const [op, signo] of [["<", NEG], ["=", CERO], [">", POS]] as const) {
      const d = consultarEnRama(e, op, entero(0), entorno.rama, entorno.recursos);
      if (d === "demostrado") signos &= signo;
      if (d === "refutado") signos &= ~signo;
    }
  } catch (error) {
    if (!(error instanceof FalloProveedor) || error.estado !== "no-soportado") throw error;
  }
  if (e.clase === "simbolo") {
    const { inferior: a, superior: b } = intervaloDeSimbolo(e.nombre, entorno.rama);
    if (a?.cerrado && b?.cerrado && a.valor.n === b.valor.n && a.valor.d === b.valor.d)
      enteroInferido = a.valor.d === 1n ? "demostrado" : "refutado";
  }
  return { ...h, signos, entero: enteroInferido };
}
function hechosBase(e: Expresion, c: ContextoSimbolico, entorno?: Entorno): Hechos {
  switch (e.clase) {
    case "literal": {
      if (e.numero.clase !== "racional") return desconocidos;
      const { n, d } = e.numero.valor;
      if (d <= 0n) return desconocidos;
      return { definida: "demostrado", signos: n < 0n ? NEG : n > 0n ? POS : CERO,
        entero: n % d === 0n ? "demostrado" : "refutado" };
    }
    case "simbolo": return {
      definida: "demostrado", signos: mascaraSimbolo(e.nombre, c),
      entero: c.supuestos.some(s => s.simbolo === e.nombre && s.propiedad === "entero") ? "demostrado" : "desconocido",
    };
    case "constante": return { definida: "demostrado", signos: POS, entero: "refutado" };
    case "suma": case "producto": {
      const prod = e.clase === "producto";
      const hs = (e.clase === "suma" ? e.sumandos : e.factores).map(h => hechos(h, c, entorno));
      return { definida: conjuncion(hs.map(h => h.definida)),
        signos: hs.reduce((m, h) => combinarSignos(m, h.signos, prod), prod ? POS : CERO),
        entero: hs.every(h => h.entero === "demostrado") ? "demostrado" : "desconocido" };
    }
    case "potencia": {
      const b = hechos(e.base, c, entorno), ex = hechos(e.exponente, c, entorno);
      let definida = conjuncion([b.definida, ex.definida]);
      if (e.exponente.clase === "literal" && e.exponente.numero.clase === "racional") {
        const { n, d } = e.exponente.numero.valor;
        // Los constructores públicos reciben racionales reducidos. La inspección
        // del motor comprueba esta precondición antes de consultar.
        if (n <= 0n) definida = conjuncion([definida, consultaSigno(b.signos, NEG | POS)]);
        if (d % 2n === 0n) definida = conjuncion([definida, consultaSigno(b.signos, CERO | POS)]);
        let signos = 0;
        if (n === 0n) signos = POS;
        else {
          if (b.signos & POS) signos |= POS;
          if ((b.signos & CERO) && n > 0n) signos |= CERO;
          if ((b.signos & NEG) && d % 2n === 1n) signos |= n % 2n === 0n ? POS : NEG;
        }
        return { definida, signos: signos || TODOS,
          entero: d === 1n && n > 0n && b.entero === "demostrado" ? "demostrado" : "desconocido" };
      }
      // Potencia real de base estrictamente positiva: exp(exponente*ln(base)).
      return { definida: definida === "refutado" ? "refutado"
        : definida === "demostrado" && consultaSigno(b.signos, POS) === "demostrado" ? "demostrado" : "desconocido",
        signos: b.signos === POS ? POS : TODOS, entero: "desconocido" };
    }
    case "aplicacion": {
      if (e.funcion === "atan2" && e.args.length === 2) {
        const [y,x]=e.args.map(h=>hechos(h,c,entorno));
        const noOrigen=y.signos===CERO&&x.signos===CERO?"refutado"
          :consultaSigno(y.signos,NEG|POS)==="demostrado"||consultaSigno(x.signos,NEG|POS)==="demostrado"?"demostrado":"desconocido";
        // Definedness at the negative axis is distinct from continuity there.
        // Both arguments must exist before any sign or zero conclusion.
        const signos=y.signos===POS?POS:y.signos===NEG?NEG:y.signos===CERO
          ?x.signos===POS?CERO:x.signos===NEG?POS:CERO|POS:TODOS;
        return {definida:conjuncion([y.definida,x.definida,noOrigen]),signos,entero:"desconocido"};
      }
      if (e.funcion === "potenciaReal" && e.args.length === 2) {
        const [base, exponente] = e.args;
        const b = hechos(base, c, entorno), ex = hechos(exponente, c, entorno);
        if (exponente.clase === "literal" && exponente.numero.clase === "racional") {
          const { n, d } = exponente.numero.valor;
          if (d === 1n) return hechos(potencia(base, exponente), c, entorno);
          return { definida: conjuncion([b.definida, ex.definida, consultaSigno(b.signos, n > 0n ? CERO | POS : POS)]),
            signos: (n > 0n && b.signos & CERO ? CERO : 0) | POS, entero: "desconocido" };
        }
        const entradas = conjuncion([b.definida, ex.definida]);
        return { definida: entradas === "refutado" ? "refutado"
          : entradas === "demostrado" && b.signos === POS ? "demostrado" : "desconocido",
          signos: b.signos === POS ? POS : TODOS, entero: "desconocido" };
      }
      if (e.funcion === "log" && e.args.length === 2) {
        const [arg, base] = e.args, a = hechos(arg, c, entorno), b = hechos(base, c, entorno);
        let baseNoUno: Dictamen = base.clase === "literal" && base.numero.clase === "racional"
          ? (base.numero.valor.n === base.numero.valor.d ? "refutado" : "demostrado")
          : base.clase === "constante" ? "demostrado" : "desconocido";
        if (baseNoUno === "desconocido" && entorno) {
          try { baseNoUno = consultarEnRama(base, "!=", entero(1), entorno.rama, entorno.recursos); }
          catch (error) { if (!(error instanceof FalloProveedor) || error.estado !== "no-soportado") throw error; }
        }
        return { definida: conjuncion([a.definida, b.definida, consultaSigno(a.signos, POS),
          consultaSigno(b.signos, POS), baseNoUno]), signos: TODOS, entero: "desconocido" };
      }
      if (e.args.length !== 1) return desconocidos;
      if (e.args[0].clase === "literal" && e.args[0].numero.clase === "racional" && e.args[0].numero.valor.n === 0n) {
        const exacto = fichaDe(e.funcion)?.valoresExactos?.get("0");
        if (exacto) return hechos(exacto, c, entorno);
      }
      const a = hechos(e.args[0], c, entorno);
      if (e.funcion === "sqrt") return {
        definida: conjuncion([a.definida, consultaSigno(a.signos, CERO | POS)]),
        signos: (a.signos & CERO ? CERO : 0) | (a.signos & POS ? POS : 0) || TODOS, entero: "desconocido",
      };
      if (e.funcion === "abs") return { definida: a.definida,
        signos: (a.signos & CERO ? CERO : 0) | (a.signos & (NEG | POS) ? POS : 0), entero: a.entero };
      if (e.funcion === "exp") return { definida: a.definida, signos: POS, entero: "desconocido" };
      if (e.funcion === "sin" || e.funcion === "cos") return { definida: a.definida, signos: TODOS, entero: "desconocido" };
      if (["cosh", "sech"].includes(e.funcion)) return { definida: a.definida, signos: POS, entero: "desconocido" };
      if (["sinh", "tanh", "asinh", "atan", "cbrt", "expm1"].includes(e.funcion)) return { definida: a.definida, signos: a.signos, entero: "desconocido" };
      if (["csch", "coth"].includes(e.funcion)) return { definida: conjuncion([a.definida, consultaSigno(a.signos, NEG | POS)]), signos: a.signos, entero: "desconocido" };
      if (e.funcion === "atanh") {
        const u = e.args[0];
        if (u.clase === "literal" && u.numero.clase === "racional") return { definida: u.numero.valor.n > -u.numero.valor.d && u.numero.valor.n < u.numero.valor.d ? "demostrado" : "refutado", signos: a.signos, entero: "desconocido" };
      }
      return desconocidos;
    }
    default: return desconocidos;
  }
}

/** Condiciones suficientes de regularidad en vecindades reales abiertas de
 * cada valoración admitida. No confundir definida en un punto con derivable. */
function regularidad(e: Expresion, q: "continua" | "derivable" | "analitica", c: ContextoSimbolico, entorno?: Entorno): Dictamen {
  const h = hechos(e, c, entorno);
  if (h.definida === "refutado") return "refutado";
  if (h.definida !== "demostrado") return "desconocido";
  const todos = (hs: readonly Expresion[]): Dictamen =>
    hs.every(a => regularidad(a, q, c, entorno) === "demostrado") ? "demostrado" : "desconocido";
  if (e.clase === "literal" || e.clase === "simbolo" || e.clase === "constante") return "demostrado";
  if (e.clase === "suma" || e.clase === "producto") return todos(e.clase === "suma" ? e.sumandos : e.factores);
  if (e.clase === "potencia") {
    const b = hechos(e.base, c, entorno), ex = e.exponente;
    if (ex.clase === "literal" && ex.numero.clase === "racional") {
      const k = ex.numero.valor;
      if ((k.d === 1n && k.n > 0n) || consultaSigno(b.signos, NEG | POS) === "demostrado") return todos([e.base]);
    }
    return consultaSigno(b.signos, POS) === "demostrado" ? todos([e.base, e.exponente]) : "desconocido";
  }
  if (e.clase === "aplicacion") {
    if (e.funcion === "atan2") {
      const y=hechos(e.args[0],c,entorno),x=hechos(e.args[1],c,entorno);
      // Sufficient open regions avoid the negative-axis branch cut and origin.
      return x.signos===POS||consultaSigno(y.signos,NEG|POS)==="demostrado"?todos(e.args):"desconocido";
    }
    if (e.funcion === "potenciaReal") {
      const ex = e.args[1];
      if (ex.clase === "literal" && ex.numero.clase === "racional" && ex.numero.valor.d === 1n)
        return regularidad(potencia(e.args[0], ex), q, c, entorno);
      return hechos(e.args[0], c, entorno).signos === POS ? todos(e.args) : "desconocido";
    }
    if (e.funcion === "abs" && q !== "continua" && consultaSigno(hechos(e.args[0], c, entorno).signos, NEG | POS) !== "demostrado") return "desconocido";
    if (e.funcion === "cbrt" && q !== "continua" && consultaSigno(hechos(e.args[0], c, entorno).signos, NEG | POS) !== "demostrado") return "desconocido";
    if (e.funcion === "sqrt" && hechos(e.args[0], c, entorno).signos !== POS) return "desconocido";
    return todos(e.args);
  }
  return "desconocido";
}

function consultaUnica(e: Expresion, q: Consulta, c: ContextoSimbolico, entorno?: Entorno): Dictamen {
  if (q === "continua" || q === "derivable" || q === "analitica") return regularidad(e, q, c, entorno);
  const h = hechos(e, c, entorno);
  if (q === "definida") return h.definida;
  if (h.definida !== "demostrado" || h.signos === 0) return "desconocido";
  return q === "entero" ? h.entero : consultaSigno(h.signos, SIGNOS[q]!);
}

/** Interna: requiere inspección de tamaño/fragmento antes de entrar. */
export function consultarHecho(e: Expresion, q: Consulta, c: ContextoSimbolico): Dictamen {
  if (!c.supuestos.every(s => mascaraSimbolo(s.simbolo, c) !== 0)) return "desconocido";
  if (!c.condiciones) {
    const d=consultaUnica(e,q,c);
    const mascara=SIGNOS[q as Propiedad];
    if(d!=="desconocido"||!mascara)return d;
    // A sign query without relational assumptions still needs certified
    // constant arithmetic, e.g. abs(exp(1)-3). Leave exact ASTs unchanged.
    try {
      const n=compararConstantesElementales(e,entero(0),new RecursosExactos({presupuesto:{bits:512}}));
      return n===undefined?d:consultaSigno(n<0?NEG:n>0?POS:CERO,mascara);
    }catch(error){if(error instanceof FalloProveedor)return "desconocido";throw error;}
  }
  const a = prepararSupuestos(c);
  if (a.estado !== "compatible") return "desconocido";
  try {
    return agregarDictamenes(a.ramas.map(rama => consultaUnica(e, q, c, { rama, recursos: a.recursos })));
  } catch (error) { if (error instanceof FalloProveedor) return "desconocido"; throw error; }
}
