/** Base de confianza pequeña. Cada rama implementa una identidad matemática y
 * sus condiciones. Generación y verificación pueden invocarla, pero el proveedor
 * no puede registrar aquí un verificador arbitrario ni afirmar su propia validez. */
import { type Expresion, aplicacion, entero, potencia, producto, racional, suma } from "../nucleo/expresion";
import { iguales } from "../nucleo/igualdad";
import { ordenar } from "../nucleo/orden";
import { ordenarSumandos } from "../normal/ordenExponentes";
import { type Racional, rac, suma as sumar, producto as multiplicar, potencia as elevar } from "../../math/racional";
import { type ContextoSimbolico, type Ley, type PresupuestoSimbolico } from "./contrato";
import { bits } from "./estructura";
import { consultarHecho } from "./supuestos";
import { LimiteExacto } from "../numeros/error";
import { proponerElemental } from "./elementales";
import { proponerCuadradoPolinomico } from "./cuadradosPolinomicos";

const valor = (e: Expresion): Racional | null => e.clase === "literal" && e.numero.clase === "racional" ? e.numero.valor : null;
const esEntero = (e: Expresion, n: bigint): boolean => { const r = valor(e); return r !== null && r.n === n && r.d === 1n; };

function cuenta(a: Racional, b: Racional, prod: boolean, p: PresupuestoSimbolico): Racional | null {
  // Cota previa de los productos cruzados; no fabricar un bigint enorme para
  // descubrir después que superaba el presupuesto.
  const numerador = prod ? bits(a.n) + bits(b.n)
    : Math.max(bits(a.n) + bits(b.d), bits(b.n) + bits(a.d)) + 1;
  if (numerador + bits(a.d) + bits(b.d) > p.bits) return null;
  return prod ? multiplicar(a, b) : sumar(a, b);
}

/** Paso estructural local. Un límite aritmético se distingue de un nodo que ya
 * está normalizado; la pasada independiente necesita esa distinción. */
export function normalizarNodoEstructural(e: Expresion, c: ContextoSimbolico, p: PresupuestoSimbolico): Expresion | null {
  if (e.clase === "aplicacion" && e.funcion === "potenciaReal" && e.args.length === 2) {
    const k = valor(e.args[1]);
    // Ambas operaciones coinciden exactamente para exponentes enteros,
    // incluida la exclusión de cero cuando k<=0. No racionalizar decimales no enteros.
    return k?.d === 1n ? potencia(e.args[0], e.args[1]) : null;
  }
  if (e.clase === "potencia") {
    if (esEntero(e.exponente, 1n)) return e.base;
    if (esEntero(e.exponente, 0n) && consultarHecho(e.base, "noCero", c) === "demostrado") return entero(1);
    const b = valor(e.base), k = valor(e.exponente);
    if (!b || !k || k.d !== 1n || (b.n === 0n && k.n <= 0n)) return null;
    const abs = k.n < 0n ? -k.n : k.n;
    if (abs > 128n) throw new LimiteExacto("exponente");
    if (BigInt(bits(b.n) + bits(b.d)) * abs > BigInt(p.bits)) throw new LimiteExacto("bits");
    const r = elevar(b, Number(abs));
    return racional(k.n < 0n ? rac(r.d, r.n) : r);
  }
  if (e.clase !== "suma" && e.clase !== "producto") return null;
  const prod = e.clase === "producto";
  const hs = e.clase === "suma" ? e.sumandos : e.factores;
  let constante = rac(prod ? 1n : 0n);
  const otros: Expresion[] = [];
  for (const h of hs) {
    const n = valor(h);
    if (!n) { otros.push(h); continue; }
    const r = cuenta(constante, n, prod, p);
    if (!r) throw new LimiteExacto("bits");
    constante = r;
  }
  if (prod) {
    if (constante.n === 0n && otros.every(h => consultarHecho(h, "definida", c) === "demostrado")) return entero(0);
    if (constante.n !== constante.d) otros.push(racional(constante));
    return producto(ordenar(otros));
  }
  // Términos semejantes sin borrar el dominio de una base parcial.
  const grupos: Array<{ base: Expresion; coef: Racional; originales: Expresion[] }> = [];
  for (const h of otros) {
    let base = h, coef = rac(1n);
    if (h.clase === "producto") {
      const noNumeros: Expresion[] = [];
      for (const f of h.factores) {
        const v = valor(f);
        if (v) { const r = cuenta(coef, v, true, p); if (!r) throw new LimiteExacto("bits"); coef = r; }
        else noNumeros.push(f);
      }
      base = producto(noNumeros);
    }
    const g = grupos.find(g => iguales(g.base, base));
    if (g) {
      const r = cuenta(g.coef, coef, false, p); if (!r) throw new LimiteExacto("bits");
      g.coef = r; g.originales.push(h);
    } else grupos.push({ base, coef, originales: [h] });
  }
  const salida: Expresion[] = constante.n === 0n ? [] : [racional(constante)];
  for (const g of grupos) {
    if (g.coef.n === 0n) {
      if (consultarHecho(g.base, "definida", c) !== "demostrado") salida.push(...g.originales);
    } else salida.push(g.coef.n === g.coef.d ? g.base : producto([racional(g.coef), g.base]));
  }
  return suma(ordenarSumandos(salida));
}

export function inferir(e: Expresion, ley: Ley, c: ContextoSimbolico, p: PresupuestoSimbolico): Expresion | null {
  switch (ley) {
    case "estructura": {
      try { return normalizarNodoEstructural(e, c, p); }
      catch (error) {
        if (error instanceof LimiteExacto) return null;
        throw error;
      }
    }
    case "distributiva": {
      if (e.clase !== "producto") return null;
      const i = e.factores.findIndex(f => f.clase === "suma");
      if (i < 0) return null;
      const s = e.factores[i]; if (s.clase !== "suma") return null;
      if (s.sumandos.length * e.factores.length > p.nodos) return null;
      const resto = e.factores.filter((_, j) => j !== i);
      return suma(s.sumandos.map(t => producto([...resto, t])));
    }
    case "factor-comun": {
      if (e.clase !== "suma" || e.sumandos.length < 2) return null;
      const factores = e.sumandos.map(t => t.clase === "producto" ? [...t.factores] : [t]);
      const f = factores[0].find(f => !valor(f) && factores.every(fs => fs.some(g => iguales(f, g))));
      if (!f) return null;
      const restos = factores.map(fs => { const i = fs.findIndex(g => iguales(f, g)); return producto(fs.filter((_, j) => j !== i)); });
      return producto([f, suma(restos)]);
    }
    case "cuadrado-suma": {
      if (e.clase !== "potencia" || !esEntero(e.exponente, 2n) || e.base.clase !== "suma" || e.base.sumandos.length !== 2) return null;
      const [a, b] = e.base.sumandos;
      return suma([potencia(a, entero(2)), producto([entero(2), a, b]), potencia(b, entero(2))]);
    }
    case "cancelar-inversos": {
      if (e.clase !== "producto") return null;
      for (let i = 0; i < e.factores.length; i++) {
        const f = e.factores[i];
        if (f.clase !== "potencia" || !esEntero(f.exponente, -1n)) continue;
        const j = e.factores.findIndex((g, k) => k !== i && iguales(f.base, g));
        if (j < 0 || consultarHecho(f.base, "noCero", c) !== "demostrado") continue;
        return producto(e.factores.filter((_, k) => k !== i && k !== j));
      }
      return null;
    }
    case "raiz-cuadrado": {
      if (e.clase !== "aplicacion" || e.funcion !== "sqrt" || e.args.length !== 1) return null;
      const a = e.args[0];
      return a.clase === "potencia" && esEntero(a.exponente, 2n) ? aplicacion("abs", [a.base]) : proponerCuadradoPolinomico(e, p);
    }
    case "modulo-signo": {
      if (e.clase !== "aplicacion" || e.funcion !== "abs" || e.args.length !== 1) return null;
      const a = e.args[0];
      if (consultarHecho(a, "noNegativo", c) === "demostrado") return a;
      if (consultarHecho(a, "noPositivo", c) === "demostrado") return producto([entero(-1), a]);
      return null;
    }
    default: return proponerElemental(e, ley, c);
  }
}
