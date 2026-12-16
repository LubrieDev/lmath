import { describe, test, assert, igual, aprox } from "../runner";
import { normalizarEntrada } from "../../src/algebra/parser";
import { insertarProductoImplicito } from "../../src/engine/parsing/productoImplicito";
import { crearFuncionReal } from "../../src/engine/fields/funcionRealMathjs";
import { leerEntradaSimbolica, verificarEquivalenciaReal } from "../../src/CAS/api";
import { despejar } from "../../src/solver/despejar";
import { expandirDobleSigno } from "../../src/engine/parsing/dobleSigno";
import { compilarExpresion } from "../../src/algebra/evaluador";
const norm = (s: string) => insertarProductoImplicito(normalizarEntrada(s));

describe("Sintaxis y despeje: bordes encontrados por el nuevo corpus", () => {
  for (const source of [String.raw`\dfrac{x+1}{x-1}`, String.raw`\tfrac{x+1}{x-1}`,
    String.raw`\frac{x+1} {x-1}`]) test("fracción admitida por el host: " + source, () => {
    const f = crearFuncionReal(norm(source));
    igual(f.eval(3), 2);
    assert(!Number.isFinite(f.eval(1)), "polo conservado");
  });
  for (const [source, expected] of [[String.raw`\frac12 x`, "x/2"], [String.raw`\frac123`, "3/2"],
    [String.raw`\frac1{2}x`, "x/2"], [String.raw`\Biggl\{x+1\Biggr\}`, "x+1"],
    ["x\u00a0+1", "x+1"], ["x\u2009+1", "x+1"], ["{x+1}", "x+1"]]) {
    test("lectura formal: " + source, () => {
      for (const perfil of ["matematico", "lmath"] as const) {
        const a = leerEntradaSimbolica(source, perfil), b = leerEntradaSimbolica(expected, perfil);
        assert(!!a && !!b && verificarEquivalenciaReal(a.expresion, b.expresion, { reloj: () => 0 }), perfil);
      }
      const f = crearFuncionReal(norm(source)), g = crearFuncionReal(norm(expected));
      for (const x of [-2, 0, 3]) aprox(f.eval(x), g.eval(x), 1e-12);
    });
  }
  test("el despeje no rellena la exclusión de un recíproco anidado", () => {
    for (const source of ["1/(1/y)=x", "2/(2/y)=x"]) {
      const r = despejar(source);
      assert(!!r?.completo && r!.ecuacion.startsWith("y = "), source);
      const f = crearFuncionReal(r!.ecuacion.replace(/^y\s*=\s*/, ""));
      assert(!Number.isFinite(f.eval(0)), source + " excluye el origen");
      igual(f.eval(-2), -2);
      igual(f.eval(3), 3);
    }
  });
  test("las bicuadráticas conservan signos independientes y ramas con dominio estrecho", () => {
    for (const g of [2, 4, 6]) for (const c of [1, 3]) for (const d of [-1, 0, 2]) {
      const source = `(y^${g}-${c})^2=x+(${d})`;
      const r = despejar(source);
      assert(!!r?.completo, source);
      const fs = expandirDobleSigno(r!.ecuacion.replace(/^y\s*=\s*/, "")).map(s => crearFuncionReal(s));
      for (const x of [-3, -1, 0, 0.125, 0.5, 1, 2, 3, 10]) {
        const expected = x + d < 0 ? [] : [c + Math.sqrt(x + d), c - Math.sqrt(x + d)]
          .filter(u => u >= 0).flatMap(u => [u ** (1/g), -(u ** (1/g))]);
        const observed = fs.map(f => f.eval(x)).filter(Number.isFinite);
        const same = (u: number, v: number) => Math.abs(u-v) <= 1e-10 * Math.max(1, Math.abs(u), Math.abs(v));
        assert(expected.every(y => observed.some(v => same(y,v))), source + " faltan soluciones en x=" + x);
        assert(observed.every(y => expected.some(v => same(y,v))), source + " sobran soluciones en x=" + x);
      }
    }
  });
  test("una componente vertical no se declara como una única función completa", () => {
    for (const source of ["x*y=x", "(x-2)*y=x-2", "x*y=x^2", "(x-1)*y=0"])
      assert(!despejar(source)?.completo, source + " tiene una componente vertical");
    assert(!!despejar("(x^2+1)*y=x^2+1")?.completo, "el coeficiente es estrictamente positivo");
    assert(!!despejar("x*y=1")?.completo, "coeficiente cero implica contradicción, no componente vertical");
  });
});

describe("Despeje: coeficientes principales que pueden anularse", () => {
  for (const [source, x, ys] of [
    ["x*y^2+y+x=0", 0, [0]],
    ["(x-2)*y^2+y+1=0", 2, [-1]],
    ["x*y^2+y=1", 0, [1]],
    ["x*y^2+x*y=0", 0, [-2, 0, 2]],
  ] as const) test("conserva la relación y los testigos degenerados: " + source, () => {
    const r = despejar(source);
    assert(r !== null && !r.completo, "no presenta como completa una fórmula que omite puntos");
    assert(!/^y\s*=/.test(r!.ecuacion), "el consumidor conserva la curva implícita");
    const difference = (s: string) => { const [l, d] = s.split("="); return `(${norm(l)})-(${norm(d)})`; };
    const original = leerEntradaSimbolica(difference(source), "lmath");
    const retained = leerEntradaSimbolica(difference(r!.ecuacion), "lmath");
    assert(original !== null && retained !== null && verificarEquivalenciaReal(original!.expresion, retained!.expresion, { reloj: () => 0 }),
      "identidad exacta de diferencias y dominios, no solo testigos");
    const f = compilarExpresion(difference(r!.ecuacion));
    for (const y of ys) igual(f({ x, y }), 0, `se conserva (${x},${y})`);
  });
  test("los coeficientes no nulos demostrados conservan las ramas explícitas", () => {
    for (const [source, coefficient] of [["(x^2+1)*y^2+y+x=0", (x: number) => x*x+1],
      ["-2*y^2+y+x=0", (_x: number) => -2]] as const) {
      const r = despejar(source); assert(r !== null && r.completo, source);
      const fs = expandirDobleSigno(r!.ecuacion.replace(/^y\s*=\s*/, "")).map(s => crearFuncionReal(s));
      for (const x of [-3, -1, 0, 0.125, 0.5, 1, 3]) {
        const a = coefficient(x), d = 1-4*a*x;
        const expected = d < 0 ? [] : [(-1+Math.sqrt(d))/(2*a), (-1-Math.sqrt(d))/(2*a)];
        const observed = fs.map(f => f.eval(x)).filter(Number.isFinite);
        const same = (u: number, v: number) => Math.abs(u-v) <= 1e-10*Math.max(1,Math.abs(u),Math.abs(v));
        assert(expected.every(y => observed.some(z => same(y,z))) && observed.every(y => expected.some(z => same(y,z))),
          source + " conjunto de raíces en x="+x);
      }
    }
  });
  test("corpus con semilla: cambio de grado en y y en potencias pares de y", () => {
    let seed = 20261020;
    const random = () => seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    for (const g of [1, 2, 4]) for (let i = 0; i < 16; i++) {
      const x = random()%7-3, y = random()%5-2, a = random()%3+1, b = random()%5+1;
      const c = -b*y**g, source = `${a}*(x-(${x}))*y^${2*g}+${b}*y^${g}+(${c})=0`;
      const r = despejar(source);
      assert(r !== null && !r.completo && !/^y\s*=/.test(r.ecuacion), source + " conserva la relación");
      const [l, d] = r!.ecuacion.split("=");
      const f = compilarExpresion(`(${norm(l)})-(${norm(d)})`);
      igual(f({x,y}), 0, source + " testigo exacto");
    }
  });
  test("una prueba agotada conserva la relación sin aumentar presupuestos", () => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, "performance")!;
    let time = 0;
    try {
      Object.defineProperty(globalThis, "performance", { configurable: true, value: {now: () => time += 1000} });
      const r = despejar("(x^2+123456789)*y^2+y+x=0");
      assert(r !== null && !r.completo && !/^y\s*=/.test(r.ecuacion), "no promueve una prueba agotada");
    } finally { Object.defineProperty(globalThis, "performance", descriptor); }
  });
  test("la guarda no retira el despeje afín de las ecuaciones de Möbius", () => {
    for (const [c,d,e,f] of [[1,2,1,3], [2,-1,3,2], [-1,1,2,-3], [1,0,1,1]]) {
      const source = `(${c}*y+(${d}))/(${e}*y+(${f}))=x`, r = despejar(source);
      assert(r !== null && r.completo, source + " despeje afín conservado");
      const g = crearFuncionReal(r!.ecuacion.replace(/^y\s*=\s*/, ""));
      for (const x of [-3,-1,0,0.5,1,2,3,c/e]) {
        if (e*x === c) assert(!Number.isFinite(g.eval(x)), source + " excluye el valor contradictorio");
        else aprox(g.eval(x), (d-f*x)/(e*x-c), 1e-10, source);
      }
    }
  });
});
