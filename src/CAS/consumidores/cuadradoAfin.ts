import { aplicacion, entero, producto, racional, simbolo, type Expresion } from "../nucleo/expresion";
import { polinomioComoExpresion } from "../algebra/operacionesExpresion";
import { CERO, UNO, negado, type Racional } from "../../math/racional";
import type { Polinomio } from "../../math/polinomio";
import { conRecursos, type ResultadoExacto } from "../transformar/exactos/proveedores";
import type { PolinomiosExactos } from "../transformar/exactos/polinomios";
import { FalloProveedor, type OpcionesExactas } from "../transformar/exactos/recursos";
import { raizPolinomicaConRecursos, polinomioTotalCuadrado as total } from "../transformar/cuadradosPolinomicos";
import { leerEntradaSimbolica } from "../io/leer/latex";
import { expresionExactaTexto } from "../presentacion/texto";
import { expresionExactaLatex } from "../presentacion/latex";
import { esLista } from "../nucleo/lista";
import { opcionesTextoRacional } from "./racionalTexto";
import { plazoSeguridad } from "../ejecucion/plazoSeguridad";

export interface PrimitivaCuadradoAfin {
  readonly metodo: "raiz-de-cuadrado-afin";
  readonly dominio: "real-completo";
  readonly variable: string;
  readonly raiz: Polinomio;
  readonly coeficiente: Racional;
  readonly primitiva: Expresion;
}
function constante(e: Expresion, p: PolinomiosExactos): Racional {
  const a = total(e, "__constante_cerrada", p);
  if (a.length > 1) throw new FalloProveedor("no-soportado", "coeficiente cerrado racional requerido");
  return a[0] ?? CERO;
}
function fuente(e: Expresion, variable: string, p: PolinomiosExactos) {
  if (!variable || variable.length > 128) throw new FalloProveedor("entrada-invalida", "variable del cuadrado afín");
  let radicando: Expresion | undefined, coeficiente = UNO;
  const pila = [e]; let nodos = 0;
  while (pila.length) {
    p.r.paso(); const h = pila.pop()!;
    if (++nodos > p.r.p.nodos) p.r.limite("integrando del cuadrado afín");
    if (h.clase === "producto") { pila.push(...h.factores); continue; }
    if (h.clase === "aplicacion" && h.funcion === "sqrt" && h.args.length === 1 && !radicando) radicando = h.args[0];
    else coeficiente = p.r.producto(coeficiente, constante(h, p));
  }
  if (!radicando) throw new FalloProveedor("no-soportado", "una raíz cuadrada polinómica requerida");
  const polinomio = total(radicando, variable, p);
  if (polinomio.length > 3) throw new FalloProveedor("no-soportado", "cuadrado de función afín requerido");
  return { radicando, polinomio, coeficiente };
}
const iguales = (a: Racional, b: Racional) => a.n === b.n && a.d === b.d;
const absoluto = (q: Racional): Racional => q.n < 0n ? negado(q) : q;
type Fuente = ReturnType<typeof fuente>;
/** Internal source admission shared with affine-square differentiation. */
export { fuente as fuenteCuadradoAfinConRecursos };
function comprobar(e: Expresion, variable: string, v: PrimitivaCuadradoAfin, p: PolinomiosExactos, admitida?: Fuente): boolean {
  // Only this module's owning text session may share its admitted source.
  // Public verification always extracts the ORIGINAL source afresh.
  const s = admitida ?? fuente(e, variable, p);
  if (!v || v.metodo !== "raiz-de-cuadrado-afin" || v.dominio !== "real-completo" || v.variable !== variable
    || !esLista(v.raiz) || v.raiz.length > 2 || !iguales(p.r.entrada(v.coeficiente), s.coeficiente)) return false;
  const q = p.entrada(v.raiz);
  if (!p.iguales(p.producto(q, q), s.polinomio)) return false;
  if (q.length < 2 || !s.coeficiente.n) {
    const g = total(v.primitiva, variable, p), d = p.derivada(g);
    return p.iguales(d, [p.r.producto(s.coeficiente, absoluto(q[0] ?? CERO))]);
  }
  // F=G(x)*abs(Q(x)). On either open side F'=sign(Q)*(G'Q+GQ').
  // G'Q+GQ'=cQ also forces G to vanish at the unique zero of affine Q,
  // so F is differentiable there and F'=c*abs(Q), including the cusp.
  const pila = [v.primitiva]; let u: Polinomio | undefined, g: Polinomio = [UNO], nodos = 0;
  while (pila.length) {
    p.r.paso(); const h = pila.pop()!;
    if (++nodos > p.r.p.nodos) p.r.limite("primitiva del cuadrado afín");
    if (h.clase === "producto") { pila.push(...h.factores); continue; }
    if (h.clase === "aplicacion" && h.funcion === "abs" && h.args.length === 1 && !u) u = total(h.args[0], variable, p);
    else g = p.producto(g, total(h, variable, p));
  }
  if (!u || u.length !== 2) return false;
  const proporcion = p.r.cociente(q[1], u[1]);
  if (!p.iguales(p.escalar(u, proporcion), q)) return false;
  return p.iguales(p.suma(p.producto(p.derivada(g), u), p.producto(g, p.derivada(u))),
    p.escalar(u, p.r.producto(s.coeficiente, absoluto(proporcion))));
}
function generar(e: Expresion, variable: string, p: PolinomiosExactos, admitida?: Fuente): PrimitivaCuadradoAfin {
  const s = admitida ?? fuente(e, variable, p), q = raizPolinomicaConRecursos(s.polinomio, p);
  if (q === null || q.length > 2) throw new FalloProveedor("no-soportado", "no es un cuadrado afín racional exacto");
  const u = polinomioComoExpresion(q, variable);
  const primitiva = !s.coeficiente.n || !q.length ? entero(0) : q.length < 2
    ? producto([racional(p.r.producto(s.coeficiente, absoluto(q[0] ?? CERO))), simbolo(variable)])
    : !q[0].n ? producto([racional(p.r.cociente(p.r.producto(s.coeficiente, absoluto(q[1])), p.r.racional(2n))),
      simbolo(variable), aplicacion("abs", [simbolo(variable)])])
    : producto([racional(p.r.cociente(s.coeficiente, p.r.producto(p.r.racional(2n), q[1]))), u, aplicacion("abs", [u])]);
  return { metodo: "raiz-de-cuadrado-afin", dominio: "real-completo", variable, raiz: q, coeficiente: s.coeficiente, primitiva };
}
export function integrarCuadradoAfin(e: Expresion, variable: string, opciones: OpcionesExactas = {}): ResultadoExacto<PrimitivaCuadradoAfin> {
  return conRecursos(opciones, p => {
    const v = generar(e, variable, p);
    if (!comprobar(e, variable, v, p)) throw new Error("primitiva de cuadrado afín rechazada");
    return v;
  });
}
export function verificarPrimitivaCuadradoAfin(e: Expresion, variable: string, v: PrimitivaCuadradoAfin, opciones: OpcionesExactas = {}): boolean {
  const r = conRecursos(opciones, p => comprobar(e, variable, v, p));
  return r.estado === "calculado" && r.valor;
}
export type ResultadoCuadradoAfinTexto = { readonly estado: "verificada"; readonly texto: string; readonly latex: string;
  readonly valor?: Racional; readonly valorLatex?: string; readonly barrowLatex?: string; readonly certificado: PrimitivaCuadradoAfin }
  | { readonly estado: "no-soportado"; readonly motivo: string }
  | { readonly estado: "conservada"; readonly causa: "presupuesto" | "cancelado" | "entrada-invalida"; readonly motivo: string };
export const LIMITES_CUADRADO_AFIN_TEXTO = /* @__PURE__ */ Object.freeze({ operaciones: 12000, grado: 12,
  bits: 1024, celdas: 10000, nodos: 96, profundidad: 12, milisegundos: plazoSeguridad(24) });
/** One session covers input, generation, independent proof, exact re-reading,
 * presentation and finite rational endpoints. No visual indefinite integral UI. */
export function integrarCuadradoAfinTexto(texto: string, limites?: readonly [string, string], opciones: OpcionesExactas = {},
  formato?: (texto: string) => { texto: string; latex: string }): ResultadoCuadradoAfinTexto {
  if (texto.length > 512) return { estado: "no-soportado", motivo: "texto de cuadrado afín grande" };
  if (!/(?:sqrt|√)/.test(texto)) return { estado: "no-soportado", motivo: "sin raíz cuadrada explícita" };
  const entrada = leerEntradaSimbolica(texto, "lmath");
  if (!entrada) return { estado: "no-soportado", motivo: "notación de cuadrado afín no admitida" };
  let acotadas: OpcionesExactas;
  try { acotadas = opcionesTextoRacional(opciones, LIMITES_CUADRADO_AFIN_TEXTO); }
  catch (error) {
    if (!(error instanceof FalloProveedor)) throw error;
    return { estado: "conservada", causa: "entrada-invalida", motivo: error.motivo };
  }
  const r = conRecursos(acotadas, p => {
    const e = entrada.expresion, admitida = fuente(e, "x", p);
    let v = generar(e, "x", p, admitida), salida = expresionExactaTexto(v.primitiva), latex = expresionExactaLatex(v.primitiva);
    p.r.reservar(salida.length + latex.length);
    const vuelta = leerEntradaSimbolica(salida, "matematico"), tex = leerEntradaSimbolica(latex, "matematico");
    if (!comprobar(e, "x", v, p, admitida) || !vuelta || !tex || !comprobar(e, "x", { ...v, primitiva: vuelta.expresion }, p, admitida)
      || !comprobar(e, "x", { ...v, primitiva: tex.expresion }, p, admitida)) throw new Error("presentación de cuadrado afín rechazada");
    if (formato) {
      let propuesta: { texto: string; latex: string } | undefined;
      try { propuesta = formato(salida); } catch (error) {
        if (error instanceof FalloProveedor && (error.estado === "presupuesto" || error.estado === "cancelado")) throw error;
      }
      if (propuesta && propuesta.texto.length <= 4096 && propuesta.latex.length <= 4096) {
        p.r.reservar(propuesta.texto.length + propuesta.latex.length);
        const texto = leerEntradaSimbolica(propuesta.texto, "matematico"), tex = leerEntradaSimbolica(propuesta.latex, "matematico");
        try {
          if (texto && tex && comprobar(e, "x", { ...v, primitiva: texto.expresion }, p, admitida) && comprobar(e, "x", { ...v, primitiva: tex.expresion }, p, admitida)) {
            v = { ...v, primitiva: texto.expresion }; salida = propuesta.texto; latex = propuesta.latex;
          }
        } catch (error) {
          if (!(error instanceof FalloProveedor) || error.estado === "presupuesto" || error.estado === "cancelado") throw error;
        }
      }
    }
    let valor: Racional | undefined, barrowLatex: string | undefined;
    if (limites) {
      const extremos = limites.map(s => {
        if (s.length > 128) throw new FalloProveedor("no-soportado", "extremo racional grande");
        const e = leerEntradaSimbolica(s, "lmath");
        if (!e) throw new FalloProveedor("no-soportado", "extremo racional requerido");
        return constante(e.expresion, p);
      });
      const q = v.raiz, c = v.coeficiente;
      if (q.length < 2) valor = p.r.producto(p.r.producto(c, absoluto(q[0] ?? CERO)), p.r.suma(extremos[1], negado(extremos[0])));
      else {
        const [a, b] = extremos.map(t => { const u = p.evaluar(q, t); return p.r.producto(u, absoluto(u)); });
        valor = p.r.producto(p.r.cociente(c, p.r.producto(p.r.racional(2n), q[1])), p.r.suma(b, negado(a)));
      }
      // Reuse the checked primitive and the exact admitted endpoints. A host
      // must not start a second integration session merely to display Barrow.
      const [a, b] = extremos.map(t => expresionExactaLatex(racional(t)));
      barrowLatex = `\\left[${latex}\\right]_{${a}}^{${b}}`;
      p.r.reservar(barrowLatex.length);
    }
    p.r.paso(0);
    return { estado: "verificada" as const, texto: salida, latex, certificado: v,
      ...(valor === undefined ? {} : { valor, valorLatex: expresionExactaLatex(racional(valor)), barrowLatex }) };
  });
  return r.estado === "calculado" ? r.valor : r.estado === "no-soportado" ? { estado: "no-soportado", motivo: r.motivo }
    : { estado: "conservada", causa: r.estado, motivo: r.motivo };
}
