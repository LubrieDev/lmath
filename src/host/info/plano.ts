// Los dos cuadros ⓘ que se refrescan: lo que dicen depende del valor vivo de cada parámetro, así
// que devuelven un refrescador que `process()` llama en cada pasada final, y las ecuaciones
// entran como accesores (capturarlas dejaría el cuadro describiendo la curva de antes).
//
// Ninguno depende de la vista: responden desde las ecuaciones escritas, así que el resultado es
// el mismo con cualquier zoom o paneo.

import type {
  MarkdownRenderChild, MarkdownPostProcessorContext,
} from "obsidian";

import type { ExclusionPopover } from "./contratos";
import { estiloChipInfo, marcarChip, mostrarCuadroInfo, estiloPopoverInfo, CLASE_POPOVER_INFO } from "../ui/estilos";
import { ponerTooltip, montarIcono, pintarMathEnLinea, pintarLineaPanel } from "../ui/controles";
import type { PluginConAjustes } from "../ajustes";
import { lineasPolar, lineasParametricas, lineasImplicita } from "../analysis/lineasAnalisis";
import { notablesDeImplicita, type NotablesImplicita } from "../../CAS/api-legado";
import { pintarSecciones, type Seccion } from "./secciones";
import { t } from "../../i18n";
import { normalizarEntrada } from "../../CAS/api-legado";
import { tieneTrigonometria } from "../../solver/analisis";
import { insertarProductoImplicito } from "../../engine/parsing/productoImplicito";
import { construirObjeto, expresionPolar, expresionesParametricas } from "../../engine/parsing/construirObjeto";
import { analizarPolar } from "../../engine/analysis/analisisPolar";
import { analizarParametrico, type AnalisisParametrico } from "../../engine/analysis/analisisParametrico";
import type { Parametro } from "../../engine/parsing/parametros";
import { resolverBloque } from "../../CAS/api-legado";
import { DOMINIO_X } from "../../CAS/api-legado";
import { infinitasPorPeriodicidad } from "./infinitasPeriodicas";
import { solucionALatex, solucionATexto } from "./latexSolucion";
import { panelRemoto, textoPendiente } from "./panelRemoto";

/**
 * ⓘ de _system: las intersecciones que el motor deduce de las ecuaciones escritas. Devuelve el
 * refrescador para las pasadas finales.
 */
export function montarInfoSistema(
  plugin: PluginConAjustes,
  wrap: HTMLElement,
  lado: number,
  iconoChip: number,
  exclusion: ExclusionPopover,
  visibles: readonly string[],
  paraMotor: (s: string) => string,
  ctx: MarkdownPostProcessorContext,
  limpieza: MarkdownRenderChild
): () => void {
const btnSolucion = wrap.createDiv();
ponerTooltip(btnSolucion, t().botones.solucionesSistema);
btnSolucion.style.cssText = estiloChipInfo(lado);
marcarChip(btnSolucion, true);
montarIcono(btnSolucion, "info", iconoChip);

const popSolucion = wrap.createDiv({ cls: CLASE_POPOVER_INFO });
popSolucion.style.cssText = estiloPopoverInfo(lado);
// Solo el texto del cuadro sigue la dirección de la traducción.
popSolucion.setAttr("dir", "auto");
exclusion.registrar(() => mostrarCuadroInfo(btnSolucion, popSolucion, false));

// Un sistema con trigonométricas repite sus soluciones: puede tener infinitas discretas, que no
// es lo mismo que un solape continuo ni que saturar el tope.
const sistemaPeriodico = visibles.some((ec) =>
  ec.split("=").some((lado) =>
    tieneTrigonometria(insertarProductoImplicito(normalizarEntrada(lado.trim())))));

const MAX_LISTA = 20; // cap visual; los marcadores del plano no se capan

// En el worker: resolver un sistema con el álgebra histórica puede tardar segundos.
const soluciones = panelRemoto(plugin, limpieza, "sistema-panel",
  (fuente) => resolverBloque(fuente.split("\n")),
  (r) => r.estado === "terminado" && r.tipo === "sistema-panel" ? r.vista : undefined);
/**
 * Las soluciones salen de los coeficientes de las ecuaciones escritas, no de los cruces de las
 * polilíneas: así son las mismas con cualquier zoom o paneo, incluyen las que quedan fuera de la
 * vista, y en un sistema polinómico son exactas y completas sobre ℝ. Los marcadores del plano sí
 * vienen de la geometría: son un punto sobre un trazo.
 */
const refrescarSolucion = () => {
  popSolucion.empty();
  if (visibles.length === 0) {
    popSolucion.createDiv({ text: t().solucion.sinSistema });
    return;
  }
  if (visibles.length === 1) {
    popSolucion.createDiv({ text: t().solucion.sistemaIncompleto });
    return;
  }
  // Con los parámetros sustituidos por su valor vivo (`y = Ax` no es resoluble; `y = (1)x` sí), en
  // cada refresco para que mover un deslizador cambie las soluciones.
  const e = soluciones.obtener(visibles.map(paraMotor).join("\n"), () => alRecalcularFinal());
  if (e.estado !== "listo") {
    popSolucion.createDiv({ text: textoPendiente(e) });
    return;
  }
  const r = e.valor;
  // Infinitas por solape (las curvas coinciden en un tramo): lo decide el motor, por factor común.
  if (r.tipo === "solape") {
    popSolucion.createDiv({ text: t().solucion.infinitasCoinciden });
    return;
  }
  if (r.tipo === "noResoluble") {
    popSolucion.createDiv({ text: t().solucion.noResoluble });
    return;
  }
  const pts = r.puntos;
  // Infinitas por periodicidad, con el criterio de `infinitasPeriodicas.ts`: no basta una
  // trigonométrica (`y = sin x` ∩ `y = x/2` tiene tres soluciones).
  if (infinitasPorPeriodicidad(r, sistemaPeriodico)) {
    popSolucion.createDiv({ text: t().solucion.infinitasPeriodico });
    return;
  }
  if (pts.length === 0) {
    // «No se cortan» solo se afirma si se ha mirado en todas partes.
    popSolucion.createDiv({
      text: r.parcial || r.aproximado ? t().solucion.sinSolucionNumerica : t().solucion.sinSolucion,
    });
    if(r.aproximado&&r.exploradas.length>0)popSolucion.createDiv({
      text:t().solucion.enIntervalo(String(DOMINIO_X[0]),String(DOMINIO_X[1]),r.exploradas.join(", ")),
      attr:{style:"margin-top:4px; opacity:0.6;"},
    });
    return;
  }
  popSolucion.createDiv({
    text: (r.aproximado?"≈ ":"")+(pts.length === 1 ? t().solucion.unaSolucion : t().solucion.nSoluciones(pts.length)),
    attr: { style: "font-weight:600; margin-bottom:4px;" },
  });
  for (const p of pts.slice(0, MAX_LISTA)) {
    // La forma exacta cuando la hay (`(7 - √13)/2` en vez de `1.697`), pintada como matemática:
    // con un radical dentro de una fracción, el texto plano obliga a contar paréntesis.
    const linea = popSolucion.createDiv({ attr: { style: "margin:2px 0;" } });
    pintarMathEnLinea(
      plugin, linea, solucionALatex(p), ctx.sourcePath, limpieza, solucionATexto(p));
  }
  if (pts.length > MAX_LISTA) {
    popSolucion.createDiv({
      text: t().solucion.yMas(pts.length - MAX_LISTA),
      attr: { style: "opacity:0.6;" },
    });
  }
  // Los pies solo cuando hay algo que matizar: de dónde salen los valores y si se enumeró todo.
  if (r.aproximado && r.exploradas.length>0) {
    // La variable que se barrió de verdad: x con curvas `y = f(x)`, y con curvas tumbadas.
    const exploradas = r.exploradas.length > 0 ? r.exploradas.join(", ") : "x";
    popSolucion.createDiv({
      text: t().solucion.enIntervalo(String(DOMINIO_X[0]), String(DOMINIO_X[1]), exploradas),
      attr: { style: "margin-top:4px; opacity:0.6;" },
    });
  }
  if (r.parcial) {
    popSolucion.createDiv({
      text: t().solucion.parcial,
      attr: { style: "margin-top:4px; opacity:0.6;" },
    });
  }
};
const alRecalcularFinal = () => {
  if (popSolucion.style.display !== "none") refrescarSolucion();
};
btnSolucion.addEventListener("click", (e) => {
  e.stopPropagation();
  const abierto = popSolucion.style.display !== "none";
  if (!abierto) { exclusion.alAbrir(); refrescarSolucion(); }
  mostrarCuadroInfo(btnSolucion, popSolucion, !abierto);
});
  return alRecalcularFinal;
}

/**
 * ⓘ de _graph para las curvas que no son y=f(x): el análisis propio de r(θ) o de (x(t), y(t)) y,
 * para una implícita, lo que se deduce de su ecuación. Devuelve el refrescador.
 */
export function montarInfoGeometrico(
  plugin: PluginConAjustes,
  wrap: HTMLElement,
  lado: number,
  iconoChip: number,
  exclusion: ExclusionPopover,
  graficadas: readonly string[],
  parametros: readonly Parametro[],
  ecuacionViva: () => string,
  ctx: MarkdownPostProcessorContext,
  limpieza: MarkdownRenderChild,
  secciones: () => readonly Seccion[] = () => []
): () => void {
const desplegadas = new Set<string>();
// Paramétricas y polares se trazan sobre un período: son acotadas y sus puntos notables son
// finitos (la periodicidad re-recorre la curva). La heurística «trig ⇒ infinitas» de
// `estadoGrupo` solo vale para dominios no acotados.
let tipo: string;
try { tipo = construirObjeto(graficadas[0], "info").tipo; } catch { tipo = ""; }
const acotadaPorPeriodo = tipo === "parametrica" || tipo === "polar";

// Una polar se analiza por su cuenta (periodo, simetrías, rango radial, extremos, polo, área).
// Describe la curva entera, así que se calcula una vez; con parámetros no, porque un mando lo
// dejaría hablando de la curva de antes. Si falla, el panel cae al resumen geométrico.
const exprPolar = tipo === "polar" && parametros.length === 0
  ? expresionPolar(graficadas[0]) : null;
const infoPolar = exprPolar ? analizarPolar(exprPolar) : null;

// Lo mismo para una paramétrica, cuyas categorías cartesianas son ambiguas. Se calcula al abrir
// el cuadro y se cachea: contar autointersecciones puede tardar 100 ms.
const compsParam = tipo === "parametrica" ? expresionesParametricas(graficadas[0]) : null;
let infoParam: AnalisisParametrico | null = null;
let paramCalculado = false;
const analisisParametrico = (): AnalisisParametrico | null => {
  if (paramCalculado || !compsParam) return infoParam;
  paramCalculado = true;
  // El intervalo es el del objeto: si el bloque admite fijarlo, el panel lo sigue.
  let dominio: readonly [number, number] = [0, 2 * Math.PI];
  try {
    const obj = construirObjeto(graficadas[0], "info");
    if (obj.tipo === "parametrica") dominio = obj.p.dominio;
  } catch { /* se queda el intervalo por defecto */ }
  infoParam = analizarParametrico(
    compsParam[0], compsParam[1], dominio[0], dominio[1]);
  return infoParam;
};

const esTrig = !acotadaPorPeriodo && graficadas[0].split("=").some((lado) =>
  tieneTrigonometria(insertarProductoImplicito(normalizarEntrada(lado.trim()))));

// En el worker y con los parámetros puestos: son tres sistemas y alguno puede tardar segundos.
const notables = panelRemoto<NotablesImplicita | null>(plugin, limpieza, "notables-panel",
  notablesDeImplicita,
  (r) => r.estado === "terminado" && r.tipo === "notables-panel" ? r.vista : undefined);

const btnInfo = wrap.createDiv();
ponerTooltip(btnInfo, t().botones.resumenNotables);
btnInfo.style.cssText = estiloChipInfo(lado);
marcarChip(btnInfo, true);
montarIcono(btnInfo, "info", iconoChip);

const pop = wrap.createDiv({ cls: CLASE_POPOVER_INFO });
pop.style.cssText = estiloPopoverInfo(lado);
exclusion.registrar(() => mostrarCuadroInfo(btnInfo, pop, false));

// El componente que sostiene los renders KaTeX es el del bloque: el cuadro se repinta en cada
// pasada final (ver `pintarLineaPanel`).
const pintar = (linea: string, estilo?: string) =>
  pintarLineaPanel(
    plugin, pop.createDiv(estilo ? { attr: { style: estilo } } : undefined),
    linea, ctx.sourcePath, limpieza);

const refrescarInfo = () => {
  pop.empty();

  // Polar y paramétrica describen la curva entera sobre su intervalo.
  if (infoPolar) {
    const suyas = secciones();
    pop.toggleClass("lmath-info-espacio", suyas.length > 0);
    pintarSecciones(plugin, pop, ctx, suyas, desplegadas);
    for (const linea of lineasPolar(infoPolar)) pintar(linea);
    return;
  }
  const param = analisisParametrico();
  if (param) {
    for (const linea of lineasParametricas(param)) pintar(linea);
    return;
  }

  const suyas = secciones();
  pop.toggleClass("lmath-info-espacio", suyas.length > 0);
  pintarSecciones(plugin, pop, ctx, suyas, desplegadas);

  // El resumen de una implícita sale de su ecuación (`notablesDeImplicita`). Se pide por la
  // ecuación con los parámetros puestos: el resultado se reutiliza entre pasadas y un deslizador
  // cambia la cadena.
  const e = notables.obtener(ecuacionViva(), () => alRecalcularFinal());
  if (e.estado !== "listo") {
    pintar(textoPendiente(e));
    return;
  }
  const lineas = e.valor === null
    // Ni siquiera es una ecuación de dos lados: callar es la única respuesta honesta.
    ? [t().resumen.sinDeterminar]
    : lineasImplicita(e.valor, esTrig, suyas.length === 0);

  for (const linea of lineas) pintar(linea);
};
const alRecalcularFinal = () => {
  if (pop.style.display !== "none") refrescarInfo();
};
btnInfo.addEventListener("click", (e) => {
  e.stopPropagation();
  const abierto = pop.style.display !== "none";
  if (!abierto) { exclusion.alAbrir(); refrescarInfo(); }
  mostrarCuadroInfo(btnInfo, pop, !abierto);
});
  return alRecalcularFinal;
}
