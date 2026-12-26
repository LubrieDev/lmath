import type { MarkdownPostProcessorContext } from "obsidian";
import { colorCurva, paletaPlano } from "../../engine/rendering/paleta";
import type { Declaracion, Figura } from "../../geometria/contratos";
import type { ColoresGeo } from "../../geometria/renderGeo";
import { t } from "../../i18n";
import type { PluginConAjustes } from "../ajustes";
import { comparacionesDe, comparacionLatex, esRazonUno } from "../../geometria/desarrolloComparacion";
import { cifra } from "../../geometria/desarrollo";
import { datosALatex, datoTransformacionALatex, declaracionALatex, medidosALatex, sobre } from "../analysis/latexGeo";
import { nombreFigura } from "../analysis/nombresGeo";
import { montarEtiquetaMath } from "./controles";
import type { Renglon } from "./lamina";
import { aCadenaRGBA } from "./paletaCSS";

type De<T extends Declaracion["tipo"]> = Extract<Declaracion, { readonly tipo: T }>;
const son = <T extends Declaracion["tipo"]>(ds: readonly Declaracion[], ...tipos: readonly T[]): De<T>[] =>
  ds.filter((d): d is De<T> => (tipos as readonly string[]).includes(d.tipo));

const conDatos = (d: Declaracion): d is De<"triangulo" | "regular" | "cuadrilatero"> => d.tipo === "triangulo" || d.tipo === "regular" || d.tipo === "cuadrilatero";

type Notable = De<"centro" | "circuloNotable" | "lineas" | "mediatriz" | "angulos" | "arco" | "radioCirculo" | "cuerda" | "tangente" | "derivado">;
function nombreNotable(d: Notable, f: Figura): string {
  const T = t().geo;
  switch (d.tipo) {
    case "centro": return T.centros[d.centro];
    case "circuloNotable": return T.circulos[d.clase];
    case "arco": return T.circulo[d.clase];
    case "derivado": return T.derivados[d.clase];
    case "radioCirculo": return T.lineas.radio[0];
    case "cuerda": return d.diametro ? T.diametro : T.circulo.cuerda;
    case "tangente": return T.circulo[f.rectas.filter((r) => r.clase === "tangente" && r.fila === d.fila).length > 1 ? "tangentes" : "tangente"];
    case "mediatriz": return T.lineas.mediatriz[0];
    case "angulos": return T.clasesAngulo[d.clase][d.una ? 0 : 1];
    case "lineas": return T.lineas[d.linea][d.desde || d.una || d.linea === "euler" ? 0 : 1];
  }
}

type Relacionada = De<"comparar" | "tales" | "division">;
/** La relación comprobada, no solo la escrita, y el dato que la acompaña. */
function describirRelacion(d: Relacionada, f: Figura): { readonly nombre: string; readonly tex: readonly string[]; readonly detalle: string | null } {
  const T = t().geo;
  if (d.tipo === "division") return { nombre: T.relaciones.division, tex: [declaracionALatex(d)], detalle: null };
  if (d.tipo === "tales") {
    const s = f.tales.find((x) => x.fila === d.fila);
    return {
      nombre: T.relaciones.tales, tex: [s ? `${sobre(s.nombres.join(""))}\\parallel ${sobre(s.figura[1] + s.figura[2])}` : declaracionALatex(d)],
      detalle: s ? `\\frac{${s.figura[0]}${s.nombres[0]}}{${s.figura[0]}${s.figura[1]}}=${cifra(s.razon)}` : null,
    };
  }
  const cs = comparacionesDe(f, d.fila), c = cs[0];
  return {
    nombre: T.relaciones[d.pide], tex: c ? cs.map(comparacionLatex) : [declaracionALatex(d)],
    detalle: c?.razon && d.pide === "semejantes" && !esRazonUno(c) ? `k=${cifra(c.razon)}` : null,
  };
}

const imagenDerivado = (d: De<"derivado">, f: Figura): string => {
  const a = f.angulos.find((x) => x.derivado?.fila === d.fila);
  return a ? `\\angle ${a.nombres.join("")}` : declaracionALatex(d);
};
/** Lo que suman, si se dijo, con las medidas tal como se escribieron. */
const sumaDe = (d: De<"medidos">, f: Figura): string | null => d.suma === null ? null : f.ecuaciones.find((e) => e.fila === d.fila)?.planteo[0] ?? null;

/** Cómo se cuenta una línea en el paso a paso: su nombre, si lo tiene, y su fórmula. */
export function describirLinea(d: Declaracion, f: Figura): { readonly nombre: string | null; readonly tex: string | null } {
  switch (d.tipo) {
    case "triangulo": return { nombre: null, tex: [declaracionALatex(d), ...datosALatex(d)].join(",\\ ") };
    case "poligono": case "regular": case "cuadrilatero": {
      const p = f.poligonos.find((x) => x.fila === d.fila), letras = d.tipo === "regular" && p && !p.automatico ? p.nombres.join("") : declaracionALatex(d);
      return { nombre: p && p.vertices.length > 3 ? nombreFigura(p) : null, tex: [letras, ...(d.tipo === "poligono" ? [] : datosALatex(d))].filter(Boolean).join(",\\ ") };
    }
    case "transformacion": return { nombre: t().geo.transformaciones[d.con.clase], tex: `${declaracionALatex(d)}:\\ ${datoTransformacionALatex(d.con)}` };
    case "centro": case "mediatriz": case "arco": case "cuerda": case "tangente": case "radioCirculo": return { nombre: nombreNotable(d, f), tex: declaracionALatex(d) };
    case "circuloNotable": case "lineas": case "angulos": return { nombre: nombreNotable(d, f), tex: "desde" in d && d.desde ? declaracionALatex(d) : null };
    case "derivado": return { nombre: nombreNotable(d, f), tex: imagenDerivado(d, f) };
    case "transportador": return { nombre: t().geo.derivados.transportador, tex: null };
    case "medidos": return { nombre: null, tex: [...medidosALatex(d), sumaDe(d, f)].filter(Boolean).join(",\\ ") };
    case "comparar": case "tales": case "division": {
      const { nombre, tex, detalle } = describirRelacion(d, f);
      return { nombre, tex: [...tex, detalle].filter(Boolean).join(",\\ ") };
    }
    default: return { nombre: null, tex: declaracionALatex(d) };
  }
}

function colorDeLinea(d: Declaracion, f: Figura, colores: ColoresGeo): string | null {
  const p = f.poligonos.findIndex((x) => x.fila === d.fila), c = f.circulos.findIndex((x) => x.fila === d.fila), a = f.arcos.findIndex((x) => x.fila === d.fila);
  const i = p >= 0 ? colores.poligonos[p] : c >= 0 ? colores.circulos[c] : a >= 0 ? colores.arcos[a] : undefined;
  return i === undefined ? null : aCadenaRGBA(colorCurva(i));
}

/** Más líneas taparían el plano en una imagen; el dibujo ya las enseña. */
const RENGLONES_MAXIMOS = 12;
export const renglonesGeo = (ds: readonly Declaracion[], f: Figura, colores: ColoresGeo): Renglon[] => [
  ...ds.map((d) => ({ ...describirLinea(d, f), color: colorDeLinea(d, f, colores) })),
  ...f.ecuaciones.flatMap((e) => e.soluciones).map(({ tex }) => ({ tex })),
].slice(0, RENGLONES_MAXIMOS);

/**
 * Lo escrito en el bloque, ordenado como en un enunciado: la figura, sus puntos, lo trazado y lo construido.
 * Devuelve cómo poner al día lo que cambia al arrastrar sin rehacer el resto.
 */
export function pintarFichaGeo(
  plugin: PluginConAjustes, hueco: HTMLElement, ctx: MarkdownPostProcessorContext, ds: readonly Declaracion[], f: Figura, colores: ColoresGeo,
): (ds: readonly Declaracion[], f: Figura) => void {
  hueco.empty();
  const vivos: ((ds: readonly Declaracion[], f: Figura) => void)[] = [];
  const T = t().geo, ficha = hueco.createDiv({ cls: "lmath-ficha", attr: { tabindex: "0" } });
  const grupo = (cls = ""): HTMLElement => ficha.createDiv({ cls: `lmath-ficha-grupo ${cls}` });
  const mate = (padre: HTMLElement, tex: string, cls = "lmath-ficha-dato", color?: string): void => {
    const el = padre.createSpan({ cls });
    if (color) el.setCssProps({ "--lmath-color": color });
    montarEtiquetaMath(plugin, el, tex, ctx);
  };
  const mateViva = (padre: HTMLElement, fila: number, leer: (d: Declaracion) => string): void => {
    let el = padre.createSpan({ cls: "lmath-ficha-dato" }), puesto = "";
    const poner = (d: Declaracion | undefined): void => {
      const tex = d && leer(d);
      if (!tex || tex === puesto) return;
      const nuevo = createSpan({ cls: "lmath-ficha-dato" });
      montarEtiquetaMath(plugin, nuevo, tex, ctx);
      el.replaceWith(nuevo);
      el = nuevo;
      puesto = tex;
    };
    poner(ds.find((d) => d.fila === fila));
    vivos.push((nuevas) => poner(nuevas.find((d) => d.fila === fila)));
  };
  const colorDe = (d: Declaracion): string | null => colorDeLinea(d, f, colores);

  const figuras = son(ds, "poligono", "triangulo", "regular", "cuadrilatero", "circulo", "corona");
  if (figuras.length) {
    const g = grupo();
    for (const d of figuras) {
      const fila = g.createDiv({ cls: "lmath-ficha-figura" }), color = colorDe(d);
      if (color) fila.createSpan({ cls: "lmath-info-color" }).setCssProps({ "--lmath-color": color });
      const p = f.poligonos.find((x) => x.fila === d.fila), titulo = fila.createDiv({ cls: "lmath-ficha-titulo" });
      if (p && p.vertices.length > 3) {
        const nombrada = titulo.createSpan({ cls: "lmath-ficha-nombre", text: nombreFigura(p), attr: { dir: "auto" } });
        vivos.push((_, nueva) => { const q = nueva.poligonos.find((x) => x.fila === d.fila); if (q) nombrada.setText(nombreFigura(q)); });
      }
      const nombre = d.tipo === "regular" && p ? p.automatico ? "" : p.nombres.join("") : declaracionALatex(d);
      if (nombre) mate(titulo, nombre);
      if (conDatos(d)) datosALatex(d).forEach((_, i) => mateViva(g, d.fila, (x) => conDatos(x) ? datosALatex(x)[i] : ""));
    }
  }
  const sueltos = (lista: readonly Declaracion[]): void => {
    if (!lista.length) return;
    const g = grupo();
    for (const d of lista) mate(g, declaracionALatex(d));
  };
  const sueltosDe = son(ds, "punto", "enCirculo");
  if (sueltosDe.length) {
    const g = grupo();
    for (const d of sueltosDe) mateViva(g, d.fila, declaracionALatex);
  }
  sueltos(son(ds, "segmento", "recta", "semirrecta", "angulo"));
  const medidos = son(ds, "medidos");
  if (medidos.length) {
    const g = grupo();
    for (const d of medidos) {
      for (const tex of medidosALatex(d)) mate(g, tex);
      const suma = sumaDe(d, f);
      if (suma) mate(g, suma);
    }
  }
  sueltos(son(ds, "medio", "interseccion", "corte", "paralela", "perpendicular"));

  const transformaciones = son(ds, "transformacion");
  if (transformaciones.length) {
    const g = grupo();
    for (const d of transformaciones) {
      const fila = g.createDiv({ cls: "lmath-ficha-figura" }), color = colorDe(d);
      if (color) fila.createSpan({ cls: "lmath-info-color" }).setCssProps({ "--lmath-color": color });
      const titulo = fila.createDiv({ cls: "lmath-ficha-titulo" });
      titulo.createSpan({ cls: "lmath-ficha-nombre", text: T.transformaciones[d.con.clase], attr: { dir: "auto" } });
      mate(titulo, declaracionALatex(d));
      const detalle = titulo.createDiv({ cls: "lmath-ficha-detalle" }), rotulo = d.con.clase === "axial" ? t().herramientas.campos.eje : d.con.clase === "central" ? T.centros.centro : null;
      if (rotulo) detalle.createSpan({ cls: "lmath-ficha-nombre", text: rotulo, attr: { dir: "auto" } });
      mate(detalle, datoTransformacionALatex(d.con));
    }
  }

  const relaciones = son(ds, "comparar", "tales", "division");
  if (relaciones.length) {
    const g = grupo();
    for (const d of relaciones) {
      const { nombre, tex, detalle } = describirRelacion(d, f);
      const titulo = g.createDiv({ cls: "lmath-ficha-figura" }).createDiv({ cls: "lmath-ficha-titulo" });
      titulo.createSpan({ cls: "lmath-ficha-nombre", text: nombre, attr: { dir: "auto" } });
      for (const x of tex) mate(titulo, x);
      if (detalle) mate(titulo.createDiv({ cls: "lmath-ficha-detalle" }), detalle);
    }
  }

  const soluciones = f.ecuaciones.flatMap((e) => e.soluciones);
  if (soluciones.length) {
    const g = grupo();
    for (const s of soluciones) mate(g, s.tex, "lmath-ficha-dato lmath-ficha-solucion");
  }

  const ponerAlDia = (nuevas: readonly Declaracion[], nueva: Figura): void => vivos.forEach((v) => v(nuevas, nueva));
  // Un centro y su circunferencia comparten línea: la letra dice cuál es y el nombre lo dice la circunferencia.
  const centroDe = (d: De<"circuloNotable">): string | null => f.circulos.find((c) => c.fila === d.fila)?.centro ?? null;
  const conCirculo = new Set(son(ds, "circuloNotable").map(centroDe));
  const notables = son(ds, "centro", "circuloNotable", "lineas", "mediatriz", "angulos", "arco", "radioCirculo", "cuerda", "tangente", "derivado").filter((d) => d.tipo !== "centro" || !conCirculo.has(d.nombre));
  if (!notables.length) return ponerAlDia;
  const g = grupo("lmath-ficha-lista"), varios = f.poligonos.length > 1;
  for (const d of notables) {
    const nombre = nombreNotable(d, f);
    const opuesto = "opuesto" in d ? d.opuesto : null, de = varios && "figura" in d && d.figura ? d.figura.join("") : null;
    const radio = f.rectas.find((r) => r.fila === d.fila && r.clase === "radio" && r.circulo);
    mate(g, d.tipo === "derivado" ? imagenDerivado(d, f) : (d.tipo === "circuloNotable" && centroDe(d)) || (radio && (radio.extremos ? sobre(radio.extremos.join("")) : radio.rotulo)) || declaracionALatex(d), "lmath-ficha-simbolo", d.tipo === "centro" ? paletaPlano().puntoNotable : colorDe(d) ?? undefined);
    g.createSpan({ cls: "lmath-ficha-nombre", text: [nombre, opuesto, de].filter(Boolean).join(" · "), attr: { dir: "auto" } });
  }
  return ponerAlDia;
}
