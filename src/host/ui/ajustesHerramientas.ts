// La pestaña «Herramientas»: todo lo que se le puede pedir al bloque, con sus datos, sin escribir
// código. Qué escribe cada una lo decide `herramientas/catalogo`.

import { t } from "../../i18n";
import { ajustarTrazo, condicionDe, intervaloDe, type CandidatoTrazo, type CortesTrazo } from "../../solver/ajusteTrazo";
import { separarRestriccion } from "../../engine/parsing/restriccionDominio";
import { coletillaRestriccion, ecuacionALatex } from "../../CAS/api-legado";
import { anadirCurvas, directivasEscritas, quitarLinea } from "../edicionFuente";
import type { ClaseArco, ClaseCuadrilatero, ClaseTransformacion } from "../../geometria/contratos";
import { elegirOpcion, herramientasDe, type GrupoHerramienta, type HerramientaLista, type OpcionCampo } from "../herramientas/catalogo";
import type { NombreSolido } from "../../espacio/contratos";
import { curvasEscritas } from "../herramientas/funcion";
import { GRUPOS_3D, pedidas3D } from "../herramientas/catalogo3d";
import type { ClaseConica } from "../../solver/conica";
import { figuraDeTrazo } from "../../geometria/desdeTrazo";
import type { SeccionLeida } from "../reescrituraBloque";
import { accionable, boton, entrada, interruptor, seccion, segmentado, type ApiPaneles } from "./ajustesPaneles";
import { montarIcono, ponerTooltip } from "./controles";
import type { NombreIcono } from "./iconos";
import { LienzoDibujo } from "./lienzoDibujo";

type FormaCuadrica = "elipsoide" | "hiperboloide1" | "hiperboloide2" | "cono" | "paraboloide" | "paraboloideHiperbolico" | "cilindroEliptico" | "cilindroParabolico";
type Forma = ClaseConica | ClaseCuadrilatero | ClaseArco | ClaseTransformacion | FormaCuadrica | `solido:${NombreSolido}`;
const FORMAS: Readonly<Record<Forma, string>> = {
  circunferencia: "M10,2A6,6 0 1,0 10,14A6,6 0 1,0 10,2Z",
  elipse: "M10,3.5A8.5,4.5 0 1,0 10,12.5A8.5,4.5 0 1,0 10,3.5Z",
  parabola: "M3,2Q10,25 17,2",
  hiperbola: "M3,2Q9,8 3,14M17,2Q11,8 17,14",
  cuadrado: "M4,2H16V14H4Z",
  rectangulo: "M1.5,3.5H18.5V12.5H1.5Z",
  rombo: "M10,1L18,8L10,15L2,8Z",
  paralelogramo: "M6,3H19L14,13H1Z",
  trapecio: "M6,3H14L19,13H1Z",
  cometa: "M10,1L16,6L10,15L4,6Z",
  arco: "M2,12A8,8 0 0,1 18,12",
  sector: "M4,14H17A13,13 0 0,0 4,1Z",
  segmento: "M2,12A8,8 0 0,1 18,12Z",
  traslacion: "M1.5,13H8.5L4,7Z M11.5,9H18.5L14,3Z",
  giro: "M4,14V4H9Z M11.5,3.5A8,8 0 0,1 18,10.5M18.6,7.4L18,10.7L15,9.4",
  axial: "M10,1V15 M7.5,3V13H2Z M12.5,3V13H18Z",
  central: "M8.5,7V1.5H2Z M11.5,9V14.5H18Z M9.6,8H10.4",
  homotecia: "M1.5,14.5H6V10Z M1.5,14.5H18V1.5Z",
  elipsoide: "M10,3A8.5,5 0 1,0 10,13A8.5,5 0 1,0 10,3Z M1.5,8Q10,12 18.5,8",
  hiperboloide1: "M4,2.5A6,1.5 0 1,0 16,2.5A6,1.5 0 1,0 4,2.5Z M4,2.5Q9.5,8 4,13.5 M16,2.5Q10.5,8 16,13.5 M4,13.5Q10,16 16,13.5",
  hiperboloide2: "M4,2A6,1.3 0 1,0 16,2A6,1.3 0 1,0 4,2Z M4,2Q10,11 16,2 M4,14Q10,5 16,14Q10,16.4 4,14Z",
  cono: "M4,2.3A6,1.4 0 1,0 16,2.3A6,1.4 0 1,0 4,2.3Z M4,2.5L16,13.7 M16,2.5L4,13.7Q10,16 16,13.7",
  paraboloide: "M3,3A7,1.8 0 1,0 17,3A7,1.8 0 1,0 3,3Z M3,3Q10,26 17,3",
  paraboloideHiperbolico: "M2,10Q5,1 10,5.5T18,3 M2,10Q6,15 10,10.5T18,12.5V3 M10,5.5V10.5",
  cilindroEliptico: "M3,3A7,1.7 0 1,0 17,3A7,1.7 0 1,0 3,3Z M3,3V13Q10,16.4 17,13V3",
  cilindroParabolico: "M1.5,3Q5.5,22 9.5,3 M10.5,1.5Q11,4.5 11.8,6.4 M18.5,1.5Q16.5,10.5 14.5,11.2L5.5,12.5 M1.5,3L10.5,1.5 M9.5,3L18.5,1.5",
  "solido:esfera": "M10,1.5A6.5,6.5 0 1,0 10,14.5A6.5,6.5 0 1,0 10,1.5Z M3.5,8Q10,12 16.5,8",
  "solido:cilindro": "M4.5,3A5.5,1.6 0 1,0 15.5,3A5.5,1.6 0 1,0 4.5,3Z M4.5,3V13Q10,16.2 15.5,13V3",
  "solido:cono": "M10,1L4,13Q10,16.2 16,13Z",
  "solido:tronco": "M7,3A3,1 0 1,0 13,3A3,1 0 1,0 7,3Z M7,3L4,13Q10,16.2 16,13L13,3",
  "solido:prisma": "M4,4.5L10,1.5L16,4.5Z M4,4.5V14.5H16V4.5",
  "solido:piramide": "M10,1.5L2.5,11.5L8.5,14.5L17.5,11.5Z M10,1.5L8.5,14.5",
  "solido:caja": "M2.5,5H12.5V14.5H2.5Z M2.5,5L7,1.5H17L12.5,5 M17,1.5V11L12.5,14.5",
  "solido:tetraedro": "M10,1.5L3,12.5L11.5,14.5L17,11Z M10,1.5L11.5,14.5",
  "solido:cubo": "M10,1L16,4.5V11.5L10,15L4,11.5V4.5Z M4,4.5L10,8L16,4.5 M10,8V15",
  "solido:octaedro": "M10,0.8L16.5,7.5L10,15.2L3.5,7.5Z M3.5,7.5L8.5,9.5L16.5,7.5 M10,0.8L8.5,9.5L10,15.2",
  "solido:dodecaedro": "M10,0.9L14.4,2.3L17,6V10L14.4,13.7L10,15.1L5.6,13.7L3,10V6L5.6,2.3Z M10,4.2L13.7,6.9L12.3,11.2H7.7L6.3,6.9Z M10,0.9V4.2 M17,6L13.7,6.9 M14.4,13.7L12.3,11.2 M5.6,13.7L7.7,11.2 M3,6L6.3,6.9",
  "solido:icosaedro": "M10,0.9L16.2,4.4V11.6L10,15.1L3.8,11.6V4.4Z M10,4.2L13.6,10.3H6.4Z M10,0.9V4.2 M3.8,4.4L10,4.2L16.2,4.4L13.6,10.3L16.2,11.6 M3.8,4.4L6.4,10.3L3.8,11.6 M6.4,10.3L10,15.1L13.6,10.3",
};

function pintarForma(el: HTMLElement, forma: Forma): void {
  const svg = el.createSvg("svg", { cls: "lmath-forma", attr: { viewBox: "0 0 20 16", width: "20", height: "16", "aria-hidden": "true" } });
  svg.createSvg("path", { attr: { d: FORMAS[forma] } });
}

type Abierta = HerramientaLista["id"] | "dibujar" | null;

export interface EntornoHerramientas {
  readonly insertar: (nuevo: SeccionLeida) => void;
  /** El plano de la vista previa, o null si aún no está pintado. */
  readonly plano: () => HTMLElement | null;
  readonly formula: (el: HTMLElement, tex: string) => void;
  readonly rehacer: () => void;
}

/** Lo que la pestaña recuerda mientras la ventana está abierta. */
export class EstadoHerramientas {
  abierta: Abierta = null;
  /** La curva de un _graph sobre la que trabajan las herramientas. */
  curva = 1;
  readonly valores = new Map<string, Record<string, string>>();
  lienzo: LienzoDibujo | null = null;
  candidatos: readonly CandidatoTrazo[] | null = null;
  elegido = 0;
  /** Los cortes que la persona ha quitado; cada trazo nuevo los vuelve a poner. */
  sinCorte = { min: false, max: false };

  cortesDe(c: CandidatoTrazo): CortesTrazo | null {
    if (!c.cortes) return null;
    const { variable, min, max } = c.cortes;
    return { variable, min: this.sinCorte.min ? null : min, max: this.sinCorte.max ? null : max };
  }

  mostrarElegido(): void {
    const c = this.candidatos?.[this.elegido], cortes = c && this.cortesDe(c);
    this.lienzo?.estimar(c ? c.trazar(cortes?.min ?? null, cortes?.max ?? null) : []);
  }

  soltarDibujo(): void {
    this.lienzo?.destruir();
    this.lienzo = null;
    this.candidatos = null;
    this.elegido = 0;
  }
  abrir(id: Abierta): void {
    this.soltarDibujo();
    this.abierta = id;
  }
}

const GRUPOS: readonly GrupoHerramienta[] = ["curva", "funcion", ...GRUPOS_3D, "bloque"];
const enElBloque = (g: GrupoHerramienta): boolean => g !== "funcion" && g !== "bloque";

/** Lo que ya se llama igual en otra parte del bloque 3D usa ese mismo texto. */
function nombreDe(id: HerramientaLista["id"]): string {
  const { herramientas: T, espacio: E } = t();
  switch (id) {
    case "cuadrica": return E.nombres.cuadrica;
    case "curvaEspacio": return E.nombres.curva;
    case "cuerpo": return T.nombres.region;
    case "revolve": return T.nombres.revolucion;
    case "punto3d": return T.campos.punto;
    case "vector3d": return T.campos.vector;
    case "recta3d": return T.dibujar.familias.recta;
    case "plano3d": return E.nombres.plano;
    case "distancia3d": return E.nombres.distancia;
    case "tangente3d": return E.nombres.planoTangente;
    case "normal3d": return E.nombres.rectaNormal;
    case "gradiente3d": return E.nombres.gradiente;
    case "integral3d": return T.nombres.nuevaIntegral;
    case "campo": case "campo3d": return E.nombres.campo;
    case "simplificar": case "factorizar": case "despejar": return t().procedimiento.reglas[id];
    default: return T.nombres[id];
  }
}

export function panelHerramientas(panel: HTMLElement, api: ApiPaneles): void {
  const T = t().herramientas, { herramientas: estado, entorno } = api, { source } = api.seccion();
  const curvas = api.modo === "graph" ? curvasEscritas(source) : [];
  if (estado.curva > Math.max(1, curvas.length)) estado.curva = 1;
  const { funcion, lista } = herramientasDe({ modo: api.modo, source, curva: estado.curva });

  if (curvas.length > 1)
    segmentado(panel, curvas.map((ec, i) => ({
      valor: i + 1, texto: String(i + 1), tip: ec === "" ? t().botones.seleccionarEcuacion(i + 1) : ec,
    })), estado.curva, (n) => { estado.curva = n; entorno.rehacer(); });
  if (funcion) {
    const sobre = panel.createDiv({ cls: "lmath-herramientas-funcion" });
    sobre.createSpan({ cls: "lmath-ajustes-fila-detalle", text: T.sobre });
    entorno.formula(sobre.createSpan({ cls: "lmath-herramientas-formula" }), ecuacionALatex(`y = ${funcion.tex}`));
  } else if (api.modo === "graph") panel.createDiv({ cls: "lmath-ajustes-fila-detalle", text: T.sinFuncion });

  const escritas = api.modo === "graph3d" ? pedidas3D(source) : directivasEscritas(source);
  if (escritas.length > 0) {
    const s = seccion(panel, T.enBloque);
    for (const { linea, texto } of escritas) {
      const fila = s.createDiv({ cls: "lmath-herramientas-escrita" });
      fila.createSpan({ text: texto, attr: { dir: "ltr", title: texto } });
      const quitar = fila.createDiv({ cls: "lmath-ajustes-quitar" });
      montarIcono(quitar, "close", 12);
      quitar.setAttr("aria-label", t().menuBloque.borrar(texto));
      accionable(quitar, () => api.cambiar((sec) =>
        sec.source.split(/\r?\n/)[linea]?.trim() === texto ? { ...sec, source: quitarLinea(sec.source, linea) } : null));
    }
  }

  for (const grupo of GRUPOS) {
    const suyas = lista.filter((h) => h.grupo === grupo);
    if (suyas.length === 0 && !(grupo === "curva" && api.modo === "graph")) continue;
    const rejilla = seccion(panel, T.grupos[grupo]).createDiv({ cls: "lmath-herramientas-rejilla" });
    const abrir = (id: Abierta) => {
      estado.abrir(estado.abierta === id ? null : id);
      entorno.rehacer();
    };
    if (grupo === "curva" && api.modo === "graph") {
      const abierta = estado.abierta === "dibujar";
      ficha(rejilla, "curve_draw", T.dibujar.nombre, abierta, () => abrir("dibujar")).addClass("lmath-herramienta-ancha");
      if (abierta) panelDibujo(rejilla.createDiv({ cls: "lmath-herramienta-datos" }), api);
    }
    let pendiente: HerramientaLista | null = null;
    suyas.forEach((h, i) => {
      const abierta = estado.abierta === h.id;
      const b = ficha(rejilla, h.iconoPorTipo?.[estado.valores.get(h.id)?.tipo ?? ""] ?? h.icono, nombreDe(h.id), h.puesta ?? abierta,
        () => h.campos.length === 0 ? usar(h, {}, api) : abrir(h.id), h.puesta !== null ? "conmuta" : h.campos.length > 0 ? "abre" : "hace");
      b.dataset.herramienta = h.id;
      if (abierta) pendiente = h;
      if (pendiente && (i % 2 === 1 || i === suyas.length - 1)) {
        datos(rejilla.createDiv({ cls: "lmath-herramienta-datos" }), pendiente, api);
        pendiente = null;
      }
    });
  }
}

function ficha(
  padre: HTMLElement, icono: NombreIcono, nombre: string, activa: boolean, accion: () => void,
  papel: "abre" | "conmuta" | "hace" = "abre",
): HTMLElement {
  const b = padre.createDiv({ cls: "lmath-herramienta" });
  b.toggleClass("lmath-activo", activa);
  if (papel === "abre") b.setAttr("aria-expanded", String(activa));
  if (papel === "conmuta") b.setAttr("aria-pressed", String(activa));
  montarIcono(b.createSpan({ cls: "lmath-herramienta-icono" }), icono, 20);
  b.createSpan({ cls: "lmath-herramienta-nombre", text: nombre });
  ponerTooltip(b, nombre);
  accionable(b, accion);
  return b;
}

function usar(h: HerramientaLista, valores: Record<string, string>, api: ApiPaneles): void {
  const { domX } = api.vista(), invalido = t().herramientas.invalido;
  const contexto = (source: string) => ({ modo: api.modo, source, dominio: domX, curva: api.herramientas.curva });
  if (enElBloque(h.grupo)) {
    api.cambiar((s) => {
      const r = h.aplicar(valores, contexto(s.source));
      return r && "source" in r ? { ...s, source: r.source } : null;
    }, { invalido });
    return;
  }
  const r = h.aplicar(valores, contexto(api.seccion().source));
  if (r && "bloque" in r) api.entorno.insertar(r.bloque);
  else api.cambiar(() => null, { invalido });
}

function presentar({ valor, texto, metodo, figura, medida, arco, transformacion, conica, cuadrica, solido }: OpcionCampo): { texto?: string; tip?: string; pintar?: (el: HTMLElement) => void } {
  const T = t();
  if (metodo) return { texto: T.herramientas.metodos[metodo], tip: T.directivas.metodos[metodo] };
  if (cuadrica) return { tip: T.espacio.cuadricas[cuadrica], pintar: (el) => pintarForma(el, cuadrica as FormaCuadrica) };
  if (solido) return { tip: T.espacio.solidos[solido], pintar: (el) => pintarForma(el, `solido:${solido}`) };
  if (conica) return { tip: T.conica.clases[conica], pintar: (el) => pintarForma(el, conica) };
  if (figura) return { tip: T.geo.cuadrilateros[figura], pintar: (el) => pintarForma(el, figura) };
  if (arco) return { tip: T.geo.circulo[arco], pintar: (el) => pintarForma(el, arco) };
  if (transformacion) return { tip: T.geo.transformaciones[transformacion], pintar: (el) => pintarForma(el, transformacion) };
  if (medida) return { texto: medida === "apotema" ? T.geo.lineas.apotema[0] : T.herramientas.campos[medida] };
  return { texto: texto ?? valor };
}

function datos(caja: HTMLElement, h: HerramientaLista, api: ApiPaneles): void {
  const T = t().herramientas, { herramientas: estado, entorno } = api;
  const guardados = estado.valores.get(h.id) ?? {};
  const valores: Record<string, string> = Object.fromEntries(h.campos.map((c) => [c.id, guardados[c.id] ?? c.inicial]));
  estado.valores.set(h.id, valores);
  const aplicar = () => usar(h, { ...valores }, api);
  for (const c of h.campos) {
    if (c.si && !valores[c.si]) continue;
    const fila = caja.createDiv({ cls: "lmath-herramienta-campo" });
    const suyo = c.rotuloSi && valores[c.rotuloSi.campo] === c.rotuloSi.valor ? c.rotuloSi.rotulo : c.rotulo;
    const rotulo = suyo === "desde" || suyo === "hasta" ? t().menuBloque[suyo] : suyo === "arista" ? t().espacio.nombres.arista : suyo === "letra" ? t().algebra.letra : T.campos[suyo];
    const { figura, arco, transformacion, conica, cuadrica, solido } = c.opciones?.find((o) => o.valor === valores[c.id]) ?? {};
    fila.createSpan({ cls: "lmath-herramienta-rotulo", text: cuadrica ? t().espacio.cuadricas[cuadrica] : solido ? t().espacio.solidos[solido] : conica ? t().conica.clases[conica] : figura ? t().geo.cuadrilateros[figura] : arco ? t().geo.circulo[arco] : transformacion ? t().geo.transformaciones[transformacion] : rotulo });
    if (!c.opciones) {
      const i = entrada(fila, valores[c.id], `${nombreDe(h.id)}: ${rotulo}`, aplicar);
      i.addEventListener("input", () => { valores[c.id] = i.value; });
      continue;
    }
    segmentado(fila, c.opciones.map((o) => ({
      valor: o.valor, ...presentar(o),
    })), valores[c.id], (v) => { elegirOpcion(h.campos, valores, c.id, v); entorno.rehacer(); });
  }
  boton(caja.createDiv({ cls: "lmath-ajustes-acciones" }), enElBloque(h.grupo) ? t().menuBloque.anadir : T.insertar, aplicar, true);
}

// ── Dibujar y estimar ──────────────────────────────────────────────────────────────────

function panelDibujo(caja: HTMLElement, api: ApiPaneles): void {
  const T = t().herramientas.dibujar, { herramientas: estado, entorno } = api;
  if (!estado.lienzo) {
    const plano = entorno.plano();
    if (plano) estado.lienzo = new LienzoDibujo(plano, () => api.vista(), T.ayuda, (trazo) => {
      estado.candidatos = ajustarTrazo(trazo, api.vista());
      estado.elegido = 0;
      estado.sinCorte = { min: false, max: false };
      estado.mostrarElegido();
      entorno.rehacer();
    });
  }
  const { candidatos } = estado;
  if (!candidatos || candidatos.length === 0) {
    caja.createDiv({ cls: "lmath-ajustes-fila-detalle", text: candidatos ? T.nada : T.ayuda });
    return;
  }
  const lista = caja.createDiv({ cls: "lmath-candidatos", attr: { role: "radiogroup" } });
  candidatos.forEach((c, i) => {
    const activa = i === estado.elegido;
    const tarjeta = lista.createDiv({ cls: "lmath-candidato", attr: { role: "radio", "aria-checked": String(activa) } });
    tarjeta.toggleClass("lmath-activo", activa);
    const cabeza = tarjeta.createDiv({ cls: "lmath-candidato-cabeza" });
    cabeza.createSpan({ text: T.familias[c.familia] });
    cabeza.createSpan({ cls: "lmath-candidato-ajuste", text: `${Math.min(99.9, c.ajuste * 100).toFixed(1)} %`, attr: { title: T.ajuste } });
    const formula = tarjeta.createDiv({ cls: "lmath-candidato-formula" });
    for (const linea of c.lineas) {
      const { expr, restriccion } = separarRestriccion(linea);
      entorno.formula(formula.createDiv(), ecuacionALatex(expr) + (restriccion ? coletillaRestriccion(restriccion) : ""));
    }
    const cortes = estado.cortesDe(c);
    if (cortes && condicionDe(cortes))
      entorno.formula(tarjeta.createDiv({ cls: "lmath-candidato-condicion" }), `${condicionDe(cortes)}\\quad ${intervaloDe(cortes)}`);
    accionable(tarjeta, () => {
      estado.elegido = i;
      estado.mostrarElegido();
      entorno.rehacer();
    });
  });
  const elegido = candidatos[estado.elegido];
  for (const lado of ["min", "max"] as const) {
    const limite = elegido.cortes?.[lado];
    if (elegido.cortes && limite !== null && limite !== undefined) {
      const rotulo = `${elegido.cortes.variable} ${lado === "min" ? "≥" : "≤"} ${String(limite).replace("-", "−")}`;
      interruptor(caja, rotulo, T.corte, !estado.sinCorte[lado], () => {
        estado.sinCorte[lado] = !estado.sinCorte[lado];
        estado.mostrarElegido();
        entorno.rehacer();
      });
    }
  }
  const acciones = caja.createDiv({ cls: "lmath-ajustes-acciones" });
  boton(acciones, t().menuBloque.anadir, () => {
    const cortes = estado.cortesDe(elegido), condicion = cortes && condicionDe(cortes);
    const lineas = condicion ? elegido.lineas.map((l) => `${l} {${condicion}}`) : elegido.lineas;
    estado.abrir(null);
    api.cambiar((s) => ({ ...s, source: anadirCurvas(s.source, lineas) }));
  }, true);
  const { figura } = elegido;
  if (figura) boton(acciones, T.figura, () => {
    estado.abrir(null);
    entorno.insertar({ cabecera: "_geo", source: figuraDeTrazo(figura).join("\n") });
  });
  boton(acciones, T.borrar, () => {
    estado.candidatos = null;
    estado.lienzo?.limpiar();
    entorno.rehacer();
  });
}
