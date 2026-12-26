import { MarkdownRenderChild, Notice, type MarkdownPostProcessorContext } from "obsidian";

import { numeroATexto } from "../../engine/analysis/formatoNumero";
import { sustituirParametros } from "../../engine/parsing/parametros";
import { paletaPlano, type ColorRGBA } from "../../engine/rendering/paleta";
import { alternarLinea, estaEscrita, peticionesEn } from "../../espacio/arrastre";
import { Camara3D, VISTAS, VISTA_INICIAL, type Orientacion } from "../../espacio/camara";
import {
  aMundo, aNormal, encajar, pasoBonito, type Pieza3D,
} from "../../espacio/composicion";
import { ASPECTOS, type Aspecto, type Caja, type Eje, type Escena3D, type Objeto3D, type Vec3 } from "../../espacio/contratos";
import { planoDe } from "../../espacio/cortes";
import { alternarAspecto, aplicarParametros, leerEscena3D, leerLimites3D, reservados3D, separarParametros3D } from "../../espacio/lectura";
import { cortarRayo } from "../../espacio/mallas";
import { conNivel } from "../../espacio/niveles";
import { seVe, type Composicion3D, type Encargo3D } from "../../espacio/trabajo";
import { RAMPA_ALTURA, tintaDeAltura } from "../../espacio/tintas";
import { escalar, sumar, unitario } from "../../espacio/vectores";
import { LienzoGL, type LineaGL } from "../../espacio/webgl";
import { idiomaActivo, t } from "../../i18n";
import { glifoEspacio, lineaEspacioALatex } from "../analysis/latexEspacio";
import { leerCabeceraGraph, lineaDeValla } from "../cabeceraGraph";
import type { Motor } from "../contexto";
import { guardarEstado, recuperarEstado } from "../estadoBloque";
import { Taller3D } from "../espacio/taller";
import { montarExamen, montarInfoEspacio } from "../info/espacio";
import { esMovilVertical, esTactil } from "../plataforma";
import { montarAjustesBloque, vistaPreviaDe, type VistaBloque } from "../ui/ajustesBloque";
import { montarBotonFormula, type Vuelta } from "../ui/botonFormula";
import { montarEtiquetaMath, montarIcono, ponerTooltip } from "../ui/controles";
import type { Retratable } from "../ui/lamina";
import { montarChipExportar, parametrosALatex } from "../ui/exportar";
import { montarChipEditar } from "../ui/edicionBloque";
import { escribirSeccion, insertarBloque } from "../ui/escrituraNota";
import { marcarChip } from "../ui/estilos";
import { aplicarFuente } from "../ui/fuenteElegida";
import type { NombreIcono } from "../ui/iconos";
import { montarMenuCurva, type OpcionCurva } from "../ui/menuCurva";
import { aCadenaRGBA, aplicarPaletaPlano } from "../ui/paletaCSS";
import type { Hoja } from "../ui/pizarra";
import { escrito, montarAlternadorPizarra, SOLO_PLANO, type Procedimiento } from "../ui/procedimiento";
import { montarPanelFormulas } from "../ui/panelVector";
import {
  ALTO_PANEL, ANCHO_MINIMO_COLUMNAS, PROPORCION_PLANO_FLOTANTE, altoColumnas, aplicarCajaPanel, avisarCambioDeReparto,
  esTemaOscuro, ladoChip, ladoIcono, type Reparto,
} from "../ui/reparto";
import { recordarPlegado } from "../plegados";
import { montarAsas } from "./espacioAsas";
import { leerColor, subirEscena, type Subida } from "./espacioSubida";

const A_LA_FIGURA: Vuelta = { icono: "axes_3d", titulo: () => t().espacio.verFigura };
const REPOSO_MS = 140;
/** Radianes por segundo del giro lento: una vuelta en unos veinticinco segundos. */
const GIRO_LENTO = 0.25;
const ANCHO_ESCALA = 34;
const FILAS_DERECHA = 6;

/** Bloque `_graph3d`: la escena en WebGL y, encima, los textos en el lienzo 2D del bloque. */
export async function procesarEspacio(
  motor: Motor, source: string, el: HTMLElement, ctx: MarkdownPostProcessorContext,
): Promise<void> {
  const previa = vistaPreviaDe(ctx);
  const contenedor = el.createDiv({ cls: "lmath-container", attr: { lang: idiomaActivo() } });
  aplicarFuente(contenedor, motor.obtenerAjustes());
  const limpieza = new MarkdownRenderChild(contenedor);
  let cerrado = false;
  limpieza.register(() => { cerrado = true; });
  ctx.addChild(limpieza);
  motor.registrarRecarga(limpieza, source, el, ctx);
  const ventana = contenedor.win;

  const cabecera = leerCabeceraGraph(el, ctx, "graph3d");
  let cuadroCabecera = 0;
  limpieza.registerEvent(motor.plugin.app.workspace.on("editor-change", () => {
    ventana.cancelAnimationFrame(cuadroCabecera);
    cuadroCabecera = ventana.requestAnimationFrame(() => {
      if (cerrado || !el.isConnected || leerCabeceraGraph(el, ctx, "graph3d") === cabecera) return;
      limpieza.unload();
      el.empty();
      void procesarEspacio(motor, source, el, ctx);
    });
  }));
  limpieza.register(() => ventana.cancelAnimationFrame(cuadroCabecera));

  let alRevelar: () => void = () => { /* nadie espera todavía */ };
  const primeraVez = new Promise<void>((r) => { alRevelar = r; });
  const revelar = () => { contenedor.setCssStyles({ visibility: "visible" }); alRevelar(); };
  limpieza.register(() => alRevelar());
  contenedor.setCssStyles({ visibility: "hidden" });
  const redDeSeguridad = window.setTimeout(revelar, 2000);
  limpieza.register(() => window.clearTimeout(redDeSeguridad));

  const vista = leerLimites3D(cabecera);
  const { parametros, source: cuerpoEscrito } = separarParametros3D(source);
  /** El bloque con lo que se haya movido a mano y aún no esté en la nota. */
  let vivo = source, cuerpo = cuerpoEscrito;
  const heredado = previa ? null : recuperarEstado(ctx.sourcePath, source), miradaInicial = previa?.vistaInicial?.mirada ?? heredado?.mirada;
  const valores = new Map(parametros.map((p) => [p.nombre, heredado?.valores.get(p.nombre) ?? p.valor] as const));
  const conValores = (s: string): string => sustituirParametros(s, parametros, valores);
  const leer = (): Escena3D => leerEscena3D(cuerpo, conValores);
  let escena = leer();

  const tactil = esTactil();
  const reparto: Reparto = {
    estrecho: false, abierto: false, panel: null, ladoChip: ladoChip(tactil), alto: ALTO_PANEL, panelCompleto: true,
    ...(previa ? { plegado: false } : recordarPlegado(motor.plugin.app, ctx, el, "graph3d", source, heredado?.plegado)),
  };
  let alMoverParametro: () => void = () => { /* la escena aún no está montada */ };
  const lineas = escena.objetos.map((o) => o.linea);
  await montarPanelFormulas(motor, contenedor, ctx, limpieza, reparto, {
    formulas: lineas.length ? lineas.map(lineaEspacioALatex) : ["z=\\text{[...]}"],
    glifos: lineas.length ? lineas.map(glifoEspacio) : ["z"],
    mandos: { parametros: parametros.map((p) => ({ ...p, valor: valores.get(p.nombre) ?? p.valor })), alCambiar: (nombre, v) => { valores.set(nombre, v); alMoverParametro(); } },
  });
  if (cerrado) return;

  const wrap = contenedor.createDiv({ cls: "lmath-grafica" });
  aplicarPaletaPlano(wrap);
  wrap.style.cssText = `position:relative; width:100%; height:${ALTO_PANEL}px;`;
  reparto.plano = wrap;
  let sincronizarBotonFormula: () => void = () => { /* aún no hay botón */ };
  let anchoAplicado = -1;
  const aplicarReparto = () => {
    const ancho = contenedor.clientWidth;
    if (ancho <= 0) return;
    const estrecho = ancho < ANCHO_MINIMO_COLUMNAS || esMovilVertical();
    if (estrecho === reparto.estrecho && ancho === anchoAplicado) return;
    anchoAplicado = ancho;
    reparto.estrecho = estrecho;
    if (!estrecho) reparto.abierto = false;
    contenedor.toggleClass("lmath-estrecho", estrecho);
    aplicarCajaPanel(reparto);
    avisarCambioDeReparto(reparto);
    sincronizarBotonFormula();
    wrap.style.height = estrecho ? `${Math.max(Math.round(ancho * PROPORCION_PLANO_FLOTANTE), 12 + FILAS_DERECHA * (reparto.ladoChip + 4))}px` : `${altoColumnas(reparto)}px`;
  };
  aplicarReparto();

  const canvas = wrap.createEl("canvas", { cls: "lmath-lienzo-3d" });
  canvas.tabIndex = 0;
  canvas.setAttribute("aria-label", t().espacio.lienzo);
  const ctx2d = canvas.getContext("2d");
  const capaRotulos = wrap.createDiv({ cls: "lmath-rotulos" });

  let velo: HTMLElement | null = null;
  const avisar = (aviso: { etiqueta: string; detalle: string } | null) => {
    velo?.remove();
    velo = null;
    if (!aviso) return;
    velo = wrap.createDiv();
    velo.createDiv({ cls: "lmath-velo" });
    const msg = velo.createDiv({ cls: "lmath-velo-mensaje", attr: { dir: "auto" } });
    msg.createDiv({ text: aviso.etiqueta, cls: "lmath-velo-titulo" });
    msg.createDiv({ text: aviso.detalle, cls: "lmath-velo-detalle" });
  };
  if (!ctx2d || !LienzoGL.obtener()) { avisar(t().espacio.sinWebgl); revelar(); return; }

  const camara = new Camara3D();
  if (miradaInicial) Object.assign(camara, miradaInicial);
  let caja: Caja = [[-1, 1], [-1, 1], [-1, 1]], encaje = encajar(caja), piezas: readonly Pieza3D[] = [], compuesta = false;
  let lienzo: LienzoGL | null = null;
  let subidas: Subida | null = null;
  let mostrarMarcas = false;
  let ancho = 0, alto = 0, dpr = 1;
  let cursor: { x: number; y: number } | null = null, lectura: Vec3 | null = null;

  const conAspecto = !previa && escena.objetos.some((o) => !["punto", "vector", "curva", "recta"].includes(o.tipo));
  const conGiro = !ventana.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const conSistema = !previa && escena.objetos.filter((o) => planoDe(o)).length > 1;
  const filasIzquierda = (previa ? 0 : 2) + (conAspecto ? 1 : 0) + (conGiro ? 1 : 0) + (conSistema ? 1 : 0), filaPasos = filasIzquierda - (conSistema ? 2 : 1), filaGiro = previa ? 0 : filaPasos - 1;

  const soltarRecursos = () => { subidas?.borrar(); subidas = null; };
  limpieza.register(soltarRecursos);

  const colorDe = (i: number): ColorRGBA => { const c = paletaPlano().curvas; return c[i % c.length]; };

  const subir = (gl: LienzoGL) => {
    soltarRecursos();
    lienzo = gl;
    subidas = subirEscena(gl, { piezas, caja, encaje, aspecto: escena.aspecto, claro: !esTemaOscuro(wrap), colorDe, marcados: mostrarMarcas ? examen.obtener().examen?.marcas ?? [] : [] });
  };

  /** Rejilla de las tres caras que quedan detrás del dibujo, según de dónde se mire. */
  const fondoGL = (gl: LienzoGL, atras: readonly number[]): { lineas: LineaGL[]; borrar: () => void } => {
    const pal = paletaPlano(), m = encaje.mitad, rejilla: number[] = [], bordes: number[] = [];
    for (const e of [0, 1, 2] as const) {
      const [a, b] = ([0, 1, 2] as const).filter((x) => x !== e);
      const en = (va: number, vb: number): Vec3 => { const p = [0, 0, 0]; p[e] = atras[e] * m[e]; p[a] = va; p[b] = vb; return [p[0], p[1], p[2]]; };
      for (const t1 of subidas!.marcas[a]) rejilla.push(...en(t1.n, -m[b]), ...en(t1.n, m[b]), 0);
      for (const t2 of subidas!.marcas[b]) rejilla.push(...en(-m[a], t2.n), ...en(m[a], t2.n), 0);
      for (const s of [-1, 1]) { bordes.push(...en(s * m[a], -m[b]), ...en(s * m[a], m[b]), 0, ...en(-m[a], s * m[b]), ...en(m[a], s * m[b]), 0); }
    }
    const r1 = gl.subirTramos(new Float32Array(rejilla)), r2 = gl.subirTramos(new Float32Array(bordes));
    const comun = { min: [-9, -9, -9] as Vec3, max: [9, 9, 9] as Vec3, radio: 0.5 };
    return {
      lineas: [{ ...comun, recurso: r1, color: leerColor(pal.rejilla) }, { ...comun, recurso: r2, color: leerColor(pal.marca, 0.55) }],
      borrar: () => { r1.borrar(); r2.borrar(); },
    };
  };

  const pintarEjes = (atras: readonly number[]) => {
    const pal = paletaPlano(), m = encaje.mitad;
    const bajoChips = 6 + filasIzquierda * (reparto.ladoChip + 4), trasChips = 8 + reparto.ladoChip + 4, bajoDerecha = 6 + FILAS_DERECHA * (reparto.ladoChip + 4);
    const ocupados: { x: number; y: number; ancho: number }[] = [];
    const texto = (s: string, p: [number, number], fuente: string, tinta: string, cede: boolean) => {
      ctx2d.font = `${fuente} ${pal.fuente}`; ctx2d.fillStyle = tinta;
      ctx2d.textAlign = "center"; ctx2d.textBaseline = "middle";
      const ancho = ctx2d.measureText(s).width, libre = p[1] - 6 < bajoDerecha ? Math.min(p[0], wrap.clientWidth - trasChips - ancho / 2) : p[0];
      const x = p[1] - 6 < bajoChips ? Math.max(libre, trasChips + ancho / 2) : libre;
      if (cede && ocupados.some((o) => Math.abs(o.x - x) < (o.ancho + ancho) / 2 + 3 && Math.abs(o.y - p[1]) < 12)) return;
      ocupados.push({ x, y: p[1], ancho });
      ctx2d.fillText(s, x, p[1]);
    };
    const centro = camara.proyectar([0, 0, 0]);
    if (!centro) return;
    // La `z` se rotula en la arista vertical que cae más a un lado, donde no tapa el dibujo.
    const lados = [[-atras[0], atras[1]], [atras[0], -atras[1]]].map(([sx, sy]) => ({ sx, sy, p: camara.proyectar([sx * m[0], sy * m[1], 0]) }));
    const vertical = (lados[0].p?.[0] ?? 0) <= (lados[1].p?.[0] ?? 0) ? lados[0] : lados[1];
    const aristas: readonly { eje: Eje; en: (v: number) => Vec3 }[] = [
      { eje: 0, en: (v) => [v, -atras[1] * m[1], atras[2] * m[2]] },
      { eje: 1, en: (v) => [-atras[0] * m[0], v, atras[2] * m[2]] },
      { eje: 2, en: (v) => [vertical.sx * m[0], vertical.sy * m[1], v] },
    ];
    for (const { eje, en } of aristas) {
      const a = camara.proyectar(en(-m[eje])), b = camara.proyectar(en(m[eje]));
      if (!a || !b) continue;
      const d = [b[0] - a[0], b[1] - a[1]], largo = Math.hypot(d[0], d[1]);
      if (largo < 34) continue;
      let n = [-d[1] / largo, d[0] / largo];
      const medio = [(a[0] + b[0]) / 2 - centro[0], (a[1] + b[1]) / 2 - centro[1]];
      if (n[0] * medio[0] + n[1] * medio[1] < 0) n = [-n[0], -n[1]];
      const marcas = subidas!.marcas[eje], salto = Math.max(1, Math.ceil(24 * marcas.length / largo));
      const cero = marcas.findIndex((q) => q.v === 0);
      marcas.forEach((q, i) => {
        if ((i - Math.max(cero, 0)) % salto !== 0) return;
        const p = camara.proyectar(en(q.n));
        if (p) texto(numeroATexto(q.v, "evaluado"), [p[0] + n[0] * 13, p[1] + n[1] * 11], "10.5px", pal.etiqueta, true);
      });
      const u = [d[0] / largo, d[1] / largo];
      // La x y la y acaban en la misma esquina: su letra va a media arista; la z, en la punta.
      const letra: [number, number] = eje === 2 ? [b[0] + u[0] * 13, b[1] + u[1] * 13]
        : [(a[0] + b[0]) / 2 + n[0] * 31, (a[1] + b[1]) / 2 + n[1] * 27];
      texto("xyz"[eje], letra, "600 12px", pal.eje, false);
    }
  };

  const nodosRotulo = new Map<string, HTMLElement>();
  const junto = (en: Vec3): [number, number] | null => { const s = camara.proyectar(aNormal(encaje, en)); return s && [s[0] + 10, s[1] - 12]; };
  const alLado = (desde: Vec3, hasta: Vec3): [number, number] | null => {
    const a = camara.proyectar(aNormal(encaje, desde)), b = camara.proyectar(aNormal(encaje, hasta));
    if (!a || !b) return null;
    const dx = b[0] - a[0], dy = b[1] - a[1], largo = Math.hypot(dx, dy) || 1, k = 16 * (dx < 0 ? -1 : 1) / largo;
    return [a[0] + 0.55 * dx + dy * k, a[1] + 0.55 * dy - dx * k];
  };
  /** Junto al último tercio de una recta, donde no la tapan los puntos que la definen. */
  const junta = (tramos: Float32Array): [number, number] | null => {
    const n = tramos.length / 7, en = (k: number): Vec3 => {
      const i = Math.min(n - 1, Math.floor(k * n)), r = k * n - i;
      return [0, 1, 2].map((e) => tramos[7 * i + e] + r * (tramos[7 * i + 3 + e] - tramos[7 * i + e])) as unknown as Vec3;
    };
    return n > 0 ? alLado(en(0.5), en(0.72)) : null;
  };
  const enPunta = (a: Vec3, b: Vec3): [number, number] | null => {
    const p = camara.proyectar(aNormal(encaje, a)), q = camara.proyectar(aNormal(encaje, b)), largo = p && q ? Math.hypot(q[0] - p[0], q[1] - p[1]) : 0;
    if (!p || !q) return null;
    return largo < 14 ? alLado(a, b) : [q[0] + 13 * (q[0] - p[0]) / largo, q[1] + 13 * (q[1] - p[1]) / largo];
  };
  const colocarRotulos = () => {
    for (const p of piezas) {
      if (p.clase === "superficie" || !p.nombre) continue;
      let nodo = nodosRotulo.get(p.nombre);
      if (!nodo) {
        nodo = capaRotulos.createSpan({ cls: "lmath-rotulo" });
        nodosRotulo.set(p.nombre, nodo);
        montarEtiquetaMath(motor.plugin, nodo, p.clase === "vector" && !p.nombre.startsWith("\\") ? `\\vec{${p.nombre}}` : p.nombre, ctx);
      }
      const s = p.clase === "punto" ? junto(p.en) : p.clase === "vector" ? (p.objeto === null ? enPunta : alLado)(p.desde, p.hasta) : junta(p.tramos);
      nodo.toggleClass("lmath-oculto", !s);
      if (s) nodo.setCssProps({ "--lmath-rotulo-x": `${s[0]}px`, "--lmath-rotulo-y": `${s[1]}px`, "--lmath-rotulo-color": aCadenaRGBA(colorDe(p.color)) });
    }
  };

  /** La superficie que hay en un píxel y su punto, en coordenadas del mundo. */
  const tocar = (x: number, y: number, vale: (p: Pieza3D) => boolean = () => true): { en: Vec3; objeto: Objeto3D | null } | null => {
    const r = camara.rayo(x, y), origen = aMundo(encaje, r.origen);
    const dir: Vec3 = [r.dir[0] / encaje.escala[0], r.dir[1] / encaje.escala[1], r.dir[2] / encaje.escala[2]];
    let mejor: number | null = null, objeto: Objeto3D | null = null;
    for (const p of piezas) {
      if (p.clase !== "superficie" || !vale(p)) continue;
      const k = cortarRayo(p.malla, origen, dir, (q) => q.every((v, e) =>
        v >= Math.max(caja[e][0], p.recorte[e][0]) && v <= Math.min(caja[e][1], p.recorte[e][1])));
      if (k !== null && (mejor === null || k < mejor)) { mejor = k; objeto = p.objeto; }
    }
    return mejor === null ? null : { en: sumar(origen, escalar(dir, mejor)), objeto };
  };

  const pintarFicha = (texto: string, p: readonly [number, number], separada = 12) => {
    const pal = paletaPlano();
    ctx2d.font = `500 11.5px ${pal.fuente}`;
    const w = ctx2d.measureText(texto).width + 16, h = 24;
    const x = Math.max(6, Math.min(ancho - w - 44, p[0] + separada)), y = Math.max(6, Math.min(alto - h - 6, p[1] - h - 10));
    ctx2d.fillStyle = ventana.getComputedStyle(contenedor).getPropertyValue("--lmath-flotante").trim() || "#303030";
    ctx2d.beginPath(); ctx2d.roundRect(x, y, w, h, 8); ctx2d.fill();
    ctx2d.fillStyle = pal.textoCrosshair; ctx2d.textAlign = "left"; ctx2d.textBaseline = "middle";
    ctx2d.fillText(texto, x + 8, y + h / 2 + 0.5);
  };
  const pintarLectura = () => {
    const p = lectura && camara.proyectar(aNormal(encaje, lectura));
    if (!lectura || !p) return;
    const pal = paletaPlano(), pie = camara.proyectar(aNormal(encaje, [lectura[0], lectura[1], caja[2][camara.elevacion >= 0 ? 0 : 1]]));
    if (pie) {
      ctx2d.strokeStyle = pal.guiaCrosshair; ctx2d.lineWidth = 1; ctx2d.setLineDash([2, 4]);
      ctx2d.beginPath(); ctx2d.moveTo(p[0], p[1]); ctx2d.lineTo(pie[0], pie[1]); ctx2d.stroke(); ctx2d.setLineDash([]);
    }
    ctx2d.beginPath(); ctx2d.arc(p[0], p[1], 4, 0, 2 * Math.PI);
    ctx2d.fillStyle = pal.textoCrosshair; ctx2d.fill();
    ctx2d.lineWidth = 1.5; ctx2d.strokeStyle = pal.halo; ctx2d.stroke();
    // Tantas cifras como distingue un píxel en cada eje.
    const cifra = (v: number, e: number): string => {
      const largo = caja[e][1] - caja[e][0], s = v.toFixed(Math.max(0, Math.min(8, 2 - Math.floor(Math.log10(largo / 2)))));
      return Number(s) === 0 ? s.replace("-", "") : s.replace("-", "−");
    };
    pintarFicha(`(${lectura.map(cifra).join(", ")})`, p);
  };

  const conEscala = (): boolean => escena.aspecto.has("height") && piezas.some((p) => p.clase === "superficie" && !p.tenue && p.malla.indices.length > 0);
  const pintarEscala = () => {
    const lado = reparto.ladoChip, arriba = 6 + filasIzquierda * (lado + 4) + 12, largo = Math.min(150, alto - arriba - lado - 24);
    if (!conEscala() || largo < 48) return;
    const pal = paletaPlano(), x = 14, grueso = 7, tinte = ctx2d.createLinearGradient(0, arriba + largo, 0, arriba);
    for (let i = 0; i <= 20; i++) tinte.addColorStop(i / 20, aCadenaRGBA(tintaDeAltura(i / 20)));
    ctx2d.fillStyle = tinte;
    ctx2d.beginPath(); ctx2d.roundRect(x, arriba, grueso, largo, grueso / 2); ctx2d.fill();
    ctx2d.font = `10.5px ${pal.fuente}`; ctx2d.fillStyle = pal.etiqueta; ctx2d.textAlign = "left"; ctx2d.textBaseline = "middle";
    const marcas = subidas!.marcas[2], salto = Math.max(1, Math.ceil(20 * marcas.length / largo)), cero = Math.max(0, marcas.findIndex((q) => q.v === 0));
    marcas.forEach((q, i) => {
      if ((i - cero) % salto === 0) ctx2d.fillText(numeroATexto(q.v, "evaluado"), x + grueso + 6, arriba + largo * (0.5 - q.n / encaje.mitad[2] / 2));
    });
  };

  /** Los números de la base salen por debajo al mirar desde arriba y por encima al mirar desde abajo. */
  const enmarcar = () => {
    const u = Math.max(0, Math.min(1, camara.elevacion / 0.4 + 0.5)), desdeArriba = u * u * (3 - 2 * u);
    camara.medidas(ancho, alto, {
      izquierda: Math.max(38, Math.min(reparto.ladoChip + 30, 38 + (ancho - 320) * 0.15)) + (conEscala() ? ANCHO_ESCALA * 0.6 : 0), derecha: reparto.ladoChip + (ancho < 340 ? 10 : 18),
      arriba: 34 - 18 * desdeArriba, abajo: 16 + 18 * desdeArriba,
    });
  };

  const pintar = () => {
    if (cerrado || ancho === 0 || !compuesta) return;
    const gl = LienzoGL.obtener();
    if (!gl) { avisar(t().espacio.sinWebgl); return; }
    aplicarPaletaPlano(wrap);
    if (gl !== lienzo || !subidas) subir(gl);
    enmarcar();
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx2d.clearRect(0, 0, ancho, alto);
    const ojo = camara.ojo, atras = ojo.map((v) => v >= 0 ? -1 : 1);
    const haciaOjo = escalar(camara.adelante, -1), oscuro = esTemaOscuro(wrap);
    const luz = unitario(sumar(sumar(escalar(camara.derecha, -0.45), escalar(camara.arriba, 0.75)), escalar(haciaOjo, 0.7)));
    const relleno = unitario(sumar(escalar(camara.derecha, 0.9), escalar(haciaOjo, 0.4)));
    const pasos = caja.map(([a, b]) => pasoBonito(b - a) / 2);
    const fondo = fondoGL(gl, atras);
    gl.pintar({
      ancho, alto, dpr, matriz: camara.matriz(), ojo, luz, relleno, escala: encaje.escala, centro: encaje.centro, mitad: encaje.mitad,
      paso: [pasos[0], pasos[1], pasos[2]], tinta: oscuro ? 0.1 : 0, claro: !oscuro, rampa: RAMPA_ALTURA, suelo: subidas!.suelo, sombra: subidas!.sombra, fuerzaSombra: oscuro ? 0.5 : 0.2,
      fondo: fondo.lineas, solidos: subidas!.solidos, superficies: subidas!.superficies, lineas: subidas!.lineas,
    }, ctx2d);
    fondo.borrar();
    pintarEjes(atras);
    pintarEscala();
    pintarLectura();
    // La imagen que se exporta no lleva los mandos.
    if (!reparto.densidad) {
      asas.pintar(ctx2d);
      const l = asas.lectura(), p = l && camara.proyectar(aNormal(encaje, l.en));
      if (l && p) pintarFicha(l.texto, p, 16);
    }
    colocarRotulos();
  };
  let cuadro = 0;
  const programar = () => { if (!cuadro) cuadro = ventana.requestAnimationFrame(() => { cuadro = 0; pintar(); }); };
  limpieza.register(() => ventana.cancelAnimationFrame(cuadro));

  const refrescarExamen = () => {
    info.refrescar();
    procedimiento?.refrescar();
    if (mostrarMarcas) { soltarRecursos(); programar(); }
  };
  const examen = montarExamen(motor.plugin, limpieza, () => ({ caja, cuerpo: aplicarParametros(cuerpo, conValores) }), () => { if (!cerrado) refrescarExamen(); });
  let procedimiento: Procedimiento | null = null;
  const info = montarInfoEspacio(motor.plugin, wrap, ctx, reparto.ladoChip, () => ({ escena, estado: examen.obtener() }),
    (i) => aCadenaRGBA(colorDe(i)), (abierto) => {
      if (abierto) { cerrarFormula(); examen.reintentar(); }
      mostrarMarcas = abierto;
      soltarRecursos();
      programar();
    });
  const aplicar = (encargo: Encargo3D, r: Composicion3D) => {
    if (cerrado) return;
    ({ escena } = encargo);
    ({ caja, piezas } = r);
    encaje = encajar(caja);
    camara.encajar(encaje.mitad);
    soltarRecursos();
    lectura = null;
    asas.rehacer();
    const T = t().espacio, hayAlgo = piezas.some(seVe);
    avisar(vista.error ? T.limites
      : escena.ilegible !== null ? escena.motivo ? T.motivos[escena.motivo] : T.ilegible(escena.ilegible)
      : escena.objetos.length === 0 ? T.vacio
      : hayAlgo ? null : T.fueraDeVista);
    if (!encargo.rapido) refrescarExamen();
    if (compuesta) { programar(); return; }
    compuesta = true;
    pintar();
    revelar();
    if (encargo.rapido) puesto.pedir({ ...encargo, caja, rapido: false });
  };
  const cambiar = (nuevo: string) => {
    vivo = nuevo;
    ({ source: cuerpo } = separarParametros3D(nuevo));
    cambios.toggleClass("lmath-oculto", vivo === source);
    alMoverParametro();
  };
  const asas = montarAsas({
    wrap, canvas, limpieza, camara, tactil, programar,
    leer: () => ({ texto: previa ? "" : vivo, escena: vivo === source ? escena : leer(), caja, fija: vista.limites !== null, poner: conValores }),
    tocar: (x, y) => tocar(x, y, (p) => p.objeto !== null && conNivel(p.objeto))?.en ?? null,
    alMover: cambiar, alSoltar: () => { if (vivo !== source) alMoverParametro(); },
  });
  const puesto = Taller3D.obtener().puesto(aplicar);
  limpieza.register(() => puesto.cerrar());
  const reconstruir = (rapido: boolean, conCaja = rapido) => puesto.pedir({ escena: leer(), limites: vista.limites, caja: conCaja && compuesta ? caja : null, rapido });

  let reposo = 0, cuadroParametro = 0;
  alMoverParametro = () => {
    if (!cuadroParametro) cuadroParametro = ventana.requestAnimationFrame(() => { cuadroParametro = 0; reconstruir(true); });
    window.clearTimeout(reposo);
    if (!asas.ocupada()) reposo = window.setTimeout(() => reconstruir(false, vivo !== source && cabeEnCaja()), REPOSO_MS);
  };
  /** Si lo movido sigue dentro, la caja no cambia y el dibujo no salta al soltarlo. */
  const cabeEnCaja = (): boolean => asas.todas().every((a) => a.en.every((v, e) => v >= caja[e][0] && v <= caja[e][1]));
  limpieza.register(() => { window.clearTimeout(reposo); ventana.cancelAnimationFrame(cuadroParametro); });

  let animacion = 0, girando = false;
  const parar = () => { ventana.cancelAnimationFrame(animacion); animacion = 0; };
  const girarSolo = () => {
    let antes = performance.now();
    const paso = (ahora: number) => {
      if (!girando) return;
      const s = Math.min(0.1, Math.max(0, (ahora - antes) / 1000));
      antes = ahora;
      if (dedos.size === 0 && !asas.ocupada() && !animacion && enPantalla) { camara.acimut += GIRO_LENTO * s; lectura = null; pintar(); }
      cuadroGiro = ventana.requestAnimationFrame(paso);
    };
    ventana.cancelAnimationFrame(cuadroGiro);
    cuadroGiro = ventana.requestAnimationFrame(paso);
  };
  let cuadroGiro = 0, enPantalla = true;
  const vigia = new IntersectionObserver((e) => { enPantalla = e[e.length - 1].isIntersecting; });
  vigia.observe(wrap);
  limpieza.register(() => { girando = false; ventana.cancelAnimationFrame(cuadroGiro); vigia.disconnect(); });
  limpieza.register(parar);
  const irA = (meta: Orientacion, zoom: number) => {
    parar();
    const desde = { a: camara.acimut, e: camara.elevacion, z: camara.zoom, c: camara.centro };
    const giro = Math.atan2(Math.sin(meta.acimut - desde.a), Math.cos(meta.acimut - desde.a));
    const dura = ventana.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 280, inicio = performance.now();
    lectura = null;
    const paso = () => {
      const u = dura ? Math.min(1, (performance.now() - inicio) / dura) : 1, k = 1 - (1 - u) ** 3;
      camara.acimut = desde.a + giro * k;
      camara.elevacion = desde.e + (meta.elevacion - desde.e) * k;
      camara.zoom = desde.z * (zoom / desde.z) ** k;
      camara.centro = escalar(desde.c, 1 - k);
      pintar();
      animacion = u < 1 ? ventana.requestAnimationFrame(paso) : 0;
    };
    paso();
  };

  const redimensionar = () => {
    const w = Math.max(1, wrap.clientWidth), h = Math.max(1, wrap.clientHeight), d = reparto.densidad ?? Math.min(3, ventana.devicePixelRatio || 1);
    if (w === ancho && h === alto && d === dpr) return;
    ancho = w; alto = h; dpr = d;
    canvas.width = Math.round(w * d); canvas.height = Math.round(h * d);
    pintar();
  };
  redimensionar();
  const observador = new ResizeObserver(() => redimensionar());
  observador.observe(wrap);
  const observadorReparto = new ResizeObserver(() => aplicarReparto());
  observadorReparto.observe(contenedor);
  ventana.addEventListener("resize", redimensionar);
  limpieza.register(() => { observador.disconnect(); observadorReparto.disconnect(); ventana.removeEventListener("resize", redimensionar); });
  limpieza.registerEvent(motor.plugin.app.workspace.on("css-change", () => { soltarRecursos(); programar(); }));

  // Arrastrar gira; con dos dedos, Mayús o el botón derecho se desplaza; rueda y pellizco acercan.
  const dedos = new Map<number, { x: number; y: number }>();
  const enLienzo = (e: PointerEvent | WheelEvent) => {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * ancho / r.width, y: (e.clientY - r.top) * alto / r.height };
  };
  /** Dónde empezó una pulsación que todavía puede ser un clic. */
  let pulsado: { x: number; y: number } | null = null, clic: { x: number; y: number } | null = null;
  canvas.addEventListener("pointerdown", (e) => {
    const p = enLienzo(e);
    parar();
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(e.pointerId);
    lectura = null;
    pulsado = clic = null;
    canvas.addClass("lmath-con-puntero");
    if (dedos.size === 0 && asas.pulsar(e, p)) { canvas.toggleClass("lmath-girando", false); programar(); return; }
    if (dedos.size === 0 && e.button === 0 && !e.shiftKey) pulsado = p;
    dedos.set(e.pointerId, p);
    canvas.toggleClass("lmath-girando", true);
    programar();
  });
  canvas.addEventListener("pointermove", (e) => {
    const p = enLienzo(e), previo = dedos.get(e.pointerId);
    if (asas.mover(e, p)) return;
    if (!previo) {
      if (tactil) return;
      cursor = p;
      asas.rozar(p);
      lectura = asas.lectura() ? null : tocar(p.x, p.y)?.en ?? null;
      programar();
      return;
    }
    if (pulsado) {
      if (dedos.size === 1 && Math.hypot(p.x - pulsado.x, p.y - pulsado.y) < (tactil ? 8 : 4)) return;
      pulsado = null;
    }
    if (dedos.size === 1) {
      if (e.shiftKey || (e.buttons & 6)) camara.desplazar(p.x - previo.x, p.y - previo.y);
      else camara.girar(p.x - previo.x, p.y - previo.y);
      dedos.set(e.pointerId, p);
    } else {
      const medir = () => {
        const [a, b] = [...dedos.values()];
        return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) };
      };
      const antes = medir();
      dedos.set(e.pointerId, p);
      const ahora = medir();
      camara.desplazar(ahora.x - antes.x, ahora.y - antes.y);
      if (antes.d > 0) camara.acercar(ahora.d / antes.d);
    }
    programar();
  });
  const soltar = (e: PointerEvent) => {
    if (asas.soltar(e)) return;
    dedos.delete(e.pointerId);
    if (dedos.size === 0) canvas.toggleClass("lmath-girando", false);
    clic = e.type === "pointerup" ? pulsado : null;
    pulsado = null;
  };
  // Con el dedo, el `click` llega después de soltar: si el menú ya estuviera abierto, caería sobre una de sus opciones.
  canvas.addEventListener("click", () => { const p = clic; clic = null; if (p) preguntar(p.x, p.y); });
  canvas.addEventListener("pointerup", soltar);
  canvas.addEventListener("pointercancel", soltar);
  canvas.addEventListener("pointerleave", () => { cursor = null; asas.rozar(null); if (lectura) { lectura = null; programar(); } });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    parar();
    camara.acercar(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.003));
    lectura = null;
    programar();
  }, { passive: false });
  canvas.addEventListener("blur", () => canvas.removeClass("lmath-con-puntero"));
  canvas.addEventListener("keydown", (e) => {
    canvas.removeClass("lmath-con-puntero");
    const giro: Record<string, [number, number]> = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, 12], ArrowDown: [0, -12] };
    if (giro[e.key]) { if (e.shiftKey) camara.desplazar(...giro[e.key]); else camara.girar(...giro[e.key]); }
    else if (e.key === "+" || e.key === "=") camara.acercar(1.15);
    else if (e.key === "-") camara.acercar(1 / 1.15);
    else if (e.key === "Home") { irA(VISTA_INICIAL, 1); e.preventDefault(); return; }
    else if (e.key === "Enter") { const p = cursor ?? sitioCentral(); if (p) preguntar(p.x, p.y); e.preventDefault(); return; }
    else return;
    e.preventDefault();
    parar();
    lectura = null;
    programar();
  });

  let preguntar: (x: number, y: number) => void = () => { /* el menú aún no está montado */ };
  /** Un punto de la figura cerca del centro, para preguntar por él sin ratón. */
  const sitioCentral = (): { x: number; y: number } | null => {
    const c = camara.proyectar([0, 0, 0]);
    for (let d = 0; c && d < alto / 2; d += 16) for (let k = 0; k < Math.max(1, d / 4); k++) {
      const a = 2 * Math.PI * k / Math.max(1, d / 4), x = c[0] + d * Math.cos(a), y = c[1] + d * Math.sin(a);
      if (tocar(x, y, (p) => p.objeto !== null)) return { x, y };
    }
    return null;
  };

  const lado = reparto.ladoChip;
  let vistaActual = 0;
  const chip = (fila: number, icono: NombreIcono, titulo: string, izquierda = false): HTMLElement => {
    const b = wrap.createDiv({ cls: SOLO_PLANO });
    ponerTooltip(b, titulo);
    b.style.cssText = `position:absolute; ${izquierda ? "left" : "right"}:8px; top:${6 + fila * (lado + 4)}px; width:${lado}px; height:${lado}px; z-index:5;`;
    marcarChip(b);
    montarIcono(b, icono, ladoIcono(lado));
    return b;
  };
  chip(0, "home", t().botones.vistaInicial).addEventListener("click", () => { vistaActual = 0; irA(VISTA_INICIAL, 1); });
  const zoomMantenido = (b: HTMLElement, factor: number) => {
    let reloj: number | null = null;
    const paso = () => { parar(); camara.acercar(factor); programar(); };
    const fin = () => { if (reloj !== null) window.clearInterval(reloj); reloj = null; };
    b.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      b.setPointerCapture(e.pointerId); paso(); fin();
      reloj = window.setInterval(paso, 100);
    });
    b.addEventListener("pointerup", fin);
    b.addEventListener("pointercancel", fin);
    limpieza.register(fin);
  };
  zoomMantenido(chip(1, "zoom_in", t().botones.acercar), 1.15);
  zoomMantenido(chip(2, "zoom_out", t().botones.alejar), 1 / 1.15);
  chip(3, "viewpoint", t().espacio.vistas).addEventListener("click", () => {
    vistaActual = (vistaActual + 1) % VISTAS.length;
    irA(VISTAS[vistaActual], camara.zoom);
  });

  const escribir = (nueva: string): void => {
    const linea = lineaDeValla(el, ctx, "graph3d");
    if (linea === null) { new Notice(t().menuBloque.sinNota); return; }
    const { acimut, elevacion, zoom, centro } = camara, seccion = { cabecera: cabecera ?? "_graph3d", source };
    guardarEstado(ctx.sourcePath, nueva, { vista: null, mirada: { acimut, elevacion, zoom, centro }, plegado: reparto.plegado === true, valores: new Map(valores) });
    void escribirSeccion(motor.plugin.app, ctx.sourcePath, linea, "graph3d", seccion, { ...seccion, source: nueva });
  };
  if (conAspecto) {
    const menu = montarMenuCurva(motor.plugin, wrap, canvas, ctx, limpieza, source, { titulo: t().espacio.aspecto.titulo, clase: "lmath-menu-triangulo", clave: "aspecto" });
    const fila = 1, paleta = chip(fila, "palette", t().espacio.aspecto.titulo, true);
    menu.colgarDe(paleta, () => {
      info.cerrar();
      menu.abrir(lado, 6 + fila * (lado + 4) + lado, ASPECTOS.map((cual: Aspecto) => ({
        texto: t().espacio.aspecto[cual], marcada: escena.aspecto.has(cual), accion: () => escribir(alternarAspecto(vivo, cual)),
      })));
    });
  }
  const cambios = wrap.createDiv({ cls: "lmath-geo-cambios lmath-oculto" });
  const colocarCambios = () => {
    const caben = alto >= 14 + (FILAS_DERECHA + 2) * (lado + 4);
    cambios.toggleClass("lmath-en-fila", !caben);
    cambios.setCssStyles(caben ? { right: "8px", bottom: `${8 + lado + 4}px` } : { right: `${8 + lado + 4}px`, bottom: "8px" });
  };
  colocarCambios();
  const observadorCambios = new ResizeObserver(colocarCambios);
  observadorCambios.observe(wrap);
  limpieza.register(() => observadorCambios.disconnect());
  const boton = (icono: NombreIcono, titulo: string, accion: () => void): void => {
    const b = cambios.createDiv({ cls: SOLO_PLANO, attr: { role: "button", tabindex: "0" } });
    ponerTooltip(b, titulo);
    b.setCssStyles({ width: `${lado}px`, height: `${lado}px` });
    marcarChip(b, icono === "check");
    montarIcono(b, icono, ladoIcono(lado));
    b.addEventListener("click", accion);
    b.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); accion(); } });
  };
  boton("undo", t().espacio.deshacer, () => { cambiar(source); canvas.focus({ preventScroll: true }); });
  boton("check", t().espacio.guardar, () => escribir(vivo));

  const menuPunto = montarMenuCurva(motor.plugin, wrap, canvas, ctx, limpieza, source, { titulo: t().espacio.preguntar, clase: "lmath-menu-triangulo", clave: "superficie" });
  preguntar = (x, y) => {
    const tocado = velo || previa ? null : tocar(x, y, (p) => p.objeto !== null && p.objeto.tipo !== "region"), objeto = tocado?.objeto;
    if (!tocado || !objeto) return;
    const T = t().espacio, { tangente, gradiente, cortes } = peticionesEn(escena, objeto, tocado.en, asas.porPixel(tocado.en), caja), propio = planoDe(objeto);
    const opcion = (texto: string, linea: string): OpcionCurva => ({ texto, marcada: estaEscrita(vivo, linea), accion: () => escribir(alternarLinea(vivo, linea)) });
    const altura = objeto.tipo === "superficie" && objeto.eje === 2 && !propio;
    lectura = tocado.en;
    cerrarFormula();
    info.cerrar();
    menuPunto.abrir(x, y, [
      ...(tangente && !propio ? [opcion(T.nombres.planoTangente, `tangent: ${tangente}`)] : []),
      ...(tangente ? [opcion(T.nombres.rectaNormal, `normal: ${tangente}`)] : []),
      ...(gradiente ? [opcion(T.nombres.gradiente, `gradient: ${gradiente}`)] : []),
      ...cortes.flatMap((c, e) => propio && propio.n.every((n, i) => (n !== 0) === (i === e)) ? [] : [opcion((altura && e === 2 ? T.nivel : T.cortar)(`$${c}$`), c)]),
      ...(propio && estaEscrita(vivo, objeto.linea) ? [opcion(T.quitar(`$${lineaEspacioALatex(objeto.linea)}$`), objeto.linea)] : []),
    ]);
    programar();
  };

  if (conGiro) {
    const giro = chip(filaGiro, "rotate_3d", t().espacio.girar, true);
    giro.setAttr("aria-pressed", "false");
    giro.addEventListener("click", () => {
      girando = !girando;
      giro.setAttr("aria-pressed", String(girando));
      ponerTooltip(giro, girando ? t().espacio.pararGiro : t().espacio.girar);
      giro.empty();
      montarIcono(giro, girando ? "pause" : "rotate_3d", ladoIcono(lado));
      if (girando) girarSolo();
    });
  }

  if (!previa) {
    const chipPasos = wrap.createDiv();
    chipPasos.style.cssText = `position:absolute; left:8px; top:${6 + filaPasos * (lado + 4)}px; width:${lado}px; height:${lado}px; z-index:5;`;
    marcarChip(chipPasos, true);
    let hoja: Hoja = { clave: 0, titulo: "", pasos: [] }, deExamen: unknown = null;
    procedimiento = montarAlternadorPizarra(motor.plugin, wrap, ctx, limpieza, {
      chip: chipPasos, icono: "steps", vuelta: A_LA_FIGURA,
      hoja: () => {
        const { examen: e, pendiente } = examen.obtener();
        if (!e) return { clave: 0, titulo: "", pasos: [{ tex: "", aviso: pendiente ?? "" }] };
        if (e !== deExamen) { deExamen = e; hoja = { clave: 0, titulo: "", pasos: e.pasos.length ? e.pasos.map(escrito) : [{ tex: "", aviso: t().procedimiento.sinPasos }] }; }
        return hoja;
      },
      alCambiar: (abierto) => { if (abierto) { cerrarFormula(); info.cerrar(); examen.reintentar(); } else programar(); },
    });
  }

  if (conSistema) chip(filaPasos + 1, "matrix", t().espacio.resolverSistema, true).addEventListener("click", () => {
    const linea = lineaDeValla(el, ctx, "graph3d"), sistema = examen.obtener().examen?.sistema ?? [];
    if (linea === null) { new Notice(t().menuBloque.sinNota); return; }
    if (sistema.length === 0) { new Notice(t().procedimiento.sinPasos); return; }
    const nuevo = { cabecera: "_matrix(steps)", source: sistema.join("\n") };
    void insertarBloque(motor.plugin.app, ctx.sourcePath, linea, "graph3d", { cabecera: cabecera ?? "_graph3d", source }, nuevo).then((escrito) => { if (escrito) new Notice(t().herramientas.insertado(nuevo.cabecera)); });
  });

  const alternarFormula = (abrir: boolean) => {
    if (reparto.abierto === abrir) return;
    reparto.abierto = abrir;
    if (abrir) info.cerrar();
    aplicarCajaPanel(reparto);
    sincronizarBotonFormula();
    programar();
  };
  function cerrarFormula(): void { alternarFormula(false); }
  sincronizarBotonFormula = montarBotonFormula(motor.plugin, wrap, ctx, reparto, () => alternarFormula(!reparto.abierto),
    lineas.length ? glifoEspacio(lineas[0]) : "z", A_LA_FIGURA);
  sincronizarBotonFormula();
  const retratable: Retratable = {
    plugin: motor.plugin, ruta: ctx.sourcePath, wrap, canvas, reparto, repintar: () => { soltarRecursos(); redimensionar(); pintar(); },
    sinPlano: () => procedimiento?.abierto() ?? false,
    renglones: () => procedimiento?.abierto() ? procedimiento.renglones() : lineas.map((l, i) => ({ tex: lineaEspacioALatex(l), color: lineas.length > 1 && lineas.length === escena.objetos.length ? aCadenaRGBA(colorDe(i)) : null })),
    parametros: () => parametrosALatex(parametros, valores),
  };
  const vistaBloque = (): VistaBloque => {
    const { acimut, elevacion, zoom, centro } = camara;
    return { domX: caja[0], domY: caja[1], caja, mirada: { acimut, elevacion, zoom, centro } };
  };
  if (previa) {
    previa.alMontar({ vista: vistaBloque, retratable });
    reconstruir(false);
    await primeraVez;
    return;
  }
  montarChipExportar(retratable, wrap, 4, () => { cerrarFormula(); info.cerrar(); });
  if (tactil) montarChipEditar(motor.plugin, wrap, contenedor, ctx, lado);
  montarAjustesBloque({
    plugin: motor.plugin, wrap, contenedor, el, ctx, modo: "graph3d", cabecera, source, lado, tactil, curvasDe: null,
    montar: (fuente, destino, contexto) => procesarEspacio(motor, fuente, destino, contexto),
    reservados: reservados3D, vista: vistaBloque, globales: () => ({ bloqueo: false }),
    alAbrir: () => { cerrarFormula(); info.cerrar(); },
  });
  // Primero una malla rápida: con muchos bloques en la nota, todos se ven antes de afinar ninguno.
  reconstruir(puesto.enOtroHilo);
}
