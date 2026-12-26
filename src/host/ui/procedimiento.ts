import type { MarkdownPostProcessorContext, MarkdownRenderChild } from "obsidian";
import { t } from "../../i18n";
import { REGLAS, type ModoDesarrollo, type Paso, type Regla, type ReglaComun } from "../../desarrollo/contratos";
import type { PluginConAjustes } from "../ajustes";
import { calcularCASHost } from "../cas/calcular";
import { panelRemoto, textoPendiente } from "../info/panelRemoto";
import { montarIcono, ponerTooltip } from "./controles";
import type { NombreIcono } from "./iconos";
import { marcarChip } from "./estilos";
import { AL_PLANO, type Vuelta } from "./botonFormula";
import { ladoIcono } from "./reparto";
import type { Renglon } from "./lamina";
import { montarPizarra, renglonesHoja, type Hoja, type PasoEscrito } from "./pizarra";

/** Los controles que solo sirven mientras se ve el plano. */
export const SOLO_PLANO = "lmath-solo-plano";

export interface Procedimiento {
  readonly abierto: () => boolean;
  readonly cerrar: () => void;
  readonly refrescar: () => void;
  readonly renglones: () => Renglon[];
}

const esComun = (r: Regla): r is ReglaComun => (REGLAS as readonly string[]).includes(r);
export const escrito = ({ tex, reglas, formulas, aviso, apartado, figura, corte }: Paso): PasoEscrito => {
  const T = t().procedimiento, { nombres, cuadricas, cortes } = t().espacio;
  const textos = [...(reglas ?? []).map((r) => esComun(r) ? T.reglas[r] : nombres[r]), ...(figura ? [cuadricas[figura]] : []), ...(corte ? [cortes[corte]] : [])];
  return {
    tex, ...(apartado ? { apartado: nombres[apartado] } : {}), ...(textos.length ? { textos: [...new Set(textos)] } : {}),
    ...(formulas?.length ? { notas: formulas } : {}), ...(aviso ? { aviso: T.avisos[aviso] } : {}),
  };
};

/** Un botón que cambia el plano por una hoja, y vuelve. `hoja` recibe a quién avisar si la hoja llega más tarde. */
export function montarAlternadorPizarra(
  plugin: PluginConAjustes, wrap: HTMLElement, ctx: MarkdownPostProcessorContext, limpieza: MarkdownRenderChild,
  { chip, icono, hoja, alCambiar, vuelta = AL_PLANO }: {
    readonly chip: HTMLElement; readonly icono: NombreIcono; readonly vuelta?: Vuelta; readonly hoja: (alLlegar: () => void) => Hoja; readonly alCambiar: (abierto: boolean) => void;
  },
): Procedimiento {
  const pizarra = montarPizarra(plugin, wrap, ctx, limpieza, t().procedimiento.nombre);
  let abierto = false, puesta: Hoja | null = null;
  const pintar = (): void => {
    puesta = abierto ? hoja(pintar) : null;
    pizarra.pintar(puesta);
  };
  const sincronizar = (): void => {
    ponerTooltip(chip, abierto ? vuelta.titulo() : t().procedimiento.ver);
    chip.setAttr("aria-pressed", String(abierto));
    chip.empty();
    montarIcono(chip, abierto ? vuelta.icono : icono, ladoIcono(chip.offsetWidth || parseInt(chip.style.width)));
    wrap.toggleClass("lmath-con-pizarra", abierto);
  };
  const poner = (si: boolean): void => {
    if (abierto === si) return;
    abierto = si;
    sincronizar();
    alCambiar(si);
    pintar();
  };
  chip.addEventListener("click", () => poner(!abierto));
  sincronizar();
  return { abierto: () => abierto, cerrar: () => poner(false), refrescar: () => { if (abierto) pintar(); }, renglones: () => puesta ? renglonesHoja(puesta) : [] };
}

/** El desarrollo de un sistema, una derivada o una integral, calculado en el worker. */
export function montarProcedimiento(
  plugin: PluginConAjustes, wrap: HTMLElement, ctx: MarkdownPostProcessorContext, limpieza: MarkdownRenderChild,
  { modo, lineas, lado, fila, alCambiar }: {
    readonly modo: ModoDesarrollo; readonly lineas: () => readonly string[]; readonly lado: number; readonly fila: number;
    readonly alCambiar: (abierto: boolean) => void;
  },
): Procedimiento {
  const extraer = (r: ReturnType<typeof calcularCASHost>): readonly Paso[] | undefined => r.estado === "terminado" && r.tipo === "desarrollo-panel" ? r.vista : undefined;
  const remoto = panelRemoto(plugin, limpieza, "desarrollo-panel", (source) => extraer(calcularCASHost({ tipo: "desarrollo-panel", source })) ?? [], extraer);
  const chip = wrap.createDiv();
  chip.style.cssText = `position:absolute; left:8px; top:${6 + fila * (lado + 4)}px; width:${lado}px; height:${lado}px; z-index:5;`;
  marcarChip(chip, true);
  let puesta: Hoja = { clave: 0, titulo: "", pasos: [] };
  return montarAlternadorPizarra(plugin, wrap, ctx, limpieza, { chip, icono: "steps", alCambiar: (abierto) => { remoto.olvidarFallo(); alCambiar(abierto); }, hoja: (alLlegar) => {
    const e = remoto.obtener([modo, ...lineas()].join("\n"), alLlegar);
    const pasos: readonly PasoEscrito[] = e.estado !== "listo" ? [{ tex: "", aviso: textoPendiente(e) }]
      : e.valor.length === 0 ? [{ tex: "", aviso: t().procedimiento.sinPasos }] : e.valor.map(escrito);
    // Mientras se arrastra un deslizador se conserva el desarrollo anterior en vez de parpadear.
    if (e.estado !== "calculando" || puesta.pasos.length === 0) puesta = { clave: 0, titulo: "", pasos };
    return puesta;
  } });
}
