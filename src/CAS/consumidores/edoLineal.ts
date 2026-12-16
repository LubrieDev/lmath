import { racional, simbolo, suma, producto, potencia, entero, aplicacion, resta, type Expresion } from "../nucleo/expresion";
import { normalizar } from "../normal/canonica";
import { CERO, UNO, negado, type Racional } from "../../math/racional";
import type { Polinomio } from "../../math/polinomio";
import { conRecursos, type ResultadoExacto } from "../transformar/exactos/proveedores";
import type { PolinomiosExactos } from "../transformar/exactos/polinomios";
import { FalloProveedor, type OpcionesExactas } from "../transformar/exactos/recursos";

export interface PeticionEDOLineal {
  /** a*y'(x)+b*y(x)=P(x), a,b racionales, a distinto de cero. */
  readonly a: Racional; readonly b: Racional; readonly forzamiento: Polinomio;
  readonly variable: string;
  readonly inicial?: { readonly punto: Racional; readonly valor: Racional };
}
export type SolucionEDOLineal = {
  readonly variable: string; readonly particular: Polinomio; readonly tasa: Racional;
  readonly alcance: "soluciones-reales-globales-de-primer-orden";
} & (
  | { readonly tipo: "familia"; readonly parametro: string; readonly conjuntoParametro: "reales" }
  | { readonly tipo: "inicial"; readonly centro: Racional; readonly amplitud: Racional }
);
function entrada(s: PeticionEDOLineal, p: PolinomiosExactos): { a: Racional; b: Racional; P: Polinomio } {
  if (!/^[A-Za-z]$/.test(s.variable) || s.variable === "e") throw new FalloProveedor("entrada-invalida", "variable escalar no reservada");
  const a = p.r.entrada(s.a), b = p.r.entrada(s.b), P = p.entrada(s.forzamiento);
  if (!a.n) throw new FalloProveedor("no-soportado", "a=0 no define una EDO de primer orden");
  if (s.inicial) { p.r.entrada(s.inicial.punto); p.r.entrada(s.inicial.valor); }
  return { a, b, P };
}
function particular(a: Racional, b: Racional, P: Polinomio, p: PolinomiosExactos): Polinomio {
  if (!b.n) {
    if (!P.length) return [];
    p.r.grado(P.length); const Q = p.r.ceros(P.length + 1);
    for (let j = 0; j < P.length; j++) Q[j+1] = p.r.cociente(P[j], p.r.producto(a, p.r.racional(BigInt(j+1))));
    return p.normal(Q);
  }
  const Q = p.r.ceros(P.length);
  for (let j = P.length-1; j >= 0; j--) {
    const siguiente = j+1 < Q.length ? p.r.producto(a, p.r.producto(p.r.racional(BigInt(j+1)),Q[j+1])) : CERO;
    Q[j] = p.r.cociente(p.r.suma(P[j],negado(siguiente)),b);
  }
  return p.normal(Q);
}
/** Para b!=0 existe una única particular polinómica; para b=0 se fija Q(0)=0.
 * La familia completa es Q(x)+C*exp(tasa*x), C real. */
export function resolverEDOLineal(s: PeticionEDOLineal, opciones: OpcionesExactas = {}): ResultadoExacto<SolucionEDOLineal> {
  return conRecursos(opciones,p => {
    const {a,b,P} = entrada(s,p), Q = particular(a,b,P,p), tasa = p.r.cociente(negado(b),a);
    const comun = { variable:s.variable, particular:Q, tasa, alcance:"soluciones-reales-globales-de-primer-orden" as const };
    if (!s.inicial) return { ...comun,tipo:"familia" as const,parametro:s.variable === "C" ? "K" : "C",conjuntoParametro:"reales" as const };
    return { ...comun,tipo:"inicial" as const,centro:s.inicial.punto,amplitud:p.r.suma(s.inicial.valor,negado(p.evaluar(Q,s.inicial.punto))) };
  });
}
/** Identidad diferencial exacta, ecuación homogénea e inicial; no vuelve a
 * resolver los coeficientes descendentes de la particular. */
export function verificarEDOLineal(s: PeticionEDOLineal,v: SolucionEDOLineal,opciones: OpcionesExactas = {}): boolean {
  const r = conRecursos(opciones,p => {
    const {a,b,P} = entrada(s,p), Q = p.entrada(v.particular), tasa = p.r.entrada(v.tasa);
    if (v.variable !== s.variable || v.alcance !== "soluciones-reales-globales-de-primer-orden") return false;
    if (p.r.suma(p.r.producto(a,tasa),b).n || !p.iguales(p.suma(p.escalar(p.derivada(Q),a),p.escalar(Q,b)),P)) return false;
    if (!b.n && Q[0]?.n) return false;
    if (!s.inicial) return v.tipo === "familia" && v.conjuntoParametro === "reales" && v.parametro === (s.variable === "C" ? "K" : "C");
    if (v.tipo !== "inicial" || p.r.comparar(p.r.entrada(v.centro),s.inicial.punto)) return false;
    return !p.r.comparar(p.r.suma(p.evaluar(Q,s.inicial.punto),p.r.entrada(v.amplitud)),s.inicial.valor);
  });
  return r.estado === "calculado" && r.valor;
}
/** Materializa exclusivamente una solución que supera la verificación anterior. */
export function expresionEDOLineal(s: PeticionEDOLineal,v: SolucionEDOLineal,opciones: OpcionesExactas = {}): ResultadoExacto<Expresion> {
  return conRecursos(opciones,p => {
    if (!verificarEDOLineal(s,v,{recursos:p.r})) { if (p.r.falloSesion) throw p.r.falloSesion; throw new FalloProveedor("entrada-invalida","solución EDO no verificada"); }
    p.r.reservar(v.particular.length*5+12);
    if (v.particular.length*5+12 > p.r.p.nodos) p.r.limite("AST de solución EDO");
    const x = simbolo(v.variable), terminos = v.particular.flatMap((q,j) => q.n ? [j ? producto([racional(q),potencia(x,entero(j))]) : racional(q)] : []);
    const centro = v.tipo === "inicial" ? resta(x,racional(v.centro)) : x;
    const amplitud = v.tipo === "inicial" ? racional(v.amplitud) : simbolo(v.parametro);
    terminos.push(producto([amplitud,v.tasa.n ? aplicacion("exp",[producto([racional(v.tasa),centro])]) : racional(UNO)]));
    return normalizar(suma(terminos));
  });
}
