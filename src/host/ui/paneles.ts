// Los montajes del panel de fórmula: el de tres vistas de los operadores, el de _graph/_system
// con su desplegable de opciones, y los que lo envuelven para _derivate e _integral. Comparten
// el scroller y el armazón del menú; los distingue qué opciones ofrecen.

import { MarkdownRenderChild, type MarkdownPostProcessorContext } from "obsidian";

import type { Motor } from "../contexto";
import { alCambiarReparto, type Reparto } from "./reparto";
import { crearScrollerLatex } from "./scrollerLatex";
import { crearMenuDesplegable, cerrarMenuAlPulsarFuera } from "./menu";
import { estiloBotonPanel, estiloBotonOpciones } from "./estilos";
import { ponerTooltip, crearBotonOpciones, iconoBotonOpciones, montarEtiquetaMath } from "./controles";
import { montarCajaMandos } from "./deslizador";
import { montarIcono } from "./controles";
import { baseAutomatica, salvoDesigualdades } from "../analysis/transformaciones";
import { leerDesigualdad } from "../../engine/parsing/desigualdad";
import { prepararPresentacionParametros } from "../analysis/presentacionParametros";
import {
  derivadaOperadorLatex, derivadaOperadorSimplificadoLatex, derivadaLatex,
} from "../../CAS/api-legado";
import {
  integralOperadorLatex, integralValorLatex, integralPrimitivaLatex,
} from "../../CAS/api-legado";
import { cuerpoAreaLatexExacto } from "../analysis/areaIntegral";
import { despejarEcuaciones } from "../../CAS/api-legado";
import { t } from "../../i18n";
import type { Parametro } from "../../engine/parsing/parametros";
import { IntegralRemota } from "../analysis/integralRemota";
import { panelRemoto } from "../info/panelRemoto";
import type { ModoCalculo } from "../analysis/calculo";
import type { ResultadoCASHost } from "../cas/contrato";

export type RefrescoPanel = (() => Promise<void>) & { invalidar?: () => void };
interface FormulasPanel { operador: string | readonly string[]; resultado: string | readonly string[] }

interface MandosParametros {
  parametros: readonly Parametro[];
  alCambiar: (nombre: string, valor: number) => void;
}

/**
 * Panel de los bloques de operador (_derivate, _integral): el scroller y una barra de tres
 * vistas: el operador sin evaluar (por defecto), el resultado evaluado y ambas apiladas. Solo
 * alterna la fórmula mostrada; lo graficado no cambia. Los dos bloques se distinguen solo por sus
 * textos.
 */
export async function montarPanelVistas(
  motor: Motor,
  contenedor: HTMLElement,
  ctx: MarkdownPostProcessorContext,
  limpieza: MarkdownRenderChild,
  reparto: Reparto,
  config: {
    /** Con la que se abre el panel; sin decirlo, el operador. */
    readonly vistaInicial?: "resultado";
    /** La fórmula de partida (`d/dx(f)`, `∫ₐᵇ f dx`), vista por defecto. */
    readonly operador: string | readonly string[];
    /** La fórmula evaluada (`f'(x)=…`, `[F(x)]ₐᵇ = …`), o varias. */
    readonly resultado: string | readonly string[];
    /** Glifo del botón principal, el que devuelve a la vista «operador». */
    readonly glifoOperador: string;
    readonly tooltipOperador: string;
    /** Tooltip del botón de opciones cerrado. */
    readonly tooltipOpciones: string;
    readonly mandos?: MandosParametros;
    readonly actualizar?: () => FormulasPanel | Promise<FormulasPanel>;
    /** @deprecated Accepted for caller compatibility; never rendered. */
    readonly estado?: string;
    /** @deprecated Only its presence as a nonempty value selects async busy
     * handling for older callers. The text is never rendered. */
    readonly textoPendiente?: string;
    readonly asincrono?: boolean;
    readonly invalidar?: () => void;
    readonly opciones: ReadonlyArray<{
      readonly etiqueta: string;
      readonly tex: string;
      readonly vista: "resultado" | "ambas";
    }>;
  }
): Promise<RefrescoPanel> {
  const { panelLatex, zona, renderLatex } = crearScrollerLatex(motor.plugin, contenedor, ctx, limpieza, reparto);
  // Cada vista es una lista de fórmulas, aunque casi siempre tenga una sola.
  const enLista = (f: string | readonly string[]): readonly string[] =>
    typeof f === "string" ? [f] : f;
  let operador = enLista(config.operador);
  let resultado = enLista(config.resultado);
  const asincrono = config.asincrono ?? !!config.textoPendiente;
  let version = 0, cerrado = false, enMandos = false;
  limpieza.register(() => { cerrado = true; version++; });
  // El panel solo contiene matemática: los estados del worker son resultados estructurados y los
  // diagnósticos van al plano.
  const ponerPendiente = (pendiente = false) => {
    if (cerrado) return;
    panelLatex.setAttribute("aria-busy", String(pendiente));
    zona.style.visibility = pendiente ? "hidden" : "";
  };
  ponerPendiente();
  const cajaMandos = config.mandos?.parametros.length
    ? montarCajaMandos(motor.plugin, panelLatex, config.mandos.parametros, ctx, config.mandos.alCambiar) : null;
  const verMandos = (si: boolean) => {
    enMandos = si;
    zona.setCssStyles({ display: si ? "none" : "flex" });
    cajaMandos?.setCssStyles({ display: si ? "flex" : "none" });
  };

  // En «ambas» `latexDe` devuelve las dos vistas seguidas y `renderLatex` las apila.
  type Vista = "operador" | "resultado" | "ambas";
  const latexDe = (v: Vista): readonly string[] =>
    v === "operador" ? operador : v === "resultado" ? resultado : [...operador, ...resultado];
  // Firma comparable de una vista, para saber si una opción cambiaría lo mostrado.
  const firmaDe = (v: Vista): string => latexDe(v).join(" ");
  const disponible = (v: Vista): boolean => v === "operador" || resultado.length > 0;

  const { barra, menu, caja, itemEstilo } = crearMenuDesplegable(panelLatex);
  const btnOriginal = barra.createDiv();
  ponerTooltip(btnOriginal, config.tooltipOperador);
  montarEtiquetaMath(motor.plugin, btnOriginal, config.glifoOperador, ctx);
  const btnMandos = cajaMandos ? barra.createDiv() : null;
  if (btnMandos) {
    ponerTooltip(btnMandos, t().botones.parametros);
    montarIcono(btnMandos, "sliders", 16);
  }
  const btnOpciones = crearBotonOpciones(barra, config.tooltipOpciones);

  const items = config.opciones.map((o) => {
    const el = caja.createDiv();
    ponerTooltip(el, o.etiqueta);
    montarEtiquetaMath(motor.plugin, el, o.tex, ctx);
    return el;
  });

  let vista: Vista = config.vistaInicial ?? "operador";
  let abierto = false;
  // La vista combinada solo existe si hay sitio para las dos fórmulas: en flotante cada tarjeta
  // quedaría ilegible. Depende del ancho, no del dispositivo, como todo lo que es reparto.
  const sobra = (v: Vista): boolean => reparto.estrecho && v === "ambas";
  // Una opción está habilitada si aplicarla cambiaría la fórmula mostrada.
  const sincronizar = () => {
    estiloBotonPanel(btnOriginal, !enMandos && vista === "operador");
    if (btnMandos) estiloBotonOpciones(btnMandos, enMandos);
    estiloBotonOpciones(btnOpciones, (!enMandos && vista !== "operador") || abierto);
    iconoBotonOpciones(btnOpciones, abierto, config.tooltipOpciones);
    const actual = firmaDe(vista);
    items.forEach((el, i) => {
      const v = config.opciones[i].vista;
      itemEstilo(el, disponible(v) && firmaDe(v) !== actual);
      // `itemEstilo` reescribe el `cssText` entero: el `display` va después.
      el.style.display = sobra(v) ? "none" : "";
    });
    menu.style.display = abierto ? "flex" : "none";
  };
  // Al estrecharse con la vista combinada puesta se vuelve al operador. Al ensancharse la opción
  // reaparece, pero la vista no se restaura sola.
  alCambiarReparto(reparto, () => {
    if (!sobra(vista)) { sincronizar(); return; }
    vista = "operador";
    void renderLatex(operador).then(sincronizar);
  });
  const aplicar = async (i: number) => {
    abierto = false;
    verMandos(false);
    const v = config.opciones[i].vista;
    if (disponible(v) && firmaDe(v) !== firmaDe(vista)) { vista = v; await renderLatex(latexDe(vista)); }
    sincronizar();
  };
  btnOriginal.addEventListener("click", () => void (async () => {
    abierto = false;
    verMandos(false);
    if (vista !== "operador") { vista = "operador"; await renderLatex(operador); }
    sincronizar();
  })());
  btnMandos?.addEventListener("click", () => {
    abierto = false; verMandos(!enMandos); sincronizar();
  });
  btnOpciones.addEventListener("click", (e) => { e.stopPropagation(); abierto = !abierto; sincronizar(); });
  items.forEach((el, i) => el.addEventListener("click", () => void aplicar(i)));

  cerrarMenuAlPulsarFuera(barra, caja, limpieza, () => {
    if (!abierto) return;
    abierto = false;
    sincronizar();
  });

  sincronizar();
  await renderLatex(latexDe(vista));
  const refrescar: RefrescoPanel = async () => {
    const actualVersion = ++version;
    if (cerrado) return;
    if (asincrono) ponerPendiente(true);
    const actual = await config.actualizar?.();
    if (cerrado || actualVersion !== version) return;
    if (actual) { operador = enLista(actual.operador); resultado = enLista(actual.resultado); }
    await renderLatex(latexDe(vista));
    if (cerrado || actualVersion !== version) return;
    ponerPendiente();
    sincronizar();
  };
  refrescar.invalidar = () => { if (cerrado) return; version++; config.invalidar?.();
    if (asincrono) ponerPendiente(true); };
  return refrescar;
}

/**
 * Panel de _graph / _system: el scroller y la barra de transformaciones ([Original] [Opciones ▾]).
 */
export async function montarPanelLatex(
  motor: Motor,
  contenedor: HTMLElement,
  ecuaciones: readonly string[],
  ctx: MarkdownPostProcessorContext,
  limpieza: MarkdownRenderChild,
  reparto: Reparto,
  /** Parámetros declarados y qué hacer al mover uno; sin ellos no hay vista de mandos. */
  mandos?: {
    parametros: readonly Parametro[];
    alCambiar: (nombre: string, valor: number) => void;
  },
  /** Una fórmula ya escrita, que el panel enseña tal cual en lugar de las ecuaciones. */
  fija?: string | null
): Promise<void> {
  const { panelLatex, zona, renderLatex } =
    crearScrollerLatex(motor.plugin, contenedor, ctx, limpieza, reparto);

  // La vista de mandos ocupa la misma caja que las tarjetas y se alterna desde la barra. Se
  // construye antes que la barra, que necesita saber si existe.
  const cajaMandos = mandos && mandos.parametros.length > 0
    ? montarCajaMandos(motor.plugin, panelLatex, mandos.parametros, ctx, mandos.alCambiar)
    : null;

  // La barra alterna la fórmula mostrada, no lo graficado. La simplificación es automática y
  // siempre se aplica en `base`; la única transformación de menú es Despejar y, para implícitas,
  // y solo si no está en automático. El panel arranca en esa base (despejada si `despejarAuto`) y
  // «Original» vuelve a ella.
  const ajustes = motor.obtenerAjustes();
  const presentacion = prepararPresentacionParametros(ecuaciones, mandos?.parametros ?? []);
  const latex = (lineas: readonly string[]) => fija ?? presentacion.latex(lineas, motor.sistema || lineas.every((l) => leerDesigualdad(l) !== null));
  const base = baseAutomatica(presentacion.ecuaciones, ajustes);
  const original = latex(base);
  // Sin ninguna transformación manual no hay nada que alternar y se omite la barra.
  const todas: ReadonlyArray<{
    etiqueta: string; tex: string; auto: boolean; fn: (e: readonly string[]) => string[];
  }> = [
    // `etiqueta` es el título accesible; `tex`, el glifo que se renderiza en el botón.
    { etiqueta: t().botones.despejarY, tex: "y=f(x)", auto: ajustes.despejarAuto, fn: salvoDesigualdades(despejarEcuaciones) },
  ];
  const transformaciones = todas.filter((t) => !t.auto);

  // La barra existe si hay algo que alternar: una transformación manual o la vista de mandos.
  const hayTransformaciones = !fija && ecuaciones.some((ec) => !leerDesigualdad(ec)) && transformaciones.length > 0;
  if (hayTransformaciones || cajaMandos) {
    // Estado encadenable: las transformaciones se aplican sobre la expresión mostrada.
    let estado: readonly string[] = base;

    const { barra, menu, caja, itemEstilo } = crearMenuDesplegable(panelLatex);
    const estiloBoton = (b: HTMLElement, activo: boolean) => estiloBotonPanel(b, activo);
    // El glifo de «Original» es `f(x)` en _graph y una llave de sistema en _system.
    const btnOriginal = barra.createDiv();
    ponerTooltip(btnOriginal, t().botones.original);
    montarEtiquetaMath(motor.plugin, 
      btnOriginal,
      motor.sistema ? String.raw`\scriptstyle{\begin{cases}\\\end{cases}}` : "f(x)",
      ctx
    );
    // Lleva icono en vez de glifo: no enseña otra forma de la fórmula sino otra cosa.
    const btnMandos = cajaMandos ? barra.createDiv() : null;
    if (btnMandos) {
      ponerTooltip(btnMandos, t().botones.parametros);
      montarIcono(btnMandos, "sliders", 16);
    }
    let enMandos = false;
    const verMandos = (si: boolean) => {
      enMandos = si;
      zona.setCssStyles({ display: si ? "none" : "flex" });
      cajaMandos?.setCssStyles({ display: si ? "flex" : "none" });
    };

    const btnOpciones = hayTransformaciones
      ? crearBotonOpciones(barra, t().botones.transformaciones) : null;

    // Cada opción muestra el glifo de la transformación renderizado con KaTeX.
    const items = transformaciones.map((t) => {
      const el = caja.createDiv();
      ponerTooltip(el, t.etiqueta);
      montarEtiquetaMath(motor.plugin, el, t.tex, ctx);
      return el;
    });

    let abierto = false;
    const esOriginal = () => latex(estado) === original;
    const sincronizar = () => {
      // En los mandos ninguno de los dos botones está activo: son vistas hermanas.
      estiloBoton(btnOriginal, !enMandos && esOriginal());
      // Estilo de botón-icono: un glifo suelto en una caja pensada para una palabra sale descentrado.
      if (btnMandos) estiloBotonOpciones(btnMandos, enMandos);
      if (btnOpciones) {
        estiloBotonOpciones(btnOpciones, (!enMandos && !esOriginal()) || abierto);
        iconoBotonOpciones(btnOpciones, abierto, t().botones.transformaciones);
      }
      const actual = latex(estado);
      items.forEach((el, i) => itemEstilo(el, latex(transformaciones[i].fn(estado)) !== actual));
      menu.style.display = abierto ? "flex" : "none";
    };
    const aplicar = async (i: number) => {
      abierto = false;
      verMandos(false);   // transformar es hablar de la fórmula: se vuelve a ella
      const nuevo = transformaciones[i].fn(estado);
      if (latex(nuevo) !== latex(estado)) { estado = nuevo; await renderLatex(latex(estado)); }
      sincronizar();
    };
    btnOriginal.addEventListener("click", () => void (async () => {
      abierto = false;
      verMandos(false);
      if (!esOriginal()) { estado = base; await renderLatex(original); }
      sincronizar();
    })());
    btnMandos?.addEventListener("click", () => {
      abierto = false;
      verMandos(!enMandos);   // el mismo botón lleva y trae, como el f(x) del plano
      sincronizar();
    });
    btnOpciones?.addEventListener("click", (e) => { e.stopPropagation(); abierto = !abierto; sincronizar(); });
    items.forEach((el, i) => el.addEventListener("click", () => void aplicar(i)));

    cerrarMenuAlPulsarFuera(barra, caja, limpieza, () => {
      if (!abierto) return;
      abierto = false;
      sincronizar();
    });

    sincronizar();
  }

  await renderLatex(original);
}

/**
 * Panel de _derivate: el operador `\frac{d}{dx}\left(f\right)` y la derivada evaluada
 * `f'\left(x\right) = …`, servidos a `montarPanelVistas`. El plano grafica siempre la derivada.
 */
export async function montarPanelDerivada(
  motor: Motor,
  contenedor: HTMLElement,
  entrada: readonly string[] | (() => readonly string[]),
  ctx: MarkdownPostProcessorContext,
  limpieza: MarkdownRenderChild,
  reparto: Reparto,
  mandos?: MandosParametros
): Promise<() => Promise<void>> {
  const escribir = (source: string): string => derivadaLatex(source.split("\n"));
  const remoto = panelRemoto(motor.plugin, limpieza, "derivada-panel", escribir, (r) => r.estado === "terminado" && r.tipo === "derivada-panel" ? r.vista : undefined);
  let refrescar: RefrescoPanel | undefined, llegoAntes = false, escrita: string | null = null;
  const alLlegar = () => { if (refrescar) void refrescar(); else llegoAntes = true; };
  const calcular = () => {
    const ecuaciones = typeof entrada === "function" ? entrada() : entrada;
    // El operador muestra la función ya simplificada (`d/dx(6x)`); la derivada evaluada no cambia.
    const operadorSimp = derivadaOperadorSimplificadoLatex(ecuaciones); // null si no es explícito
    // Si el bloque no es explícito, cae al operador crudo `d/dx(f)`.
    const operador = operadorSimp ?? derivadaOperadorLatex(ecuaciones);

    // Mientras llega la derivada nueva se deja la anterior: al mover un deslizador no parpadea.
    const source = ecuaciones.join("\n"), estado = remoto.obtener(source, alLlegar);
    if (estado.estado === "listo") escrita = estado.valor;
    else if (estado.estado === "fallo") escrita = estado.causa === "error" ? escribir(source) : null;
    return { operador, resultado: escrita === null ? [] : escrita };
  };
  refrescar = await montarPanelVistas(motor, contenedor, ctx, limpieza, reparto, {
    ...calcular(), actualizar: calcular, mandos,
    glifoOperador: "\\frac{d}{dx}\\left(f(x)\\right)",
    tooltipOperador: t().botones.operador,
    tooltipOpciones: t().botones.derivadaEvaluada,
    opciones: [
      { etiqueta: t().botones.derivada, tex: "f'(x)", vista: "resultado" },
      // El glifo de la vista combinada apila el operador sobre la derivada.
      {
        etiqueta: t().botones.operadorYDerivada,
        tex: "\\begin{matrix}\\frac{d}{dx}\\left(f(x)\\right)\\\\ f'\\left(x\\right)\\end{matrix}",
        vista: "ambas",
      },
    ],
  });
  if (llegoAntes) await refrescar();
  return refrescar;
}

const GLIFO_CALCULO: Record<ModoCalculo, { operador: string; resultado: string }> = {
  limit: { operador: "\\lim f(x)", resultado: "\\lim f(x)=L" },
  sum: { operador: "\\sum a_n", resultado: "\\sum a_n=S" },
  taylor: { operador: "f(x)", resultado: "T_n(x)" },
};

/** Panel de _limit, _sum y _taylor: abre por el resultado, que ya lleva dentro la pregunta. */
export function montarPanelCalculo(
  motor: Motor,
  contenedor: HTMLElement,
  modo: ModoCalculo,
  calculo: () => FormulasPanel,
  ctx: MarkdownPostProcessorContext,
  limpieza: MarkdownRenderChild,
  reparto: Reparto,
  mandos?: MandosParametros
): Promise<RefrescoPanel> {
  return montarPanelVistas(motor, contenedor, ctx, limpieza, reparto, {
    ...calculo(), actualizar: calculo, mandos, vistaInicial: "resultado",
    glifoOperador: GLIFO_CALCULO[modo].operador,
    tooltipOperador: t().botones.operador,
    tooltipOpciones: t().botones.resultado,
    opciones: [{ etiqueta: t().botones.resultado, tex: GLIFO_CALCULO[modo].resultado, vista: "resultado" }],
  });
}

/**
 * Panel de _integral, espejo del de _derivate:
 *   • Operador (por defecto): `\int_a^b f\,dx`.
 *   • Primitiva: Barrow `\left[F(x)\right]_a^b = <valor>`. Si el integrador no cubre el
 *     integrando, cae al valor sin corchete (`\int_a^b f\,dx = <área>`).
 *   • Ambas, apiladas.
 * El plano grafica siempre el integrando y sombrea la región.
 */
export async function montarPanelIntegral(
  motor: Motor,
  contenedor: HTMLElement,
  entrada: string | (() => string),
  ctx: MarkdownPostProcessorContext,
  limpieza: MarkdownRenderChild,
  reparto: Reparto,
  mandos?: MandosParametros,
  alCalcular?: () => void
): Promise<RefrescoPanel> {
  const remota = motor.plugin.crearSesionCAS ? new IntegralRemota(motor.plugin.crearSesionCAS()) : null;
  let cerrado = false;
  limpieza.register(() => { cerrado = true; remota?.cerrar(); });
  const fuente = () => typeof entrada === "function" ? entrada() : entrada;
  const presentar = (r: ResultadoCASHost | null): FormulasPanel => {
    if (r?.estado === "terminado" && r.tipo==="integral-panel") return r.vista;
    const operador = integralOperadorLatex(fuente());
    return { operador, resultado: operador };
  };
  const calcular = () => {
    const source = typeof entrada === "function" ? entrada() : entrada;
    const operador = integralOperadorLatex(source);
    // El valor en forma exacta cuando existe (`\frac{8}{3}`, `\ln 3`) y `\approx <decimal>` si no.
    const { cuerpo, conector } = cuerpoAreaLatexExacto(source);
    const barrow = cuerpo === null ? null : integralPrimitivaLatex(source);
    // Sin valor (integrando degenerado, divergente, límites no numéricos) el panel se queda con
    // la fórmula y ninguna etiqueta: el diagnóstico vive en el plano.
    const resultado = cuerpo === null
      ? (barrow ?? operador)
      : barrow
        ? `${barrow} ${conector} ${cuerpo}`
        : integralValorLatex(source, cuerpo, conector);

    return { operador, resultado };
  };
  const inicial = remota ? presentar(await remota.calcular(fuente())) : calcular();
  if (cerrado) return async () => {};
  return montarPanelVistas(motor, contenedor, ctx, limpieza, reparto, {
    ...inicial, actualizar: remota ? async () => {
      const r = await remota.calcular(fuente());
      if (r && !cerrado) alCalcular?.();
      return presentar(r);
    } : calcular, mandos,
    asincrono: remota !== null,
    invalidar: () => remota?.invalidar(fuente()),
    glifoOperador: "\\int_a^b f(x)\\,dx",
    tooltipOperador: t().botones.operador,
    tooltipOpciones: t().botones.primitivaEvaluada,
    opciones: [
      { etiqueta: t().botones.primitiva, tex: "\\left[F(x)\\right]_a^b", vista: "resultado" },
      {
        etiqueta: t().botones.operadorYPrimitiva,
        tex: "\\begin{matrix}\\int_a^b f\\,dx\\\\ \\left[F(x)\\right]_a^b\\end{matrix}",
        vista: "ambas",
      },
    ],
  });
}
