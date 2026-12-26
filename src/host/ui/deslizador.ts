// El deslizador hecho a mano (ver `montarDeslizador`) y la caja de mandos que monta uno por
// parámetro declarado.

import type { MarkdownPostProcessorContext } from "obsidian";

import { recorridoDeParametro, type Parametro, type Recorrido } from "../../engine/parsing/parametros";
import { ALTO_MANDO_PARAMETRO } from "./reparto";
import { montarEtiquetaMath, montarIcono, ponerEtiquetaAccesible, ponerTooltip } from "./controles";
import { t } from "../../i18n";
import type { PluginConAjustes } from "../ajustes";

/**
 * Deslizador hecho con dos `div` en vez de un `<input type="range">`.
 *
 * La manija y la pista de un `range` son pseudoelementos (`::-webkit-slider-thumb`): no se pueden
 * estilar en línea, hay que ganarle la especificidad a `app.css` de Obsidian, y WebKit alinea la
 * manija con el borde superior de la pista, así que centrarla exige un `margin-top` calculado.
 * Con dos divs, `top:50%` + `translateY(-50%)` centra por definición.
 *
 * Lo que el nativo daba gratis se pone a mano: `role="slider"`, `aria-valuemin/max/now`, foco
 * visible y flechas.
 */
export function montarDeslizador(
  padre: HTMLElement,
  op: {
    min: number;
    max: number;
    valor: number;
    /** Nombre accesible. */
    etiqueta: string;
    /** Salto de las flechas, y de Shift+flecha. En las unidades de `min`/`max`. */
    paso: number;
    pasoGrande: number;
    /**
     * Decimales del valor, para anunciarlo y limpiar la basura del redondeo. Sin fijar, entero.
     * Un parámetro se mueve de centésima en centésima, y anunciar `1` mientras la curva dice
     * `1,4` es lo que un lector de pantalla no debe hacer.
     */
    decimales?: number;
    /** Alto de la píldora: los mandos de parámetros se apilan y necesitan ser más bajos. */
    alto?: number;
    /** Se llama con el valor ya redondeado al paso. */
    alCambiar: (valor: number) => void;
  }
): { fijarValor: (valor: number) => void } {
  // La caja ocupa el alto entero y el disco corre por dentro. Las tres medidas guardan
  // proporción (fijando el alto salen las otras dos) y viajan a la hoja de estilos como
  // propiedades, para no tener dos verdades para una sola medida.
  const ALTO = op.alto ?? 22;          // alto de la píldora, y de la caja
  const MARGEN = Math.max(2, Math.round(ALTO * 3 / 22));  // aire entre manija y borde
  const LADO = ALTO - 2 * MARGEN;      // diámetro de la manija
  const raiz = padre.createDiv({ cls: "lmath-slider" });
  raiz.tabIndex = 0;
  raiz.setAttribute("role", "slider");
  ponerEtiquetaAccesible(raiz, op.etiqueta);
  raiz.setAttribute("aria-valuemin", String(op.min));
  raiz.setAttribute("aria-valuemax", String(op.max));
  raiz.setCssProps({
    "--lmath-slider-alto": `${ALTO}px`,
    "--lmath-slider-manija": `${LADO}px`,
  });

  raiz.createDiv({ cls: "lmath-slider-pista" });
  raiz.createDiv({ cls: "lmath-slider-manija" });

  let valor = op.valor;
  const acotar = (v: number) => Math.max(op.min, Math.min(op.max, v));

  /** Coloca la manija sin redondear: al arrastrar el círculo, el ángulo es fraccionario. */
  const fijarValor = (v: number) => {
    valor = acotar(v);
    const u = op.max === op.min ? 0 : (valor - op.min) / (op.max - op.min);
    // Recorrido útil: el ancho menos la manija y sus márgenes, escrito con `calc` para no medir el
    // ancho en cada refresco.
    raiz.setCssProps({
      "--lmath-slider-x": `calc(${MARGEN}px + ${u} * (100% - ${LADO + 2 * MARGEN}px))`,
    });
    raiz.setAttribute("aria-valuenow", valor.toFixed(op.decimales ?? 0));
  };
  fijarValor(op.valor);

  const emitir = (v: number) => {
    // El redondeo a la rejilla deja basura binaria (`0,1+0,2`): recortar a los decimales del paso
    // hace que el número anunciado, el enseñado y el que llega a la fórmula sean el mismo.
    const rejilla = Math.round(acotar(v) / op.paso) * op.paso;
    const redondeado = acotar(Number(rejilla.toFixed(op.decimales ?? 0)));
    fijarValor(redondeado);
    op.alCambiar(redondeado);
  };

  /** Valor bajo el puntero, midiendo sobre el mismo recorrido útil que usa `fijarValor`. */
  const valorEn = (clientX: number): number => {
    const caja = raiz.getBoundingClientRect();
    const util = Math.max(1, caja.width - LADO - 2 * MARGEN);
    const u = (clientX - caja.left - MARGEN - LADO / 2) / util;
    return op.min + Math.max(0, Math.min(1, u)) * (op.max - op.min);
  };

  let arrastrando = false;
  raiz.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0) return;
    arrastrando = true;
    raiz.setPointerCapture(ev.pointerId);
    raiz.focus();
    emitir(valorEn(ev.clientX));
  });
  raiz.addEventListener("pointermove", (ev) => {
    if (arrastrando) emitir(valorEn(ev.clientX));
  });
  const soltar = (ev: PointerEvent) => {
    if (!arrastrando) return;
    arrastrando = false;
    if (raiz.hasPointerCapture?.(ev.pointerId)) raiz.releasePointerCapture(ev.pointerId);
  };
  raiz.addEventListener("pointerup", soltar);
  raiz.addEventListener("pointercancel", soltar);

  // El arrastre es solo del deslizador. `touch-action:none` (en la hoja) aparta al navegador, pero
  // no a los gestos de Obsidian en el móvil (deslizar abre la barra lateral), que son oyentes JS
  // en un antecesor: el evento se detiene aquí. Se paran las familias táctil y de puntero porque
  // no sabemos con cuál está escrito el gesto; `preventDefault` en `touchmove` frena además a quien
  // mire `defaultPrevented`. El `click` y el ratón sintetizado siguen subiendo, así que tocar un
  // deslizador sigue cerrando el menú ☰ (`cerrarMenuAlPulsarFuera`).
  const soloMio = (ev: Event) => ev.stopPropagation();
  for (const tipo of ["pointerdown", "pointermove", "pointerup", "pointercancel",
    "touchstart", "touchend", "touchcancel"] as const) {
    raiz.addEventListener(tipo, soloMio);
  }
  raiz.addEventListener("touchmove", (ev) => {
    ev.stopPropagation();
    ev.preventDefault();
  }, { passive: false });

  raiz.addEventListener("keydown", (ev) => {
    const salto = ev.shiftKey ? op.pasoGrande : op.paso;
    let nuevo: number | null = null;
    if (ev.key === "ArrowRight" || ev.key === "ArrowUp") nuevo = valor + salto;
    else if (ev.key === "ArrowLeft" || ev.key === "ArrowDown") nuevo = valor - salto;
    else if (ev.key === "Home") nuevo = op.min;
    else if (ev.key === "End") nuevo = op.max;
    if (nuevo === null) return;
    ev.preventDefault();
    emitir(nuevo);
  });

  // El anillo de foco lo pone `.lmath-slider:focus-visible`: así no aparece al hacer clic.

  return { fijarValor };
}

/** Lo que tarda un mando en recorrer su rango entero, y lo que dura cada valor si son enteros. */
const DURACION_RECORRIDO_MS = 6000;
const DURACION_ENTERO_MS = 600;

/** El ▶ de un parámetro: lo lleva de un extremo al otro, ida y vuelta, hasta que se para. */
function montarAnimacion(
  fila: HTMLElement, escrito: string, r: Recorrido, valor: () => number, poner: (v: number) => void,
): { parar: () => void } {
  const boton = fila.createDiv({ cls: "lmath-parametro-animar" });
  boton.tabIndex = 0;
  boton.setAttribute("role", "button");
  const amplitud = r.max - r.min;
  const duracion = r.paso === 1 ? Math.max(DURACION_RECORRIDO_MS, amplitud * DURACION_ENTERO_MS) : DURACION_RECORRIDO_MS;
  let frame: number | null = null;
  const rotular = () => {
    boton.empty();
    montarIcono(boton, frame === null ? "play" : "pause", 14);
    ponerTooltip(boton, frame === null ? t().parametros.animar(escrito) : t().botones.pausar);
  };
  const parar = () => {
    if (frame === null) return;
    window.cancelAnimationFrame(frame);
    frame = null;
    rotular();
  };
  const arrancar = () => {
    let sentido = valor() >= r.max ? -1 : 1, posicion = valor(), antes = performance.now();
    const paso = (ahora: number) => {
      if (!boton.isConnected) { frame = null; return; }
      posicion += sentido * amplitud * Math.min(100, ahora - antes) / duracion;
      antes = ahora;
      if (posicion >= r.max) { posicion = r.max; sentido = -1; }
      else if (posicion <= r.min) { posicion = r.min; sentido = 1; }
      const enRejilla = Number((Math.round(posicion / r.paso) * r.paso).toFixed(r.decimales));
      poner(Math.max(r.min, Math.min(r.max, enRejilla)));
      frame = window.requestAnimationFrame(paso);
    };
    frame = window.requestAnimationFrame(paso);
    rotular();
  };
  const alternar = () => { if (frame === null) arrancar(); else parar(); };
  boton.addEventListener("click", alternar);
  boton.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    alternar();
  });
  rotular();
  return { parar };
}

/**
 * La vista de mandos del panel: una fila por parámetro con su nombre, su valor y su deslizador.
 * Se devuelve escondida; la enciende la barra de vistas. Vive en el panel porque un mando
 * gobierna una letra de la fórmula. El nombre se pinta en LaTeX (`\alpha`), como se escribió.
 */
export function montarCajaMandos(
  plugin: PluginConAjustes,
  panelLatex: HTMLElement,
  parametros: readonly Parametro[],
  ctx: MarkdownPostProcessorContext,
  alCambiar: (nombre: string, valor: number) => void
): HTMLElement {
  // Se alterna con la zona de tarjetas por `display`. Se construye una vez: los mandos tienen
  // estado (la posición de cada manija) y rehacerlos lo perdería.
  const caja = panelLatex.createDiv({ cls: "lmath-parametros" });

  for (const p of parametros) {
    if (p.depende) continue;
    const fila = caja.createDiv({ cls: "lmath-parametro" });
    // El nombre va tal como se escribió: una letra suelta también es LaTeX válido.
    const nombre = fila.createDiv({ cls: "lmath-parametro-nombre" });
    montarEtiquetaMath(plugin, nombre, p.escrito, ctx);
    const r = recorridoDeParametro(p);
    const lectura = fila.createDiv({ cls: "lmath-parametro-valor" });
    lectura.setText(p.valor.toFixed(r.decimales));
    const poner = (v: number) => {
      lectura.setText(v.toFixed(r.decimales));
      alCambiar(p.nombre, v);
    };
    let actual = p.valor;
    const mando = montarDeslizador(fila, {
      min: r.min, max: r.max, valor: p.valor,
      etiqueta: t().parametros.mando(p.escrito),
      paso: r.paso, pasoGrande: r.pasoGrande,
      decimales: r.decimales,
      alto: ALTO_MANDO_PARAMETRO,
      alCambiar: (v) => { animacion.parar(); actual = v; poner(v); },
    });
    const animacion = montarAnimacion(fila, p.escrito, r, () => actual, (v) => {
      if (v === actual) return;
      actual = v;
      mando.fijarValor(v);
      poner(v);
    });
  }

  return caja;
}
