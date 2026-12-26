// ─────────────────────────────────────────────
// tests · Carril / crosshair: el READOUT frente a la GEOMETRÍA en un hueco
// ─────────────────────────────────────────────
//
// Defecto (2.0.2): en carril, la `y` que se ESCRIBE salía de la GEOMETRÍA (`railY`, que el
// trazador rellena —0/x se dibuja como la recta y=0 con el hueco tapado—), así que en x=0
// para `0/x` el readout decía `y = 0` cuando f(0) NO está definida.
//
// La separación que queda fijada aquí:
//   • El MARCADOR se pega a la geometría (railY): si no, al cruzar un hueco el punto
//     perdería la curva. En `0/x`, railY=0 en x=0 y el marcador se queda en la recta.
//   • El READOUT es la EVALUACIÓN PUNTUAL (`lecturaEnCurva` = lectorY en las explícitas):
//     `null` → se rotula «y = indefinido (undefined)», pero el marcador NO se apaga.
//
// Se carga desde `tests/motor.test.ts`.

import { describe, test, assert, igual } from "../runner";
import { construirObjetosEscena } from "../../src/engine/app/composicion";
import { separarParametros, sustituirParametros } from "../../src/engine/parsing/parametros";
import { Escena } from "../../src/engine/scene/Escena";
import { Overlay } from "../../src/engine/rendering/overlay/Overlay";
import { RendererCanvas2D } from "../../src/engine/rendering/RendererCanvas2D";
import { Crosshair } from "../../src/engine/rendering/Crosshair";
import { crearViewport } from "../../src/engine/scene/viewport-utils";
import { fijarIdioma, IDIOMA_POR_DEFECTO } from "../../src/i18n";

/** Objeto de escena de una ecuación suelta (el camino del bloque), con sustitución de
 *  parámetros primero para poder declarar `A = 0` / `A = 1`. */
function escenaDe(src: string): ReturnType<typeof construirObjetosEscena>[0] {
  return construirObjetosEscena(src)[0];
}
function conParametro(A: number, expr: string) {
  const { parametros } = separarParametros(`A = ${A}`);
  return escenaDe(`y = ${sustituirParametros(expr, parametros)}`);
}

// ════════════════════════════════════════════════
// La FUENTE del readout: la evaluación puntual en x=0 de cada caso del defecto.
// ════════════════════════════════════════════════
describe("carril-readout · la y que se ESCRIBE es la evaluación puntual (f(0))", () => {
  test("huecos de 0/x y equivalentes: f(0) = null (no definida), aunque el trazado rellene", () => {
    const casos: Array<[string, () => ReturnType<typeof escenaDe>]> = [
      ["0/x", () => escenaDe("y=0/x")],
      ["0x^(-1)", () => escenaDe("y=0x^(-1)")],
      ["Ax^ceil(A-1) con A=0", () => conParametro(0, "Ax^ceil(A-1)")],
      ["Ax^floor(A-1) con A=0", () => conParametro(0, "Ax^floor(A-1)")],
    ];
    for (const [nombre, hacer] of casos) {
      const o = hacer();
      assert(o.lectorY !== undefined, `${nombre}: debe tener lector exacto`);
      if (!o.lectorY) continue;
      igual(o.lectorY(0), null, `${nombre}: f(0) no está definida:`);
      igual(o.lectorY(1), 0, `${nombre}: f(1)=0 (la recta y=0 fuera del hueco):`);
    }
    // 1/x es OTRA familia (coeficiente 1): también tiene hueco en 0, pero f(1)=1.
    const uno = escenaDe("y=1/x").lectorY;
    igual(uno!(0), null, "1/x: f(0) no está definida:");
    igual(uno!(1), 1, "1/x: f(1)=1 (no es 0/x):");
  });

  test("0*x^0 NO es un hueco como 0/x (se preserva la semántica 0^0)", () => {
    // 0·x⁰: para x≠0 es 0, pero en x=0 entra el 0⁰, que el motor trata como no definido
    // (igual que x^0). El readout decirlo y no inventar un número es lo honesto; NO se
    // fuerza a portarse como 0/x ni se le cuelga un «0» falso.
    const o = escenaDe("y=0*x^0");
    assert(o.lectorY !== undefined, "0*x^0: tiene lector");
    if (!o.lectorY) return;
    igual(o.lectorY(2), 0, "f(2)=0*1=0:");
    igual(o.lectorY(0), null, "en x=0 no se inventa un número (0⁰ no definido por el motor):");
  });

  test("x^2 sí es un número en x=0: el readout enseña 0, no «indefinido»", () => {
    const o = escenaDe("y=x^2");
    igual(o.lectorY!(0), 0, "f(0)=0:");
    igual(o.lectorY!(1), 1, "f(1)=1:");
  });

  test("Ax^(A-1) con A=1: la curva es y=1 donde está definida", () => {
    // A=1 → 1·x⁰. Para x≠0 vale 1 (la línea y=1). En x=0 el motor trata x⁰=0⁰ como no
    // definido, así que el readout dirá que no está definido AHÍ, sin inventar la y.
    const o = conParametro(1, "Ax^(A-1)");
    const l = o.lectorY;
    assert(l !== undefined, "A=1: tiene lector");
    if (!l) return;
    igual(l(2), 1, "f(2)=1·2⁰=1:");
    igual(l(0), null, "en x=0, 1·0⁰: el motor no define 0⁰:");
  });
});

// ════════════════════════════════════════════════
// El RENDERING del readout: la palabra del idioma + el marcador NO se apaga.
// ════════════════════════════════════════════════
// Contexto mínimo que grabadora: Crosshair.dibujar solo usa estos métodos/atributos.
function ctxGrabadora() {
  const calls: string[] = [];
  const fn = () => { calls.push("fn"); };
  const ctx = {
    save: fn, restore: fn, beginPath: fn, moveTo: fn, lineTo: fn, stroke: fn,
    fill: fn, fillText: (text: string) => { calls.push(`text:${text}`); },
    arc: () => { calls.push("arc"); },
    setLineDash: fn, setCssStyles: fn,
  };
  // Propiedades que Crosshair escribe directamente.
  Object.assign(ctx, {
    lineCap: "butt", lineWidth: 1, strokeStyle: "#000", fillStyle: "#000",
    textAlign: "left" as CanvasTextAlign, textBaseline: "top" as CanvasTextBaseline,
    font: "11px monospace",
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

describe("carril-readout · Crosshair dibuja «y = indefinido» sin apagar el marcador", () => {
  // Viewport isótropo centrado en el origen; worldX = 0 exactamente en mitad.
  const vp = crearViewport([-5, 5], [-5, 5], 200, 200, 1); // aMundoX(100)=0, aPantallaY(0)=100

  test("valor=null con marcador finito (carril en 0/x): rotula indefinido y SÍ dibuja el punto", () => {
    for (const [id, palabra] of [["es", "indefinido"], ["en", "undefined"]] as const) {
      fijarIdioma(id);
      const { ctx, calls } = ctxGrabadora();
      const ch = new Crosshair(ctx);
      ch.dibujar(vp, 100, undefined, true, 0, true, null); // marcador en py=y=0, readout null
      assert(calls.some((c) => c === `text:y = ${palabra}`),
        `(${id}) el readout dice «y = ${palabra}» (dijo: ${calls.filter((c) => c.startsWith("text:")).join(" | ")})`);
      assert(calls.includes("arc"), `(${id}) el marcador SÍ se dibuja (no se apaga el punto)`);
      assert(!calls.some((c) => c === "text:y = 0"), `(${id}) NO enseña «y = 0» inventado`);
    }
    fijarIdioma(IDIOMA_POR_DEFECTO);
  });

  test("valor=null + marcador null (modo libre sobre un hueco): NO se dibuja nada (comportamiento previo intacto)", () => {
    const { ctx, calls } = ctxGrabadora();
    const ch = new Crosshair(ctx);
    ch.dibujar(vp, 100, undefined, false, null, true, null); // ni marcador ni readout
    igual(calls.length, 0, "early return: ni texto ni punto");
  });

  test("valor numérico (x^2): el readout enseña el número, no la palabra", () => {
    const { ctx, calls } = ctxGrabadora();
    const ch = new Crosshair(ctx);
    ch.dibujar(vp, 100, undefined, true, 0, true, 0); // railY=0 y evaluación f(0)=0
    assert(calls.some((c) => c === "text:y = 0"), "enseña «y = 0» (el cero es un número, no un hueco)");
  });
});

// ════════════════════════════════════════════════
// El CABLEADO en Escena.pintar: separa el marcador (railY) del readout (lecturaEnCurva).
// ════════════════════════════════════════════════
class OverlayMudo extends Overlay {
  constructor() { super(null as unknown as CanvasRenderingContext2D); }
  dibujar(): void {}
}
class RendererMudo extends RendererCanvas2D {
  constructor() { super(null as unknown as CanvasRenderingContext2D); }
  dibujar(): void {}
  dibujarAsintotas(): void {}
  dibujarPuntosNotables(): void {}
  dibujarPuntosSueltos(): void {}
  dibujarIntersecciones(): void {}
}
class CrosshairCapturador extends Crosshair {
  ultima?: { y: number | null; yEvaluada?: boolean; valor?: number | null; anclado: boolean };
  constructor() { super(null as unknown as CanvasRenderingContext2D); }
  dibujar(_vp: Viewport, _px: number, _item: unknown, anclado: boolean, y: number | null, yEvaluada?: boolean, valor?: number | null): void {
    this.ultima = { y, yEvaluada, valor, anclado };
  }
}
import type { Viewport } from "../../src/engine/contracts";

describe("carril-readout · Escena.pintar entrega al crosshair marcador y readout SEPARADOS", () => {
  const montar = (src: string) => new Escena(
    construirObjetosEscena(src), new OverlayMudo(), new RendererMudo(), new CrosshairCapturador()
  );

  test("en carril sobre 0/x en x=0: marcador=0 (railY) y readout=null (f(0) no definida)", () => {
    const escena = montar("y=0/x");
    const vp = crearViewport([-5, 5], [-5, 5], 200, 200, 1);
    escena.actualizar(vp, "final");
    const capturador = (escena as unknown as { crosshair: CrosshairCapturador }).crosshair;
    // Modo carril: el host pasa railY (0 en la recta que traza la geometría) en `yMundo`
    // y el crosshair va en el píxel del centro = worldX 0.
    escena.pintar(vp, 100, true, 0);
    const u = capturador.ultima;
    assert(u !== undefined, "el crosshair fue llamado");
    if (!u) return;
    igual(u.anclado, true, "anclado (carril)");
    igual(u.y, 0, "el marcador se queda SOBRE la recta (railY=0: no pierde la curva)");
    igual(u.valor, null, "el readout es f(0)=null → «indefinido» (NO 0)");
    igual(u.yEvaluada, true, "el readout vino de la evaluación explícita");
  });

  test("en carril sobre x^2 en x=0: marcador=0 y readout=0 (sí definida)", () => {
    const escena = montar("y=x^2");
    const vp = crearViewport([-5, 5], [-5, 5], 200, 200, 1);
    escena.actualizar(vp, "final");
    const capturador = (escena as unknown as { crosshair: CrosshairCapturador }).crosshair;
    escena.pintar(vp, 100, true, 0);
    const u = capturador.ultima;
    assert(u !== undefined, "el crosshair fue llamado");
    if (!u) return;
    igual(u.y, 0, "marcador en la curva");
    igual(u.valor, 0, "f(0)=0: readout numérico '0', no 'indefinido'");
  });
});
