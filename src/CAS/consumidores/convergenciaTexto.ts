import { convergenciaRacional, verificarConvergenciaRacional, type ConvergenciaRacional } from "./convergenciaRacional";
import { peticionIntegralTextoRacional, opcionesTextoRacional } from "./racionalTexto";
import { conRecursos, type ResultadoExacto } from "../transformar/exactos/proveedores";
import { PolinomiosExactos } from "../transformar/exactos/polinomios";
import { RecursosExactos, FalloProveedor, type OpcionesExactas } from "../transformar/exactos/recursos";

/** Exact source and rational endpoints (or signed infinity), before mathjs.
 * Generation and independent verification share one bounded session. Only
 * no-soportado permits a consumer to continue through a compatibility path. */
export function convergenciaRacionalTexto(texto: string, inferior: string, superior: string, opciones: OpcionesExactas = {}): ResultadoExacto<ConvergenciaRacional> {
  return conRecursos(opciones, padre => {
    const p = new PolinomiosExactos(new RecursosExactos(opcionesTextoRacional({ recursos: padre.r })));
    const s = peticionIntegralTextoRacional(texto, inferior, superior, p), opt = { recursos: p.r };
    const r = convergenciaRacional(s, opt);
    if (r.estado !== "calculado") throw new FalloProveedor(r.estado, r.motivo);
    if (!verificarConvergenciaRacional(s, r.valor, opt)) {
      p.r.paso(0); throw new FalloProveedor("entrada-invalida", "certificado de convergencia no verificado");
    }
    return r.valor;
  });
}
