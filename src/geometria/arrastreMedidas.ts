import type { Declaracion } from "./contratos";
import { leerGrados } from "./grados";
import type { Lector } from "./construccion";
import { leerLinea } from "./lectura";
import { redondearCoordenada } from "./lector";
import { resolverCuadrilatero, resolverRegular } from "./resolverPoligono";
import { resolverTriangulo } from "./resolverTriangulo";
import { valor, type Valor } from "./surdo";

type ConMedidas = Extract<Declaracion, { tipo: "triangulo" | "regular" | "cuadrilatero" }>;
type Par = readonly [number, number];

const datosDe = (d: ConMedidas): readonly { readonly clase: string; readonly texto: string }[] => d.tipo === "regular" ? [d.dato] : d.datos;
const tieneMedidas = (d: Declaracion): d is ConMedidas => (d.tipo === "triangulo" || d.tipo === "regular" || d.tipo === "cuadrilatero") && datosDe(d).length > 0;
/** Todas sus medidas son números: arrastrar un vértice puede cambiarlas. */
export const medidasLibres = (d: Declaracion, lector: Lector): boolean => tieneMedidas(d) && datosDe(d).every((x) => !lector.usaParametros(x.texto));

function numeros(d: ConMedidas, lector: Lector): number[] | null {
  const v = datosDe(d).map((x) => (x.clase === "angulo" ? leerGrados(x.texto, lector) : lector.valorDe(x.texto))?.n);
  return v.every((n): n is number => n !== undefined) ? v : null;
}

function forma(d: ConMedidas, v: readonly number[], lector: Lector): readonly Par[] | null {
  const puestos = v.map((n) => valor(n));
  if (!v.every(Number.isFinite)) return null;
  const lados: (Valor | null)[] = [null, null, null], angulos: (Valor | null)[] = [null, null, null];
  if (d.tipo === "triangulo") d.datos.forEach((x, i) => { (x.clase === "lado" ? lados : angulos)[x.k] = puestos[i]; });
  const r = d.tipo === "triangulo" ? resolverTriangulo(d.vertices, lados, angulos, d.segunda !== (lector.otroTriangulo ?? false))
    : d.tipo === "regular" ? resolverRegular(d.vertices?.length ?? lector.valorDe(d.lados!)?.n ?? 0, d.dato.clase, puestos[0])
      : resolverCuadrilatero(d.clase, d.datos.map((x, i) => ({ ...x, v: puestos[i] })));
  return r.ok ? r.vertices.map((p): Par => [p.x.n, p.y.n]) : null;
}

/** Lo que pesa que el vértice siga al puntero frente a que los demás se queden donde estaban. */
const PESO = 1e6, ERROR_PX = 9;
const peso = (j: number, k: number): number => j === k ? PESO : 1;

/** Lo que hay que correr la figura para que sus vértices queden lo más cerca posible de donde se quieren. */
function corrimiento(f: readonly Par[], meta: readonly Par[], k: number): Par {
  let x = 0, y = 0, total = 0;
  f.forEach((p, j) => { const w = peso(j, k); x += w * (meta[j][0] - p[0]); y += w * (meta[j][1] - p[1]); total += w; });
  return [x / total, y / total];
}
function residuos(f: readonly Par[], meta: readonly Par[], k: number): number[] {
  const [tx, ty] = corrimiento(f, meta, k);
  return f.flatMap((p, j) => { const w = Math.sqrt(peso(j, k)); return [w * (p[0] + tx - meta[j][0]), w * (p[1] + ty - meta[j][1])]; });
}
const coste = (r: readonly number[]): number => r.reduce((s, v) => s + v * v, 0);

function eliminacion(a: number[][], b: number[]): number[] | null {
  const n = b.length, m = a.map((fila, i) => [...fila, b[i]]);
  for (let c = 0; c < n; c++) {
    const p = m.reduce((mejor, _, i) => i >= c && Math.abs(m[i][c]) > Math.abs(m[mejor][c]) ? i : mejor, c);
    if (!(Math.abs(m[p][c]) > 1e-300)) return null;
    [m[c], m[p]] = [m[p], m[c]];
    for (let i = 0; i < n; i++) if (i !== c) { const q = m[i][c] / m[c][c]; for (let j = c; j <= n; j++) m[i][j] -= q * m[c][j]; }
  }
  return m.map((fila, i) => fila[n] / fila[i]);
}

/** Mínimos cuadrados de Levenberg-Marquardt: un paso que no da una figura posible se acorta. */
function ajustar(desde: readonly number[], meta: readonly Par[], k: number, hacer: (v: readonly number[]) => readonly Par[] | null): { readonly v: readonly number[]; readonly coste: number } | null {
  let v = [...desde], f = hacer(v);
  if (!f) return null;
  let r = residuos(f, meta, k), c = coste(r), freno = 1e-3;
  for (let vuelta = 0; vuelta < 60 && c > 1e-18; vuelta++) {
    const columnas = v.map((n, i) => {
      const h = Math.max(1e-6, Math.abs(n) * 1e-6);
      for (const s of [h, -h]) {
        const g = hacer(v.map((q, j) => j === i ? q + s : q));
        if (g) return residuos(g, meta, k).map((q, j) => (q - r[j]) / s);
      }
      return r.map(() => 0);
    });
    const a = columnas.map((p) => columnas.map((q) => p.reduce((s, n, j) => s + n * q[j], 0))), b = columnas.map((p) => -p.reduce((s, n, j) => s + n * r[j], 0));
    let mejora = 0;
    for (; freno < 1e12; freno *= 4) {
      const paso = eliminacion(a.map((fila, i) => fila.map((n, j) => i === j ? n * (1 + freno) + 1e-12 : n)), b);
      const nuevo = paso && v.map((n, i) => n + paso[i]), g = nuevo && hacer(nuevo);
      if (!nuevo || !g) continue;
      const rg = residuos(g, meta, k), cg = coste(rg);
      if (cg < c) { mejora = (c - cg) / c; v = nuevo; f = g; r = rg; c = cg; freno = Math.max(1e-9, freno / 9); break; }
    }
    if (mejora < 1e-9) break;
  }
  return { v, coste: c };
}

/** Los grados más sencillos que apenas mueven el extremo de un lado de longitud `brazo`. */
function redondearGrados(g: number, brazo: number, porPixel: number): string {
  const px = brazo * Math.PI / 180 / porPixel, cerca = (paso: number, margen: number): boolean => Math.abs(Math.round(g / paso) * paso - g) * px <= margen;
  const paso = cerca(5, 5) ? 5 : cerca(1, 1.5) ? 1 : px < 100 ? 0.1 : 0.01;
  return String(Number((Math.round(g / paso) * paso).toFixed(2)));
}

export interface MedidasArrastradas {
  readonly textos: readonly string[];
  /** Lo que se corre la figura, que siempre se construye en el mismo sitio, para que los demás vértices no se muevan. */
  readonly corrida: Par;
}

/** Agarra el vértice `k`: devuelve las medidas con las que la figura lo lleva hasta donde se le pide. */
export function asirMedidas(d: Declaracion, k: number, lector: Lector): ((dx: number, dy: number, porPixel: number) => MedidasArrastradas | null) | null {
  if (!tieneMedidas(d)) return null;
  const inicio = numeros(d, lector), hacer = (v: readonly number[]): readonly Par[] | null => forma(d, v, lector), origen = inicio && hacer(inicio);
  if (!inicio || !origen) return null;
  let ultimo: readonly number[] = inicio;
  const fija = k === 0 ? 1 : 0;
  return (dx, dy, porPixel) => {
    const meta = origen.map((p, j): Par => j === k ? [p[0] + dx, p[1] + dy] : p);
    const salidas = [ultimo, inicio].flatMap((v) => ajustar(v, meta, k, hacer) ?? []), mejor = salidas.reduce((a, b) => b.coste < a.coste ? b : a, salidas[0]);
    const libre = mejor && hacer(mejor.v);
    if (!libre) return null;
    const brazo = Math.max(...libre.map((p, j) => { const q = libre[(j + 1) % libre.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]); }));
    ultimo = mejor.v;
    const [tx, ty] = corrimiento(libre, meta, k);
    // Hay datos en los que un redondeo pequeño mueve mucho un vértice: ahí se escriben más cifras.
    for (const fino of [porPixel, porPixel / 10, porPixel / 100]) {
      const textos = datosDe(d).map((x, i) => x.clase === "angulo" ? `${redondearGrados(mejor.v[i], brazo, fino)}°` : redondearCoordenada(mejor.v[i], fino));
      const redonda = hacer(textos.map(parseFloat));
      if (!redonda) continue;
      const x = libre[fija][0] - redonda[fija][0], y = libre[fija][1] - redonda[fija][1];
      if (redonda.every((p, j) => Math.hypot(p[0] + x - libre[j][0], p[1] + y - libre[j][1]) <= ERROR_PX * porPixel)) return { textos, corrida: [tx + x, ty + y] };
    }
    return null;
  };
}

export type MedidasNuevas = ReadonlyMap<number, readonly string[]>;

/** Las mismas declaraciones con las medidas nuevas, por el número de su línea. */
export const conMedidas = (ds: readonly Declaracion[], medidas: MedidasNuevas): readonly Declaracion[] => medidas.size === 0 ? ds : ds.map((d): Declaracion => {
  const nuevas = medidas.get(d.fila);
  if (!nuevas) return d;
  if (d.tipo === "triangulo") return { ...d, datos: d.datos.map((x, i) => ({ ...x, texto: nuevas[i] })) };
  if (d.tipo === "cuadrilatero") return { ...d, datos: d.datos.map((x, i) => ({ ...x, texto: nuevas[i] })) };
  return d.tipo === "regular" ? { ...d, dato: { ...d.dato, texto: nuevas[0] } } : d;
});

/** El bloque con las medidas nuevas, sin tocar nada más de cada línea. */
export function escribirMedidas(source: string, ds: readonly Declaracion[], medidas: MedidasNuevas): string {
  let i = 0;
  return source.split("\n").map((linea) => {
    if (i >= ds.length || leerLinea(linea)?.escrita !== ds[i].escrita) return linea;
    const d = ds[i++], nuevas = medidas.get(d.fila);
    if (!nuevas || !tieneMedidas(d)) return linea;
    let salida = "", desde = 0;
    datosDe(d).forEach((x, n) => {
      const igual = linea.indexOf("=", desde), en = linea.indexOf(x.texto, d.tipo === "regular" && igual < 0 ? desde : igual + 1);
      if (en < 0) return;
      salida += linea.slice(desde, en) + nuevas[n];
      desde = en + x.texto.length;
    });
    return salida + linea.slice(desde);
  }).join("\n");
}
