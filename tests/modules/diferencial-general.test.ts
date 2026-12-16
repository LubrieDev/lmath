import { describe, test, assert, igual, aprox } from "../runner";
import { CATALOGO, simbolo, constante, entero, aMathjs, leerEntradaSimbolica, derivarGeneral, gradienteGeneral, jacobianoGeneral, hessianoGeneral, type Expresion } from "../../src/CAS/api";
import { compilarFuncion } from "../../src/algebra/evaluador";
import { parse } from "mathjs";
const leer = (s: string): Expresion => { const e = leerEntradaSimbolica(s, "matematico"); if (!e) throw new Error(s); return e.expresion; };
const numero = (e: Expresion, scope: Record<string, number>): number => Number(parse(aMathjs(e)!.toString()).evaluate(scope));
describe("Registro simbólico y derivación general condicionada", () => {
  test("derivadas registradas: evidencia numérica para cada función unaria", () => {
    let entradas = 0;
    for (const f of CATALOGO.values()) {
      if (!f.derivada || f.aridad !== 1) continue; entradas++;
      const d = compilarFuncion(aMathjs(f.derivada([simbolo("x")], 0))!.toString(), "x"); let comparables = 0;
      for (const x of [-2.3, -0.7, 0.25, 0.6, 1.7, 2.3]) {
        const h = 2e-6, a = f.evaluar([x + h]), b = f.evaluar([x - h]), v = d(x);
        if (!Number.isFinite(a) || !Number.isFinite(b) || typeof v !== "number" || !Number.isFinite(v)) continue;
        aprox(v, (a - b) / (2 * h), 2e-5 * (1 + Math.abs(v)), f.id); comparables++;
      }
      assert(comparables > 0, f.id);
    }
    assert(entradas >= 28, "cobertura unaria real");
  });
  test("primitivas registradas: derivada numérica contra la función original", () => {
    let entradas = 0;
    for (const f of CATALOGO.values()) {
      if (!f.primitiva || f.aridad !== 1) continue; const p = f.primitiva([simbolo("x")]); if (!p) continue; entradas++;
      const F = compilarFuncion(aMathjs(p)!.toString(), "x"); let comparables = 0;
      for (const x of [-2.3, -0.7, 0.25, 0.6, 1.7, 2.3]) { const h = 2e-6, v = f.evaluar([x]), a = F(x + h), b = F(x - h);
        if (!Number.isFinite(v) || typeof a !== "number" || typeof b !== "number" || !Number.isFinite(a) || !Number.isFinite(b)) continue;
        aprox((a - b) / (2 * h), v, 2e-5 * (1 + Math.abs(v)), f.id); comparables++;
      }
      assert(comparables > 0, f.id);
    }
    assert(entradas >= 20, "primitivas reutilizables");
  });
  test("valores notables y metadatos de familias inversas", () => {
    for (const f of CATALOGO.values()) { const v = f.valoresExactos?.get("0"); if (v) aprox(numero(v, {}), f.evaluar([0]), 1e-14, f.id); }
    igual(CATALOGO.get("sin")!.inversa!.ramas, 2); assert(!!CATALOGO.get("sin")!.inversa!.periodo, "familia periódica");
    igual(CATALOGO.get("cosh")!.inversa!.ramas, 2);
  });
  test("producto, cadena y potencia con exponente variable", () => {
    for (const s of ["exp(sin(x))*log(1+x^2,e)", "x^x", "sin(x^2)/(x^2+1)", "sqrt(1+x^2)"]) {
      const r = derivarGeneral(leer(s), "x"); assert(r.estado === "calculado", s); if (r.estado !== "calculado") continue;
      const f = compilarFuncion(s, "x"); for (const x of [0.4, 1.2, 2.7]) { const h = 2e-6;
        aprox(numero(r.valor.derivada, { x }), (Number(f(x + h)) - Number(f(x - h))) / (2 * h), 2e-5 * (1 + Math.abs(Number(f(x)))), s); }
    }
  });
  test("logaritmo con base variable y atan2: ambas parciales", () => {
    for (const s of ["log(x,2*x)", "atan2(x,x^2+1)", "nthRoot(x,2+x)", "hypot(x,2*x)"]) {
      const r = derivarGeneral(leer(s), "x"); if (r.estado !== "calculado") throw new Error(s);
      const f = compilarFuncion(s, "x"), x = 1.3, h = 2e-6;
      aprox(numero(r.valor.derivada, { x }), (Number(f(x + h)) - Number(f(x - h))) / (2 * h), 2e-5, s);
    }
    const f = CATALOGO.get("log")!; aprox(numero(f.derivada!([simbolo("x"), constante("e")], 0), { x: 2 }), 0.5, 1e-14);
  });
  test("nonsmooth boundaries, holes and branch restrictions remain conditions", () => {
    for (const s of ["abs(x)", "sign(x)", "floor(x)", "round(x)", "0/x", "sqrt(x)", "asin(x)", "x^x"]) {
      const r = derivarGeneral(leer(s), "x"); assert(r.estado === "calculado", s); if (r.estado !== "calculado") continue;
      assert(r.valor.condiciones.length > 0, `${s}: dominio explícito`);
    }
    const r = derivarGeneral(leer("x"), "x"); if (r.estado !== "calculado") throw new Error("x"); igual(aMathjs(r.valor.derivada)!.toString(), "1");
  });
  test("derivadas superiores y gradiente tridimensional", () => {
    const d = derivarGeneral(leer("x^6"), "x", 3); if (d.estado !== "calculado") throw new Error("orden3"); igual(numero(d.valor.derivada, { x: 2 }), 960);
    const g = gradienteGeneral(leer("x^2+y^2+z^2"), ["x", "y", "z"]); if (g.estado !== "calculado") throw new Error("gradiente");
    igual(g.valor.expresiones[0].map(e => numero(e, { x: 1, y: 2, z: 3 })).join(), "2,4,6");
  });
  test("Jacobiano y Hessiano conservan dimensiones y derivadas mixtas", () => {
    const j = jacobianoGeneral([leer("x*y"), leer("x+y+z")], ["x", "y", "z"]); if (j.estado !== "calculado") throw new Error("Jacobiano");
    igual(j.valor.expresiones.length, 2); igual(j.valor.expresiones[0].map(e => numero(e, { x: 2, y: 3, z: 4 })).join(), "3,2,0");
    const h = hessianoGeneral(leer("x^2+x*y+y^2+z^2"), ["x", "y", "z"]); if (h.estado !== "calculado") throw new Error("Hessiano");
    igual(h.valor.expresiones.map(f => f.map(e => numero(e, { x: 2, y: 3, z: 4 })).join()).join(";"), "2,1,0;1,2,0;0,0,2");
  });
  test("desconocidas, órdenes inválidos, recursos y cancelación", () => {
    igual(derivarGeneral(leer("gamma(x)"), "x").estado, "no-soportado");
    igual(derivarGeneral(entero(1), "x", 13).estado, "entrada-invalida");
    igual(gradienteGeneral(leer("x+y"), ["x", "x"]).estado, "entrada-invalida");
    igual(derivarGeneral(leer("x^3+sin(x)"), "x", 1, { presupuesto: { operaciones: 3 } }).estado, "presupuesto");
    igual(derivarGeneral(leer("x"), "x", 1, { cancelado: () => true }).estado, "cancelado");
  });
});
