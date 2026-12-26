import { MarkdownRenderChild, Notice, type MarkdownPostProcessorContext } from "obsidian";
import { cambiarFila, renglones } from "../../cuaderno/lineas";
import { idiomaActivo, t } from "../../i18n";
import { leerCabeceraGraph, lineaDeValla } from "../cabeceraGraph";
import type { Motor } from "../contexto";
import { guardarEstado, recuperarEstado } from "../estadoBloque";
import { esTactil } from "../plataforma";
import type { MontarBloque } from "../ui/bloqueEnMemoria";
import { irAlCodigoDelBloque } from "../ui/edicionBloque";
import { escribirSeccion } from "../ui/escrituraNota";
import { montarFila, type PanelFila } from "../ui/filaCuaderno";
import { aplicarFuente } from "../ui/fuenteElegida";
import { ANCHO_MINIMO_COLUMNAS, ladoChip } from "../ui/reparto";

const CARAS: Readonly<Record<string, PanelFila | null>> = { "": null, "()": null, "(steps)": "pasos" };

/** Bloque `_algebra`: una hoja de cuaderno donde cada línea se simplifica, se transforma o se resuelve por su cuenta. */
export async function procesarAlgebra(
  motor: Motor, source: string, el: HTMLElement, ctx: MarkdownPostProcessorContext, montar: MontarBloque,
): Promise<void> {
  const contenedor = el.createDiv({ cls: "lmath-container lmath-cuaderno", attr: { lang: idiomaActivo() } });
  aplicarFuente(contenedor, motor.obtenerAjustes());
  const limpieza = new MarkdownRenderChild(contenedor);
  let cerrado = false;
  limpieza.register(() => { cerrado = true; });
  ctx.addChild(limpieza);
  motor.registrarRecarga(limpieza, source, el, ctx);
  const ventana = contenedor.win, cabecera = leerCabeceraGraph(el, ctx, "algebra");
  let cuadro = 0;
  limpieza.registerEvent(motor.plugin.app.workspace.on("editor-change", () => {
    ventana.cancelAnimationFrame(cuadro);
    cuadro = ventana.requestAnimationFrame(() => {
      if (cerrado || !el.isConnected || leerCabeceraGraph(el, ctx, "algebra") === cabecera) return;
      limpieza.unload();
      el.empty();
      void procesarAlgebra(motor, source, el, ctx, montar);
    });
  }));
  limpieza.register(() => ventana.cancelAnimationFrame(cuadro));

  const cabenLosBotones = (): boolean => Array.from(contenedor.querySelectorAll<HTMLElement>(":scope > .lmath-cuaderno-fila > .lmath-cuaderno-barra"))
    .every((b) => (b.lastElementChild as HTMLElement).offsetTop === (b.firstElementChild as HTMLElement).offsetTop);
  const medir = (): void => {
    contenedor.removeClass("lmath-estrecho");
    contenedor.toggleClass("lmath-estrecho", contenedor.clientWidth > 0 && contenedor.clientWidth < ANCHO_MINIMO_COLUMNAS && !cabenLosBotones());
  };
  const medidor = new ResizeObserver(medir);
  medidor.observe(contenedor);
  limpieza.register(() => medidor.disconnect());
  medir();

  const mensaje = ({ etiqueta, detalle }: { etiqueta: string; detalle: string }): void => {
    const caja = contenedor.createDiv({ cls: "lmath-cuaderno-mensaje" });
    caja.createDiv({ cls: "lmath-velo-titulo", text: etiqueta, attr: { dir: "auto" } });
    caja.createDiv({ cls: "lmath-velo-detalle", text: detalle, attr: { dir: "auto" } });
  };
  const cara = CARAS[(cabecera ?? "").replace(/^_algebra/, "").replace(/\s+/g, "").toLowerCase()], filas = renglones(source);
  if (cara === undefined) mensaje(t().algebra.cabecera);
  if (!filas.length) { mensaje(t().algebra.vacio); return; }

  const heredado = recuperarEstado(ctx.sourcePath, source)?.cuaderno, abiertas = new Map<number, PanelFila | null>(heredado?.abiertas);
  const recordar = (de: string, foco: { fila: number; clave: string }): void =>
    guardarEstado(ctx.sourcePath, de, { vista: null, plegado: false, valores: new Map(), cuaderno: { abiertas: new Map(abiertas), foco } });
  limpieza.register(() => { if (abiertas.size) recordar(source, { fila: -1, clave: "" }); });
  const escribir = (fila: number, linea: string, foco: string): void => {
    const donde = lineaDeValla(el, ctx, "algebra");
    if (donde === null) { new Notice(t().menuBloque.sinNota); return; }
    const nueva = cambiarFila(source, fila, linea), seccion = { cabecera: cabecera ?? "_algebra", source };
    recordar(nueva, { fila, clave: foco });
    void escribirSeccion(motor.plugin.app, ctx.sourcePath, donde, "algebra", seccion, { ...seccion, source: nueva });
  };
  const tactil = esTactil(), lado = ladoChip(tactil);
  for (const { texto, fila } of filas) montarFila(contenedor, {
    plugin: motor.plugin, ctx, limpieza, montar, texto, lado,
    abierta: abiertas.has(fila) ? abiertas.get(fila)! : cara ?? null,
    foco: heredado?.foco.fila === fila ? heredado.foco.clave : null,
    editar: tactil ? () => irAlCodigoDelBloque(motor.plugin, contenedor, ctx) : null,
    escribir: (linea, foco) => escribir(fila, linea, foco),
    alAbrir: (panel) => { abiertas.set(fila, panel); },
  });
}
