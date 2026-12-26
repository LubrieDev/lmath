import { type E, CER, clave, esNum, leer, letrasDe, neg, prod, sim, sum } from "../expresiones/arbol";
import { type Condicion, condicionesDe, hechosDe } from "../expresiones/condicionesEscritas";
import { Cuerpo, DivisionPorCero, type Frac, type Hechos, SIN_HECHOS } from "../expresiones/cuerpo";
import { derivar } from "../expresiones/derivar";
import { latex, simboloLatex } from "../expresiones/escribir";
import { evaluar } from "../expresiones/evaluar";
import { contexto, costo, fraccion, masSencilla, mejorForma } from "../expresiones/formas";
import { alAzar } from "../expresiones/simplificar";
import type { CodigoTensor } from "./contratos";

export class FallaTensor extends Error { constructor(readonly codigo: CodigoTensor, readonly dato = "") { super(`${codigo} ${dato}`); } }

/** Con el mínimo denominador común, y juntando antes lo que ya lo comparte: multiplicarlos todos desborda en cuanto hay varios. */
function sumaCorta(C: Cuerpo, fs: readonly Frac[]): Frac {
  const { A } = C, juntas: Frac[] = [];
  for (const f of fs) { const i = juntas.findIndex((x) => A.igual(x.d, f.d)); if (i < 0) juntas.push(f); else juntas[i] = C.mas(juntas[i], f); }
  return juntas.sort((a, b) => a.d.length - b.d.length).reduce((a, b) => {
    const g = A.mcd(a.d, b.d), ka = A.divide(b.d, g)!, kb = A.divide(a.d, g)!;
    return C.frac(A.suma(A.producto(a.n, ka), A.producto(b.n, kb)), A.producto(a.d, ka));
  });
}

const REDUCCIONES_MAXIMAS = 6000, DEMASIADO_GRANDES = 12, PUNTOS_CERO = 14, CASI_CERO = 1e-7, COSTO_DE_BUSCAR = 36;
/** Los nombres internos de las funciones derivadas no pueden salir de lo que escribe nadie. */
const DERIVADA = "lmathd";
export interface Funcion { readonly nombre: string; readonly de: readonly string[] }

/** Cuentas exactas con funciones de las coordenadas; las funciones sin fórmula, como `a(t)`, se derivan por su nombre. */
export class Escalares {
  hechos: Hechos = SIN_HECHOS;
  private condiciones: Condicion[] = [];
  private readonly memo = new Map<string, E>();
  private readonly dudas = new Set<string>();
  private readonly derivadas: { f: Funcion; orden: readonly string[]; tex: string }[] = [];
  private readonly bonitas = new Map<string, E>();
  private gasto = 0;
  private grandes = 0;
  constructor(readonly coords: readonly string[], private readonly funciones: readonly Funcion[]) {}

  /** Lo que hace falta para que exista lo escrito se da por cierto en lo que sale de ello. */
  suponer(es: readonly E[], noNulos: readonly E[] = []): void {
    this.condiciones.push(...es.flatMap((e) => condicionesDe(e)), ...noNulos.map((e): Condicion => ({ tipo: "noNulo", e })));
    this.hechos = hechosDe(this.condiciones);
    this.memo.clear();
    this.bonitas.clear();
  }
  leer(tex: string): E {
    let s = tex.trim();
    for (const { nombre, de } of this.funciones) {
      const n = simboloLatex(nombre).replace(/[\\^$.*+?()[\]{}|]/g, "\\$&"), args = de.map((c) => simboloLatex(c).replace(/[\\]/g, "\\\\?")).join("\\s*,\\s*");
      s = s.replace(new RegExp(`${n}\\s*(?:\\\\left)?\\(\\s*${args}\\s*(?:\\\\right)?\\)`, "g"), `{${simboloLatex(nombre)}}`);
    }
    if (!s) throw new FallaTensor("ilegible", tex);
    try { return leer(s).e; } catch { throw new FallaTensor("ilegible", tex.trim()); }
  }

  private reducir(e: E, abrir: boolean): E | null {
    try { const { C, fs } = Cuerpo.de(e.t === "sum" ? e.xs : [e], this.hechos, { abrir }), f = sumaCorta(C, fs); return f.n.length ? C.arbol(f) : CER; } catch (x) { if (x instanceof DivisionPorCero) throw new FallaTensor("degenerada"); return null; }
  }
  /** La forma reducida; si vale cero siempre, es cero, y si solo lo parece, queda marcada. */
  norma(e: E): E {
    if (e.t === "num" || e.t === "sim") return e;
    const k = clave(e), ya = this.memo.get(k);
    if (ya) return ya;
    if (++this.gasto > REDUCCIONES_MAXIMAS) throw new FallaTensor("limite");
    let r = this.reducir(e, false);
    if (r === null && ++this.grandes > DEMASIADO_GRANDES) throw new FallaTensor("limite");
    if (!r || !esNum(r)) if (this.pareceCero(r ?? e)) { const abierta = this.reducir(e, true); if (abierta && esNum(abierta, 0)) r = CER; else this.dudas.add(clave(r ?? e)); }
    r ??= e;
    this.memo.set(k, r);
    return r;
  }
  enDuda(e: E): boolean { return this.dudas.has(clave(e)); }
  private pareceCero(e: E): boolean {
    let vistos = 0;
    for (const en of alAzar(letrasDe(e), new Set(), PUNTOS_CERO * 3)) {
      const v = evaluar(e, en);
      if (!Number.isFinite(v)) continue;
      const escala = e.t === "sum" ? Math.max(...e.xs.map((x) => Math.abs(evaluar(x, en)))) : 1;
      if (Math.abs(v) > CASI_CERO * Math.max(1e-9, escala)) return false;
      if (++vistos >= PUNTOS_CERO) return true;
    }
    return vistos > 0;
  }
  suma(xs: readonly E[]): E { const ys = xs.filter((x) => !esNum(x, 0)); return ys.length ? ys.length === 1 ? ys[0] : this.norma(sum(...ys)) : CER; }
  por(...xs: E[]): E { return xs.some((x) => esNum(x, 0)) ? CER : this.norma(prod(...xs)); }

  derivada(e: E, coord: string): E {
    const directa = derivar(e, coord);
    if (!directa) throw new FallaTensor("ilegible", latex(e));
    const ds = [directa];
    for (const l of letrasDe(e)) {
      const interna = l.startsWith(DERIVADA) ? this.derivadas[Number(l.slice(DERIVADA.length).charCodeAt(0) - 97)] : null, f = interna?.f ?? this.funciones.find((x) => x.nombre === l);
      if (!f?.de.includes(coord)) continue;
      const d = derivar(e, l);
      if (!d) throw new FallaTensor("ilegible", this.tex(e));
      ds.push(prod(d, sim(this.nombreDerivada(f, [...interna?.orden ?? [], coord].sort((a, b) => f.de.indexOf(a) - f.de.indexOf(b))))));
    }
    return this.suma(ds.map((d) => this.norma(d)));
  }
  private nombreDerivada(f: Funcion, orden: readonly string[]): string {
    let i = this.derivadas.findIndex((d) => d.f.nombre === f.nombre && d.orden.join() === orden.join());
    if (i < 0) {
      const nombre = simboloLatex(f.nombre), k = orden.length;
      const tex = f.de.length === 1 ? (k <= 3 ? `${nombre}${"'".repeat(k)}` : `${nombre}^{(${k})}`) : `${orden.map((c) => `\\partial_{${simboloLatex(c)}}`).join("")}${nombre}`;
      if (this.derivadas.length >= 26) throw new FallaTensor("limite");
      i = this.derivadas.push({ f, orden, tex }) - 1;
    }
    return DERIVADA + String.fromCharCode(97 + i);
  }

  /** La forma más sencilla que se sabe demostrar igual. */
  bonita(e: E): E {
    if (esNum(e) || this.enDuda(e)) return e;
    const k = clave(e), opuesta = this.bonitas.get(clave(this.norma(neg(e))));
    let r = this.bonitas.get(k);
    if (!r) this.bonitas.set(k, r = opuesta ? this.masCorta([neg(opuesta), e]) : costo(e) > COSTO_DE_BUSCAR ? this.factorizada(e) : mejorForma(e, contexto(this.hechos)));
    return r;
  }
  /** Buscar la mejor forma de algo largo tarda segundos por componente; factorizarlo, milésimas. */
  private factorizada(e: E): E {
    const es: E[] = [e];
    for (const abrir of [false, true]) try { const { C, fs: [f] } = Cuerpo.de([e], this.hechos, { abrir }); es.push(...fraccion(C, f)); } catch { /* Demasiado grande: se queda como está. */ }
    return this.masCorta(es);
  }
  private masCorta(es: readonly E[]): E { return masSencilla(es.filter((x) => x === es[0] || this.igual(x, es[es.length - 1]) === true)); }
  tex(e: E): string { return latex(e).replace(new RegExp(`\\\\mathrm\\{${DERIVADA}([a-z])\\}`, "g"), (_, l: string) => `{${this.derivadas[l.charCodeAt(0) - 97].tex}}`); }
  igual(a: E, b: E): boolean | null { const d = this.norma(sum(a, neg(b))); return esNum(d, 0) ? true : this.enDuda(d) ? null : false; }
}
