import { aplicacion, entero, potencia, producto, racional, type Expresion } from "../nucleo/expresion";
import { polinomioComoExpresion } from "../algebra/operacionesExpresion";
import { UNO, negado, type Racional } from "../../math/racional";
import type { Polinomio } from "../../math/polinomio";
import { conRecursos, type ResultadoExacto } from "../transformar/exactos/proveedores";
import type { PolinomiosExactos } from "../transformar/exactos/polinomios";
import { FalloProveedor, type OpcionesExactas } from "../transformar/exactos/recursos";
import { raizPolinomicaConRecursos, polinomioTotalCuadrado as total } from "../transformar/cuadradosPolinomicos";
import { fuenteCuadradoAfinConRecursos as fuente, LIMITES_CUADRADO_AFIN_TEXTO } from "./cuadradoAfin";
import { opcionesTextoRacional } from "./racionalTexto";
import { leerEntradaSimbolica } from "../io/leer/latex";
import { expresionExactaTexto } from "../presentacion/texto";
import { expresionExactaLatex } from "../presentacion/latex";
import type { ResultadoDerivadaTexto } from "./derivadaTexto";
import { esLista } from "../nucleo/lista";

export interface DerivadaCuadradoAfin {
  readonly metodo: "derivada-de-cuadrado-afin";
  readonly variable: string;
  readonly raiz: Polinomio;
  readonly coeficiente: Racional;
  readonly derivada: Expresion;
  readonly dominio: { readonly tipo: "real-completo" } | { readonly tipo: "excepto-punto"; readonly punto: Racional };
}
const abs = (q: Racional): Racional => q.n < 0n ? negado(q) : q;
const igual = (a: Racional, b: Racional) => a.n === b.n && a.d === b.d;
type Fuente = ReturnType<typeof fuente>;
function generar(s: Fuente, variable: string, p: PolinomiosExactos): DerivadaCuadradoAfin {
  const q = raizPolinomicaConRecursos(s.polinomio, p);
  if (q === null || q.length > 2) throw new FalloProveedor("no-soportado", "cuadrado afín racional requerido");
  const base = { metodo: "derivada-de-cuadrado-afin" as const, variable, raiz: q, coeficiente: s.coeficiente };
  if (q.length < 2 || !s.coeficiente.n) return { ...base, dominio: { tipo: "real-completo" }, derivada: entero(0) };
  const u = polinomioComoExpresion(p.monico(q), variable);
  // Reuse the IDENTICAL affine operand in numerator and denominator. Evaluating
  // an expanded quadratic close to its double zero loses significant digits.
  const derivada = producto([racional(p.r.producto(s.coeficiente, abs(q[1]))), u, potencia(aplicacion("abs", [u]), entero(-1))]);
  return { ...base, derivada, dominio: { tipo: "excepto-punto", punto: p.r.cociente(negado(q[0]), q[1]) } };
}
function comprobar(e: Expresion, variable: string, v: DerivadaCuadradoAfin, p: PolinomiosExactos, admitida?: Fuente): boolean {
  const s = admitida ?? fuente(e, variable, p);
  if (!v || v.metodo !== "derivada-de-cuadrado-afin" || v.variable !== variable || !v.dominio || !v.derivada
    || !esLista(v.raiz) || v.raiz.length > 2 || !igual(p.r.entrada(v.coeficiente), s.coeficiente)) return false;
  const q = p.entrada(v.raiz);
  if (!p.iguales(p.producto(q, q), s.polinomio)) return false;
  if (q.length < 2 || !s.coeficiente.n)
    return v.dominio.tipo === "real-completo" && !total(v.derivada, variable, p).length;
  const punto = p.r.cociente(negado(q[0]), q[1]);
  if (v.dominio.tipo !== "excepto-punto" || !igual(p.r.entrada(v.dominio.punto), punto)) return false;
  const pila = [v.derivada]; let u: Polinomio | undefined, n: Polinomio = [UNO], nodos = 0;
  while (pila.length) {
    p.r.paso(); const h = pila.pop()!;
    if (++nodos > p.r.p.nodos) p.r.limite("derivada de cuadrado afín");
    if (h.clase === "producto") { pila.push(...h.factores); continue; }
    if (h.clase === "potencia" && h.base.clase === "aplicacion" && h.base.funcion === "abs" && h.base.args.length === 1 && !u) {
      const exponente = total(h.exponente, "__exponente_constante", p);
      if (exponente.length !== 1 || exponente[0].n !== -1n || exponente[0].d !== 1n) return false;
      u = total(h.base.args[0], variable, p);
    } else n = p.producto(n, total(h, variable, p));
  }
  if (!u || u.length !== 2) return false;
  const k = p.r.cociente(q[1], u[1]);
  if (!p.iguales(p.escalar(u, k), q)) return false;
  // sqrt(P)=abs(q)=abs(k)*abs(U) on the WHOLE original real domain.
  // On each half-line its derivative is c*abs(k)*U'*U/abs(U).
  // At U=0 the two one-sided slopes differ by 2*c*abs(q'), which
  // is nonzero here. The offered denominator retains precisely that point.
  return p.iguales(n, p.escalar(u, p.r.producto(s.coeficiente, p.r.producto(abs(k), u[1]))));
}
export function derivarCuadradoAfin(e: Expresion, variable: string, opciones: OpcionesExactas = {}): ResultadoExacto<DerivadaCuadradoAfin> {
  return conRecursos(opciones, p => {
    const v = generar(fuente(e, variable, p), variable, p);
    if (!comprobar(e, variable, v, p)) throw new Error("derivada de cuadrado afín rechazada");
    return v;
  });
}
export function verificarDerivadaCuadradoAfin(e: Expresion, variable: string, v: DerivadaCuadradoAfin, opciones: OpcionesExactas = {}): boolean {
  const r = conRecursos(opciones, p => comprobar(e, variable, v, p));
  return r.estado === "calculado" && r.valor;
}
export type ResultadoDerivadaCuadradoAfinTexto = Exclude<ResultadoDerivadaTexto, { estado: "verificada" }>
  | (Extract<ResultadoDerivadaTexto, { estado: "verificada" }> & { readonly certificado: DerivadaCuadradoAfin });
export function derivarCuadradoAfinTexto(texto: string, opciones: OpcionesExactas = {}): ResultadoDerivadaCuadradoAfinTexto {
  if (texto.length > 512 || !/(?:sqrt|√)/.test(texto)) return { estado: "no-soportado", motivo: "sin cuadrado afín explícito acotado" };
  const entrada = leerEntradaSimbolica(texto, "lmath");
  if (!entrada) return { estado: "no-soportado", motivo: "notación de cuadrado afín no admitida" };
  const original = entrada.expresion, operadorOriginal = expresionExactaLatex(original);
  let acotadas: OpcionesExactas;
  try { acotadas = opcionesTextoRacional(opciones, LIMITES_CUADRADO_AFIN_TEXTO); }
  catch (error) {
    if (!(error instanceof FalloProveedor)) throw error;
    return { estado: "conservada", motivo: error.motivo, operadorOriginal };
  }
  const r = conRecursos(acotadas, p => {
    const s = fuente(original, "x", p), v = generar(s, "x", p), salida = expresionExactaTexto(v.derivada);
    let latex: string;
    if (v.dominio.tipo === "real-completo") latex = "0";
    else {
      const u = polinomioComoExpresion(p.monico(v.raiz), "x"), k = p.r.producto(v.coeficiente, abs(v.raiz[1]));
      latex = `\\frac{${expresionExactaLatex(producto([racional(k), u]))}}{${expresionExactaLatex(aplicacion("abs", [u]))}}`;
    }
    const vuelta = leerEntradaSimbolica(salida, "matematico"), tex = leerEntradaSimbolica(latex, "matematico");
    if (!comprobar(original, "x", v, p, s) || !vuelta || !tex || !comprobar(original, "x", { ...v, derivada: vuelta.expresion }, p, s)
      || !comprobar(original, "x", { ...v, derivada: tex.expresion }, p, s)) throw new Error("presentación diferencial afín rechazada");
    if (v.dominio.tipo === "excepto-punto") latex += `\\quad\\text{si }x\\ne ${expresionExactaLatex(racional(v.dominio.punto))}`;
    p.r.reservar(salida.length + latex.length + operadorOriginal.length); p.r.paso(0);
    return { estado: "verificada" as const, original, derivada: v.derivada, texto: salida, latex,
      operador: operadorOriginal, operadorOriginal, certificado: v, procedencia: { tipo: "texto-exacto" as const, texto, perfil: "lmath" as const } };
  });
  return r.estado === "calculado" ? r.valor : r.estado === "no-soportado" ? { estado: "no-soportado", motivo: r.motivo }
    : { estado: "conservada", motivo: `${r.estado}: ${r.motivo}`, operadorOriginal };
}
