import { type Expresion, type Condicion, aplicacion, simbolo, racional, producto, cociente, potencia, opuesto } from "../nucleo/expresion";
import { iguales } from "../nucleo/igualdad";
import { normalizar } from "../normal/canonica";
import { fichaDe } from "../registro/catalogo";
import { leerEntradaSimbolica } from "../io/leer/latex";
import { expresionExactaTexto } from "../presentacion/texto";
import { expresionExactaLatex } from "../presentacion/latex";
import { compilarRealRapido } from "../numeros/compiladorReal";
import { encerrarExpresionReal, verificarEvaluacionReal } from "../numeros/evaluacionReal";
import { conRecursos, extraerFraccion, type ResultadoExacto } from "../transformar/exactos/proveedores";
import { RecursosExactos, FalloProveedor, type OpcionesExactas } from "../transformar/exactos/recursos";
import { PolinomiosExactos } from "../transformar/exactos/polinomios";
import { calcularIntegral } from "../transformar/calculo/calculo";
import { verificarPrimitivaRealGeneral } from "./verificarDiferencial";
import { signoInfinitoTexto } from "./racionalTexto";
import { CERO, UNO, type Racional } from "../../math/racional";
import { plazoSeguridad } from "../ejecucion/plazoSeguridad";

/** A bounded family theorem, not a general asymptotic limit or integration
 * engine. It deliberately leaves the existing directional-limit contract alone. */
export interface CertificadoColaElemental {
  readonly convencion: "impropia-ordinaria-sin-valor-principal";
  readonly tipo: "valor" | "divergente";
  readonly regla: "exponencial-decreciente" | "crecimiento-exponencial" | "oscilacion-periodica" | "raiz-inversa-no-integrable";
  /** Bounded own-text witnesses are parsed by the existing own reader during
   * replay. Never trust a caller-supplied AST/hash or invent another validator. */
  readonly primitiva: string;
  readonly valor?: string;
}
export interface IntegralColaElementalPresentada {
  readonly certificado: CertificadoColaElemental;
  readonly texto: string | null;
  readonly latex: string | null;
  /** Separate binary64 projection, never the proof of equality. A nonzero
   * exact result may have no finite nonzero projection (underflow/overflow). */
  readonly numero: number | null;
}
const positivo: readonly Condicion[] = [{ tipo: "positivo", expr: simbolo("x") }];
const convencion = "impropia-ordinaria-sin-valor-principal" as const;
function no(m: string): never { throw new FalloProveedor("no-soportado", m); }
function sesion<T>(opciones: OpcionesExactas, f: (p: PolinomiosExactos) => T): ResultadoExacto<T> {
  return conRecursos(opciones, padre => {
    // Validate caller budgets first; a child cannot increase the parent's cap.
    const p = new PolinomiosExactos(new RecursosExactos({ recursos: padre.r, presupuesto: { milisegundos: plazoSeguridad(24) } }));
    const valor = f(p); p.r.paso(0); return valor;
  });
}
function leer(t: string): Expresion {
  if (typeof t !== "string" || t.length > 512) no("texto de cola fuera de 512 caracteres");
  const e = leerEntradaSimbolica(t, "lmath");
  return e?.expresion ?? no("sintaxis fuera de las colas elementales");
}
function fraccionTotal(e: Expresion, p: PolinomiosExactos) {
  const f = extraerFraccion(e, "x", p);
  if (f.denominador.length !== 1 || !f.denominador[0].n ||
      f.exclusiones.some(q => q.length !== 1 || !q[0].n)) no("argumento con exclusiones originales");
  return f;
}
function constante(t: string, p: PolinomiosExactos): Racional {
  const f = fraccionTotal(leer(t), p);
  if (f.numerador.length > 1) no("extremo racional constante requerido");
  return p.r.cociente(f.numerador[0] ?? CERO, f.denominador[0]);
}
function fuente(texto: string, inferior: string, superior: string, p: PolinomiosExactos) {
  if (typeof inferior !== "string" || typeof superior !== "string") no("extremos escritos requeridos");
  const ai = signoInfinitoTexto(inferior), bi = signoInfinitoTexto(superior);
  if (ai !== null && bi !== null && ai === bi) throw new FalloProveedor("entrada-invalida", "intervalo degenerado en infinito");
  if ((ai === null) === (bi === null)) no("una sola cola infinita requerida");
  const sentido = (ai ?? bi)!, extremo = constante(ai === null ? inferior : superior, p);
  const original = leer(texto); let e = normalizar(original), coeficiente = UNO;
  if (e.clase === "producto") {
    let atom: Expresion | undefined;
    for (const f of e.factores) {
      p.r.paso();
      if (f.clase === "literal" && f.numero.clase === "racional") coeficiente = p.r.producto(coeficiente, f.numero.valor);
      else { if (atom) no("producto de varias dependencias"); atom = f; }
    }
    e = atom ?? no("función elemental no constante requerida");
  }
  if (!coeficiente.n) no("coeficiente no nulo requerido");
  const q = e.clase === "potencia" && e.exponente.clase === "literal" && e.exponente.numero.clase === "racional" ? e.exponente.numero.valor : null;
  const raizInversa = e.clase === "potencia" && (q?.n === -1n && q.d === 1n && e.base.clase === "aplicacion" &&
    e.base.funcion === "sqrt" && e.base.args.length === 1 && e.base.args[0].clase === "simbolo" && e.base.args[0].nombre === "x" ||
    q?.n === -1n && q.d === 2n && e.base.clase === "simbolo" && e.base.nombre === "x");
  if (raizInversa) {
    if (sentido !== 1 || extremo.n <= 0n) no("raíz inversa: cola estrictamente positiva requerida");
    return { original, coeficiente, extremo, ai, sentido, familia: "raiz" as const };
  }
  const f = e.clase === "aplicacion" && ["exp", "sin", "cos"].includes(e.funcion) && e.args.length === 1 ? e
    : e.clase === "potencia" && e.base.clase === "constante" && e.base.nombre === "e"
      ? { funcion: "exp", args: [e.exponente] } : null;
  if (!f) no("familia fuera de las colas elementales admitidas");
  const af = fraccionTotal(f.args[0], p);
  if (af.numerador.length !== 2 || !af.numerador[1].n) no("argumento afín racional no constante requerido");
  const pendiente = p.r.cociente(af.numerador[1], af.denominador[0]);
  const base = fichaDe(f.funcion)?.primitiva?.(f.args);
  if (!base) no("primitiva registrada requerida");
  // A primitive is defined up to a constant. The exponential tail theorem
  // needs the anchored exp(u), whose decreasing limit is zero; a valid future
  // catalogue rule exp(u)+C must not be silently assigned a zero tail limit.
  if (f.funcion === "exp" && !iguales(normalizar(base), normalizar(aplicacion("exp", f.args))))
    no("primitiva exponencial sin anclaje de su límite");
  const primitiva = normalizar(producto([racional(coeficiente), cociente(base, racional(pendiente))]));
  const decae = f.funcion === "exp" && (pendiente.n > 0n ? 1 : -1) * sentido < 0;
  const regla = f.funcion !== "exp" ? "oscilacion-periodica" as const
    : decae ? "exponencial-decreciente" as const : "crecimiento-exponencial" as const;
  let valor: Expresion | undefined;
  if (decae) {
    const argumento = p.r.cociente(p.evaluar(af.numerador, extremo), af.denominador[0]);
    const enExp = aplicacion("exp", [racional(argumento)]);
    const clave = argumento.d === 1n ? String(argumento.n) : `${argumento.n}/${argumento.d}`;
    const notable = fichaDe("exp")?.valoresExactos?.get(clave);
    if (notable) {
      const peticion = { dominio: "real" as const, expresion: enExp, bitsAbsolutos: 16 };
      const valor = encerrarExpresionReal(peticion, { recursos: p.r });
      if (notable.clase !== "literal" || notable.numero.clase !== "racional" || valor.estado !== "calculado" ||
          p.r.comparar(valor.valor.inferior, notable.numero.valor) !== 0 ||
          p.r.comparar(valor.valor.superior, notable.numero.valor) !== 0 ||
          !verificarEvaluacionReal(peticion, valor.valor, { recursos: p.r })) no("valor notable no verificado");
    }
    const enExtremo = notable ?? enExp;
    const finito = producto([racional(coeficiente), cociente(enExtremo, racional(pendiente))]);
    valor = normalizar(ai === null ? opuesto(finito) : finito);
  }
  return { original, coeficiente, extremo, ai, sentido, familia: "afin" as const, primitiva, regla, valor };
}
type Fuente = ReturnType<typeof fuente>;
function comprobar(s: Fuente, v: CertificadoColaElemental, p: PolinomiosExactos): boolean {
  if (!v || v.convencion !== convencion || typeof v.primitiva !== "string" ||
      v.valor !== undefined && typeof v.valor !== "string") return false;
  const primitiva = leer(v.primitiva);
  if (s.familia === "raiz") {
    if (v.tipo !== "divergente" || v.regla !== "raiz-inversa-no-integrable" || v.valor !== undefined) return false;
    // The source is exactly c/sqrt(x) on x>0, c!=0; its antiderivative grows
    // without bound. No floating growth or near-integer exponent is a proof.
    return verificarPrimitivaRealGeneral(primitiva, s.original, "x", positivo, { recursos: p.r });
  }
  if (v.regla !== s.regla || v.tipo !== (s.valor ? "valor" : "divergente") ||
      !iguales(normalizar(primitiva), s.primitiva)) return false;
  if (s.valor ? v.valor !== expresionExactaTexto(s.valor) : v.valor !== undefined) return false;
  // Replay differentiation independently of the catalogue primitive builder.
  // exp(a*x+b) tends to zero iff a*tailDirection<0. A nonconstant sinusoidal
  // primitive has no ordinary tail limit, even when symmetric tails cancel.
  return verificarPrimitivaRealGeneral(primitiva, s.original, "x", [], { recursos: p.r });
}
export function verificarIntegralColaElementalTexto(texto: string, inferior: string, superior: string,
  certificado: CertificadoColaElemental, opciones: OpcionesExactas = {}): boolean {
  const r = sesion(opciones, p => comprobar(fuente(texto, inferior, superior, p), certificado, p));
  return r.estado === "calculado" && r.valor;
}
export function integralColaElementalTexto(texto: string, inferior: string, superior: string,
  opciones: OpcionesExactas = {}): ResultadoExacto<IntegralColaElementalPresentada> {
  return sesion(opciones, p => {
    const s = fuente(texto, inferior, superior, p);
    let certificado: CertificadoColaElemental;
    if (s.familia === "raiz") {
      const integrando = producto([racional(s.coeficiente), potencia(simbolo("x"), racional({ n: -1n, d: 2n }))]);
      const r = calcularIntegral({ tipo: "primitiva", variable: "x", integrando },
        { uso: "integrar", variable: "x", supuestos: [{ simbolo: "x", propiedad: "positivo" }] }, { recursos: p.r });
      if (r.estado !== "demostrada") {
        if (r.estado === "requiere-condiciones") no(r.motivo);
        throw new FalloProveedor(r.estado, r.motivo);
      }
      certificado = { convencion, tipo: "divergente", regla: "raiz-inversa-no-integrable", primitiva: expresionExactaTexto(r.primitiva) };
    } else certificado = { convencion, tipo: s.valor ? "valor" : "divergente", regla: s.regla,
      primitiva: expresionExactaTexto(s.primitiva), ...(s.valor ? { valor: expresionExactaTexto(s.valor) } : {}) };
    if (!comprobar(s, certificado, p)) { p.r.paso(0); no("primitiva de cola no verificada"); }
    if (!certificado.valor) return { certificado, texto: null, latex: null, numero: null };
    const salida = certificado.valor, latex = expresionExactaLatex(s.familia === "afin" ? s.valor! : no("valor de cola ausente"));
    const f = compilarRealRapido(salida, [], "finito"), numero = f?.();
    // All admitted exact exponential values are nonzero. Reject a zero caused
    // by a binary64 projection; retain the exact mathematical presentation.
    return { certificado, texto: salida, latex, numero: typeof numero === "number" && Number.isFinite(numero) && numero !== 0 ? numero : null };
  });
}
