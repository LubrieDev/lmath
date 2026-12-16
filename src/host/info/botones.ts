// El chip ⓘ y su cuadro de lecturas en los bloques de curva. Lo que redactan vive en
// `analysis/lineasAnalisis` (sin DOM). El chip es lo único que abre y cierra el cuadro: se
// consulta mientras se trabaja con el plano, así que no se cierra al pulsar fuera.

import { MarkdownRenderChild, type MarkdownPostProcessorContext } from "obsidian";

import type { Motor } from "../contexto";
import type { ExclusionPopover } from "./contratos";
import { estiloChipInfo, marcarChip, estiloPopoverInfo, CLASE_POPOVER_INFO } from "../ui/estilos";
import { ponerTooltip, montarIcono, pintarLineaPanel } from "../ui/controles";
import { ladoIcono } from "../ui/reparto";
import { lineasResumen, lineasDerivada, lineasIntegral,type EstadoRaicesResumen } from "../analysis/lineasAnalisis";
import { t } from "../../i18n";
import { normalizarEntrada } from "../../CAS/api-legado";
import { compilarFuncion } from "../../CAS/api-legado";
import { analizarFuncion, tieneTrigonometria } from "../../solver/analisis";
import { evaluarLimite } from "../../CAS/api-legado";
import { extraerIntegral } from "../../CAS/api";
import { analizarDerivada } from "../../engine/analysis/analisisDerivada";
import { analizarIntegral } from "../../engine/analysis/analisisIntegral";
import { crearFuncionReal } from "../../engine/fields/funcionRealMathjs";
import { insertarProductoImplicito } from "../../engine/parsing/productoImplicito";
import { expandirDobleSigno } from "../../engine/parsing/dobleSigno";
import { evaluarArea } from "../analysis/areaIntegral";

/** Los análisis de cálculo se invalidan con la expresión, no con la cámara. */
function montarInfoCalculo(
  motor: Motor, wrap: HTMLElement, ctx: MarkdownPostProcessorContext,
  lado: number, exclusion: ExclusionPopover, titulo: string,
  clave: () => string, analizar: () => readonly { texto: string; sangrado?: boolean }[]
): () => void {
  const btn = wrap.createDiv();
  ponerTooltip(btn, titulo);
  btn.style.cssText = estiloChipInfo(lado);
  marcarChip(btn, true);
  montarIcono(btn, "info", ladoIcono(lado));
  const pop = wrap.createDiv({ cls: CLASE_POPOVER_INFO });
  pop.style.cssText = estiloPopoverInfo(lado);
  exclusion.registrar(() => pop.setCssStyles({ display: "none" }));
  const hijo = new MarkdownRenderChild(pop);
  ctx.addChild(hijo);
  let anterior: string | null = null;
  const rellenar = () => {
    const actual = clave();
    if (actual === anterior) return;
    anterior = actual;
    pop.empty();
    try {
      for (const l of analizar()) {
        const div = pop.createDiv();
        pintarLineaPanel(motor.plugin, div, l.texto, ctx.sourcePath, hijo);
        if (l.sangrado) div.setCssStyles({ paddingLeft: "10px" });
      }
    } catch { /* La clasificación del plano informa de la entrada no válida. */ }
  };
  btn.addEventListener("click", e => {
    e.stopPropagation();
    const abierto = pop.style.display !== "none";
    if (!abierto) { exclusion.alAbrir(); rellenar(); }
    pop.setCssStyles({ display: abierto ? "none" : "block" });
  });
  return () => { if (pop.style.display !== "none") rellenar(); };
}

export function montarBotonInfoDerivada(
  motor: Motor, wrap: HTMLElement, fViva: () => string, dfViva: () => string,
  ctx: MarkdownPostProcessorContext, lado: number, exclusion: ExclusionPopover
): () => void {
  return montarInfoCalculo(motor, wrap, ctx, lado, exclusion, t().botones.resumenDerivada,
    () => JSON.stringify([fViva(), dfViva()]), () => {
      const fExpr = fViva(), dfExpr = dfViva();
      const f = crearFuncionReal(insertarProductoImplicito(normalizarEntrada(fExpr)));
      const df = crearFuncionReal(dfExpr);
      return lineasDerivada(analizarDerivada(x => f.eval(x), x => df.eval(x)), tieneTrigonometria(dfExpr));
    });
}

export function montarBotonInfoIntegral(
  motor: Motor, wrap: HTMLElement, fuenteViva: () => string,
  ctx: MarkdownPostProcessorContext, lado: number, exclusion: ExclusionPopover
): () => void {
  return montarInfoCalculo(motor, wrap, ctx, lado, exclusion, t().botones.resumenIntegral,
    fuenteViva, () => {
      const source = fuenteViva(), it = extraerIntegral(source);
      if (!it) return [];
      const a = evaluarLimite(it.a), b = evaluarLimite(it.b);
      if (a === null || b === null) return [];
      const area = evaluarArea(source);
      if (!area || area.tipo !== "valor") return [];
      const A = analizarIntegral(crearFuncionReal(insertarProductoImplicito(normalizarEntrada(it.integrando))), a, b, area);
      return A ? lineasIntegral(A, it.variable, source).map(texto => ({ texto })) : [];
    });
}

/**
 * ⓘ con el resumen de puntos notables: intersección con Y, raíces y vértices; los grupos
 * periódicos o excesivos se resumen. El análisis usa el rango fijo de `analizarFuncion`, no la
 * vista. La completitud de las raíces se comprueba en el worker, no se infiere del muestreo.
 */
export function montarBotonInfo(
  motor: Motor,
  wrap: HTMLElement, expresionViva: () => string, ctx: MarkdownPostProcessorContext,
  lado: number, exclusion: ExclusionPopover
): () => void {
  // One client owned by this popover. Algebra runs only when opened; replacing
  // the substituted source invalidates old output before any awaited reply.
  let sesion:ReturnType<NonNullable<typeof motor.plugin.crearSesionCAS>>|undefined;
  let fuenteRaices:string|undefined,versionRaices=0,cerrado=false;
  let estadoRaices:EstadoRaicesResumen={estado:"no-disponible"};
  /** Las líneas del resumen, o `null` si no compila como f(x). No lanza: abortaría el render del plano. */
  const lineasDe = (expr: string): string[] | null => {
    let funciones: Array<(x:number)=>number>;
    // Un Complex de mathjs (sqrt(-1)) es NaN: fuera del dominio real, como en `crearFuncionReal`.
    try {
      funciones=expandirDobleSigno(expr).map(rama=>{
        const f=compilarFuncion(rama,"x");return(x:number)=>{const v=f(x);return typeof v==="number"?v:NaN;};
      });
    } catch { return null; }
    // Cada línea es prosa con la matemática entre `$…$`: `(0, π/2)` en texto plano se lee peor.
    const analisis=funciones.map(analizarFuncion);
    return lineasResumen({raices:analisis.flatMap(a=>a.raices),vertices:analisis.flatMap(a=>a.vertices),
      intervalosRaiz:analisis.flatMap(a=>a.intervalosRaiz)},funciones.map(f=>f(0)),tieneTrigonometria(expr),false,estadoRaices);
  };

  if (lineasDe(expresionViva()) === null) return () => { /* no hay cuadro que refrescar */ };

  const btnInfo = wrap.createDiv();
  ponerTooltip(btnInfo, t().botones.resumenNotables);
  btnInfo.style.cssText = estiloChipInfo(lado);
  marcarChip(btnInfo, true);
  montarIcono(btnInfo, "info", ladoIcono(lado));

  const pop = wrap.createDiv({ cls: CLASE_POPOVER_INFO });
  pop.style.cssText = estiloPopoverInfo(lado);
  exclusion.registrar(() => pop.setCssStyles({ display: "none" }));

  // Un solo componente para todos los repintados: un hijo por pasada se acumularía en el bloque.
  const hijo = new MarkdownRenderChild(pop);
  ctx.addChild(hijo);
  hijo.register(()=>{cerrado=true;versionRaices++;sesion?.cerrar();sesion=undefined;});

  // Se rellena al abrirlo por primera vez (cada línea pasa por el compositor y quizá nadie lo
  // abre) y se rehace cuando cambia la expresión sustituida. Se compara la expresión en vez de
  // recalcular porque el refrescador se llama en cada pasada final, haya cambios o no.
  let exprPintada: string | null = null;
  const pintar=(lineas:readonly string[])=>{
    pop.empty();for(const l of lineas)pintarLineaPanel(motor.plugin,pop.createDiv(),l,ctx.sourcePath,hijo);
  };
  const rellenar = () => {
    const expr = expresionViva();
    if (expr === exprPintada) return;
    if(expr!==fuenteRaices) {
      fuenteRaices=expr;const version=++versionRaices;sesion?.cancelar();
      estadoRaices=motor.plugin.crearSesionCAS?{estado:"calculando"}:{estado:"no-disponible"};
      if(motor.plugin.crearSesionCAS) {
        sesion??=motor.plugin.crearSesionCAS();
        void sesion.ejecutar({tipo:"raices-panel",source:expr}).then(r=>{
          if(cerrado||version!==versionRaices||expr!==expresionViva())return;
          estadoRaices=r.estado==="terminado"&&r.tipo==="raices-panel"?r.vista:
            {estado:"no-disponible",diagnostico:{estado:r.estado,...("motivo" in r?{motivo:r.motivo}:{})}};
          const ls=lineasDe(expr);if(ls)pintar(ls);
        });
      }
    }
    const lineas = lineasDe(expr);
    // Una entrada que deja de compilar no puede conservar las raíces de la anterior.
    if (lineas === null) {pop.empty();return;}
    exprPintada = expr;
    pintar(lineas);
  };

  btnInfo.addEventListener("click", (e) => {
    e.stopPropagation();
    const abierto = pop.style.display !== "none";
    if (!abierto) { exclusion.alAbrir(); rellenar(); }   // la fórmula flotante y este cuadro no conviven
    pop.setCssStyles({ display: abierto ? "none" : "block" });
  });

  // Cerrado no se toca: al abrirlo, `rellenar` trae la expresión del momento.
  return () => {
    if(fuenteRaices!==undefined&&fuenteRaices!==expresionViva()) {
      versionRaices++;sesion?.cancelar();fuenteRaices=undefined;exprPintada=null;estadoRaices={estado:"calculando"};
    }
    if (pop.style.display !== "none") rellenar();
  };
}
