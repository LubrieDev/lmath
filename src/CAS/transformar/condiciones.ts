import { type Expresion, entero } from "../nucleo/expresion";
import { type Racional, CERO, UNO, negado } from "../../math/racional";
import { type ContextoSimbolico, type Dictamen, type FormulaSupuestos, type OperadorSupuesto,
  type IntervaloExacto } from "./contrato";
import { inspeccionar, LIMITES_SIMBOLICOS } from "./estructura";
import { FalloProveedor, RecursosExactos, type OpcionesExactas } from "./exactos/recursos";
import {type CotaPi,cotaRacional,CERO_COTA,PI_COTA,sumarCotas,negarCota,escalarCota,dividirCota,compararCotas,pisoCota} from "../numeros/cotasPi";
import {compararConstantesElementales} from "../numeros/compararElementales";

const MAX_RAMAS = 32, MAX_SIMBOLOS = 12, MAX_FORMULA = 128;
interface Cota { readonly valor: CotaPi; readonly estricta: boolean }
interface Arista { readonly x: string; readonly y: string; readonly cota: Cota }
interface Forma { readonly constante: CotaPi; readonly terminos: ReadonlyMap<string, Racional> }
interface Diferencia { readonly x: string; readonly y: string; readonly cota: CotaPi; readonly constante?: CotaPi }
export interface RamaSupuestos { readonly nombres: readonly string[]; readonly cotas: readonly (readonly (Cota | null)[])[] }
export type EstadoSupuestos = "compatible" | "inconsistente" | "presupuesto" | "cancelado" | "no-soportado" | "entrada-invalida";
export interface AnalisisSupuestos { readonly estado: EstadoSupuestos; readonly ramas: number; readonly motivo?: string }
export type PreparacionSupuestos = { readonly estado: "compatible"; readonly ramas: readonly RamaSupuestos[]; readonly recursos: RecursosExactos }
  | { readonly estado: Exclude<EstadoSupuestos, "compatible">; readonly motivo: string };
const operadores = ["=", "!=", "<", "<=", ">", ">="];
const fallar = (motivo: string): never => { throw new FalloProveedor("no-soportado", motivo); };

/** Valida tamaño y representación antes de copiar/recorrer recursivamente. No
 * afirma que el sistema sea consistente ni que todo predicado sea decidible. */
export function formulaValida(f: FormulaSupuestos, recursos?: RecursosExactos): boolean {
  const pila = [{ f, profundidad: 1 }]; let nodos = 0;
  const racionalValido = (q: Racional): boolean => {
    const techo = 1n << 512n;
    if (typeof q.n !== "bigint" || typeof q.d !== "bigint" || q.n >= techo || q.n <= -techo || q.d >= techo) return false;
    try { (recursos ?? new RecursosExactos({ reloj: () => 0, presupuesto: { bits: 512 } })).entrada(q); return true; }
    catch (e) {
      if (recursos && e instanceof FalloProveedor && (e.estado === "presupuesto" || e.estado === "cancelado")) throw e;
      if (e instanceof FalloProveedor) return false; throw e;
    }
  };
  while (pila.length) {
    recursos?.paso();
    const { f: a, profundidad } = pila.pop()!;
    if (++nodos > MAX_FORMULA || profundidad > 16) return false;
    if (a.tipo === "comparacion") {
      if (!operadores.includes(a.operador)) return false;
      for (const e of [a.izquierda, a.derecha]) {
        const i = inspeccionar(e, { ...LIMITES_SIMBOLICOS, nodos: 128, profundidadAST: 32, bits: 512 });
        if (!i.valida) return false;
        recursos?.paso(i.nodos);
        nodos += i.nodos;
      }
    } else if (a.tipo === "intervalo") {
      if (!a.simbolo || a.simbolo.length > 1024) return false;
      for (const extremo of [a.inferior, a.superior])
        if (extremo && (typeof extremo.cerrado !== "boolean" || !racionalValido(extremo.valor))) return false;
    } else if (a.tipo === "y" || a.tipo === "o") {
      if (a.condiciones.length + nodos + pila.length > MAX_FORMULA) return false;
      for (const h of a.condiciones) pila.push({ f: h, profundidad: profundidad + 1 });
    } else return false;
    if (nodos > MAX_FORMULA) return false;
  }
  return true;
}

function afinar(a: Forma, b: Forma, r: RecursosExactos): Forma {
  r.reservar(a.terminos.size + b.terminos.size);
  const ts = new Map(a.terminos);
  for (const [v, q] of b.terminos) {
    const n = r.suma(ts.get(v) ?? CERO, q);
    if (n.n) ts.set(v, n); else ts.delete(v);
  }
  if (ts.size > MAX_SIMBOLOS) r.limite("símbolos");
  return { constante: sumarCotas(a.constante, b.constante,r), terminos: ts };
}
function escalar(a: Forma, k: Racional, r: RecursosExactos): Forma {
  const ts = new Map<string, Racional>(); r.reservar(a.terminos.size);
  for (const [v, q] of a.terminos) { const n = r.producto(q, k); if (n.n) ts.set(v, n); }
  return { constante: escalarCota(a.constante,k,r), terminos: ts };
}
function afin(e: Expresion, r: RecursosExactos, contador = { n: 0 }, profundidad = 1): Forma {
  r.paso();
  if (++contador.n > 128 || profundidad > 32) r.limite("expresión relacional");
  if (e.clase === "literal" && e.numero.clase === "racional") return { constante: cotaRacional(r.entrada(e.numero.valor)), terminos: new Map() };
  if (e.clase === "constante" && e.nombre === "pi") return {constante:PI_COTA,terminos:new Map()};
  if (e.clase === "potencia"&&e.base.clase==="literal"&&e.base.numero.clase==="racional"&&e.exponente.clase==="literal"&&e.exponente.numero.clase==="racional"&&e.exponente.numero.valor.n===-1n&&e.exponente.numero.valor.d===1n)
    return {constante:cotaRacional(r.cociente(UNO,r.entrada(e.base.numero.valor))),terminos:new Map()};
  if (e.clase === "simbolo" && e.nombre && e.nombre.length <= 1024) return { constante: CERO_COTA, terminos: new Map([[e.nombre, UNO]]) };
  if (e.clase !== "suma" && e.clase !== "producto") return fallar("se requieren expresiones afines totales");
  const hs = e.clase === "suma" ? e.sumandos : e.factores;
  if (hs.length > 128 - contador.n) r.limite("expresión relacional");
  let a: Forma = { constante: cotaRacional(e.clase === "suma" ? CERO : UNO), terminos: new Map() };
  for (const h of hs) {
    const b = afin(h, r, contador, profundidad + 1);
    if (e.clase === "suma") a = afinar(a, b, r);
    else if (!a.terminos.size&&!a.constante.pi.n) a = escalar(b, a.constante.racional, r);
    else if (!b.terminos.size&&!b.constante.pi.n) a = escalar(a, b.constante.racional, r);
    else return fallar("producto no afín");
  }
  return a;
}
function diferencia(a: Expresion, b: Expresion, r: RecursosExactos): Diferencia {
  const f = afinar(afin(a, r), escalar(afin(b, r), { n: -1n, d: 1n }, r), r);
  const ts = [...f.terminos];
  if (!ts.length) return { x: "", y: "", cota: CERO_COTA, constante: f.constante };
  if (ts.length > 2) return fallar("relación fuera de diferencias de símbolos");
  const positivo = ts.find(([, q]) => q.n > 0n), negativo = ts.find(([, q]) => q.n < 0n);
  if (ts.length === 2 && (!positivo || !negativo || r.suma(positivo[1], negativo[1]).n !== 0n))
    return fallar("coeficientes distintos en relación de diferencias");
  const k = positivo?.[1] ?? negado(negativo![1]);
  return { x: positivo?.[0] ?? "", y: negativo?.[0] ?? "", cota: dividirCota(negarCota(f.constante),k,r) };
}
const cumple = (n: number, op: OperadorSupuesto): boolean =>
  op === "=" ? n === 0 : op === "!=" ? n !== 0 : op === "<" ? n < 0 : op === "<=" ? n <= 0 : op === ">" ? n > 0 : n >= 0;
function restricciones(d: Diferencia, op: OperadorSupuesto, r: RecursosExactos): Arista[][] {
  r.paso();
  if (!operadores.includes(op)) throw new FalloProveedor("entrada-invalida", "operador");
  if (d.constante) return cumple(compararCotas(d.constante,CERO_COTA,r), op) ? [[]] : [];
  const le = (inversa: boolean, estricta: boolean): Arista => ({ x: inversa ? d.y : d.x, y: inversa ? d.x : d.y,
    cota: { valor: inversa ? negarCota(d.cota) : d.cota, estricta } });
  if (op === "=") return [[le(false, false), le(true, false)]];
  if (op === "!=") return [[le(false, true)], [le(true, true)]];
  return [[le(op === ">" || op === ">=", op === "<" || op === ">")]];
}
function cruzar(a: Arista[][], b: Arista[][], r: RecursosExactos): Arista[][] {
  if (a.length * b.length > MAX_RAMAS) r.limite("ramas");
  const salida: Arista[][] = [];
  for (const x of a) for (const y of b) { r.reservar(x.length + y.length + 1); salida.push([...x, ...y]); }
  return salida;
}
function expandir(f: FormulaSupuestos, r: RecursosExactos): Arista[][] {
  r.paso();
  if (f.tipo === "comparacion") return restricciones(diferencia(f.izquierda, f.derecha, r), f.operador, r);
  if (f.tipo === "intervalo") {
    const a: Arista[] = [];
    if (f.superior) a.push({ x: f.simbolo, y: "", cota: { valor: cotaRacional(r.entrada(f.superior.valor)), estricta: !f.superior.cerrado } });
    if (f.inferior) a.push({ x: "", y: f.simbolo, cota: { valor: cotaRacional(negado(r.entrada(f.inferior.valor))), estricta: !f.inferior.cerrado } });
    return [a];
  }
  let a: Arista[][] = f.tipo === "y" ? [[]] : [];
  for (const h of f.condiciones) {
    const b = expandir(h, r);
    if (f.tipo === "y") a = cruzar(a, b, r);
    else { if (a.length + b.length > MAX_RAMAS) r.limite("ramas"); r.reservar(b.length); a.push(...b); }
  }
  return a;
}
function masFuerte(a: Cota, b: Cota | null, r: RecursosExactos): boolean {
  if (!b) return true;
  const n = compararCotas(a.valor,b.valor,r);
  return n < 0 || (n === 0 && a.estricta && !b.estricta);
}
function cerrar(aristas: readonly Arista[], enteros: ReadonlySet<string>, r: RecursosExactos): RamaSupuestos | null {
  const nombres = [""];
  for (const a of aristas) for (const v of [a.x, a.y]) if (!nombres.includes(v)) nombres.push(v);
  for (const v of enteros) if (!nombres.includes(v)) nombres.push(v);
  if (nombres.length > MAX_SIMBOLOS + 1) r.limite("símbolos");
  const n = nombres.length; r.reservar(n * n);
  const m: Array<Array<Cota | null>> = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => i === j ? { valor: CERO_COTA, estricta: false } : null));
  for (const a of aristas) {
    const i = nombres.indexOf(a.x), j = nombres.indexOf(a.y);
    if (masFuerte(a.cota, m[i][j], r)) m[i][j] = a.cota;
  }
  const imposible = (): boolean => m.some((fila, i) => {const n=compararCotas(fila[i]!.valor,CERO_COTA,r);return n<0||(n===0&&fila[i]!.estricta);});
  const floyd = (): void => {
    for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      r.paso();
      const a = m[i][k], b = m[k][j];
      if (!a || !b) continue;
      const c = { valor: sumarCotas(a.valor,b.valor,r), estricta: a.estricta || b.estricta };
      if (masFuerte(c, m[i][j], r)) m[i][j] = c;
    }
  };
  floyd(); if (imposible()) return null;
  // La diferencia de dos enteros es entera. Redondeo exacto hacia abajo;
  // para cota estricta entera se resta uno, también con valores negativos.
  let cambio = false;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const a = m[i][j];
    if (!a || (i && !enteros.has(nombres[i])) || (j && !enteros.has(nombres[j]))) continue;
    const q = a.valor, piso = pisoCota(q,r);
    const b = { valor: cotaRacional(r.racional(piso - (a.estricta && !q.pi.n&&q.racional.d === 1n ? 1n : 0n))), estricta: false };
    if (masFuerte(b, a, r)) { m[i][j] = b; cambio = true; }
  }
  if (cambio) floyd();
  return imposible() ? null : { nombres, cotas: m };
}

export function prepararSupuestos(c: ContextoSimbolico, opciones: OpcionesExactas = {}): PreparacionSupuestos {
  try {
    const r = new RecursosExactos({ ...opciones, presupuesto: { bits: 512, ...opciones.presupuesto } });
    if (c.condiciones && !formulaValida(c.condiciones, r)) throw new FalloProveedor("entrada-invalida", "fórmula de supuestos");
    if (c.supuestos.length > 256) throw new FalloProveedor("entrada-invalida", "supuestos");
    let alternativas = c.condiciones ? expandir(c.condiciones, r) : [[]] as Arista[][];
    const enteros = new Set<string>();
    for (const s of c.supuestos) {
      if (!s.simbolo || s.simbolo.length > 1024) throw new FalloProveedor("entrada-invalida", "símbolo");
      if (s.propiedad === "entero") { enteros.add(s.simbolo); continue; }
      const op = ({ positivo: ">", negativo: "<", noNegativo: ">=", noPositivo: "<=", cero: "=", noCero: "!=" } as const)[s.propiedad];
      if (!op) throw new FalloProveedor("entrada-invalida", "propiedad");
      alternativas = cruzar(alternativas, restricciones({ x: s.simbolo, y: "", cota: CERO_COTA }, op, r), r);
    }
    const ramas: RamaSupuestos[] = [];
    for (const a of alternativas) { const rama = cerrar(a, enteros, r); if (rama) ramas.push(rama); }
    r.paso(0);
    return ramas.length ? { estado: "compatible", ramas, recursos: r } : { estado: "inconsistente", motivo: "todas las alternativas son contradictorias" };
  } catch (e) {
    if (!(e instanceof FalloProveedor)) throw e;
    return { estado: e.estado, motivo: e.motivo };
  }
}
export function analizarSupuestos(c: ContextoSimbolico, opciones: OpcionesExactas = {}): AnalisisSupuestos {
  const a = prepararSupuestos(c, opciones);
  return a.estado === "compatible" ? { estado: a.estado, ramas: a.ramas.length } : { estado: a.estado, ramas: 0, motivo: a.motivo };
}

export function consultarEnRama(a: Expresion, op: OperadorSupuesto, b: Expresion, rama: RamaSupuestos, r: RecursosExactos): Dictamen {
  let d:Diferencia;
  try {d=diferencia(a,b,r);}
  catch(error) {
    if(!(error instanceof FalloProveedor)||error.estado!=="no-soportado")throw error;
    const n=compararConstantesElementales(a,b,r);
    return n===undefined?"desconocido":cumple(n,op)?"demostrado":"refutado";
  }
  if (d.constante) return cumple(compararCotas(d.constante,CERO_COTA,r), op) ? "demostrado" : "refutado";
  function implica(inversa: boolean, estricta: boolean): boolean {
    const i = rama.nombres.indexOf(inversa ? d.y : d.x), j = rama.nombres.indexOf(inversa ? d.x : d.y);
    if (i < 0 || j < 0) return false;
    const c = rama.cotas[i][j]; if (!c) return false;
    const n = compararCotas(c.valor,inversa ? negarCota(d.cota) : d.cota,r);
    return n < 0 || (n === 0 && (!estricta || c.estricta));
  }
  const le = implica(false, false), lt = implica(false, true), ge = implica(true, false), gt = implica(true, true);
  const si = op === "=" ? le && ge : op === "!=" ? lt || gt : op === "<" ? lt : op === "<=" ? le : op === ">" ? gt : ge;
  const no = op === "=" ? lt || gt : op === "!=" ? le && ge : op === "<" ? ge : op === "<=" ? gt : op === ">" ? le : lt;
  return si ? "demostrado" : no ? "refutado" : "desconocido";
}
export const agregarDictamenes = (ds: readonly Dictamen[]): Dictamen =>
  ds.length && ds.every(d => d === "demostrado") ? "demostrado" : ds.length && ds.every(d => d === "refutado") ? "refutado" : "desconocido";
export function consultarRelacionSupuestos(a: Expresion, op: OperadorSupuesto, b: Expresion, c: ContextoSimbolico,
  opciones: OpcionesExactas = {}): Dictamen {
  if (!operadores.includes(op)) return "desconocido";
  const p = prepararSupuestos(c, opciones);
  if (p.estado !== "compatible") return "desconocido";
  try { return agregarDictamenes(p.ramas.map(r => consultarEnRama(a, op, b, r, p.recursos))); }
  catch (e) { if (e instanceof FalloProveedor) return "desconocido"; throw e; }
}
export function intervaloDeSimbolo(nombre: string, rama: RamaSupuestos): IntervaloExacto {
  const i = rama.nombres.indexOf(nombre);
  if (i < 0) return {};
  const a = rama.cotas[0][i], b = rama.cotas[i][0];
  return { inferior: a&&!a.valor.pi.n ? { valor: negado(a.valor.racional), cerrado: !a.estricta } : undefined,
    superior: b&&!b.valor.pi.n ? { valor: b.valor.racional, cerrado: !b.estricta } : undefined };
}

function copiarExpresion(e: Expresion): Expresion {
  switch (e.clase) {
    case "literal":
      if (e.numero.clase !== "racional") throw new FalloProveedor("entrada-invalida", "literal de supuesto");
      return Object.freeze({ ...e, numero: Object.freeze({ clase: "racional", valor: Object.freeze({ ...e.numero.valor }) }) });
    case "simbolo": case "constante": return Object.freeze({ ...e });
    case "suma": return Object.freeze({ ...e, sumandos: Object.freeze(e.sumandos.map(copiarExpresion)) });
    case "producto": return Object.freeze({ ...e, factores: Object.freeze(e.factores.map(copiarExpresion)) });
    case "potencia": return Object.freeze({ ...e, base: copiarExpresion(e.base), exponente: copiarExpresion(e.exponente) });
    case "aplicacion": return Object.freeze({ ...e, args: Object.freeze(e.args.map(copiarExpresion)) });
    default: throw new FalloProveedor("entrada-invalida", "expresión de supuesto");
  }
}
function copiarFormula(f: FormulaSupuestos): FormulaSupuestos {
  if (f.tipo === "comparacion") return Object.freeze({ ...f, izquierda: copiarExpresion(f.izquierda), derecha: copiarExpresion(f.derecha) });
  if (f.tipo === "intervalo") {
    const copiar = (e: IntervaloExacto["inferior"]) => e && Object.freeze({ valor: Object.freeze({ ...e.valor }), cerrado: e.cerrado });
    return Object.freeze({ ...f, inferior: copiar(f.inferior), superior: copiar(f.superior) });
  }
  return Object.freeze({ ...f, condiciones: Object.freeze(f.condiciones.map(copiarFormula)) });
}
/** Requiere el contexto validado. No comparte fórmulas mutables con el llamador. */
export function copiarContexto(c: ContextoSimbolico): ContextoSimbolico {
  return Object.freeze({ ...c, supuestos: Object.freeze(c.supuestos.map(s => Object.freeze({ ...s }))),
    ...(c.condiciones ? { condiciones: copiarFormula(c.condiciones) } : {}) });
}

export function partirCasosSigno(e: Expresion, c: ContextoSimbolico): readonly {
  readonly caso: "negativo" | "cero" | "positivo"; readonly contexto: ContextoSimbolico; readonly analisis: AnalisisSupuestos;
}[] {
  // Solo expresiones afines totales: los tres casos cubren el universo original.
  if (c.supuestos.length > 256) throw new FalloProveedor("entrada-invalida", "supuestos");
  const r = new RecursosExactos(); diferencia(e, entero(0), r);
  if (c.condiciones && !formulaValida(c.condiciones)) throw new FalloProveedor("entrada-invalida", "fórmula de supuestos");
  return (["negativo", "cero", "positivo"] as const).map(caso => {
    const f: FormulaSupuestos = { tipo: "comparacion", izquierda: e, derecha: entero(0), operador: caso === "negativo" ? "<" : caso === "cero" ? "=" : ">" };
    const condiciones: FormulaSupuestos = c.condiciones ? { tipo: "y", condiciones: [c.condiciones, f] } : f;
    if (!formulaValida(condiciones)) throw new FalloProveedor("presupuesto", "fórmula de casos");
    const contexto = copiarContexto({ ...c, condiciones });
    return { caso, contexto, analisis: analizarSupuestos(contexto) };
  });
}
