import { assert, aprox, describe, igual, test } from "../runner";
import { compilarCampo, compilarExpresion, compilarFuncion } from "../../src/algebra/evaluador";
import { compilarNativo } from "../../src/algebra/compilador";
import { CacheAcotada } from "../../src/algebra/cacheAcotada";

describe("Evaluador: reutilización de preparación sin compartir estado", () => {
  test("la caché expulsa la entrada menos usada y no retiene claves grandes", () => {
    const c = new CacheAcotada<number>(2, 8);
    c.guardar("a", 0); c.guardar("b", 2);
    igual(c.obtener("a"), 0);
    c.guardar("c", 3);
    igual(c.obtener("b"), undefined);
    igual(c.obtener("a"), 0); igual(c.obtener("c"), 3);
    c.guardar("demasiado-larga", 4);
    igual(c.obtener("demasiado-larga"), undefined);
    igual(c.obtener("a"), 0);
  });
  test("el nombre y el orden de las variables forman parte de la compilación", () => {
    igual(compilarFuncion("x+2", "x")(3), 5);
    assert(Number.isNaN(compilarFuncion("x+2", "t")(3)), "x sigue libre al compilar contra t");
    igual(compilarCampo("x-2*y", "x", "y")(7, 3), 1);
    igual(compilarCampo("x-2*y", "y", "x")(7, 3), -11);
    igual(compilarCampo("x-2*y", "x", "y")(7, 3), 1);
  });
  test("cada llamada lee los valores vivos y mantiene sus guardas", () => {
    const f = compilarExpresion("tan(x)^2+powg(y,0)");
    igual(f({ x: 0, y: 1, tanG: 123, powg: 456 }), 1);
    igual(f({ x: Math.PI / 2, y: 1 }), Infinity);
    assert(Number.isNaN(f({ x: 0, y: 0 })), "0^0 conserva su guarda");
    igual(f({ x: 0, y: 1 }), 1);
  });
  test("las asignaciones no modifican el ámbito suministrado ni la llamada siguiente", () => {
    const scope = { x: 2, a: 4 };
    const f = compilarExpresion("a=a+x");
    igual(f(scope), 6); igual(f(scope), 6); igual(scope.a, 4);
    igual(compilarFuncion("a=x+1", "x")(2), 3);
    igual(compilarFuncion("a=x+1", "x")(8), 9);
  });
  test("las funciones compiladas públicas y los resultados mutables permanecen independientes", () => {
    const f = compilarFuncion("x+1", "x"), g = compilarFuncion("x+1", "x");
    assert(f !== g, "conserva una función pública distinta por compilación");
    const a = compilarExpresion("[x,2]")({ x: 1 }) as { set: (i: number[], v: number) => void };
    a.set([0], 42);
    const b = compilarExpresion("[x,2]")({ x: 1 }) as { get: (i: number[]) => number };
    igual(b.get([0]), 1, "no comparte la matriz devuelta");
  });
});

describe("Evaluador: guardas anidadas y puntos fuera de la sonda del compilador", () => {
  test("0^0 conserva su guarda dentro de funciones y de otras potencias", () => {
    for (const expr of ["sin((x-42)^0)", "((x-42)^0)^2", "cos(sin((x-42)^0))"]) {
      assert(Number.isNaN(compilarExpresion(expr)({ x: 42 })), `${expr}: evaluación general`);
      assert(Number.isNaN(compilarFuncion(expr, "x")(42)), `${expr}: evaluación rápida`);
    }
    assert(Number.isNaN(compilarCampo("sin((x-y)^0)")(42, 42)), "campo en x=y");
  });

  test("los polos y ceros trigonométricos siguen guardados bajo una potencia", () => {
    igual(compilarExpresion("sin(x)^2")({ x: Math.PI }), 0);
    igual(compilarExpresion("tan(x)^2")({ x: Math.PI / 2 }), Infinity);
    igual(compilarExpresion("cos(sin(x)^2)")({ x: Math.PI }), 1);
  });

  test("el resto con divisor cero mantiene el contrato de mathjs", () => {
    const expr = "(x+1) mod (x-42)";
    igual(compilarExpresion(expr)({ x: 42 }), 43);
    igual(compilarFuncion(expr, "x")(42), 43);
    igual(compilarCampo("(x+1) mod (y-42)")(7, 42), 8);
    igual(compilarFuncion("x mod 3", "x")(-4), 2);
  });

  test("la raíz de índice cero no adquiere valor al tomar su recíproco", () => {
    for (const expr of ["nthRoot(2,x-42)", "1/nthRoot(2,x-42)"]) {
      assert(Number.isNaN(compilarExpresion(expr)({ x: 42 })), `${expr}: referencia`);
      assert(Number.isNaN(compilarFuncion(expr, "x")(42)), `${expr}: rápida`);
    }
    assert(Number.isNaN(compilarCampo("1/nthRoot(x,y-42)")(2, 42)), "índice cero en campo");
  });

  test("nthRoot sin índice se acelera como raíz cuadrada", () => {
    const referencia = compilarExpresion("nthRoot(x)");
    const f = compilarNativo("nthRoot(x)", ["x"], ([x]) => referencia({ x }));
    assert(f !== null, "la raíz cuadrada debe compilarse");
    igual(f!(9), 3);
    assert(Number.isNaN(f!(-9)), "raíz cuadrada negativa fuera del dominio real");
  });

  test("las raíces impares y los índices negativos conservan su valor", () => {
    aprox(compilarFuncion("nthRoot(x,3)", "x")(-8) as number, -2, 1e-12);
    aprox(compilarFuncion("nthRoot(x,-3)", "x")(-8) as number, -0.5, 1e-12);
    assert(Number.isNaN(compilarFuncion("nthRoot(x,-2)", "x")(0)), "raíz de índice negativo indefinida en cero");
  });

  test("el valor absoluto no convierte un resultado complejo intermedio en curva real", () => {
    for (const expr of ["abs(sqrt((x-42)^2-0.01))", "abs(log((x-42)^2-0.01))"]) {
      assert(Number.isNaN(compilarExpresion(expr)({ x: 42 })), `${expr}: dominio real`);
      assert(Number.isNaN(compilarFuncion(expr, "x")(42)), `${expr}: paridad de las dos rutas`);
    }
    igual(compilarExpresion("abs(x)")({ x: -3 }), 3);
    igual(compilarFuncion("abs(sqrt(x))", "x")(9), 3);
  });
});
