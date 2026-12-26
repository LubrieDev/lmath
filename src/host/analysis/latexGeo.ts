import { exprALatex } from "../../CAS/api-legado";
import type { DatoTransformacion, Declaracion, LineaFigura, RefRecta } from "../../geometria/contratos";
import { arcoLatex } from "../../geometria/desarrolloCirculo";
import { relacionLatex } from "../../geometria/desarrolloComparacion";
import { escritoLatex } from "../../geometria/grados";
import { objetoDe } from "../../geometria/transformaciones";

export const sobre = (s: string): string => `\\overline{${s}}`;
const recta = (r: RefRecta): string => "nombre" in r ? r.nombre : `\\overleftrightarrow{${r.puntos.join("")}}`;
const conNombre = (nombre: string | null, tex: string): string => nombre ? `${nombre}:\\ ${tex}` : tex;
const expr = (s: string): string => { try { return exprALatex(s); } catch { return s; } };

/** `h_a` para la altura desde `A`; sin vértice, las tres. */
export function simboloLinea(linea: LineaFigura, desde: string | null): string {
  const letra = ({ altura: "h", mediana: "m", bisectriz: "w", mediatriz: "\\perp", paralelaMedia: "\\parallel", euler: "e", apotema: "a_p", radio: "R", diagonal: "d" } as const)[linea];
  if (linea === "apotema" || linea === "radio") return letra;
  return desde && linea !== "paralelaMedia" ? `${letra}_{${desde.toLowerCase()}}` : letra;
}

const enGrados = escritoLatex;
const nombreAngulo = (puntos: readonly string[]): string => `\\angle ${puntos.join("")}`;

/** Un ángulo escrito por su medida, cada uno en su fórmula: `∠AOB = 2x`. */
export function medidosALatex(d: Declaracion & { readonly tipo: "medidos" }): string[] {
  if (d.opuestos && d.medidas.length === 1) return [`${d.angulos.map(nombreAngulo).join("=")}=${escritoLatex(d.medidas[0])}`];
  return d.angulos.map((a, i) => `${conNombre(d.nombres[i], nombreAngulo(a)).replace(":\\ ", "=")}=${escritoLatex(d.medidas[i])}`);
}
const circulo = (centro: string | null): string => `\\odot${centro ? ` ${centro}` : ""}`;

/** Los datos de una figura, uno a uno: `a = 5`, `C = 60°`, `AB = 6`. */
export function datosALatex(d: Declaracion & { readonly tipo: "triangulo" | "regular" | "cuadrilatero" }): string[] {
  if (d.tipo === "regular") return [`${({ lado: "l", radio: "R", apotema: "a_p" } as const)[d.dato.clase]}=${expr(d.dato.texto)}`];
  const v = d.vertices, nombre = (clase: string, k: number): string => clase === "angulo" ? v[k] : d.tipo === "triangulo" ? v[k].toLowerCase()
    : clase === "altura" ? "h" : clase === "diagonal" ? v[k] + v[k + 2] : v[k] + v[(k + 1) % 4];
  return d.datos.map(({ clase, k, texto }) => {
    return `${nombre(clase, k)}=${clase === "angulo" ? enGrados(texto) : expr(texto)}`;
  });
}

/** Con qué se transforma: `\\vec{v}=(3, 1)`, `O, 90°`, `k=2`. */
export function datoTransformacionALatex(con: DatoTransformacion): string {
  switch (con.clase) {
    case "traslacion": return `\\vec{v}=${"par" in con.vector ? `\\left(${con.vector.par.map(expr).join(",\\ ")}\\right)` : `\\overrightarrow{${con.vector.puntos.join("")}}`}`;
    case "giro": return `${con.centro},\\ ${enGrados(con.grados)}`;
    case "axial": return "coordenado" in con.eje ? con.eje.coordenado === "x" ? "y=0" : "x=0" : recta(con.eje);
    case "central": return con.centro;
    case "homotecia": return `${con.centro},\\ k=${expr(con.razon)}`;
  }
}

export function declaracionALatex(d: Declaracion): string {
  switch (d.tipo) {
    case "punto": return `${d.nombre}=\\left(${d.coordenadas.map(expr).join(",\\ ")}\\right)`;
    case "medio": return `${sobre(d.de[0] + d.nombre)}\\cong ${sobre(d.nombre + d.de[1])}`;
    case "interseccion": return `${d.nombre}=${recta(d.de[0])}\\cap ${recta(d.de[1])}`;
    case "segmento": return conNombre(d.nombre, sobre(d.de.join("")));
    case "recta": return conNombre(d.nombre, `\\overleftrightarrow{${d.de.join("")}}`);
    case "semirrecta": return conNombre(d.nombre, `\\overrightarrow{${d.de.join("")}}`);
    case "paralela": case "perpendicular": {
      const r = d.nombre ?? "\\ell";
      return `${d.por}\\in ${r},\\ ${r}${d.tipo === "paralela" ? "\\parallel" : "\\perp"} ${recta(d.a)}`;
    }
    case "poligono": return `${d.vertices.length === 3 ? "\\triangle " : ""}${d.vertices.join("")}`;
    case "circulo": return `\\odot ${d.centro},\\ ${"radio" in d.medida ? `r=${expr(d.medida.radio)}`
      : "diametro" in d.medida ? `d=${expr(d.medida.diametro)}` : `r=${sobre(d.centro + d.medida.por)}`}`;
    case "corona": return `${circulo(d.centro)},\\ r=${expr(d.radios[0])},\\ R=${expr(d.radios[1])}`;
    case "enCirculo": return `${d.nombre}${d.circulo ? `\\in ${circulo(d.circulo)},` : ":"}\\ ${enGrados(d.grados)}`;
    case "arco": return "grados" in d.entre ? d.entre.grados.map(enGrados).join("\\to ")
      : d.clase === "arco" ? arcoLatex(d.entre.puntos.join("")) : d.entre.puntos.join("");
    case "cuerda": return d.de ? sobre(d.de.join("")) : "d";
    case "radioCirculo": return d.hasta ? sobre((d.circulo ?? "") + d.hasta) : "r";
    case "tangente": return d.nombre ?? (d.toques.length ? d.toques.map((q) => sobre(d.por + q)).join(",\\ ") : d.por);
    case "corte": return `${d.puntos.join(",\\,")}\\in ${d.de.map((c) => "circulo" in c ? circulo(c.circulo) : recta(c)).join("\\cap ")}`;
    case "triangulo": return `\\triangle ${d.vertices.join("")}`;
    case "cuadrilatero": return d.vertices.join("");
    case "regular": return d.vertices?.join("") ?? "";
    case "angulos": return "\\angle";
    case "centro": return d.nombre;
    case "circuloNotable": return "\\odot";
    case "transformacion": return "circulo" in d.objeto ? `${circulo(d.objeto.circulo)}\\to ${circulo(d.imagen[0])}` : `${objetoDe(d).join("")}\\to ${d.imagen.join("")}`;
    case "comparar": return d.figuras.slice(1).map((v) => relacionLatex(d.figuras[0], v, d.pide)).join(",\\ ");
    case "medidos": return medidosALatex(d).join(",\\ ");
    case "derivado": case "transportador": return nombreAngulo(d.de);
    case "tales": return `${sobre(d.nombres.join(""))}${d.figura ? `\\parallel ${sobre(d.figura[1] + d.figura[2])}` : ""}`;
    case "division": return `\\frac{${d.de[0]}${d.nombre}}{${d.nombre}${d.de[1]}}=\\frac{${expr(d.partes[0])}}{${expr(d.partes[1])}}`;
    case "mediatriz": return conNombre(d.nombre, sobre(d.de.join("")));
    case "lineas": return d.nombre ? sobre(d.desde! + d.nombre) : simboloLinea(d.linea, d.desde);
    case "angulo": return conNombre(d.nombre, `\\angle ${d.vertices.join("")}`);
  }
}
