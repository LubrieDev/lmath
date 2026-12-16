import { type Expresion, type Aplicacion, entero, racional, simbolo, suma, producto, potencia, resta, hijos } from "../nucleo/expresion";
import { iguales } from "../nucleo/igualdad";
import { CERO, UNO, type Racional } from "../../math/racional";
import type { Polinomio } from "../../math/polinomio";
import { CampoRaizReal } from "./campoAlgebraico";
import { extraerPolinomiosMultivariantes } from "./multivariante";
import { resolverSistemaPolinomicoExacto, verificarSistemaPolinomicoExacto, type SistemaPolinomicoExacto } from "./sistemaPolinomico";
import { refinarSistemaPolinomicoGenerado, verificarSistemaPolinomicoRefinado, type ProyeccionIdealFinito } from "./sistemaPolinomicoRefinado";
import type { RadicalIdealCeroDimensional } from "./radicalIdeal";
import { conRecursos, type ResultadoExacto } from "../transformar/exactos/proveedores";
import { FalloProveedor, type OpcionesExactas } from "../transformar/exactos/recursos";
import type { PolinomiosExactos } from "../transformar/exactos/polinomios";

export interface PeticionEcuacionRadical { readonly expresion: Expresion; readonly variable: string }
export type DefinicionRadical =
  | { readonly tipo: "raiz"; readonly variable: string; readonly argumento: Expresion; readonly indice: number }
  | { readonly tipo: "inverso"; readonly variable: string; readonly argumento: Expresion };
export interface AlgebraizacionRadical {
  readonly definiciones: readonly DefinicionRadical[];
  readonly variables: readonly string[];
  readonly ecuaciones: readonly Expresion[];
  /** An optional rational linear separating coordinate, not a branch choice. */
  readonly separador?: { readonly variable: string; readonly coeficientes: readonly Racional[] };
}
export interface RefinamientoEcuacionRadical {
  readonly radical: RadicalIdealCeroDimensional;
  readonly proyeccion: ProyeccionIdealFinito;
}
interface BaseRadical {
  readonly variable: string; readonly algebraizacion: AlgebraizacionRadical;
  readonly convencion: "raices-reales-principales-e-inversos-definidos";
  /** Optional zero-set proof; the refined ideal is not equal to the original. */
  readonly refinamiento?: RefinamientoEcuacionRadical;
}
export type EcuacionRadicalReal = BaseRadical & (
  | { readonly tipo: "vacio"; readonly sistema: Extract<SistemaPolinomicoExacto, { tipo: "vacio" }>;
      readonly alcance: "todas-las-soluciones-reales-originales" }
  | { readonly tipo: "finitas"; readonly sistema: Extract<SistemaPolinomicoExacto, { tipo: "finitas" }>;
      /** One flag for every real algebraic candidate, including rejected branches. */
      readonly admitidas: readonly boolean[]; readonly alcance: "todas-las-soluciones-reales-originales" }
  | { readonly tipo: "condicional"; readonly sistema: Extract<SistemaPolinomicoExacto, { tipo: "implicito" }>;
      readonly alcance: "algebraizacion-exacta-con-ramas-reales-sin-proyeccion" }
);
const fallo = (motivo: string): never => { throw new FalloProveedor("no-soportado", motivo); };
function acotar(e: Expresion, p: PolinomiosExactos): void {
  const pila = [{ e, nivel: 1 }]; let n = 0;
  while (pila.length) {
    p.r.paso(); const h = pila.pop()!;
    if (++n > p.r.p.nodos || h.nivel > p.r.p.profundidad) p.r.limite("AST de ecuación radical");
    for (const e of hijos(h.e)) pila.push({ e, nivel: h.nivel + 1 });
  }
}
function enteroAcotado(q: Racional, p: PolinomiosExactos): number {
  if (q.d !== 1n) return fallo("exponente radical no entero");
  if (q.n > BigInt(p.r.p.grado) || q.n < -BigInt(p.r.p.grado)) p.r.limite("exponente radical");
  return Number(q.n);
}
/** Strict constant arithmetic; no normalization can erase 0^0 or a denominator. */
function constante(e: Expresion, p: PolinomiosExactos): Racional {
  p.r.paso();
  if (e.clase === "literal" && e.numero.clase === "racional") return p.r.entrada(e.numero.valor);
  if (e.clase === "suma") return e.sumandos.reduce((q, h) => p.r.suma(q, constante(h, p)), CERO);
  if (e.clase === "producto") return e.factores.reduce((q, h) => p.r.producto(q, constante(h, p)), UNO);
  if (e.clase === "potencia") {
    const k = enteroAcotado(constante(e.exponente, p), p); let b = constante(e.base, p), a = UNO;
    if (k <= 0 && !b.n) throw new FalloProveedor("entrada-invalida", "potencia constante indefinida");
    if (k < 0) b = p.r.cociente(UNO, b);
    for (let i = 0; i < Math.abs(k); i++) a = p.r.producto(a, b);
    return a;
  }
  return fallo("exponente o índice fuera de constantes racionales");
}
function constanteSiRacional(e: Expresion, p: PolinomiosExactos): Racional | null {
  const pila = [e];
  while (pila.length) {
    p.r.paso(); const h = pila.pop()!;
    if (h.clase !== "literal" && h.clase !== "suma" && h.clase !== "producto" && h.clase !== "potencia") return null;
    if (h.clase === "literal" && h.numero.clase !== "racional") return null;
    pila.push(...hijos(h));
  }
  return constante(e, p);
}
function potenciaConstante(q: Racional, k: number, p: PolinomiosExactos): Expresion {
  if (k <= 0 && !q.n) throw new FalloProveedor("entrada-invalida", "potencia constante indefinida");
  let a = UNO, b = k < 0 ? p.r.cociente(UNO, q) : q;
  for (let i = 0; i < Math.abs(k); i++) a = p.r.producto(a, b);
  return racional(a);
}
function indice(e: Aplicacion, p: PolinomiosExactos): number {
  let n: number;
  if (e.funcion === "sqrt" && e.args.length === 1) n = 2;
  else if (e.funcion === "cbrt" && e.args.length === 1) n = 3;
  else if (e.funcion === "nthRoot" && e.args.length === 2) n = enteroAcotado(constante(e.args[1], p), p);
  else return fallo("aplicación fuera de raíces reales");
  if (n < 2 || n > 8) return fallo("índice radical fuera de 2..8");
  return n;
}
function validar(s: PeticionEcuacionRadical, p: PolinomiosExactos): void {
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(s.variable) || s.variable.length > 48)
    throw new FalloProveedor("entrada-invalida", "variable de ecuación radical");
  acotar(s.expresion, p);
}
function generarAlgebraizacion(s: PeticionEcuacionRadical, p: PolinomiosExactos): AlgebraizacionRadical {
  const definiciones: DefinicionRadical[] = [], ecuaciones: Expresion[] = [];
  const definir = (d: Omit<Extract<DefinicionRadical, { tipo: "raiz" }>, "variable"> | Omit<Extract<DefinicionRadical, { tipo: "inverso" }>, "variable">, argumento: Expresion): Expresion => {
    const anterior = definiciones.find(h => h.tipo === d.tipo && iguales(h.argumento, d.argumento) &&
      (h.tipo !== "raiz" || d.tipo === "raiz" && h.indice === d.indice));
    if (anterior) return simbolo(anterior.variable);
    if (definiciones.length >= 5) return fallo("más de cinco raíces/inversos auxiliares");
    const variable = `${s.variable}__r${definiciones.length}`, z = simbolo(variable);
    p.r.reservar(1); definiciones.push({ ...d, variable });
    ecuaciones.push(d.tipo === "raiz" ? resta(potencia(z, entero(d.indice)), argumento) : resta(producto([z, argumento]), entero(1)));
    return z;
  };
  const leer = (e: Expresion): Expresion => {
    p.r.paso();
    if (e.clase === "literal" && e.numero.clase === "racional") return racional(p.r.entrada(e.numero.valor));
    if (e.clase === "simbolo") return e.nombre === s.variable ? e : fallo("ecuación radical con parámetros libres");
    if (e.clase === "suma") return suma(e.sumandos.map(leer));
    if (e.clase === "producto") return producto(e.factores.map(leer));
    if (e.clase === "aplicacion") {
      const n = indice(e, p), a = leer(e.args[0]);
      return definir({ tipo: "raiz", argumento: e.args[0], indice: n }, a);
    }
    if (e.clase === "potencia") {
      const k = enteroAcotado(constante(e.exponente, p), p), a = leer(e.base);
      const q = constanteSiRacional(e.base, p); if (q) return potenciaConstante(q, k, p);
      if (k <= 0) {
        const inverso = definir({ tipo: "inverso", argumento: e.base }, a);
        return k === 0 ? entero(1) : potencia(inverso, entero(-k));
      }
      return k === 1 ? a : potencia(a, entero(k));
    }
    return fallo("expresión fuera de aritmética racional y radicales reales");
  };
  const final = leer(s.expresion); ecuaciones.push(final);
  return { definiciones, ecuaciones, variables: [...definiciones.map(d => d.variable), s.variable] };
}
/** Check an offered algebraization by local polynomial identities. This does
 * not generate definitions, pick a separator, or run elimination. */
function verificarAlgebraizacion(s: PeticionEcuacionRadical, a: AlgebraizacionRadical, p: PolinomiosExactos): boolean {
  if (a.definiciones.length > 5 || a.variables.length > 6) return false;
  const nombres = [...a.definiciones.map(d => d.variable), s.variable];
  if (new Set(nombres).size !== nombres.length || nombres.some(n => !/^[A-Za-z][A-Za-z0-9_]*$/.test(n) || n.length > 64)) return false;
  if (a.separador) {
    if (nombres.includes(a.separador.variable) || !/^[A-Za-z][A-Za-z0-9_]*$/.test(a.separador.variable) || a.separador.variable.length > 64 ||
      a.separador.coeficientes.length !== nombres.length) return false;
    nombres.push(a.separador.variable);
  }
  if (a.variables.length !== nombres.length || new Set(a.variables).size !== nombres.length || a.variables.some(n => !nombres.includes(n)) ||
    a.ecuaciones.length !== a.definiciones.length + 1 + (a.separador ? 1 : 0)) return false;
  const esperadas: Expresion[] = [], usados = new Set<number>();
  const leer = (e: Expresion, disponibles: number, registrar: boolean): Expresion => {
    p.r.paso();
    if (e.clase === "literal" && e.numero.clase === "racional") return racional(p.r.entrada(e.numero.valor));
    if (e.clase === "simbolo") return e.nombre === s.variable ? e : fallo("parámetro radical no admitido");
    if (e.clase === "suma") return suma(e.sumandos.map(h => leer(h, disponibles, registrar)));
    if (e.clase === "producto") return producto(e.factores.map(h => leer(h, disponibles, registrar)));
    const buscar = (tipo: DefinicionRadical["tipo"], argumento: Expresion, n?: number): Expresion => {
      const indices = a.definiciones.flatMap((d, i) => d.tipo === tipo && iguales(d.argumento, argumento) &&
        (d.tipo !== "raiz" || d.indice === n) ? [i] : []);
      if (indices.length !== 1 || indices[0] >= disponibles) return fallo("referencia auxiliar radical inválida");
      if (registrar) usados.add(indices[0]); return simbolo(a.definiciones[indices[0]].variable);
    };
    if (e.clase === "aplicacion") {
      const n = indice(e, p); leer(e.args[0], disponibles, registrar);
      return buscar("raiz", e.args[0], n);
    }
    if (e.clase === "potencia") {
      const k = enteroAcotado(constante(e.exponente, p), p), b = leer(e.base, disponibles, registrar);
      const q = constanteSiRacional(e.base, p); if (q) return potenciaConstante(q, k, p);
      if (k > 0) return k === 1 ? b : potencia(b, entero(k));
      const z = buscar("inverso", e.base); return k === 0 ? entero(1) : potencia(z, entero(-k));
    }
    return fallo("testigo radical fuera de la gramática original");
  };
  for (let i = 0; i < a.definiciones.length; i++) {
    const d = a.definiciones[i]; acotar(d.argumento, p);
    const argumento = leer(d.argumento, i, false), z = simbolo(d.variable);
    if (d.tipo === "raiz") {
      if (!Number.isSafeInteger(d.indice) || d.indice < 2 || d.indice > 8) return false;
      esperadas.push(resta(potencia(z, entero(d.indice)), argumento));
    } else if (d.tipo === "inverso") esperadas.push(resta(producto([z, argumento]), entero(1)));
    else return false;
  }
  esperadas.push(leer(s.expresion, a.definiciones.length, true));
  if (usados.size !== a.definiciones.length) return false;
  if (a.separador) esperadas.push(resta(simbolo(a.separador.variable), suma(a.separador.coeficientes.map((q, i) => producto([racional(p.r.entrada(q)), simbolo(nombres[i])])))));
  for (const e of a.ecuaciones) acotar(e, p);
  const dif = extraerPolinomiosMultivariantes(esperadas.map((e, i) => resta(e, a.ecuaciones[i])), a.variables, { recursos: p.r });
  return dif.estado === "calculado" && dif.valor.every(q => !q.length);
}
/** Reevaluate the raw original AST in the candidate field. No cleared
 * denominator, branch sign supplied by the generator, or numerical tolerance
 * can replace this check. */
function originalEnRaiz(s: PeticionEcuacionRadical, a: AlgebraizacionRadical, v: Extract<SistemaPolinomicoExacto, { tipo: "finitas" }>, i: number, p: PolinomiosExactos): boolean {
  const c = new CampoRaizReal(v.raices[i], p), variables = v.certificado.variables, variable = v.coordenadas[variables.indexOf(s.variable)];
  let definida = true;
  const leer = (e: Expresion): Polinomio => {
    p.r.paso();
    if (e.clase === "literal" && e.numero.clase === "racional") return [p.r.entrada(e.numero.valor)];
    if (e.clase === "simbolo" && e.nombre === s.variable) return c.entrada(variable);
    if (e.clase === "suma") return e.sumandos.reduce((a, h) => c.suma(a, leer(h)), [] as Polinomio);
    if (e.clase === "producto") return e.factores.reduce((a, h) => c.producto(a, leer(h)), [UNO] as Polinomio);
    if (e.clase === "aplicacion") {
      const n = indice(e, p), argumento = leer(e.args[0]);
      const d = a.definiciones.find(d => d.tipo === "raiz" && d.indice === n && iguales(d.argumento, e.args[0]));
      if (!d) return fallo("raíz original sin coordenada");
      const z = c.entrada(v.coordenadas[variables.indexOf(d.variable)]); let elevado: Polinomio = [UNO];
      for (let j = 0; j < n; j++) elevado = c.producto(elevado, z);
      if (!c.iguales(elevado, argumento) || n % 2 === 0 && c.signo(z) < 0) definida = false;
      return z;
    }
    if (e.clase === "potencia") {
      const k = enteroAcotado(constante(e.exponente, p), p); let b = leer(e.base), r: Polinomio = [UNO];
      if (k <= 0 && c.cero(b)) { definida = false; return []; }
      if (k < 0) b = c.inverso(b);
      for (let j = 0; j < Math.abs(k); j++) r = c.producto(r, b);
      return r;
    }
    return fallo("original fuera de la gramática radical");
  };
  const valor = leer(s.expresion); return definida && c.cero(valor);
}
function ejecutarSistema(a: AlgebraizacionRadical, p: PolinomiosExactos): SistemaPolinomicoExacto {
  const r = resolverSistemaPolinomicoExacto(a.ecuaciones, a.variables, { recursos: p.r });
  if (r.estado !== "calculado") throw new FalloProveedor(r.estado, r.motivo); return r.valor;
}
export function resolverEcuacionRadical(s: PeticionEcuacionRadical, opciones: OpcionesExactas = {}): ResultadoExacto<EcuacionRadicalReal> {
  return conRecursos(opciones, p => {
    validar(s, p); const a = generarAlgebraizacion(s, p); let v = ejecutarSistema(a, p), refinamiento: RefinamientoEcuacionRadical | undefined;
    if (v.tipo === "implicito" && v.certificado.dimension === "cero-dimensional") {
      const r = refinarSistemaPolinomicoGenerado(a.ecuaciones, a.variables, v, p);
      if (r.tipo === "refinado") { refinamiento = { radical: r.radical, proyeccion: r.proyeccion }; v = r.sistema; }
    }
    const comun = { variable: s.variable, algebraizacion: a, convencion: "raices-reales-principales-e-inversos-definidos" as const,
      ...(refinamiento ? { refinamiento } : {}) };
    if (v.tipo === "vacio") return { ...comun, tipo: "vacio", sistema: v, alcance: "todas-las-soluciones-reales-originales" };
    if (v.tipo === "implicito") return { ...comun, tipo: "condicional", sistema: v, alcance: "algebraizacion-exacta-con-ramas-reales-sin-proyeccion" };
    // Generation uses the algebraized branch signs; the independent verifier
    // below instead reevaluates the original expression, including inverses.
    const admitidas = v.raices.map(r => {
      const c = new CampoRaizReal(r, p);
      return a.definiciones.every(d => d.tipo !== "raiz" || d.indice % 2 !== 0 || c.signo(v.coordenadas[v.certificado.variables.indexOf(d.variable)]) >= 0);
    });
    return { ...comun, tipo: "finitas", sistema: v, admitidas, alcance: "todas-las-soluciones-reales-originales" };
  });
}
/** Does not invoke algebraization generation, Groebner construction, coordinate
 * selection or root isolation. Completeness comes from checked polynomial
 * elimination and checking every real candidate in the unmodified source. */
export function verificarEcuacionRadical(s: PeticionEcuacionRadical, v: EcuacionRadicalReal, opciones: OpcionesExactas = {}): boolean {
  const r = conRecursos(opciones, p => {
    validar(s, p);
    if (v.variable !== s.variable || v.convencion !== "raices-reales-principales-e-inversos-definidos" || !verificarAlgebraizacion(s, v.algebraizacion, p)) return false;
    const a = v.algebraizacion, opt = { recursos: p.r };
    if (v.refinamiento) {
      const r = v.refinamiento, sistema = v.sistema;
      const coordenadas = sistema.tipo === "finitas" ? a.variables.map(n => sistema.coordenadas[r.proyeccion.variables.indexOf(n)]) : null;
      if (!verificarSistemaPolinomicoRefinado(a.ecuaciones, a.variables, { tipo: "refinado", radical: r.radical,
        proyeccion: r.proyeccion, sistema: v.sistema, coordenadas }, opt)) return false;
    } else if (!verificarSistemaPolinomicoExacto(a.ecuaciones, a.variables, v.sistema, opt)) return false;
    if (v.tipo === "vacio") return v.sistema.tipo === "vacio" && v.alcance === "todas-las-soluciones-reales-originales";
    if (v.tipo === "condicional") return v.sistema.tipo === "implicito" && v.alcance === "algebraizacion-exacta-con-ramas-reales-sin-proyeccion";
    if (v.tipo !== "finitas" || v.sistema.tipo !== "finitas" || v.alcance !== "todas-las-soluciones-reales-originales" || v.admitidas.length !== v.sistema.raices.length) return false;
    return v.admitidas.every((b, i) => typeof b === "boolean" && b === originalEnRaiz(s, v.algebraizacion, v.sistema, i, p));
  });
  return r.estado === "calculado" && r.valor;
}
