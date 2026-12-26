import { argumentoDesarrollo, desarrollar, desarrollarEcuacion, formulaRaices, moduloDesarrollo, separacionRaices } from "../../complejos/desarrollo";
import { FORMAS, anguloLatex, binomicaLatex, conDecimal, formaLatex, igual, moduloLatex, nodoLatex, nombreLatex, numero, radianesLatex } from "../../complejos/latex";
import type { BloqueComplejo, Pieza } from "../../complejos/lectura";
import { conjugar, esReal, type Complejo } from "../../complejos/numero";
import type { PuntoComplejo } from "../../complejos/vista";
import { t } from "../../i18n";
import type { Fila, Seccion } from "./secciones";

const RAICES_EN_PANEL = 12;

function medidas(z: Complejo): Fila[] {
  const T = t().complejo, filas: Fila[] = [
    { rotulo: T.real, valor: conDecimal(numero(z.re), z.re.n) }, { rotulo: T.imaginaria, valor: conDecimal(numero(z.im), z.im.n) },
  ];
  const m = moduloLatex(z), d = argumentoDesarrollo(z);
  filas.push({ rotulo: T.modulo, valor: `${moduloDesarrollo(z)}=${conDecimal(m, z.mod.n)}`.replace("=\\approx", "\\approx"), apilada: true });
  if (z.arg) {
    const g = anguloLatex(z.arg), r = radianesLatex(z.arg), par = `${g.tex}${r.exacto ? "=" : "\\approx "}${r.tex}\\text{ rad}`;
    filas.push({ rotulo: T.argumento, valor: d ? `${d}${g.exacto ? "=" : "\\approx "}${par}` : par, apilada: true });
  }
  if (!esReal(z)) filas.push({ rotulo: T.conjugado, valor: binomicaLatex(conjugar(z)).tex });
  return filas;
}
const formas = (z: Complejo): Fila[] => FORMAS.map((f) => { const e = formaLatex(z, f); return { rotulo: t().complejo.formas[f], valor: e.exacto ? e.tex : `\\approx ${e.tex}`, apilada: true }; });

export function tituloDe(p: Pieza): string {
  switch (p.clase) {
    case "numero": return p.nombre && p.operacion ? `${nombreLatex(p.nombre)}=${nodoLatex(p.nodo)}` : p.nombre ? nombreLatex(p.nombre) : nodoLatex(p.nodo);
    case "raices": return `\\sqrt[${p.n}]{${nodoLatex(p.nodo)}}`;
    case "potencias": return nodoLatex({ t: "pot", a: p.nodo, b: { t: "nombre", n: "k" } });
    case "ecuacion": return `${nodoLatex(p.izq)}=${nodoLatex(p.der)}`;
  }
}

/** Una sección por línea del bloque; el número elegido va primero y abierto. */
export function seccionesComplejo(b: BloqueComplejo, puntos: readonly PuntoComplejo[], elegido: string | null, color: (i: number) => string): Seccion[] {
  const T = t().complejo, salida: { readonly s: Seccion; readonly orden: number }[] = [];
  const pasos = (lineas: readonly string[]): Fila[] => lineas.map((tex, i) => ({ ...(i ? {} : { rotulo: t().geo.desarrollo }), valor: tex, apilada: true }));
  const suelta = puntos.find((p) => p.id === elegido);
  b.piezas.forEach((p, i) => {
    const suyos = puntos.filter((x) => x.pieza === p), esElegida = suelta?.pieza === p, plegable = b.piezas.length > 1 && !esElegida, base = { titulo: tituloDe(p), color: color(i), plegable };
    const lista = (): Fila[] => suyos.slice(0, RAICES_EN_PANEL).map((x) => {
      const e = binomicaLatex(x.z);
      return { tex: `${x.tex}${x.multiplicidad > 1 ? `\\ (\\times ${x.multiplicidad})` : ""}`, valor: e.exacto ? e.tex : `\\approx ${e.tex}` };
    });
    const filas: Fila[] = [];
    if (p.clase === "numero") {
      if (p.operacion) filas.push(...pasos(desarrollar(p.operacion, p.valor)));
      if (!p.medida) filas.push(...medidas(p.valor), ...formas(p.valor));
      else if (!filas.length) filas.push({ tex: "", valor: igual(binomicaLatex(p.valor)) });
    } else if (p.clase === "raices") filas.push(...pasos(formulaRaices(p.de, p.n, p.raices[0])), ...(p.raices.length > 1 ? [{ rotulo: T.separacion, valor: separacionRaices(p) }] : []), { rotulo: T.raices, prosa: "" }, ...lista());
    else if (p.clase === "potencias") filas.push({ rotulo: T.potencias, prosa: "" }, ...lista());
    else filas.push(...pasos(desarrollarEcuacion(p)), { rotulo: T.soluciones, prosa: "" }, ...lista());
    salida.push({ s: { ...base, filas }, orden: esElegida ? 0 : 1 });
    if (esElegida && p.clase !== "numero") salida.push({ s: { titulo: suelta.tex, color: color(i), filas: [...medidas(suelta.z), ...formas(suelta.z)] }, orden: 0 });
  });
  return salida.sort((x, y) => x.orden - y.orden).map(({ s }) => s);
}
