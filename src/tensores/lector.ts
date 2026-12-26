import { type E, CER, GRIEGAS, UN, contiene, esNum, neg, num, poner } from "../expresiones/arbol";
import { simboloLatex } from "../expresiones/escribir";
import { type Campo, type Geometria, type Indice, contraer, escalar, hacer, lugar, parcial, producto, sumar } from "./campo";
import { type Escalares, FallaTensor } from "./escalares";

export interface Escena { readonly K: Escalares; readonly geo: Geometria | null; /** En la métrica hay una constante R, que tapa la curvatura escalar. */ readonly tapada: boolean; readonly propios: ReadonlyMap<string, Campo> }
export const DE_LA_CASA: ReadonlySet<string> = new Set(["g", "Gamma", "delta", "R", "G", "C"]);
export interface Toca { readonly n: string; readonly arriba: boolean; readonly grupo: number; readonly signo: 1 | -1 }

export const limpia = (s: string): string => s.replace(/\\(?:left|right|,|;|!|:|quad|qquad)(?![a-zA-Z])/g, " ").replace(/\\(?:cdot|times)(?![a-zA-Z])/g, "*").replace(/\{\s*\}/g, "").replace(/∇/g, "\\nabla ").replace(/∂/g, "\\partial ").replace(/−/g, "-").trim();
/** Parte por los separadores que no están dentro de paréntesis, corchetes ni llaves. */
export function partir(s: string, separa: RegExp): string[] {
  const r: string[] = [];
  let h = 0, a = "";
  for (const c of s) { if ("([{".includes(c)) h++; else if (")]}".includes(c)) h--; if (h === 0 && separa.test(c)) { r.push(a); a = ""; } else a += c; }
  return [...r, a].map((x) => x.trim());
}
function cierre(s: string, i: number): number {
  let h = 0;
  for (let k = i; k < s.length; k++) { if ("([{".includes(s[k])) h++; else if (")]}".includes(s[k]) && --h === 0) return k; }
  throw new FallaTensor("ilegible", s.slice(i));
}
const NOMBRE = /^(?:\\([a-zA-Z]+)|([a-zA-Z]))/;
/** Los índices de `^{i j}_{k}`, o `null` si lo que sigue no son índices, como en `r^2`. */
export function leerIndices(s: string, i: number): { indices: Toca[]; fin: number } | null {
  const indices: Toca[] = [];
  let k = i, grupos = 0;
  for (;;) {
    const m = /^\s*([_^])\s*/.exec(s.slice(k));
    if (!m) break;
    let j = k + m[0].length, dentro: string;
    if (s[j] === "{") { const f = cierre(s, j); dentro = s.slice(j + 1, f); j = f + 1; } else { const n = NOMBRE.exec(s.slice(j)); if (!n) return null; dentro = n[0]; j += n[0].length; }
    let grupo = 0, signo: 1 | -1 = 1;
    for (let t = dentro.trim(); t;) {
      if (t[0] === "(" || t[0] === "[") { grupo = ++grupos; signo = t[0] === "(" ? 1 : -1; t = t.slice(1).trim(); continue; }
      if (t[0] === ")" || t[0] === "]") { grupo = 0; t = t.slice(1).trim(); continue; }
      const n = /^,?\s*(?:\\([a-zA-Z]+)|([a-zA-Z]))(?:_(?:\{(\w+)\}|(\w)))?\s*/.exec(t);
      if (!n) return null;
      const sub = n[3] ?? n[4];
      indices.push({ n: (n[1] ?? n[2]) + (sub ? `_${sub}` : ""), arriba: m[1] === "^", grupo, signo });
      t = t.slice(n[0].length);
    }
    k = j;
  }
  return indices.length ? { indices, fin: k } : null;
}

function permutaciones(k: number): { p: number[]; s: 1 | -1 }[] {
  if (k === 0) return [{ p: [], s: 1 }];
  return permutaciones(k - 1).flatMap(({ p, s }) => Array.from({ length: k }, (_, i) => ({ p: [...p.slice(0, i), k - 1, ...p.slice(i)], s: ((k - 1 - i) % 2 ? -s : s) as 1 | -1 })));
}

export class Lector {
  constructor(private readonly en: Escena) {}
  private geometria(): Geometria { if (!this.en.geo) throw new FallaTensor("sinMetrica"); return this.en.geo; }
  private get n(): number { return this.en.K.coords.length; }

  private conocido(nombre: string, cuantos: number): boolean {
    if (this.en.propios.has(nombre)) return this.en.propios.get(nombre)!.indices.length > 0;
    return nombre === "R" ? cuantos === 2 || cuantos === 4 : DE_LA_CASA.has(nombre);
  }
  private base(nombre: string, ts: readonly Toca[]): Campo {
    const propio = this.en.propios.get(nombre), pide = ts.map((t) => (t.arriba ? "u" : "d")).join(""), faltan = (n: number): void => { if (ts.length !== n) throw new FallaTensor("indices", nombre); };
    if (propio) { faltan(propio.indices.length); return propio.indices.every((x, i) => x.arriba === ts[i].arriba) ? propio : this.geometria().mover(propio, pide); }
    if (nombre === "delta") {
      faltan(2);
      const una = hacer(this.n, ts.map((t, i) => ({ n: `#${i}`, arriba: t.arriba })), ([i, j]) => (i === j ? UN : CER));
      return pide === "ud" || pide === "du" ? una : pide === "dd" ? this.geometria().metrica() : this.geometria().contra();
    }
    const G = this.geometria();
    switch (nombre) {
      case "g": faltan(2); return pide === "uu" ? G.contra() : G.mover(G.metrica(), pide);
      case "Gamma": faltan(3); if (pide !== "udd") throw new FallaTensor("indices", nombre); return G.christoffel();
      case "R": return G.mover(ts.length === 4 ? G.riemann() : G.ricci(), pide);
      case "G": faltan(2); return G.mover(G.einstein(), pide);
      default: faltan(4); return G.mover(G.weyl(), pide);
    }
  }
  /** Pone los nombres, promedia los grupos `(ij)` y `[ij]`, fija lo que es una coordenada y suma lo repetido. */
  private tensor(nombre: string, ts: readonly Toca[]): Campo {
    let c = this.base(nombre, ts);
    const { K } = this.en;
    for (const g of new Set(ts.map((t) => t.grupo).filter(Boolean))) {
      const sitios = ts.flatMap((t, i) => (t.grupo === g ? [i] : [])), { signo } = ts[sitios[0]], ps = permutaciones(sitios.length), previo = c;
      c = hacer(this.n, c.indices, (v) => K.por(num(1, ps.length), K.suma(ps.map(({ p, s }) => { const w = [...v]; p.forEach((q, i) => { w[sitios[i]] = v[sitios[q]]; }); const x = previo.xs[lugar(this.n, w)]; return signo < 0 && s < 0 ? neg(x) : x; }))));
    }
    return this.fijar(c, ts);
  }
  private fijar(c: Campo, ts: readonly { readonly n: string }[]): Campo {
    const fijos = ts.map((t) => this.en.K.coords.indexOf(t.n)), quedan = ts.flatMap((_, i) => (fijos[i] < 0 ? [i] : [])), indices = quedan.map((i): Indice => ({ n: ts[i].n, arriba: c.indices[i].arriba }));
    const r = quedan.length === ts.length ? { indices, xs: c.xs } : hacer(this.n, indices, (v) => { const w = [...fijos]; quedan.forEach((q, i) => { w[q] = v[i]; }); return c.xs[lugar(this.n, w)]; });
    return contraer(this.en.K, r);
  }

  escalarDe(tex: string): E {
    for (const m of tex.matchAll(/(?:\\([a-zA-Z]+)|([a-zA-Z]))\s*_\s*\{([^}]*)\}/g)) if (((m[1] && GRIEGAS.has(m[1])) || m[2]) && /^(?:\s*(?:\\[a-zA-Z]+|[a-zA-Z])){2,}\s*$/.test(m[3])) throw new FallaTensor("desconocido", m[1] ?? m[2]);
    // `r_s` y `r^n` son constantes normales; `v_i` y `v^i`, un tensor que falta por escribir.
    const suelto = /(?:\\([a-zA-Z]+)|([a-zA-Z]))\s*(?:_\s*\{?\s*(?:[i-n]|\\(?:mu|nu|rho|sigma|alpha|beta|lambda))|\^\s*\{?\s*(?:[ij]|\\(?:mu|nu)))\s*(?:\}|(?![a-zA-Z{]))/.exec(tex);
    if (suelto && (!suelto[1] || GRIEGAS.has(suelto[1])) && suelto[2] !== "e") throw new FallaTensor("desconocido", suelto[1] ?? suelto[2]);
    let e = this.en.K.leer(tex);
    for (const [nombre, c] of this.en.propios) if (!c.indices.length && contiene(e, nombre)) e = poner(e, nombre, c.xs[0]);
    if (contiene(e, "R") && this.en.geo && !this.en.tapada && !this.en.propios.has("R")) e = poner(e, "R", this.en.geo.escalar());
    return this.en.K.norma(e);
  }

  expresion(escrito: string): Campo {
    const s = limpia(escrito), ts: { signo: 1 | -1; s: string }[] = [];
    let h = 0, a = "", signo: 1 | -1 = 1;
    const guardar = (): void => { if (a.trim()) ts.push({ signo, s: a.trim() }); else if (ts.length) throw new FallaTensor("ilegible", escrito.trim()); a = ""; };
    for (const c of s) {
      if ("([{".includes(c)) h++; else if (")]}".includes(c)) h--;
      if (h === 0 && (c === "+" || c === "-") && !/[*/^_]\s*$/.test(a)) {
        if (a.trim()) { guardar(); signo = c === "-" ? -1 : 1; } else if (c === "-") signo = -signo as 1 | -1;
      } else a += c;
    }
    if (!a.trim()) throw new FallaTensor("ilegible", escrito.trim());
    guardar();
    const { K } = this.en, cs = ts.map((t) => { const c = this.termino(t.s); return t.signo > 0 ? c : { ...c, xs: c.xs.map((x) => K.norma(neg(x))) }; });
    return cs.length === 1 ? cs[0] : sumar(K, cs);
  }
  private termino(s: string): Campo {
    const factores: Campo[] = [], { K } = this.en;
    let i = 0;
    while (i < s.length) { const f = this.factor(s, i); if (f.c) factores.push(f.c); i = f.fin; }
    if (!factores.length) throw new FallaTensor("ilegible", s);
    const usados = new Map<string, number>();
    for (const c of factores) for (const x of c.indices) { const k = (usados.get(x.n) ?? 0) + 1; if (k > 2) throw new FallaTensor("repetido", x.n); usados.set(x.n, k); }
    return factores.reduce((a, b) => producto(K, a, b));
  }
  /** Un tensor, un operador con lo que deriva, un paréntesis o un trozo sin índices. */
  private factor(s: string, i: number): { c: Campo | null; fin: number } {
    const { K } = this.en;
    let k = i;
    while (k < s.length && /[\s*]/.test(s[k])) k++;
    if (k >= s.length) return { c: null, fin: k };
    const op = /^\\(nabla|partial)(?![a-zA-Z])/.exec(s.slice(k));
    if (op) {
      const ix = leerIndices(s, k + op[0].length);
      if (!ix || ix.indices.length !== 1) throw new FallaTensor("indices", op[0]);
      const [{ n, arriba }] = ix.indices, { c, fin } = this.factor(s, ix.fin);
      if (!c) throw new FallaTensor("ilegible", s);
      const d = op[1] === "nabla" ? (c.indices.length ? this.geometria().covariante(c, "#d") : parcial(K, c, "#d")) : parcial(K, c, "#d");
      return { c: this.fijar(arriba ? this.geometria().mover(d, "u" + c.indices.map((x) => (x.arriba ? "u" : "d")).join("")) : d, [{ n }, ...c.indices]), fin };
    }
    const t = this.atomo(s, k);
    if (t) return t;
    if (s[k] === "(" || s[k] === "[") {
      const f = cierre(s, k), dentro = s.slice(k + 1, f);
      if (this.hayTensor(dentro) && !/^\s*\^/.test(s.slice(f + 1))) return { c: this.expresion(dentro), fin: f + 1 };
    }
    const desde = k;
    while (k < s.length && !(k > desde && (this.atomo(s, k) || /^\\(?:nabla|partial)(?![a-zA-Z])/.test(s.slice(k)) || (s[k] === "(" && this.hayTensor(s.slice(k + 1, cierre(s, k))))))) {
      if ("([{".includes(s[k])) { k = cierre(s, k) + 1; continue; }
      const orden = /^\\[a-zA-Z]+/.exec(s.slice(k));
      k += orden ? orden[0].length : 1;
    }
    let trozo = s.slice(desde, k).replace(/[\s*]+$/, "");
    if (trozo.startsWith("/")) trozo = `1${trozo}`;
    if (/[/^_]$/.test(trozo)) throw new FallaTensor("ilegible", s);
    return { c: escalar(this.escalarDe(trozo)), fin: k };
  }
  private atomo(s: string, k: number): { c: Campo; fin: number } | null {
    const m = NOMBRE.exec(s.slice(k)), nombre = m && (m[1] ?? m[2]);
    if (!m || !nombre) return null;
    const ix = leerIndices(s, k + m[0].length);
    return ix && this.conocido(nombre, ix.indices.length) ? { c: this.tensor(nombre, ix.indices), fin: ix.fin } : null;
  }
  private hayTensor(s: string): boolean {
    for (const m of s.matchAll(/\\([a-zA-Z]+)|([a-zA-Z])/g)) { if (m[1] === "nabla" || m[1] === "partial") return true; const ix = leerIndices(s, m.index + m[0].length); if (ix && this.conocido(m[1] ?? m[2], ix.indices.length)) return true; }
    return false;
  }
}

/** Filas y columnas: `[a b; c d]`, `[a, b; c, d]`, `diag(a, b)` o un entorno de matriz de LaTeX. */
export function leerFilas(escrito: string): string[][] | null {
  const s = escrito.trim(), d = /^(?:\\operatorname\s*\{\s*diag\s*\}|\\mathrm\s*\{\s*diag\s*\}|\\?diag)\s*(?:\\left)?\(([\s\S]*?)(?:\\right)?\)$/.exec(s);
  if (d) { const xs = partir(d[1], /,/); return xs.map((x, i) => xs.map((_, j) => (i === j ? x : "0"))); }
  const e = /^(?:\\left\s*[([|.])?\s*\\begin\s*\{[a-zA-Z]*(?:matrix|array)\}(?:\{[lcr|]*\})?([\s\S]*?)\\end\s*\{[a-zA-Z]*(?:matrix|array)\}\s*(?:\\right\s*[)\]|.])?$/.exec(s);
  if (e) return e[1].split(/\\\\/).map((f) => f.trim()).filter(Boolean).map((f) => partir(f, /&/));
  if (!/^\[[\s\S]*\]$/.test(s) || cierre(s, 0) !== s.length - 1) return null;
  return partir(limpia(s.slice(1, -1)), /;/).filter(Boolean).map((f) => { const comas = partir(f, /,/); return comas.length > 1 ? comas : partir(f, /\s/).filter(Boolean); });
}

/** `ds²` como forma cuadrática en las diferenciales. */
export function leerElemento(K: Escalares, escrito: string): E[][] {
  const { coords } = K, nombres = [...GRIEGAS].filter((l) => !coords.includes(l) && !escrito.includes(l) && simboloLatex(l) === `\\${l}`).slice(0, coords.length);
  let s = limpia(escrito).replace(/\\(?:mathrm|operatorname|text)\s*\{\s*d\s*\}/g, "d");
  for (const { c, i } of coords.map((c, i) => ({ c, i })).sort((a, b) => b.c.length - a.c.length)) {
    const [letra, sub] = c.split("_"), base = letra.length > 1 ? `\\\\?${letra}` : letra, fin = sub ? `_(?:\\{${sub}\\}|${sub})` : "";
    s = s.replace(new RegExp(`(?<![a-zA-Z\\\\])d\\s*${base}${fin}(?![a-ce-zA-Z_])|(?<=[a-zA-Z}\\d)]\\s*)d\\s*${base}${fin}(?![a-ce-zA-Z_])`, "g"), ` {\\${nombres[i]}} `);
  }
  const e = K.leer(s), medio = num(1, 2), g = coords.map((_, i) => coords.map((__, j) => {
    const x = K.por(medio, K.derivada(K.derivada(e, nombres[i]), nombres[j]));
    if (nombres.some((q) => contiene(x, q))) throw new FallaTensor("formaMetrica");
    return x;
  }));
  // Con segundas derivadas constantes es un polinomio de grado dos: solo falta que no tenga términos sueltos.
  const enCero = (x: E): E => K.norma(nombres.reduce((y, q) => poner(y, q, CER), x));
  if ([e, ...nombres.map((q) => K.derivada(e, q))].some((x) => !esNum(enCero(x), 0))) throw new FallaTensor("formaMetrica");
  return g;
}
