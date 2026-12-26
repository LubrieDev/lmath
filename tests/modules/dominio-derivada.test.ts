import { assert, aprox, describe, igual, test } from "../runner";
import { derivarExpr, derivadaLatex } from "../../src/solver/derivar";
import { compilarFuncion, compilarExpresion } from "../../src/algebra/evaluador";
import { normalizarEntrada } from "../../src/algebra/parser";
import { insertarProductoImplicito } from "../../src/engine/parsing/productoImplicito";
import { separarParametros, sustituirParametros } from "../../src/engine/parsing/parametros";
import { degeneradaDeEcuacion } from "../../src/host/analysis/clasificacion";
import { ecuacionALatex } from "../../src/algebra/latex";

const preparar = (s: string) => insertarProductoImplicito(normalizarEntrada(s));
function derivada(s: string) {
  const d = derivarExpr(s);
  assert(d !== null, `derivada disponible: ${s}`);
  return compilarFuncion(preparar(d!), "x");
}
const sinValor = (v: unknown) => typeof v !== "number" || !Number.isFinite(v);

describe("Derivada · restricciones del original tras simplificar", () => {
  for (const [s, hueco, x, y] of [
    ["x^2/x", 0, -2, 1], ["x/x", 0, -2, 0], ["0/x", 0, 2, 0],
    ["(1/x)^(-1)", 0, -2, 1], ["x^0", 0, -2, 0],
    ["floor(x^2/x)", 0, 2.5, 0], ["sin(x)/sin(x)", 0, 1, 0],
    ["0*x^floor(-1)", 0, -2, 0], ["x^ceil(-0.5)", 0, -2, 0],
  ] as const) test(`${s} conserva el hueco y el valor derivado`, () => {
    const f = derivada(s);
    assert(sinValor(f(hueco)), `no extender a ${hueco}`);
    aprox(f(x) as number, y, 1e-12);
  });
  test("huecos trasladados conservan ambos lados sin tolerancia numérica", () => {
    for (const b of [-3, 0, 1, 2.18]) {
      const f = derivada(`(x-(${b}))^2/(x-(${b}))`);
      assert(sinValor(f(b)), `hueco ${b}`);
      for (const x of [b-1,b+1,b+1e-13]) aprox(f(x) as number, 1, 1e-12);
    }
  });
  test("el cero por una raíz conserva la frontera real", () => {
    for (const s of ["sqrt(x)^2", "0*sqrt(x)", "0*sqrt(1-x^2)"]) {
      const f = derivada(s);
      assert(sinValor(f(-2)), s);
      aprox(f(0.5) as number, s === "sqrt(x)^2" ? 1 : 0, 1e-12);
    }
  });
  test("logaritmos conservan positividad y el cero del denominador", () => {
    const f = derivada("log(x)/log(x)");
    for (const x of [-2,0,1]) assert(sinValor(f(x)), `x=${x}`);
    for (const x of [0.5,2]) aprox(f(x) as number, 0, 1e-12);
    const escalon = derivada("floor(log(x))");
    assert(sinValor(escalon(-2)), "el escalón no crea dominio negativo");
    aprox(escalon(2) as number, 0, 1e-12);
  });
  test("factores trigonométricos anulados conservan sus polos", () => {
    for (const [s,polo,x] of [["0*tan(x)",Math.PI/2,0],["0*sec(x)",Math.PI/2,0],
      ["0*csc(x)",0,Math.PI/2],["0*cot(x)",0,Math.PI/2]] as const) {
      const f=derivada(s);
      assert(sinValor(f(polo)), s);
      aprox(f(x) as number, 0, 1e-12);
    }
  });
  test("arcos anulados conservan el intervalo real", () => {
    for(const s of ["0*asin(x)","0*acos(x)"]) {
      const f=derivada(s);
      for(const x of [-2,2]) assert(sinValor(f(x)), s);
      aprox(f(0.5) as number, 0, 1e-12);
    }
  });
  test("derivadas sucesivas conservan las guardas", () => {
    let s="x^2/x";
    for(let i=0;i<6;i++) {
      s=derivarExpr(s)!;
      assert(s!==null,"encadenable");
      const f=compilarFuncion(preparar(s),"x");
      assert(sinValor(f(0)),"no rellenar el hueco");
      aprox(f(2) as number,i===0?1:0,1e-12);
      assert(s.length < 40,"las condiciones no crecen con cada derivación");
    }
  });
  test("no diferenciar los argumentos de una guarda de dominio", () => {
    const f=derivada("dom(1,floor(sqrt(x)))");
    aprox(f(0) as number,0,1e-12,"sin singularidad artificial en la condición");
    assert(sinValor(f(-1)),"conserva la condición original");
  });
  test("la fórmula publicada incluye la exclusión de la curva", () => {
    const tex=derivadaLatex(["x^2/x"]);
    assert(tex.includes(String.raw`x\ne 0`) && !tex.includes("dom"),tex);
    const d=derivarExpr("x^2/x")!;
    assert(ecuacionALatex(`y=${d}`).includes(String.raw`x \ne 0`),"misma condición en una ecuación");
    // The certified differentiator states a sufficient open domain. It does
    // not claim a two-sided derivative at the original's boundary x=0.
    assert(derivadaLatex(["sqrt(x)^2"]).includes(String.raw`x> 0`),"abierto real visible");
  });
  test("evaluadores general y nativo conservan las mismas restricciones", () => {
    for(const s of ["x^2/x","0*sqrt(x)","log(x)/log(x)","floor(x^2/x)"]) {
      const d=preparar(derivarExpr(s)!),nativa=compilarFuncion(d,"x"),general=compilarExpresion(d);
      for(const x of [-2,0,1e-13,0.5,1,2]) {
        const a=nativa(x),b=general({x});
        igual(sinValor(a),sinValor(b),`${s}: dominio en ${x}`);
        if(!sinValor(a)) aprox(a as number,b as number,1e-12,`${s}: valor en ${x}`);
      }
    }
  });
  test("u¹ y polinomios totales no adquieren exclusiones", () => {
    igual(derivarExpr("(x-1)^1"),"1");
    for(const s of ["x^2","x^9"]) {
      const f=derivada(s);
      aprox(f(0) as number,0,1e-12);
      assert(!derivadaLatex([s]).includes(String.raw`\ne`),s);
    }
  });
});

describe("Deslizadores · dominio de la derivada al cambiar y regresar", () => {
  test("coeficiente cero conserva la raíz y el retorno recupera la pendiente", () => {
    const entrada=separarParametros("A*sqrt(x)\nA=1");
    for(const a of [1,0,-1,0.01,1]) {
      const s=sustituirParametros(entrada.source,entrada.parametros,new Map([["A",a]]));
      const f=derivada(s);
      assert(sinValor(f(-1)),`A=${a}`);
      aprox(f(4) as number,a/4,1e-12);
      igual(degeneradaDeEcuacion(s),null,"sin velo para un dominio recortado");
    }
  });
  test("cero y denominador móvil conservan el hueco actual", () => {
    const entrada=separarParametros("A/(x-B)\nA=1\nB=1");
    for(const [a,b] of [[1,1],[0,1],[0,-2.18],[1,-2.18],[1,1]]) {
      const s=sustituirParametros(entrada.source,entrada.parametros,new Map([["A",a],["B",b]]));
      const f=derivada(s);
      assert(sinValor(f(b)),`A=${a},B=${b}`);
      aprox(f(b+1) as number,-a,1e-12);
      igual(degeneradaDeEcuacion(s),null,"el hueco aislado no vela toda la curva");
    }
  });
  test("ceil y floor tras sustitución conservan x=0 fuera del dominio", () => {
    for(const escalon of ["ceil","floor"]) {
      const entrada=separarParametros(`A*x^${escalon}(A-1)\nA=1`);
      for(const a of [1,0,0.01,1]) {
        const s=sustituirParametros(entrada.source,entrada.parametros,new Map([["A",a]]));
        const f=derivada(s),n=Math[escalon as "floor"|"ceil"](a-1);
        assert(sinValor(f(0)),s);
        aprox(f(2) as number,n===0?0:a*n*2**(n-1),1e-12);
        igual(degeneradaDeEcuacion(s),null,"mantener el contrato anterior del velo");
      }
    }
  });
  test("Ax^{AB} conserva el estado indeterminado y se recupera", () => {
    const entrada=separarParametros("Ax^{AB}\nA=1\nB=1");
    for(const [a,b] of [[1,1],[0,1],[0.01,-2.18],[1,1]]) {
      const s=sustituirParametros(entrada.source,entrada.parametros,new Map([["A",a],["B",b]]));
      const f=derivada(s);
      igual(degeneradaDeEcuacion(s)?.etiqueta??null,a===0?"Indeterminada":null);
      if(a===0) assert(sinValor(f(0)),"no publicar cero en el punto roto");
      if(a===0.01) assert(sinValor(f(-1)),"potencia decimal conserva su rama real");
      aprox(f(2) as number,a*b===0?0:a*a*b*2**(a*b-1),1e-12);
    }
  });
});

describe("Derivada · funciones parciales y procedencia de exponentes", () => {
  for (const [s, fuera, x, esperado] of [
    ["acosh(x)", [-3, 0.5], 2, 1/Math.sqrt(3)],
    ["atanh(x)", [-2, -1, 1, 2], 0.5, 4/3],
    ["asech(x)", [-0.5, 0, 2], 0.5, -4/Math.sqrt(3)],
    ["acoth(x)", [-1, -0.5, 0, 0.5, 1], 2, -1/3],
    ["acsch(x)", [0], -2, -1/(2*Math.sqrt(5))],
    ["asec(x)", [-0.5, 0, 0.5], -2, 1/(2*Math.sqrt(3))],
    ["acsc(x)", [-0.5, 0, 0.5], -2, -1/(2*Math.sqrt(3))],
    ["nthRoot(x,0.5)", [-2, -1], 2, 4],
    ["pow(x,0.2)", [-2, -1], 1, 0.2],
  ] as const) {
    test(`${s}: conservar el dominio antes de derivar y al anular el factor`, () => {
      const f=derivada(s),cero=derivada(`0*${s}`);
      for(const v of fuera) {
        assert(sinValor(f(v)),`${s}, x=${v}`);
        assert(sinValor(cero(v)),`0*${s}, x=${v}`);
      }
      aprox(f(x) as number,esperado,1e-12);
      aprox(cero(x) as number,0,1e-12);
    });
  }
  test("recíprocas hiperbólicas anuladas conservan el polo en cero", () => {
    for(const s of ["0*csch(x)","0*coth(x)","0*nthRoot(x,-3)","0*nthRoot(x,-2)"]) {
      const f=derivada(s);
      assert(sinValor(f(0)),s);
      aprox(f(2) as number,0,1e-12);
    }
    aprox(derivada("0*nthRoot(x,-3)")(-2) as number,0,1e-12,"índice impar negativo");
    assert(sinValor(derivada("0*nthRoot(x,-2)")(-2)),"índice par negativo");
  });
  test("decimales e irracionales no heredan la rama de una fracción impar", () => {
    for(const s of ["x^0.2","x^pi","x^sqrt(2)","x^(1/100)","x^((1/3)+0)"]) {
      const f=derivada(`0*${s}`);
      assert(sinValor(f(-1)),s);
      aprox(f(1) as number,0,1e-12);
    }
    for(const s of ["x^(1/5)","x^(1/101)","x^(100000/100001)","x^(-1/101)"]) {
      const f=derivada(`0*${s}`);
      aprox(f(-1) as number,0,1e-12,s);
    }
  });
  test("pow y el operador ^ conservan sus distintas convenciones en 0^0", () => {
    aprox(derivada("pow(x,0)")(0) as number,0,1e-12);
    assert(sinValor(derivada("x^0")(0)),"indeterminación del operador");
  });
  test("paridad general/nativa para los nuevos dominios", () => {
    for(const s of ["0*acosh(x)","0*atanh(x)","0*asech(x)","0*acoth(x)","0*acsch(x)","0*x^0.2","0*nthRoot(x,-2)"]) {
      const d=preparar(derivarExpr(s)!),a=compilarFuncion(d,"x"),b=compilarExpresion(d);
      for(const x of [-2,-1,0,0.5,1,2]) {
        igual(sinValor(a(x)),sinValor(b({x})),`${s}, x=${x}`);
        if(!sinValor(a(x))) aprox(a(x) as number,b({x}) as number,1e-12);
      }
    }
  });
  test("coeficiente de acosh se anula y regresa sin extender el dominio", () => {
    const entrada=separarParametros("A*acosh(x)\nA=1");
    for(const a of [1,0,-1,1]) {
      const s=sustituirParametros(entrada.source,entrada.parametros,new Map([["A",a]]));
      const f=derivada(s);
      assert(sinValor(f(-2)),s);
      aprox(f(2) as number,a/Math.sqrt(3),1e-12);
    }
  });
  test("acoth conserva el signo y aplica la cadena en ambos intervalos reales", () => {
    for(const a of [-3,1,2]) {
      const s=`acoth(${a}*x+3)`,f=derivada(s);
      for(const x of [-3,-2,1,3]) {
        const u=a*x+3;
        if(Math.abs(u)<=1) { assert(sinValor(f(x)),s); continue; }
        aprox(f(x) as number,a/(1-u*u),1e-12,s);
      }
    }
    // Oráculo adicional desde el valor de la función, independiente de
    // la regla de diferenciación y de las guardas que acabamos de añadir.
    const original=compilarFuncion(preparar("acoth(x)"),"x"),f=derivada("acoth(x)"),h=1e-5;
    for(const x of [-3,-2,2,3]) {
      const diferencia=((original(x+h) as number)-(original(x-h) as number))/(2*h);
      aprox(f(x) as number,diferencia,1e-9,`x=${x}`);
    }
  });
});

describe("derivada · tangentes y secantes de un número", () => {
  const G = Math.PI / 180;
  for (const [fuente, x, esperado] of [
    ["x*tan(2)", 1.3, Math.tan(2 * G)], ["x*sec(1+1)", 1.3, 1 / Math.cos(2)], ["x*cot(2)", 1.3, 1 / Math.tan(2 * G)],
    ["x*csc(pi/5)", 1.3, 1 / Math.sin(Math.PI / 5)], ["x+tan(2)", 1.3, 1], ["x^2*tan(sqrt(2))", 1.3, 2.6 * Math.tan(Math.SQRT2)],
    ["tan(2)/x", 1.3, -Math.tan(2 * G) / 1.69], ["x*sec(pi/2+1/1000000)", 1.3, 1 / Math.cos(Math.PI / 2 + 1e-6)],
  ] as const) test(fuente, () => {
    const d = derivarExpr(fuente);
    assert(d !== null, "tiene derivada");
    aprox(Number(compilarExpresion(normalizarEntrada(d!))({ x })), esperado, 1e-6 * (1 + Math.abs(esperado)));
  });
  for (const fuente of ["x*tan(90)", "x*tan(pi/2)", "x*sec(pi/2)", "x*csc(0)", "x*cot(180)", "x*tan(ln(-2))"])
    test(`${fuente} no existe y no tiene derivada`, () => igual(derivarExpr(fuente), null));
});
