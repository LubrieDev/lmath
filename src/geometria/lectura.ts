import { separarEstilosLinea } from "../engine/parsing/estiloLinea";
import type {
  Centro, CirculoNotable, ClaseAngulo, ClaseArco, ClaseCuadrilatero, ClaseDatoRegular, Criterio, Dato, DatoCuadrilatero, DatoTransformacion, Declaracion, DerivadoAngulo, ErrorGeo, LineaFigura, RefCurva, RefRecta, Relacion, Trio, Vertices,
} from "./contratos";
import { noTras } from "../algebra/patronAislado";

const PUNTO = "[A-Z](?:_\\{\\w+\\}|_\\w|\\d+)?'*";
const NOMBRES = new RegExp(PUNTO, "g");
const SOLO_PUNTOS = new RegExp(`^(?:${PUNTO}\\s*)+$`);
const NOMBRE_RECTA = /^[a-z](?:_\{\w+\}|_\w|\d+)?'*$/;
const NOMBRE_ANGULO = /^(?:\\[a-zA-Z]+|[a-zα-ω])(?:_\{\w+\}|_\w|\d+)?'*$/;
const ORDEN = /^\s*([a-z]+)(?:\s+|(?=:)|$)(.*)$/;
const COORDENADAS = new RegExp(`^\\s*(${PUNTO})\\s*=?\\s*(?:\\\\left)?\\((.*?)(?:\\\\right)?\\)\\s*$`);
const NOTABLE = /^\s*(circumcent(?:er|re)|incent(?:er|re)|excent(?:er|re)|centroid|orthocenter|orthocentre|circumcircle|incircle|excircle|nine[- ]point circle|euler line|altitudes?|medians?|(?:angle )?bisectors?|perpendicular bisectors?|midsegments?|center|centre|apothems?|radius|radii|diagonals|heights?|(?:interior |exterior |central )?angles|central angle)(?![a-zA-Z])\s*(.*)$/i;
const CENTROS: Readonly<Record<string, Centro>> = {
  circumcenter: "circuncentro", incenter: "incentro", excenter: "exincentro", centroid: "baricentro", orthocenter: "ortocentro", center: "centro",
};
const CIRCULOS: Readonly<Record<string, CirculoNotable>> = {
  circumcircle: "circunscrito", incircle: "inscrito", excircle: "exinscrito", "nine-point circle": "nuevePuntos",
};
const LINEAS: Readonly<Record<string, LineaFigura>> = {
  altitude: "altura", median: "mediana", bisector: "bisectriz", "perpendicular bisector": "mediatriz", midsegment: "paralelaMedia", "euler line": "euler",
  height: "altura", apothem: "apotema", radius: "radio", diagonal: "diagonal",
};
const ANGULOS: Readonly<Record<string, ClaseAngulo>> = {
  angles: "interior", "interior angles": "interior", "exterior angles": "exterior", "central angle": "central", "central angles": "central",
};
const CUADRILATEROS: Readonly<Record<string, ClaseCuadrilatero>> = {
  square: "cuadrado", rectangle: "rectangulo", rhombus: "rombo", parallelogram: "paralelogramo", trapezoid: "trapecio", trapezium: "trapecio", kite: "cometa",
};
const REGULARES: Readonly<Record<string, number>> = {
  pentagon: 5, hexagon: 6, heptagon: 7, octagon: 8, nonagon: 9, decagon: 10, hendecagon: 11, dodecagon: 12,
};
const ARCOS: Readonly<Record<string, ClaseArco>> = { arc: "arco", sector: "sector", segment: "segmento" };
const DERIVADOS: Readonly<Record<string, DerivadoAngulo>> = { complement: "complemento", supplement: "suplemento", conjugate: "conjugado", reflex: "conjugado", opposite: "opuesto" };
const PUNTOS_DERIVADO: Readonly<Record<DerivadoAngulo, number>> = { complemento: 1, suplemento: 1, conjugado: 0, opuesto: 2 };
const CRITERIOS: Readonly<Record<string, Criterio>> = { SSS: "LLL", SAS: "LAL", ASA: "ALA", AAS: "AAL", SAA: "AAL", LAA: "AAL", HL: "HC", RHS: "HC", AA: "AA", LLL: "LLL", LAL: "LAL", ALA: "ALA", AAL: "AAL", HC: "HC" };
const DATO_REGULAR = /^(side|radius|apothem)\s*=\s*(.+)$/i;
const RADIO = /^(r|radius|d|diameter)\s*=\s*(.+)$/;

export interface OpcionesGeo { readonly ejes: boolean; readonly rejilla: boolean }

/** `_geo(axes; grid)`; `null` si hay algo que no se entiende. */
export function leerOpcionesGeo(cabecera: string | null): OpcionesGeo | null {
  const sufijo = (cabecera ?? "").replace(/^_geo/, "").trim();
  if (!sufijo) return { ejes: false, rejilla: false };
  const m = /^\(([^()]*)\)$/.exec(sufijo);
  if (!m) return null;
  const palabras = m[1].split(/[;,]/).map((p) => p.trim().toLowerCase()).filter(Boolean);
  if (palabras.some((p) => p !== "axes" && p !== "grid")) return null;
  return { ejes: palabras.includes("axes"), rejilla: palabras.includes("grid") };
}

function partirPuntos(texto: string, cuantos?: number): string[] | null {
  const s = texto.trim();
  if (!SOLO_PUNTOS.test(s)) return null;
  const nombres = s.match(NOMBRES) ?? [];
  return cuantos !== undefined && nombres.length !== cuantos ? null : nombres;
}

function leerRecta(texto: string): RefRecta | null {
  const s = texto.trim();
  if (NOMBRE_RECTA.test(s)) return { nombre: s };
  const p = partirPuntos(s, 2);
  return p && { puntos: [p[0], p[1]] };
}

const leerCurva = (texto: string): RefCurva | null => {
  const p = partirPuntos(texto, 1);
  return p ? { circulo: p[0] } : leerRecta(texto);
};

/** Parte el par por la coma que no está dentro de ningún grupo. */
function partirPar(texto: string): readonly [string, string] | null {
  const partes: string[] = [];
  let prof = 0, desde = 0;
  for (let i = 0; i <= texto.length; i++) {
    const c = texto[i];
    if (c !== undefined && "([{".includes(c)) prof++;
    else if (c !== undefined && ")]}".includes(c)) prof--;
    else if (c === undefined || (c === "," && prof === 0)) { partes.push(texto.slice(desde, i).trim()); desde = i + 1; }
  }
  return partes.length === 2 && partes.every(Boolean) ? [partes[0], partes[1]] : null;
}

const comoTrio = (p: readonly string[] | null): Trio | null => p && p.length === 3 && new Set(p).size === 3 ? [p[0], p[1], p[2]] : null;

/** `a = 5, b = 6, C = 60°`: minúscula, el lado opuesto; mayúscula, el ángulo; dos vértices, el lado que unen. */
function leerDatos(texto: string, v: Trio): { datos: readonly Dato[]; segunda: boolean } | null {
  const partes = texto.split(",").map((p) => p.trim()), segunda = partes[partes.length - 1] === "second";
  if (segunda) partes.pop();
  const datos: Dato[] = [];
  for (const parte of partes) {
    const m = /^(?:\\angle\s*|∠\s*)?([^=]+?)\s*=\s*(.+)$/.exec(parte);
    if (!m) return null;
    const angulo = v.indexOf(m[1]), lado = v.findIndex((n) => n.toLowerCase() === m[1]), extremos = partirPuntos(m[1], 2);
    const opuesto = extremos && extremos[0] !== extremos[1] && extremos.every((e) => v.includes(e)) ? v.findIndex((n) => !extremos.includes(n)) : -1;
    const k = angulo >= 0 ? angulo : lado >= 0 ? lado : opuesto, clase = angulo >= 0 ? "angulo" : "lado";
    if (k < 0 || datos.some((d) => d.k === k && d.clase === clase)) return null;
    datos.push({ clase, k: k as 0 | 1 | 2, texto: m[2] });
  }
  return datos.length ? { datos, segunda } : null;
}

/** `AB = 6, B = 60°, AC = 5`: `a` es el lado `AB`, `b` el `BC`… y `side` y `height` valen por su nombre. */
function leerDatosCuadrilatero(texto: string, v: Vertices): readonly DatoCuadrilatero[] | null {
  const datos: DatoCuadrilatero[] = [];
  for (const parte of texto.split(",")) {
    const m = /^(?:\\angle\s*|∠\s*)?([^=]+?)\s*=\s*(.+)$/.exec(parte.trim());
    if (!m) return null;
    const angulo = v.indexOf(m[1]), letra = v.findIndex((n) => n.toLowerCase() === m[1]), par = partirPuntos(m[1], 2)?.map((n) => v.indexOf(n));
    const salto = par && par.every((i) => i >= 0) ? (par[1] - par[0] + 4) % 4 : 0;
    const [clase, k]: readonly [DatoCuadrilatero["clase"], number] = m[1] === "side" ? ["lado", 0] : m[1] === "height" ? ["altura", 0]
      : angulo >= 0 ? ["angulo", angulo] : letra >= 0 ? ["lado", letra]
      : salto === 2 ? ["diagonal", par![0] % 2] : salto ? ["lado", salto === 1 ? par![0] : par![1]] : ["lado", -1];
    if (k < 0 || datos.some((d) => d.clase === clase && d.k === k)) return null;
    datos.push({ clase, k, texto: m[2] });
  }
  return datos;
}

const comoVertices = (p: readonly string[] | null, minimo = 3): Vertices | null => p && p.length >= minimo && new Set(p).size === p.length ? p : null;

/** `polygon 6: side = 4`, `polygon ABCDEF: radius = 3`, `hexagon: apothem = 2`. */
function leerRegular(antes: string, tras: string, lados: number | null): SinComun<Declaracion> | null {
  const m = DATO_REGULAR.exec(tras), vertices = comoVertices(partirPuntos(antes));
  if (!m || (antes && !vertices && lados !== null) || (vertices && lados !== null && vertices.length !== lados)) return null;
  const cuantos = vertices ? null : lados !== null ? String(lados) : antes;
  if (cuantos === "") return null;
  const clase = ({ side: "lado", radius: "radio", apothem: "apotema" } as const satisfies Record<string, ClaseDatoRegular>)[m[1].toLowerCase() as "side"];
  return { tipo: "regular", vertices, lados: cuantos, dato: { clase, texto: m[2] } };
}

/** Centros, círculos, líneas y ángulos de una figura. Sin `: ABC` valen para la única que haya. */
function leerNotable(orden: string, resto: string): SinComun<Declaracion> | null {
  const palabra = orden.toLowerCase().replace("centre", "center").replace("nine point", "nine-point").replace(/^angle /, "").replace(/^radii$/, "radiuss");
  const corte = resto.indexOf(":"), antes = (corte < 0 ? resto : resto.slice(0, corte)).trim(), tras = corte < 0 ? null : resto.slice(corte + 1).trim();
  const cual = (s: string): Vertices | null => comoVertices(partirPuntos(s));
  if (palabra === "angles" && antes && tras) return leerAbanico(antes, tras);
  if (ANGULOS[palabra]) {
    const escrito = tras ?? antes, figura = escrito ? cual(escrito) : null;
    return (escrito && !figura) || (tras !== null && antes) ? null : { tipo: "angulos", clase: ANGULOS[palabra], figura, ...(palabra === "central angle" ? { una: true } : {}) };
  }
  const centro = CENTROS[palabra], clase = CIRCULOS[palabra];
  if (centro) {
    const nombre = partirPuntos(antes, 1);
    if (!nombre) return null;
    const partes = tras === null ? [] : tras.split(","), exin = centro === "exincentro";
    const opuesto = exin ? partirPuntos(partes.shift() ?? "", 1) : null, figura = partes.length ? cual(partes[0]) : null;
    if (partes.length > 1 || (partes.length === 1 && !figura) || (exin && !opuesto)) return null;
    return { tipo: "centro", centro, nombre: nombre[0], opuesto: opuesto?.[0] ?? null, figura };
  }
  const suelta = palabra === "apothem" || palabra === "radius" || (palabra === "height" && (!antes || (partirPuntos(antes)?.length ?? 0) > 2));
  if (clase === "exinscrito" || (!clase && !suelta && (!palabra.endsWith("s") || palabra.endsWith("ius")) && palabra !== "euler line" && palabra !== "perpendicular bisector")) {
    const puntos = partirPuntos(antes), figura = tras === null ? null : cual(tras);
    if (!puntos || (tras !== null && !figura)) return null;
    if (clase) return puntos.length === 1 ? { tipo: "circuloNotable", clase, opuesto: puntos[0], figura } : null;
    const linea = LINEAS[palabra], conPie = puntos.length === 2 && linea !== "paralelaMedia" && puntos[0] !== puntos[1];
    return puntos.length === 1 || conPie ? { tipo: "lineas", linea, desde: puntos[0], nombre: puntos[1] ?? null, figura } : null;
  }
  if (palabra === "perpendicular bisector") {
    const de = partirPuntos(tras ?? antes, 2);
    if (!de || de[0] === de[1] || (tras !== null && !NOMBRE_RECTA.test(antes))) return null;
    return { tipo: "mediatriz", nombre: tras === null ? null : antes, de: [de[0], de[1]] };
  }
  if (palabra === "radius" || palabra === "radiuss") {
    const puntos = partirPuntos(antes), circulo = tras ? partirPuntos(tras, 1) : null;
    if (puntos && puntos.length < 3 && (tras === null || circulo)) return { tipo: "radioCirculo", hasta: puntos[puntos.length - 1], circulo: circulo?.[0] ?? (puntos.length === 2 ? puntos[0] : null) };
    if (!antes && circulo) return { tipo: "radioCirculo", hasta: null, circulo: circulo[0] };
  }
  const escrito = tras ?? antes, figura = escrito ? cual(escrito) : null;
  if ((escrito && !figura) || (tras !== null && antes)) return null;
  if (clase) return { tipo: "circuloNotable", clase, opuesto: null, figura };
  return { tipo: "lineas", linea: LINEAS[suelta ? palabra : palabra.replace(/s$/, "")], desde: null, nombre: null, figura, ...(suelta ? { una: true } : {}) };
}

/** `arc AB`, `arc ACB: O`, `sector O: 0°, 60°`. */
function leerArco(clase: ClaseArco, antes: string | null, tras: string): SinComun<Declaracion> | null {
  const escritos = partirPuntos(antes ?? tras), par = antes === null ? null : partirPar(tras);
  if (par) return !antes || escritos?.length === 1 ? { tipo: "arco", clase, circulo: escritos?.[0] ?? null, entre: { grados: par } } : null;
  const circulo = antes === null ? null : partirPuntos(tras, 1), puntos = comoVertices(escritos, 2);
  return puntos && puntos.length <= 3 && (antes === null || circulo) ? { tipo: "arco", clase, circulo: circulo?.[0] ?? null, entre: { puntos } } : null;
}

/** Los lados pueden coincidir: un ángulo de 360°. */
const comoAngulo = (texto: string): Trio | null => { const p = partirPuntos(texto.replace(/^(?:\\angle(?![a-zA-Z])|∠)/, ""), 3); return p && p[0] !== p[1] && p[1] !== p[2] ? [p[0], p[1], p[2]] : null; };

function leerMedidos(nombres: readonly (string | null)[], angulos: readonly (Trio | null)[], escrito: string, opuestos = false): SinComun<Declaracion> | null {
  const corte = escrito.lastIndexOf("="), suma = corte < 0 ? null : escrito.slice(corte + 1).trim(), medidas = (corte < 0 ? escrito : escrito.slice(0, corte)).split(",").map((m) => m.trim());
  const todas = opuestos && medidas.length === 1 ? [medidas[0], medidas[0]] : medidas;
  if (suma === "" || todas.length !== angulos.length || !todas.every((m) => m && !m.includes("=")) || !angulos.every((a): a is Trio => a !== null)) return null;
  return { tipo: "medidos", nombres, angulos, medidas: todas, suma, opuestos, nuevos: [...new Set(angulos.flat())] };
}

/** `angles AOB, BOC: 2x, 3x = 90°`. */
function leerAbanico(antes: string, tras: string, opuestos = false): SinComun<Declaracion> | null {
  const angulos = antes.split(",").map(comoAngulo);
  if (opuestos && (angulos.length !== 2 || angulos[0]?.[1] !== angulos[1]?.[1] || new Set(angulos.flat()).size !== 5)) return null;
  return leerMedidos(angulos.map(() => null), angulos, tras, opuestos);
}

/** `ABC`, `\theta: ABC`, y con su medida: `AOB: 60°`, `AOB = 60°`, `\theta: AOB = 60°`. */
function leerAngulo(antes: string | null, tras: string): SinComun<Declaracion> | null {
  const nombre = antes !== null && NOMBRE_ANGULO.test(antes) ? antes : null, medido = antes !== null && !nombre ? comoAngulo(antes) : null;
  if (medido) return leerMedidos([null], [medido], tras);
  if (antes !== null && !nombre) return null;
  const corte = tras.indexOf("="), v = comoAngulo(corte < 0 ? tras : tras.slice(0, corte));
  if (corte >= 0) return v && leerMedidos([nombre], [v], tras.slice(corte + 1).trim());
  return v && v[0] !== v[2] ? { tipo: "angulo", nombre, vertices: v } : null;
}

/** `ABC`, `circle O` o `ABC to DEF`. */
function leerTransformacion(orden: string, antes: string, tras: string): SinComun<Declaracion> | null {
  const [escrito, nombrado, ...resto] = antes.split(/\s+to\s+/), redondo = /^circle(?![a-zA-Z])\s*(.*)$/.exec(escrito);
  const puntos = comoVertices(partirPuntos(redondo ? redondo[1] : escrito.replace(/^(?:triangle|polygon|quadrilateral|segment|point)\s+/, "")), 1);
  const nombres = nombrado === undefined ? null : comoVertices(partirPuntos(nombrado), 1), con = leerDatoTransformacion(orden, tras);
  if (!puntos || !con || resto.length || (redondo && puntos.length > 1) || (nombrado !== undefined && nombres?.length !== puntos.length)) return null;
  return {
    tipo: "transformacion", objeto: redondo ? { circulo: puntos[0] } : { puntos }, con, imagen: nombres ?? puntos.map((n) => `${n}'`), automatica: !nombres,
  };
}

function leerDatoTransformacion(orden: string, tras: string): DatoTransformacion | null {
  const par = partirPar(tras), centro = par && partirPuntos(par[0], 1);
  switch (orden) {
    case "translate": {
      const m = /^(?:\\left)?\((.*?)(?:\\right)?\)$/.exec(tras), componentes = m && partirPar(m[1]), puntos = partirPuntos(tras, 2);
      return componentes ? { clase: "traslacion", vector: { par: componentes } } : puntos && puntos[0] !== puntos[1] ? { clase: "traslacion", vector: { puntos: [puntos[0], puntos[1]] } } : null;
    }
    case "rotate": return par && centro && { clase: "giro", centro: centro[0], grados: par[1] };
    case "dilate": return par && centro && { clase: "homotecia", centro: centro[0], razon: par[1].replace(/^k\s*=\s*/, "") };
    default: {
      const coordenado = /^([xy])(?:[- ]axis)?$/.exec(tras), solo = partirPuntos(tras, 1);
      if (coordenado) return { clase: "axial", eje: { coordenado: coordenado[1] as "x" | "y" } };
      const eje = solo ? null : leerRecta(tras);
      return solo ? { clase: "central", centro: solo[0] } : eje && { clase: "axial", eje };
    }
  }
}

/** `ABC, DEF` las compara, y con `: SAS` por ese criterio; `ABC to DEF` crea la segunda, con su razón o uno de sus lados si es semejante. */
function leerComparacion(pide: Relacion, antes: string | null, tras: string): SinComun<Declaracion> | null {
  const texto = (antes ?? tras).replace(noTras(/[a-zA-Z\\]/, /(?:\\triangle\s*|triangles?\s+)/g, "\\"), ""), crea = /\s+to\s+/.test(texto);
  const partes = texto.split(/\s+to\s+|\s+and\s+|,|~|≅|\\sim(?![a-zA-Z])|\\cong(?![a-zA-Z])/).map((s) => comoVertices(partirPuntos(s)));
  if (partes.length < 2 || (crea && partes.length > 2) || !partes.every((p): p is Vertices => p !== null && p.length === partes[0]?.length)) return null;
  const [a, b] = partes, criterio = antes === null ? null : CRITERIOS[tras.trim().toUpperCase()] ?? null;
  if (partes.some((p, i) => partes.some((q, j) => j < i && p.every((n) => q.includes(n))))) return null;
  if (!crea) return antes === null || (criterio && a.length === 3) ? { tipo: "comparar", pide, figuras: partes, criterio, crea: null } : null;
  if (a.some((n) => b.includes(n)) || (pide === "congruentes") !== (antes === null)) return null;
  if (antes === null) return { tipo: "comparar", pide, figuras: [a, b], criterio: null, crea: { razon: "1" } };
  const m = /^([^=]+?)\s*=\s*(.+)$/.exec(tras), lado = m && partirPuntos(m[1], 2);
  if (!m || (m[1] !== "k" && !(lado && lado[0] !== lado[1] && lado.every((n) => b.includes(n))))) return null;
  return { tipo: "comparar", pide, figuras: [a, b], criterio: null, crea: m[1] === "k" ? { razon: m[2] } : { lado: [lado![0], lado![1]], mide: m[2] } };
}

type SinComun<T> = T extends unknown ? Omit<T, "fila" | "escrita" | "estilo"> : never;

function leerOrden(orden: string, resto: string): SinComun<Declaracion> | null {
  const corte = resto.indexOf(":");
  const antes = corte < 0 ? null : resto.slice(0, corte).trim(), tras = resto.slice(corte + 1).trim();
  const dos = (s: string): readonly [string, string] | null => { const p = partirPuntos(s, 2); return p && [p[0], p[1]]; };
  switch (orden) {
    case "midpoint": {
      const nombre = antes === null ? null : partirPuntos(antes, 1), de = dos(tras.replace(",", " "));
      return nombre && de && { tipo: "medio", nombre: nombre[0], de };
    }
    case "intersection": {
      const curvas = tras.split(",").map(leerCurva), puntos = antes === null ? null : comoVertices(partirPuntos(antes), 1);
      if (puntos && puntos.length <= 2 && curvas.length === 2 && curvas[0] && curvas[1] && curvas.some((c) => c && "circulo" in c))
        return { tipo: "corte", puntos, de: [curvas[0], curvas[1]] };
      const nombre = antes === null ? null : partirPuntos(antes, 1), partes = tras.split(",").map(leerRecta);
      return nombre && partes.length === 2 && partes[0] && partes[1]
        ? { tipo: "interseccion", nombre: nombre[0], de: [partes[0], partes[1]] } : null;
    }
    case "segment": case "line": case "ray": {
      const de = dos(tras);
      if (!de || de[0] === de[1] || (antes !== null && !NOMBRE_RECTA.test(antes))) return null;
      return { tipo: orden === "segment" ? "segmento" : orden === "line" ? "recta" : "semirrecta", nombre: antes, de };
    }
    case "parallel": case "perpendicular": {
      const tipo = orden === "parallel" ? "paralela" : "perpendicular";
      const punto = antes === null ? null : partirPuntos(antes, 1);
      const partes = punto ? [antes!, tras] : tras.split(",");
      if (partes.length !== 2 || (antes !== null && !punto && !NOMBRE_RECTA.test(antes))) return null;
      const por = partirPuntos(partes[0], 1), a = leerRecta(partes[1]);
      return por && a && { tipo, nombre: punto ? null : antes, por: por[0], a };
    }
    case "diagonal": {
      const de = antes === null ? dos(tras) : null;
      return de && de[0] !== de[1] ? { tipo: "segmento", nombre: null, de } : null;
    }
    case "triangle": case "polygon": {
      if (antes !== null && orden === "polygon") return leerRegular(antes, tras, null);
      if (antes !== null) {
        const v = comoTrio(partirPuntos(antes, 3)), leido = v && leerDatos(tras, v);
        return leido && { tipo: "triangulo", vertices: v, ...leido };
      }
      const vertices = partirPuntos(tras, orden === "triangle" ? 3 : undefined);
      return vertices && vertices.length >= 3 && new Set(vertices).size === vertices.length ? { tipo: "poligono", vertices } : null;
    }
    case "circle": {
      const centro = antes === null ? null : partirPuntos(antes, 1), m = RADIO.exec(tras), por = partirPuntos(tras, 1);
      if (!centro) return null;
      if (m) return { tipo: "circulo", centro: centro[0], medida: m[1].startsWith("r") ? { radio: m[2] } : { diametro: m[2] } };
      return por && por[0] !== centro[0] ? { tipo: "circulo", centro: centro[0], medida: { por: por[0] } } : null;
    }
    case "point": {
      const nombre = antes === null ? null : partirPuntos(antes, 1), par = partirPar(tras), circulo = par && partirPuntos(par[0], 1);
      if (!nombre || !tras || (par ? !circulo : partirPuntos(tras) || tras.includes(","))) return null;
      return { tipo: "enCirculo", nombre: nombre[0], circulo: circulo?.[0] ?? null, grados: par ? par[1] : tras };
    }
    case "arc": case "sector": return leerArco(ARCOS[orden], antes, tras);
    case "circular": {
      const m = /^segment(?![a-zA-Z])\s*/.exec(antes ?? tras);
      return m && (antes === null ? leerArco("segmento", null, tras.slice(m[0].length)) : leerArco("segmento", antes.slice(m[0].length), tras));
    }
    case "chord": case "diameter": {
      const de = dos(antes ?? tras), circulo = antes === null ? null : partirPuntos(tras, 1), suelto = orden === "diameter" && !(antes ?? tras);
      if ((!de && !suelto) || (de && de[0] === de[1]) || (antes !== null && !circulo)) return null;
      return { tipo: "cuerda", diametro: orden === "diameter", de, circulo: circulo?.[0] ?? null };
    }
    case "tangent": case "tangents": {
      const nombre = antes !== null && NOMBRE_RECTA.test(antes) ? antes : null, partes = tras.split(",").map((s) => s.trim());
      const puntos = comoVertices(partirPuntos(nombre ? partes[0] : antes ?? tras), 1), escrito = nombre ? partes[1] : antes === null ? undefined : tras;
      const circulo = escrito === undefined ? null : partirPuntos(escrito, 1);
      if (!puntos || puntos.length > 3 || (escrito !== undefined && !circulo) || (nombre && partes.length > 2)) return null;
      return { tipo: "tangente", nombre, por: puntos[0], toques: puntos.slice(1), circulo: circulo?.[0] ?? null };
    }
    case "annulus": case "ring": {
      const centro = antes === null ? null : partirPuntos(antes, 1), radios = partirPar(tras)?.map((s) => s.replace(/^[rR]\s*=\s*/, ""));
      return centro && radios ? { tipo: "corona", centro: centro[0], radios: [radios[0], radios[1]] } : null;
    }
    case "inscribed": {
      const m = /^angle(?![a-zA-Z])\s*/.exec(resto);
      return m && leerOrden("angle", resto.slice(m[0].length));
    }
    case "angle": {
      return leerAngulo(antes, tras);
    }
    case "vertical": {
      const m = /^angles(?![a-zA-Z])\s*/.exec(resto);
      return m && antes !== null ? leerAbanico(antes.slice(m[0].length), tras, true) : null;
    }
    case "complement": case "supplement": case "conjugate": case "reflex": case "opposite": {
      const clase = DERIVADOS[orden], sinPalabra = (s: string): string => s.replace(/^(?:angles?|to|of)(?![a-zA-Z])\s*/, ""), de = comoTrio(comoAngulo(sinPalabra(tras)));
      const puntos = antes ? comoVertices(partirPuntos(sinPalabra(antes), PUNTOS_DERIVADO[clase]), 1) : [];
      return de && puntos ? { tipo: "derivado", clase, puntos, de } : null;
    }
    case "protractor": {
      const de = antes ? null : comoTrio(comoAngulo(tras));
      return de && { tipo: "transportador", de };
    }
    case "congruent": case "similar": return leerComparacion(orden === "congruent" ? "congruentes" : "semejantes", antes, tras);
    case "thales": {
      const nombres = antes === null ? null : dos(antes), partes = tras.split(",").map((s) => s.trim()), figura = partes.length === 2 ? comoTrio(partirPuntos(partes[0], 3)) : null;
      if (!nombres || nombres[0] === nombres[1] || partes.length > 2 || (partes.length === 2 && !figura) || !partes[partes.length - 1]) return null;
      return { tipo: "tales", nombres, razon: partes[partes.length - 1], figura };
    }
    case "divide": {
      const nombre = antes === null ? null : partirPuntos(antes, 1), par = partirPar(tras), de = par && dos(par[0]), partes = par?.[1].split(":").map((s) => s.trim());
      return nombre && de && de[0] !== de[1] && partes?.length === 2 && partes.every(Boolean) ? { tipo: "division", nombre: nombre[0], de, partes: [partes[0], partes[1]] } : null;
    }
    case "translate": case "rotate": case "reflect": case "dilate": return antes === null ? null : leerTransformacion(orden, antes, tras);
    case "quadrilateral": {
      const vertices = antes === null ? comoVertices(partirPuntos(tras, 4)) : null;
      return vertices && { tipo: "poligono", vertices };
    }
    default: {
      if (REGULARES[orden]) {
        if (antes !== null) return leerRegular(antes, tras, REGULARES[orden]);
        const vertices = comoVertices(partirPuntos(tras, REGULARES[orden]));
        return vertices ? { tipo: "poligono", vertices } : leerRegular("", tras, REGULARES[orden]);
      }
      const clase = CUADRILATEROS[orden], vertices = clase ? comoVertices(partirPuntos(antes ?? tras, 4)) : null;
      const datos = vertices && (antes === null ? [] : leerDatosCuadrilatero(tras, vertices));
      return vertices && datos && { tipo: "cuadrilatero", clase, vertices, datos };
    }
  }
}

/** Lo que declara una línea; `null` si no se entiende o está vacía. */
export function leerLinea(linea: string, fila = 0): Declaracion | null {
  const { source: limpia, estilos } = separarEstilosLinea(linea);
  const punto = COORDENADAS.exec(limpia), par = punto && partirPar(punto[2]);
  const notable = punto ? null : NOTABLE.exec(limpia), orden = punto || notable ? null : ORDEN.exec(limpia);
  const leida: SinComun<Declaracion> | null = punto ? par && { tipo: "punto", nombre: punto[1], coordenadas: par }
    : notable ? leerNotable(notable[1], notable[2]) : orden && leerOrden(orden[1], orden[2]);
  return leida && { fila, escrita: limpia.trim(), estilo: estilos[0] ?? null, ...leida };
}

/** Los nombres que estrena una línea. El pie de una altura o una mediana puede estar ya declarado aparte. */
export const estrena = (d: Declaracion): readonly string[] =>
  d.tipo === "transformacion" ? d.imagen : d.tipo === "medidos" ? d.nuevos : d.tipo === "derivado" ? d.puntos : d.tipo === "comparar" ? d.crea ? d.figuras[1] : [] : d.tipo === "tales" ? d.nombres : d.tipo === "corte" ? d.puntos : d.tipo === "tangente" ? [...d.toques, ...(d.nombre ? [d.nombre] : [])]
    : d.tipo === "triangulo" || (d.tipo === "cuadrilatero" && d.datos.length > 0) ? d.vertices : d.tipo === "regular" ? d.vertices ?? [] : "nombre" in d && d.nombre && d.tipo !== "lineas" ? [d.nombre] : [];

/** La segunda imagen de un mismo punto lleva una prima más. */
function conPrimasLibres(d: Declaracion, vistos: ReadonlySet<string>): Declaracion {
  if (d.tipo !== "transformacion" || !d.automatica) return d;
  let imagen = d.imagen;
  while (imagen.some((n) => vistos.has(n))) imagen = imagen.map((n) => `${n}'`);
  return imagen === d.imagen ? d : { ...d, imagen };
}

/** Un ángulo dado por su medida solo coloca los puntos que no salen de otra línea, y a un complemento sin letra se le busca una. */
function completarAngulos(ds: readonly (Declaracion | null)[]): (Declaracion | null)[] {
  const deAngulos = (d: Declaracion): boolean => d.tipo === "medidos" || d.tipo === "derivado";
  if (!ds.some((d) => d && deAngulos(d))) return [...ds];
  const escritos = new Set(ds.flatMap((d) => d ? [...(d.escrita.match(NOMBRES) ?? []), ...estrena(d)] : []));
  const puestos = new Set(ds.flatMap((d) => !d || d.tipo === "medidos" ? [] : [...estrena(d), ...(d.tipo === "circulo" || d.tipo === "corona" ? [d.centro] : d.tipo === "cuerda" && d.diametro && d.de ? d.de : [])]));
  return ds.map((d) => {
    if (d?.tipo === "medidos") {
      const nuevos = d.nuevos.filter((n) => !puestos.has(n));
      nuevos.forEach((n) => puestos.add(n));
      return { ...d, nuevos };
    }
    if (d?.tipo !== "derivado" || d.puntos.length) return d;
    const puntos: string[] = [];
    for (let k = 0; puntos.length < PUNTOS_DERIVADO[d.clase]; k++) {
      const l = String.fromCharCode(65 + (k + 2) % 26) + (k < 26 ? "" : `_${Math.floor(k / 26)}`);
      if (!escritos.has(l)) { puntos.push(l); escritos.add(l); }
    }
    return { ...d, puntos };
  });
}

/** Una declaración por línea, en el orden escrito. Se detiene en la primera que no se entiende. */
export function leerGeo(source: string): { readonly declaraciones: readonly Declaracion[]; readonly error: ErrorGeo | null } {
  const declaraciones: Declaracion[] = [], vistos = new Set<string>();
  const filas = source.split(/\r?\n/), leidas = completarAngulos(filas.map((f, i) => f.trim() ? leerLinea(f, i) : null));
  for (let fila = 0; fila < filas.length; fila++) {
    if (!filas[fila].trim()) continue;
    const leida = leidas[fila], d = leida && conPrimasLibres(leida, vistos);
    if (!d) return { declaraciones, error: { tipo: "ilegible", linea: separarEstilosLinea(filas[fila]).source.trim() } };
    for (const nombre of estrena(d)) {
      if (vistos.has(nombre)) return { declaraciones, error: { tipo: "repetido", nombre } };
      vistos.add(nombre);
    }
    declaraciones.push(d);
  }
  return { declaraciones, error: null };
}

/** El bloque con las coordenadas o los grados nuevos de los puntos movidos, sin tocar nada más de cada línea. */
/** Las mismas declaraciones con cada punto donde está ahora, aunque la nota aún no lo sepa. */
export const conMovidos = (ds: readonly Declaracion[], movidos: ReadonlyMap<string, readonly string[]>): readonly Declaracion[] => ds.map((d) => {
  const nuevo = d.tipo === "punto" || d.tipo === "enCirculo" ? movidos.get(d.nombre) : undefined;
  return !nuevo ? d : d.tipo === "punto" ? { ...d, coordenadas: [nuevo[0], nuevo[1]] } : d.tipo === "enCirculo" ? { ...d, grados: nuevo[0] } : d;
});

export function escribirPuntos(source: string, movidos: ReadonlyMap<string, readonly string[]>): string {
  return source.split("\n").map((linea) => {
    const m = COORDENADAS.exec(separarEstilosLinea(linea).source), nuevo = m && movidos.get(m[1]);
    if (!m) {
      const d = leerLinea(linea), giro = d?.tipo === "enCirculo" ? movidos.get(d.nombre) : undefined;
      if (d?.tipo !== "enCirculo" || !giro) return linea;
      const desde = linea.indexOf(d.grados, linea.indexOf(d.circulo ? "," : ":") + 1);
      return `${linea.slice(0, desde)}${giro[0]}°${linea.slice(desde + d.grados.length)}`;
    }
    if (!nuevo) return linea;
    const desde = linea.indexOf(m[2], linea.indexOf("(") + 1);
    return `${linea.slice(0, desde)}${nuevo.join(", ")}${linea.slice(desde + m[2].length)}`;
  }).join("\n");
}
