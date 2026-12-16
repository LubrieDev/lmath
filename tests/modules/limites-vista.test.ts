import { assert, aprox, describe, igual, test } from "../runner";
import { separarLimitesVista } from "../../src/engine/parsing/limitesVista";
import { separarParametros, sustituirParametros } from "../../src/engine/parsing/parametros";
import { dividirEcuaciones } from "../../src/engine/parsing/dividirEcuaciones";
import { construirObjeto } from "../../src/engine/parsing/construirObjeto";
import { Camara } from "../../src/engine/interaction/Camara";
import type { LimitesVista } from "../../src/engine/contracts";
import { cabecerasGraph, leerCabeceraGraph } from "../../src/host/cabeceraGraph";
import type { MarkdownPostProcessorContext } from "obsidian";

const LIMITES: LimitesVista = { domX: [-4, 4], domY: [-3, 2] };
function mismosLimites(a: LimitesVista, b: LimitesVista): void {
  for (const eje of ["domX", "domY"] as const) {
    igual(a[eje][0], b[eje][0], `${eje} mínimo`);
    igual(a[eje][1], b[eje][1], `${eje} máximo`);
  }
}

describe("_graph(...): límites en el encabezado", () => {
  test("el ejemplo acepta Y invertida y conserva la fórmula", () => {
    const source = "y=\\sin{x}\r\n";
    const entrada = separarLimitesVista(source, "_graph(-4,4:3,-2)");
    igual(entrada.error, null);
    igual(entrada.source, source);
    mismosLimites(entrada.limites!, { domX: [-4, 4], domY: [-2, 3] });
  });
  test("ambos pares son extremos, no instrucciones de invertir los ejes", () => {
    mismosLimites(separarLimitesVista("y=x", "_graph(4,-4:3,-2)").limites!,
      { domX: [-4, 4], domY: [-2, 3] });
  });
  test("acepta signos, espacios, decimales y notación científica", () => {
    mismosLimites(separarLimitesVista("y=x", "_graph ( -.5 , +2.5 : 2E+1, -1e2 )").limites!,
      { domX: [-0.5, 2.5], domY: [-100, 20] });
  });
  test("sin argumentos conserva el comportamiento anterior", () => {
    igual(separarLimitesVista("y=x", "_graph").limites, null);
    mismosLimites(separarLimitesVista("dom: -4,4:-3,2\ny=x", "_graph").limites!, LIMITES);
  });
  test("rechaza límites declarados en ambos lugares", () => {
    const entrada = separarLimitesVista("dom: -4,4:-3,2\ny=x", "_graph(-4,4:-3,2)");
    igual(entrada.error, "duplicada");
    igual(entrada.source, "y=x");
    igual(entrada.limites, null);
  });
  test("rechaza encabezados mal formados", () => {
    for (const sufijo of ["()", "(1,2)", "(1,2:3,4", "1,2:3,4)", "(1,2:3,4) extra", "((1,2:3,4))"])
      igual(separarLimitesVista("y=x", `_graph${sufijo}`).error, "formato", sufijo);
  });
  test("rechaza símbolos, infinitos, ancho cero e intervalos no representables", () => {
    for (const [texto, error] of [["pi,4:3,-2", "valores"], ["1e999,4:3,-2", "valores"],
      ["4,4:3,-2", "orden"], ["-4,4:3,3", "orden"], ["-1e308,1e308:0,1", "valores"]])
      igual(separarLimitesVista("y=x", `_graph(${texto})`).error, error);
  });
  test("los límites no se confunden con parámetros ni con restricciones de dominio", () => {
    const entrada = separarLimitesVista("A=2\ny=A*x {0 <= x <= 5}", "_graph(-1,1:-3,2)");
    const separado = separarParametros(entrada.source);
    igual(separado.parametros.length, 1);
    const objeto = construirObjeto(sustituirParametros(separado.source, separado.parametros, new Map([["A", 2]])), "cabecera");
    assert(objeto.tipo === "explicita", "conserva la función explícita");
    if (objeto.tipo === "explicita") { igual(objeto.f.eval(4), 8); assert(Number.isNaN(objeto.f.eval(6)), "conserva la restricción"); }
  });
  test("lee cercas de ambos tipos, listas y citas sin confundir el cuerpo", () => {
    const texto = "````text\n```_graph(9,10:9,10)\n````\n> [!note]\n> ~~~_graph(-4,4:3,-2)\n> y=x\n> ~~~\n- ```_graph\n  y=x\n  ```";
    igual(JSON.stringify(cabecerasGraph(texto)), JSON.stringify(["_graph(-4,4:3,-2)", "_graph"]));
  });
  test("sin sección no inventa límites; lee solo la sección indicada", () => {
    const el = {} as HTMLElement;
    igual(leerCabeceraGraph(el, { getSectionInfo: () => null } as unknown as MarkdownPostProcessorContext), null);
    const ctx = { getSectionInfo: () => ({ text: "# Título\n\n~~~_graph(-4,4:3,-2)\ny=x\n~~~", lineStart: 2, lineEnd: 4 }) } as unknown as MarkdownPostProcessorContext;
    igual(leerCabeceraGraph(el, ctx), "_graph(-4,4:3,-2)");
  });
  test("cada gráfica de un callout toma su propio encabezado", () => {
    const texto = "> ~~~_graph(1,2:3,4)\n> y=x\n> ~~~\n> ~~~_graph(5,6:7,8)\n> y=x\n> ~~~";
    const raiz = { parentElement: null, querySelectorAll: () => [a, b] };
    const a = { parentElement: raiz } as unknown as HTMLElement;
    const b = { parentElement: raiz } as unknown as HTMLElement;
    const ctx = { getSectionInfo: () => ({ text: texto, lineStart: 0, lineEnd: 5 }) } as unknown as MarkdownPostProcessorContext;
    igual(leerCabeceraGraph(a, ctx), "_graph(1,2:3,4)");
    igual(leerCabeceraGraph(b, ctx), "_graph(5,6:7,8)");
  });
});

describe("dom: lectura de los límites de vista", () => {
  test("la directiva funciona antes o después de la función", () => {
    for (const source of ["y=sin(x)\ndom: -4,4:-3,2", "dom: -4,4:-3,2\ny=sin(x)"]) {
      const entrada = separarLimitesVista(source);
      igual(entrada.error, null);
      igual(entrada.source, "y=sin(x)");
      assert(entrada.limites !== null, "se leyeron los cuatro límites");
      mismosLimites(entrada.limites!, LIMITES);
    }
  });
  test("tolera espacios, sangría, líneas vacías y CRLF", () => {
    const entrada = separarLimitesVista("\r\n\tdom : -4 , 4 : -3, 2  \r\ny=x\r\n");
    igual(entrada.error, null);
    mismosLimites(entrada.limites!, LIMITES);
    igual(entrada.source, "\ny=x\n");
  });
  test("sin directiva conserva exactamente el contenido", () => {
    const source = "A=2\r\ny=A*x\r\n";
    const entrada = separarLimitesVista(source);
    igual(entrada.source, source);
    igual(entrada.limites, null);
    igual(entrada.error, null);
  });
  test("solo reconoce dom: al principio de una línea independiente", () => {
    for (const source of ["y=x dom: -4,4:-3,2", "random: -4,4:-3,2", "y=dom(x,1)"]) {
      igual(separarLimitesVista(source).source, source);
      igual(separarLimitesVista(source).limites, null);
    }
  });
  test("acepta decimales y notación científica con signos", () => {
    const entrada = separarLimitesVista("dom: -.5,+2.5:-1e2,2E+1");
    igual(entrada.error, null);
    mismosLimites(entrada.limites!, { domX: [-0.5, 2.5], domY: [-100, 20] });
  });
  test("exige dos rangos y cuatro valores", () => {
    for (const texto of ["", "-4,4", "-4,4,-3,2", "-4,4:-3,2:0,1", "-4,4,5:-3,2"])
      igual(separarLimitesVista(`dom: ${texto}`).error, "formato", texto);
  });
  test("rechaza valores vacíos, no numéricos o no finitos", () => {
    for (const valor of ["", "NaN", "Infinity", "-Infinity", "1e999", "pi", "A", "0x10", "2+3"])
      igual(separarLimitesVista(`dom: ${valor},4:-3,2`).error, "valores", valor);
  });
  test("rechaza intervalos invertidos o de ancho cero en cualquiera de los ejes", () => {
    for (const texto of ["4,-4:-3,2", "4,4:-3,2", "-4,4:2,-3", "-4,4:2,2"])
      igual(separarLimitesVista(`dom: ${texto}`).error, "orden", texto);
  });
  test("no entrega intervalos que desbordan o carecen de centro representable", () => {
    for (const texto of ["-1e308,1e308:0,1", "1e308,1.1e308:0,1", "0,5e-324:0,1"])
      igual(separarLimitesVista(`dom: ${texto}`).error, "valores", texto);
  });
  test("dos directivas se denuncian aunque sean iguales o una esté mal escrita", () => {
    for (const segunda of ["dom: -4,4:-3,2", "dom: error"]) {
      const entrada = separarLimitesVista(`dom: -4,4:-3,2\ny=x\n${segunda}`);
      igual(entrada.error, "duplicada");
      igual(entrada.limites, null);
      igual(entrada.source, "y=x");
    }
  });
  test("una directiva inválida también queda fuera de la fórmula", () => {
    const entrada = separarLimitesVista("dom: 4,-4:-3,2\ny=x");
    igual(entrada.error, "orden");
    igual(entrada.source, "y=x");
    igual(entrada.limites, null);
  });
  test("convive con parámetros y restricciones sin alterar el dominio matemático", () => {
    const entrada = separarLimitesVista("A=2\ndom: -1,1:-3,2\ny=A*x {0 <= x <= 5}");
    const separado = separarParametros(entrada.source);
    igual(separado.parametros.length, 1);
    const ecuaciones = dividirEcuaciones(separado.source);
    igual(ecuaciones.length, 1);
    assert(!ecuaciones[0].includes("dom:"), "la directiva no llega al panel ni al motor");
    const valores = new Map([["A", 2]]);
    const objeto = construirObjeto(sustituirParametros(ecuaciones[0], separado.parametros, valores), "vista");
    assert(objeto.tipo === "explicita", "la función conserva su clasificación");
    if (objeto.tipo !== "explicita") return;
    igual(objeto.f.eval(4), 8, "fuera de la vista aún existe la función");
    assert(Number.isNaN(objeto.f.eval(6)), "la restricción de la función sí recorta su dominio");
  });
});

function conCamara(fn: (c: Camara, terminar: () => void, rueda: () => void) => void, escalaUniforme = false): void {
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
    removeEventListener() {},
  } as unknown as HTMLCanvasElement;
  const camara = new Camara(canvas, 261, { onViewport() {}, onCursor() {} }, { escalaUniforme });
  const terminar = () => {
    for (let i = 0; i < 200 && frames.size; i++) {
      const lote = [...frames.values()]; frames.clear(); tiempo += 50;
      for (const cb of lote) cb(tiempo);
    }
    igual(frames.size, 0, "la animación llega a su destino y termina");
  };
  try {
    fn(camara, terminar, () => eventos.wheel({ deltaY: -1, offsetX: 120, offsetY: 80, preventDefault() {} }));
  } finally {
    camara.destruir();
    g.window = anterior;
  }
}

describe("dom: cámara y regreso a la vista escrita", () => {
  test("en π, dom conserva todos los límites y cuadros 1:1 al montar, redimensionar y restaurar", () => conCamara((c, terminar, rueda) => {
    c.fijarLimitesBase(LIMITES);
    const proporcion = () => {
      const v = c.viewport();
      const escalaX = (v.domX[1] - v.domX[0]) / v.anchoPx;
      const escalaY = (v.domY[1] - v.domY[0]) / v.altoPx;
      aprox(escalaX / escalaY, 1, 1e-10, "misma escala en píxeles");
    };
    for (const [w, h] of [[768, 261], [320, 600], [768, 261]]) {
      c.redimensionar(w, h, 2);
      proporcion();
      const v = c.viewport();
      for (const eje of ["domX", "domY"] as const) {
        assert(v[eje][0] <= LIMITES[eje][0] && v[eje][1] >= LIMITES[eje][1], "incluye lo escrito");
      }
    }
    const base = c.viewport();
    rueda(); c.panear(3, 5); proporcion();
    c.zoomCentrado(true); terminar(); proporcion();
    c.redimensionar(500, 300); proporcion();
    c.volverAVistaBase(); terminar(); proporcion();
    c.redimensionar(768, 261); proporcion();
    mismosLimites(c.viewport(), base);
  }, true));
  test("respeta los cuatro límites desde el primer dimensionado", () => conCamara((c) => {
    c.fijarLimitesBase(LIMITES);
    c.redimensionar(768, 261, 2);
    mismosLimites(c.viewport(), LIMITES);
    igual(c.viewport().dpr, 2);
  }));
  test("resize y cambio de dpr conservan la vista explorada", () => conCamara((c, terminar) => {
    c.fijarLimitesBase(LIMITES);
    c.zoomCentrado(true); terminar();
    c.panear(20, -4);
    const antes = c.viewport();
    c.redimensionar(320, 262, 3);
    mismosLimites(c.viewport(), antes);
    igual(c.viewport().anchoPx, 320);
    igual(c.viewport().altoPx, 262);
  }));
  test("la rueda y el paneo permiten explorar fuera del encuadre inicial", () => conCamara((c, _terminar, rueda) => {
    c.fijarLimitesBase(LIMITES);
    c.redimensionar(768);
    rueda();
    assert(c.viewport().domX[1] - c.viewport().domX[0] < 8, "la rueda acerca");
    c.panear(20, 10);
    assert(c.viewport().domX[0] > 4 && c.viewport().domY[0] > 2, "no hay un bloqueo de navegación");
  }));
  test("inicio vuelve exactamente a rangos descentrados tras zoom, pan y resize", () => conCamara((c, terminar) => {
    const limites: LimitesVista = { domX: [8, 12], domY: [-5, -1] };
    c.fijarLimitesBase(limites);
    c.redimensionar(768);
    c.zoomCentrado(false); terminar();
    c.panear(17, -9);
    c.redimensionar(320, 200, 2);
    c.volverAVistaBase(); terminar();
    mismosLimites(c.viewport(), limites);
  }));
  test("restaurarVista recupera ambos ejes y copia los límites recibidos", () => conCamara((c) => {
    const x: [number, number] = [-4, 4], y: [number, number] = [-3, 2];
    c.fijarLimitesBase({ domX: x, domY: y });
    x[0] = 100; y[1] = 200;
    c.panear(3, 8);
    c.restaurarVista();
    mismosLimites(c.viewport(), LIMITES);
  }));
  test("sin dom: se conserva el autoencuadre con celdas cuadradas", () => conCamara((c, terminar) => {
    c.fijarEncuadreBase(2);
    c.redimensionar(600, 300);
    mismosLimites(c.viewport(), { domX: [-4, 4], domY: [-2, 2] });
    c.zoomCentrado(true); terminar(); c.panear(6, 3);
    c.volverAVistaBase(); terminar();
    mismosLimites(c.viewport(), { domX: [-4, 4], domY: [-2, 2] });
    c.redimensionar(300, 300);
    aprox(c.viewport().domX[1], 2, 1e-12);
  }));
  test("fijar nuevos límites cancela una animación anterior", () => conCamara((c, terminar) => {
    c.zoomCentrado(false);
    c.fijarLimitesBase(LIMITES);
    terminar();
    mismosLimites(c.viewport(), LIMITES);
  }));
});
