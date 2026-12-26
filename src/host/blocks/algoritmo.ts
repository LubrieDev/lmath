import { MarkdownRenderChild, Notice, type MarkdownPostProcessorContext } from "obsidian";
import { CacheAcotada } from "../../algebra/cacheAcotada";
import { calcularAlgoritmo } from "../../algoritmo/calculo";
import type { Renglon, Resultado, VistaAlgoritmo } from "../../algoritmo/contratos";
import { PLANTILLAS } from "../../algoritmo/plantillas";
import { type Eje, type Sitio, cambiarEntrada, correr, pegar, ponerCeldas, rellenar } from "../../algoritmo/documento";
import { nombreCelda } from "../../lenguaje/arbol";
import { nombreTex } from "../../lenguaje/escribir";
import { idiomaActivo, t } from "../../i18n";
import { leerCabeceraGraph, lineaDeValla } from "../cabeceraGraph";
import type { Motor } from "../contexto";
import { guardarEstado, recuperarEstado } from "../estadoBloque";
import { panelRemoto, textoPendiente } from "../info/panelRemoto";
import { esTactil } from "../plataforma";
import { accionable, boton as botonDeTexto } from "../ui/ajustesPaneles";
import { montarEtiquetaMath, montarIcono, ponerDelante, ponerEtiquetaAccesible, ponerTooltip } from "../ui/controles";
import { irAlCodigoDelBloque } from "../ui/edicionBloque";
import { escribirSeccion } from "../ui/escrituraNota";
import { aplicarFuente } from "../ui/fuenteElegida";
import { pintarGraficaPuntos } from "../ui/graficaPuntos";
import { type EstadoHoja, type Hoja, type Seleccion, extremos, montarHoja, textoCelda, textoFallaDe } from "../ui/hojaCalculo";
import type { NombreIcono } from "../ui/iconos";

export interface EstadoAlgoritmo {
  /** Lo que se veía al escribir en la nota: sigue a la vista mientras llega lo nuevo. */
  readonly vista: VistaAlgoritmo | null;
  readonly hoja: EstadoHoja;
  readonly foco: string;
  readonly paso: number | null;
  readonly historia: readonly string[];
}
const PRINCIPIO: EstadoHoja = { a: { col: 0, fila: 0 }, b: { col: 0, fila: 0 }, scroll: [0, 0] };
const DESHACER_MAXIMO = 60, CADA_PASO_MS = 450, SALIDAS_A_LA_VISTA = 8;
const calculadas = new CacheAcotada<VistaAlgoritmo>(40);

/** Bloque `_algorithm`: entradas, fórmulas, una hoja de cálculo y pasos, escritos por quien lo usa. */
export async function procesarAlgoritmo(motor: Motor, source: string, el: HTMLElement, ctx: MarkdownPostProcessorContext): Promise<void> {
  const T = t().algoritmo, { plugin } = motor, tactil = esTactil();
  const contenedor = el.createDiv({ cls: "lmath-container lmath-algoritmo", attr: { lang: idiomaActivo() } });
  aplicarFuente(contenedor, motor.obtenerAjustes());
  const limpieza = new MarkdownRenderChild(contenedor);
  ctx.addChild(limpieza);
  motor.registrarRecarga(limpieza, source, el, ctx);
  const heredado = recuperarEstado(ctx.sourcePath, source)?.algoritmo, cabecera = leerCabeceraGraph(el, ctx, "algorithm") ?? "_algorithm";
  let elegida: Seleccion = heredado?.hoja ?? PRINCIPIO, hoja: Hoja | null = null, paso = heredado?.paso ?? null, vista: VistaAlgoritmo | null = heredado?.vista ?? null, reloj = 0, foco = heredado?.foco ?? "";
  const pila = [...heredado?.historia ?? []];
  limpieza.register(() => contenedor.win.clearInterval(reloj));

  const recordar = (de: string, estado: Partial<EstadoAlgoritmo>): void => guardarEstado(ctx.sourcePath, de, {
    vista: null, plegado: false, valores: new Map(), algoritmo: { vista, hoja: hoja?.estado() ?? { ...elegida, scroll: [0, 0] }, foco: "", paso, historia: pila, ...estado },
  });
  // Al cambiar el tema o un ajuste el bloque se rehace con el mismo texto: el foco no se le quita a nadie.
  limpieza.register(() => { if (actual === source && !recuperarEstado(ctx.sourcePath, source)) recordar(source, {}); });
  /** Lo que ya dice la nota: se puede seguir tecleando en este bloque mientras llega el nuevo. */
  let actual = source;
  const escribir = (nueva: string, estado: Partial<EstadoAlgoritmo> = {}, deshaciendo = false): void => {
    if (nueva === actual) return;
    const donde = lineaDeValla(el, ctx, "algorithm"), previa = actual;
    if (donde === null) { new Notice(t().menuBloque.sinNota); return; }
    if (!deshaciendo) { pila.push(previa); if (pila.length > DESHACER_MAXIMO) pila.shift(); }
    actual = nueva;
    recordar(nueva, { foco: "hoja", ...estado });
    void escribirSeccion(plugin.app, ctx.sourcePath, donde, "algorithm", { cabecera, source: previa }, { cabecera, source: nueva }).then(({ seccion }) => { if (!seccion && actual === nueva) actual = previa; });
  };
  const deshacer = (): void => { const previa = pila.pop(); if (previa !== undefined) escribir(previa, {}, true); };
  const math = (padre: HTMLElement, tex: string): HTMLElement => { montarEtiquetaMath(plugin, padre, tex, ctx); return padre; };
  const copiar = (texto: string): void => { void contenedor.win.navigator.clipboard.writeText(texto).then(() => new Notice(t().calculadora.copiado)); };
  const mando = (padre: HTMLElement, icono: NombreIcono, nombre: string, accion: () => void, activo = true): HTMLElement => {
    const b = padre.createDiv({ cls: "lmath-algoritmo-mando" });
    ponerTooltip(b, nombre);
    b.setAttr("aria-label", nombre);
    montarIcono(b, icono, 16);
    accionable(b, accion, activo);
    return b;
  };

  const pintarResultado = (padre: HTMLElement, r: Resultado): void => {
    if ("falla" in r) { padre.createDiv({ cls: "lmath-algoritmo-falla", text: textoFallaDe(r), attr: { dir: "auto" } }); return; }
    if (r.tipo === "lista" && !r.tex) { math(padre.createDiv(), "\\varnothing"); return; }
    if (r.tipo === "texto") { padre.createDiv({ text: r.texto, attr: { dir: "auto" } }); return; }
    if (r.tipo === "logico") { padre.createDiv({ text: r.texto === "true" ? T.cierto : r.texto === "false" ? T.falso : T.indeciso, attr: { dir: "auto" } }); return; }
    const v = math(padre.createDiv({ cls: "lmath-algoritmo-valor" }), `${r.tex}${r.aprox ? `\\;${r.aprox.tex}` : ""}`);
    ponerTooltip(v, t().calculadora.copiar);
    v.setAttr("aria-label", `${t().calculadora.copiar} ${r.texto}`);
    accionable(v, () => copiar(r.texto));
  };

  const pintarRenglon = (padre: HTMLElement, r: Renglon): void => {
    const fila = padre.createDiv({ cls: `lmath-algoritmo-renglon lmath-algoritmo-${r.t}` });
    if (r.t === "entrada") {
      const caja = fila.createEl("label", { cls: "lmath-algoritmo-escrito" });
      math(caja.createSpan(), `${nombreTex(r.nombre)}=`);
      const campo = caja.createEl("input", { type: "text", value: r.tex, attr: { spellcheck: "false", autocomplete: "off", dir: "ltr" } });
      campo.setAttr("aria-label", r.rotulo || r.nombre);
      const clave = `entrada ${r.linea}`, guardar = (sigue: boolean): void => { if (campo.value.trim() && campo.value !== r.tex) if (actual.split(/\r?\n/)[r.linea] === source.split(/\r?\n/)[r.linea]) escribir(cambiarEntrada(actual, r.linea, campo.value), { foco: sigue ? clave : "" }); };
      campo.addEventListener("keydown", (e) => {
        if (e.isComposing) return;
        e.stopPropagation();
        if (e.key === "Enter") { e.preventDefault(); guardar(true); } else if (e.key === "Escape") { campo.value = r.tex; campo.blur(); }
      });
      campo.addEventListener("change", () => guardar(false));
      if (foco === clave) enfocarLuego(() => { campo.focus({ preventScroll: true }); campo.select(); });
      if (r.rotulo) caja.createSpan({ cls: "lmath-algoritmo-rotulo", text: r.rotulo, attr: { dir: "auto" } });
      if (r.r && ("falla" in r.r || r.r.texto !== r.tex.trim())) pintarResultado(fila.createDiv({ cls: "lmath-algoritmo-resultado" }), r.r);
      return;
    }
    if (r.t === "mala") { fila.createEl("code", { cls: "lmath-algoritmo-escrito", text: r.tex, attr: { dir: "ltr" } }); pintarResultado(fila.createDiv({ cls: "lmath-algoritmo-resultado" }), r.r!); return; }
    if (r.t === "comprueba") {
      const estado = !r.r || "falla" in r.r ? "duda" : r.r.texto === "true" ? "cierto" : r.r.texto === "false" ? "falso" : "duda";
      fila.addClass(`lmath-algoritmo-${estado}`);
      montarIcono(fila.createDiv({ cls: "lmath-algoritmo-marca" }), estado === "cierto" ? "check" : estado === "falso" ? "close" : "info", 14);
    }
    const escrito = fila.createDiv({ cls: "lmath-algoritmo-escrito" });
    if (r.tex) math(escrito, r.t === "formula" ? `${r.rotulo}=${r.tex}` : r.tex); else escrito.createEl("code", { text: source.split(/\r?\n/)[r.linea].trim(), attr: { dir: "ltr" } });
    if (r.r) pintarResultado(fila.createDiv({ cls: "lmath-algoritmo-resultado" }), r.r);
  };
  const enfocarLuego = (hacer: () => void): void => { foco = ""; contenedor.win.requestAnimationFrame(() => { if (contenedor.isConnected) hacer(); }); };

  const pintarHoja = (padre: HTMLElement, v: VistaAlgoritmo): void => {
    const caja = padre.createDiv({ cls: "lmath-algoritmo-parte" }), barra = caja.createDiv({ cls: "lmath-hoja-barra", attr: { dir: "ltr" } });
    const nombre = barra.createDiv({ cls: "lmath-hoja-nombre" }), campo = barra.createEl("input", { type: "text", attr: { spellcheck: "false", autocomplete: "off", autocapitalize: "off", "aria-label": T.barra, placeholder: T.barra } });
    const exacto = caja.createDiv({ cls: "lmath-hoja-exacto" }), porSitio = new Map(v.celdas.map((c) => [nombreCelda(c.col, c.fila), c]));
    const activa = (): Sitio => elegida.a;
    const mostrar = (s: Seleccion): void => {
      elegida = s;
      const [p, q] = extremos(s), k = nombreCelda(s.a.col, s.a.fila), c = porSitio.get(k);
      nombre.setText(p.col === q.col && p.fila === q.fila ? k : `${nombreCelda(p.col, p.fila)}:${nombreCelda(q.col, q.fila)}`);
      campo.value = c?.contenido ?? "";
      exacto.empty();
      if (c && ("falla" in c.r || c.r.aprox || textoCelda(c.r) !== c.r.texto)) pintarResultado(exacto, c.r);
    };
    const guardar = (): void => { if (campo.value !== (porSitio.get(nombreCelda(activa().col, activa().fila))?.contenido ?? "")) escribir(ponerCeldas(actual, [{ ...activa(), contenido: campo.value }])); };
    campo.addEventListener("keydown", (e) => {
      if (e.isComposing) return;
      e.stopPropagation();
      if (e.key === "Enter") { e.preventDefault(); guardar(); hoja?.enfocar(); } else if (e.key === "Escape") { mostrar(elegida); hoja?.enfocar(); }
    });
    campo.addEventListener("change", guardar);
    const borrar = (s: Seleccion): void => {
      const [p, q] = extremos(s), xs: (Sitio & { contenido: string })[] = [];
      for (const c of v.celdas) if (c.contenido && c.col >= p.col && c.col <= q.col && c.fila >= p.fila && c.fila <= q.fila) xs.push({ col: c.col, fila: c.fila, contenido: "" });
      if (xs.length) escribir(ponerCeldas(actual, xs));
    };
    const enHoja = (hacer: (p: Sitio, q: Sitio) => string): void => { const [p, q] = extremos(elegida); escribir(hacer(p, q)); };
    const quitar = (eje: Eje): void => enHoja((p, q) => { let s = actual; for (let n = q[eje]; n >= p[eje]; n--) s = correr(s, eje, n, -1); return s; });
    const opciones: readonly (readonly [string, () => void, NombreIcono?])[] = [
      [T.rellenar, () => enHoja((p, q) => rellenar(actual, p, q))],
      [T.meterFila, () => enHoja((p) => correr(actual, "fila", p.fila, 1)), "row_add"], [T.quitarFila, () => quitar("fila"), "row_remove"],
      [T.meterColumna, () => enHoja((p) => correr(actual, "col", p.col, 1)), "column_add"], [T.quitarColumna, () => quitar("col"), "column_remove"],
      [t().calculadora.copiar, () => copiar(hoja!.copiar())], [T.pegar, () => { void contenedor.win.navigator.clipboard.readText().then((s) => { if (s) enHoja((p) => pegar(actual, p, s)); }); }],
      [t().calculadora.borrar, () => borrar(elegida)],
    ];
    mando(barra, "undo", T.deshacer, deshacer, pila.length > 0);
    const lista = caja.createDiv({ cls: "lmath-hoja-opciones lmath-oculto" });
    const mas = mando(barra, "more", T.opciones, () => { const oculta = lista.hasClass("lmath-oculto"); lista.toggleClass("lmath-oculto", !oculta); mas.setAttr("aria-expanded", String(oculta)); });
    mas.setAttr("aria-expanded", "false");
    for (const [texto, accion, icono] of opciones) { const b = botonDeTexto(lista, texto, accion); if (icono) ponerDelante(b, icono); b.addEventListener("pointerdown", (e) => e.preventDefault()); }
    const heredada = hoja?.estado() ?? heredado?.hoja ?? PRINCIPIO, { editando } = heredada;
    if (hoja && editando !== undefined) foco = "hoja";
    hoja = montarHoja(caja, limpieza, {
      celdas: v.celdas, tactil, estado: heredada, alElegir: mostrar, alBorrar: borrar, alDeshacer: deshacer,
      alEscribir: (en, contenido, sigue) => escribir(ponerCeldas(actual, [{ ...en, contenido }]), { hoja: { a: sigue, b: sigue, scroll: hoja?.estado().scroll ?? [0, 0] } }),
      alTeclear: () => { if (actual !== source) recordar(actual, { foco: "hoja" }); },
      alPegar: (en, texto) => escribir(pegar(actual, en, texto)),
    });
    mostrar(hoja.estado());
    if (v.sobran) caja.createDiv({ cls: "lmath-algoritmo-falla", text: T.sobran, attr: { dir: "auto" } });
    if (foco === "hoja") enfocarLuego(() => { hoja?.enfocar(); if (editando !== undefined) hoja?.editar(editando); });
  };

  const pintarPasos = (padre: HTMLElement, v: VistaAlgoritmo): void => {
    const e = v.ejecucion!, caja = padre.createDiv({ cls: "lmath-algoritmo-parte" }), barra = caja.createDiv({ cls: "lmath-algoritmo-mandos" });
    const filas = source.split(/\r?\n/), cuerpo = caja.createDiv({ cls: "lmath-algoritmo-programa" }), codigo = cuerpo.createDiv({ cls: "lmath-algoritmo-codigo", attr: { dir: "ltr" } }), lado = cuerpo.createDiv({ cls: "lmath-algoritmo-variables" });
    const lineas = new Map<number, HTMLElement>(), n = e.pasos.length;
    const sangria = Math.min(...filas.slice(e.desde + 1, e.hasta).filter((s) => s.trim()).map((s) => /^\s*/.exec(s)![0].length));
    for (let i = e.desde + 1; i < e.hasta; i++) lineas.set(i, codigo.createDiv({ text: filas[i].slice(Number.isFinite(sangria) ? sangria : 0) || " " }));
    const parar = (): void => { contenedor.win.clearInterval(reloj); reloj = 0; };
    const ir = (k: number | null): void => { paso = k === null ? null : Math.max(0, Math.min(n, k)); if (paso === n) paso = null; pintar(); };
    const andar = (k: number | null): void => { parar(); ir(k); };
    const cuenta = (): number => paso ?? n;
    const inicio = mando(barra, "repeat", T.inicio, () => andar(0)), antes = mando(barra, "chevron", T.anterior, () => andar(cuenta() - 1));
    antes.addClass("lmath-algoritmo-atras");
    const play = mando(barra, "play", T.reproducir, () => {
      if (reloj) { parar(); pintar(); return; }
      if (paso === null) paso = 0;
      reloj = contenedor.win.setInterval(() => { ir(cuenta() + 1); if (paso === null) { parar(); pintar(); } }, CADA_PASO_MS);
      pintar();
    });
    const despues = mando(barra, "run_step", T.siguiente, () => andar(cuenta() + 1)), donde = barra.createDiv({ cls: "lmath-algoritmo-cuenta", attr: { "aria-live": "polite" } });
    let icono = "";
    const pintar = (): void => {
      const k = cuenta(), nuevo = reloj ? "pause" : "play";
      if (nuevo !== icono) { icono = nuevo; play.empty(); montarIcono(play, nuevo, 16); }
      for (const [b, si] of [[inicio, k > 0], [antes, k > 0], [despues, k < n]] as const) { b.setAttr("aria-disabled", si ? null : "true"); b.toggleClass("lmath-deshabilitado", !si); }
      donde.setText(T.paso(String(k), String(n)));
      const ultimo = e.pasos[k - 1];
      for (const [i, fila] of lineas) { fila.toggleClass("lmath-algoritmo-ahora", (paso !== null || e.fin === "falla") && i === ultimo?.linea); fila.toggleClass("lmath-algoritmo-rota", k === n && e.fin === "falla" && i === ultimo?.linea); }
      const vars = new Map<string, Resultado>(), salidas: Resultado[] = [];
      for (const p of e.pasos.slice(0, k)) if (p.r) { if (p.nombre && !/^[A-Z]{1,2}\d+$/.test(p.nombre)) { vars.delete(p.nombre); vars.set(p.nombre, p.r); } else if (!p.nombre && /^\s*show\s/.test(filas[p.linea] ?? "")) salidas.push(p.r); }
      lado.empty();
      for (const [nombre, r] of [...vars].sort(([a], [b]) => a.localeCompare(b))) { const fila = lado.createDiv({ cls: "lmath-algoritmo-variable" }); math(fila.createSpan(), `${nombreTex(nombre)}=`); pintarResultado(fila.createDiv(), r); }
      for (const r of salidas.slice(-SALIDAS_A_LA_VISTA)) pintarResultado(lado.createDiv({ cls: "lmath-algoritmo-salida" }), r);
      if (ultimo?.r && "falla" in ultimo.r) pintarResultado(lado, ultimo.r);
      if (k === n && e.total > n && e.fin !== "falla") lado.createDiv({ cls: "lmath-algoritmo-rotulo", text: T.cortados(String(n)), attr: { dir: "auto" } });
    };
    ponerEtiquetaAccesible(barra, T.pasos);
    barra.setAttr("role", "toolbar");
    pintar();
  };

  const pintar = (v: VistaAlgoritmo): void => {
    contenedor.empty();
    contenedor.setCssStyles({ minHeight: "" });
    if (v.titulo) contenedor.createDiv({ cls: "lmath-algoritmo-titulo", text: v.titulo, attr: { dir: "auto" } });
    if (v.renglones.length) { const parte = contenedor.createDiv({ cls: "lmath-algoritmo-parte lmath-algoritmo-renglones" }); for (const r of v.renglones) pintarRenglon(parte, r); }
    if (v.ejecucion) pintarPasos(contenedor, v);
    pintarHoja(contenedor, v);
    for (const series of v.graficas) { const parte = contenedor.createDiv({ cls: "lmath-algoritmo-parte" }); if (!pintarGraficaPuntos(parte, series, T.grafica)) parte.createDiv({ cls: "lmath-algoritmo-rotulo", text: T.sinPuntos, attr: { dir: "auto" } }); }
  };
  const pintarPlantillas = (): void => {
    const caja = contenedor.createDiv({ cls: "lmath-algoritmo-vacio" });
    caja.createDiv({ cls: "lmath-velo-titulo", text: T.vacio.titulo, attr: { dir: "auto" } });
    caja.createDiv({ cls: "lmath-velo-detalle", text: T.vacio.detalle, attr: { dir: "auto" } });
    const lista = caja.createDiv({ cls: "lmath-algoritmo-plantillas" });
    for (const { clave, icono, codigo } of PLANTILLAS) {
      const b = lista.createDiv({ cls: "lmath-algoritmo-plantilla" });
      montarIcono(b, icono, 18);
      b.createSpan({ text: T.plantillas[clave], attr: { dir: "auto" } });
      accionable(b, () => escribir(`title: ${T.plantillas[clave]}\n${codigo}`, { foco: "" }));
    }
    botonDeTexto(caja, T.enBlanco, () => escribir("A1:", { foco: "hoja" }));
    if (tactil) botonDeTexto(caja, t().botones.editarBloque, () => irAlCodigoDelBloque(plugin, contenedor, ctx));
  };

  if (!source.trim()) { pintarPlantillas(); return; }
  const remoto = panelRemoto<VistaAlgoritmo>(plugin, limpieza, "algoritmo", calcularAlgoritmo, (r) => (r.estado === "terminado" && r.tipo === "algoritmo" ? r.vista : undefined));
  const actualizar = (): void => {
    const lista = calculadas.obtener(source);
    if (lista) { vista = lista; pintar(lista); return; }
    const e = remoto.obtener(source, actualizar);
    if (e.estado === "listo") { calculadas.guardar(source, e.valor); vista = e.valor; pintar(e.valor); return; }
    if (vista && e.estado === "calculando") { const f = foco; pintar(vista); foco = f; contenedor.setAttr("aria-busy", "true"); return; }
    contenedor.empty();
    const aviso = contenedor.createDiv({ cls: "lmath-algoritmo-vacio", text: textoPendiente(e), attr: { dir: "auto" } });
    if (e.estado === "fallo") accionable(aviso, () => { remoto.olvidarFallo(); actualizar(); });
  };
  actualizar();
}
