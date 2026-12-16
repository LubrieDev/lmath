import { esLista } from "../nucleo/lista";
import { type Expresion } from "../nucleo/expresion";
import { type Racional, CERO, UNO, negado } from "../../math/racional";
import { FalloProveedor, RecursosExactos, type OpcionesExactas, type EstadisticasExactas } from "../transformar/exactos/recursos";

export interface CertificadoLineal {
  readonly reducida: readonly (readonly Racional[])[];
  readonly transformacion: readonly (readonly Racional[])[];
  readonly inversaTransformacion: readonly (readonly Racional[])[];
  readonly pivotes: readonly number[];
}
export type ResultadoLinealExacto =
  | { readonly estado: "demostrada"; readonly tipo: "unica" | "familia"; readonly particular: readonly Racional[];
      readonly baseNucleo: readonly (readonly Racional[])[]; readonly rango: number; readonly certificado: CertificadoLineal;
      readonly estadisticas: EstadisticasExactas }
  | { readonly estado: "demostrada"; readonly tipo: "incompatible"; readonly rango: number; readonly certificado: CertificadoLineal;
      readonly estadisticas: EstadisticasExactas }
  | { readonly estado: "no-soportado" | "presupuesto" | "cancelado" | "entrada-invalida"; readonly motivo: string };

const MAX_DIMENSION = 24;
const identica = (n: number, r: RecursosExactos): Racional[][] => {
  r.reservar(n * n); return Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => i === j ? UNO : CERO));
};
function validar(a: readonly (readonly Racional[])[], b: readonly Racional[], r: RecursosExactos): Racional[][] {
  if (!esLista(a) || !esLista(b) || !a.length || a.length > MAX_DIMENSION || b.length !== a.length ||
      !esLista(a[0]) || !a[0].length || a[0].length > MAX_DIMENSION)
    throw new FalloProveedor("entrada-invalida", "dimensiones del sistema lineal");
  const n = a[0].length; r.reservar(a.length * (n + 1));
  return a.map((fila, i) => {
    if (!esLista(fila) || fila.length !== n) throw new FalloProveedor("entrada-invalida", "matriz irregular");
    return [...fila.map(q => r.entrada(q)), r.entrada(b[i])];
  });
}

/** La inversa de las operaciones de fila certifica que no se pierden ecuaciones.
 * Se devuelve una familia afín completa, no una lista de candidatos numéricos. */
export function resolverLinealExacto(a: readonly (readonly Racional[])[], b: readonly Racional[], opciones: OpcionesExactas = {}): ResultadoLinealExacto {
  try {
    const r = new RecursosExactos(opciones), t = validar(a, b, r), m = t.length, n = a[0].length;
    const e = identica(m, r), inv = identica(m, r), pivotes: number[] = [];
    let fila = 0;
    for (let col = 0; col < n && fila < m; col++) {
      r.paso(); const p = t.findIndex((f, i) => i >= fila && f[col].n !== 0n);
      if (p < 0) continue;
      [t[fila], t[p]] = [t[p], t[fila]]; [e[fila], e[p]] = [e[p], e[fila]];
      for (const f of inv) [f[fila], f[p]] = [f[p], f[fila]];
      const pivot = t[fila][col];
      for (let j = 0; j <= n; j++) t[fila][j] = r.cociente(t[fila][j], pivot);
      for (let j = 0; j < m; j++) { e[fila][j] = r.cociente(e[fila][j], pivot); inv[j][fila] = r.producto(inv[j][fila], pivot); }
      for (let i = 0; i < m; i++) {
        if (i === fila || t[i][col].n === 0n) continue;
        const k = t[i][col];
        for (let j = 0; j <= n; j++) t[i][j] = r.suma(t[i][j], negado(r.producto(k, t[fila][j])));
        for (let j = 0; j < m; j++) e[i][j] = r.suma(e[i][j], negado(r.producto(k, e[fila][j])));
        // E'=(I-k*e_i*e_f^T)E: E'^{-1}=E^{-1}(I+k*e_i*e_f^T).
        for (let j = 0; j < m; j++) inv[j][fila] = r.suma(inv[j][fila], r.producto(k, inv[j][i]));
      }
      pivotes.push(col); fila++;
    }
    const certificado: CertificadoLineal = { reducida: t, transformacion: e, inversaTransformacion: inv, pivotes };
    if (t.some(f => f.slice(0, n).every(q => q.n === 0n) && f[n].n !== 0n))
      return { estado: "demostrada", tipo: "incompatible", rango: fila, certificado, estadisticas: { ...r.estadisticas } };
    const particular = r.ceros(n), baseNucleo: Racional[][] = [];
    pivotes.forEach((p, i) => { particular[p] = t[i][n]; });
    for (let j = 0; j < n; j++) {
      if (pivotes.includes(j)) continue;
      const v = r.ceros(n); v[j] = UNO; pivotes.forEach((p, i) => { v[p] = negado(t[i][j]); }); baseNucleo.push(v);
    }
    return { estado: "demostrada", tipo: baseNucleo.length ? "familia" : "unica", particular, baseNucleo, rango: fila,
      certificado, estadisticas: { ...r.estadisticas } };
  } catch (error) {
    if (error instanceof FalloProveedor) return { estado: error.estado, motivo: error.message };
    throw error;
  }
}

/** Comprueba identidades matriciales y la forma reducida; no vuelve a ejecutar el generador. */
export function verificarLinealExacto(a: readonly (readonly Racional[])[], b: readonly Racional[], resultado: ResultadoLinealExacto, opciones: OpcionesExactas = {}): boolean {
  try {
    if (resultado.estado !== "demostrada") return false;
    const r = new RecursosExactos(opciones), original = validar(a, b, r), m = a.length, n = a[0].length;
    const { reducida: t, transformacion: e, inversaTransformacion: inv, pivotes } = resultado.certificado;
    if (pivotes.length > Math.min(m, n) || resultado.rango !== pivotes.length ||
        pivotes.some((p, i) => !Number.isSafeInteger(p) || p < 0 || p >= n || (i > 0 && p <= pivotes[i - 1]))) return false;
    for (const [matriz, cols] of [[t, n + 1], [e, m], [inv, m]] as const) {
      if (matriz.length !== m || matriz.some(f => f.length !== cols)) return false;
      matriz.forEach(f => f.forEach(q => r.entrada(q)));
    }
    const igual = (u: Racional, v: Racional): boolean => u.n === v.n && u.d === v.d;
    const entradaProducto = (izq: readonly (readonly Racional[])[], der: readonly (readonly Racional[])[], i: number, j: number): Racional =>
      izq[i].reduce((s, q, k) => r.suma(s, r.producto(q, der[k][j])), CERO);
    for (let i = 0; i < m; i++) {
      for (let j = 0; j < m; j++) if (!igual(entradaProducto(e, inv, i, j), i === j ? UNO : CERO)) return false;
      for (let j = 0; j <= n; j++) if (!igual(entradaProducto(e, original, i, j), t[i][j])) return false;
    }
    for (let i = 0; i < pivotes.length; i++) {
      const p = pivotes[i];
      if (t[i].slice(0, p).some(q => q.n !== 0n)) return false;
      for (let k = 0; k < m; k++) if (!igual(t[k][p], k === i ? UNO : CERO)) return false;
    }
    if (t.slice(pivotes.length).some(f => f.slice(0, n).some(q => q.n !== 0n))) return false;
    const incompatible = t.some(f => f.slice(0, n).every(q => q.n === 0n) && f[n].n !== 0n);
    if (resultado.tipo === "incompatible") return incompatible;
    if (incompatible || resultado.particular.length !== n || resultado.baseNucleo.length !== n - pivotes.length ||
        (resultado.tipo === "unica") !== (pivotes.length === n)) return false;
    const libres = Array.from({ length: n }, (_, i) => i).filter(i => !pivotes.includes(i));
    const vectores = [resultado.particular, ...resultado.baseNucleo];
    for (const [indice, v] of vectores.entries()) {
      if (v.length !== n) return false;
      v.forEach(q => r.entrada(q));
      for (let i = 0; i < m; i++) {
        const s = a[i].reduce((s, q, j) => r.suma(s, r.producto(q, v[j])), CERO);
        if (!igual(s, indice === 0 ? b[i] : CERO)) return false;
      }
      // Las coordenadas libres son la identidad: la base abarca todo el núcleo.
      for (let i = 0; i < libres.length; i++) if (!igual(v[libres[i]], indice === i + 1 ? UNO : CERO)) return false;
    }
    return true;
  } catch (error) {
    if (error instanceof FalloProveedor || error instanceof TypeError) return false;
    throw error;
  }
}

/** Extrae únicamente formas afines totales sobre Q; no cancela agujeros ni
 * divide por parámetros desconocidos para decidir que una ecuación es lineal. */
export function extraerSistemaLineal(ecuaciones: readonly Expresion[], variables: readonly string[], opciones: OpcionesExactas = {}):
  { readonly estado: "extraido"; readonly matriz: readonly (readonly Racional[])[]; readonly independientes: readonly Racional[] } |
  Exclude<ResultadoLinealExacto, { estado: "demostrada" }> {
  try {
    const r = new RecursosExactos(opciones), n = variables.length;
    if (!n || n > MAX_DIMENSION || new Set(variables).size !== n || variables.some(v => !/^[A-Za-z][A-Za-z0-9_]*$/.test(v)) ||
        !ecuaciones.length || ecuaciones.length > MAX_DIMENSION) throw new FalloProveedor("entrada-invalida", "variables o ecuaciones");
    let nodos = 0;
    const leer = (e: Expresion, profundidad = 0): Racional[] => {
      r.paso(); if (++nodos > r.p.nodos || profundidad > r.p.profundidad) r.limite("árbol afín");
      const cero = (): Racional[] => r.ceros(n + 1);
      if (e.clase === "literal" && e.numero.clase === "racional") { const v = cero(); v[n] = r.entrada(e.numero.valor); return v; }
      if (e.clase === "simbolo") {
        const i = variables.indexOf(e.nombre); if (i < 0) throw new FalloProveedor("no-soportado", "coeficiente paramétrico");
        const v = cero(); v[i] = UNO; return v;
      }
      if (e.clase === "suma") return e.sumandos.reduce((s, f) => { const v = leer(f, profundidad + 1); return s.map((q, i) => r.suma(q, v[i])); }, cero());
      if (e.clase === "producto") {
        let s = cero(); s[n] = UNO;
        for (const f of e.factores) {
          const v = leer(f, profundidad + 1), dependeS = s.slice(0, n).some(q => q.n !== 0n), dependeV = v.slice(0, n).some(q => q.n !== 0n);
          if (dependeS && dependeV) throw new FalloProveedor("no-soportado", "producto no afín");
          s = dependeV ? v.map(q => r.producto(q, s[n])) : s.map(q => r.producto(q, v[n]));
        }
        return s;
      }
      if (e.clase === "potencia" && e.exponente.clase === "literal" && e.exponente.numero.clase === "racional") {
        const k = r.entrada(e.exponente.numero.valor), v = leer(e.base, profundidad + 1);
        if (k.n === k.d) return v;
        if (v.slice(0, n).some(q => q.n !== 0n) || k.d !== 1n || k.n < -32n || k.n > 32n || (v[n].n === 0n && k.n <= 0n))
          throw new FalloProveedor("no-soportado", "potencia no afín o dominio parcial");
        let valor = UNO; for (let i = 0n; i < (k.n < 0n ? -k.n : k.n); i++) valor = r.producto(valor, v[n]);
        const s = cero(); s[n] = k.n < 0n ? r.cociente(UNO, valor) : valor; return s;
      }
      throw new FalloProveedor("no-soportado", "expresión fuera del álgebra afín racional");
    };
    const filas = ecuaciones.map(e => leer(e));
    return { estado: "extraido", matriz: filas.map(f => f.slice(0, n)), independientes: filas.map(f => negado(f[n])) };
  } catch (error) {
    if (error instanceof FalloProveedor) return { estado: error.estado, motivo: error.message };
    throw error;
  }
}
