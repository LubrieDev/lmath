import { type Expresion } from "../nucleo/expresion";
import { type ContextoSimbolico } from "../transformar/contrato";
import { type OpcionesExactas } from "../transformar/exactos/recursos";
import { type PeticionCalculo, type ResultadoCalculo, verificarCalculo, verificarIgualdadReal } from "../transformar/calculo/calculo";
import { EscritorExacto, ErrorPresentacion } from "./latex";

/** Formas propuestas explícitamente por el consumidor, comprobadas antes de escribir. */
export interface FormasCalculo {
  readonly integrando?: Expresion;
  readonly inferior?: Expresion;
  readonly superior?: Expresion;
  readonly primitiva?: Expresion;
  readonly valor?: Expresion;
}
export interface OpcionesPresentacionCalculo {
  readonly formas?: FormasCalculo;
  readonly verificacion?: OpcionesExactas;
}
export type CampoCalculo = "operador" | "primitiva" | "valor" | "condiciones" | "dominio";
export type PresentacionCalculo =
  | { readonly estado: "presentada";
      readonly integrando: string; readonly inferior?: string; readonly superior?: string;
      readonly operador: string; readonly primitiva: string; readonly valor?: string;
      readonly condiciones: string; readonly dominio: string;
      /** Todas las filas son necesarias: ninguna igualdad se publica sin su alcance. */
      readonly filas: readonly { readonly campo: CampoCalculo; readonly latex: string }[] }
  | { readonly estado: "rechazada"; readonly motivo: "resultado-no-verificado" | "forma-no-verificada" | "no-soportado" | "entrada-invalida" | "presupuesto" };

/** La puerta comprueba la semántica; el escritor solo decide notación. No calcula
 * ni simplifica al imprimir, ni adopta condiciones desde el resultado recibido. */
export function presentarCalculo(s: PeticionCalculo, r: ResultadoCalculo, c: ContextoSimbolico,
  opciones: OpcionesPresentacionCalculo = {}): PresentacionCalculo {
  if (r.estado !== "demostrada" || !verificarCalculo(s, r, c, opciones.verificacion))
    return { estado: "rechazada", motivo: "resultado-no-verificado" };
  const f = opciones.formas ?? {};
  const cp: ContextoSimbolico = s.tipo === "integral-propia"
    ? { ...c, supuestos: [...c.supuestos, { simbolo: s.variable, propiedad: "positivo" }] } : c;
  const pares: [Expresion, Expresion | undefined, ContextoSimbolico][] = [
    [s.integrando, f.integrando, cp], [r.primitiva, f.primitiva, cp],
  ];
  if (s.tipo === "integral-propia") {
    pares.push([s.inferior, f.inferior, c], [s.superior, f.superior, c], [r.valor!, f.valor, c]);
  } else if (f.inferior || f.superior || f.valor) return { estado: "rechazada", motivo: "forma-no-verificada" };
  if (pares.some(([a, b, contexto]) => b && !verificarIgualdadReal(a, b, contexto, opciones.verificacion)))
    return { estado: "rechazada", motivo: "forma-no-verificada" };
  try {
    const w = new EscritorExacto(), v = w.nombre(s.variable);
    const integrando = w.expresion(f.integrando ?? s.integrando), primitiva = w.expresion(f.primitiva ?? r.primitiva);
    const condiciones = w.condiciones(c);
    // Los parámetros son reales por el contrato E14, la variable ligada no hereda
    // hechos libres homónimos. El dominio adicional corresponde a la primitiva.
    const dominio = (s.tipo === "integral-propia" ? `${v}>0` : `${v}\\in\\mathbb{R}`) + `\\land \\left(${condiciones}\\right)`;
    const filas: { campo: CampoCalculo; latex: string }[] = [];
    if (s.tipo === "integral-propia") {
      const inferior = w.expresion(f.inferior ?? s.inferior), superior = w.expresion(f.superior ?? s.superior), valor = w.expresion(f.valor ?? r.valor!);
      const operador = `\\int_{${inferior}}^{${superior}}\\left(${integrando}\\right)\\,\\mathrm{d}${v}`;
      filas.push({ campo: "operador", latex: `${operador}=${valor}` },
        { campo: "primitiva", latex: `\\left[${primitiva}\\right]_{${inferior}}^{${superior}}=${valor}` },
        { campo: "condiciones", latex: `${w.reales()},\\quad ${condiciones}` },
        { campo: "dominio", latex: dominio });
      w.texto(filas.map(h => h.latex).join(""));
      return { estado: "presentada", integrando, inferior, superior, operador, primitiva, valor, condiciones, dominio, filas };
    }
    const operador = `\\int\\left(${integrando}\\right)\\,\\mathrm{d}${v}`;
    filas.push({ campo: "operador", latex: operador }, { campo: "primitiva", latex: `${primitiva}+\\text{const.}` },
      { campo: "condiciones", latex: `${w.reales()},\\quad ${condiciones}` }, { campo: "dominio", latex: dominio });
    w.texto(filas.map(h => h.latex).join(""));
    return { estado: "presentada", integrando, operador, primitiva, condiciones, dominio, filas };
  } catch (e) {
    if (e instanceof ErrorPresentacion) return { estado: "rechazada", motivo: e.motivo };
    throw e;
  }
}
