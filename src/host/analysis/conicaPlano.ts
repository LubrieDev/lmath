import type { ElementoConica } from "../../engine/parsing/directivas";
import { ELEMENTOS_CONICA } from "../../engine/parsing/directivas";
import type { Marca } from "../../engine/scene/marcas";
import { medidaLatex } from "../../geometria/medidaLatex";
import { por } from "../../geometria/surdo";
import { esDegenerada, perpendicular, type Conica, type ConicaDegenerada, type Par, type RectaConica } from "../../solver/conica";
import { anguloDeGiro, canonicaLatex, generalLatex, pasosConica, puntoLatex, rectaConicaLatex } from "../../solver/desarrolloConica";
import { t } from "../../i18n";
import type { Fila, Seccion } from "../info/secciones";

type Leida = Conica | ConicaDegenerada | null;
const ROL_FOCOS = 1, ROL_ASINTOTAS = 2, ROL_EJES = 3;
const GUIONES = [5, 5], GUIONES_CORTOS = [2, 4];

export function elementosDe(c: Conica): readonly ElementoConica[] {
  return ELEMENTOS_CONICA.filter((e) =>
    e === "center" ? c.clase !== "parabola"
      : e === "asymptotes" ? c.clase === "hiperbola"
        : e === "axes" || c.clase !== "circunferencia");
}

/** Lo pedido con `mark:` que se dibuja en esta cónica. */
export function elementosPedidos(leida: Leida, marcas: ReadonlySet<string>): readonly ElementoConica[] {
  if (!leida || esDegenerada(leida)) return [];
  const suyos = elementosDe(leida);
  return marcas.has("conic") ? suyos : suyos.filter((e) => marcas.has(e));
}

const SUBINDICES = ["₁", "₂"];

export function marcasConica(leida: Leida, pedidos: readonly ElementoConica[]): Marca[] {
  if (!leida || esDegenerada(leida) || pedidos.length === 0) return [];
  const c = leida, marcas: Marca[] = [], hay = (e: ElementoConica) => pedidos.includes(e);
  const tieso = Math.abs(c.eje.x.n) < Math.abs(c.eje.y.n);
  const recta = ({ en, dir }: RectaConica, rol: number, guiones = GUIONES): Marca => Math.abs(dir.x.n) < 1e-9 * Math.abs(dir.y.n)
    ? { tipo: "vertical", x: en.x.n, rol, guiones }
    : { tipo: "recta", x: en.x.n, y: en.y.n, pendiente: dir.y.n / dir.x.n, rol, grosorPx: 1.25, guiones, redondeado: false };
  const trazo = (puntos: readonly Par[], rol: number, guiones = GUIONES): Marca =>
    ({ tipo: "trazo", puntos: puntos.flatMap(({ x, y }) => [x.n, y.n]), rol, guiones });
  const punto = ({ x, y }: Par, texto: string, lado: "arriba" | "abajo" | "derecha"): Marca =>
    ({ tipo: "etiqueta", x: x.n, y: y.n, texto, lado, punto: true });
  const lado = tieso ? "derecha" : "arriba";

  if (hay("axes")) {
    if (c.clase === "parabola") marcas.push(recta({ en: c.en, dir: c.eje }, ROL_EJES, GUIONES_CORTOS));
    else if (c.clase === "circunferencia") {
      const borde = { x: { n: c.en.x.n + c.a.n, x: null }, y: c.en.y };
      marcas.push(trazo([c.en, borde], ROL_EJES, []), { tipo: "etiqueta", x: c.en.x.n + c.a.n / 2, y: c.en.y.n, texto: "r", lado: "arriba", punto: false });
    } else marcas.push(trazo(c.vertices, ROL_EJES, GUIONES_CORTOS), trazo(c.covertices, ROL_EJES, GUIONES_CORTOS));
  }
  if (hay("asymptotes")) {
    const [v1, v2] = c.vertices, u = perpendicular(c.eje);
    const esquina = (v: Par, s: number): Par => ({
      x: { n: v.x.n + s * u.x.n * c.b.n, x: null }, y: { n: v.y.n + s * u.y.n * c.b.n, x: null },
    });
    marcas.push(trazo([esquina(v1, 1), esquina(v2, 1), esquina(v2, -1), esquina(v1, -1), esquina(v1, 1)], ROL_ASINTOTAS, GUIONES_CORTOS));
    for (const a of c.asintotas) marcas.push(recta(a, ROL_ASINTOTAS));
  }
  if (hay("directrix")) for (const d of c.directrices) marcas.push(recta(d, ROL_FOCOS));
  if (hay("foci")) c.focos.forEach((f, i) => marcas.push(punto(f, c.focos.length > 1 ? `F${SUBINDICES[i]}` : "F", lado)));
  if (hay("vertices")) c.vertices.forEach((v, i) => marcas.push(punto(v, c.vertices.length > 1 ? `V${SUBINDICES[i]}` : "V",
    c.clase === "hiperbola" && !tieso ? "abajo" : c.clase !== "parabola" ? lado : tieso && c.eje.y.n > 0 ? "abajo" : "arriba")));
  if (hay("center")) marcas.push(punto(c.en, "C", tieso ? "derecha" : "abajo"));
  return marcas;
}

/** La caja que deja ver la cónica con lo que se le ha pedido, con aire alrededor. */
export function encuadreConica(leida: Leida, pedidos: readonly ElementoConica[], aspecto: number): { x: number; y: number; semiY: number } | null {
  if (!leida || esDegenerada(leida) || pedidos.length === 0) return null;
  const c = leida, ux = Math.abs(c.eje.x.n), uy = Math.abs(c.eje.y.n);
  let x = c.en.x.n, y = c.en.y.n, largo: number, ancho: number;
  if (c.clase === "parabola") {
    const p = c.c.n;
    // El vértice queda a un cuarto: lo demás es para las ramas.
    largo = ancho = 3.4 * p;
    x += c.eje.x.n * 2 * p; y += c.eje.y.n * 2 * p;
  } else if (c.clase === "hiperbola") {
    largo = 2 * c.c.n; ancho = Math.max(1.3 * c.b.n, 1.2 * c.c.n);
  } else {
    const directriz = c.clase === "elipse" && pedidos.includes("directrix") ? c.a2.n / c.c.n : 0;
    largo = directriz > 0 && directriz < 2.2 * c.a.n ? directriz : c.a.n;
    ancho = c.b.n;
  }
  const semiX = Math.hypot(largo * ux, ancho * uy), semiY = Math.hypot(largo * uy, ancho * ux);
  const semi = 1.22 * Math.max(semiY, semiX / aspecto);
  return Number.isFinite(semi) && semi > 0 ? { x, y, semiY: semi } : null;
}

export function seccionesConica(leida: Leida): readonly Seccion[] {
  if (!leida) return [];
  const T = t().conica;
  if (esDegenerada(leida)) return [{ prosa: T.degeneradas[leida.clase], color: null, filas: [{ rotulo: T.filas.general, valor: generalLatex(leida.coeficientes), apilada: true }] }];
  const c = leida, F = T.filas, lista = (ps: readonly string[]): string => ps.length > 1 ? `\\begin{gathered}${ps.join("\\\\")}\\end{gathered}` : ps[0];
  const filas: Fila[] = [{ rotulo: F.canonica, valor: `\\displaystyle ${canonicaLatex(c)}`, apilada: true }];
  if (c.girada) filas.push({ rotulo: F.giro, valor: `${Number(anguloDeGiro(c).toFixed(4))}^\\circ` });
  if (c.clase === "parabola") filas.push({ rotulo: F.vertice, valor: puntoLatex(c.en) }, { rotulo: F.foco, valor: puntoLatex(c.focos[0]) },
    { rotulo: F.directriz, valor: rectaConicaLatex(c.directrices[0]) }, { rotulo: F.eje, valor: rectaConicaLatex({ en: c.en, dir: c.eje }) },
    { rotulo: F.ladoRecto, valor: medidaLatex(c.ladoRecto) }, { rotulo: F.excentricidad, valor: "1" });
  else if (c.clase === "circunferencia") filas.push({ rotulo: F.centro, valor: puntoLatex(c.en) }, { rotulo: F.radio, valor: medidaLatex(c.a) },
    { rotulo: F.area, valor: medidaLatex(c.a2, true) });
  else {
    filas.push({ rotulo: F.centro, valor: puntoLatex(c.en) }, { rotulo: F.vertices, valor: lista(c.vertices.map(puntoLatex)) });
    if (c.clase === "elipse") filas.push({ rotulo: F.covertices, valor: lista(c.covertices.map(puntoLatex)) });
    filas.push({ rotulo: F.focos, valor: lista(c.focos.map(puntoLatex)) }, { rotulo: F.excentricidad, valor: medidaLatex(c.e) });
    if (c.clase === "hiperbola") filas.push({ rotulo: F.asintotas, valor: lista(c.asintotas.map(rectaConicaLatex)) });
    filas.push({ rotulo: F.directrices, valor: lista(c.directrices.map(rectaConicaLatex)) }, { rotulo: F.ladoRecto, valor: medidaLatex(c.ladoRecto) });
    if (c.clase === "elipse") filas.push({ rotulo: F.area, valor: medidaLatex(por(c.a, c.b), true) });
  }
  const pasos = pasosConica(c);
  return [
    { prosa: T.clases[c.clase], color: null, filas },
    ...(pasos.length ? [{ prosa: T.desarrollo, color: null, plegable: true, filas: pasos.map(({ regla, tex }) => ({ rotulo: T.pasos[regla], valor: tex, apilada: true })) }] : []),
  ];
}
