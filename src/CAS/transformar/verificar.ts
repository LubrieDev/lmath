import { aplicacion, type Expresion } from "../nucleo/expresion";
import { iguales } from "../nucleo/igualdad";
import { type Consulta, type ContextoSimbolico, type Dictamen, type PresupuestoSimbolico,
  type Propuesta, type ResultadoTransformacion, type Validacion } from "./contrato";
import { enRuta, inspeccionar, LIMITES_SIMBOLICOS, presupuestoAdmisible, reemplazar } from "./estructura";
import { consultarHecho, supuestosConsistentes } from "./supuestos";
import { inferir } from "./inferencias";
import { formulaValida, copiarContexto } from "./condiciones";
import { LEYES_ELEMENTALES, certificarElemental } from "./elementales";
import { verificarCuadradoPolinomico } from "./cuadradosPolinomicos";

export function contextoValido(c: ContextoSimbolico): boolean {
  return ["presentar", "expandir", "factorizar", "integrar", "derivar", "resolver", "sistema", "desigualdad", "limite", "evaluar"].includes(c.uso) &&
    c.variable.length > 0 && c.variable.length <= 1024 && (!c.condiciones || formulaValida(c.condiciones)) && c.supuestos.length <= 256 && c.supuestos.every(s => s.simbolo.length > 0 && s.simbolo.length <= 1024 &&
      ["positivo", "noNegativo", "negativo", "noPositivo", "noCero", "cero", "entero"].includes(s.propiedad));
}

export function consultarSupuesto(e: Expresion, q: Consulta, c: ContextoSimbolico): Dictamen {
  if (!contextoValido(c) || !inspeccionar(e, LIMITES_SIMBOLICOS).valida) return "desconocido";
  return consultarHecho(e, q, c);
}

/** Reproduce la inferencia del certificado sobre el ORIGINAL y compara toda la
 * estructura final. Un id de regla, un hash o una prueba numérica no bastan. */
export function verificarCandidato(original: Expresion, propuesta: Propuesta, c: ContextoSimbolico,
  p: PresupuestoSimbolico = LIMITES_SIMBOLICOS): Validacion {
  const rechazar = (motivo: string): Validacion => ({ estado: "rechazada", motivo });
  if (!presupuestoAdmisible(p)) return rechazar("presupuesto inválido");
  if (!contextoValido(c) || !supuestosConsistentes(c)) return rechazar("supuestos inválidos o inconsistentes");
  if (!inspeccionar(original, p).valida || !inspeccionar(propuesta.resultado, p).valida)
    return rechazar("fragmento o presupuesto no admitido");
  if (propuesta.ruta.length > p.profundidadAST) return rechazar("ruta excesiva");
  const sub = enRuta(original, propuesta.ruta);
  if (!sub) return rechazar("ruta inválida");
  if (propuesta.subresultado && !inspeccionar(propuesta.subresultado, p).valida) return rechazar("testigo local fuera del fragmento");
  const destino = propuesta.subresultado ?? enRuta(propuesta.resultado, propuesta.ruta);
  const elemental = LEYES_ELEMENTALES.includes(propuesta.ley);
  // Polynomial radical proposals are checked by squaring the offered expression,
  // independently of the generator's triangular square-root reconstruction.
  const raizSimple = propuesta.ley === "raiz-cuadrado" ? raizEstructural(sub) : null;
  const raizPolinomica = propuesta.ley === "raiz-cuadrado" && destino && !raizSimple && verificarCuadradoPolinomico(sub, destino, p);
  const esperado = raizSimple ?? (raizPolinomica ? destino : elemental ? destino && certificarElemental(sub, destino, propuesta.ley, c) ? destino : null
    : propuesta.ley === "raiz-cuadrado" ? null : inferir(sub, propuesta.ley, c, p));
  if (!esperado) return rechazar("identidad no aplicable o condiciones no demostradas");
  const completo = reemplazar(original, propuesta.ruta, esperado);
  if (!inspeccionar(completo, p).valida || !iguales(completo, propuesta.resultado)) return rechazar("el resultado no corresponde al certificado");
  const contexto = copiarContexto(c);
  return { estado: "demostrada", evidencia: { ley: propuesta.ley, ruta: [...propuesta.ruta],
    supuestos: contexto.supuestos, ...(contexto.condiciones ? { condiciones: contexto.condiciones } : {}),
    relacion: "igualdad-de-funciones-parciales-reales" } };
}

function raizEstructural(e: Expresion): Expresion | null {
  if (e.clase !== "aplicacion" || e.funcion !== "sqrt" || e.args.length !== 1) return null;
  const a = e.args[0];
  return a.clase === "potencia" && a.exponente.clase === "literal" && a.exponente.numero.clase === "racional"
    && a.exponente.numero.valor.n === 2n && a.exponente.numero.valor.d === 1n ? aplicacion("abs", [a.base]) : null;
}

/** Verificación final independiente de la búsqueda. El contexto de referencia
 * se recibe del consumidor: no se adoptan los supuestos de una traza externa.
 * "Desconocida" no se convierte en prueba porque la traza esté vacía. */
export function verificarTrayectoria(original: Expresion, resultado: Pick<ResultadoTransformacion, "expresion" | "pasos">,
  contexto: ContextoSimbolico, p: PresupuestoSimbolico = LIMITES_SIMBOLICOS): boolean {
  if (!presupuestoAdmisible(p) || !contextoValido(contexto) || !supuestosConsistentes(contexto) || resultado.pasos.length > p.candidatos ||
      !inspeccionar(original, p).valida || !inspeccionar(resultado.expresion, p).valida) return false;
  let actual = original;
  for (const paso of resultado.pasos) {
    if (!inspeccionar(paso.origen, p).valida || !iguales(actual, paso.origen) ||
        verificarCandidato(actual, paso.propuesta, contexto, p).estado !== "demostrada") return false;
    actual = paso.propuesta.resultado;
  }
  return iguales(actual, resultado.expresion);
}
