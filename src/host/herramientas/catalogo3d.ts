// Las herramientas de `_graph3d`: cada una añade líneas al bloque, y solo si la escena se entiende con ellas.

import type { NombreCuadrica } from "../../desarrollo/contratos";
import { sustituirParametros } from "../../engine/parsing/parametros";
import { nombreSuelto, partirComas } from "../../espacio/combinacion";
import type { Escena3D, NombreSolido, Objeto3D } from "../../espacio/contratos";
import { leerEscena3D, separarParametros3D } from "../../espacio/lectura";
import type { NombreIcono } from "../ui/iconos";
import { conPunto, type Campo, type OpcionCampo, type Resultado, type Rotulo, type Valores } from "./catalogo";

export const GRUPOS_3D = ["superficies", "solidos", "rectas", "calculo"] as const;
export type Grupo3D = typeof GRUPOS_3D[number];
export type IdHerramienta3D =
  | "superficie" | "cuadrica" | "curvaEspacio" | "cuerpo"
  | "redondo" | "caras" | "regular" | "revolve"
  | "punto3d" | "vector3d" | "recta3d" | "plano3d" | "distancia3d"
  | "tangente3d" | "normal3d" | "gradiente3d" | "ligadura3d" | "integral3d" | "triedro3d" | "campo3d";

export interface Herramienta3D {
  readonly id: IdHerramienta3D;
  readonly grupo: Grupo3D;
  readonly icono: NombreIcono;
  readonly iconoPorTipo?: Readonly<Record<string, NombreIcono>>;
  readonly campos: readonly Campo[];
  readonly lineas: (v: Valores, nombres: Libres) => readonly string[] | null;
}

/** Da nombres que el bloque todavía no usa. */
interface Libres { readonly punto: () => string; readonly vector: () => string; readonly recta: () => string; readonly plano: () => string }

const campo = (id: string, rotulo: Rotulo, inicial: string, opciones?: readonly OpcionCampo[]): Campo => ({ id, rotulo, inicial, ...(opciones ? { opciones } : {}) });
const segun = (id: string, rotulo: Rotulo, tipo: string, valores: Readonly<Record<string, string>>): Campo =>
  ({ ...campo(id, rotulo, valores[tipo]), segun: { campo: "tipo", valores } });
const textos = (o: Readonly<Record<string, string>>): OpcionCampo[] => Object.entries(o).map(([valor, texto]) => ({ valor, texto }));

const SUPERFICIES = {
  explicita: "z = \\sin x \\cos y", implicita: "x^4 + y^4 + z^4 = 16", parametrica: "((2 + \\cos v)\\cos u, (2 + \\cos v)\\sin u, \\sin v)",
  cilindricas: "z = r \\cos(2\\theta)", esfericas: "\\rho = 2 + \\cos(3\\phi)",
};
const CUADRICAS: Partial<Record<NombreCuadrica, string>> = {
  elipsoide: "\\frac{x^2}{9} + \\frac{y^2}{4} + \\frac{z^2}{4} = 1", hiperboloide1: "x^2 + y^2 - z^2 = 1", hiperboloide2: "z^2 - x^2 - y^2 = 1", cono: "x^2 + y^2 = z^2",
  paraboloide: "z = x^2 + y^2", paraboloideHiperbolico: "z = x^2 - y^2", cilindroEliptico: "\\frac{x^2}{9} + \\frac{y^2}{4} = 1", cilindroParabolico: "z = x^2",
};
const REDONDOS = { esfera: "sphere", cilindro: "cylinder", cono: "cone", tronco: "frustum" } as const;
const CARAS = { caja: "box", prisma: "prism", piramide: "pyramid" } as const;
const REGULARES = { tetraedro: "tetrahedron", cubo: "cube", octaedro: "octahedron", dodecaedro: "dodecahedron", icosaedro: "icosahedron" } as const;
const solidos = (o: Readonly<Partial<Record<NombreSolido, string>>>): OpcionCampo[] => Object.keys(o).map((s) => ({ valor: s, solido: s as NombreSolido }));

const ORIGEN = "(0, 0, 0)", TRIANGULO = "(0, 0, 0), (3, 0, 0), (0, 3, 0)";
/** Los puntos de una lista, declarados con un nombre cada uno. */
function declarar(lista: string, nombres: Libres): { nombres: string; lineas: string[] } {
  const puntos = partirComas(lista).map((p) => ({ p, n: nombres.punto() }));
  return { nombres: puntos.map(({ n }) => n).join(""), lineas: puntos.map(({ p, n }) => `${n} = ${p}`) };
}
const tramo = (letra: string, v: Valores): string => `{${v.a} \\leq ${letra} \\leq ${v.b}}`;
const LINEA_CURVA = campo("f", "ecuacion", "(\\cos t, \\sin t, t/4)");

export const HERRAMIENTAS_3D: readonly Herramienta3D[] = [
  { id: "superficie", grupo: "superficies", icono: "surface_3d",
    campos: [campo("tipo", "tipo", "explicita", textos({ explicita: "z = f", implicita: "F = 0", parametrica: "u, v", cilindricas: "r, θ, z", esfericas: "ρ, θ, φ" })), segun("f", "ecuacion", "explicita", SUPERFICIES)],
    lineas: (v) => [v.f] },
  { id: "cuadrica", grupo: "superficies", icono: "quadric",
    campos: [campo("tipo", "tipo", "elipsoide", (Object.keys(CUADRICAS) as NombreCuadrica[]).map((c) => ({ valor: c, cuadrica: c }))), segun("f", "ecuacion", "elipsoide", CUADRICAS as Record<string, string>)],
    lineas: (v) => [v.f] },
  { id: "curvaEspacio", grupo: "superficies", icono: "space_curve", campos: [LINEA_CURVA, campo("a", "desde", "0"), campo("b", "hasta", "4\\pi")],
    lineas: (v) => [`${v.f} ${tramo("t", v)}`] },
  { id: "cuerpo", grupo: "superficies", icono: "solid_region", campos: [campo("f", "desigualdad", "x^2 + y^2 \\leq z"), campo("g", "desigualdad", "z \\leq 4")],
    lineas: (v) => [v.f, v.g] },

  { id: "redondo", grupo: "solidos", icono: "sphere",
    campos: [campo("tipo", "tipo", "esfera", solidos(REDONDOS)), campo("c", "centro", ORIGEN), segun("d", "datos", "esfera", { esfera: "r = 2", cilindro: "r = 2, h = 3", cono: "r = 2, h = 3", tronco: "R = 2, r = 1, h = 2" })],
    lineas: (v) => [`${REDONDOS[v.tipo as keyof typeof REDONDOS]} ${v.c}: ${v.d}`] },
  { id: "caras", grupo: "solidos", icono: "cube",
    campos: [campo("tipo", "tipo", "caja", solidos(CARAS)), segun("c", "base", "caja", { caja: ORIGEN, prisma: TRIANGULO, piramide: "(0, 0, 0), (3, 0, 0), (3, 3, 0), (0, 3, 0)" }),
      segun("d", "datos", "caja", { caja: "2, 3, 4", prisma: "h = 3", piramide: "h = 3" })],
    lineas: (v, n) => {
      if (v.tipo === "caja") return [`box ${v.c}: ${v.d}`];
      const base = declarar(v.c, n);
      return [...base.lineas, `${CARAS[v.tipo as keyof typeof CARAS]} ${base.nombres}: ${v.d}`];
    } },
  { id: "regular", grupo: "solidos", icono: "polyhedron", campos: [campo("tipo", "tipo", "tetraedro", solidos(REGULARES)), campo("c", "centro", ORIGEN), campo("d", "arista", "2")],
    lineas: (v) => [`${REGULARES[v.tipo as keyof typeof REGULARES]} ${v.c}: a = ${v.d}`] },
  { id: "revolve", grupo: "solidos", icono: "solid_revolution",
    campos: [campo("f", "ecuacion", "y = \\sqrt{x}"), campo("a", "desde", "0"), campo("b", "hasta", "4"), campo("e", "eje", "x", textos({ x: "x", y: "y" }))],
    lineas: (v) => [`revolve ${v.f.replace(/^\s*y\s*=\s*/, "")}: ${v.e} ${tramo("x", v)}`] },

  { id: "punto3d", grupo: "rectas", icono: "point", campos: [campo("p", "punto", "(1, 2, 3)")], lineas: (v, n) => [`${n.punto()} = ${v.p}`] },
  { id: "vector3d", grupo: "rectas", icono: "vector", campos: [campo("p", "vector", "(2, 1, 1)")], lineas: (v, n) => [`${n.vector()} = ${v.p}`] },
  { id: "recta3d", grupo: "rectas", icono: "line",
    campos: [campo("tipo", "tipo", "puntos", textos({ puntos: "A, B", direccion: "A + t·v" })), campo("p", "punto", "(0, 0, 1)"), { ...campo("q", "punto", "(2, 2, 2)"), segun: { campo: "tipo", valores: { puntos: "(2, 2, 2)", direccion: "(1, 1, 0)" } }, rotuloSi: { campo: "tipo", valor: "direccion", rotulo: "vector" } }],
    lineas: (v, n) => {
      if (v.tipo === "puntos") { const p = declarar(`${v.p}, ${v.q}`, n); return [...p.lineas, `line ${n.recta()}: ${p.nombres}`]; }
      const p = declarar(v.p, n);
      return [...p.lineas, `line ${n.recta()}: ${p.nombres}, ${v.q}`];
    } },
  { id: "plano3d", grupo: "rectas", icono: "plane_3d",
    campos: [campo("tipo", "tipo", "ecuacion", textos({ ecuacion: "ax + by + cz = d", puntos: "A, B, C", normal: "A ⊥ v" })),
      segun("d", "datos", "ecuacion", { ecuacion: "x + y + z = 2", puntos: "(2, 0, 0), (0, 2, 0), (0, 0, 2)", normal: "(0, 0, 1), (1, 1, 2)" })],
    lineas: (v, n) => {
      if (v.tipo !== "puntos") return [`plane ${n.plano()}: ${v.d}`];
      const p = declarar(v.d, n);
      return [...p.lineas, `plane ${n.plano()}: ${p.nombres}`];
    } },

  { id: "tangente3d", grupo: "calculo", icono: "tangent_plane", campos: [campo("p", "punto", "1, 0")], lineas: (v) => [`tangent: ${v.p}`] },
  { id: "normal3d", grupo: "calculo", icono: "surface_normal", campos: [campo("p", "punto", "1, 0")], lineas: (v) => [`normal: ${v.p}`] },
  { id: "gradiente3d", grupo: "calculo", icono: "gradient", campos: [campo("p", "punto", "1, 1"), campo("v", "vector", "")],
    lineas: (v) => [`gradient: ${v.p}${v.v ? `, ${v.v}` : ""}`] },
  { id: "ligadura3d", grupo: "calculo", icono: "constraint", campos: [campo("f", "ecuacion", "x^2 + y^2 = 4")], lineas: (v) => [`constraint: ${v.f}`] },
  { id: "triedro3d", grupo: "calculo", icono: "moving_frame", campos: [campo("p", "punto", "\\pi")], lineas: (v) => [`frame: ${v.p}`] },
  { id: "integral3d", grupo: "calculo", icono: "double_integral", iconoPorTipo: { triple: "triple_integral" },
    campos: [campo("tipo", "tipo", "doble", textos({ doble: "∬", triple: "∭" })), segun("f", "integrando", "doble", { doble: "4 - x^2 - y^2", triple: "z" }),
      segun("r", "region", "doble", { doble: "x^2 + y^2 \\leq 4", triple: "x^2 + y^2 \\leq z, z \\leq 4" })],
    lineas: (v) => [`integral ${v.f} ${partirComas(v.r).map((c) => `{${c}}`).join(" ")}`] },
  { id: "campo3d", grupo: "calculo", icono: "vector_field", campos: [campo("f", "vector", "(-y, x, z)")], lineas: (v) => [v.f] },
];

const hay = (e: Escena3D, vale: (o: Objeto3D) => boolean): boolean => e.objetos.some(vale);
const conAltura = (o: Objeto3D): boolean => o.tipo === "superficie" && o.eje === 2;
const PIDE: Partial<Record<IdHerramienta3D, (e: Escena3D) => boolean>> = {
  tangente3d: (e) => hay(e, (o) => o.tipo === "superficie" || o.tipo === "implicita"), normal3d: (e) => hay(e, (o) => o.tipo === "superficie" || o.tipo === "implicita"),
  gradiente3d: (e) => hay(e, conAltura), ligadura3d: (e) => hay(e, conAltura), triedro3d: (e) => hay(e, (o) => o.tipo === "curva"),
};
const MAX_MEDIBLES = 6;

function distancia(escena: Escena3D): Herramienta3D | null {
  const medibles = escena.objetos.flatMap((o) => (o.tipo === "punto" || o.tipo === "recta" || o.tipo === "implicita") && o.nombre ? [nombreSuelto(o.nombre)] : []).slice(-MAX_MEDIBLES);
  if (medibles.length < 2) return null;
  const opciones = medibles.map((valor) => ({ valor }));
  return { id: "distancia3d", grupo: "rectas", icono: "measure", campos: [campo("a", "desde", medibles[0], opciones), campo("b", "hasta", medibles[1], opciones)],
    lineas: (v) => v.a === v.b ? null : [`distance ${v.a}, ${v.b}`] };
}

function escenaDe(source: string): Escena3D {
  const { source: cuerpo, parametros } = separarParametros3D(source);
  return leerEscena3D(cuerpo, (s) => sustituirParametros(s, parametros));
}

function libresEn(source: string): Libres {
  const usados = new Set(source.match(/[A-Za-z]\w*/g));
  // `line r: AB` cita dos puntos sin separarlos.
  for (const juntos of source.match(/\b[A-Z]{2,}\b/g) ?? []) for (const letra of juntos) usados.add(letra);
  const elegir = (letras: string) => (): string => {
    for (let n = 0; ; n++) for (const l of letras) {
      const nombre = n ? `${l}${n}` : l;
      if (!usados.has(nombre)) { usados.add(nombre); return nombre; }
    }
  };
  return { punto: elegir("ABCDEFGHPQRST"), vector: elegir("vwabcd"), recta: elegir("lmnsk"), plano: elegir("pqghj") };
}

/** Las que tienen sentido con lo que ya hay escrito. */
export function herramientas3D(source: string): readonly Herramienta3D[] {
  const escena = escenaDe(source), medir = distancia(escena);
  return HERRAMIENTAS_3D.filter((h) => PIDE[h.id]?.(escena) ?? true)
    .flatMap((h) => h.id === "tangente3d" && medir ? [medir, h] : [h]);
}

/** Aquí `1,0` en un punto son dos coordenadas; la coma solo es decimal donde se pide un número. */
const NUMEROS: ReadonlySet<Rotulo> = new Set(["desde", "hasta", "arista"]);

export function aplicar3D(h: Herramienta3D, escritos: Valores, source: string): Resultado | null {
  const v = Object.fromEntries(h.campos.map((c) => [c.id, NUMEROS.has(c.rotulo) ? conPunto(escritos[c.id]) : escritos[c.id].trim()]));
  const lineas = h.lineas(v, libresEn(source))?.filter((l) => l.trim());
  if (!lineas?.length) return null;
  const junto = [source.replace(/\s+$/, ""), ...lineas].filter((l) => l).join("\n"), antes = escenaDe(source), despues = escenaDe(junto);
  return despues.ilegible === antes.ilegible && despues.motivo === antes.motivo ? { source: junto } : null;
}

const PEDIDO = /^\s*(?:(?:tangent|normal|gradient|constraint|frame|show|hide)\s*:|(?:distance|integral|revolve)\b)/;
/** Lo que se le ha pedido al bloque además de sus objetos, para poder quitarlo. */
export const pedidas3D = (source: string): { linea: number; texto: string }[] =>
  source.split(/\r?\n/).flatMap((l, linea) => PEDIDO.test(l) ? [{ linea, texto: l.trim() }] : []);
