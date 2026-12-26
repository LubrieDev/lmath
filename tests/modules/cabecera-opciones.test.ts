import { assert, describe, igual, test } from "../runner";
import { separarLimitesVista, tieneTrigonometria } from "../../src/engine/parsing/limitesVista";
import { leerEstiloLinea, separarEstilosLinea } from "../../src/engine/parsing/estiloLinea";
import { construirObjetosEscena } from "../../src/engine/app/composicion";
import { resolverUnidadEje, normalizarUnidadEje } from "../../src/engine/rendering/overlay/graduacionPi";
import { Camara } from "../../src/engine/interaction/Camara";
import type { LimitesVista } from "../../src/engine/contracts";
import { cabecerasGraph, procesarCabecerasGraph } from "../../src/host/cabeceraGraph";
import { type Polinomio, raicesReales } from "../../src/math/polinomio";
import { rac } from "../../src/math/racional";
import type { MarkdownPostProcessorContext } from "obsidian";

const LIMITES: LimitesVista = { domX: [-4, 4], domY: [-3, 2] };

describe("encabezado: opciones además de los límites", () => {
  test("límites, unidad y bloqueo en cualquier orden y con espacios", () => {
    for (const cabecera of ["_graph(-4,4:-3,2; pi; lock)", "_graph( lock ;pi; -4,4:-3,2 )", "_graph(PI;-4,4:-3,2;LOCK)"]) {
      const e = separarLimitesVista("y=x", cabecera);
      igual(e.error, null, cabecera);
      igual(JSON.stringify(e.limites), JSON.stringify(LIMITES), cabecera);
      igual(e.opciones.unidad, "pi", cabecera);
      igual(e.opciones.bloqueo, true, cabecera);
    }
  });
  test("una opción sin límites no inventa una vista", () => {
    const e = separarLimitesVista("y=x", "_system(auto)");
    igual(e.error, null);
    igual(e.limites, null);
    igual(e.opciones.unidad, "auto");
    igual(e.opciones.bloqueo, null);
    igual(separarLimitesVista("y=x", "_graph(free)").opciones.bloqueo, false);
  });
  test("vale para cualquier bloque con plano, no solo _graph", () => {
    for (const modo of ["_graph", "_system", "_derivate", "_integral", "_limit", "_sum", "_taylor"])
      igual(JSON.stringify(separarLimitesVista("y=x", `${modo}(-4,4:-3,2)`).limites), JSON.stringify(LIMITES), modo);
  });
  test("rechaza opciones desconocidas o repetidas, y dos rangos", () => {
    for (const [cabecera, error] of [
      ["_graph(-4,4:-3,2; zoom)", "opcion"], ["_graph(pi; both)", "opcion"], ["_graph(lock; free)", "opcion"],
      ["_graph(-4,4:-3,2; -1,1:-1,1)", "duplicada"], ["_graph(-4,4:-3,2;)", "formato"], ["_graph(;pi)", "formato"],
    ] as const) igual(separarLimitesVista("y=x", cabecera).error, error, cabecera);
  });
  test("un rango en el encabezado y otro en dom: siguen siendo duplicados; una opción no", () => {
    igual(separarLimitesVista("dom: -4,4:-3,2\ny=x", "_graph(-4,4:-3,2; pi)").error, "duplicada");
    const e = separarLimitesVista("dom: -4,4:-3,2\ny=x", "_graph(pi)");
    igual(e.error, null);
    igual(JSON.stringify(e.limites), JSON.stringify(LIMITES));
    igual(e.opciones.unidad, "pi");
  });
  test("auto elige π solo con trigonometría circular", () => {
    for (const s of ["y=\\sin x", "y=cos(2x)", "y=\\arctan x", "y=asin(x)", "y=\\tan{x}+1", "y=\\sec x"])
      assert(tieneTrigonometria(s), s);
    for (const s of ["y=x^2", "y=\\sinh x", "y=cosh(x)", "y=\\sqrt{x}", "y=e^x", "y=costo*x"])
      assert(!tieneTrigonometria(s), s);
    igual(resolverUnidadEje("auto", true), "pi");
    igual(resolverUnidadEje("auto", false), "numbers");
    igual(resolverUnidadEje("both", false), "both");
    igual(normalizarUnidadEje("auto"), "auto");
    igual(normalizarUnidadEje("otra"), "numbers");
  });
  test("los encabezados de _system se leen igual que los de _graph", () => {
    const texto = "```_system(-4,4:-3,2; pi)\ny=x\ny=-x\n```\n```_graph(1,2:3,4)\ny=x\n```";
    igual(JSON.stringify(cabecerasGraph(texto, "system")), JSON.stringify(["_system(-4,4:-3,2; pi)"]));
    igual(JSON.stringify(cabecerasGraph(texto, "graph")), JSON.stringify(["_graph(1,2:3,4)"]));
  });
  test("modo lectura: recupera el encabezado completo aunque la clase se corte en el espacio", () => {
    const g = globalThis as Record<string, unknown>;
    const anterior = g.createDiv;
    const creados: Array<{ className: string; dataset: Record<string, string> }> = [];
    g.createDiv = () => { const d = { className: "", dataset: {} as Record<string, string> }; creados.push(d); return d; };
    try {
      const code = {
        classList: ["language-_system(-4,4:-3,2;"],
        textContent: "y=x\ny=-x\n",
        parentElement: { replaceWith() {} },
      };
      const raiz = { querySelectorAll: () => [code] } as unknown as HTMLElement;
      const ctx = { getSectionInfo: () => ({ text: "```_system(-4,4:-3,2; pi; lock)\ny=x\ny=-x\n```", lineStart: 0, lineEnd: 3 }) } as unknown as MarkdownPostProcessorContext;
      const llamadas: string[] = [];
      // Lo comprobado ocurre antes del primer `await`: el runner es síncrono.
      void procesarCabecerasGraph(raiz, ctx, async (modo, source) => { llamadas.push(`${modo}|${source}`); });
      igual(JSON.stringify(llamadas), JSON.stringify(["system|y=x\ny=-x"]));
      igual(creados[0].className, "block-language-_system");
      igual(creados[0].dataset.lmathGraphHeader, "_system(-4,4:-3,2; pi; lock)");
    } finally { g.createDiv = anterior; }
  });
});

/** Cámara con lienzo y rAF falsos; `rueda(+1)` aleja, `rueda(-1)` acerca. */
function conCamara(fn: (c: Camara, terminar: () => void, rueda: (dy: number) => void, arrastrar: (dx: number, dy: number) => void) => void,
  opciones: { escalaUniforme?: boolean; bloquearLimites?: boolean } = {}): void {
  const g = globalThis as Record<string, unknown>;
  const anterior = g.window;
  const frames = new Map<number, (t: number) => void>();
  const eventos: Record<string, (e: unknown) => void> = {};
  let id = 0, tiempo = performance.now();
  g.window = {
    devicePixelRatio: 1,
    requestAnimationFrame: (cb: (t: number) => void) => { frames.set(++id, cb); return id; },
    cancelAnimationFrame: (n: number) => frames.delete(n),
  };
  const canvas = {
    addEventListener: (tipo: string, cb: (e: unknown) => void) => { eventos[tipo] = cb; },
    removeEventListener() {}, setPointerCapture() {}, releasePointerCapture() {}, hasPointerCapture: () => true,
  } as unknown as HTMLCanvasElement;
  const camara = new Camara(canvas, 261, { onViewport() {}, onCursor() {} }, opciones);
  const terminar = () => {
    for (let i = 0; i < 400 && frames.size; i++) {
      const lote = [...frames.values()]; frames.clear(); tiempo += 50;
      for (const cb of lote) cb(tiempo);
    }
    igual(frames.size, 0, "la animación termina");
  };
  const rueda = (dy: number) => eventos.wheel({ deltaY: dy, offsetX: 120, offsetY: 80, preventDefault() {} });
  const arrastrar = (dx: number, dy: number) => {
    eventos.pointerdown({ pointerId: 1, offsetX: 100, offsetY: 100 });
    eventos.pointermove({ pointerId: 1, offsetX: 100 + dx, offsetY: 100 + dy });
    eventos.pointerup({ pointerId: 1 });
  };
  try { fn(camara, terminar, rueda, arrastrar); } finally { camara.destruir(); g.window = anterior; }
}

const dentro = (c: Camara, base: LimitesVista, nota: string) => {
  const v = c.viewport(), tol = 1e-9;
  for (const eje of ["domX", "domY"] as const)
    assert(v[eje][0] >= base[eje][0] - tol && v[eje][1] <= base[eje][1] + tol,
      `${nota}: ${eje} [${v[eje]}] dentro de [${base[eje]}]`);
};

describe("cámara: vista bloqueada en los límites escritos", () => {
  test("la rueda no aleja más allá de la base y el arrastre no sale de ella", () => conCamara((c, _t, rueda, arrastrar) => {
    c.fijarLimitesBase(LIMITES);
    c.redimensionar(768, 261);
    for (let i = 0; i < 20; i++) rueda(+1);
    dentro(c, LIMITES, "tras alejar");
    igual(JSON.stringify(c.viewport().domX), JSON.stringify(LIMITES.domX), "alejar del todo deja la base");
    arrastrar(-5000, 4000);
    dentro(c, LIMITES, "tras arrastrar con la vista completa");
  }, { bloquearLimites: true }));
  test("acercar y moverse dentro sigue libre, hasta el borde", () => conCamara((c, _t, rueda, arrastrar) => {
    c.fijarLimitesBase(LIMITES);
    c.redimensionar(768, 261);
    for (let i = 0; i < 10; i++) rueda(-1);
    const ancho = c.viewport().domX[1] - c.viewport().domX[0];
    assert(ancho < 8, "la rueda acerca");
    arrastrar(-100000, 0);
    dentro(c, LIMITES, "arrastre largo");
    const v = c.viewport();
    assert(Math.abs(v.domX[1] - LIMITES.domX[1]) < 1e-9, "llega al borde derecho");
    assert(Math.abs((v.domX[1] - v.domX[0]) - ancho) < 1e-9, "el arrastre no cambia el zoom");
  }, { bloquearLimites: true }));
  test("teclado, botones y regreso a inicio respetan el bloqueo", () => conCamara((c, terminar) => {
    c.fijarLimitesBase(LIMITES);
    c.redimensionar(768, 261);
    c.zoomCentrado(true); terminar();
    c.panear(100, -100);
    dentro(c, LIMITES, "paneo de teclado");
    for (let i = 0; i < 8; i++) c.zoomCentrado(false);
    terminar();
    dentro(c, LIMITES, "botón − repetido");
    c.volverAVistaBase(); terminar();
    igual(JSON.stringify(c.viewport().domX), JSON.stringify(LIMITES.domX));
    igual(JSON.stringify(c.viewport().domY), JSON.stringify(LIMITES.domY));
  }, { bloquearLimites: true }));
  test("con escala uniforme se encierra en el rectángulo ampliado, sin deformar", () => conCamara((c, _t, rueda, arrastrar) => {
    c.fijarLimitesBase(LIMITES);
    c.redimensionar(768, 261);
    const base = c.viewport();
    for (let i = 0; i < 20; i++) rueda(+1);
    arrastrar(3000, -3000);
    dentro(c, base, "uniforme");
    const v = c.viewport();
    const escalaX = (v.domX[1] - v.domX[0]) / v.anchoPx, escalaY = (v.domY[1] - v.domY[0]) / v.altoPx;
    assert(Math.abs(escalaX / escalaY - 1) < 1e-9, "celdas 1:1");
  }, { escalaUniforme: true, bloquearLimites: true }));
  test("sin límites escritos el bloqueo no hace nada", () => conCamara((c, _t, rueda) => {
    c.redimensionar(768, 261);
    const antes = c.viewport().domX[1] - c.viewport().domX[0];
    for (let i = 0; i < 5; i++) rueda(+1);
    assert(c.viewport().domX[1] - c.viewport().domX[0] > antes, "se puede alejar");
    igual(c.vistaBloqueada(), false);
  }, { bloquearLimites: true }));
  test("sin bloqueo se conserva la exploración libre de siempre", () => conCamara((c, _t, rueda) => {
    c.fijarLimitesBase(LIMITES);
    c.redimensionar(768, 261);
    for (let i = 0; i < 5; i++) rueda(+1);
    assert(c.viewport().domX[1] - c.viewport().domX[0] > 8, "se puede alejar");
  }));
});

describe("estilo de línea por ecuación", () => {
  test("lee trazo, grosor y color en cualquier orden", () => {
    igual(JSON.stringify(leerEstiloLinea("dashed, thick, red")), JSON.stringify({ trazo: "dashed", grosor: "thick", color: 4 }));
    igual(JSON.stringify(leerEstiloLinea("Cyan")), JSON.stringify({ color: 5 }));
    igual(leerEstiloLinea("dashed, dotted"), null, "dos trazos se contradicen");
    igual(leerEstiloLinea("dashed, pink"), null, "una palabra desconocida anula el sufijo");
  });
  test("aparta el sufijo y lo asigna a su ecuación", () => {
    const e = separarEstilosLinea("y=x^2 [dashed]\ny=x\ny=-x [thick, red]");
    igual(e.source, "y=x^2\ny=x\ny=-x");
    igual(e.estilos.length, 3);
    igual(e.estilos[0]?.trazo, "dashed");
    igual(e.estilos[1], null);
    igual(e.estilos[2]?.grosor, "thick");
    igual(e.estilos[2]?.color, 4);
  });
  test("un corchete matemático nunca se toma por estilo", () => {
    for (const s of ["y=\\sqrt[3]{x}", "y=x [a]", "y=x [0, 2]", "[dashed]", "y=f(x)[dotted]x"]) {
      const e = separarEstilosLinea(s);
      igual(e.source, s, s);
      igual(e.estilos.length, 0, s);
    }
  });
  test("líneas vacías no desplazan el índice de la ecuación", () => {
    const e = separarEstilosLinea("y=x\n\ny=2x [dotted]");
    igual(e.estilos[1]?.trazo, "dotted");
  });
  test("la escena recibe guiones, grosor y color pedidos", () => {
    const [a, b, c] = construirObjetosEscena("y=x\ny=2x\ny=3x", [{ trazo: "dashed", grosor: "thick" }, null, { trazo: "dotted", color: 0 }]);
    assert((a.estilo.guiones?.length ?? 0) === 2 && a.estilo.grosorPx === 3.5, "discontinua y gruesa");
    igual(a.estilo.rol, 0);
    igual(b.estilo.guiones, undefined, "sin estilo, continua");
    igual(b.estilo.grosorPx, 2);
    igual(b.estilo.rol, 1);
    igual(c.estilo.redondeado, true, "los puntos son guiones redondeados");
    igual(c.estilo.rol, 0, "el color pedido sustituye al del orden");
  });
});

describe("revisión: raíces reales cuando un punto medio es raíz", () => {
  const P = (...c: number[]): Polinomio => c.map((k) => rac(BigInt(k)));
  test("x³−3x conserva sus tres raíces (√3 no se pierde tras la raíz exacta 0)", () => {
    const r = raicesReales(P(0, -3, 0, 1)).map((x) => x.valor);
    igual(r.length, 3);
    assert(Math.abs(r[0] + Math.sqrt(3)) < 1e-12 && r[1] === 0 && Math.abs(r[2] - Math.sqrt(3)) < 1e-12, `${r}`);
  });
  test("x³−2x y x⁵−5x³+4x tampoco duplican ni pierden raíces", () => {
    const a = raicesReales(P(0, -2, 0, 1)).map((x) => x.valor);
    igual(a.length, 3);
    assert(Math.abs(a[2] - Math.SQRT2) < 1e-12, `${a}`);
    const b = raicesReales(P(0, 4, 0, -5, 0, 1)).map((x) => x.valor);
    igual(JSON.stringify(b), JSON.stringify([-2, -1, 0, 1, 2]));
  });
});
