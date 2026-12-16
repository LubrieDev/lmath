// Las pestañas del editor de ajustes. Cada una pinta lo que dice el texto del bloque y pide a la
// ventana (`ui/ajustesBloque`) el texto nuevo; aquí no se escribe en la nota ni se guarda estado.
// Los cambios son funciones del texto VIGENTE al escribir, así que dos seguidos no se pisan.

import { t } from "../../i18n";
import type { EstiloLinea, GrosorLinea, TrazoLinea } from "../../engine/parsing/estiloLinea";
import type { LimitesVista } from "../../engine/contracts";
import type { UnidadCabecera } from "../../engine/parsing/limitesVista";
import {
  anadirParametro, componerRango, dominioDeLinea, ecuacionesDe, fijarDominio, fijarParametro,
  parametrosDeFuente, rangoEscrito, sinDirectivaDom,
} from "../edicionFuente";
import {
  cambiarEstilo, componerCabecera, estiloDeLinea, fijarEstiloEnLinea, leerOpcionesCabecera,
  lineasDeEcuaciones, rangoDeVista, type OpcionesEscritas, type SeccionLeida,
} from "../reescrituraBloque";
import { montarIcono, ponerTooltip } from "./controles";

export const PESTANAS = ["ecuaciones", "vista", "curvas", "parametros"] as const;
export type Pestana = typeof PESTANAS[number];

export interface OpcionesCambio {
  /** La vista previa vuelve a su encuadre propio (el escrito o el automático). */
  readonly encuadrePropio?: boolean;
  /** `false`: no rehacer los controles (se está escribiendo en ellos). */
  readonly rehacer?: boolean;
  /** Qué decir si el cambio no se puede expresar en el bloque. */
  readonly invalido?: string;
}

export interface ApiPaneles {
  readonly modo: string;
  readonly seccion: () => SeccionLeida;
  /** Pide un cambio; `null` desde `fn` significa que no se puede escribir. */
  readonly cambiar: (fn: (s: SeccionLeida) => SeccionLeida | null, opciones?: OpcionesCambio) => void;
  /** Texto que se está tecleando en Ecuaciones: se escribe al dejar de teclear. */
  readonly borrador: (source: string | null) => void;
  readonly vista: () => LimitesVista;
  /** Cuántas curvas del cuerpo admiten estilo y dominio. */
  readonly curvasDe: (source: string) => number;
  readonly reservados: (source: string) => ReadonlySet<string> | undefined;
  readonly globales: () => { bloqueo: boolean };
}

const UNIDADES: readonly (UnidadCabecera | null)[] = [null, "numbers", "pi", "both", "auto"];
const TRAZOS: readonly TrazoLinea[] = ["solid", "dashed", "dotted"];
const GROSORES: readonly GrosorLinea[] = ["thin", "normal", "thick"];
const NUM_COLORES = 6;

/** Hace pulsable un elemento que no es `<button>` (Obsidian viste los botones a su manera). */
export function accionable(el: HTMLElement, accion: () => void, habilitado = true): void {
  el.setAttr("role", el.getAttr("role") ?? "button");
  el.setAttr("aria-disabled", habilitado ? null : "true");
  el.toggleClass("lmath-deshabilitado", !habilitado);
  if (!habilitado) return;
  el.tabIndex = 0;
  el.addEventListener("click", (e) => { e.stopPropagation(); accion(); });
  el.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    accion();
  });
}

export function boton(padre: HTMLElement, texto: string, accion: () => void, primario = false): HTMLElement {
  const b = padre.createDiv({ cls: "lmath-ajustes-boton", text: texto });
  b.toggleClass("lmath-ajustes-boton-primario", primario);
  accionable(b, accion);
  return b;
}

/** Una muestra de línea en miniatura: el trazo o el grosor que se está eligiendo, dibujado. */
function muestraLinea(padre: HTMLElement, trazo: TrazoLinea, grosor: GrosorLinea): void {
  const ancho = { thin: 1.25, normal: 2, thick: 3.5 }[grosor];
  const guion = { solid: null, dashed: "6 4", dotted: `0.1 ${ancho + 2.5}` }[trazo];
  const svg = padre.createSvg("svg", {
    cls: "lmath-ajustes-linea",
    attr: { viewBox: "0 0 28 10", width: 28, height: 10, "aria-hidden": "true" },
  });
  svg.createSvg("line", {
    attr: {
      x1: 2, y1: 5, x2: 26, y2: 5, stroke: "currentColor", "stroke-width": ancho,
      "stroke-linecap": "round", ...(guion ? { "stroke-dasharray": guion } : {}),
    },
  });
}

function seccion(padre: HTMLElement, rotulo: string): HTMLElement {
  const s = padre.createDiv({ cls: "lmath-ajustes-seccion" });
  s.createDiv({ cls: "lmath-ajustes-rotulo", text: rotulo });
  return s;
}

/** Control segmentado: una fila de opciones excluyentes, la elegida en relleno. */
export function segmentado<T>(
  padre: HTMLElement,
  opciones: readonly { valor: T; texto?: string; tip?: string; pintar?: (el: HTMLElement) => void }[],
  actual: T,
  alElegir: (v: T) => void,
): HTMLElement {
  const fila = padre.createDiv({ cls: "lmath-segmentado" });
  fila.setAttr("role", "radiogroup");
  for (const o of opciones) {
    const seg = fila.createDiv({ cls: "lmath-segmento" });
    seg.setAttr("role", "radio");
    seg.setAttr("aria-checked", String(o.valor === actual));
    seg.toggleClass("lmath-activo", o.valor === actual);
    if (o.texto) seg.createSpan({ text: o.texto });
    o.pintar?.(seg);
    if (o.tip) { ponerTooltip(seg, o.tip); seg.setAttr("aria-label", o.tip); }
    accionable(seg, () => { if (o.valor !== actual) alElegir(o.valor); });
  }
  return fila;
}

/** Enter ejecuta `alEnter`. */
function entrada(
  padre: HTMLElement, valor: string, etiqueta: string, alEnter?: () => void, marcador = "",
): HTMLInputElement {
  const i = padre.createEl("input", { cls: "lmath-entrada", type: "text", value: valor });
  i.setAttr("aria-label", etiqueta);
  i.setAttr("placeholder", marcador);
  i.setAttr("spellcheck", "false");
  i.setAttr("dir", "ltr");
  if (alEnter) i.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.isComposing) return;
    e.preventDefault();
    alEnter();
  });
  return i;
}

// ── Ecuaciones ─────────────────────────────────────────────────────────────────────────

function panelEcuaciones(panel: HTMLElement, api: ApiPaneles): void {
  const txt = t().menuBloque;
  const { source } = api.seccion();
  const area = panel.createEl("textarea", { cls: "lmath-codigo" });
  area.value = source;
  area.rows = Math.min(14, Math.max(8, source.split("\n").length + 2));
  area.setAttr("aria-label", txt.pestanaEcuaciones);
  area.setAttr("spellcheck", "false");
  area.setAttr("dir", "ltr");
  area.addEventListener("input", () => api.borrador(area.value));
  area.addEventListener("blur", () => api.borrador(null));
  panel.createDiv({ cls: "lmath-ajustes-fila-detalle", text: txt.ecuacionesAyuda });
}

// ── Vista ──────────────────────────────────────────────────────────────────────────────

function panelVista(panel: HTMLElement, api: ApiPaneles): void {
  const txt = t().menuBloque;
  const actual = api.seccion();
  const opciones = leerOpcionesCabecera(actual.cabecera);
  if (!opciones) {
    panel.createDiv({ cls: "lmath-ajustes-aviso", text: txt.cabeceraIlegible });
    return;
  }

  /** Cambia opciones de la cabecera; al tocar el rango, la línea `dom:` deja de existir. */
  const escribir = (cambio: Partial<OpcionesEscritas>, extra?: OpcionesCambio) => {
    api.cambiar((s) => {
      const leidas = leerOpcionesCabecera(s.cabecera);
      if (!leidas) return null;
      return {
        cabecera: componerCabecera(api.modo, { ...leidas, ...cambio }),
        source: cambio.rango === undefined ? s.source : sinDirectivaDom(s.source),
      };
    }, extra);
  };

  const ejes = seccion(panel, txt.ejes);
  segmentado<UnidadCabecera | null>(ejes, UNIDADES.map((u) => ({
    valor: u,
    texto: u === null ? txt.global : u === "numbers" ? "123" : u === "pi" ? "π" : u === "both" ? "123·π" : txt.auto,
    tip: u === null ? txt.globalDetalle : u === "numbers" ? txt.numeros : u === "pi" ? txt.pi
      : u === "both" ? txt.ambos : txt.auto,
  })), opciones.unidad, (u) => escribir({ unidad: u }));

  const vista = seccion(panel, txt.vista);
  const rango = rangoEscrito(opciones.rango, actual.source);
  const lectura = vista.createDiv({ cls: "lmath-ajustes-lectura" });
  lectura.setText(rango ?? txt.vistaAutomatica);
  lectura.toggleClass("lmath-ajustes-lectura-codigo", rango !== null);
  const acciones = vista.createDiv({ cls: "lmath-ajustes-acciones" });
  boton(acciones, txt.fijarVista, () => {
    const v = api.vista();
    escribir({ rango: rangoDeVista(v.domX, v.domY) });
  }, true);
  if (rango !== null) {
    // Sin vista no hay nada que bloquear: el bloqueo se va con ella.
    boton(acciones, txt.quitarVista, () => escribir({ rango: null, bloqueo: null }, { encuadrePropio: true }));
  }

  const limites = seccion(panel, txt.limites);
  const v = api.vista();
  const iniciales = (rango ?? rangoDeVista(v.domX, v.domY)).split(/[,:]/).map((x) => x.trim());
  const campos: HTMLInputElement[] = [];
  const aplicar = () => {
    const [a, b, c, d] = campos.map((i) => i.value);
    const nuevo = componerRango(a, b, c, d);
    if (nuevo === null) { api.cambiar(() => null, { invalido: txt.limitesInvalidos }); return; }
    escribir({ rango: nuevo }, { encuadrePropio: true });
  };
  ["x", "y"].forEach((eje, k) => {
    const fila = limites.createDiv({ cls: "lmath-ajustes-intervalo" });
    fila.createSpan({ text: eje });
    campos.push(entrada(fila, iniciales[2 * k] ?? "", `${eje} ${txt.desde}`, aplicar));
    fila.createSpan({ text: "…" });
    campos.push(entrada(fila, iniciales[2 * k + 1] ?? "", `${eje} ${txt.hasta}`, aplicar));
  });
  boton(limites.createDiv({ cls: "lmath-ajustes-acciones" }), txt.aplicar, aplicar);

  // Bloqueo: un interruptor. Solo escribe `lock`/`free` cuando lo elegido DIFIERE del ajuste
  // general; si coincide, quita la palabra y deja mandar al ajuste.
  const conVista = rango !== null;
  const bloqueado = opciones.bloqueo ?? api.globales().bloqueo;
  const fila = panel.createDiv({ cls: "lmath-ajustes-fila" });
  const textos = fila.createDiv({ cls: "lmath-ajustes-fila-textos" });
  textos.createDiv({ cls: "lmath-ajustes-fila-titulo", text: txt.bloquear });
  textos.createDiv({ cls: "lmath-ajustes-fila-detalle", text: conVista ? txt.bloquearDetalle : txt.bloquearSinVista });
  const interruptor = fila.createDiv({ cls: "lmath-interruptor" });
  interruptor.setAttr("role", "switch");
  interruptor.setAttr("aria-checked", String(conVista && bloqueado));
  interruptor.setAttr("aria-label", txt.bloquear);
  interruptor.toggleClass("lmath-activo", conVista && bloqueado);
  interruptor.createDiv({ cls: "lmath-interruptor-manija" });
  accionable(interruptor, () => {
    const quiere = !bloqueado;
    api.cambiar((s) => {
      const leidas = leerOpcionesCabecera(s.cabecera);
      return leidas && {
        cabecera: componerCabecera(api.modo, { ...leidas, bloqueo: quiere === api.globales().bloqueo ? null : quiere }),
        source: s.source,
      };
    });
  }, conVista);
}

// ── Curvas ─────────────────────────────────────────────────────────────────────────────

/** La línea del cuerpo donde se escribe la curva `c`, o null si no tiene una propia. */
function lineaDeCurva(source: string, c: number, total: number): number | null {
  return lineasDeEcuaciones(source.split(/\r?\n/), total, (p) => ecuacionesDe(p).length)[c] ?? null;
}

function panelCurvas(panel: HTMLElement, api: ApiPaneles): void {
  const txt = t().menuBloque;
  const { source } = api.seccion();
  const total = api.curvasDe(source);
  const lineas = source.split(/\r?\n/);
  if (total === 0) panel.createDiv({ cls: "lmath-ajustes-fila-detalle", text: txt.sinCurvas });

  const escribirEstilo = (c: number, cambio: Parameters<typeof cambiarEstilo>[1]) => {
    api.cambiar((s) => {
      const i = lineaDeCurva(s.source, c, api.curvasDe(s.source));
      if (i === null) return null;
      const nuevas = s.source.split(/\r?\n/);
      nuevas[i] = fijarEstiloEnLinea(nuevas[i], cambiarEstilo(estiloDeLinea(nuevas[i]), cambio));
      return { cabecera: s.cabecera, source: nuevas.join("\n") };
    });
  };

  for (let c = 0; c < total; c++) {
    const i = lineaDeCurva(source, c, total);
    const estilo: EstiloLinea = (i !== null ? estiloDeLinea(lineas[i]) : null) ?? {};
    const tarjeta = panel.createDiv({ cls: "lmath-ajustes-curva" });
    const titulo = tarjeta.createDiv({ cls: "lmath-ajustes-curva-titulo" });
    const punto = titulo.createSpan({ cls: "lmath-ajustes-punto" });
    punto.setCssProps({ "--lmath-ajustes-color": `var(--lmath-curva-${(estilo.color ?? c % NUM_COLORES) + 1})` });
    titulo.createSpan({ text: txt.curva(c + 1) });
    if (i === null) {
      tarjeta.createDiv({ cls: "lmath-ajustes-fila-detalle", text: txt.curvaCompartida });
      continue;
    }

    // Color: «automático» (el de su turno en la paleta) y los seis con nombre.
    const muestras = tarjeta.createDiv({ cls: "lmath-ajustes-muestras" });
    muestras.setAttr("role", "radiogroup");
    const muestra = (valor: number | null, tip: string) => {
      const m = muestras.createDiv({ cls: "lmath-ajustes-muestra" });
      if (valor === null) m.addClass("lmath-ajustes-muestra-auto");
      else m.setCssProps({ "--lmath-ajustes-color": `var(--lmath-curva-${valor + 1})` });
      const activa = (estilo.color ?? null) === valor;
      m.toggleClass("lmath-activo", activa);
      m.setAttr("role", "radio");
      m.setAttr("aria-checked", String(activa));
      m.setAttr("aria-label", tip);
      ponerTooltip(m, tip);
      accionable(m, () => { if (!activa) escribirEstilo(c, { color: valor }); });
    };
    muestra(null, txt.colorAuto);
    for (let k = 0; k < NUM_COLORES; k++) muestra(k, txt.colores[k]);

    segmentado<TrazoLinea>(tarjeta, TRAZOS.map((v) => ({
      valor: v, tip: txt.trazos[v], pintar: (el) => muestraLinea(el, v, "normal"),
    })), estilo.trazo ?? "solid", (v) => escribirEstilo(c, { trazo: v === "solid" ? null : v }));
    segmentado<GrosorLinea>(tarjeta, GROSORES.map((v) => ({
      valor: v, tip: txt.grosores[v], pintar: (el) => muestraLinea(el, "solid", v),
    })), estilo.grosor ?? "normal", (v) => escribirEstilo(c, { grosor: v === "normal" ? null : v }));

    // Dominio: `{desde ≤ x ≤ hasta}`. Se escribe con Enter o al salir de los dos campos.
    const dominio = dominioDeLinea(lineas[i]);
    tarjeta.createDiv({ cls: "lmath-ajustes-fila-detalle", text: txt.dominio });
    const fila = tarjeta.createDiv({ cls: "lmath-ajustes-intervalo" });
    let escrito = `${dominio.desde}\n${dominio.hasta}`;
    const aplicar = () => {
      const a = desde.value.trim(), b = hasta.value.trim();
      if (`${a}\n${b}` === escrito) return;
      escrito = `${a}\n${b}`;
      api.cambiar((s) => {
        const nuevo = fijarDominio(s.source, c, api.curvasDe(s.source), a, b);
        return nuevo === null ? null : { cabecera: s.cabecera, source: nuevo };
      }, { invalido: txt.dominioInvalido });
    };
    const desde = entrada(fila, dominio.desde, `${txt.curva(c + 1)} ${txt.desde}`, aplicar, txt.desde);
    fila.createSpan({ text: `≤ ${dominio.variable === "\\theta" ? "θ" : dominio.variable} ≤` });
    const hasta = entrada(fila, dominio.hasta, `${txt.curva(c + 1)} ${txt.hasta}`, aplicar, txt.hasta);
    fila.addEventListener("focusout", (ev) => {
      if (!fila.contains(ev.relatedTarget as Node | null)) aplicar();
    });
  }
}

// ── Parámetros ─────────────────────────────────────────────────────────────────────────

function panelParametros(panel: HTMLElement, api: ApiPaneles): void {
  const txt = t().menuBloque;
  const { source } = api.seccion();
  const parametros = parametrosDeFuente(source, api.reservados(source));

  const escribir = (fn: (source: string) => string | null) => {
    api.cambiar((s) => {
      const nuevo = fn(s.source);
      return nuevo === null ? null : { cabecera: s.cabecera, source: nuevo };
    }, { invalido: txt.parametroInvalido });
  };

  if (parametros.length === 0)
    panel.createDiv({ cls: "lmath-ajustes-fila-detalle", text: txt.parametrosVacio });
  for (const p of parametros) {
    const fila = panel.createDiv({ cls: "lmath-ajustes-intervalo" });
    fila.createSpan({ cls: "lmath-ajustes-nombre", text: p.escrito });
    fila.createSpan({ text: "=" });
    const valor = entrada(fila, p.valor, `${txt.valor} ${p.escrito}`);
    valor.addEventListener("change", () =>
      escribir((s) => fijarParametro(s, p.nombre, valor.value, api.reservados(s))));
    const quitar = fila.createDiv({ cls: "lmath-ajustes-quitar" });
    montarIcono(quitar, "cerrar", 12);
    quitar.setAttr("aria-label", txt.borrar(p.escrito));
    accionable(quitar, () => escribir((s) => fijarParametro(s, p.nombre, null, api.reservados(s))));
  }

  const nuevo = seccion(panel, txt.nuevoParametro);
  const fila = nuevo.createDiv({ cls: "lmath-ajustes-intervalo" });
  const anadir = () => {
    const n = nombre.value, v = valor.value;
    escribir((s) => anadirParametro(s, n, v, api.reservados(s)));
  };
  const nombre = entrada(fila, "", txt.nombre, anadir, txt.nombre);
  fila.createSpan({ text: "=" });
  const valor = entrada(fila, "1", txt.valor, anadir, txt.valor);
  boton(nuevo.createDiv({ cls: "lmath-ajustes-acciones" }), txt.anadir, anadir, true);
}

export function construirPanel(panel: HTMLElement, pestana: Pestana, api: ApiPaneles): void {
  ({ ecuaciones: panelEcuaciones, vista: panelVista, curvas: panelCurvas, parametros: panelParametros })[pestana](panel, api);
}
