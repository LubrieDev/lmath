import { assert, aprox, describe, test } from "../runner";
import { normalizarEntrada, compilarExpresion, compilarFuncion, despejar, integrarExpr, restriccionesDe, comandosNoSoportados, evaluarConstante } from "../../src/CAS/api-legado";
import { expandirDobleSigno } from "../../src/engine/parsing/dobleSigno";
import { insertarProductoImplicito } from "../../src/engine/parsing/productoImplicito";
import { dividirEcuaciones } from "../../src/engine/parsing/dividirEcuaciones";
import { baseAutomatica } from "../../src/host/analysis/transformaciones";

const preparar = (s: string) => insertarProductoImplicito(normalizarEntrada(s));
describe("Potencias racionales y bases reales", () => {
  test("un recíproco absoluto sin solución no recurre indefinidamente", () => {
    for (const ec of ["-3*1/abs(y) + (-4) = x^2 + 3", "1/abs(y)=-1", "sqrt(y)=-2"])
      assert(!despejar(ec)?.completo, ec);
    const valida = despejar("1/y=x");
    assert(valida?.completo === true, "la siguiente consulta recupera el presupuesto");
    aprox(compilarFuncion(valida!.ecuacion.split("=")[1], "x")(2) as number, 0.5, 1e-12);
  });
  test("el módulo infijo llega al evaluador por la ruta normalizada del bloque", () => {
    for (const expr of ["x mod 3", "x mod (3)", "mod(x,3)", "x % 3"])
      aprox(compilarFuncion(preparar(expr), "x")(-4) as number, 2, 1e-12, expr);
    aprox(compilarFuncion(preparar("x mod 3 + 2"), "x")(-4) as number, 4, 1e-12);
    aprox(compilarFuncion(preparar("(x+1) mod -3"), "x")(4) as number, -1, 1e-12);
    aprox(evaluarConstante("2e")!, 2*Math.E, 1e-12, "Euler con producto implícito");
    aprox(evaluarConstante("2e5")!, 200000, 1e-12, "notación científica");
  });
  test("las definiciones nombradas llegan sin etiqueta a la transformación del panel", () => {
    for (const source of ["f(x)=x^2", "g(x) = x^2", String.raw`f\left(x\right)=x^2`]) {
      const ecuaciones = dividirEcuaciones(source);
      assert(ecuaciones.length === 1 && ecuaciones[0] === "x^2", source);
      for (const despejarAuto of [false,true]) {
        const panel = baseAutomatica(ecuaciones, {despejarAuto, unidadEjes:"numbers", puntosNotables:false, encuadreAuto:false, unidadAngulo:"degrees", imanTrig:true, idioma:"en", fuente:"fluvent", fuentePersonalizada:"", bienvenidaVista:true, novedadesVistas:"", bloquearLimites:true});
        aprox(compilarFuncion(preparar(panel[0]), "x")(3) as number, 9, 1e-12, source);
      }
    }
  });
  test("fracción LaTeX sin grupo exterior conserva todo el exponente", () => {
    for (const s of [String.raw`x^\frac{2}{3}`, String.raw`x^{\frac{2}{3}}`, "x^(2/3)", "x^{2/3}"]) {
      const f = compilarFuncion(preparar(s), "x");
      aprox(f(8) as number, 4, 1e-12, s);
      aprox(f(-8) as number, 4, 1e-12, s);
    }
  });
  test("racionales reducidos conservan signo, dominio y exponentes negativos", () => {
    for (const [exp, x, esperado] of [
      ["2/6", -8, -2], ["4/6", -8, 4], ["10/5", -2, 4],
      ["-1/3", -8, -0.5], ["-2/3", -8, 0.25], ["1/-3", -8, -0.5],
    ] as const) for (const s of [`x^{${exp}}`, `x^(${exp})`]) {
      aprox(compilarFuncion(preparar(s), "x")(x) as number, esperado, 1e-12, s);
    }
    for (const s of ["x^{2/4}", "x^(2/4)", "x^{3/0}", "x^(3/0)"])
      assert(Number.isNaN(compilarFuncion(preparar(s), "x")(-8)), s);
    assert(!Number.isFinite(compilarFuncion(preparar("x^{-1/3}"), "x")(0)), "polo en cero");
    assert(Number.isNaN(compilarFuncion(preparar("x^{0/3}"), "x")(0)), "0^0 conserva guarda");
  });
  test("bases compuestas y productos implícitos conservan agrupación", () => {
    for (const [s, x, esperado] of [
      ["nthRoot(x,3)^{2/3}", -512, 4],
      ["((x+1)*(x-1))^(1/3)", 0, -1],
      ["x(x+1)^{1/2}", 3, 6], ["2^3^2", 0, 512],
      ["x^(1/2)^2", 16, 2],
    ] as const) aprox(compilarFuncion(preparar(s), "x")(x) as number, esperado, 1e-10, s);
  });
  test("bases de logaritmo inválidas no reaparecen en composiciones", () => {
    for (const base of [0, 1, -2]) for (const expr of [`log(x,${base})`, `1/log(x,${base})`, `exp(log(x,${base}))`]) {
      assert(Number.isNaN(compilarExpresion(expr)({x: 42})), expr + " general");
      assert(Number.isNaN(compilarFuncion(expr, "x")(42)), expr + " nativa");
    }
    aprox(compilarFuncion("log(x,0.5)", "x")(4) as number, -2, 1e-12);
  });
  test("raíces Unicode anidadas cubren solo su factor", () => {
    for (const [s, esperado] of [["√√x+1", 3], ["√(√(x))", 2], ["∛√x", Math.cbrt(4)], ["√∛x", Math.sqrt(Math.cbrt(16))]] as const)
      aprox(compilarFuncion(preparar(s), "x")(16) as number, esperado, 1e-12, s);
  });
  test("despejar conserva ramas racionales y rechaza coeficiente cero", () => {
    for (const s of ["y^(2/3)=3", "y^{2/3}=3"]) {
      const sol = despejar(s);
      assert(sol !== null && sol.completo, s);
      const ramas = expandirDobleSigno(sol!.ecuacion.split("=")[1]);
      assert(ramas.length === 2, "dos ramas para " + s);
      const valores = ramas.map(r => compilarFuncion(r, "x")(0) as number).sort((a,b)=>a-b);
      aprox(valores[0], -Math.sqrt(27), 1e-12);
      aprox(valores[1], Math.sqrt(27), 1e-12);
    }
    for (const s of ["0*y=5", "0*y=0"]) assert(despejar(s) === null, s);
    for (const s of ["x*y=x^2", "y/(x+1)=2"]) {
      const sol = despejar(s);
      assert(sol !== null && !sol.completo, "conservar relación y condición: " + s);
      assert(sol!.ecuacion.split("=")[0].includes("x"), "no inventar una función total de x");
    }
  });
  test("primitivas racionales cubren ambos lados del dominio real", () => {
    for (const s of ["x^(2/3)", "x^{2/3}", "x^(1/3)", "x^{1/3}"]) {
      const prim = integrarExpr(s);
      assert(prim !== null, "integral de " + s);
      const F = compilarFuncion(prim!, "x"), f = compilarFuncion(preparar(s), "x");
      for (const x of [-8, -1, 1, 8]) aprox(((F(x+1e-5) as number)-(F(x-1e-5) as number))/2e-5, f(x) as number, 1e-7, s);
    }
  });
  test("el dominio del logaritmo incluye el de su base", () => {
    const r = restriccionesDe("log(8,x)")!;
    assert(r.some(c=>c.tipo==="positivo" && c.expr==="x"), "base positiva");
    assert(r.some(c=>c.tipo==="noCero" && c.expr.includes("1")), "base distinta de uno");
  });
  test("catálogo escalar y nombres indexados conservan su significado", () => {
    for (const [s, v] of [["square(3)",9],["cube(2)",8],["acoth(2)",Math.atanh(0.5)], ["asech(0.5)",Math.acosh(2)], ["acsch(2)",Math.asinh(0.5)]] as const)
      aprox(evaluarConstante(s)!, v, 1e-12, s);
    for (const s of ["x1", "x_1", "a_b"]) {
      assert(preparar(s) === s, s + " es un solo símbolo");
      assert(Number.isNaN(compilarFuncion(preparar(s), "x")(5)), s + " no es x");
    }
    assert(evaluarConstante("0x10") === null, "hexadecimal no se convierte en producto");
  });
  test("comparadores y símbolos no soportados reciben diagnóstico", () => {
    for (const s of ["x==2","x!=2","x<=2","α x","γ",String.raw`\int x`,String.raw`\to`,"norm(2)"])
      assert(comandosNoSoportados(s).length > 0, s);
    assert(comandosNoSoportados(String.raw`\int_0^1 x dx`, "integral").length === 0, "contexto integral válido");
    for (const s of [String.raw`\sin^{-1}x`,String.raw`\cos^{-1}x`])
      assert(Number.isFinite(compilarFuncion(preparar(s), "x")(0.5)), s);
  });
  test("una raíz de constante negativa no es un despeje real completo", () => {
    for (const s of ["y^2=-1", "y^{2/3}=-1", "y^(2/3)=-1"])
      assert(!despejar(s)?.completo, s);
  });
  test("invertir un logaritmo o una exponencial exige una base válida constante", () => {
    for (const s of ["x^y=8","log(y,0)=2","log(y,1)=0","log(y,-2)=3","1^y=1"])
      assert(!despejar(s)?.completo, s);
    for (const [s,v] of [["2^y=8",3],["log(y,2)=3",8]] as const) {
      const sol=despejar(s);
      assert(sol !== null && sol.completo,s);
      aprox(compilarFuncion(sol!.ecuacion.split("=")[1],"x")(0) as number,v,1e-12,s);
    }
  });
});
