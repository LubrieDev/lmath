import { MarkdownRenderChild, Notice, type MarkdownPostProcessorContext } from "obsidian";
import { CacheAcotada } from "../../algebra/cacheAcotada";
import { idiomaActivo, t } from "../../i18n";
import { calcularTensor } from "../../tensores/calculo";
import type { ComponenteVista, NombreTensor, RenglonTensor, VistaTensor } from "../../tensores/contratos";
import { PLANTILLAS_TENSOR } from "../../tensores/plantillas";
import { leerCabeceraGraph, lineaDeValla } from "../cabeceraGraph";
import type { Motor } from "../contexto";
import { guardarEstado, recuperarEstado } from "../estadoBloque";
import { panelRemoto, textoPendiente } from "../info/panelRemoto";
import { esTactil } from "../plataforma";
import { accionable, boton as botonDeTexto } from "../ui/ajustesPaneles";
import { montarEtiquetaMath, montarIcono, ponerDelante, ponerTooltip } from "../ui/controles";
import { irAlCodigoDelBloque } from "../ui/edicionBloque";
import { escribirSeccion } from "../ui/escrituraNota";
import { aplicarFuente } from "../ui/fuenteElegida";
import type { NombreIcono } from "../ui/iconos";

export interface EstadoTensor { readonly vista: VistaTensor | null; readonly historia: readonly string[]; readonly abiertos: readonly string[] }
const DESHACER_MAXIMO = 60;
const calculadas = new CacheAcotada<VistaTensor>(40);
const SE_PIDEN: readonly { readonly nombre: NombreTensor; readonly desde: number }[] = [
  { nombre: "inverse", desde: 1 }, { nombre: "christoffel", desde: 1 }, { nombre: "geodesics", desde: 1 }, { nombre: "volume", desde: 1 }, { nombre: "riemann", desde: 2 }, { nombre: "ricci", desde: 2 },
  { nombre: "scalar", desde: 2 }, { nombre: "einstein", desde: 2 }, { nombre: "kretschmann", desde: 2 }, { nombre: "weyl", desde: 4 },
];
const ICONO_DE: Readonly<Record<NombreTensor, NombreIcono>> = {
  metric: "metric_tensor", inverse: "index_shift", christoffel: "moving_frame", riemann: "curvature", ricci: "curvature", scalar: "curvature", einstein: "curvature", weyl: "curvature", kretschmann: "curvature",
  geodesics: "geodesic", volume: "cube", change: "transform_curve",
};
const CONVENIO = ["R^{k}{}_{lij}=\\partial_i\\Gamma^{k}{}_{jl}-\\partial_j\\Gamma^{k}{}_{il}+\\Gamma^{k}{}_{im}\\Gamma^{m}{}_{jl}-\\Gamma^{k}{}_{jm}\\Gamma^{m}{}_{il}", "R_{ij}=R^{k}{}_{ikj}"];

/** Bloque `_tensor`: una métrica, lo que sale de ella y expresiones con índices. */
export async function procesarTensor(motor: Motor, source: string, el: HTMLElement, ctx: MarkdownPostProcessorContext): Promise<void> {
  const T = t().tensor, { plugin } = motor;
  const contenedor = el.createDiv({ cls: "lmath-container lmath-algoritmo lmath-tensor", attr: { lang: idiomaActivo() } });
  aplicarFuente(contenedor, motor.obtenerAjustes());
  const limpieza = new MarkdownRenderChild(contenedor);
  ctx.addChild(limpieza);
  motor.registrarRecarga(limpieza, source, el, ctx);
  const heredado = recuperarEstado(ctx.sourcePath, source)?.tensor, cabecera = leerCabeceraGraph(el, ctx, "tensor") ?? "_tensor";
  const pila = [...heredado?.historia ?? []], abiertos = new Set(heredado?.abiertos);
  let vista = heredado?.vista ?? null, actual = source;

  const recordar = (de: string): void => guardarEstado(ctx.sourcePath, de, { vista: null, plegado: false, valores: new Map(), tensor: { vista, historia: pila, abiertos: [...abiertos] } });
  limpieza.register(() => { if (actual === source && !recuperarEstado(ctx.sourcePath, source)) recordar(source); });
  const escribir = (nueva: string, deshaciendo = false): void => {
    if (nueva === actual) return;
    const donde = lineaDeValla(el, ctx, "tensor"), previa = actual;
    if (donde === null) { new Notice(t().menuBloque.sinNota); return; }
    if (!deshaciendo) { pila.push(previa); if (pila.length > DESHACER_MAXIMO) pila.shift(); }
    actual = nueva;
    recordar(nueva);
    void escribirSeccion(plugin.app, ctx.sourcePath, donde, "tensor", { cabecera, source: previa }, { cabecera, source: nueva }).then(({ seccion }) => { if (!seccion && actual === nueva) actual = previa; });
  };
  const math = (padre: HTMLElement, tex: string): HTMLElement => { montarEtiquetaMath(plugin, padre, tex, ctx); return padre; };
  const aviso = (padre: HTMLElement, texto: string): void => { padre.createDiv({ cls: "lmath-algoritmo-rotulo", text: texto, attr: { dir: "auto" } }); };
  const mando = (padre: HTMLElement, icono: NombreIcono, nombre: string, accion: () => void): HTMLElement => {
    const b = padre.createDiv({ cls: "lmath-algoritmo-mando" });
    ponerTooltip(b, nombre);
    b.setAttr("aria-label", nombre);
    montarIcono(b, icono, 16);
    accionable(b, accion);
    return b;
  };
  const copiable = (padre: HTMLElement, tex: string, copia: string): void => {
    const v = math(padre.createDiv({ cls: "lmath-algoritmo-valor", attr: { dir: "ltr" } }), tex);
    ponerTooltip(v, t().calculadora.copiar);
    v.setAttr("aria-label", `${t().calculadora.copiar} ${copia}`);
    accionable(v, () => { void contenedor.win.navigator.clipboard.writeText(copia).then(() => new Notice(t().calculadora.copiado)); });
  };
  const desplegable = (fila: HTMLElement, cuerpo: HTMLElement, clave: string, nombre: string, pintar: () => void): void => {
    const b = mando(fila, "chevron", nombre, () => { if (abiertos.has(clave)) abiertos.delete(clave); else abiertos.add(clave); poner(); });
    const poner = (): void => {
      const abierto = abiertos.has(clave);
      b.setAttr("aria-expanded", String(abierto));
      cuerpo.toggleClass("lmath-oculto", !abierto);
      if (abierto && !cuerpo.hasChildNodes()) pintar();
    };
    b.addClass("lmath-tensor-abrir");
    poner();
  };
  const pasosDe = (padre: HTMLElement, c: ComponenteVista): void => { c.pasos.forEach((p, i) => math(padre.createDiv({ cls: "lmath-tensor-paso", attr: { dir: "ltr" } }), i === 0 ? p : `=${p}`)); };

  const pintarComponente = (padre: HTMLElement, r: RenglonTensor, c: ComponenteVista, clave: string): void => {
    const fila = padre.createDiv({ cls: "lmath-tensor-componente" }), izquierda = c.tex || r.cabeza;
    copiable(fila, `${izquierda}=${c.valor}`, `${izquierda}=${c.valor}`);
    if (c.duda) aviso(padre, T.duda);
    if (c.pasos.length) desplegable(fila, padre.createDiv({ cls: "lmath-tensor-pasos lmath-oculto" }), clave, `${t().algoritmo.pasos}: ${izquierda}`, () => pasosDe(fila.nextElementSibling as HTMLElement, c));
  };
  const pintarRenglon = (r: RenglonTensor): void => {
    const parte = contenedor.createDiv({ cls: "lmath-algoritmo-parte" });
    if (r.nombre) ponerDelante(parte.createDiv({ cls: "lmath-tensor-nombre", text: T.nombres[r.nombre], attr: { dir: "auto" } }), ICONO_DE[r.nombre]);
    if (r.falla) {
      parte.createEl("code", { cls: "lmath-algoritmo-escrito", text: r.cabeza, attr: { dir: "ltr" } });
      parte.createDiv({ cls: "lmath-algoritmo-falla", text: T.fallas[r.falla.codigo](r.falla.dato), attr: { dir: "auto" } });
      return;
    }
    if (r.comprueba) {
      const fila = parte.createDiv({ cls: `lmath-algoritmo-renglon lmath-algoritmo-${r.comprueba}` });
      montarIcono(fila.createDiv({ cls: "lmath-algoritmo-marca" }), r.comprueba === "cierto" ? "check" : r.comprueba === "falso" ? "close" : "info", 14);
      math(fila.createDiv({ cls: "lmath-algoritmo-escrito", attr: { dir: "ltr" } }), r.cabeza);
      fila.createDiv({ cls: "lmath-algoritmo-resultado", text: { cierto: t().algoritmo.cierto, falso: t().algoritmo.falso, duda: t().algoritmo.indeciso }[r.comprueba], attr: { dir: "auto" } });
      return;
    }
    if (r.nula) { copiable(parte, `${r.cabeza}=0`, `${r.cabeza}=0`); return; }
    if (r.nombre === "geodesics") math(parte.createDiv({ cls: "lmath-algoritmo-escrito", attr: { dir: "ltr" } }), r.cabeza);
    if (r.matriz) copiable(parte, `${r.cabeza}=${r.matriz}`, r.matriz);
    const conPasos = r.componentes.some((c) => c.pasos.length);
    if (r.matriz && !conPasos) { if (r.componentes.some((c) => c.duda)) aviso(parte, T.duda); return; }
    const lista = parte.createDiv({ cls: "lmath-tensor-componentes" }), clave = (c: ComponenteVista): string => `${r.nombre ?? r.cabeza} ${c.tex}`;
    if (r.matriz) {
      const fila = parte.createDiv({ cls: "lmath-tensor-componente" });
      fila.createDiv({ cls: "lmath-algoritmo-rotulo", text: t().algoritmo.pasos, attr: { dir: "auto" } });
      parte.appendChild(lista);
      desplegable(fila, lista, `${r.nombre ?? r.cabeza} *`, t().algoritmo.pasos, () => { for (const c of r.componentes) pintarComponente(lista, r, c, clave(c)); });
    } else for (const c of r.componentes) pintarComponente(lista, r, c, clave(c));
    if (r.faltan) aviso(parte, T.faltan(String(r.faltan)));
  };
  const pintarMas = (v: VistaTensor): void => {
    const escritas = new Set(v.renglones.filter((r) => !r.falla).map((r) => r.nombre)), metrica = [...v.renglones].reverse().find((r) => (r.nombre === "metric" || r.nombre === "change") && !r.falla), n = metrica?.matriz?.split("\\\\").length ?? 0;
    const faltan = metrica ? SE_PIDEN.filter((x) => !escritas.has(x.nombre) && n >= x.desde) : [];
    if (!faltan.length && !pila.length) return;
    const caja = contenedor.createDiv({ cls: "lmath-algoritmo-parte lmath-tensor-mas" });
    caja.setAttrs({ role: "toolbar", "aria-label": T.anadir });
    if (pila.length) mando(caja, "undo", t().algoritmo.deshacer, () => { const previa = pila.pop(); if (previa !== undefined) escribir(previa, true); });
    if (faltan.length) caja.createSpan({ cls: "lmath-algoritmo-rotulo", text: T.anadir, attr: { dir: "auto" } });
    for (const { nombre } of faltan) ponerDelante(botonDeTexto(caja, T.nombres[nombre], () => escribir(`${actual.replace(/\s+$/, "")}\n${nombre}`)), ICONO_DE[nombre]);
  };
  const pintar = (v: VistaTensor): void => {
    contenedor.empty();
    v.renglones.forEach(pintarRenglon);
    if (v.convenio) {
      const parte = contenedor.createDiv({ cls: "lmath-algoritmo-parte" });
      parte.createDiv({ cls: "lmath-tensor-nombre", text: T.convenio, attr: { dir: "auto" } });
      for (const c of CONVENIO) math(parte.createDiv({ cls: "lmath-tensor-paso", attr: { dir: "ltr" } }), c);
    }
    pintarMas(v);
  };
  const pintarPlantillas = (): void => {
    const caja = contenedor.createDiv({ cls: "lmath-algoritmo-vacio" });
    caja.createDiv({ cls: "lmath-velo-titulo", text: T.vacio.titulo, attr: { dir: "auto" } });
    caja.createDiv({ cls: "lmath-velo-detalle", text: T.vacio.detalle, attr: { dir: "auto" } });
    const lista = caja.createDiv({ cls: "lmath-algoritmo-plantillas" });
    for (const { clave, icono, codigo } of PLANTILLAS_TENSOR) {
      const b = lista.createDiv({ cls: "lmath-algoritmo-plantilla" });
      montarIcono(b, icono, 18);
      b.createSpan({ text: T.plantillas[clave], attr: { dir: "auto" } });
      accionable(b, () => escribir(codigo));
    }
    if (esTactil()) botonDeTexto(caja, t().botones.editarBloque, () => irAlCodigoDelBloque(plugin, contenedor, ctx));
  };

  if (!source.trim()) { pintarPlantillas(); return; }
  const remoto = panelRemoto<VistaTensor>(plugin, limpieza, "tensor", calcularTensor, (r) => (r.estado === "terminado" && r.tipo === "tensor" ? r.vista : undefined));
  const actualizar = (): void => {
    const lista = calculadas.obtener(source);
    if (lista) { vista = lista; pintar(lista); return; }
    const e = remoto.obtener(source, actualizar);
    if (e.estado === "listo") { calculadas.guardar(source, e.valor); vista = e.valor; contenedor.removeAttribute("aria-busy"); pintar(e.valor); return; }
    if (vista && e.estado === "calculando") { pintar(vista); contenedor.setAttr("aria-busy", "true"); return; }
    contenedor.empty();
    const caja = contenedor.createDiv({ cls: "lmath-algoritmo-vacio", text: textoPendiente(e), attr: { dir: "auto" } });
    if (e.estado === "fallo") accionable(caja, () => { remoto.olvidarFallo(); actualizar(); });
  };
  actualizar();
}
