import type { MarkdownRenderChild } from "obsidian";
import type { CeldaVista, Resultado } from "../../algoritmo/contratos";
import { COLUMNAS_MAXIMAS, FILAS_MAXIMAS, type Sitio } from "../../algoritmo/documento";
import { nombreCelda, nombreColumna } from "../../lenguaje/arbol";
import { t } from "../../i18n";
import { ponerEtiquetaAccesible } from "./controles";

const ALTO_FILA = 28, FILAS_MINIMAS = 6, COLUMNAS_MINIMAS = 5, ALTO_MAXIMO = 420, SOBRANTES = 6;
export interface Seleccion { readonly a: Sitio; readonly b: Sitio }
/** `editando`: lo que se estaba tecleando en la celda cuando el bloque se rehizo. */
export interface EstadoHoja extends Seleccion { readonly scroll: readonly [number, number]; readonly editando?: string }
export interface OpcionesHoja {
  readonly celdas: readonly CeldaVista[];
  readonly estado: EstadoHoja;
  readonly tactil: boolean;
  readonly alElegir: (s: Seleccion) => void;
  readonly alEscribir: (en: Sitio, contenido: string, mover: Sitio) => void;
  readonly alBorrar: (s: Seleccion) => void;
  readonly alPegar: (en: Sitio, texto: string) => void;
  readonly alDeshacer: () => void;
  readonly alTeclear: () => void;
}
export interface Hoja { readonly estado: () => EstadoHoja; readonly enfocar: () => void; readonly editar: (contenido?: string) => void; readonly copiar: () => string }

export const textoFallaDe = (r: Extract<Resultado, { falla: unknown }>): string => t().lenguaje.fallas[r.falla](r.dato);
/** En una celda no cabe una fórmula: enteros, fracciones cortas y decimales; el valor exacto sale al elegirla. */
export function textoCelda(r: Resultado): string {
  if ("falla" in r) return "⚠";
  if (r.tipo === "logico") return r.texto === "true" ? "✓" : r.texto === "false" ? "✗" : "?";
  if (!r.aprox) return r.tipo === "num" && r.tex.startsWith("\\approx") ? `≈${corto(r.texto)}` : r.texto;
  if (r.aprox.tex.startsWith("=")) return r.aprox.texto;
  return /^-?\d{1,4}\/\d{1,4}$/.test(r.texto) ? r.texto : `≈${corto(r.aprox.texto)}`;
}
const corto = (s: string): string => { const n = Number(s); return Number.isFinite(n) && !/i/.test(s) ? String(Number(n.toPrecision(6))) : s; };
const entre = (n: number, a: number, b: number): number => Math.max(a, Math.min(b, n));
export const extremos = ({ a, b }: Seleccion): [Sitio, Sitio] => [{ col: Math.min(a.col, b.col), fila: Math.min(a.fila, b.fila) }, { col: Math.max(a.col, b.col), fila: Math.max(a.fila, b.fila) }];

export function montarHoja(padre: HTMLElement, limpieza: MarkdownRenderChild, o: OpcionesHoja): Hoja {
  const porSitio = new Map(o.celdas.map((c) => [nombreCelda(c.col, c.fila), c])), win = padre.win;
  const usadas = (eje: "col" | "fila"): number => o.celdas.reduce((n, c) => Math.max(n, c[eje] + 1), 0);
  let { a, b } = o.estado, filas = entre(Math.max(usadas("fila") + 2, a.fila + 2, b.fila + 1), FILAS_MINIMAS, FILAS_MAXIMAS), columnas = entre(Math.max(usadas("col") + 1, a.col + 2, b.col + 1), COLUMNAS_MINIMAS, COLUMNAS_MAXIMAS), editor: HTMLInputElement | null = null, arrastra = false;

  const marco = padre.createDiv({ cls: "lmath-hoja", attr: { role: "grid", tabindex: "0", dir: "ltr", "aria-multiselectable": "true" } });
  ponerEtiquetaAccesible(marco, t().algoritmo.hoja);
  marco.setCssStyles({ maxHeight: `${ALTO_MAXIMO}px` });
  const tabla = marco.createDiv({ cls: "lmath-hoja-tabla" }), cabeza = tabla.createDiv({ cls: "lmath-hoja-cabeza", attr: { role: "row" } }), cuerpo = tabla.createDiv({ cls: "lmath-hoja-cuerpo" });
  const vivas = new Map<string, HTMLElement>(), id = `lmath-hoja-${Math.random().toString(36).slice(2)}`;
  let primera = -1, ultima = -1;

  const pintarCabeza = (): void => {
    cabeza.empty();
    cabeza.createDiv({ cls: "lmath-hoja-esquina" });
    for (let c = 0; c < columnas; c++) cabeza.createDiv({ cls: "lmath-hoja-rotulo", text: nombreColumna(c), attr: { role: "columnheader", "data-col": String(c) } });
    tabla.setCssProps({ "--lmath-hoja-columnas": String(columnas) });
  };
  /** Solo las filas que se ven: una tabla de dos mil no puede costar dos mil. */
  const pintarFilas = (forzar = false): void => {
    const desde = Math.max(0, Math.floor(marco.scrollTop / ALTO_FILA) - SOBRANTES), hasta = Math.min(filas, Math.ceil((marco.scrollTop + (marco.clientHeight || ALTO_MAXIMO)) / ALTO_FILA) + SOBRANTES);
    if (!forzar && desde === primera && hasta === ultima) return;
    primera = desde; ultima = hasta;
    const editando = editor?.parentElement;
    cuerpo.empty();
    vivas.clear();
    cuerpo.setCssStyles({ height: `${filas * ALTO_FILA}px` });
    for (let f = desde; f < hasta; f++) {
      const fila = cuerpo.createDiv({ cls: "lmath-hoja-fila", attr: { role: "row" } });
      fila.setCssStyles({ top: `${f * ALTO_FILA}px` });
      fila.createDiv({ cls: "lmath-hoja-rotulo", text: String(f + 1), attr: { role: "rowheader", "data-fila": String(f) } });
      for (let c = 0; c < columnas; c++) {
        const k = nombreCelda(c, f), v = porSitio.get(k), celda = fila.createDiv({ cls: "lmath-hoja-celda", attr: { role: "gridcell", id: `${id}-${k}`, "data-col": String(c), "data-fila": String(f) } });
        vivas.set(k, celda);
        if (editando?.id === celda.id) { celda.appendChild(editor!); continue; }
        if (!v) continue;
        celda.setText(textoCelda(v.r));
        const falla = "falla" in v.r;
        celda.toggleClass("lmath-hoja-falla", falla);
        celda.toggleClass("lmath-hoja-texto", !falla && (v.r as { tipo: string }).tipo === "texto");
        if (falla) celda.setAttr("aria-label", textoFallaDe(v.r as Extract<Resultado, { falla: unknown }>));
      }
    }
    marcar();
  };
  const marcar = (): void => {
    const [p, q] = extremos({ a, b });
    for (const celda of vivas.values()) {
      const c = Number(celda.dataset.col), f = Number(celda.dataset.fila), dentro = c >= p.col && c <= q.col && f >= p.fila && f <= q.fila;
      celda.toggleClass("lmath-hoja-elegida", dentro);
      celda.toggleClass("lmath-hoja-activa", c === a.col && f === a.fila);
      celda.setAttr("aria-selected", String(dentro));
    }
    marco.setAttr("aria-activedescendant", `${id}-${nombreCelda(a.col, a.fila)}`);
  };
  const mostrar = (s: Sitio): void => {
    const arriba = s.fila * ALTO_FILA, alto = marco.clientHeight - ALTO_FILA;
    if (arriba < marco.scrollTop) marco.scrollTop = arriba; else if (arriba + ALTO_FILA > marco.scrollTop + alto) marco.scrollTop = arriba + ALTO_FILA - alto;
    pintarFilas();
    const el = vivas.get(nombreCelda(s.col, s.fila)), margen = (cabeza.firstElementChild as HTMLElement).offsetWidth;
    if (!el) return;
    if (el.offsetLeft - margen < marco.scrollLeft) marco.scrollLeft = el.offsetLeft - margen; else if (el.offsetLeft + el.offsetWidth > marco.scrollLeft + marco.clientWidth) marco.scrollLeft = el.offsetLeft + el.offsetWidth - marco.clientWidth;
  };
  const elegir = (na: Sitio, nb: Sitio = na): void => {
    a = na; b = nb;
    const f = Math.min(FILAS_MAXIMAS, Math.max(filas, b.fila + 2)), c = Math.min(COLUMNAS_MAXIMAS, Math.max(columnas, b.col + 2));
    if (c !== columnas) { columnas = c; filas = f; pintarCabeza(); pintarFilas(true); } else if (f !== filas) { filas = f; pintarFilas(true); }
    marcar();
    mostrar(b);
    o.alElegir({ a, b });
  };
  const mover = (s: Sitio, dc: number, df: number): Sitio => ({ col: entre(s.col + dc, 0, COLUMNAS_MAXIMAS - 1), fila: entre(s.fila + df, 0, FILAS_MAXIMAS - 1) });

  const cerrarEditor = (): string => {
    const e = editor!, celda = e.parentElement!, v = porSitio.get(nombreCelda(a.col, a.fila));
    editor = null;
    const valor = e.value;
    e.remove();
    if (v) celda.setText(textoCelda(v.r));
    return valor;
  };
  const editar = (contenido?: string): void => {
    if (editor) return;
    b = a;
    marcar();
    mostrar(a);
    const celda = vivas.get(nombreCelda(a.col, a.fila));
    if (!celda) return;
    const previo = porSitio.get(nombreCelda(a.col, a.fila))?.contenido ?? "";
    celda.empty();
    const e = editor = celda.createEl("input", { type: "text", attr: { spellcheck: "false", autocomplete: "off", autocapitalize: "off", "aria-label": nombreCelda(a.col, a.fila) } });
    e.value = contenido ?? previo;
    e.focus({ preventScroll: true });
    e.setSelectionRange(e.value.length, e.value.length);
    const terminar = (dc: number, df: number): void => {
      const aqui = a, valor = cerrarEditor(), sigue = mover(a, dc, df);
      marco.focus({ preventScroll: true });
      if (valor !== previo) o.alEscribir(aqui, valor, sigue); else elegir(sigue);
    };
    e.addEventListener("keydown", (x) => {
      if (x.isComposing) return;
      x.stopPropagation();
      if (x.key === "Enter") { x.preventDefault(); terminar(0, x.shiftKey ? -1 : 1); }
      else if (x.key === "Tab") { x.preventDefault(); terminar(x.shiftKey ? -1 : 1, 0); }
      else if (x.key === "Escape") { x.preventDefault(); cerrarEditor(); marco.focus({ preventScroll: true }); }
    });
    // Obsidian escucha en el documento: sin esto, copiar y pegar dentro de la celda actuaría sobre la hoja.
    for (const tipo of ["copy", "cut", "paste"] as const) e.addEventListener(tipo, (x) => x.stopPropagation());
    e.addEventListener("input", o.alTeclear);
    o.alTeclear();
    e.addEventListener("blur", () => { if (editor === e && e.isConnected) { const aqui = a, valor = cerrarEditor(); if (valor !== previo) o.alEscribir(aqui, valor, aqui); } });
  };
  const copiar = (): string => {
    const [p, q] = extremos({ a, b }), lineas: string[] = [];
    for (let f = p.fila; f <= q.fila; f++) { const xs: string[] = []; for (let c = p.col; c <= q.col; c++) { const v = porSitio.get(nombreCelda(c, f)); xs.push(!v || "falla" in v.r ? "" : v.r.aprox && v.r.tipo === "num" ? v.r.aprox.texto : v.r.texto); } lineas.push(xs.join("\t")); }
    return lineas.join("\n");
  };

  const sitioDe = (x: EventTarget | null): Sitio | null => { const el = (x as HTMLElement | null)?.closest?.<HTMLElement>(".lmath-hoja-celda"); return el ? { col: Number(el.dataset.col), fila: Number(el.dataset.fila) } : null; };
  marco.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || e.target === editor) return;
    const s = sitioDe(e.target), rotulo = (e.target as HTMLElement).closest<HTMLElement>(".lmath-hoja-rotulo");
    if (rotulo?.dataset.col) { const col = Number(rotulo.dataset.col); elegir({ col, fila: 0 }, { col, fila: Math.max(0, usadas("fila") - 1) }); }
    else if (rotulo?.dataset.fila) { const fila = Number(rotulo.dataset.fila); elegir({ col: 0, fila }, { col: Math.max(0, usadas("col") - 1), fila }); }
    if (!s) return;
    if (o.tactil) return;
    e.preventDefault();
    marco.focus({ preventScroll: true });
    if (e.shiftKey) elegir(a, s); else { arrastra = true; elegir(s); }
  });
  // En el móvil el dedo desplaza la hoja: elegir es un toque, y tocar lo ya elegido lo abre.
  if (o.tactil) marco.addEventListener("click", (e) => { const s = sitioDe(e.target); if (!s || e.target === editor) return; if (s.col === a.col && s.fila === a.fila) editar(); else elegir(s); });
  marco.addEventListener("pointermove", (e) => { if (!arrastra) return; const s = sitioDe(e.target); if (s && (s.col !== b.col || s.fila !== b.fila)) elegir(a, s); });
  limpieza.registerDomEvent(win, "pointerup", () => { arrastra = false; });
  marco.addEventListener("dblclick", (e) => { if (sitioDe(e.target) && !editor) editar(); });
  marco.addEventListener("keydown", (e) => {
    if (e.target !== marco) return;
    const flecha = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], PageUp: [0, -10], PageDown: [0, 10] }[e.key], orden = e.ctrlKey || e.metaKey;
    const hecho = (): void => { e.preventDefault(); e.stopPropagation(); };
    if (flecha) { hecho(); if (e.shiftKey) elegir(a, mover(b, flecha[0], flecha[1])); else elegir(mover(a, flecha[0], flecha[1])); }
    else if (e.key === "Home") { hecho(); elegir({ col: 0, fila: orden ? 0 : a.fila }); }
    else if (e.key === "Enter" || e.key === "F2") { hecho(); editar(); }
    else if (e.key === "Delete" || e.key === "Backspace") { hecho(); o.alBorrar({ a, b }); }
    else if (orden && e.key.toLowerCase() === "z") { hecho(); o.alDeshacer(); }
    else if (orden && e.key.toLowerCase() === "a") { hecho(); elegir({ col: 0, fila: 0 }, { col: Math.max(0, usadas("col") - 1), fila: Math.max(0, usadas("fila") - 1) }); }
    else if (e.key.length === 1 && !orden && !e.altKey) { hecho(); editar(e.key); }
  });
  marco.addEventListener("copy", (e) => { if (e.target !== marco) return; e.preventDefault(); e.stopPropagation(); e.clipboardData?.setData("text/plain", copiar()); });
  marco.addEventListener("paste", (e) => { if (e.target !== marco) return; e.preventDefault(); e.stopPropagation(); const s = e.clipboardData?.getData("text/plain"); if (s) o.alPegar(extremos({ a, b })[0], s); });
  marco.addEventListener("scroll", () => pintarFilas(), { passive: true });

  pintarCabeza();
  pintarFilas(true);
  const colocar = (): void => { [marco.scrollLeft, marco.scrollTop] = o.estado.scroll; pintarFilas(true); };
  colocar();
  win.requestAnimationFrame(() => { if (marco.isConnected) colocar(); });
  return { estado: () => ({ a, b, scroll: [marco.scrollLeft, marco.scrollTop], ...(editor ? { editando: editor.value } : {}) }), enfocar: () => marco.focus({ preventScroll: true }), editar, copiar };
}
