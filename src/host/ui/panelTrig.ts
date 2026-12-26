import type { MarkdownPostProcessorContext } from "obsidian";

import { ETIQUETA_POR_DEFECTO, type AnguloTrig, type UnidadTrig } from "../../trig/bloqueTrig";
import { radianesExactoLatex, type RazonesExactas, type ValorExacto } from "../../trig/exactosTrig";
import type { ModeloTrig } from "../../trig/modeloTrig";
import { COMPONENTES, colorComponente, textoAngulo, type ComponenteTrig } from "../../trig/renderTrig";
import { t } from "../../i18n";
import type { PluginConAjustes } from "../ajustes";
import { montarEtiquetaMath, montarIcono, ponerEtiquetaAccesible, ponerTooltip } from "./controles";
import { montarDeslizador } from "./deslizador";
import { estiloBotonPanel } from "./estilos";
import { CICLO_UNIDAD } from "./iconos";
import { crearMenuDesplegable } from "./menu";
import { ALTO_MANDO_PARAMETRO } from "./reparto";

const SIMBOLO_UNIDAD: Record<UnidadTrig, string> = { degrees: "°", radians: "rad", gradians: "gon" };
const RAZON: Record<ComponenteTrig, "sin" | "cos" | "tan"> = { seno: "sin", coseno: "cos", tangente: "tan" };

export const nombreUnidad = (u: UnidadTrig): string => {
  const T = t().ajustes.trig;
  return u === "degrees" ? T.opcionGrados : u === "radians" ? T.opcionRadianes : T.opcionGradianes;
};

export const anguloLatex = (m: ModeloTrig, unidad: UnidadTrig): string =>
  (unidad === "radians" && radianesExactoLatex(m.radianes)) || textoAngulo(m, unidad).replace("°", "^{\\circ}").replace(/ (rad|gon)$/, "\\ \\text{$1}");

export function razonLatex(c: ComponenteTrig, nombre: string, m: ModeloTrig, exactas: RazonesExactas | null): string {
  const r = RAZON[c], valor = m.razones[r], exacto = exactas?.[r];
  return `\\${r} ${nombre} ${valor === null ? "= \\nexists" : exacto ? `= ${exacto.tex}` : `\\approx ${valor.toFixed(4)}`}`;
}

export interface LecturaTrig {
  readonly activo: number;
  readonly modelo: ModeloTrig;
  readonly exactas: RazonesExactas | null;
  readonly unidad: UnidadTrig;
  readonly animando: boolean;
}

interface Acciones {
  readonly elegirAngulo: (indice: number) => void;
  readonly alternarComponente: (c: ComponenteTrig) => void;
  readonly ponerUnidad: (u: UnidadTrig) => void;
  readonly mover: (grados: number) => void;
  readonly animar: () => void;
}

const decimal = (v: number): string =>
  Math.abs(v - Math.round(v)) < 1e-12 ? String(Math.round(v)).replace("-", "−")
    : Math.abs(v) >= 1e4 ? v.toExponential(2).replace("-", "−") : v.toFixed(4).replace("-", "−");

function alPulsar(el: HTMLElement, hacer: () => void): void {
  el.tabIndex = 0;
  el.setAttribute("role", "button");
  el.addEventListener("click", (e) => { e.stopPropagation(); hacer(); });
  el.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    hacer();
  });
}

/**
 * Ficha del ángulo, franja para cuando la ficha no se ve, y mando que se muda de una a otra.
 *
 * `refrescar` corre en cada cuadro del arrastre: las formas exactas son un puñado, se componen una
 * vez y se guardan; los decimales, que son infinitos, van en texto.
 */
export function montarPanelTrig(
  plugin: PluginConAjustes, panel: HTMLElement, wrap: HTMLElement, ctx: MarkdownPostProcessorContext,
  o: {
    readonly angulos: readonly AnguloTrig[]; readonly avisos: readonly string[];
    readonly recorrido: { readonly min: number; readonly max: number };
    readonly componentes: ReadonlySet<ComponenteTrig>; readonly acciones: Acciones;
  },
): { readonly refrescar: (l: LecturaTrig) => void; readonly colocarMando: (alPie: boolean) => void } {
  const { angulos, componentes, acciones } = o;
  const celda = (el: HTMLElement): ((tex: string | null, texto?: string) => void) => {
    const hechas = new Map<string, HTMLElement>();
    let puesta: string | null = null;
    return (tex, texto = "") => {
      const clave = tex === null ? `=${texto}` : tex;
      if (clave === puesta) return;
      puesta = clave;
      if (tex === null) { el.setText(texto); return; }
      let nodo = hechas.get(tex);
      if (!nodo) {
        nodo = el.createSpan();
        hechas.set(tex, nodo);
        montarEtiquetaMath(plugin, nodo, tex, ctx);
      }
      el.replaceChildren(nodo);
    };
  };

  const { barra } = crearMenuDesplegable(panel);
  barra.setAttribute("role", "group");
  ponerEtiquetaAccesible(barra, t().ajustes.trig.unidad.etiqueta);
  const unidades = CICLO_UNIDAD.map((u) => {
    const b = barra.createDiv({ text: SIMBOLO_UNIDAD[u] });
    ponerTooltip(b, nombreUnidad(u));
    alPulsar(b, () => acciones.ponerUnidad(u));
    return { u, b };
  });

  const columna = panel.createDiv({ cls: "lmath-trig-columna" });
  if (o.avisos.length) {
    const MAXIMO = 3, tira = columna.createDiv({ cls: "lmath-trig-avisos", attr: { role: "alert", dir: "auto" } });
    for (const aviso of o.avisos.slice(0, MAXIMO)) tira.createDiv({ text: aviso });
    if (o.avisos.length > MAXIMO) tira.createDiv({ text: `+${o.avisos.length - MAXIMO}` });
  }
  const ficha = columna.createDiv({ cls: "lmath-ficha lmath-trig-ficha" });
  const varios = angulos.length > 1;
  const nombres = varios ? ficha.createDiv({ cls: "lmath-trig-nombres", attr: { role: "group" } }) : null;
  const pestanas = nombres ? angulos.map((a, i) => {
    const b = nombres.createDiv({ cls: "lmath-segmento" });
    montarEtiquetaMath(plugin, b, a.etiqueta, ctx);
    alPulsar(b, () => acciones.elegirAngulo(i));
    return b;
  }) : [];

  const cabeza = ficha.createDiv({ cls: "lmath-trig-cabeza" });
  const ponerNombre = celda(cabeza.createDiv({ cls: "lmath-trig-nombre" }));
  const ponerValor = celda(cabeza.createDiv({ cls: "lmath-trig-angulo" }));
  const ponerOtra = celda(cabeza.createDiv({ cls: "lmath-trig-otra" }));

  const razones = ficha.createDiv({ cls: "lmath-trig-razones", attr: { role: "group" } });
  ponerEtiquetaAccesible(razones, t().trig.componentes.chip);
  const filas = COMPONENTES.map((c) => {
    const f = razones.createDiv({ cls: "lmath-trig-razon" });
    ponerEtiquetaAccesible(f, t().trig.componentes[c]);
    f.createDiv({ cls: "lmath-trig-marca" });
    const nombre = celda(f.createDiv({ cls: "lmath-trig-funcion" }));
    const exacto = celda(f.createDiv({ cls: "lmath-trig-exacto" }));
    const aprox = f.createDiv({ cls: "lmath-trig-decimal" });
    alPulsar(f, () => acciones.alternarComponente(c));
    return { c, f, nombre, exacto, aprox };
  });

  const pie = wrap.createDiv({ cls: "lmath-trig-pie" });
  const resumen = pie.createDiv({ cls: "lmath-trig-resumen", attr: { role: "group" } });
  ponerEtiquetaAccesible(resumen, t().trig.componentes.chip);
  const fichas = COMPONENTES.map((c) => {
    const f = resumen.createDiv({ cls: "lmath-trig-razon" });
    ponerEtiquetaAccesible(f, t().trig.componentes[c]);
    f.createDiv({ cls: "lmath-trig-marca" });
    f.createDiv({ cls: "lmath-trig-funcion", text: RAZON[c] });
    const aprox = f.createDiv({ cls: "lmath-trig-decimal" });
    alPulsar(f, () => acciones.alternarComponente(c));
    return { c, f, aprox };
  });

  const mando = panel.createDiv({ cls: "lmath-trig-mando" });
  const animar = mando.createDiv({ cls: "lmath-parametro-animar" });
  alPulsar(animar, acciones.animar);
  const deslizador = montarDeslizador(mando, {
    min: o.recorrido.min, max: o.recorrido.max, valor: 0, etiqueta: ETIQUETA_POR_DEFECTO,
    paso: 1, pasoGrande: 15, alto: ALTO_MANDO_PARAMETRO, alCambiar: acciones.mover,
  });
  const lectura = mando.createDiv({ cls: "lmath-trig-lectura" });

  let glifo = "";
  const refrescar = ({ activo, modelo: m, exactas, unidad, animando }: LecturaTrig): void => {
    const nombre = angulos[activo].etiqueta, exactoRad = exactas ? radianesExactoLatex(m.radianes) : null;
    for (const { u, b } of unidades) {
      estiloBotonPanel(b, u === unidad);
      b.setAttribute("aria-pressed", String(u === unidad));
    }
    pestanas.forEach((b, i) => {
      b.toggleClass("lmath-activo", i === activo);
      b.setAttribute("aria-pressed", String(i === activo));
    });
    const escribir = (poner: ReturnType<typeof celda>, u: UnidadTrig): void =>
      u === "radians" && exactoRad ? poner(`${exactoRad}\\,\\text{rad}`) : poner(null, textoAngulo(m, u).replace("-", "−"));
    ponerNombre(`${nombre}=`);
    escribir(ponerValor, unidad);
    escribir(ponerOtra, unidad === "radians" ? "degrees" : "radians");
    lectura.setText(textoAngulo(m, unidad).replace("-", "−"));
    deslizador.fijarValor(m.grados);

    for (const { c, f, nombre: poner, exacto, aprox } of filas) {
      const valor = m.razones[RAZON[c]], cerrado: ValorExacto | null = exactas?.[RAZON[c]] ?? null;
      marcar(f, c);
      poner(`\\${RAZON[c]} ${nombre}`);
      const entero = cerrado !== null && valor !== null && Math.abs(valor - Math.round(valor)) < 1e-12;
      f.toggleClass("lmath-trig-sin-valor", valor === null);
      if (cerrado && !entero) exacto(cerrado.tex); else exacto(null, "");
      aprox.setText(valor === null ? t().trig.info.noDefinida : decimal(valor));
    }
    for (const { c, f, aprox } of fichas) {
      const valor = m.razones[RAZON[c]];
      marcar(f, c);
      aprox.setText(valor === null ? "—" : decimal(valor));
    }
    const siguiente = animando ? "pause" : "play";
    if (siguiente !== glifo) {
      glifo = siguiente;
      animar.empty();
      montarIcono(animar, siguiente, 14);
      ponerTooltip(animar, animando ? t().botones.pausar : t().botones.reproducir);
    }
  };
  const marcar = (f: HTMLElement, c: ComponenteTrig): void => {
    const encendida = componentes.has(c);
    f.toggleClass("lmath-activo", encendida);
    f.setAttribute("aria-pressed", String(encendida));
    f.setCssProps({ "--lmath-color": colorComponente(c) });
  };

  return {
    refrescar,
    colocarMando: (alPie) => {
      pie.toggleClass("lmath-oculto", !alPie);
      const destino = alPie ? pie : panel;
      if (mando.parentElement !== destino) destino.append(mando);
    },
  };
}
