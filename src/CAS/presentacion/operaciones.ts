import { type PeticionOperacionExpresion, type OperacionExpresionExacta, verificarOperacionExpresion } from "../algebra/operacionesExpresion";
import { type Condicion } from "../nucleo/expresion";
import { expresionExactaTexto } from "./texto";
import { expresionExactaLatex, ErrorPresentacion, LIMITES_PRESENTACION } from "./latex";
import { conRecursos, type ResultadoExacto } from "../transformar/exactos/proveedores";
import { FalloProveedor, type OpcionesExactas } from "../transformar/exactos/recursos";

export interface PresentacionOperacionExpresion {
  /** Fórmula completa para mostrar, incluidas todas las condiciones originales. */
  readonly texto: string;
  readonly latex: string;
  /** Solo una expresión sin condiciones es texto escalar reutilizable. No
   * enviar la presentación con ';' al parser ni separar el cuerpo de su dominio. */
  readonly reutilizableComoEscalar: boolean;
}
export function presentarOperacionExpresion(s: PeticionOperacionExpresion, v: OperacionExpresionExacta,
  opciones: OpcionesExactas = {}): ResultadoExacto<PresentacionOperacionExpresion> {
  return conRecursos(opciones, p => {
    if (!verificarOperacionExpresion(s, v, { recursos: p.r })) {
      p.r.paso(0); // conservar presupuesto/cancelación de la prueba, si agotó la sesión
      throw new FalloProveedor("entrada-invalida", "operación sin verificación completa");
    }
    try {
      const cuerpo = v.expresion.clase === "condicionado" ? v.expresion.cuerpo : v.expresion;
      const condiciones: { texto: string; latex: string }[] = [];
      const escribir = (c: Condicion): void => {
        p.r.paso();
        if (c.tipo === "y") { c.partes.forEach(escribir); return; }
        if (c.tipo !== "noCero") throw new FalloProveedor("no-soportado", "condición fuera de las operaciones racionales");
        condiciones.push({ texto: `${expresionExactaTexto(c.expr)} != 0`, latex: `${expresionExactaLatex(c.expr)}\\ne0` });
      };
      if (v.expresion.clase === "condicionado") escribir(v.expresion.condicion);
      const texto = [expresionExactaTexto(cuerpo), ...condiciones.map(c => c.texto)].join("; ");
      const latex = [expresionExactaLatex(cuerpo), ...condiciones.map(c => c.latex)].join("\\quad;\\quad ");
      if (texto.length > LIMITES_PRESENTACION.caracteres || latex.length > LIMITES_PRESENTACION.caracteres) p.r.limite("presentación de operación");
      p.r.reservar(texto.length + latex.length); p.r.paso(0);
      return { texto, latex, reutilizableComoEscalar: condiciones.length === 0 };
    } catch (e) {
      if (e instanceof ErrorPresentacion) throw new FalloProveedor(e.motivo, "presentación exacta de operación");
      throw e;
    }
  });
}
