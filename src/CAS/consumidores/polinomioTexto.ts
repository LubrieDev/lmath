import { type Expresion } from "../nucleo/expresion";
import { leerEntradaSimbolica } from "../io/leer/latex";
import { operarExpresionExacta, verificarOperacionExpresion } from "../algebra/operacionesExpresion";
import { type PolinomioMultivariante } from "../algebra/multivariante";
import { expresionExactaLatex } from "../presentacion/latex";
import { type OpcionesExactas, type PresupuestoExacto, presupuestoExactoDe, RecursosExactos, FalloProveedor } from "../transformar/exactos/recursos";
import { plazoSeguridad } from "../ejecucion/plazoSeguridad";

export const LIMITES_POLINOMIO_TEXTO = /* @__PURE__ */ Object.freeze({
  caracteres: 512, operaciones: 40000, grado: 8, bits: 1024, celdas: 24000,
  nodos: 96, profundidad: 12, milisegundos: plazoSeguridad(16),
});
export type ResultadoPolinomioTexto =
  | { readonly estado: "verificada"; readonly texto: string; readonly latex: string; readonly expresion: Expresion;
      readonly proveedor: "operarExpresionExacta"; readonly verificador: "verificarOperacionExpresion" }
  | { readonly estado: "no-soportado" | "conservada"; readonly motivo: string };

function admitir(e: Expresion, cuenta: { nodos: number }, profundidad = 1): number | null {
  if (++cuenta.nodos > LIMITES_POLINOMIO_TEXTO.nodos || profundidad > LIMITES_POLINOMIO_TEXTO.profundidad) return null;
  if (e.clase === "literal") return e.numero.clase === "racional" ? 0 : null;
  if (e.clase === "simbolo") return /^[xyzt]$/.test(e.nombre) ? 1 : null;
  if (e.clase === "suma" || e.clase === "producto") {
    let grado = 0;
    for (const h of e.clase === "suma" ? e.sumandos : e.factores) {
      const g = admitir(h, cuenta, profundidad + 1); if (g === null) return null;
      grado = e.clase === "suma" ? Math.max(grado, g) : grado + g;
      if (grado > LIMITES_POLINOMIO_TEXTO.grado) return null;
    } return grado;
  }
  if (e.clase !== "potencia" || e.exponente.clase !== "literal" || e.exponente.numero.clase !== "racional") return null;
  const q = e.exponente.numero.valor;
  if (q.d !== 1n || q.n > 8n || q.n < -8n || ++cuenta.nodos > LIMITES_POLINOMIO_TEXTO.nodos) return null;
  if (q.n <= 0n) return e.base.clase === "literal" && e.base.numero.clase === "racional" && e.base.numero.valor.n !== 0n
    ? admitir(e.base, cuenta, profundidad + 1) : null;
  const g = admitir(e.base, cuenta, profundidad + 1);
  return g !== null && g * Number(q.n) <= LIMITES_POLINOMIO_TEXTO.grado ? g * Number(q.n) : null;
}
function textoPolinomio(p: PolinomioMultivariante, variables: readonly string[]): string {
  const es: string[] = [];
  for (const t of p) {
    const { n, d } = t.coeficiente, negativo = n < 0n, magnitud = negativo ? -n : n;
    const vs = variables.flatMap((v, i) => t.exponentes[i] ? [t.exponentes[i] === 1 ? v : `${v} ^ ${t.exponentes[i]}`] : []);
    const numerador = vs.length ? [...(magnitud === 1n ? [] : [String(magnitud)]), ...vs].join(" * ") : String(magnitud);
    const cuerpo = d === 1n ? numerador : `${numerador} / ${d}`;
    es.push(`${es.length ? negativo ? " - " : " + " : negativo ? "-" : ""}${cuerpo}`);
  }
  return es.join("") || "0";
}
function igualesPolinomios(a: PolinomioMultivariante, b: PolinomioMultivariante): boolean {
  return a.length === b.length && a.every((t, i) => t.exponentes.every((n, j) => n === b[i].exponentes[j]) &&
    t.coeficiente.n === b[i].coeficiente.n && t.coeficiente.d === b[i].coeficiente.d);
}

/** Adaptador síncrono pequeño para el panel. El formateador de compatibilidad
 * propone texto: se relee y certifica antes de adoptarlo. Nunca puede introducir
 * redondeos en los coeficientes. Solo no-soportado permite la ruta histórica. */
export function expandirPolinomioTexto(texto: string, opciones: OpcionesExactas = {}, formato?: (texto: string) => string): ResultadoPolinomioTexto {
  const gramatica = texto.replace(/\\(?:frac|cdot|times|left|right)/g, "").replace(/(\d)[eE][+-]?\d+/g, "$1");
  if (!texto.trim() || /[^0-9xyzt.\s+*/^(){}-]/.test(gramatica)) return { estado: "no-soportado", motivo: "fuera de los polinomios de cuatro variables" };
  if (texto.length > LIMITES_POLINOMIO_TEXTO.caracteres) return { estado: "conservada", motivo: "texto polinómico demasiado grande" };
  const entrada = leerEntradaSimbolica(texto, "lmath");
  if (!entrada || admitir(entrada.expresion, { nodos: 0 }) === null) return { estado: "no-soportado", motivo: "fuera de los polinomios totales admitidos" };
  const variables = ["x", "y", "z", "t"].filter(v => gramatica.includes(v));
  if (!variables.length) variables.push("x");
  try {
    const pedidos = presupuestoExactoDe(opciones.presupuesto);
    const presupuesto = Object.fromEntries(Object.keys(pedidos).map(k => [k,
      Math.min(pedidos[k as keyof PresupuestoExacto], LIMITES_POLINOMIO_TEXTO[k as keyof PresupuestoExacto])])) as unknown as PresupuestoExacto;
    const recursos = new RecursosExactos({ ...opciones, presupuesto });
    const opt = { recursos }, s = { operacion: "expandir" as const, expresion: entrada.expresion, variables };
    const r = operarExpresionExacta(s, opt);
    if (r.estado !== "calculado" || r.valor.operacion !== "expandir") return { estado: "conservada", motivo: "expansión exacta incompleta" };
    if (!verificarOperacionExpresion(s, r.valor, opt)) return { estado: "conservada", motivo: "expansión sin prueba completa" };
    let salida = textoPolinomio(r.valor.polinomio, variables);
    if (formato) {
      const candidata = formato(salida), leida = leerEntradaSimbolica(candidata, "lmath");
      if (leida) {
        const c = operarExpresionExacta({ ...s, expresion: leida.expresion }, opt);
        if (c.estado === "calculado" && c.valor.operacion === "expandir" && igualesPolinomios(r.valor.polinomio, c.valor.polinomio)) salida = candidata;
      }
    }
    // También el texto puro debe hacer ida y vuelta; el AST no basta para
    // autorizar lo que publicará el panel.
    const vuelta = leerEntradaSimbolica(salida, "lmath");
    if (!vuelta) return { estado: "conservada", motivo: "texto exacto ilegible" };
    const c = operarExpresionExacta({ ...s, expresion: vuelta.expresion }, opt);
    if (c.estado !== "calculado" || c.valor.operacion !== "expandir" || !igualesPolinomios(r.valor.polinomio, c.valor.polinomio))
      return { estado: "conservada", motivo: "texto sin identidad exacta" };
    const latex = expresionExactaLatex(r.valor.expresion); recursos.paso(0);
    return { estado: "verificada", texto: salida, latex, expresion: r.valor.expresion, proveedor: "operarExpresionExacta", verificador: "verificarOperacionExpresion" };
  } catch (e) {
    if (e instanceof FalloProveedor) return { estado: "conservada", motivo: `${e.estado}: ${e.motivo}` };
    throw e;
  }
}
