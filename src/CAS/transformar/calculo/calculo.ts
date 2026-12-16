import { type Expresion, entero, simbolo, constante, suma, producto, potencia, aplicacion, resta, cociente, contieneSimbolo, hijos } from "../../nucleo/expresion";
import { type ContextoSimbolico, type FormulaSupuestos } from "../contrato";
import { contextoValido } from "../verificar";
import { copiarContexto, analizarSupuestos } from "../condiciones";
import { type OpcionesExactas, type EstadisticasExactas, RecursosExactos, FalloProveedor } from "../exactos/recursos";
import { AlgebraReal, argumentoNatural } from "./algebraReal";

export type PeticionCalculo =
  | { readonly tipo: "primitiva"; readonly variable: string; readonly integrando: Expresion }
  | { readonly tipo: "integral-propia"; readonly variable: string; readonly integrando: Expresion;
      readonly inferior: Expresion; readonly superior: Expresion };
export type ResultadoCalculo =
  | { readonly estado: "demostrada"; readonly primitiva: Expresion; readonly valor?: Expresion;
      readonly certificado: "derivacion-simbolica" | "teorema-fundamental-intervalo-positivo";
      readonly dominioPrimitiva: "contexto-del-consumidor" | "eje-real-positivo";
      readonly contexto: ContextoSimbolico; readonly estadisticas: EstadisticasExactas }
  | { readonly estado: "requiere-condiciones" | "no-soportado" | "presupuesto" | "cancelado" | "entrada-invalida"; readonly motivo: string };
export type ResultadoAlgebraReal =
  | { readonly estado: "demostrada"; readonly expresion: Expresion; readonly contexto: ContextoSimbolico; readonly estadisticas: EstadisticasExactas }
  | Exclude<ResultadoCalculo, { estado: "demostrada" }>;

function fallo(motivo: string): never { throw new FalloProveedor("no-soportado", motivo); }
function condicion(motivo: string): never { throw new CondicionPendiente(motivo); }
class CondicionPendiente extends Error {}
function dependeFormula(f: FormulaSupuestos, v: string): boolean {
  if (f.tipo === "intervalo") return f.simbolo === v;
  if (f.tipo === "comparacion") return [f.izquierda, f.derecha].some(e => contieneSimbolo(e, v));
  return f.condiciones.some(h => dependeFormula(h, v));
}
function contexto(c: ContextoSimbolico, r: RecursosExactos): ContextoSimbolico {
  r.paso();
  if (!contextoValido(c) || analizarSupuestos(c).estado !== "compatible")
    throw new FalloProveedor("entrada-invalida", "contexto inválido, contradictorio o fuera del fragmento");
  return copiarContexto(c);
}
function entorno(s: PeticionCalculo, c: ContextoSimbolico, r: RecursosExactos): AlgebraReal {
  c = contexto(c, r);
  if (!["primitiva", "integral-propia"].includes(s.tipo)) throw new FalloProveedor("entrada-invalida", "operación de cálculo inválida");
  if (s.variable !== c.variable) throw new FalloProveedor("entrada-invalida", "variable incompatible");
  if (c.condiciones && dependeFormula(c.condiciones, s.variable)) condicion("restricciones sobre la variable requieren análisis del intervalo/entorno");
  const sv = c.supuestos.filter(h => h.simbolo === s.variable);
  if (s.tipo === "integral-propia") {
    if (sv.length) condicion("los supuestos de un símbolo libre no se heredan en la variable ligada de integración");
    for (const limite of [s.inferior, s.superior]) {
      const a = new AlgebraReal(c, r); a.validar(limite);
      if (contieneSimbolo(limite, s.variable)) throw new FalloProveedor("entrada-invalida", "límite dependiente de la variable ligada");
      if (!a.definida(limite) || !a.positivo(limite)) condicion("extremos finitos estrictamente positivos");
    }
    // Todo el segmento (también cuando se invierten extremos o coinciden) queda
    // dentro del abierto x>0. Los parámetros mantienen su contexto original.
    c = copiarContexto({ ...c, supuestos: [...c.supuestos, { simbolo: s.variable, propiedad: "positivo" }] });
  } else if (sv.some(h => !["positivo", "negativo", "noCero"].includes(h.propiedad)))
    condicion("la primitiva necesita un entorno abierto en la variable");
  const a = new AlgebraReal(c, r); a.validar(s.integrando);
  if (!a.definida(s.integrando)) condicion("dominio del integrando no demostrado");
  return a;
}

/** Reglas generales; no conoce parámetros a,b,c,d ni una familia integral. */
function prepararPotencias(e: Expresion, a: AlgebraReal): Expresion {
  a.r.paso();
  a.r.reservar(hijos(e).length);
  if (e.clase === "suma") return suma(e.sumandos.map(h => prepararPotencias(h, a)));
  if (e.clase === "producto") return producto(e.factores.map(h => prepararPotencias(h, a)));
  if (e.clase !== "potencia" && !(e.clase === "aplicacion" && e.funcion === "potenciaReal")) return e;
  const [b, q] = e.clase === "potencia" ? [e.base, e.exponente] : e.args;
  const k = a.normal(q);
  if (k.clase === "literal" && k.numero.clase === "racional" && k.numero.valor.d === 1n) {
    if (b.clase === "producto") return producto(b.factores.map(h => prepararPotencias(potencia(h, k), a)));
    const interior = b.clase === "potencia" ? [b.base, b.exponente] : b.clase === "aplicacion" && b.funcion === "potenciaReal" ? b.args : null;
    if (interior && a.positivo(interior[0])) return prepararPotencias(potencia(interior[0], a.normal(producto([interior[1], k]))), a);
  }
  return potencia(b, k);
}
function integrar(e: Expresion, v: string, a: AlgebraReal): Expresion {
  a.r.paso();
  a.r.reservar(hijos(e).length + 4);
  const x = simbolo(v);
  if (!contieneSimbolo(e, v)) return producto([e, x]);
  if (e.clase === "suma") return suma(e.sumandos.map(h => integrar(h, v, a)));
  if (e.clase === "producto") {
    const constantes = e.factores.filter(h => !contieneSimbolo(h, v)), variables = e.factores.filter(h => contieneSimbolo(h, v));
    if (variables.length !== 1) fallo("producto con varias dependencias: necesita otra regla de integración");
    return producto([...constantes, integrar(variables[0], v, a)]);
  }
  if (e.clase === "simbolo" && e.nombre === v) return cociente(potencia(x, entero(2)), entero(2));
  const pq = e.clase === "potencia" ? [e.base, e.exponente]
    : e.clase === "aplicacion" && e.funcion === "potenciaReal" ? e.args : null;
  if (pq && pq[0].clase === "simbolo" && pq[0].nombre === v && !contieneSimbolo(pq[1], v)) {
    const q = a.normal(pq[1]), k = suma([q, entero(1)]);
    if (a.equivalentes(q, entero(-1))) {
      if (!a.positivo(x)) condicion("ln(x) necesita x>0 en este fragmento");
      return aplicacion("log", [x, constante("e")]);
    }
    if (!a.noCero(k)) condicion("exponente más uno no nulo");
    const kl = a.normal(k);
    return cociente(potencia(x, kl), kl);
  }
  fallo("integrando fuera de las reglas de constantes/sumas/potencias");
}

/** Diferenciador separado de la generación de primitivas. La comprobación de
 * dominio/regularidad se efectúa además de la identidad del anillo. */
function derivar(e: Expresion, v: string, a: AlgebraReal): Expresion {
  a.r.paso();
  if (!contieneSimbolo(e, v)) return entero(0);
  if (e.clase === "simbolo") return entero(1);
  if (e.clase === "suma") { a.r.reservar(e.sumandos.length); return suma(e.sumandos.map(h => derivar(h, v, a))); }
  if (e.clase === "producto") {
    a.r.reservar(e.factores.length * (e.factores.length + 1));
    return suma(e.factores.map((h, i) => producto(e.factores.map((f, j) => i === j ? derivar(h, v, a) : f))));
  }
  const pq = e.clase === "potencia" ? [e.base, e.exponente]
    : e.clase === "aplicacion" && e.funcion === "potenciaReal" ? e.args : null;
  if (pq?.[1].clase === "literal" && pq[1].numero.clase === "racional" && pq[1].numero.valor.n === pq[1].numero.valor.d)
    return derivar(pq[0], v, a); // evita fabricar 0^0 al derivar u^1 en u=0
  if (pq && !contieneSimbolo(pq[1], v))
    return producto([pq[1], potencia(pq[0], a.normal(resta(pq[1], entero(1)))), derivar(pq[0], v, a)]);
  if (e.clase === "aplicacion" && argumentoNatural(e)) return cociente(derivar(e.args[0], v, a), e.args[0]);
  fallo("derivación fuera del fragmento");
}
/** Condición suficiente de continuidad y diferenciabilidad en este fragmento. */
function regular(e: Expresion, v: string, a: AlgebraReal): boolean {
  a.r.paso();
  if (!a.definida(e)) return false;
  if (!contieneSimbolo(e, v)) return true; // parámetro definido constante en v
  if (e.clase === "simbolo") return true;
  if (e.clase === "suma" || e.clase === "producto") return hijos(e).every(h => regular(h, v, a));
  if (e.clase === "potencia" || e.clase === "aplicacion" && e.funcion === "potenciaReal") {
    const [b, q] = e.clase === "potencia" ? [e.base, e.exponente] : e.args;
    if (contieneSimbolo(q, v)) return false;
    if (!regular(b, v, a)) return false;
    const k = q.clase === "literal" && q.numero.clase === "racional" ? q.numero.valor : null;
    return k?.d === 1n ? k.n > 0n || a.noCero(b) : a.positivo(b);
  }
  return e.clase === "aplicacion" && !!argumentoNatural(e) && a.positivo(e.args[0]) && regular(e.args[0], v, a);
}
function sustituir(e: Expresion, v: string, por: Expresion, a: AlgebraReal): Expresion {
  a.r.paso();
  if (!contieneSimbolo(e, v)) return e;
  if (e.clase === "simbolo") return por;
  a.r.reservar(hijos(e).length);
  const hs = hijos(e).map(h => sustituir(h, v, por, a));
  switch (e.clase) {
    case "suma": return suma(hs);
    case "producto": return producto(hs);
    case "potencia": return potencia(hs[0], hs[1]);
    case "aplicacion": return aplicacion(e.funcion, hs);
    default: return e;
  }
}
function comprobar(s: PeticionCalculo, primitiva: Expresion, valor: Expresion | undefined, a: AlgebraReal): boolean {
  a.validar(primitiva);
  if (!regular(s.integrando, s.variable, a)) fallo("continuidad del integrando no demostrada");
  if (!regular(primitiva, s.variable, a)) fallo("derivabilidad de la primitiva no demostrada");
  const d = derivar(primitiva, s.variable, a); a.validar(d);
  if (!a.equivalentes(d, s.integrando)) fallo("la derivada no coincide simbólicamente con el integrando");
  if (s.tipo === "primitiva") return valor === undefined;
  if (!valor) return false;
  a.validar(valor);
  if (contieneSimbolo(valor, s.variable) || !a.definida(valor)) return false;
  const superior = sustituir(primitiva, s.variable, s.superior, a), inferior = sustituir(primitiva, s.variable, s.inferior, a);
  a.validar(superior); a.validar(inferior);
  if (!a.definida(superior) || !a.definida(inferior)) fallo("primitiva no definida en los extremos");
  return a.equivalentes(resta(superior, inferior), valor);
}
function capturar(e: unknown): Exclude<ResultadoCalculo, { estado: "demostrada" }> {
  if (e instanceof CondicionPendiente) return { estado: "requiere-condiciones", motivo: e.message };
  if (e instanceof FalloProveedor) return { estado: e.estado, motivo: e.motivo };
  throw e;
}
export function calcularIntegral(s: PeticionCalculo, c: ContextoSimbolico, opciones: OpcionesExactas = {}): ResultadoCalculo {
  try {
    const r = new RecursosExactos(opciones), a = entorno(s, c, r);
    const preparado = prepararPotencias(s.integrando, a); a.validar(preparado);
    if (!a.definida(preparado) || !a.equivalentes(s.integrando, preparado)) fallo("preparación de potencias sin dominio/identidad");
    const primitiva = integrar(preparado, s.variable, a); a.validar(primitiva);
    const valor = s.tipo === "integral-propia" ? a.normal(resta(sustituir(primitiva, s.variable, s.superior, a), sustituir(primitiva, s.variable, s.inferior, a))) : undefined;
    if (!comprobar(s, primitiva, valor, a)) fallo("el candidato no supera diferenciación/dominio/extremos");
    return { estado: "demostrada", primitiva, ...(valor ? { valor } : {}), contexto: copiarContexto(c),
      dominioPrimitiva: s.tipo === "primitiva" ? "contexto-del-consumidor" : "eje-real-positivo",
      certificado: s.tipo === "primitiva" ? "derivacion-simbolica" : "teorema-fundamental-intervalo-positivo", estadisticas: { ...r.estadisticas } };
  } catch (e) { return capturar(e); }
}
/** El verificador toma petición/contexto del consumidor. No adopta hipótesis,
 * primitivas ni valores de la generación como pruebas por sí mismos. */
export function verificarCalculo(s: PeticionCalculo, resultado: ResultadoCalculo, c: ContextoSimbolico, opciones: OpcionesExactas = {}): boolean {
  if (resultado.estado !== "demostrada" || resultado.certificado !== (s.tipo === "primitiva" ? "derivacion-simbolica" : "teorema-fundamental-intervalo-positivo")) return false;
  if (resultado.dominioPrimitiva !== (s.tipo === "primitiva" ? "contexto-del-consumidor" : "eje-real-positivo")) return false;
  try { return comprobar(s, resultado.primitiva, resultado.valor, entorno(s, c, new RecursosExactos(opciones))); }
  catch (e) { capturar(e); return false; }
}
export function transformarReal(e: Expresion, c: ContextoSimbolico, opciones: OpcionesExactas = {}): ResultadoAlgebraReal {
  try {
    const r = new RecursosExactos(opciones), a = new AlgebraReal(contexto(c, r), r); a.validar(e);
    if (!a.definida(e)) condicion("dominio de la expresión no demostrado");
    const expresion = a.normal(e); a.validar(expresion);
    if (!a.definida(expresion) || !a.equivalentes(e, expresion)) fallo("transformación sin dominio/identidad comprobados");
    return { estado: "demostrada", expresion, contexto: copiarContexto(c), estadisticas: { ...r.estadisticas } };
  } catch (error) { return capturar(error); }
}
export function verificarIgualdadReal(original: Expresion, resultado: Expresion, c: ContextoSimbolico, opciones: OpcionesExactas = {}): boolean {
  try {
    const r = new RecursosExactos(opciones), a = new AlgebraReal(contexto(c, r), r);
    a.validar(original); a.validar(resultado);
    return a.definida(original) && a.definida(resultado) && a.equivalentes(original, resultado);
  } catch (e) { capturar(e); return false; }
}

/** Comprueba una derivada propuesta sin adoptar las hipótesis del generador.
 * El fragmento exige que ambas expresiones estén definidas en el entorno abierto
 * del consumidor; una igualdad puntual no autoriza esta operación. */
export function verificarDerivadaReal(original: Expresion, resultado: Expresion, c: ContextoSimbolico, opciones: OpcionesExactas = {}): boolean {
  if (!c.variable || c.uso !== "derivar") return false;
  try {
    const a = entorno({ tipo: "primitiva", variable: c.variable, integrando: original }, c, new RecursosExactos(opciones));
    a.validar(resultado);
    if (!regular(original, c.variable, a) || !a.definida(resultado)) return false;
    const d = derivar(original, c.variable, a); a.validar(d);
    return a.definida(d) && a.equivalentes(d, resultado);
  } catch (e) { capturar(e); return false; }
}
