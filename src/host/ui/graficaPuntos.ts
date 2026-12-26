/** Una gráfica pequeña de puntos unidos, dibujada en SVG con los colores del bloque. */
export type Puntos = readonly (readonly [number, number] | null)[];
const ANCHO = 640, ALTO = 300, IZQUIERDA = 52, DERECHA = 14, ARRIBA = 14, ABAJO = 28, MARCAS = 6, PUNTOS_CON_MARCA = 40;

function marcas(a: number, b: number): number[] {
  const bruto = (b - a) / MARCAS, base = 10 ** Math.floor(Math.log10(bruto)), paso = [1, 2, 5, 10].map((k) => k * base).find((p) => p >= bruto)!, xs: number[] = [];
  for (let k = Math.ceil(a / paso - 1e-9); k * paso <= b + paso * 1e-9; k++) xs.push(k * paso);
  return xs;
}
const escrita = (n: number, paso: number): string => { const v = Math.abs(n) < paso * 1e-9 ? 0 : n; return Math.abs(v) >= 1e6 || (v !== 0 && Math.abs(v) < 1e-4) ? v.toExponential(1) : String(Number(v.toPrecision(6))); };
function limites(ns: readonly number[]): [number, number] {
  const a = Math.min(...ns), b = Math.max(...ns), aire = (b - a) * 0.05 || Math.abs(a) * 0.1 || 1;
  return [a - aire, b + aire];
}

export function pintarGraficaPuntos(padre: HTMLElement, series: readonly Puntos[], nombre: string): boolean {
  const todos = series.flat().filter((p): p is readonly [number, number] => p !== null);
  if (!todos.length) return false;
  const [x0, x1] = limites(todos.map((p) => p[0])), [y0, y1] = limites(todos.map((p) => p[1]));
  if (![x0, x1, y0, y1].every(Number.isFinite) || !(x1 > x0) || !(y1 > y0)) return false;
  const X = (x: number): number => IZQUIERDA + (x - x0) / (x1 - x0) * (ANCHO - IZQUIERDA - DERECHA), Y = (y: number): number => ALTO - ABAJO - (y - y0) / (y1 - y0) * (ALTO - ARRIBA - ABAJO), r = (n: number): string => n.toFixed(2);
  const svg = padre.createSvg("svg", { attr: { class: "lmath-puntos", viewBox: `0 0 ${ANCHO} ${ALTO}`, role: "img", "aria-label": nombre, direction: "ltr" } });
  const linea = (cls: string, d: string): void => { svg.createSvg("path", { attr: { class: cls, d } }); };
  const texto = (s: string, x: number, y: number, ancla: string): void => { const e = svg.createSvg("text", { attr: { x: r(x), y: r(y), "text-anchor": ancla } }); e.textContent = s; };
  const mx = marcas(x0, x1), my = marcas(y0, y1);
  for (const x of mx) { linea(Math.abs(x) < 1e-12 ? "lmath-puntos-eje" : "lmath-puntos-rejilla", `M${r(X(x))},${ARRIBA}V${ALTO - ABAJO}`); texto(escrita(x, mx[1] - mx[0] || 1), X(x), ALTO - 9, "middle"); }
  for (const y of my) { linea(Math.abs(y) < 1e-12 ? "lmath-puntos-eje" : "lmath-puntos-rejilla", `M${IZQUIERDA},${r(Y(y))}H${ANCHO - DERECHA}`); texto(escrita(y, my[1] - my[0] || 1), IZQUIERDA - 8, Y(y) + 4, "end"); }
  series.forEach((ps, i) => {
    const g = svg.createSvg("g", { attr: { class: "lmath-puntos-serie", style: `color: var(--lmath-curva-${i % 6 + 1})` } });
    let d = "", sigue = false;
    for (const p of ps) { if (p) d += `${sigue ? "L" : "M"}${r(X(p[0]))},${r(Y(p[1]))}`; sigue = p !== null; }
    g.createSvg("path", { attr: { d } });
    if (ps.length <= PUNTOS_CON_MARCA) for (const p of ps) if (p) g.createSvg("circle", { attr: { cx: r(X(p[0])), cy: r(Y(p[1])), r: "3" } });
  });
  return true;
}
