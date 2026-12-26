// Lo que un bloque necesita del adaptador, declarado aparte de `MotorExperimental` para que los
// módulos extraídos dependan del contrato y no de la clase (y no haya ciclo de importación).

import type { MarkdownPostProcessorContext, MarkdownRenderChild } from "obsidian";

import type { AjustesTransformaciones, PluginConAjustes } from "./ajustes";

/**
 * Qué bloque es este adaptador. Un solo valor en vez de una bandera por bloque: así los estados
 * imposibles no se pueden escribir y añadir un bloque es añadir un miembro.
 *
 *   • `graph`    → _graph: UNA función/curva (la 1ª ecuación del bloque).
 *   • `system`   → _system: varias ecuaciones a la vez, cada una con su color.
 *   • `derivate` → _derivate: como `graph`, pero el plano grafica la DERIVADA f'(x) de lo
 *                  escrito y el panel alterna operador/derivada (ver `process`).
 *   • `integral` → _integral: como `graph`, pero el plano grafica el INTEGRANDO f(x) y
 *                  SOMBREA ∫ₐᵇ f dx; el panel alterna operador/primitiva.
 *   • `limit`    → _limit: la función del límite, con el punto al que se acerca.
 *   • `sum`      → _sum: los términos de una suma o un producto y sus parciales.
 *   • `taylor`   → _taylor: una función y su polinomio de Taylor. Los tres reciben lo que pintan
 *                  de `analysis/calculo.ts`.
 *   • `trig`     → _trig: el círculo trigonométrico. Es el único que NO usa el motor de
 *                  curvas —ni `Camara`, ni `Escena`, ni proveedores—: su geometría es analítica
 *                  cerrada y la pinta su propio renderizador (ver `procesarTrig`).
 *   • `vector`   → _vector: notación vectorial. UNA TARJETA POR LÍNEA (no una fórmula por
 *                  bloque), y un plano SOLO si hay algo que dibujar. Tampoco usa el motor de
 *                  curvas: un vector es un segmento, no una curva que muestrear (ver
 *                  `procesarVector`).
 *   • `graph3d`  → _graph3d: superficies, curvas, puntos y vectores en el espacio (ver
 *                  `procesarEspacio`).
 *   • `geo`      → _geo: figuras planas rotuladas, medidas y con sus marcas (ver `procesarGeo`).
 *   • `complex`  → _complex: números complejos en su plano (ver `procesarComplejo`).
 *   • `matrix`   → _matrix: matrices, sistemas y transformaciones (ver `procesarMatriz`).
 *   • `sequence` → _sequence: términos, sumas parciales y límite de una sucesión (ver `procesarSucesion`).
 *   • `ode`      → _ode: ecuaciones diferenciales, sus curvas solución y su plano de fases (ver `procesarEdo`).
 *   • `contour`  → _contour: una función de dos variables con su mapa de color y sus curvas de nivel (ver `procesarContorno`).
 */
export type ModoBloque = "graph" | "system" | "derivate" | "integral" | "limit" | "sum" | "taylor" | "trig" | "vector" | "graph3d" | "geo" | "complex" | "matrix" | "sequence" | "algebra" | "algorithm" | "tensor" | "ode" | "contour";

/**
 * El adaptador visto por los módulos que montan un bloque. `MotorExperimental` es su
 * única implementación; se pasa `this` tal cual.
 */
export interface Motor {
  /** El plugin, para `app` (KaTeX, workspace) y para suscribirse a los ajustes. */
  readonly plugin: PluginConAjustes;
  readonly modo: ModoBloque;
  /** Preferencias VIVAS (no una foto): un cambio en la pestaña afecta al remontaje. */
  readonly obtenerAjustes: () => AjustesTransformaciones;
  /** Los tres rasgos derivados del modo que consulta el cuerpo del adaptador. */
  readonly sistema: boolean;
  readonly derivada: boolean;
  readonly integral: boolean;
  /** Ata el bloque montado a los cambios de ajustes (lo desmonta y lo rehace). */
  registrarRecarga(
    limpieza: MarkdownRenderChild,
    source: string,
    el: HTMLElement,
    ctx: MarkdownPostProcessorContext
  ): void;
}
