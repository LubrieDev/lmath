// De un trazo dibujado a mano a la función que mejor lo describe. Cada familia separa sus
// parámetros no lineales, que se buscan, de los lineales, que salen por mínimos cuadrados; después
// se redondea todo lo que el pulso de una mano no distingue, para que quede una fórmula legible.

export type Punto = readonly [number, number];
export type FamiliaTrazo =
  | "constante" | "recta" | "parabola" | "cubica" | "polinomio" | "seno" | "exponencial" | "logaritmo" | "raiz"
  | "hiperbola" | "absoluto" | "campana" | "logistica" | "circunferencia" | "elipse" | "poligono" | "parametrica";

export type FiguraTrazo = { readonly esquinas: readonly Punto[] } | { readonly centro: Punto; readonly radio: number };

export interface CandidatoTrazo {
  readonly familia: FamiliaTrazo;
  /** Las líneas que se escriben en el bloque; más de una solo en un polígono. */
  readonly lineas: readonly string[];
  /** Dónde se detiene el trazo sin salir de la vista; `null` si la figura ya es finita. */
  readonly cortes: CortesTrazo | null;
  /** De 0 a 1. */
  readonly ajuste: number;
  /** Los puntos de la fórmula a lo ancho de la vista, sin pasar de los límites que se le den. */
  readonly trazar: (min: number | null, max: number | null) => readonly Punto[];
  /** La misma forma como figura geométrica, si lo es. */
  readonly figura?: FiguraTrazo;
}

export interface CortesTrazo { readonly variable: "x" | "y"; readonly min: number | null; readonly max: number | null }

export interface VistaTrazo { readonly domX: readonly [number, number]; readonly domY: readonly [number, number] }
interface EscalaVista { readonly ancho: number; readonly alto: number }

// ── Números y LaTeX ────────────────────────────────────────────────────────────────────

export const cifras = (v: number, n: number): number => Number(v.toPrecision(n));

export function texto(v: number, n = 6): string {
  const s = String(cifras(v, n));
  if (!s.includes("e")) return s;
  const [m, e] = s.split("e");
  return `${m} \\cdot 10^{${Number(e)}}`;
}

/** `[coeficiente, "x^2"]` → `2x^2 - x + 1`. */
export function sumaLatex(terminos: readonly (readonly [number, string])[], maximo = 6): string {
  let s = "";
  for (const [c, tex] of terminos) {
    if (c === 0) continue;
    const abs = Math.abs(c), n = abs === 1 && tex ? "" : texto(abs, maximo);
    s += `${c < 0 ? (s ? " - " : "-") : s ? " + " : ""}${n}${n && /^\d/.test(tex) ? " \\cdot " : ""}${tex}`;
  }
  return s || "0";
}

const desplazada = (v: string, h: number): string => sumaLatex([[1, v], [-h, ""]]);

/** De más simple a más preciso: el primero que no estropee el ajuste es el que se escribe. */
function redondeos(v: number): number[] {
  return [0, Math.round(v), Math.round(v * 2) / 2, ...[1, 2, 3, 4, 6].map((n) => cifras(v, n))]
    .filter((c, i, l) => l.indexOf(c) === i && (c !== 0 || i === 0));
}

// ── Mínimos cuadrados ──────────────────────────────────────────────────────────────────

/** Resuelve `Σ cᵢ·colᵢ ≈ y` dejando quietos los coeficientes ya fijados. */
export function lineales(columnas: readonly (readonly number[])[], y: readonly number[], fijos: readonly (number | null)[]): number[] | null {
  const libres = columnas.map((_, i) => i).filter((i) => fijos[i] === null || fijos[i] === undefined);
  const resto = y.map((v, k) => v - columnas.reduce((s, c, i) => s + (fijos[i] ?? 0) * c[k], 0));
  const escala = libres.map((i) => Math.hypot(...columnas[i]) || 1);
  const m = libres.map((i, p) => [
    ...libres.map((j, q) => columnas[i].reduce((s, v, k) => s + v * columnas[j][k], 0) / escala[p] / escala[q]),
    columnas[i].reduce((s, v, k) => s + v * resto[k], 0) / escala[p],
  ]);
  const n = libres.length;
  for (let c = 0; c < n; c++) {
    let mejor = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[mejor][c])) mejor = r;
    [m[c], m[mejor]] = [m[mejor], m[c]];
    if (!(Math.abs(m[c][c]) > 1e-11)) return null;
    for (let r = 0; r < n; r++) if (r !== c) {
      const k = m[r][c] / m[c][c];
      for (let j = c; j <= n; j++) m[r][j] -= k * m[c][j];
    }
  }
  const sale = columnas.map((_, i) => fijos[i] ?? 0);
  libres.forEach((i, p) => { sale[i] = m[p][n] / m[p][p] / escala[p]; });
  return sale.every(Number.isFinite) ? sale : null;
}

interface Familia {
  readonly nombre: FamiliaTrazo;
  readonly base: (x: number, t: readonly number[]) => number[];
  readonly semillas: readonly (readonly number[])[];
  /** Coste de cada solución: cuántos números hay que escribir. */
  readonly peso: number;
  readonly latex: (c: readonly number[], t: readonly number[], v: string) => string;
  readonly valida?: (t: readonly number[], c: readonly number[]) => boolean;
}

interface Solucion { readonly t: readonly number[]; readonly c: readonly number[]; readonly error: number }

function resolver(f: Familia, xs: readonly number[], ys: readonly number[], t: readonly number[], fijos: readonly (number | null)[] = []): Solucion | null {
  const filas = xs.map((x) => f.base(x, t));
  if (!filas.every((fila) => fila.every(Number.isFinite))) return null;
  const c = lineales(filas[0].map((_, i) => filas.map((fila) => fila[i])), ys, fijos);
  if (!c || (f.valida && !f.valida(t, c))) return null;
  const error = Math.sqrt(filas.reduce((s, fila, k) => s + (fila.reduce((a, v, i) => a + v * c[i], 0) - ys[k]) ** 2, 0) / xs.length);
  return Number.isFinite(error) ? { t, c, error } : null;
}

/** Búsqueda por ejes con paso decreciente sobre los parámetros no lineales que sigan libres. */
function afinar(f: Familia, xs: readonly number[], ys: readonly number[], inicio: Solucion, quietos: readonly boolean[], ancho: number): Solucion {
  let mejor = inicio;
  const paso = inicio.t.map((v) => Math.max(Math.abs(v) * 0.15, ancho * 0.02));
  for (let vuelta = 0; vuelta < 90; vuelta++) {
    let mejora = false;
    inicio.t.forEach((_, i) => {
      if (quietos[i]) return;
      for (const signo of [1, -1]) {
        const t = [...mejor.t];
        t[i] += signo * paso[i];
        const s = resolver(f, xs, ys, t);
        if (s && s.error < mejor.error) { mejor = s; mejora = true; break; }
      }
    });
    if (!mejora) for (let i = 0; i < paso.length; i++) paso[i] *= 0.5;
  }
  return mejor;
}

function redondear(f: Familia, xs: readonly number[], ys: readonly number[], optima: Solucion, tolerancia: number, ancho: number): Solucion {
  const tope = Math.max(1.4 * optima.error, tolerancia);
  let actual = optima;
  const quietos = optima.t.map(() => false);
  for (let i = 0; i < optima.t.length; i++) {
    quietos[i] = true;
    for (const v of redondeos(actual.t[i])) {
      const s = resolver(f, xs, ys, actual.t.map((w, k) => k === i ? v : w));
      const libre = s && quietos.includes(false) ? afinar(f, xs, ys, s, quietos, ancho) : s;
      if (libre && libre.error <= tope) { actual = libre; break; }
    }
  }
  const fijos: (number | null)[] = optima.c.map(() => null);
  for (let i = 0; i < fijos.length; i++) {
    for (const v of redondeos(actual.c[i])) {
      fijos[i] = v;
      const s = resolver(f, xs, ys, actual.t, fijos);
      if (s && s.error <= tope) { actual = s; break; }
      fijos[i] = actual.c[i];
    }
  }
  return actual;
}

function sobraElPrimero(f: Familia, xs: readonly number[], ys: readonly number[], tope: number): boolean {
  const s = resolver({ ...f, valida: undefined }, xs, ys, [], [0]);
  return s !== null && s.error <= tope;
}

// ── Familias de funciones ──────────────────────────────────────────────────────────────

const potencia = (v: string, n: number): string => n === 0 ? "" : n === 1 ? v : `${v}^{${n}}`;

function polinomio(nombre: FamiliaTrazo, grado: number): Familia {
  const grados = Array.from({ length: grado + 1 }, (_, i) => grado - i);
  return {
    nombre, peso: grado + 1, semillas: [[]],
    base: (x) => grados.map((n) => x ** n),
    latex: (c, _t, v) => sumaLatex(grados.map((n, i) => [c[i], potencia(v, n)] as const)),
    valida: grado === 0 ? undefined : (_t, c) => c[0] !== 0,
  };
}

function familias(x0: number, x1: number): Familia[] {
  const W = x1 - x0, serie = (n: number, f: (i: number) => number[]) => Array.from({ length: n }, (_, i) => f(i));
  const fuera = [0.01, 0.05, 0.15, 0.4, 1, 2.5].map((k) => k * W);
  const cerca = ([h]: readonly number[], c: readonly number[]): boolean => c[0] !== 0 && h > x0 - 3 * W && h < x1 + 3 * W;
  return [
    polinomio("constante", 0), polinomio("recta", 1), polinomio("parabola", 2), polinomio("cubica", 3),
    polinomio("polinomio", 4), polinomio("polinomio", 5),
    {
      nombre: "seno", peso: 4, base: (x, [w, h]) => [Math.sin(w * x + h), 1],
      semillas: serie(26, (i) => [Math.PI * (0.9 + 0.55 * i) / W]).flatMap(([w]) => [0, 1, 2, 3].map((k) => [w, k * Math.PI / 4 - w * x0])),
      valida: ([w], c) => c[0] !== 0 && w * W > 0.8 * Math.PI,
      latex: (c, [w, h], v) => sumaLatex([[c[0], `\\sin\\left(${sumaLatex([[w, v], [h, ""]])}\\right)`], [c[1], ""]]),
    },
    {
      nombre: "exponencial", peso: 3, base: (x, [b]) => [Math.exp(b * x), 1], valida: ([b], c) => Math.abs(b) * W > 0.35 && c[0] !== 0,
      semillas: [0.4, 1, 2, 4, 7, 12].flatMap((k) => [[k / W], [-k / W]]),
      latex: (c, [b], v) => sumaLatex([[c[0], `e^{${sumaLatex([[b, v]])}}`], [c[1], ""]]),
    },
    {
      nombre: "logaritmo", peso: 3, base: (x, [h]) => [Math.log(x - h), 1], valida: cerca,
      semillas: fuera.map((d) => [x0 - d]),
      latex: (c, [h], v) => sumaLatex([[c[0], `\\ln\\left(${desplazada(v, h)}\\right)`], [c[1], ""]]),
    },
    {
      nombre: "raiz", peso: 3, base: (x, [h]) => [Math.sqrt(x - h), 1], valida: cerca, semillas: [0, ...fuera].map((d) => [x0 - d]),
      latex: (c, [h], v) => sumaLatex([[c[0], `\\sqrt{${desplazada(v, h)}}`], [c[1], ""]]),
    },
    {
      nombre: "raiz", peso: 3.2, base: (x, [h]) => [Math.sqrt(h - x), 1], valida: cerca, semillas: [0, ...fuera].map((d) => [x1 + d]),
      latex: (c, [h], v) => sumaLatex([[c[0], `\\sqrt{${h === 0 ? `-${v}` : `${texto(h)} - ${v}`}}`], [c[1], ""]]),
    },
    {
      nombre: "hiperbola", peso: 3.2, base: (x, [h]) => [1 / (x - h), 1],
      semillas: fuera.flatMap((d) => [[x0 - d], [x1 + d]]), valida: ([h], c) => cerca([h], c) && (h < x0 || h > x1),
      latex: (c, [h], v) => sumaLatex([[Math.sign(c[0]), `\\frac{${texto(Math.abs(c[0]))}}{${desplazada(v, h)}}`], [c[1], ""]]),
    },
    {
      nombre: "absoluto", peso: 3, base: (x, [h]) => [Math.abs(x - h), 1], semillas: serie(9, (i) => [x0 + W * (i + 1) / 10]),
      valida: ([h], c) => c[0] !== 0 && h > x0 + 0.05 * W && h < x1 - 0.05 * W,
      latex: (c, [h], v) => sumaLatex([[c[0], `\\left|${desplazada(v, h)}\\right|`], [c[1], ""]]),
    },
    {
      nombre: "campana", peso: 4, base: (x, [m, k]) => [Math.exp(-k * (x - m) ** 2), 1],
      semillas: serie(7, (i) => [x0 + W * (i + 1) / 8]).flatMap(([m]) => [4, 12, 40, 120].map((k) => [m, k / W / W])),
      valida: ([m, k], c) => c[0] !== 0 && k * W * W > 6 && m > x0 && m < x1,
      latex: (c, [m, k], v) => sumaLatex([[c[0], `e^{-${k === 1 ? "" : texto(k)}${m === 0 ? v : `\\left(${desplazada(v, m)}\\right)`}^{2}}`], [c[1], ""]]),
    },
    {
      nombre: "logistica", peso: 4, base: (x, [m, k]) => [1 / (1 + Math.exp(-k * (x - m))), 1],
      semillas: serie(5, (i) => [x0 + W * (i + 1) / 6]).flatMap(([m]) => [6, 12, 25].map((k) => [m, k / W])),
      valida: ([m, k], c) => c[0] !== 0 && k * W > 5 && m > x0 && m < x1,
      latex: (c, [m, k], v) => sumaLatex([[Math.sign(c[0]),
        `\\frac{${texto(Math.abs(c[0]))}}{1 + e^{${m === 0 ? sumaLatex([[-k, v]]) : `-${k === 1 ? "" : texto(k)}\\left(${desplazada(v, m)}\\right)`}}}`], [c[1], ""]]),
    },
  ];
}

const PENALIZACION = 0.22;

interface Puntuado extends CandidatoTrazo { readonly nota: number }
const puntuar = (error: number, peso: number): number => Math.log(error + 0.004) + PENALIZACION * peso;

const HASTA_EL_BORDE = 0.05;
const PULSO = 0.02;
const MUESTRAS_VISTA = 400;

/** Un trazo que apunta al borde y casi lo toca se cortó por falta de lienzo, no porque la curva acabe ahí. */
function saleDeLaVista(final: Punto, previo: Punto, { domX, domY }: VistaTrazo): boolean {
  const u = [(final[0] - domX[0]) / (domX[1] - domX[0]), (final[1] - domY[0]) / (domY[1] - domY[0])];
  const d = [(final[0] - previo[0]) / (domX[1] - domX[0]), (final[1] - previo[1]) / (domY[1] - domY[0])];
  const largo = Math.hypot(d[0], d[1]) || 1;
  return u.some((v, i) => { const q = v + HASTA_EL_BORDE * d[i] / largo; return q <= 0 || q >= 1; });
}

/** El número más redondo que queda, sobre la curva, a menos de un temblor de donde se levantó el lápiz. */
function redondearCorte(q: number, f: (x: number) => number, vista: EscalaVista): number {
  const lejos = (r: number): number => Math.hypot((r - q) / vista.ancho, (f(r) - f(q)) / vista.alto);
  for (let e = Math.ceil(Math.log10(vista.ancho)), n = 0; n < 8; e--, n++) {
    for (const k of [1, 0.5]) {
      const paso = k * 10 ** e, r = Number((Math.round(q / paso) * paso).toPrecision(12));
      if (lejos(r) <= PULSO) return r;
    }
  }
  return cifras(q, 4);
}

function ajustarFuncion(puntos: readonly Punto[], limites: VistaTrazo, girada: boolean): Puntuado[] {
  const [desde, hasta] = limites.domX, vista: EscalaVista = { ancho: hasta - desde, alto: limites.domY[1] - limites.domY[0] };
  const enOrden = [...puntos].sort((a, b) => a[0] - b[0]);
  const xs = enOrden.map((p) => p[0]), ys = enOrden.map((p) => p[1]);
  const x0 = xs[0], x1 = xs[xs.length - 1], ancho = x1 - x0;
  const alto = Math.max(Math.max(...ys) - Math.min(...ys), 0.12 * vista.alto), [v, w] = girada ? ["y", "x"] : ["x", "y"];
  const n = enOrden.length, tramo = Math.ceil(0.05 * n);
  const cortado = [!saleDeLaVista(enOrden[0], enOrden[tramo], limites), !saleDeLaVista(enOrden[n - 1], enOrden[n - 1 - tramo], limites)];
  return familias(x0, x1).flatMap((f): Puntuado[] => {
    const pruebas = f.semillas.map((t) => resolver(f, xs, ys, t)).filter((s): s is Solucion => s !== null)
      .sort((a, b) => a.error - b.error).slice(0, 3)
      .map((s) => s.t.length ? afinar(f, xs, ys, s, s.t.map(() => false), ancho) : s).sort((a, b) => a.error - b.error);
    if (!pruebas.length || pruebas[0].error > 0.12 * alto) return [];
    const s = redondear(f, xs, ys, pruebas[0], 0.013 * alto, ancho);
    // Si el término que da nombre a la familia sobra, la curva es de otra más simple.
    if (f.valida && f.semillas[0].length === 0 && sobraElPrimero(f, xs, ys, Math.max(1.4 * pruebas[0].error, 0.013 * alto))) return [];
    const linea = `${w} = ${f.latex(s.c, s.t, v)}`;
    const valor = (x: number): number => f.base(x, s.t).reduce((a, b, k) => a + b * s.c[k], 0);
    const corte = (lado: 0 | 1): number | null => {
      const q = lado ? x1 : x0;
      // Una raíz o un logaritmo ya terminan solos donde se acaba su dominio.
      const acabaSola = !Number.isFinite(valor(q + (lado ? 1 : -1) * PULSO * vista.ancho));
      return cortado[lado] && !acabaSola ? redondearCorte(q, valor, vista) : null;
    };
    const trazar = (min: number | null, max: number | null): Punto[] => {
      const a = min ?? Math.min(desde, x0), b = max ?? Math.max(hasta, x1);
      return Array.from({ length: MUESTRAS_VISTA + 1 }, (_, i): Punto => {
        const x = a + (b - a) * i / MUESTRAS_VISTA, y = valor(x);
        return girada ? [y, x] : [x, y];
      });
    };
    return [{
      familia: f.nombre, lineas: [linea], cortes: { variable: girada ? "y" : "x", min: corte(0), max: corte(1) },
      ajuste: Math.max(0, 1 - (s.error / (0.29 * alto)) ** 2), trazar, nota: puntuar(s.error / alto, f.peso + (girada ? 0.5 : 0)),
    }];
  });
}

// ── Figuras y curvas que no son funciones ──────────────────────────────────────────────

function distancia([x, y]: Punto, [ax, ay]: Punto, [bx, by]: Punto): number {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
  const k = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)) : 0;
  return Math.hypot(x - ax - k * dx, y - ay - k * dy);
}

function errorFigura(puntos: readonly Punto[], figura: readonly Punto[]): number {
  let s = 0;
  for (const p of puntos) {
    let d = Infinity;
    for (let i = 1; i < figura.length; i++) d = Math.min(d, distancia(p, figura[i - 1], figura[i]));
    s += d * d;
  }
  return Math.sqrt(s / puntos.length);
}

const vuelta = (f: (t: number) => Punto, n = 180, hasta = 2 * Math.PI): Punto[] => Array.from({ length: n + 1 }, (_, i) => f(hasta * i / n));

/** El primer redondeo de los números que no aleja la figura del trazo. */
function redondearFigura(valores: readonly number[], error: (v: readonly number[]) => number, tolerancia: number): { v: number[]; error: number } {
  const v = [...valores], tope = Math.max(1.12 * error(v), tolerancia);
  valores.forEach((_, i) => {
    for (const r of redondeos(v[i])) {
      const prueba = v.map((w, k) => k === i ? r : w);
      if (error(prueba) <= tope) { v[i] = r; break; }
    }
  });
  return { v, error: error(v) };
}

function vertices(puntos: readonly Punto[], tolerancia: number): number[] {
  const quedan = new Set([0, puntos.length - 1]);
  const partir = (a: number, b: number): void => {
    let peor = tolerancia, corte = -1;
    for (let i = a + 1; i < b; i++) {
      const d = distancia(puntos[i], puntos[a], puntos[b]);
      if (d > peor) { peor = d; corte = i; }
    }
    if (corte < 0) return;
    quedan.add(corte); partir(a, corte); partir(corte, b);
  };
  partir(0, puntos.length - 1);
  return [...quedan].sort((a, b) => a - b);
}

function poligono(puntos: readonly Punto[], tam: number): { esquinas: Punto[]; error: number } | null {
  const c: Punto = [puntos.reduce((s, p) => s + p[0], 0) / puntos.length, puntos.reduce((s, p) => s + p[1], 0) / puntos.length];
  // Se empieza en la esquina más lejana del centro: el trazo pudo arrancar a mitad de un lado.
  const lejos = puntos.reduce((m, p, i) => Math.hypot(p[0] - c[0], p[1] - c[1]) > Math.hypot(puntos[m][0] - c[0], puntos[m][1] - c[1]) ? i : m, 0);
  const vueltas = [...puntos.slice(lejos), ...puntos.slice(0, lejos), puntos[lejos]];
  const cortes = vertices(vueltas, 0.055 * tam);
  const n = cortes.length - 1;
  if (n < 3 || n > 6) return null;
  // Cada lado es la recta de mínimos cuadrados de sus puntos y cada esquina, el cruce de dos lados.
  const lados = cortes.slice(1).map((hasta, i) => {
    const largo = hasta - cortes[i], m = Math.floor(largo * 0.12), tramo = vueltas.slice(cortes[i] + m, hasta - m + 1);
    const cx = tramo.reduce((s, p) => s + p[0], 0) / tramo.length, cy = tramo.reduce((s, p) => s + p[1], 0) / tramo.length;
    let xx = 0, xy = 0, yy = 0;
    for (const [x, y] of tramo) { xx += (x - cx) ** 2; xy += (x - cx) * (y - cy); yy += (y - cy) ** 2; }
    const a = Math.atan2(2 * xy, xx - yy) / 2;
    return { p: [cx, cy] as Punto, d: [Math.cos(a), Math.sin(a)] as Punto };
  });
  const esquinas = lados.map((b, i): Punto => {
    const a = lados[(i + n - 1) % n], det = a.d[0] * b.d[1] - a.d[1] * b.d[0], origen = vueltas[cortes[i]];
    if (Math.abs(det) < 0.15) return origen;
    const k = ((b.p[0] - a.p[0]) * b.d[1] - (b.p[1] - a.p[1]) * b.d[0]) / det;
    const q: Punto = [a.p[0] + k * a.d[0], a.p[1] + k * a.d[1]];
    return Math.hypot(q[0] - origen[0], q[1] - origen[1]) < 0.12 * tam ? q : origen;
  });
  const cerrar = (v: readonly number[]): Punto[] => Array.from({ length: n + 1 }, (_, i) => [v[2 * (i % n)], v[2 * (i % n) + 1]]);
  const r = redondearFigura(esquinas.flat(), (v) => errorFigura(puntos, cerrar(v)), 0.012 * tam);
  return { esquinas: cerrar(r.v).slice(0, n), error: r.error };
}

function ladoLatex([ax, ay]: Punto, [bx, by]: Punto): string {
  if (ax === bx) return `x = ${texto(ax)} {${texto(Math.min(ay, by))} \\leq y \\leq ${texto(Math.max(ay, by))}}`;
  const m = (by - ay) / (bx - ax);
  return `y = ${sumaLatex([[cifras(m, 5), "x"], [cifras(ay - m * ax, 5) || 0, ""]])} {${texto(Math.min(ax, bx))} \\leq x \\leq ${texto(Math.max(ax, bx))}}`;
}

function parametrica(puntos: readonly Punto[], cerrada: boolean, tam: number): Puntuado | null {
  const largos = [0];
  for (let i = 1; i < puntos.length; i++) largos.push(largos[i - 1] + Math.hypot(puntos[i][0] - puntos[i - 1][0], puntos[i][1] - puntos[i - 1][1]));
  const total = largos[largos.length - 1], hasta = cerrada ? 2 * Math.PI : 1;
  const ts = largos.map((l) => hasta * l / total);
  let elegido: Puntuado | null = null;
  for (let n = cerrada ? 1 : 2; n <= (cerrada ? 8 : 6); n++) {
    const base = cerrada
      ? (t: number) => [1, ...Array.from({ length: n }, (_, k) => [Math.cos((k + 1) * t), Math.sin((k + 1) * t)]).flat()]
      : (t: number) => Array.from({ length: n + 1 }, (_, k) => t ** k);
    const nombres = cerrada
      ? ["", ...Array.from({ length: n }, (_, k) => [`\\cos ${k ? `${k + 1}t` : "t"}`, `\\sin ${k ? `${k + 1}t` : "t"}`]).flat()]
      : Array.from({ length: n + 1 }, (_, k) => potencia("t", k));
    const filas = ts.map(base), columnas = filas[0].map((_, i) => filas.map((f) => f[i]));
    const coef = [0, 1].map((e) => lineales(columnas, puntos.map((p) => p[e]), [])?.map((c) => {
      const paso = 10 ** Math.floor(Math.log10(0.004 * tam));
      return cifras(Math.round(c / paso) * paso, 6);
    }));
    if (!coef[0] || !coef[1]) break;
    const [cx, cy] = [coef[0], coef[1]];
    const muestras = vuelta((t) => { const b = base(t); return [b.reduce((s, v, i) => s + v * cx[i], 0), b.reduce((s, v, i) => s + v * cy[i], 0)]; }, 240, hasta);
    const error = errorFigura(puntos, muestras) / tam;
    const orden = nombres.map((_, i) => cerrada ? (i + 1) % nombres.length : nombres.length - 1 - i);
    const [ex, ey] = [cx, cy].map((c) => sumaLatex(orden.map((i) => [c[i], nombres[i]] as const)));
    elegido = {
      familia: "parametrica", lineas: [`(${ex}, ${ey}) {0 \\leq t \\leq ${cerrada ? "2\\pi" : "1"}}`], cortes: null,
      ajuste: Math.max(0, 1 - (error / 0.29) ** 2), trazar: () => muestras, nota: puntuar(error, 5 + n),
    };
    if (error < 0.012) break;
  }
  return elegido;
}

function ajustarCerrada(puntos: readonly Punto[], tam: number): Puntuado[] {
  const xs = puntos.map((p) => p[0]), ys = puntos.map((p) => p[1]), sale: Puntuado[] = [];
  const anadir = (familia: FamiliaTrazo, lineas: string[], error: number, peso: number, muestras: Punto[], figura?: FiguraTrazo): void => {
    const e = error / tam;
    if (e < 0.08) sale.push({ familia, lineas, cortes: null, ajuste: Math.max(0, 1 - (e / 0.29) ** 2), trazar: () => muestras, nota: puntuar(e, peso), ...(figura ? { figura } : {}) });
  };
  const uno = xs.map(() => 1), cuadrado = (c: string, h: number): string => h === 0 ? `${c}^{2}` : `\\left(${desplazada(c, h)}\\right)^{2}`;
  const circ = lineales([xs, ys, uno], xs.map((x, i) => x * x + ys[i] ** 2), []);
  if (circ) {
    const h = circ[0] / 2, k = circ[1] / 2, r2 = circ[2] + h * h + k * k;
    if (r2 > 0) {
      const figura = (v: readonly number[]): Punto[] => vuelta((t) => [v[0] + v[2] * Math.cos(t), v[1] + v[2] * Math.sin(t)]);
      const r = redondearFigura([h, k, Math.sqrt(r2)], (v) => errorFigura(puntos, figura(v)), 0.01 * tam);
      anadir("circunferencia", [`${cuadrado("x", r.v[0])} + ${cuadrado("y", r.v[1])} = ${texto(r.v[2] ** 2)}`], r.error, 3, figura(r.v), { centro: [r.v[0], r.v[1]], radio: r.v[2] });
    }
  }
  const el = lineales([xs.map((x) => x * x), ys.map((y) => y * y), xs, ys], uno, []);
  if (el && el[0] * el[1] > 0) {
    const h = -el[2] / 2 / el[0], k = -el[3] / 2 / el[1], s = 1 + el[0] * h * h + el[1] * k * k;
    if (s / el[0] > 0 && s / el[1] > 0) {
      const figura = (v: readonly number[]): Punto[] => vuelta((t) => [v[0] + v[2] * Math.cos(t), v[1] + v[3] * Math.sin(t)]);
      const r = redondearFigura([h, k, Math.sqrt(s / el[0]), Math.sqrt(s / el[1])], (v) => errorFigura(puntos, figura(v)), 0.01 * tam);
      if (r.v[2] !== r.v[3])
        anadir("elipse", [`\\frac{${cuadrado("x", r.v[0])}}{${texto(r.v[2] ** 2)}} + \\frac{${cuadrado("y", r.v[1])}}{${texto(r.v[3] ** 2)}} = 1`], r.error, 4.5, figura(r.v));
    }
  }
  const pol = poligono(puntos, tam);
  if (pol) {
    const cerrado = [...pol.esquinas, pol.esquinas[0]];
    anadir("poligono", pol.esquinas.map((p, i) => ladoLatex(p, cerrado[i + 1])), pol.error, 3 + 0.4 * pol.esquinas.length, cerrado, { esquinas: pol.esquinas });
  }
  return sale;
}

// ── Entrada ────────────────────────────────────────────────────────────────────────────

/** Puntos a la misma distancia unos de otros: el ratón deja muchos más donde va despacio. */
function remuestrear(puntos: readonly Punto[], n: number, vista: EscalaVista): Punto[] {
  const d = (a: Punto, b: Punto): number => Math.hypot((a[0] - b[0]) / vista.ancho, (a[1] - b[1]) / vista.alto);
  const largos = [0];
  for (let i = 1; i < puntos.length; i++) largos.push(largos[i - 1] + d(puntos[i], puntos[i - 1]));
  const total = largos[largos.length - 1], sale: Punto[] = [];
  for (let k = 0, i = 1; k < n; k++) {
    const l = total * k / (n - 1);
    while (i < puntos.length - 1 && largos[i] < l) i++;
    const u = largos[i] > largos[i - 1] ? Math.min(1, (l - largos[i - 1]) / (largos[i] - largos[i - 1])) : 0;
    sale.push([puntos[i - 1][0] + u * (puntos[i][0] - puntos[i - 1][0]), puntos[i - 1][1] + u * (puntos[i][1] - puntos[i - 1][1])]);
  }
  return sale;
}

/** Cuánto retrocede el trazo en un eje, de 0 (nunca) a 1. */
function retroceso(puntos: readonly Punto[], e: 0 | 1): number {
  let mas = 0, menos = 0;
  for (let i = 1; i < puntos.length; i++) { const d = puntos[i][e] - puntos[i - 1][e]; if (d > 0) mas += d; else menos -= d; }
  return mas + menos === 0 ? 1 : Math.min(mas, menos) / (mas + menos);
}

const MAX_CANDIDATOS = 4;

/** `x \\leq 2`, tal como se escribe en el bloque; vacío si no hay límites. */
export function condicionDe({ variable, min, max }: CortesTrazo): string {
  if (min !== null && max !== null) return `${texto(min)} \\leq ${variable} \\leq ${texto(max)}`;
  if (max !== null) return `${variable} \\leq ${texto(max)}`;
  return min === null ? "" : `${variable} \\geq ${texto(min)}`;
}

export function intervaloDe({ min, max }: CortesTrazo): string {
  return `${min === null ? "\\left(-\\infty" : `\\left[${texto(min)}`},\\ ${max === null ? "{+\\infty}\\right)" : `${texto(max)}\\right]`}`;
}

/** Las fórmulas que mejor describen el trazo, de más a menos probable. */
export function ajustarTrazo(trazo: readonly Punto[], limites: VistaTrazo): readonly CandidatoTrazo[] {
  const vista: EscalaVista = { ancho: limites.domX[1] - limites.domX[0], alto: limites.domY[1] - limites.domY[0] };
  const limpios = trazo.filter((p, i) => p.every(Number.isFinite) && (i === 0 || p[0] !== trazo[i - 1][0] || p[1] !== trazo[i - 1][1]));
  if (limpios.length < 4) return [];
  const puntos = remuestrear(limpios, 120, vista);
  const rango = ([0, 1] as const).map((e) => Math.max(...puntos.map((p) => p[e])) - Math.min(...puntos.map((p) => p[e])));
  if (rango[0] < 0.02 * vista.ancho && rango[1] < 0.02 * vista.alto) return [];
  const tam = Math.max(...rango), [a, b] = [puntos[0], puntos[puntos.length - 1]];
  let sale: Puntuado[];
  if (retroceso(puntos, 0) < 0.04 && rango[0] > 0.05 * rango[1] * vista.ancho / vista.alto) sale = ajustarFuncion(puntos, limites, false);
  else if (retroceso(puntos, 1) < 0.04)
    sale = ajustarFuncion(puntos.map(([x, y]) => [y, x]), { domX: limites.domY, domY: limites.domX }, true);
  else {
    const cerrada = Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.3 * tam;
    const libre = parametrica(cerrada ? [...puntos, a] : puntos, cerrada, tam);
    sale = [...(cerrada ? ajustarCerrada(puntos, tam) : []), ...(libre ? [libre] : [])];
  }
  const vistas = new Set<string>(), mejor = Math.max(0, ...sale.map((c) => c.ajuste));
  return sale.sort((p, q) => p.nota - q.nota)
    .filter(({ ajuste }) => ajuste > mejor - 0.06)
    .filter(({ lineas }) => !vistas.has(lineas.join()) && vistas.add(lineas.join()))
    .slice(0, MAX_CANDIDATOS).map(({ nota: _nota, ...c }) => c);
}
