import { type Expresion } from "../nucleo/expresion";
import { type Racional } from "../../math/racional";
import { type ContextoSimbolico, type FormulaSupuestos } from "../transformar/contrato";
import {polinomioComoExpresion} from "../algebra/operacionesExpresion";
import {comparar} from "../../math/racional";
import { fichaDe } from "../registro/catalogo";
import { esLista } from "../esLista";

/** Límites de escritura, independientes de los presupuestos de álgebra. */
export const LIMITES_PRESENTACION = /* @__PURE__ */ Object.freeze({ nodos: 4096, profundidad: 64, bits: 8192, caracteres: 65536 });
export class ErrorPresentacion extends Error {
  constructor(readonly motivo: "no-soportado" | "entrada-invalida" | "presupuesto") { super(motivo); }
}
const grupo = (s: string): string => `\\left(${s}\\right)`;
export interface OpcionesEscrituraExacta {
  readonly notacionLMath?: boolean;
  readonly multiplicacionImplicita?: boolean;
}

/** Serializador: no llama al normalizador, al buscador, a mathjs ni a proveedores. */
const CIRCULARES: readonly string[] = ["sin", "cos", "tan", "cot", "sec", "csc"];
/** Un número suelto se lee en grados: sin la unidad, `sin(2)` volvería como el seno de 2°. */
const enRadianes = (funcion: string, [a]: readonly Expresion[]): boolean => CIRCULARES.includes(funcion)
  && a.clase === "literal" && !(a.numero.clase === "racional" && a.numero.valor.n === 0n);

export class EscritorExacto {
  constructor(private readonly opciones: OpcionesEscrituraExacta = {}) {}
  private nodos = 0;
  private readonly activos = new Set<object>();
  private readonly nombres = new Set<string>();
  private multiplicar(factores: readonly string[]): string {
    if (!this.opciones.multiplicacionImplicita) return factores.join("\\cdot ");
    return factores.reduce((a, b) => {
      if (!a) return b;
      // Never print 2*3 as 23, x*2 as the identifier x2, or pi*x as \pix.
      const separador = /^\d/.test(b) ? "\\cdot " : /[A-Za-z]$/.test(a) && /^[A-Za-z]/.test(b) ? " " : "";
      return a + separador + b;
    }, "");
  }
  private entrar(e: object, profundidad: number): void {
    if (++this.nodos > LIMITES_PRESENTACION.nodos || profundidad > LIMITES_PRESENTACION.profundidad)
      throw new ErrorPresentacion("presupuesto");
    if (this.activos.has(e)) throw new ErrorPresentacion("entrada-invalida");
    this.activos.add(e);
  }
  texto(s: string): string {
    if (s.length > LIMITES_PRESENTACION.caracteres) throw new ErrorPresentacion("presupuesto");
    return s;
  }
  nombre(n: string): string {
    // Nombres fuera de esta gramática se rechazan, nunca se interpolan como TeX.
    if (typeof n !== "string" || n.length > 64 || !/^[A-Za-z][A-Za-z0-9_]*$/.test(n))
      throw new ErrorPresentacion("no-soportado");
    this.nombres.add(n);
    return n.length === 1 ? n : `\\mathrm{${n.replace(/_/g, "\\_")}}`;
  }
  reales(): string {
    const ns = [...this.nombres].sort().map(n => this.nombre(n));
    return ns.length === 1 ? `${ns[0]}\\in\\mathbb{R}` : `\\left(${ns.join(",")}\\right)\\in\\mathbb{R}^{${ns.length}}`;
  }
  racional(q: Racional): string {
    if (typeof q.n !== "bigint" || typeof q.d !== "bigint" || q.d <= 0n) throw new ErrorPresentacion("entrada-invalida");
    const techo = 1n << BigInt(LIMITES_PRESENTACION.bits);
    if (q.n >= techo || q.n <= -techo || q.d >= techo) throw new ErrorPresentacion("presupuesto");
    const signo = q.n < 0n ? "-" : "", n = (q.n < 0n ? -q.n : q.n).toString();
    return q.d === 1n ? signo + n : `${signo}\\frac{${n}}{${q.d}}`;
  }
  expresion(e: Expresion, profundidad = 1): string {
    this.entrar(e, profundidad);
    const escribir = (h: Expresion): string => this.expresion(h, profundidad + 1);
    let s: string;
    try {
      switch (e.clase) {
        case "literal":
          if(e.numero.clase==="algebraico"){
            const a=e.numero.valor;if(!esLista(a.polinomio)||a.polinomio.length<2||a.polinomio.length>128)throw new ErrorPresentacion("entrada-invalida");
            this.racional(a.a);this.racional(a.b);for(const q of a.polinomio)this.racional(q);if(comparar(a.a,a.b)>=0)throw new ErrorPresentacion("entrada-invalida");
            const tLibre=this.nombres.has("t");
            try{s=`\\operatorname{Root}\\left(${escribir(polinomioComoExpresion(a.polinomio,"t"))};\\left(${this.racional(a.a)},${this.racional(a.b)}\\right]\\right)`;}
            finally{if(!tLibre)this.nombres.delete("t");}break;
          }
          if (e.numero.clase !== "racional") throw new ErrorPresentacion("no-soportado");
          s = this.racional(e.numero.valor); break;
        case "simbolo": s = this.nombre(e.nombre); break;
        case "constante": {
          const constantes = { pi: "\\pi", e: this.opciones.notacionLMath ? "e" : "\\mathrm{e}", tau: "\\tau", phi: "\\phi" };
          if (!Object.prototype.hasOwnProperty.call(constantes, e.nombre)) throw new ErrorPresentacion("no-soportado");
          s = constantes[e.nombre];
          if (!s) throw new ErrorPresentacion("no-soportado");
          break;
        }
        case "suma": {
          if (e.sumandos.length > LIMITES_PRESENTACION.nodos) throw new ErrorPresentacion("presupuesto");
          const ts = e.sumandos.map(escribir);
          s = ts.map((t, i) => i === 0 ? t : t.startsWith("-") ? t : `+${t}`).join("") || "0";
          break;
        }
        case "producto": {
          if (e.factores.length > LIMITES_PRESENTACION.nodos) throw new ErrorPresentacion("presupuesto");
          const ns: string[] = [], ds: string[] = []; let negativo = false;
          for (const h of e.factores) {
            // Solo cambia la notación de inverso; jamás cancela factores.
            if (h.clase === "potencia" && h.exponente.clase === "literal" && h.exponente.numero.clase === "racional" &&
                h.exponente.numero.valor.n === -1n && h.exponente.numero.valor.d === 1n) {
              const t = escribir(h.base); ds.push(h.base.clase === "suma" ? grupo(t) : t);
            } else {
              let t = escribir(h);
              if (h.clase === "literal" && t.startsWith("-")) { negativo = !negativo; t = t.slice(1); }
              if (h.clase === "literal" && t === "1" && e.factores.length > 1) continue;
              ns.push(h.clase === "suma" || t.startsWith("-") ? grupo(t) : t);
            }
          }
          const n = this.multiplicar(ns) || "1", d = this.multiplicar(ds);
          s = (negativo ? "-" : "") + (d ? `\\frac{${n}}{${d}}` : n); break;
        }
        case "potencia": {
          const b = escribir(e.base), q = escribir(e.exponente);
          // No convertir exponentes fraccionarios en raíces ni combinar potencias.
          const simple = e.base.clase === "simbolo" || e.base.clase === "constante" ||
            e.base.clase === "literal" && e.base.numero.clase === "racional" && e.base.numero.valor.d === 1n && e.base.numero.valor.n >= 0n;
          s = `${simple ? b : grupo(b)}^{${q}}`; break;
        }
        case "aplicacion": {
          const ficha = fichaDe(e.funcion);
          if (!ficha || !e.args.length || (ficha.aridad !== null && ficha.aridad !== e.args.length) ||
              e.args.length > LIMITES_PRESENTACION.nodos) throw new ErrorPresentacion("no-soportado");
          const ts = e.args.map(escribir);
          if (ts.length === 2 && e.funcion === "potenciaReal") {
            const base = e.args[0];
            // Positive named/rational bases have the same real branch in both
            // notations. Keep the explicit principal marker for other bases.
            const positiva = base.clase === "constante" || base.clase === "literal" &&
              base.numero.clase === "racional" && base.numero.valor.n > 0n;
            s = this.opciones.notacionLMath && positiva
              ? `${base.clase === "constante" || base.clase === "literal" && base.numero.clase === "racional" && base.numero.valor.d === 1n ? ts[0] : grupo(ts[0])}^{${ts[1]}}`
              : `\\operatorname{pot}_{\\mathrm{pr}}${grupo(ts.join(","))}`;
          }
          else if (this.opciones.notacionLMath && ts.length === 2 && e.funcion === "nthRoot" &&
              e.args[1].clase === "literal" && e.args[1].numero.clase === "racional" &&
              e.args[1].numero.valor.d === 1n && e.args[1].numero.valor.n > 0n)
            s = `\\sqrt[${ts[1]}]{${ts[0]}}`;
          else if (ts.length === 2 && e.funcion === "log")
            s = e.args[1].clase === "constante" && e.args[1].nombre === "e" ? `\\ln${grupo(ts[0])}` : `\\log_{${ts[1]}}${grupo(ts[0])}`;
          else if (ts.length === 1 && e.funcion === "sqrt") s = `\\sqrt{${ts[0]}}`;
          else if (ts.length === 1 && e.funcion === "abs") s = `\\left|${ts[0]}\\right|`;
          else if (ts.length === 1 && e.funcion === "ln") s = `\\ln${grupo(ts[0])}`;
          else {
            const p = ficha.presentacionLatex;
            if (!p || !/^[A-Za-z][A-Za-z0-9]*$/.test(p.nombre) || p.nombre.length > 64) throw new ErrorPresentacion("no-soportado");
            s = `${p.tipo === "comando" ? `\\${p.nombre}` : `\\operatorname{${p.nombre}}`}${grupo(ts.join(",") + (enRadianes(e.funcion, e.args) ? "\\,\\mathrm{rad}" : ""))}`;
          }
          break;
        }
        case "condicionado": {
          if (e.condicion.tipo !== "noNegativo") throw new ErrorPresentacion("no-soportado");
          s = `\\operatorname{dom}${grupo(`${escribir(e.cuerpo)},${escribir(e.condicion.expr)}`)}`;
          break;
        }
        default: throw new ErrorPresentacion("no-soportado");
      }
      return this.texto(s);
    } finally { this.activos.delete(e); }
  }
  formula(f: FormulaSupuestos, profundidad = 1): string {
    this.entrar(f, profundidad);
    try {
      if (f.tipo === "comparacion") {
        const op = { "=": "=", "!=": "\\ne", "<": "<", "<=": "\\le", ">": ">", ">=": "\\ge" }[f.operador];
        if (!op) throw new ErrorPresentacion("entrada-invalida");
        return this.texto(`${grupo(this.expresion(f.izquierda))}${op}${grupo(this.expresion(f.derecha))}`);
      }
      if (f.tipo === "intervalo") {
        const v = this.nombre(f.simbolo), a = f.inferior, b = f.superior;
        return this.texto(`${v}\\in ${a?.cerrado ? "[" : "("}${a ? this.racional(a.valor) : "-\\infty"},${b ? this.racional(b.valor) : "+\\infty"}${b?.cerrado ? "]" : ")"}`);
      }
      if (!["y", "o"].includes(f.tipo) || f.condiciones.length > LIMITES_PRESENTACION.nodos) throw new ErrorPresentacion("entrada-invalida");
      const fs = f.condiciones.map(h => grupo(this.formula(h, profundidad + 1)));
      return this.texto(fs.join(f.tipo === "y" ? "\\land " : "\\lor ") || (f.tipo === "y" ? "\\top" : "\\bot"));
    } finally { this.activos.delete(f); }
  }
  condiciones(c: ContextoSimbolico): string {
    if (c.supuestos.length > LIMITES_PRESENTACION.nodos) throw new ErrorPresentacion("presupuesto");
    const signos = { positivo: ">0", noNegativo: "\\ge 0", negativo: "<0", noPositivo: "\\le 0", noCero: "\\ne 0", cero: "=0", entero: "\\in\\mathbb{Z}" };
    const fs = c.supuestos.map(h => {
      const signo = signos[h.propiedad];
      if (!signo) throw new ErrorPresentacion("entrada-invalida");
      return this.nombre(h.simbolo) + signo;
    });
    if (c.condiciones) fs.push(grupo(this.formula(c.condiciones)));
    return this.texto(fs.join("\\land ") || "\\top");
  }
}

/** Escritura exacta, sin afirmar que la expresión está definida o es equivalente a otra. */
export function expresionExactaLatex(e: Expresion, opciones: OpcionesEscrituraExacta = {}): string {
  return new EscritorExacto(opciones).expresion(e);
}
