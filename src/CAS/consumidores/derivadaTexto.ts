import { type Expresion, entero, racional, simbolo, suma, producto, potencia } from "../nucleo/expresion";
import { leerEntradaSimbolica } from "../io/leer/latex";
import { ejecutarProveedorExacto } from "../transformar/exactos/proveedores";
import { verificarProveedorExacto } from "../transformar/exactos/verificar";
import { verificarDerivadaReal } from "../transformar/calculo/calculo";
import { type OpcionesExactas, type PresupuestoExacto, presupuestoExactoDe, RecursosExactos, FalloProveedor } from "../transformar/exactos/recursos";
import { type Racional } from "../../math/racional";
import { type ContextoSimbolico } from "../transformar/contrato";
import { expresionExactaLatex } from "../presentacion/latex";
import type { DiferencialGeneral } from "./diferencialGeneral";
import { plazoSeguridad } from "../ejecucion/plazoSeguridad";

/** Primera capacidad productiva. Los techos limitan también el trabajo síncrono;
 * no sustituyen un worker ni constituyen una garantía de tiempo real. */
export const LIMITES_DERIVADA_TEXTO = /* @__PURE__ */ Object.freeze({
  caracteres: 256, cifras: 24, operaciones: 12000, grado: 8, bits: 128,
  celdas: 4096, nodos: 400, profundidad: 12, milisegundos: plazoSeguridad(32),
});
const contexto: ContextoSimbolico = { uso: "derivar", variable: "x", supuestos: [] };
export type ResultadoDerivadaTexto =
  | { readonly estado: "verificada"; readonly original: Expresion; readonly derivada: Expresion;
      readonly texto: string; readonly latex: string; readonly operador: string; readonly operadorOriginal: string;
      readonly diferencial?: DiferencialGeneral;
      readonly procedencia: { readonly tipo: "texto-exacto"; readonly texto: string; readonly perfil: "lmath" } }
  | { readonly estado: "no-soportado"; readonly motivo: string }
  | { readonly estado: "conservada"; readonly motivo: string; readonly operadorOriginal: string };

/** Admisión estructural anterior a la expansión. Solo funciones totales ℚ[x]:
 * potencias enteras positivas y divisiones por literales racionales no nulos.
 * x^0, cancelaciones con agujeros y potencias decimales quedan fuera. */
function gradoAdmitido(e: Expresion, cuenta: { nodos: number }, profundidad = 1): number | null {
  if (++cuenta.nodos > LIMITES_DERIVADA_TEXTO.nodos || profundidad > LIMITES_DERIVADA_TEXTO.profundidad) return null;
  if (e.clase === "literal") return e.numero.clase === "racional" ? 0 : null;
  if (e.clase === "simbolo") return e.nombre === "x" ? 1 : null;
  if (e.clase === "suma" || e.clase === "producto") {
    let grado = 0;
    for (const h of e.clase === "suma" ? e.sumandos : e.factores) {
      const g = gradoAdmitido(h, cuenta, profundidad + 1);
      if (g === null) return null;
      grado = e.clase === "suma" ? Math.max(grado, g) : grado + g;
      if (grado > LIMITES_DERIVADA_TEXTO.grado) return null;
    }
    return grado;
  }
  if (e.clase !== "potencia" || e.exponente.clase !== "literal" || e.exponente.numero.clase !== "racional") return null;
  const q = e.exponente.numero.valor;
  if (q.d !== 1n || q.n === 0n || q.n > 8n || q.n < -1n) return null;
  if (++cuenta.nodos > LIMITES_DERIVADA_TEXTO.nodos) return null;
  if (q.n === -1n) return e.base.clase === "literal" && e.base.numero.clase === "racional" && e.base.numero.valor.n !== 0n
    ? gradoAdmitido(e.base, cuenta, profundidad + 1) : null;
  const g = gradoAdmitido(e.base, cuenta, profundidad + 1);
  return g !== null && g * Number(q.n) <= 8 ? g * Number(q.n) : null;
}

function materializar(p: readonly Racional[]): { expresion: Expresion; texto: string; latex: string } {
  const terminos: Expresion[] = [], textos: string[] = [], formulas: string[] = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i]; if (q.n === 0n) continue;
    const negativo = q.n < 0n, magnitud = { n: negativo ? -q.n : q.n, d: q.d };
    const unidad = magnitud.n === magnitud.d;
    const variable = i === 0 ? null : i === 1 ? simbolo("x") : potencia(simbolo("x"), entero(i));
    terminos.push(variable ? unidad && !negativo ? variable : producto([racional(q), variable]) : racional(q));
    const coef = q.d === 1n ? magnitud.n.toString() : `(${magnitud.n} / ${q.d})`;
    const v = i === 0 ? "" : i === 1 ? "x" : `x ^ ${i}`;
    const texV = i === 0 ? "" : i === 1 ? "x" : `x^{${i}}`;
    const texQ = expresionExactaLatex(racional(magnitud));
    const cuerpo = v ? `${unidad ? "" : coef + " * "}${v}` : coef;
    const tex = texV ? `${unidad ? "" : texQ}${texV}` : texQ;
    textos.push(`${textos.length ? negativo ? " - " : " + " : negativo ? "-" : ""}${cuerpo}`);
    formulas.push(`${formulas.length ? negativo ? "-" : "+" : negativo ? "-" : ""}${tex}`);
  }
  return { expresion: terminos.length ? terminos.length === 1 ? terminos[0] : suma(terminos) : entero(0),
    texto: textos.join("") || "0", latex: formulas.join("") || "0" };
}

/** Lee texto declarado exacto; nunca importa nodos o resultados numéricos externos.
 * Solo `no-soportado` permite compatibilidad heredada. Una entrada admitida que
 * agota recursos o no obtiene prueba se conserva sin degradarse a mathjs. */
export function derivarPolinomioTexto(texto: string, opciones: OpcionesExactas = {}): ResultadoDerivadaTexto {
  if (texto.length > LIMITES_DERIVADA_TEXTO.caracteres || /\d{25}/.test(texto) ||
      /[^0-9x.\s+*/^(){}-]/.test(texto.replace(/\\(?:frac|cdot|times|left|right)/g, "")))
    return { estado: "no-soportado", motivo: "texto fuera de la gramática acotada" };
  let grupos = 0;
  for (const c of texto) {
    if (c === "(" || c === "{") {
      if (++grupos > LIMITES_DERIVADA_TEXTO.profundidad) return { estado: "no-soportado", motivo: "agrupación excesiva" };
    } else if (c === ")" || c === "}") grupos--;
  }
  const entrada = leerEntradaSimbolica(texto, "lmath");
  if (!entrada || gradoAdmitido(entrada.expresion, { nodos: 0 }) === null)
    return { estado: "no-soportado", motivo: "fuera de los polinomios totales de grado hasta ocho" };
  const operadorOriginal = expresionExactaLatex(entrada.expresion);
  const conservar = (motivo: string): ResultadoDerivadaTexto => ({ estado: "conservada", motivo, operadorOriginal });
  try {
    const solicitados = presupuestoExactoDe(opciones.presupuesto);
    const presupuesto = Object.fromEntries(Object.keys(solicitados).map(k => [k,
      Math.min(solicitados[k as keyof PresupuestoExacto], LIMITES_DERIVADA_TEXTO[k as keyof PresupuestoExacto])])) as unknown as PresupuestoExacto;
    let ahora = opciones.reloj;
    if (!opciones.recursos) {
      const reloj = opciones.reloj ?? (() => performance.now()); let anterior = reloj();
      if (!Number.isFinite(anterior)) throw new FalloProveedor("entrada-invalida", "reloj no finito");
      ahora = () => {
        const t = reloj();
        if (!Number.isFinite(t) || t < anterior) throw new FalloProveedor("entrada-invalida", "reloj no monótono");
        anterior = t; return t;
      };
    }
    const r = new RecursosExactos({ presupuesto, reloj: ahora,
      cancelado: opciones.cancelado, recursos: opciones.recursos });
    // Extracción, comprobación, coeficientes, prueba diferencial y presentación
    // consumen la misma sesión; un subalgoritmo no recupera presupuesto agotado.
    const opt: OpcionesExactas = { recursos: r };
    const peticion = { operacion: "polinomio" as const, expresion: entrada.expresion, variable: "x" };
    const extraido = ejecutarProveedorExacto(peticion, opt);
    if (extraido.estado !== "calculado" || extraido.valor.operacion !== "polinomio")
      return conservar("extracción exacta incompleta");
    if (verificarProveedorExacto(peticion, extraido.valor, opt).estado !== "demostrada")
      return conservar("extracción no verificada");
    const p = extraido.valor.polinomio;
    const derivada = p.slice(1).map((q, i) => r.producto(q, r.racional(BigInt(i + 1))));
    const salida = materializar(derivada), original = materializar(p);
    // Verificador por producto/cadena, independiente del cálculo de coeficientes.
    if (!verificarDerivadaReal(entrada.expresion, salida.expresion, contexto, opt))
      return conservar("derivada no verificada en todo el eje real");
    const vuelta = leerEntradaSimbolica(salida.texto, "lmath");
    if (!vuelta || verificarProveedorExacto({ operacion: "polinomio", expresion: vuelta.expresion, variable: "x" },
      { operacion: "polinomio", variable: "x", polinomio: derivada }, opt).estado !== "demostrada")
      return conservar("serialización no verificada");
    r.paso(0); // plazo común hasta terminar también la presentación
    return { estado: "verificada", original: entrada.expresion, derivada: salida.expresion,
      texto: salida.texto, latex: salida.latex, operador: original.latex, operadorOriginal,
      procedencia: { tipo: "texto-exacto", texto, perfil: "lmath" } };
  } catch (e) {
    if (e instanceof FalloProveedor) return conservar(`${e.estado}: ${e.motivo}`);
    throw e;
  }
}
