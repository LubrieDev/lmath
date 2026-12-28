import { type Celda, indiceColumna, nombreCelda, nombreColumna } from "../lenguaje/arbol";
import { noTras } from "../algebra/patronAislado";

export interface Sitio { readonly col: number; readonly fila: number }
export type Sentencia = { readonly linea: number } & (
  | { readonly t: "pon"; readonly nombre: string; readonly expr: string }
  | { readonly t: "ponCelda"; readonly col: number; readonly fila: string; readonly expr: string }
  | { readonly t: "muestra"; readonly expr: string }
  | { readonly t: "si"; readonly ramas: readonly { readonly linea: number; readonly cuando: string | null; readonly hacer: readonly Sentencia[] }[] }
  | { readonly t: "repite" | "mientras"; readonly expr: string; readonly hacer: readonly Sentencia[] }
  | { readonly t: "para"; readonly nombre: string; readonly desde: string; readonly hasta: string; readonly paso: string | null; readonly hacer: readonly Sentencia[] }
  | { readonly t: "sal" });
export type Linea = { readonly linea: number } & (
  | { readonly t: "titulo" | "comprueba" | "mala"; readonly texto: string }
  | { readonly t: "angulos"; readonly unidad: "deg" | "rad" }
  | { readonly t: "entrada"; readonly nombre: string; readonly expr: string; readonly rotulo: string }
  | { readonly t: "formula"; readonly nombre: string; readonly expr: string }
  | { readonly t: "funcion"; readonly nombre: string; readonly letras: readonly string[]; readonly expr: string }
  | { readonly t: "celdas"; readonly a: Sitio; readonly b: Sitio; readonly contenido: string }
  | { readonly t: "grafica"; readonly rangos: readonly (readonly [Sitio, Sitio])[] }
  | { readonly t: "pasos"; readonly hacer: readonly Sentencia[]; readonly hasta: number });

export const FILAS_MAXIMAS = 2000, COLUMNAS_MAXIMAS = 52, CELDAS_MAXIMAS = 5000;
const NOMBRE = "[A-Za-zÀ-ɏͰ-Ͽ\\\\][A-Za-z0-9À-ɏͰ-Ͽ_]*", CELDA = "\\$?([A-Z]{1,2})\\$?([1-9]\\d{0,3})";
const re = (s: string): RegExp => new RegExp(s, "u");
const TITULO = /^title\s*:\s*(.*)$/i, ANGULOS = /^angles?\s*:\s*(deg(?:rees)?|rad(?:ians)?)$/i, ENTRADA = re(`^input\\s+(${NOMBRE})\\s*=\\s*(.+?)(?:\\s+"([^"]*)")?$`), COMPRUEBA = /^check\s*:?\s+(.+)$/, GRAFICA = /^plot\s*:?\s+(.+)$/;
const CELDAS = re(`^${CELDA}(?:\\s*:\\s*${CELDA})?\\s*(?::(?!=)\\s*(.*)|=(?!=)\\s*(.+))$`), FUNCION = re(`^(${NOMBRE})\\s*\\(\\s*(${NOMBRE}(?:\\s*,\\s*${NOMBRE})*)\\s*\\)\\s*=(?!=)\\s*(.+)$`), FORMULA = re(`^(${NOMBRE})\\s*=(?!=)\\s*(.+)$`);
const RANGO = re(`^${CELDA}\\s*:\\s*${CELDA}$`), EN_COLUMNA = /^([A-Z]{1,2})\s*\[(.+)\]\s*=(?!=)\s*(.+)$/;
const PARA = re(`^for\\s+(${NOMBRE})\\s*=\\s*(.+?)\\s+to\\s+(.+?)(?:\\s+step\\s+(.+))?$`);
const limpio = (nombre: string): string => nombre.replace(/^\\/, "");
const sitio = (col: string, fila: string): Sitio => ({ col: indiceColumna(col), fila: Number(fila) - 1 });
const cabe = ({ col, fila }: Sitio): boolean => col < COLUMNAS_MAXIMAS && fila < FILAS_MAXIMAS;
const ordenados = (p: Sitio, q: Sitio): [Sitio, Sitio] => [{ col: Math.min(p.col, q.col), fila: Math.min(p.fila, q.fila) }, { col: Math.max(p.col, q.col), fila: Math.max(p.fila, q.fila) }];
const vacia = (s: string): boolean => /^\s*(?:%.*|\/\/.*)?$/.test(s);

class SinCerrar extends Error { constructor(readonly linea: number) { super(); } }

function leerSentencias(filas: readonly string[], desde: number, cierres: RegExp): { hacer: Sentencia[]; k: number } {
  const hacer: Sentencia[] = [];
  let k = desde;
  for (; k < filas.length; k++) {
    const s = filas[k].trim(), linea = k;
    if (vacia(s)) continue;
    if (cierres.test(s)) return { hacer, k };
    let m = /^(?:repeat|while)\s+(.+)$/.exec(s);
    if (m) { const d = leerSentencias(filas, k + 1, /^end$/); hacer.push({ t: s.startsWith("repeat") ? "repite" : "mientras", linea, expr: m[1], hacer: d.hacer }); k = d.k; continue; }
    if ((m = PARA.exec(s))) { const d = leerSentencias(filas, k + 1, /^end$/); hacer.push({ t: "para", linea, nombre: limpio(m[1]), desde: m[2], hasta: m[3], paso: m[4] ?? null, hacer: d.hacer }); k = d.k; continue; }
    if ((m = /^if\s+(.+)$/.exec(s))) {
      const ramas: { linea: number; cuando: string | null; hacer: readonly Sentencia[] }[] = [];
      let cuando: string | null = m[1], donde = k;
      for (;;) {
        const d = leerSentencias(filas, donde + 1, cuando === null ? /^end$/ : /^(?:end|else(?:\s+if\s+.+)?)$/), cierre = /^else(?:\s+if\s+(.+))?$/.exec(filas[d.k].trim());
        ramas.push({ linea: donde, cuando, hacer: d.hacer });
        donde = d.k;
        if (!cierre) break;
        cuando = cierre[1] ?? null;
      }
      hacer.push({ t: "si", linea, ramas });
      k = donde;
      continue;
    }
    if (s === "stop") { hacer.push({ t: "sal", linea }); continue; }
    if ((m = /^show\s+(.+)$/.exec(s))) { hacer.push({ t: "muestra", linea, expr: m[1] }); continue; }
    const pon = s.replace(/^set\s+/, "");
    if ((m = EN_COLUMNA.exec(pon))) { hacer.push({ t: "ponCelda", linea, col: indiceColumna(m[1]), fila: m[2], expr: m[3] }); continue; }
    if ((m = CELDAS.exec(pon)) && m[3] === undefined && m[6] !== undefined) { hacer.push({ t: "ponCelda", linea, col: indiceColumna(m[1]), fila: m[2], expr: m[6] }); continue; }
    if ((m = FORMULA.exec(pon))) { hacer.push({ t: "pon", linea, nombre: limpio(m[1]), expr: m[2] }); continue; }
    throw new SinCerrar(k);
  }
  throw new SinCerrar(desde - 1);
}

export function leerDocumento(source: string): Linea[] {
  const filas = source.split(/\r?\n/), ls: Linea[] = [];
  for (let linea = 0; linea < filas.length; linea++) {
    const s = filas[linea].trim();
    if (vacia(s)) continue;
    let m: RegExpExecArray | null;
    if (s === "steps" || s === "steps:") {
      try {
        const { hacer, k } = leerSentencias(filas, linea + 1, /^end$/);
        ls.push({ t: "pasos", linea, hacer, hasta: k });
        linea = k;
      } catch (x) {
        if (!(x instanceof SinCerrar)) throw x;
        ls.push({ t: "mala", linea: x.linea, texto: filas[x.linea].trim() });
        break;
      }
    } else if ((m = TITULO.exec(s))) ls.push({ t: "titulo", linea, texto: m[1] });
    else if ((m = ANGULOS.exec(s))) ls.push({ t: "angulos", linea, unidad: /^deg/i.test(m[1]) ? "deg" : "rad" });
    else if ((m = ENTRADA.exec(s))) ls.push({ t: "entrada", linea, nombre: limpio(m[1]), expr: m[2], rotulo: m[3] ?? "" });
    else if ((m = COMPRUEBA.exec(s))) ls.push({ t: "comprueba", linea, texto: m[1] });
    else if ((m = GRAFICA.exec(s))) {
      const rangos = m[1].split(",").map((r) => { const q = RANGO.exec(r.trim()); return q && ordenados(sitio(q[1], q[2]), sitio(q[3], q[4])); });
      ls.push(rangos.length >= 2 && rangos.every((r) => r && cabe(r[1])) ? { t: "grafica", linea, rangos: rangos as [Sitio, Sitio][] } : { t: "mala", linea, texto: m[1] });
    } else if ((m = CELDAS.exec(s))) {
      const a = sitio(m[1], m[2]), [p, q] = ordenados(a, m[3] ? sitio(m[3], m[4]) : a);
      ls.push(cabe(q) ? { t: "celdas", linea, a: p, b: q, contenido: m[6] !== undefined ? `=${m[6]}` : m[5] } : { t: "mala", linea, texto: s });
    } else if ((m = FUNCION.exec(s))) ls.push({ t: "funcion", linea, nombre: limpio(m[1]), letras: m[2].split(",").map((x) => limpio(x.trim())), expr: m[3] });
    else if ((m = FORMULA.exec(s))) ls.push({ t: "formula", linea, nombre: limpio(m[1]), expr: m[2] });
    else ls.push({ t: "mala", linea, texto: s });
  }
  return ls;
}

/** Los trozos de `expr` que nombran celdas, sin mirar dentro de los textos entre comillas. */
export function celdasEscritas(expr: string): Celda[] {
  const cs: Celda[] = [];
  for (const m of expr.matchAll(noTras(/[A-Za-z0-9_$\\À-ɏͰ-Ͽ]/, /"[^"]*"|(\$?)([A-Z]{1,2})(\$?)([1-9]\d{0,3})(?![A-Za-z0-9_À-ɏͰ-Ͽ(])/gu, "\""))) {
    if (m[2]) cs.push({ fijaCol: m[1] !== "", col: indiceColumna(m[2]), fijaFila: m[3] !== "", fila: Number(m[4]) - 1, desde: m.index, hasta: m.index + m[0].length });
  }
  return cs;
}
const escrita = (c: Celda): string => `${c.fijaCol ? "$" : ""}${nombreColumna(c.col)}${c.fijaFila ? "$" : ""}${c.fila + 1}`;
const REF_PERDIDA = "REF";
function conCeldas(expr: string, cambiar: (c: Celda) => Celda | null): string {
  let sale = "", i = 0;
  for (const c of celdasEscritas(expr)) { const n = cambiar(c); sale += expr.slice(i, c.desde) + (n ? escrita(n) : REF_PERDIDA); i = c.hasta; }
  return sale + expr.slice(i);
}
/** La fórmula como quedaría copiada `dc` columnas a la derecha y `df` filas más abajo. */
export const copiada = (expr: string, dc: number, df: number): string => conCeldas(expr, (c) => {
  const col = c.fijaCol ? c.col : c.col + dc, fila = c.fijaFila ? c.fila : c.fila + df;
  return col < 0 || fila < 0 ? null : { ...c, col, fila };
});
/** `row` y `col` cuentan desde la primera celda del relleno: si esta cambia, la cuenta sigue igual. */
const conPrincipio = (expr: string, dc: number, df: number): string => expr.replace(noTras(/[\w$\\]/, /"[^"]*"|(row|col)(?![\w(])/g, "\""), (s, n?: string) => { const d = n === "row" ? df : n === "col" ? dc : 0; return d ? `(${n}+${d})` : s; });

/** `df` y `dc`: lo que valen `row` y `col` en su fórmula. */
export interface CeldaEscrita extends Sitio { readonly contenido: string; readonly linea: number; readonly dc: number; readonly df: number }
export const claveSitio = (s: Sitio): string => nombreCelda(s.col, s.fila);
const esFormula = (c: string): boolean => c.startsWith("=");

/** Cada celda con su contenido propio; de dos líneas que la escriben, manda la última. */
export function mapaDeCeldas(ls: readonly Linea[]): { celdas: Map<string, CeldaEscrita>; sobran: boolean } {
  const celdas = new Map<string, CeldaEscrita>();
  let sobran = false;
  for (const l of ls) if (l.t === "celdas") for (let fila = l.a.fila; fila <= l.b.fila && !sobran; fila++) for (let col = l.a.col; col <= l.b.col; col++) {
    const dc = col - l.a.col, df = fila - l.a.fila, k = nombreCelda(col, fila);
    celdas.delete(k);
    if (l.contenido === "") continue;
    if (celdas.size >= CELDAS_MAXIMAS) { sobran = true; break; }
    celdas.set(k, { col, fila, linea: l.linea, dc, df, contenido: esFormula(l.contenido) ? copiada(l.contenido, dc, df) : l.contenido });
  }
  return { celdas, sobran };
}

const escribirCeldas = (a: Sitio, b: Sitio, contenido: string): string => {
  const donde = a.col === b.col && a.fila === b.fila ? claveSitio(a) : `${claveSitio(a)}:${claveSitio(b)}`;
  return esFormula(contenido) ? `${donde} = ${contenido.slice(1).trim()}` : `${donde}: ${contenido}`.trimEnd();
};
const igual = (p: Sitio, q: Sitio): boolean => p.col === q.col && p.fila === q.fila;
const dentro = (s: Sitio, a: Sitio, b: Sitio): boolean => s.col >= a.col && s.col <= b.col && s.fila >= a.fila && s.fila <= b.fila;
const sinSaltos = (s: string): string => s.replace(/\s*[\r\n]+\s*/g, " ").trim();

function aplicar(source: string, cambios: ReadonlyMap<number, string | null>, nuevas: readonly string[]): string {
  const filas = source.replace(/\s+$/, "").split(/\r?\n/), ls = leerDocumento(source), ultima = ls.reduce((n, l) => (l.t === "celdas" ? l.linea : n), -1);
  const sale = filas.flatMap((s, i) => {
    const c = cambios.has(i) ? cambios.get(i) ?? null : s;
    return [...(c === null ? [] : [c]), ...(i === ultima ? nuevas : [])];
  });
  return (ultima < 0 ? [...sale.filter((s, i) => s !== "" || i < sale.length - 1), ...nuevas] : sale).join("\n");
}

/** Escribe varias celdas; un contenido vacío las borra. Solo toca las líneas de esas celdas. */
export function ponerCeldas(source: string, puestas: readonly (Sitio & { readonly contenido: string })[]): string {
  const ls = leerDocumento(source), cambios = new Map<number, string | null>(), nuevas: string[] = [];
  for (const { col, fila, contenido } of puestas) {
    const s = { col, fila }, c = sinSaltos(contenido);
    if (!cabe(s)) continue;
    const suya = ls.filter((l) => l.t === "celdas" && igual(l.a, l.b) && igual(l.a, s)).pop(), rangos = ls.filter((l) => l.t === "celdas" && !igual(l.a, l.b) && dentro(s, l.a, l.b));
    const texto = c === "" && !rangos.length ? null : escribirCeldas(s, s, c), manda = suya && rangos.every((l) => l.linea < suya.linea);
    if (suya) cambios.set(suya.linea, manda ? texto : null);
    if (!manda && texto !== null) nuevas.push(texto);
  }
  return aplicar(source, cambios, nuevas);
}

/** Copia la primera celda a todo el rango, con sus referencias corridas, en una sola línea. */
export function rellenar(source: string, a: Sitio, b: Sitio): string {
  const ls = leerDocumento(source), [p, q] = ordenados(a, b), { celdas } = mapaDeCeldas(ls), primera = celdas.get(claveSitio(p));
  if (igual(p, q) || !cabe(q)) return source;
  const cambios = new Map<number, string | null>();
  for (const l of ls) if (l.t === "celdas" && dentro(l.a, p, q) && dentro(l.b, p, q)) cambios.set(l.linea, null);
  return aplicar(source, cambios, primera ? [escribirCeldas(p, q, conPrincipio(primera.contenido, primera.dc, primera.df))] : []);
}

/** Lo copiado de una hoja de cálculo: columnas con tabuladores y filas con saltos de línea. */
export function pegar(source: string, en: Sitio, texto: string): string {
  const filas = texto.replace(/\r?\n$/, "").split(/\r?\n/);
  return ponerCeldas(source, filas.flatMap((f, i) => f.split("\t").map((contenido, j) => ({ col: en.col + j, fila: en.fila + i, contenido: contenido.replace(/^"([\s\S]*)"$/, "$1") }))));
}

export type Eje = "col" | "fila";
/** Mete (`cuantas` > 0) o quita filas o columnas enteras, y corrige todo lo que nombra una celda. */
export function correr(source: string, eje: Eje, en: number, cuantas: 1 | -1): string {
  const ls = leerDocumento(source), muda = (n: number): number | null => cuantas > 0 ? (n >= en ? n + 1 : n) : n === en ? null : n > en ? n - 1 : n;
  const mudaCelda = (c: Celda): Celda | null => { const n = muda(c[eje]); return n === null ? null : { ...c, [eje]: n }; };
  /** Un extremo borrado encoge el rango en vez de perderlo. */
  const mudaExpr = (expr: string): string => {
    const cs = celdasEscritas(expr), extremos = new Map<number, Celda | null>();
    cs.forEach((c, i) => {
      const d = cs[i + 1];
      if (!d || !/^\s*:\s*$/.test(expr.slice(c.hasta, d.desde))) return;
      const [p, u] = c[eje] <= d[eje] ? [c, d] : [d, c];
      if (cuantas < 0 && p[eje] !== u[eje]) { extremos.set(p.desde, { ...p, [eje]: muda(p[eje]) ?? en }); extremos.set(u.desde, { ...u, [eje]: muda(u[eje]) ?? en - 1 }); }
    });
    return conCeldas(expr, (c) => (extremos.has(c.desde) ? extremos.get(c.desde)! : mudaCelda(c)));
  };
  const filas = source.split(/\r?\n/), sale = new Map<number, readonly string[]>();
  for (const l of ls) {
    if (l.t !== "celdas") {
      const hasta = l.t === "pasos" ? l.hasta : l.linea;
      for (let i = l.linea; i <= hasta; i++) if (l.t !== "titulo") sale.set(i, [mudaExpr(filas[i])]);
      continue;
    }
    const tramos: [number, number][] = cuantas > 0 ? (en > l.a[eje] && en <= l.b[eje] ? [[l.a[eje], en - 1], [en, l.b[eje]]] : [[l.a[eje], l.b[eje]]])
      : en < l.a[eje] || en > l.b[eje] ? [[l.a[eje], l.b[eje]]] : ([[l.a[eje], en - 1], [en + 1, l.b[eje]]] as [number, number][]).filter(([p, q]) => p <= q);
    sale.set(l.linea, tramos.flatMap(([p, q]) => {
      const a = { ...l.a, [eje]: p }, b = { ...l.b, [eje]: q }, mudado = (s: Sitio): Sitio => ({ ...s, [eje]: muda(s[eje])! });
      const de = (s: Sitio): string => !esFormula(l.contenido) ? l.contenido : mudaExpr(copiada(l.contenido, s.col - l.a.col, s.fila - l.a.fila));
      const A = mudado(a), primera = de(a), todas: Sitio[] = [];
      for (let fila = a.fila; fila <= b.fila; fila++) for (let col = a.col; col <= b.col; col++) todas.push({ col, fila });
      const pegan = todas.every((s) => { const m = mudado(s); return !esFormula(l.contenido) || copiada(primera, m.col - A.col, m.fila - A.fila) === de(s); });
      return pegan ? [escribirCeldas(A, mudado(b), conPrincipio(primera, a.col - l.a.col, a.fila - l.a.fila))]
        : todas.map((s) => escribirCeldas(mudado(s), mudado(s), de(s).replace(noTras(/[\w$\\]/, /"[^"]*"|(row|col)(?![\w(])/g, "\""), (x, n?: string) => (n === "row" ? String(s.fila - l.a.fila) : n === "col" ? String(s.col - l.a.col) : x))));
    }));
  }
  return filas.flatMap((s, i) => sale.get(i) ?? [s]).join("\n");
}

/** Cambia el valor de una entrada sin tocar su rótulo. */
export function cambiarEntrada(source: string, linea: number, valor: string): string {
  const filas = source.split(/\r?\n/), m = /^(\s*input\s+[^=]+=\s*).+?(\s+"[^"]*")?\s*$/.exec(filas[linea] ?? ""), v = sinSaltos(valor);
  if (!m || !v) return source;
  filas[linea] = `${m[1]}${v}${m[2] ?? ""}`;
  return filas.join("\n");
}
