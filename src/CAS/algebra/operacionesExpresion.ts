import { type Expresion, type Condicion, entero, racional, simbolo, potencia, suma, producto, condicionado, hijos } from "../nucleo/expresion";
import { iguales } from "../nucleo/igualdad";
import { type Racional } from "../../math/racional";
import type { Polinomio } from "../../math/polinomio";
import { conRecursos, extraerFraccion, calcularPeticion, type FraccionExacta, type ParcialesExactas, type ResultadoExacto } from "../transformar/exactos/proveedores";
import { type PolinomiosExactos } from "../transformar/exactos/polinomios";
import { FalloProveedor, type OpcionesExactas } from "../transformar/exactos/recursos";
import { verificarProveedorExacto } from "../transformar/exactos/verificar";
import { descomponerRacional, verificarFactorizacionRacional, type FactorizacionRacional } from "./factorizacionRacional";
import { extraerPolinomiosMultivariantes, type PolinomioMultivariante } from "./multivariante";

/** Operaciones explícitas: la forma solicitada es parte del contrato. Expandir
 * y agrupar admiten polinomios totales Q[x1,...,x6]; las otras operaciones,
 * funciones racionales de una variable sobre Q, con su dominio original. */
export type PeticionOperacionExpresion =
  | { readonly operacion: "expandir"; readonly expresion: Expresion; readonly variables: readonly string[] }
  | { readonly operacion: "agrupar"; readonly expresion: Expresion; readonly variables: readonly string[]; readonly variable: string }
  | { readonly operacion: "simplificar" | "cancelar" | "factorizar" | "parciales"; readonly expresion: Expresion; readonly variable: string };
export type OperacionExpresionExacta =
  | { readonly operacion: "expandir"; readonly variables: readonly string[]; readonly variable?: string;
      readonly polinomio: PolinomioMultivariante; readonly expresion: Expresion }
  | { readonly operacion: "agrupar"; readonly variables: readonly string[]; readonly variable?: string;
      readonly polinomio: PolinomioMultivariante; readonly expresion: Expresion }
  | { readonly operacion: "cancelar"; readonly fraccion: FraccionExacta; readonly expresion: Expresion }
  | { readonly operacion: "simplificar"; readonly fraccion: FraccionExacta; readonly expresion: Expresion }
  | { readonly operacion: "factorizar"; readonly fraccion: FraccionExacta; readonly numerador: FactorizacionRacional | null;
      readonly denominador: FactorizacionRacional; readonly expresion: Expresion }
  | { readonly operacion: "parciales"; readonly fraccion: FraccionExacta; readonly denominador: FactorizacionRacional;
      readonly parciales: ParcialesExactas; readonly expresion: Expresion };

const sumar = (es: readonly Expresion[]): Expresion => es.length === 0 ? entero(0) : es.length === 1 ? es[0] : suma(es);
const multiplicar = (es: readonly Expresion[]): Expresion => es.length === 0 ? entero(1) : es.length === 1 ? es[0] : producto(es);
const elevar = (e: Expresion, n: number): Expresion => n === 1 ? e : potencia(e, entero(n));
const unidad = (q: Racional): boolean => q.n === 1n && q.d === 1n;

/** Materialización pura de coeficientes exactos; no se reinterpreta texto. */
export function polinomioComoExpresion(a: Polinomio, variable: string): Expresion {
  const es: Expresion[] = [];
  for (let i = a.length - 1; i >= 0; i--) if (a[i].n) {
    const q = a[i], v = i ? elevar(simbolo(variable), i) : null;
    es.push(v ? multiplicar(unidad(q) ? [v] : [racional(q), v]) : racional(q));
  }
  return sumar(es);
}
function disperso(a: PolinomioMultivariante, variables: readonly string[]): Expresion {
  return sumar(a.map(t => {
    const vs = variables.flatMap((v, i) => t.exponentes[i] ? [elevar(simbolo(v), t.exponentes[i])] : []);
    return multiplicar(vs.length && unidad(t.coeficiente) ? vs : [racional(t.coeficiente), ...vs]);
  }));
}
function agrupado(a: PolinomioMultivariante, variables: readonly string[], variable: string): Expresion {
  const i = variables.indexOf(variable);
  if (i < 0) throw new FalloProveedor("entrada-invalida", "variable de agrupación ausente");
  const grupos = new Map<number, PolinomioMultivariante>();
  for (const t of a) {
    const k = t.exponentes[i], exponentes = t.exponentes.map((n, j) => j === i ? 0 : n);
    grupos.set(k, [...(grupos.get(k) ?? []), { exponentes, coeficiente: t.coeficiente }]);
  }
  return sumar([...grupos].sort(([a], [b]) => b - a).map(([k, ts]) => {
    const coef = disperso(ts, variables);
    return k ? multiplicar(ts.length === 1 && ts[0].exponentes.every(n => n === 0) && unidad(ts[0].coeficiente)
      ? [elevar(simbolo(variable), k)] : [coef, elevar(simbolo(variable), k)]) : coef;
  }));
}
function factorizado(f: FactorizacionRacional, variable: string): Expresion {
  const es = f.factores.map(t => elevar(polinomioComoExpresion(t.factor, variable), t.multiplicidad));
  return multiplicar(unidad(f.contenido) && es.length ? es : [racional(f.contenido), ...es]);
}
function dividir(n: Expresion, d: Expresion): Expresion {
  return d.clase === "literal" && d.numero.clase === "racional" && unidad(d.numero.valor) ? n : multiplicar([n, elevar(d, -1)]);
}
function conDominio(cuerpo: Expresion, f: FraccionExacta): Expresion {
  // Retener incluso el polinomio cero (dominio vacío). Las constantes no nulas
  // no imponen una restricción. No se deduce ausencia de ceros por muestreo.
  const partes = f.exclusiones.filter(a => a.length !== 1).map(a => ({ tipo: "noCero" as const, expr: polinomioComoExpresion(a, f.variable) }));
  return partes.length ? condicionado(cuerpo, partes.length === 1 ? partes[0] : { tipo: "y", partes }) : cuerpo;
}
function materializar(v: OperacionExpresionExacta): Expresion {
  if (v.operacion === "expandir" || v.operacion === "agrupar") return v.operacion === "expandir"
    ? disperso(v.polinomio, v.variables) : agrupado(v.polinomio, v.variables, v.variable!);
  const f = v.fraccion;
  if (v.operacion === "cancelar" || v.operacion === "simplificar") return conDominio(dividir(polinomioComoExpresion(f.numerador, f.variable), polinomioComoExpresion(f.denominador, f.variable)), f);
  if (v.operacion === "factorizar") return conDominio(dividir(v.numerador ? factorizado(v.numerador, f.variable) : entero(0), factorizado(v.denominador, f.variable)), f);
  return conDominio(sumar([
    ...(v.parciales.polinomio.length ? [polinomioComoExpresion(v.parciales.polinomio, f.variable)] : []),
    ...v.parciales.terminos.map(t => dividir(polinomioComoExpresion(t.numerador, f.variable), elevar(polinomioComoExpresion(t.factor, f.variable), t.potencia))),
  ]), f);
}
function extraerDisperso(s: Extract<PeticionOperacionExpresion, { variables: readonly string[] }>, p: PolinomiosExactos): PolinomioMultivariante {
  const r = extraerPolinomiosMultivariantes([s.expresion], s.variables, { recursos: p.r });
  if (r.estado !== "calculado") throw new FalloProveedor(r.estado, r.motivo);
  return r.valor[0];
}

export function operarExpresionExacta(s: PeticionOperacionExpresion, opciones: OpcionesExactas = {}): ResultadoExacto<OperacionExpresionExacta> {
  return conRecursos(opciones, p => {
    if (!["expandir", "agrupar", "simplificar", "cancelar", "factorizar", "parciales"].includes(s.operacion))
      throw new FalloProveedor("entrada-invalida", "operación de expresión desconocida");
    let v: OperacionExpresionExacta;
    if (s.operacion === "expandir" || s.operacion === "agrupar") {
      v = { operacion: s.operacion, variables: [...s.variables], ...(s.operacion === "agrupar" ? { variable: s.variable } : {}),
        polinomio: extraerDisperso(s, p), expresion: entero(0) };
    } else {
      const fraccion = extraerFraccion(s.expresion, s.variable, p);
      if (s.operacion === "cancelar" || s.operacion === "simplificar") v = { operacion: s.operacion, fraccion, expresion: entero(0) };
      else {
        const denominador = descomponerRacional(fraccion.denominador, p);
        if (s.operacion === "factorizar") v = { operacion: s.operacion, fraccion, denominador,
          numerador: fraccion.numerador.length ? descomponerRacional(fraccion.numerador, p) : null, expresion: entero(0) };
        else {
          const parciales = calcularPeticion({ operacion: "parciales", numerador: fraccion.numerador, denominador: fraccion.denominador, factores: denominador.factores }, p);
          if (parciales.operacion !== "parciales") throw new Error("Despacho de parciales");
          v = { operacion: s.operacion, fraccion, denominador, parciales, expresion: entero(0) };
        }
      }
    }
    const expresion = materializar(v); comprobarArbol(expresion, p);
    return { ...v, expresion };
  });
}
function comprobarArbol(e: Expresion, p: PolinomiosExactos): void {
  let nodos = 0;
  function contar(profundidad: number): void {
    p.r.paso(); if (++nodos > p.r.p.nodos || profundidad > p.r.p.profundidad) p.r.limite("presentación algebraica");
  }
  function condicion(c: Condicion, profundidad: number): void {
    contar(profundidad);
    if (c.tipo === "y") for (const h of c.partes) condicion(h, profundidad + 1);
    else visitar(c.expr, profundidad + 1);
  }
  function visitar(e: Expresion, profundidad: number): void {
    contar(profundidad);
    if (e.clase === "condicionado") { visitar(e.cuerpo, profundidad + 1); condicion(e.condicion, profundidad + 1); return; }
    for (const h of hijos(e)) visitar(h, profundidad + 1);
  }
  visitar(e, 1);
}
function mismoDisperso(a: PolinomioMultivariante, b: PolinomioMultivariante, p: PolinomiosExactos): boolean {
  if (a.length !== b.length) return false;
  return a.every((t, i) => {
    p.r.paso(); const u = b[i];
    return t.exponentes.length === u.exponentes.length && t.exponentes.every((n, j) => n === u.exponentes[j]) && p.r.comparar(t.coeficiente, p.r.entrada(u.coeficiente)) === 0;
  });
}

/** Comprueba valor exacto, dominio original y forma solicitada. No vuelve a
 * generar la factorización ni las fracciones parciales; verifica sus testigos.
 * La equivalencia de valor por sí sola nunca autoriza borrar una exclusión. */
export function verificarOperacionExpresion(s: PeticionOperacionExpresion, v: OperacionExpresionExacta, opciones: OpcionesExactas = {}): boolean {
  const r = conRecursos(opciones, p => {
    if (s.operacion !== v.operacion) return false;
    comprobarArbol(v.expresion, p);
    if ((s.operacion === "expandir" || s.operacion === "agrupar") && (v.operacion === "expandir" || v.operacion === "agrupar")) {
      if (s.variables.join("\0") !== v.variables.join("\0") || (s.operacion === "agrupar" ? v.variable !== s.variable : v.variable !== undefined)) return false;
      if (!mismoDisperso(extraerDisperso(s, p), v.polinomio, p)) return false;
      const salida = extraerPolinomiosMultivariantes([v.expresion], s.variables, { recursos: p.r });
      if (salida.estado !== "calculado" || !mismoDisperso(v.polinomio, salida.valor[0], p)) return false;
    } else if ((s.operacion === "simplificar" || s.operacion === "cancelar" || s.operacion === "factorizar" || s.operacion === "parciales") && "fraccion" in v) {
      if (verificarProveedorExacto({ operacion: "fraccion", expresion: s.expresion, variable: s.variable }, { operacion: "fraccion", fraccion: v.fraccion }, { recursos: p.r }).estado !== "demostrada") return false;
      if (v.operacion !== "cancelar" && v.operacion !== "simplificar") {
        if (!verificarFactorizacionRacional(v.fraccion.denominador, v.denominador, { recursos: p.r })) return false;
        if (v.operacion === "factorizar") {
          if (v.fraccion.numerador.length ? !v.numerador || !verificarFactorizacionRacional(v.fraccion.numerador, v.numerador, { recursos: p.r }) : v.numerador !== null) return false;
        } else {
          const f = v.fraccion;
          if (verificarProveedorExacto({ operacion: "parciales", numerador: f.numerador, denominador: f.denominador, factores: v.denominador.factores }, { operacion: "parciales", ...v.parciales }, { recursos: p.r }).estado !== "demostrada") return false;
          // Cada potencia aparece una vez como máximo y sobre un factor
          // irreducible certificado. Se prohíben términos cero o redundantes.
          const vistos = new Set<string>();
          for (const t of v.parciales.terminos) {
            const i = v.denominador.factores.findIndex(f => p.iguales(f.factor, t.factor));
            const clave = `${i}:${t.potencia}`;
            if (i < 0 || t.potencia > v.denominador.factores[i].multiplicidad || !t.numerador.length || vistos.has(clave)) return false;
            vistos.add(clave);
          }
        }
      }
    } else return false;
    // Identidad estructural exige conservar los productos factorizados o los
    // grupos por potencias, aunque otra forma tuviese exactamente el mismo valor.
    const esperado = materializar(v); comprobarArbol(esperado, p);
    return iguales(v.expresion, esperado);
  });
  return r.estado === "calculado" && r.valor;
}
