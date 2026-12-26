import { type E, CER, clave, contiene, esNum, fun, letrasDe, neg, num, poner, pot, prod, raiz, sim, sum } from "../expresiones/arbol";
import { latex, simboloLatex } from "../expresiones/escribir";
import { evaluar } from "../expresiones/evaluar";
import { alAzar } from "../expresiones/simplificar";
import { type Campo, Geometria, type Indice, escalar, hacer, lugar, reordenar, todos } from "./campo";
import type { ComponenteVista, NombreTensor, RenglonTensor, VistaTensor } from "./contratos";
import { Escalares, FallaTensor, type Funcion } from "./escalares";
import { DE_LA_CASA, Lector, leerElemento, leerFilas, leerIndices, limpia, partir, type Escena } from "./lector";

export const DIMENSION_MAXIMA = 4;
const COMPONENTES_A_LA_VISTA = 80, LARGO_FALLA = 80;
const letraTex = (n: string): string => simboloLatex(n).replace(/_\{?(\w+)\}?$/, "_{$1}");
/** Los índices, cada uno en su sitio: `R^{\theta}{}_{\phi\theta\phi}`. */
function conIndices(base: string, xs: readonly { readonly tex: string; readonly arriba: boolean }[]): string {
  let r = base, i = 0;
  while (i < xs.length) { const { arriba } = xs[i]; let s = ""; while (i < xs.length && xs[i].arriba === arriba) s += `${s ? " " : ""}${xs[i++].tex}`; r += `${r === base ? "" : "{}"}${arriba ? "^" : "_"}{${s}}`; }
  return r;
}
const ESCRITA: Record<string, readonly [NombreTensor, string]> = {
  metric: ["metric", "g_{ij}"], inverse: ["inverse", "g^{ij}"], christoffel: ["christoffel", "\\Gamma^{k}{}_{ij}"], riemann: ["riemann", "R^{k}{}_{lij}"], ricci: ["ricci", "R_{ij}"], scalar: ["scalar", "R"],
  einstein: ["einstein", "G_{ij}"], weyl: ["weyl", "C_{klij}"], kretschmann: ["kretschmann", "R_{klij}R^{klij}"], geodesics: ["geodesics", "\\ddot{x}^{k}+\\Gamma^{k}{}_{ij}\\dot{x}^{i}\\dot{x}^{j}=0"], volume: ["volume", "\\sqrt{|g|}"],
};
const CURVATURA: ReadonlySet<NombreTensor> = new Set(["riemann", "ricci", "scalar", "einstein", "weyl"]);

class Cuaderno {
  K!: Escalares;
  geo: Geometria | null = null;
  tapada = false;
  propios = new Map<string, Campo>();
  funciones: Funcion[] = [];
  coords: string[] = [];
  convenio = false;

  nombreDe(tex: string): string {
    const s = tex.trim(), m = /^\\?([a-zA-Z]+)(?:_\{?(\w+)\}?)?$/.exec(s);
    if (!m || (m[1].length > 1 && simboloLatex(m[1]).startsWith("\\mathrm"))) throw new FallaTensor("ilegible", s);
    return m[2] ? `${m[1]}_${m[2]}` : m[1];
  }
  exige(): void { if (!this.coords.length) throw new FallaTensor("sinCoordenadas"); }
  conMetrica(): Geometria { this.exige(); if (!this.geo) throw new FallaTensor("sinMetrica"); return this.geo; }
  escena(): Escena { return { K: this.K, geo: this.geo, tapada: this.tapada, propios: this.propios }; }
  lector(): Lector { this.exige(); return new Lector(this.escena()); }
  poneCoords(cs: readonly string[]): void {
    if (cs.length > DIMENSION_MAXIMA) throw new FallaTensor("dimension", String(DIMENSION_MAXIMA));
    if (new Set(cs).size !== cs.length) throw new FallaTensor("ilegible", cs.join(", "));
    this.coords = [...cs];
    this.K = new Escalares(cs, this.funciones);
  }
  poneMetrica(g: readonly (readonly E[])[]): void {
    const n = this.coords.length;
    if (g.length !== n || g.some((f) => f.length !== n)) throw new FallaTensor("formaMetrica");
    for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) if (this.K.igual(g[i][j], g[j][i]) !== true) throw new FallaTensor("noSimetrica");
    this.K.suponer(g.flat());
    this.geo = Geometria.de(this.K, g.map((f) => f.map((x) => this.K.norma(x))));
    this.tapada = g.some((f) => f.some((x) => contiene(x, "R")));
  }

  // ── Lo que se enseña ──
  private valor(e: E): string { return this.K.tex(this.K.bonita(e)); }
  private vacio(linea: number, nombre: NombreTensor | null, cabeza: string): RenglonTensor { return { linea, nombre, cabeza, matriz: null, componentes: [], nula: false, faltan: 0, comprueba: null, falla: null }; }
  /** `base` es `null` cuando lo escrito no tiene nombre y cada componente se dice por sus índices. */
  campo(linea: number, nombre: NombreTensor | null, cabeza: string, base: string | null, c: Campo, pasos: (v: number[]) => string[] = () => []): RenglonTensor {
    const n = this.coords.length, r = this.vacio(linea, nombre, cabeza), rango = c.indices.length;
    const llama = (v: readonly number[]): string => { const xs = v.map((k, i) => ({ tex: letraTex(this.coords[k]), arriba: c.indices[i].arriba })); return base === null ? xs.map((x, i) => `${letraTex(c.indices[i].n)}=${x.tex}`).join(",\\;") : conIndices(base, xs); };
    if (c.xs.every((x) => esNum(x, 0))) return { ...r, nula: true };
    if (rango === 0) return { ...r, componentes: [{ tex: "", valor: this.valor(c.xs[0]), duda: this.K.enDuda(c.xs[0]), pasos: pasos([]) }] };
    const vistos = new Set<number>(), componentes: ComponenteVista[] = [];
    let faltan = 0;
    for (const v of todos(n, rango)) {
      const e = c.xs[lugar(n, v)], aqui = lugar(n, v);
      if (esNum(e, 0) || vistos.has(aqui)) continue;
      vistos.add(aqui);
      let tex = llama(v);
      if (base !== null) for (const w of todos(n, rango)) {
        const k = lugar(n, w), x = c.xs[k];
        if (vistos.has(k) || esNum(x, 0) || !mismosIndices(c.indices, v, w)) continue;
        const igual = clave(x) === clave(e), opuesta = !igual && esNum(this.K.norma(sum(x, e)), 0);
        if (igual || opuesta) { vistos.add(k); tex += `=${opuesta ? "-" : ""}${llama(w)}`; }
      }
      if (componentes.length >= COMPONENTES_A_LA_VISTA) { faltan++; continue; }
      componentes.push({ tex, valor: this.valor(e), duda: this.K.enDuda(e), pasos: pasos(v) });
    }
    const matriz = rango === 2 ? `\\begin{pmatrix}${this.coords.map((_, i) => this.coords.map((__, j) => this.valor(c.xs[lugar(n, [i, j])])).join("&")).join("\\\\[4pt]")}\\end{pmatrix}` : null;
    return { ...r, componentes, matriz, faltan };
  }

  pedido(linea: number, orden: string): RenglonTensor {
    const G = this.conMetrica(), { K, coords } = this, [nombre, cabeza] = ESCRITA[orden], n = coords.length, tex = (e: E): string => this.valor(e), entre = (e: E): string => { const s = K.tex(e); return e.t === "sum" || s.startsWith("-") ? `\\left(${s}\\right)` : s; };
    const suma = (ts: readonly E[]): string => ts.length ? K.tex({ t: "sum", xs: ts }) : "0", nom = (base: string, arriba: string, abajo: readonly number[]): string => `${base}${arriba ? `^{${arriba}}{}` : ""}_{${abajo.map((k) => letraTex(coords[k])).join(" ")}}`;
    if (CURVATURA.has(nombre)) this.convenio = true;
    switch (nombre) {
      case "metric": return this.campo(linea, nombre, cabeza, "g", G.metrica());
      case "inverse": return this.campo(linea, nombre, cabeza, "g", G.contra());
      case "christoffel": return this.campo(linea, nombre, cabeza, "\\Gamma", G.christoffel(), ([k, i, j]) => {
        const l = "l", [a, b, c] = [k, i, j].map((x) => letraTex(coords[x]));
        return [`${nom("\\Gamma", a, [i, j])}=\\tfrac12 g^{${a} ${l}}\\left(\\partial_{${b}}g_{${l} ${c}}+\\partial_{${c}}g_{${l} ${b}}-\\partial_{${l}}g_{${b} ${c}}\\right)`,
          G.sumandosChristoffel(k, i, j).map(([inv, x, y, z]) => `\\tfrac12\\,${entre(inv)}\\left(${suma([x, y, neg(z)].filter((t) => !esNum(t, 0)))}\\right)`).join("+")];
      });
      case "riemann": return this.campo(linea, nombre, cabeza, "R", G.riemann(), ([r, s, m, q]) => {
        const [a, b, c, d] = [r, s, m, q].map((x) => letraTex(coords[x])), l = "l";
        return [`\\partial_{${c}}\\Gamma^{${a}}{}_{${d} ${b}}-\\partial_{${d}}\\Gamma^{${a}}{}_{${c} ${b}}+\\Gamma^{${a}}{}_{${c} ${l}}\\Gamma^{${l}}{}_{${d} ${b}}-\\Gamma^{${a}}{}_{${d} ${l}}\\Gamma^{${l}}{}_{${c} ${b}}`, suma(G.sumandosRiemann(r, s, m, q))];
      });
      case "ricci": return this.campo(linea, nombre, cabeza, "R", G.ricci(), ([a, b]) => [
        coords.map((c, r) => nom("R", letraTex(c), [a, r, b])).join("+"), suma(coords.map((_, r) => G.de(G.riemann(), r, a, r, b)).filter((t) => !esNum(t, 0)))]);
      case "scalar": return this.campo(linea, nombre, cabeza, "R", escalar(G.escalar()), () => {
        const ts = [...todos(n, 2)].filter(([a, b]) => !esNum(G.inversa[a][b], 0) && !esNum(G.de(G.ricci(), a, b), 0));
        return ts.length ? [ts.map(([a, b]) => `g^{${letraTex(coords[a])} ${letraTex(coords[b])}}${nom("R", "", [a, b])}`).join("+"), ts.map(([a, b]) => `${entre(G.inversa[a][b])}\\cdot ${entre(G.de(G.ricci(), a, b))}`).join("+")] : [];
      });
      case "einstein": return this.campo(linea, nombre, cabeza, "G", G.einstein());
      case "weyl": return this.campo(linea, nombre, cabeza, "C", G.weyl());
      case "kretschmann": return this.campo(linea, nombre, cabeza, "K", escalar(G.kretschmann()));
      case "volume": return { ...this.vacio(linea, nombre, cabeza), componentes: [{ tex: "", valor: K.tex(volumen(K, G.det)), duda: false, pasos: [`\\det g_{ij}=${tex(G.det)}`] }] };
      default: {
        const puntos = coords.map((_, i) => `velocidad_${i}`), C = G.christoffel();
        const componentes = coords.map((c, k): ComponenteVista => {
          const ts = [...todos(n, 2)].filter(([i, j]) => i <= j && !esNum(G.de(C, k, i, j), 0)).map(([i, j]) => prod(num(i === j ? -1 : -2), K.bonita(G.de(C, k, i, j)), i === j ? pot(sim(puntos[i]), num(2)) : prod(sim(puntos[i]), sim(puntos[j]))));
          const escrito = ts.length ? K.tex(sum(...ts)) : "0";
          return { tex: `\\ddot{${letraTex(c)}}`, valor: coords.reduce((s, d, i) => s.replace(new RegExp(`\\\\mathrm\\{velocidad\\}_\\{?${i}\\}?`, "g"), `\\dot{${letraTex(d)}}`), escrito), duda: false, pasos: [] };
        });
        return { ...this.vacio(linea, nombre, cabeza), componentes };
      }
    }
  }

  definir(linea: number, izquierda: string, derecha: string): RenglonTensor {
    this.exige();
    const s = limpia(izquierda), m = /^(?:\\([a-zA-Z]+)|([a-zA-Z]))/.exec(s), nombre = m && (m[1] ?? m[2]), ix = m && leerIndices(s, m[0].length);
    if (!m || !nombre || (ix ? s.slice(ix.fin).trim() : s.length !== m[0].length)) throw new FallaTensor("ilegible", izquierda.trim());
    if ((DE_LA_CASA.has(nombre) && (ix || nombre !== "R")) || this.coords.includes(nombre) || this.funciones.some((f) => f.nombre === nombre)) throw new FallaTensor("reservado", nombre);
    const L = this.lector(), n = this.coords.length, base = simboloLatex(nombre), toca = ix?.indices ?? [], cabeza = conIndices(base, toca.map((t) => ({ tex: letraTex(t.n), arriba: t.arriba })));
    if (toca.length > 4 || toca.some((t) => t.grupo)) throw new FallaTensor("indices", nombre);
    const fijos = toca.map((t) => this.coords.indexOf(t.n));
    let c: Campo;
    if (toca.length && fijos.every((f) => f >= 0)) {
      const previo = this.propios.get(nombre), indices = toca.map((t, i): Indice => ({ n: `#${i}`, arriba: t.arriba })), v = L.expresion(derecha);
      if (v.indices.length || (previo && (previo.indices.length !== indices.length || previo.indices.some((x, i) => x.arriba !== indices[i].arriba)))) throw new FallaTensor("indices", nombre);
      const aqui = lugar(n, fijos);
      this.propios.set(nombre, hacer(n, indices, (w) => (lugar(n, w) === aqui ? v.xs[0] : previo?.xs[lugar(n, w)] ?? CER)));
      return { ...this.vacio(linea, null, cabeza), nula: esNum(v.xs[0], 0), componentes: esNum(v.xs[0], 0) ? [] : [{ tex: "", valor: this.valor(v.xs[0]), duda: this.K.enDuda(v.xs[0]), pasos: [] }] };
    }
    if (fijos.some((f) => f >= 0) || new Set(toca.map((t) => t.n)).size !== toca.length) throw new FallaTensor("indices", nombre);
    const indices = toca.map((t): Indice => ({ n: t.n, arriba: t.arriba })), lista = toca.length === 1 && /^\(.*\)$/.test(limpia(derecha)) && partir(limpia(derecha).slice(1, -1), /,/).length === n && n > 1 ? [partir(limpia(derecha).slice(1, -1), /,/)] : leerFilas(derecha);
    if (lista) {
      const filas = toca.length === 1 && lista.length === n && lista.every((f) => f.length === 1) ? [lista.map((f) => f[0])] : lista;
      if (toca.length < 1 || toca.length > 2 || filas.length !== (toca.length === 1 ? 1 : n) || filas.some((f) => f.length !== n)) throw new FallaTensor("indices", nombre);
      const xs = filas.flat().map((x) => L.escalarDe(x));
      c = { indices, xs };
    } else c = reordenar(n, L.expresion(derecha), indices);
    this.propios.set(nombre, c);
    return this.campo(linea, null, cabeza, base, c);
  }

  comprobar(linea: number, s: string): RenglonTensor {
    const [a, b, ...mas] = partir(s, /=/), L = this.lector();
    if (!a || !b || mas.length) throw new FallaTensor("ilegible", s.trim());
    const x = L.expresion(a), y = L.expresion(b), n = this.coords.length, cero = !y.indices.length && esNum(y.xs[0], 0);
    const z = cero ? null : reordenar(n, y, x.indices), rs = x.xs.map((e, i) => this.K.igual(e, z ? z.xs[i] : CER));
    return { ...this.vacio(linea, null, s.trim()), comprueba: rs.includes(false) ? "falso" : rs.includes(null) ? "duda" : "cierto" };
  }

  /** Coordenadas nuevas: la métrica y los tensores propios pasan a ellas, y lo que sigue se escribe ya en las nuevas. */
  cambiar(linea: number, nuevas: readonly string[], formulas: string): RenglonTensor[] {
    this.exige();
    const viejas = this.coords, n = viejas.length, vieja = this.geo;
    if (nuevas.length !== n) throw new FallaTensor("cuantas", String(n));
    for (const f of this.funciones) throw new FallaTensor("conFunciones", `${f.nombre}(${f.de.join(", ")})`);
    const K = new Escalares(nuevas, []), por = new Map<string, E>();
    for (const parte of partir(formulas, /[,;]/)) { const [v, e] = partir(parte, /=/); if (!e) throw new FallaTensor("ilegible", parte); por.set(this.nombreDe(v), K.leer(e)); }
    for (const v of viejas) if (!por.has(v)) { if (!nuevas.includes(v)) throw new FallaTensor("ilegible", simboloLatex(v)); por.set(v, sim(v)); }
    const pasar = (e: E): E => { let r = e; viejas.forEach((v, i) => { r = poner(r, v, sim(`paso_${i}`)); }); viejas.forEach((v, i) => { r = poner(r, `paso_${i}`, por.get(v)!); }); return K.norma(r); };
    /** `J[a][i] = ∂x^a/∂y^i` */
    const J = viejas.map((v) => nuevas.map((_, i) => K.derivada(por.get(v)!, nuevas[i]))), plana = Geometria.de(K, J.map((_, i) => J.map((__, j) => K.suma(J.map((f) => K.por(f[i], f[j])))))), I = nuevas.map((_, i) => J.map((__, a) => K.suma(nuevas.map((___, j) => K.por(plana.inversa[i][j], J[a][j])))));
    const mudar = (c: Campo): Campo => c.indices.reduce<Campo>((x, ix, p) => hacer(n, x.indices, (v) => K.suma(viejas.map((_, a) => K.por(ix.arriba ? I[v[p]][a] : J[a][v[p]], x.xs[lugar(n, v.map((y, q) => (q === p ? a : y)))])))), { indices: c.indices, xs: c.xs.map(pasar) });
    const propios = new Map([...this.propios].map(([k, c]) => [k, mudar(c)])), g = vieja && mudar(vieja.metrica());
    this.poneCoords(nuevas);
    this.K = K;
    this.propios = propios;
    this.geo = null;
    if (g) this.poneMetrica(nuevas.map((_, i) => nuevas.map((__, j) => g.xs[i * n + j])));
    const sale: RenglonTensor[] = g ? [this.campo(linea, "change", "g_{ij}", "g", this.geo!.metrica())] : [];
    for (const [k, c] of propios) if (c.indices.length) sale.push(this.campo(linea, "change", conIndices(simboloLatex(k), c.indices.map((x, i) => ({ tex: "ijkl"[i], arriba: x.arriba }))), simboloLatex(k), c));
    return sale;
  }
  /** La métrica que hereda una superficie o un sistema de coordenadas dentro del espacio euclídeo. */
  inducida(formulas: string): void {
    const fs = partir(formulas, /[,;]/).map((p) => { const [, e] = partir(p, /=/); if (!e) throw new FallaTensor("ilegible", p); return this.K.leer(e); }), K = this.K, ds = fs.map((f) => this.coords.map((c) => K.derivada(f, c)));
    this.poneMetrica(this.coords.map((_, i) => this.coords.map((__, j) => K.suma(ds.map((d) => K.por(d[i], d[j]))))));
  }
}
/** `√|g|` sin el valor absoluto cuando el determinante no cambia de signo y su raíz sale. */
function volumen(K: Escalares, det: E): E {
  const entera = raiz(fun("abs", det)), puntos = alAzar(letrasDe(det), new Set());
  for (const v of [det, neg(det)]) {
    const r = K.bonita(raiz(v)), xs = puntos.map((en) => [evaluar(r, en), evaluar(entera, en)]).filter(([, y]) => Number.isFinite(y));
    if (!latex(r).includes("sqrt") && xs.length && xs.every(([x, y]) => Math.abs(x - y) <= 1e-9 * Math.max(1, Math.abs(y)))) return r;
  }
  return K.bonita(entera);
}
/** Las mismas coordenadas en los mismos niveles, en otro orden. */
function mismosIndices(ixs: readonly Indice[], v: readonly number[], w: readonly number[]): boolean {
  const de = (x: readonly number[]): string => ixs.map((ix, i) => `${ix.arriba ? "u" : "d"}${x[i]}`).sort().join();
  return de(v) === de(w);
}

function renglones(C: Cuaderno, linea: number, s: string): RenglonTensor[] {
  const m = /^\\?([a-zA-Z]+)\s*([^:]*?)\s*:\s*([\s\S]*)$/.exec(s), orden = m?.[1].toLowerCase(), resto = m?.[3] ?? "";
  if (orden === "coords" || orden === "coordinates") { C.poneCoords(partir(resto, /,/).map((c) => C.nombreDe(c))); return []; }
  if (orden === "functions") {
    C.funciones.push(...partir(resto, /,/).map((f): Funcion => { const p = /^([^(]+)\(([^)]*)\)$/.exec(limpia(f)); if (!p) throw new FallaTensor("ilegible", f); return { nombre: C.nombreDe(p[1]), de: p[2].split(",").map((c) => C.nombreDe(c)) }; }));
    if (C.coords.length) C.poneCoords(C.coords);
    return [];
  }
  const elemento = /^(?:metric\s*:\s*)?(?:\\mathrm\s*\{\s*d\s*\}|d)\s*s\s*\^\s*(?:2|\{\s*2\s*\})\s*=\s*([\s\S]+)$/.exec(s);
  if (elemento) { C.exige(); C.poneMetrica(leerElemento(C.K, elemento[1])); return [C.pedido(linea, "metric")]; }
  if (orden === "metric") { const filas = leerFilas(resto), L = C.lector(); if (!filas) throw new FallaTensor("formaMetrica"); C.poneMetrica(filas.map((f) => f.map((x) => L.escalarDe(x)))); return [C.pedido(linea, "metric")]; }
  if (orden === "embed") { C.exige(); C.inducida(resto); return [C.pedido(linea, "metric")]; }
  if (orden === "change" && m) return C.cambiar(linea, partir(m[2], /,/).map((c) => C.nombreDe(c)), resto);
  if (/^check\s/.test(s)) return [C.comprobar(linea, s.slice(6))];
  if (Object.prototype.hasOwnProperty.call(ESCRITA, s.toLowerCase())) return [C.pedido(linea, s.toLowerCase())];
  const [a, ...b] = partir(s, /=/);
  if (b.length === 1) return [C.definir(linea, a, b[0])];
  if (b.length) throw new FallaTensor("ilegible", s);
  // «christofel» se leería como un producto de letras.
  if (/^[a-z\s]{4,}$/i.test(s)) throw new FallaTensor("desconocido", s);
  const c = C.lector().expresion(s);
  return [C.campo(linea, null, s, null, c)];
}

/** Un bloque `_tensor`: cada línea se calcula con lo que dicen las anteriores. */
export function calcularTensor(source: string): VistaTensor {
  const C = new Cuaderno(), sale: RenglonTensor[] = [];
  source.split(/\r?\n/).forEach((cruda, linea) => {
    const s = cruda.replace(/(^|[^\\])%.*$/, "$1").trim();
    if (!s) return;
    try { sale.push(...renglones(C, linea, s)); } catch (x) {
      const falla = x instanceof FallaTensor ? { codigo: x.codigo, dato: x.dato.slice(0, LARGO_FALLA) } : { codigo: "limite" as const, dato: "" };
      sale.push({ linea, nombre: null, cabeza: s.slice(0, LARGO_FALLA), matriz: null, componentes: [], nula: false, faltan: 0, comprueba: null, falla });
    }
  });
  return { renglones: sale, convenio: C.convenio || /\\?(?:nabla|\bR\b|\bG_|\bC_)/.test(source) };
}
