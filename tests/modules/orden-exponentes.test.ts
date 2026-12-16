import { parse } from "mathjs";
import { describe, test, assert, igual } from "../runner";
import { deMathjs, normalizar, iguales, comparar, ordenar, indicesExponentesDescendentes,
  type Expresion, potencia, simbolo, racional, suma, literal, numFlotante, entero,
  normalizarEstructural, constante } from "../../src/CAS/api";
import { formatearCanonico, type Nodo } from "../../src/algebra/formato";
import { ordenarPolinomioDescendente } from "../../src/algebra/latex/ordenPolinomio";
import { exprALatex } from "../../src/algebra/latex";
import { compilarFuncion } from "../../src/algebra/evaluador";
import { simplificarEcuaciones, simplificarBloqueLatex } from "../../src/algebra/simplificar";

const nodo = (s: string): Nodo => parse(s) as unknown as Nodo;
function expresion(s: string): Expresion {
  const e = deMathjs(nodo(s));
  if (e === null) throw new Error(s);
  return e;
}
const limpiar = (s: string): string => s.replace(/\s+/g, "");
const ejemplos = [
  ["3*x+x*sqrt(x)", "x*sqrt(x)+3*x"],
  ["x+x^3+x^2", "x^3+x^2+x"],
  ["2*x^2+5*x^4-x", "5*x^4+2*x^2-x"],
  ["x^(1/2)+x^2+x", "x^2+x+x^(1/2)"],
  ["x^(-3/2)+x^(-1)+x^(-2)+1", "1+x^(-1)+x^(-3/2)+x^(-2)"],
  ["-3*x-2*x^4+x^(2/3)", "-2*x^4-3*x+x^(2/3)"],
  ["x+x^(1+1/2)+x^(7/6)", "x^(1+1/2)+x^(7/6)+x"],
  ["x+cbrt(x)+x^(-1/3)", "x+cbrt(x)+x^(-1/3)"],
];

describe("orden descendente de exponentes exactos", () => {
  test("exponentes reales cerrados y radicales escalados usan el mismo orden general", () => {
    for (const [entrada, salida] of [
      ["x^2-2*sqrt(2*x)-x^pi", "-x^pi+x^2-2*sqrt(2*x)"],
      ["x^2+x^e+x^pi", "x^pi+x^e+x^2"],
      ["x^(-pi)+x^(-2)+x^(-e)", "x^(-2)+x^(-e)+x^(-pi)"],
      ["x^(pi-2)+x^(pi+1)+x^pi", "x^(pi+1)+x^pi+x^(pi-2)"],
      ["sqrt(7*x)+x+x^sqrt(2)", "x^sqrt(2)+x+sqrt(7*x)"],
      ["z^2-3*sqrt(5*z)-z^pi", "-z^pi+z^2-3*sqrt(5*z)"],
    ]) {
      igual(limpiar(formatearCanonico(nodo(entrada))), limpiar(nodo(salida).toString()), entrada);
      igual(limpiar(ordenarPolinomioDescendente(nodo(entrada)).toString()), limpiar(nodo(salida).toString()), "LaTeX: " + entrada);
      const n = normalizar(expresion(entrada));
      assert(iguales(n, normalizar(expresion(salida))), "núcleo: " + entrada);
      assert(iguales(n, normalizar(n)), "idempotencia: " + entrada);
    }
  });
  test("el panel y su LaTeX ordenan el exponente pi antes del cuadrado", () => {
    const entrada = "y=x^2-2*sqrt(2*x)-x^pi", resultado = simplificarEcuaciones([entrada])[0];
    igual(limpiar(resultado), "y=-x^pi+x^2-2*sqrt(2*x)");
    igual(simplificarEcuaciones([resultado])[0], resultado, "idempotencia productiva");
    const tex = simplificarBloqueLatex([entrada]);
    assert(tex.indexOf("\\pi") >= 0 && tex.indexOf("\\pi") < tex.indexOf("x^{2}")
      && tex.indexOf("x^{2}") < tex.indexOf("\\sqrt"), tex);
  });
  test("la comparación certificada distingue exponentes que binary64 confunde", () => {
    const x = simbolo("x"), pi = constante("pi");
    const cerca = racional({ n: 314159265358979323846n, d: 100000000000000000000n });
    igual(Number("3.14159265358979323846"), Math.PI, "binary64 no separa estos valores");
    const grados = [potencia(x, cerca), potencia(x, pi), potencia(x, entero(2))];
    igual(JSON.stringify(indicesExponentesDescendentes(grados)), "[1,0,2]");
  });
  test("el solapamiento de cotas no se interpreta como empate ni permite una permutación parcial", () => {
    const x = simbolo("x"), pi = constante("pi"), diminuto = racional({ n: 1n, d: 10n ** 100n });
    igual(indicesExponentesDescendentes([potencia(x, entero(2)), potencia(x, suma([pi, diminuto])), potencia(x, pi)]), null);
    const ts = [expresion("-9*x^pi"), expresion("2*x^pi")];
    igual(JSON.stringify(indicesExponentesDescendentes(ts)), "[0,1]", "empate exacto estable sin usar coeficientes");
    for (const s of ["x^log(-1,e)", "x^gamma(2)", "x^a"])
      igual(indicesExponentesDescendentes([expresion(s), expresion("x^2")]), null, s);
  });
  test("ordenar potencias constantes conserva signos, radicales y dominios originales", () => {
    for (const fuente of ["x^2-2*sqrt(2*x)-x^pi", "x^(-pi)+sqrt(-3*x)+x^(-2)",
      "-1000*x^e+x^pi-2*x^sqrt(2)"]) {
      const ordenada = ordenarPolinomioDescendente(nodo(fuente)).toString();
      const a = compilarFuncion(fuente, "x"), b = compilarFuncion(ordenada, "x");
      for (const x of [-4, -1, 0, 0.125, 1, 4]) {
        const u = a(x), v = b(x);
        if (typeof u !== "number" || typeof v !== "number") throw new Error(fuente);
        igual(Number.isFinite(u), Number.isFinite(v), `${fuente} en ${x}`);
        if (Number.isFinite(u)) assert(Math.abs(u-v) <= 1e-12*(1+Math.abs(u)), fuente);
      }
    }
  });
  for (const [entrada, salida] of ejemplos) test(entrada, () => {
    igual(limpiar(formatearCanonico(nodo(entrada))), limpiar(nodo(salida).toString()), "normalizador productivo");
    igual(limpiar(ordenarPolinomioDescendente(nodo(entrada)).toString()).replace(/-\((2\*x\^4)\)/g, "-$1"), limpiar(nodo(salida).toString()), "presentación");
    const n = normalizar(expresion(entrada));
    assert(iguales(n, normalizar(expresion(salida))), "núcleo y permutación esperada");
    assert(iguales(n, normalizar(n)), "idempotencia");
  });
  test("LaTeX productivo pone el radical antes del término lineal", () => {
    const tex = exprALatex("3*x+x*sqrt(x)");
    assert(tex.indexOf("\\sqrt") >= 0 && tex.indexOf("\\sqrt") < tex.indexOf("3"), tex);
  });
  test("el panel conserva la suma comparable y su orden después de simplificar", () => {
    for (const s of ["3*x+x*sqrt(x)", "x*sqrt(x)+3*x"]) {
      const resultado = simplificarEcuaciones([s])[0];
      assert(limpiar(resultado) === "x*sqrt(x)+3*x", resultado);
      igual(simplificarEcuaciones([resultado])[0], resultado, "idempotencia productiva");
      const tex = simplificarBloqueLatex([s]);
      assert(tex.indexOf("\\sqrt") >= 0 && tex.indexOf("\\sqrt") < tex.indexOf("3x"), tex);
    }
  });
  test("la preferencia aditiva no expande productos escritos ni pierde dominios", () => {
    for (const s of ["x*(sqrt(x)+3)", "x+0*sqrt(x)", "x+1/sqrt(x)-1/sqrt(x)"]) {
      const resultado = simplificarEcuaciones([s])[0];
      if (s.startsWith("x*(")) assert(!resultado.includes("+ 3 * x"), resultado);
      const a = compilarFuncion(s, "x"), b = compilarFuncion(resultado, "x");
      for (const x of [-1, 0, 1, 4]) {
        const u = a(x), v = b(x);
        if (typeof u !== "number" || typeof v !== "number") throw new Error(s);
        igual(Number.isFinite(u), Number.isFinite(v), `${s} en ${x}: ${resultado}`);
        if (Number.isFinite(u)) assert(Math.abs(u-v) < 1e-12, s);
      }
    }
  });
  test("la normalización contextual usa el mismo orden y verifica sus pasos", () => {
    const e = expresion("3*x+x*sqrt(x)"), contexto = { uso: "presentar" as const, variable: "x", supuestos: [] };
    const r = normalizarEstructural(e, contexto, { reloj: () => 0 });
    igual(r.estado, "normalizado");
    assert(r.expresion.clase === "suma" && r.expresion.sumandos[0].clase === "producto", "radical primero");
    assert(iguales(r.expresion, normalizar(e)), "ambos normalizadores coinciden");
    assert(r.pasos.length > 0, "la permutación tiene evidencia");
  });
  test("fracciones indistinguibles en binary64 conservan su orden exacto", () => {
    const x = simbolo("x"), p = 1n << 100n;
    const menor = potencia(x, racional({ n: p, d: p + 1n })), mayor = potencia(x, racional({ n: p + 1n, d: p + 2n }));
    const n = normalizar(suma([menor, mayor]));
    assert(n.clase === "suma" && iguales(n.sumandos[0], mayor), "orden exacto sin puente binary64");
  });
  test("exponentes iguales conservan la representación y el desempate existente", () => {
    const entrada = "x^(3/2)+x*sqrt(x)+2*x^(1+1/2)";
    igual(formatearCanonico(nodo(entrada)), nodo(entrada).toString(), "estable sin combinar términos");
    const e = normalizar(expresion("x^(3/2)+x*sqrt(x)"));
    assert(e.clase === "suma" && e.sumandos.length === 2, "no confundir claves iguales con términos semejantes");
    if (e.clase === "suma") assert(comparar(e.sumandos[0], e.sumandos[1]) < 0, "desempate estructural previo");
  });
  test("variables distintas, exponentes simbólicos y abs conservan el criterio anterior", () => {
    for (const s of ["x+y^4", "x^a+x^2", "abs(x)+x", "sqrt(x^2)+x", "sin(x)+x^3"]) {
      const n = normalizar(expresion(s));
      assert(n.clase === "suma", s);
      if (n.clase !== "suma") continue;
      igual(indicesExponentesDescendentes(n.sumandos), null, s);
      assert(iguales(n, suma(ordenar(n.sumandos))), s);
    }
  });
  test("cualquier variable única puede ordenar el normalizador", () => {
    igual(limpiar(formatearCanonico(nodo("y+y^3+y^(1/2)"))), "y^3+y+y^(1/2)");
  });
  test("los flotantes explícitos mantienen orden y asociación", () => {
    const e = suma([literal(numFlotante(1e16)), entero(-1), literal(numFlotante(-1e16))]);
    assert(normalizar(e) === e, "no reordenar aritmética aproximada");
  });
  test("la ordenación conserva exclusiones, signos y valores de los nodos originales", () => {
    for (const s of [...ejemplos.map(e => e[0]), "x+sqrt(x^2)", "1/x-x^(-1)+sqrt(x)", "x+0*sqrt(x)"]) {
      const ordenada = ordenarPolinomioDescendente(nodo(s));
      const a = compilarFuncion(s, "x"), b = compilarFuncion(ordenada.toString(), "x");
      for (const x of [-4, -1, -0.125, 0, 0.125, 1, 4]) {
        const u = a(x), v = b(x);
        if (typeof u !== "number" || typeof v !== "number") throw new Error(`resultado no real: ${s}`);
        igual(Number.isFinite(u), Number.isFinite(v), `${s} en ${x}`);
        if (Number.isFinite(u)) assert(Math.abs(u - v) <= 1e-12 * (1 + Math.abs(u)), `${s} en ${x}`);
      }
    }
  });
  test("permutaciones tienen una sola forma canónica sin cambiar el orden total", () => {
    const ts = ["x", "x^3", "x^(1/2)", "-2*x^2"].map(expresion);
    const esperado = normalizar(suma(ts));
    for (let i = 0; i < ts.length; i++) for (let j = 0; j < ts.length; j++) {
      const p = [...ts]; [p[i], p[j]] = [p[j], p[i]];
      assert(iguales(esperado, normalizar(suma(p))), "independiente del historial");
    }
    for (const a of ts) for (const b of ts) for (const c of ts) {
      if (comparar(a, b) <= 0 && comparar(b, c) <= 0) assert(comparar(a, c) <= 0, "transitividad estructural");
      igual(comparar(a, b) === 0, iguales(a, b), "igualdad estructural");
    }
  });
});
