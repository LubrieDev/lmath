import { type Expresion, type Condicion, entero, suma, producto, potencia, resta, cociente, aplicacion, constante, contieneSimbolo, hijos } from "../nucleo/expresion";
import { normalizar } from "../normal/canonica";
import { fichaDe } from "../registro/catalogo";
import { iguales } from "../nucleo/igualdad";
import { RecursosExactos, FalloProveedor, type OpcionesExactas } from "../transformar/exactos/recursos";
import { conRecursos, type ResultadoExacto } from "../transformar/exactos/proveedores";

export interface DiferencialGeneral {
  readonly derivada: Expresion; readonly variable: string; readonly orden: number;
  /** El original debe estar definido y estas condiciones deben cumplirse en un
   * abierto. Son suficientes; no declaran el dominio máximo de la derivada. */
  readonly definida: Expresion; readonly condiciones: readonly Condicion[];
  readonly metodo: "reglas-registro-cadena-producto";
}
export interface DiferencialVectorial {
  readonly expresiones: readonly (readonly Expresion[])[];
  readonly variables: readonly string[]; readonly condiciones: readonly Condicion[];
  readonly definidas: readonly Expresion[];
}
class Diferenciador {
  readonly condiciones: Condicion[] = [];
  constructor(readonly r: RecursosExactos) {}
  cond(c: Condicion): void {
    const pila = [{ c, nivel: 1 }]; let n = 0;
    while (pila.length) {
      this.r.paso(); const { c: h, nivel } = pila.pop()!;
      if (++n > this.r.p.nodos || nivel > this.r.p.profundidad) this.r.limite("conjunción diferencial");
      if (h.tipo === "y") { for (const c of h.partes) pila.push({ c, nivel: nivel + 1 }); continue; }
      if (!["positivo", "noNegativo", "noCero", "acotado"].includes(h.tipo)) throw new FalloProveedor("entrada-invalida", "condición diferencial");
      if (!this.condiciones.some(g => g.tipo === h.tipo && iguales(g.expr, h.expr))) { this.r.reservar(1); this.condiciones.push(h); }
    }
  }
  validar(e: Expresion): void {
    const pila = [{ e, nivel: 1 }]; let nodos = 0;
    while (pila.length) {
      this.r.paso(); const h = pila.pop()!;
      if (++nodos > this.r.p.nodos || h.nivel > this.r.p.profundidad) this.r.limite("AST diferencial");
      if (h.e.clase === "literal") {
        if (h.e.numero.clase !== "racional") throw new FalloProveedor("no-soportado", "derivación general requiere literales exactos"); this.r.entrada(h.e.numero.valor);
      } else if (!["simbolo", "constante", "suma", "producto", "potencia", "aplicacion", "condicionado"].includes(h.e.clase)) throw new FalloProveedor("no-soportado", "familias o ligaduras en derivación general");
      if (h.e.clase === "condicionado") this.cond(h.e.condicion);
      if (h.e.clase === "constante" && !["pi", "e", "tau", "phi"].includes(h.e.nombre)) throw new FalloProveedor("entrada-invalida", "constante diferencial");
      if (h.e.clase === "aplicacion") { const f = fichaDe(h.e.funcion);
        if (!f || f.aridad !== null && f.aridad !== h.e.args.length || h.e.args.length === 0) throw new FalloProveedor("entrada-invalida", "función o aridad");
        f.dominioNatural?.(h.e.args).forEach(c => this.cond(c));
      }
      if (h.e.clase === "potencia") { const q = normalizar(h.e.exponente);
        if (q.clase === "literal" && q.numero.clase === "racional") {
          const k = q.numero.valor;
          if (k.d === 1n) { if (k.n <= 0n) this.cond({ tipo: "noCero", expr: h.e.base }); }
          else if (k.d % 2n === 0n) this.cond({ tipo: k.n > 0n ? "noNegativo" : "positivo", expr: h.e.base });
          else if (k.n < 0n) this.cond({ tipo: "noCero", expr: h.e.base });
        } else this.cond({ tipo: "positivo", expr: h.e.base });
      }
      const hs = hijos(h.e); if (hs.length + pila.length + nodos > this.r.p.nodos) this.r.limite("AST diferencial");
      for (const hijo of hs) pila.push({ e: hijo, nivel: h.nivel + 1 });
    }
  }
  derivar(e: Expresion, variable: string): Expresion {
    this.r.paso(); if (!contieneSimbolo(e, variable)) return entero(0);
    if (e.clase === "condicionado") return this.derivar(e.cuerpo, variable);
    if (e.clase === "simbolo") return entero(1);
    if (e.clase === "suma") return suma(e.sumandos.map(h => this.derivar(h, variable)));
    if (e.clase === "producto") {
      this.r.reservar(e.factores.length ** 2);
      return suma(e.factores.flatMap((h, i) => contieneSimbolo(h, variable) ? [producto(e.factores.map((g, j) => i === j ? this.derivar(g, variable) : g))] : []));
    }
    if (e.clase === "potencia") {
      const b = e.base, q = normalizar(e.exponente), db = this.derivar(b, variable);
      if (!contieneSimbolo(q, variable)) {
        if (q.clase === "literal" && q.numero.clase === "racional" && q.numero.valor.d !== 1n)
          this.cond({ tipo: q.numero.valor.d % 2n === 1n ? "noCero" : "positivo", expr: b });
        if (q.clase === "literal" && q.numero.clase === "racional" && q.numero.valor.n === 0n) return entero(0);
        if (q.clase === "literal" && q.numero.clase === "racional" && q.numero.valor.n === q.numero.valor.d) return db;
        return producto([q, potencia(b, normalizar(resta(q, entero(1)))), db]);
      }
      this.cond({ tipo: "positivo", expr: b });
      const terminos = [producto([this.derivar(q, variable), aplicacion("log", [b, constante("e")])])];
      if (contieneSimbolo(b, variable)) terminos.push(producto([q, cociente(db, b)]));
      return producto([e, suma(terminos)]);
    }
    if (e.clase === "aplicacion") {
      // The real odd root of the matching positive odd power is the base
      // itself, including zero. Differentiating the uncancelled chain would
      // introduce a false singularity at that removable intermediate zero.
      const indice = e.funcion === "cbrt" ? entero(3) : e.funcion === "nthRoot" ? normalizar(e.args[1]) : undefined;
      const u = e.args[0];
      if (indice?.clase === "literal" && indice.numero.clase === "racional" && indice.numero.valor.n === 1n && indice.numero.valor.d === 1n)
        return this.derivar(u, variable);
      if (indice?.clase === "literal" && indice.numero.clase === "racional" && indice.numero.valor.d === 1n &&
        indice.numero.valor.n > 0n && indice.numero.valor.n % 2n === 1n && u.clase === "potencia" && iguales(normalizar(u.exponente), indice))
        return this.derivar(u.base, variable);
      const f = fichaDe(e.funcion)!;
      if (!f.derivada) throw new FalloProveedor("no-soportado", `derivada de ${e.funcion} no registrada`);
      f.dominioDerivada?.(e.args).forEach(c => this.cond(c)); this.r.reservar(e.args.length * 4);
      return suma(e.args.flatMap((h, i) => contieneSimbolo(h, variable) ? [producto([f.derivada!(e.args, i), this.derivar(h, variable)])] : []));
    }
    throw new FalloProveedor("no-soportado", "clase fuera de derivación general");
  }
  calcular(e: Expresion, variable: string, orden: number): Expresion {
    if (!variable || variable.length > 1024 || !Number.isSafeInteger(orden) || orden < 1 || orden > 12) throw new FalloProveedor("entrada-invalida", "variable u orden diferencial");
    let d = e; this.validar(d);
    for (let i = 0; i < orden; i++) { d = normalizar(this.derivar(d, variable)); this.validar(d); }
    return d;
  }
}
export function derivarGeneral(e: Expresion, variable: string, orden = 1, opciones: OpcionesExactas = {}): ResultadoExacto<DiferencialGeneral> {
  return conRecursos(opciones, p => { const d = new Diferenciador(p.r), derivada = d.calcular(e, variable, orden);
    return { derivada, variable, orden, definida: e, condiciones: d.condiciones, metodo: "reglas-registro-cadena-producto" }; });
}
function variablesValidas(variables: readonly string[]): void {
  if (!variables.length || variables.length > 12 || variables.some(v => !v || v.length > 1024) || new Set(variables).size !== variables.length)
    throw new FalloProveedor("entrada-invalida", "variables diferenciales");
}
export function jacobianoGeneral(expresiones: readonly Expresion[], variables: readonly string[], opciones: OpcionesExactas = {}): ResultadoExacto<DiferencialVectorial> {
  return conRecursos(opciones, p => { variablesValidas(variables);
    if (!expresiones.length || expresiones.length > 12) throw new FalloProveedor("entrada-invalida", "dimensión diferencial");
    const d = new Diferenciador(p.r), matriz = expresiones.map(e => variables.map(v => d.calcular(e, v, 1)));
    return { expresiones: matriz, variables: [...variables], condiciones: d.condiciones, definidas: [...expresiones] }; });
}
export function gradienteGeneral(e: Expresion, variables: readonly string[], opciones: OpcionesExactas = {}): ResultadoExacto<DiferencialVectorial> {
  return jacobianoGeneral([e], variables, opciones);
}
export function hessianoGeneral(e: Expresion, variables: readonly string[], opciones: OpcionesExactas = {}): ResultadoExacto<DiferencialVectorial> {
  return conRecursos(opciones, p => { variablesValidas(variables); const d = new Diferenciador(p.r);
    const gradiente = variables.map(v => d.calcular(e, v, 1)), matriz = gradiente.map(h => variables.map(v => d.calcular(h, v, 1)));
    return { expresiones: matriz, variables: [...variables], condiciones: d.condiciones, definidas: [e] }; });
}
