import { aprox, assert, describe, igual, test } from "../runner";
import { describirCalculo, parametrosCalculo, reservadosCalculo, type Calculo, type ModoCalculo } from "../../src/host/analysis/calculo";
import { directivaImposible, resolverRiemann } from "../../src/host/analysis/directivasPlano";
import { separarDirectivas } from "../../src/engine/parsing/directivas";
import { leerLimite, leerSuma } from "../../src/engine/parsing/operadorCalculo";
import { separarEstilosLinea } from "../../src/engine/parsing/estiloLinea";
import { recorridoDeParametro, separarParametros, sustituirParametros } from "../../src/engine/parsing/parametros";
import { generarTicksCuadrados } from "../../src/engine/rendering/overlay/Overlay";
import { Camara } from "../../src/engine/interaction/Camara";
import { ALTO_PANEL, altoColumnas, type Reparto } from "../../src/host/ui/reparto";
import { calcularLimite } from "../../src/solver/limite";
import { calcularSuma } from "../../src/solver/sumatoria";
import { polinomioTaylor } from "../../src/solver/taylor";
import { tangenteEn } from "../../src/solver/tangente";
import { sumaRiemann } from "../../src/solver/riemann";

function calculo(modo: ModoCalculo, source: string): Calculo {
  const separado = separarParametros(source, reservadosCalculo(modo, source));
  const e = separarEstilosLinea(separado.source);
  const ps = parametrosCalculo(modo, separado.source, separado.parametros);
  const valores = new Map(ps.map((p) => [p.nombre, p.valor] as const));
  return describirCalculo(modo, sustituirParametros(e.source, ps, valores), e.estilos, valores);
}

describe("_limit", () => {
  const limite = (expr: string, a: number, lado: -1 | 0 | 1 = 0) => calcularLimite(expr, "x", a, lado).valor;
  test("valores finitos con cancelación, también donde el decimal se destruye", () => {
    for (const [expr, a, esperado] of [
      ["sin(x)/x", 0, 1], ["(1-cos(x))/x^2", 0, 0.5], ["(x-sin(x))/x^3", 0, 1 / 6], ["(e^x-1-x)/x^2", 0, 0.5],
      ["(x^2-1)/(x-1)", 1, 2], ["(sqrt(x)-2)/(x-4)", 4, 0.25], ["(1+1/x)^x", Infinity, Math.E], ["x*log(x)", 0, 0],
      ["sqrt(x^2+x)-x", Infinity, 0.5],
    ] as const) {
      const v = limite(expr, a, expr === "x*log(x)" ? 1 : 0);
      assert(v.tipo === "finito", `${expr}: ${JSON.stringify(v)}`);
      if (v.tipo === "finito") aprox(v.valor, esperado, 1e-7, expr);
    }
  });
  test("infinitos, laterales distintos y oscilación", () => {
    igual(limite("1/x^2", 0).tipo, "infinito");
    for (const expr of ["1/x", "abs(x)/x", "sin(1/x)"]) igual(limite(expr, 0).tipo, "no-existe", expr);
    const lateral = limite("abs(x)/x", 0, -1);
    assert(lateral.tipo === "finito" && lateral.valor === -1, "abs(x)/x por la izquierda");
  });
  test("sintaxis: lateral, infinito, dos líneas y sin límite", () => {
    igual(leerLimite("\\lim_{x \\to 0^+} \\ln x")?.lado, 1);
    igual(leerLimite("\\lim_{x \\to 2^{-}} x")?.lado, -1);
    igual(leerLimite("y = x^2\nx \\to 3")?.punto, "3");
    igual(leerLimite("x^2"), null);
  });
  test("el bloque escribe el resultado y marca el hueco", () => {
    const c = calculo("limit", "\\lim_{x \\to 0} \\frac{\\sin x}{x}");
    assert(c.velo === null && c.resultado.endsWith("= 1"), c.resultado);
    assert(c.marcas.some((m) => m.tipo === "punto" && m.hueco && m.y === 1), "sin hueco en (0, 1)");
    assert(calculo("limit", "\\lim_{x \\to 0} k x").velo !== null, "k sin valor");
    assert(calculo("limit", "\\lim_{x \\to -1} \\sqrt{x}").velo !== null, "fuera del dominio");
  });
});

describe("_sum", () => {
  const suma = (expr: string, desde: number, hasta: number) => calcularSuma(expr, "n", false, desde, hasta).valor;
  test("sumas y productos finitos exactos", () => {
    for (const [expr, hasta, esperado] of [["n", 100, 5050], ["n^2", 10, 385], ["1/(n*(n+1))", 9, 0.9]] as const) {
      const v = suma(expr, 1, hasta);
      assert(v.tipo === "finito", expr);
      if (v.tipo === "finito") aprox(v.valor, esperado, 1e-12, expr);
    }
    const p = calcularSuma("n", "n", true, 1, 5).valor;
    assert(p.tipo === "finito" && p.valor === 120, "5!");
  });
  test("series convergentes con su valor", () => {
    for (const [expr, desde, esperado] of [
      ["1/n^2", 1, Math.PI ** 2 / 6], ["(1/2)^n", 0, 2], ["1/n!", 0, Math.E], ["(-1)^(n+1)/n", 1, Math.LN2],
    ] as const) {
      const v = suma(expr, desde, Infinity);
      assert(v.tipo === "finito", `${expr}: ${JSON.stringify(v)}`);
      if (v.tipo === "finito") aprox(v.valor, esperado, 1e-6, expr);
    }
  });
  test("una serie divergente nunca recibe un valor", () => {
    for (const expr of ["1/n", "1/sqrt(n)", "(-1)^n", "n/(n+1)", "2^n", "1/(n*log(n+1))", "sin(n)", "log(1+1/n)"]) {
      const v = suma(expr, 1, Infinity);
      assert(v.tipo !== "finito" && v.tipo !== "converge", `${expr}: ${JSON.stringify(v)}`);
    }
  });
  test("índices en cualquier orden y parámetro sin llaves", () => {
    igual(leerSuma("\\sum^{5}_{k=1} k")?.hasta, "5");
    igual(leerSuma("\\sum_{k=1} k"), null);
    for (const tope of ["^N", "^{N}"]) {
      const c = calculo("sum", `\\sum_{k=0}${tope} k\nN = 5`);
      assert(c.velo === null && c.resultado.endsWith("= 15"), `${tope}: ${c.resultado}`);
    }
  });
});

describe("_taylor", () => {
  const coeficientes = (expr: string, a: number, n: number) => polinomioTaylor(expr, "x", a, n)?.coeficientes.map((c) => c.valor) ?? null;
  test("coeficientes conocidos", () => {
    for (const [expr, a, esperado] of [
      ["sin(x)", 0, [0, 1, 0, -1 / 6]], ["e^x", 0, [1, 1, 1 / 2, 1 / 6]], ["log(x)", 1, [0, 1, -1 / 2, 1 / 3]], ["1/(1-x)", 0, [1, 1, 1, 1]],
    ] as const) coeficientes(expr, a, 3)!.forEach((c, i) => aprox(c, esperado[i], 1e-12, `${expr} [${i}]`));
  });
  test("sin polinomio donde f no es derivable", () => {
    for (const expr of ["abs(x)", "log(x)", "sqrt(x)", "1/x"]) igual(coeficientes(expr, 0, 3), null, expr);
  });
  test("a y n tienen mando aunque no se escriban", () => {
    const c = calculo("taylor", "\\sin x");
    igual(c.curvas.length, 2);
    assert(c.resultado.startsWith("T_{5}"), c.resultado);
    assert(calculo("taylor", "e^x\nn = 2").resultado.startsWith("T_{2}"), "n escrito");
  });
});

describe("tangentes y sumas de Riemann", () => {
  test("separa las directivas y conserva las ecuaciones", () => {
    const { source, directivas } = separarDirectivas("y = x^2\ntangent: 1 [dotted, red]\nriemann: 8, mid");
    igual(source.trim(), "y = x^2");
    igual(directivas.tangentes[0].estilo?.trazo, "dotted");
    igual(directivas.riemann?.metodo, "midpoint");
    igual(separarDirectivas("riemann: 3, foo").directivas.ilegible, "riemann: 3, foo");
  });
  test("solo hay tangente donde hay derivada finita", () => {
    igual(tangenteEn("x^2", 1)?.pendiente, 2);
    // y = cos(1)·x + …: los decimales no son la pendiente.
    const rectas = [["x^2", 1, true], ["sin(x)", Math.PI / 6, false], ["x^3/3", 0.5, true], ["sin(x)+2", 1, false], ["e^x", 2, true], ["sqrt(x)", 2, true]] as const;
    igual(rectas.map(([f, a]) => tangenteEn(f, a)?.exacta).join(), rectas.map((r) => r[2]).join());
    for (const expr of ["abs(x)", "x^(1/3)", "1/x"]) igual(tangenteEn(expr, 0), null, expr);
  });
  test("los cuatro métodos", () => {
    for (const [metodo, esperado] of [["left", 6.875], ["right", 11.375], ["midpoint", 8.9375], ["trapezoid", 9.125]] as const)
      aprox(sumaRiemann("x^2", "x", 0, 3, 6, metodo).valor!, esperado, 1e-12, metodo);
    igual(sumaRiemann("1/x", "x", 0, 1, 4, "left").valor, null);
  });
  test("n puede ser un parámetro y se rechaza fuera de sitio", () => {
    const { directivas } = separarDirectivas("riemann: n, left");
    const poner = (s: string) => s.replace("n", "(6)");
    igual(directivaImposible(directivas, { tangente: true, riemann: true }, poner), null);
    igual(resolverRiemann(directivas, "x^2", 0, 3, poner)?.n, 6);
    igual(directivaImposible(directivas, { tangente: true, riemann: false }, poner), "riemann: n");
    igual(directivaImposible(directivas, { tangente: true, riemann: true }, (s) => s), "riemann: n");
  });
});

describe("recorrido escrito de un parámetro y ejes desiguales", () => {
  test("lee el recorrido y lo estira hasta el valor", () => {
    const leer = (s: string) => separarParametros(s).parametros[0];
    const r = recorridoDeParametro(leer("k = 1 {0 \\leq k \\leq 2}"));
    igual(`${r.min},${r.max},${r.paso}`, "0,2,0.01");
    igual(recorridoDeParametro(leer("k = 7 {0 \\leq k \\leq 2}")).max, 7);
    igual(leer("k = 1 {0 \\leq x \\leq 2}"), undefined);
  });
  test("un paso por eje solo cuando las escalas difieren mucho", () => {
    const iguales = generarTicksCuadrados({ domX: [-12, 12], domY: [-7, 7], anchoPx: 480, altoPx: 280, dpr: 1 });
    igual(iguales.x[1] - iguales.x[0], iguales.y[1] - iguales.y[0]);
    const desiguales = generarTicksCuadrados({ domX: [0, 22], domY: [-0.2, 1.8], anchoPx: 443, altoPx: 261, dpr: 1 });
    assert(desiguales.x.length <= 9 && desiguales.x.every(Number.isInteger), desiguales.x.join());
    assert(desiguales.y.length >= 4, desiguales.y.join());
  });
  test("al apartar la fórmula el plano conserva su proporción", () => {
    const reparto = (plegado: boolean): Reparto => ({ estrecho: false, abierto: false, panel: null, ladoChip: 23, plegado });
    const ancho = 900;
    aprox(ancho / altoColumnas(reparto(true)), (ancho * 2 / 3) / ALTO_PANEL, 0.01);
    igual(altoColumnas(reparto(false)), ALTO_PANEL);
  });
  test("la cámara se centra en el punto y vuelve a él", () => {
    const g = globalThis as Record<string, unknown>, anterior = g.window;
    const nada = (): void => {};
    g.window = { requestAnimationFrame: () => 0, cancelAnimationFrame: nada };
    try {
      const canvas = { style: {}, addEventListener: nada, removeEventListener: nada, setAttribute: nada } as unknown as HTMLCanvasElement;
      const camara = new Camara(canvas, 280, { onViewport: nada, onCursor: nada }, { seguirCursor: false });
      camara.fijarCentroBase(100, 50);
      const { domX, domY } = camara.viewport();
      aprox((domX[0] + domX[1]) / 2, 100, 1e-9);
      aprox((domY[0] + domY[1]) / 2, 50, 1e-9);
    } finally { g.window = anterior; }
  });
});
