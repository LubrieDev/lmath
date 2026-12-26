import type { Lector } from "./construccion";
import type { Dato, Declaracion, EcuacionFigura, PoligonoFigura } from "./contratos";
import { cifra } from "./desarrollo";
import { escritoLatex, leerGrados } from "./grados";
import { evaluar, expresionLatex, leerLineal, letrasDe, plantear, porValor, resolverSistema, sumarLineal, type Igualdad, type Lineal } from "./incognitas";
import { entero, entre, por, type Valor } from "./surdo";

type Triangulo = Declaracion & { readonly tipo: "triangulo" };
type Comparacion = Declaracion & { readonly tipo: "comparar" };
type Clase = Dato["clase"];
interface Pieza { readonly d: Triangulo; readonly dato: Dato; readonly e: Lineal }
export interface Despejados {
  readonly cambio: ReadonlyMap<Declaracion, Declaracion>;
  readonly rotulos: ReadonlyMap<Declaracion, NonNullable<PoligonoFigura["rotulos"]>>;
  readonly ecuaciones: readonly EcuacionFigura[];
  readonly sinSolucion: Declaracion | null;
}

const CIEN80 = entero(180), FRACCION = (a: string, b: string): string => `\\frac{${a}}{${b}}`;
const escrito = (d: Dato): string => d.clase === "angulo" ? escritoLatex(d.texto) : expresionLatex(d.texto);
const texto = (v: Valor): string => v.x ? cifra(v) : String(v.n);

/** Halla las letras de los datos de un triángulo con la suma de sus ángulos y con las partes homólogas de los que se comparan con él. */
export function despejarTriangulos(ds: readonly Declaracion[], lector: Lector): Despejados {
  const cambio = new Map<Declaracion, Declaracion>(), rotulos = new Map<Declaracion, NonNullable<PoligonoFigura["rotulos"]>>(), ecuaciones: EcuacionFigura[] = [];
  const conLetras = (d: Dato): boolean => letrasDe(d.texto, lector).length > 0;
  const triangulos = ds.filter((d): d is Triangulo => d.tipo === "triangulo"), algebraicos = triangulos.filter((d) => d.datos.some(conLetras));
  const rotular = (d: Triangulo): void => { if (d.datos.length) rotulos.set(d, d.datos.map((x) => ({ clase: x.clase, k: x.k, tex: escrito(x) }))); };
  for (const c of ds) if (c.tipo === "comparar" && c.pide === "congruentes" && c.figuras.length > 2)
    for (const d of triangulos) if (c.figuras.some((n) => d.vertices.every((v) => n.includes(v)))) rotular(d);
  const nada: Despejados = { cambio, rotulos, ecuaciones, sinSolucion: null };
  if (!algebraicos.length) return nada;

  const leer = (d: Triangulo, dato: Dato): Pieza | null => {
    const e = leerLineal(dato.texto, lector, dato.clase === "angulo" ? (t) => leerGrados(t, lector) : lector.valorDe);
    return e && { d, dato, e };
  };
  const de = (n: readonly string[]): Triangulo | undefined => triangulos.find((t) => t.vertices.every((v) => n.includes(v)));
  const parte = (d: Triangulo, clase: Clase, vertice: string): Pieza | null => {
    const dato = d.datos.find((x) => x.clase === clase && d.vertices[x.k] === vertice);
    return dato ? leer(d, dato) : null;
  };
  const igualdades: Igualdad[] = [], enGrados = new Set<Igualdad>();
  const anotar = (i: Igualdad, grados: boolean): void => { igualdades.push(i); if (grados) enGrados.add(i); };
  const parejas = ds.filter((c): c is Comparacion => c.tipo === "comparar" && !c.crea && c.figuras[0].length === 3).flatMap((c) => {
    const primero = de(c.figuras[0]);
    return c.figuras.slice(1).flatMap((n) => { const otro = de(n); return primero && otro && [primero, otro].some((t) => algebraicos.includes(t)) ? [{ c, a: primero, b: otro, na: c.figuras[0], nb: n }] : []; });
  });
  const razones = new Map<(typeof parejas)[number], Valor>();
  let fila = algebraicos[0].fila;
  for (const p of parejas) {
    fila = p.c.fila;
    const juntas = (clase: Clase) => p.na.flatMap((v, i) => { const x = parte(p.a, clase, v), y = parte(p.b, clase, p.nb[i]); return x && y ? [{ x, y }] : []; });
    const algebraica = ({ x, y }: { x: Pieza; y: Pieza }): boolean => x.e.k.size + y.e.k.size > 0;
    for (const { x, y } of juntas("angulo").filter(algebraica)) anotar({ izq: x.e, der: y.e, tex: [escrito(x.dato), escrito(y.dato)] }, true);
    const lados = juntas("lado");
    if (p.c.pide === "congruentes") for (const { x, y } of lados.filter(algebraica)) anotar({ izq: x.e, der: y.e, tex: [escrito(x.dato), escrito(y.dato)] }, false);
    else {
      const base = lados.find((l) => !algebraica(l));
      if (!base || base.x.e.c.n === 0) continue;
      razones.set(p, entre(base.y.e.c, base.x.e.c));
      for (const { x, y } of lados.filter(algebraica))
        anotar({ izq: porValor(y.e, base.x.e.c), der: porValor(x.e, base.y.e.c), tex: [FRACCION(escrito(y.dato), escrito(x.dato)), FRACCION(escrito(base.y.dato), escrito(base.x.dato))] }, false);
    }
  }
  for (const d of algebraicos) {
    const angulos = d.datos.filter((x) => x.clase === "angulo"), piezas = angulos.flatMap((x) => leer(d, x) ?? []);
    if (piezas.length === 3 && angulos.some(conLetras))
      anotar({ izq: sumarLineal(piezas.map((p) => p.e)), der: { c: CIEN80, k: new Map() }, tex: [angulos.map(escrito).join("+"), "180^\\circ"] }, true);
  }
  const sol = resolverSistema(igualdades), letras = new Set(algebraicos.flatMap((d) => d.datos.flatMap((x) => letrasDe(x.texto, lector))));
  if (!sol || [...letras].some((l) => !sol.has(l))) return { ...nada, sinSolucion: algebraicos[0] };
  ecuaciones.push(plantear(fila, igualdades, sol, enGrados));

  const hallados = new Map(triangulos.map((d): [Triangulo, Dato[]] => [d, d.datos.map((x) => {
    const p = conLetras(x) ? leer(d, x) : null, v = p && evaluar(p.e, sol);
    return v ? { ...x, texto: texto(v) } : x;
  })]));
  // Lo que a uno le falta lo pone su homólogo.
  for (const p of parejas) for (const [d, otro, nd, no, alReves] of [[p.a, p.b, p.na, p.nb, true], [p.b, p.a, p.nb, p.na, false]] as const) {
    const suyos = hallados.get(d)!, k = p.c.pide === "congruentes" ? entero(1) : razones.get(p);
    for (const x of hallados.get(otro)!) {
      const i = d.vertices.indexOf(nd[no.indexOf(otro.vertices[x.k])]) as 0 | 1 | 2;
      if (suyos.length >= 3 || suyos.some((y) => y.clase === x.clase && y.k === i)) continue;
      if (x.clase === "angulo") { suyos.push({ ...x, k: i }); continue; }
      const v = k && lector.valorDe(x.texto);
      if (v) suyos.push({ ...x, k: i, texto: texto(alReves ? entre(v, k!) : por(v, k!)) });
    }
  }
  for (const [d, datos] of hallados) {
    const sobra = datos.filter((x) => x.clase === "angulo").length === 3 && datos.length > 3 ? datos.filter((x) => x.clase === "angulo")[2] : null;
    cambio.set(d, { ...d, datos: datos.filter((x) => x !== sobra) });
    if (algebraicos.includes(d) || parejas.some((p) => p.a === d || p.b === d)) rotular(d);
  }
  return { cambio, rotulos, ecuaciones, sinSolucion: null };
}
