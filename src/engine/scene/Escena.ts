// Orquestador: conecta los proveedores de geometría con las capas de dibujo y separa CALCULAR
// de PINTAR, para que mover el ratón no vuelva a muestrear la función:
//
//   • actualizar(viewport) → COSTOSO: pide la `Geometria` a cada proveedor y la cachea. Solo
//     cuando cambia el viewport (pan/zoom/resize).
//   • pintar(viewport, cursor) → BARATO: dibuja la geometría ya cacheada + overlay + crosshair.

import type { Geometria, ProveedorGeometria, Estilo, Viewport, Tolerancia, Punto, Rama } from "../contracts";
import type { RendererCanvas2D, ItemDibujo, ZonaTrazada } from "../rendering/RendererCanvas2D";
import type { Crosshair } from "../rendering/Crosshair";
import {
  yEnRamas, avanzarPorArco, recortarRamasPorPendiente, PENDIENTE_CORTE_CARRIL, podarVerticesDePolo,
  existeRamaVecina, curvaConBlowupVertical, distanciaARamas,
} from "../analysis/lecturaRama";
import { interseccionesDeGeometrias, MAX_PUNTOS } from "../analysis/interseccionesRamas";
import { recortarRegion } from "../analysis/areaBajoRama";
import { colorCurva } from "../rendering/paleta";
import { semiYAutoencuadre, semiYAcotado } from "./autoencuadre";
import { aMundoX, aPantallaX, aPantallaY } from "./viewport-utils";
import type { LectorOrdenada } from "../../math/ordenada";
import type { Marca } from "./marcas";
import { pasaPor, tocaRegion, trocearRegion, type Predicado } from "./region";

export interface ObjetoEscena {
  readonly proveedor: ProveedorGeometria;
  readonly estilo: Estilo;
  /**
   * Lector EXACTO de la ordenada, cuando la curva admite uno (`mate/ordenada.lectorExacto`).
   * Lo pone quien construye la escena, porque es quien tiene el objeto matemático; la escena
   * solo elige entre él y la polilínea.
   *
   * La polilínea es para VISUALIZAR y deja de ser fuente de verdad en cuanto se puede evaluar la
   * expresión: interpolar entre vértices hacía que la y cambiara con el zoom. Sin fijar
   * —implícitas, paramétricas y polares— se lee la rama, que ahí es la única fuente.
   */
  readonly lectorY?: LectorOrdenada;
  /** La línea del bloque de la que sale; una desigualdad pone varias fronteras. */
  readonly linea?: number;
}

/** Lo que hay debajo de las curvas: la rejilla con sus ejes, o la recta numérica. */
export interface FondoPlano { dibujar(vp: Viewport): void }

/** Las zonas de un bloque con desigualdades. La solución es la parte común a todas. */
export interface RegionesEscena {
  readonly zonas: readonly { readonly cumple: Predicado; readonly rol: number }[];
  /** Lo que se anula en cada frontera que no pertenece a la solución. */
  readonly estrictas: readonly ((x: number, y: number) => number)[];
}

/** Más cerca que esto, en píxeles, un cruce y un punto suelto son el mismo punto. */
const MISMO_PUNTO_PX = 0.6;

/**
 * Los cruces hallados sobre las ramas, corregidos con lo que ninguna rama sabe: donde una curva tiene
 * un hueco no hay cruce, y un punto aislado que cae sobre otra curva sí lo es.
 */
function crucesConSueltos(cruces: readonly Punto[], geometrias: readonly Geometria[], vp: Viewport): readonly Punto[] {
  const sueltos = geometrias.flatMap((g, i) => (g.puntosSueltos ?? []).map((s) => ({ ...s, i })));
  if (sueltos.length === 0) return cruces;
  const lejos = (p: Punto, q: Punto): number => Math.hypot(aPantallaX(vp, p.x) - aPantallaX(vp, q.x), aPantallaY(vp, p.y) - aPantallaY(vp, q.y));
  const huecos = sueltos.filter((s) => s.hueco), aislados = sueltos.filter((s) => !s.hueco);
  const quedan = cruces.filter((c) => !huecos.some((h) => lejos(c, h.punto) <= MISMO_PUNTO_PX));
  for (const { punto, i } of aislados) {
    const enOtra = geometrias.some((g, j) => j !== i && !huecos.some((h) => h.i === j && lejos(punto, h.punto) <= MISMO_PUNTO_PX) &&
      (distanciaARamas(g.ramas, aPantallaX(vp, punto.x), aPantallaY(vp, punto.y), vp) <= MISMO_PUNTO_PX / 2 ||
        aislados.some((a) => a.i === j && lejos(punto, a.punto) <= MISMO_PUNTO_PX)));
    if (enOtra && !quedan.some((c) => lejos(c, punto) <= MISMO_PUNTO_PX)) quedan.push(punto);
  }
  return quedan;
}

const CELDA_PX = { final: 8, interactiva: 16 } as const;
const OPACIDAD_ZONA = { sola: 0.2, varias: 0.09, comun: 0.16 } as const;

export class Escena {
  // Geometría calculada en el último `actualizar`, reutilizada por `pintar`.
  private items: ItemDibujo[] = [];
  // Intersecciones del SISTEMA (cruces entre ramas de objetos distintos), en
  // MUNDO. Se recalculan solo en pasada "final" (ver actualizar).
  private puntosCruce: readonly Punto[] = [];
  // true si la última pasada final ALCANZÓ el cap de intersecciones: hay más de
  // las enumerables y el subconjunto sería sesgado → no se pintan (fallar limpio).
  private cruceSaturado = false;
  // true si en la última pasada final DOS curvas coinciden en un tramo (solución
  // continua): infinitas soluciones, cualitativamente distinto de la saturación.
  private cruceSolapa = false;
  // Índice del objeto que SIGUEN el crosshair y el carril (selección de línea). El
  // número de objetos es fijo (los del constructor), así que sobrevive a `actualizar`.
  private seleccion = 0;
  // ¿Se le ha visto ALGUNA VEZ a este objeto una asíntota vertical FORMAL (declarada por el
  // trazador)? Latch MONÓTONO: tener polos es una propiedad de la FUNCIÓN, no del encuadre; sin él,
  // un zoom-in que dejara el polo fuera apagaba el modo carril de inercia y el punto acababa
  // cabalgando el polo. Solo las pasadas FINALES exponen asíntotas, así que solo ellas lo encienden.
  private asintotasFormalesPorObjeto: boolean[] = [];
  // Presencia EFECTIVA de asíntota vertical por objeto = formal (latcheada) OR blow-up de borde de
  // dominio. El blow-up se deriva de la geometría y se refresca en pasada FINAL: es una heurística
  // (extremo interior, off-screen y casi vertical) que sobre geometría interactiva muy ampliada
  // confundiría una TANGENTE vertical (x³+y³=9 en ∛9) con una asíntota.
  private asintotasVertPorObjeto: boolean[] = [];

  // Tramos sombreados por objeto: el de la integral definida en _integral y los de `area:` en
  // _graph. El sombreado se recorta de cada curva en `actualizar` y se cachea aquí.
  private readonly integrales = new Map<number, { a: number; b: number }>();
  private regionIntegral: Float64Array[] = [];

  // ¿Se PINTAN los marcadores de puntos notables (raíces, vértices, cortes Y) y las
  // intersecciones del sistema? Preferencia del usuario (host), puramente de RENDER: la
  // geometría se sigue calculando igual —el ⓘ y los tests la leen— y el crosshair/carril,
  // que no son marcadores sino lectura interactiva, no se ven afectados.
  private notablesVisibles = true;

  private marcas: readonly Marca[] = [];
  private regiones: RegionesEscena | null = null;
  private zonas: readonly ZonaTrazada[] = [];
  private crucesHuecos: readonly Punto[] = [];

  constructor(
    private readonly objetos: readonly ObjetoEscena[],
    private readonly overlay: FondoPlano,
    private readonly renderer: RendererCanvas2D,
    private readonly crosshair: Crosshair,
    /** Con `false`, los cortes entre las curvas ni se buscan ni se marcan. */
    private readonly buscarCruces = true
  ) {}

  fijarMarcas(marcas: readonly Marca[]): void {
    this.marcas = marcas;
  }

  fijarRegiones(regiones: RegionesEscena | null): void {
    this.regiones = regiones;
  }

  private enSolucion: Predicado = (x, y) => this.regiones!.zonas.every(({ cumple }) => cumple(x, y));

  private trocearZonas(viewport: Viewport, pasada: "interactiva" | "final"): readonly ZonaTrazada[] {
    if (!this.regiones) return [];
    const { zonas } = this.regiones, niveles = pasada === "final" ? 2 : 1;
    const trocear = (cumple: Predicado) => trocearRegion(cumple, viewport, CELDA_PX[pasada], niveles);
    if (zonas.length === 1) return [{ trozos: trocear(zonas[0].cumple), rol: zonas[0].rol, opacidad: OPACIDAD_ZONA.sola }];
    return [
      ...zonas.map(({ cumple, rol }) => ({ trozos: trocear(cumple), rol, opacidad: OPACIDAD_ZONA.varias / Math.max(1, zonas.length - 1) })),
      { trozos: trocear(this.enSolucion), rol: null, opacidad: OPACIDAD_ZONA.comun },
    ];
  }

  /** De los cortes entre curvas solo son vértices los que tocan la solución. */
  private separarVertices(viewport: Viewport): void {
    if (!this.regiones) return;
    const { estrictas } = this.regiones;
    const vertices = this.puntosCruce.filter((p) => tocaRegion(this.enSolucion, p.x, p.y, viewport));
    const hueco = (p: Punto) => estrictas.some((d) => pasaPor(d, p.x, p.y, viewport));
    this.crucesHuecos = vertices.filter(hueco);
    this.puntosCruce = vertices.filter((p) => !hueco(p));
  }

  /**
   * Marca esta escena como bloque de INTEGRAL DEFINIDA sobre [a,b]: el sombreado se recorta del
   * integrando (primer objeto) en cada `actualizar`.
   */
  fijarIntegral(a: number, b: number, objeto = 0): void {
    this.integrales.set(objeto, { a, b });
  }

  /**
   * Muestra u oculta los MARCADORES de puntos notables e intersecciones (preferencia del
   * plugin). Solo afecta al pintado: no se recorta nada de la geometría, así que el ⓘ
   * sigue describiendo la curva entera y el carril/crosshair siguen funcionando.
   */
  mostrarNotables(visibles: boolean): void {
    this.notablesVisibles = visibles;
  }

  /** Región de integral cacheada (polilíneas recortadas a [a,b]); para el render y tests. */
  regionesIntegral(): readonly Float64Array[] {
    return this.regionIntegral;
  }

  /**
   * Semirrango vertical al que la vista debería acercarse para encuadrar la geometría YA
   * calculada (o `null` si no procede). Criterio y guardas en `autoencuadre.ts`; aquí solo
   * se reúnen las ramas de TODOS los objetos —en un sistema, una sola curva ilimitada basta
   * para que no se encuadre nada— y se PODAN los vértices sintéticos de polo, que viven
   * fuera de la vista a propósito y romperían la contención de cualquier función con asíntota.
   */
  encuadreAutomatico(viewport: Viewport): number | null {
    const ramas = this.items.flatMap((it) => podarVerticesDePolo(it.geometria.ramas, viewport));
    return semiYAutoencuadre(ramas, viewport);
  }

  /**
   * Semirrango vertical para encuadrar una curva ACOTADA que se SALE de la vista por defecto
   * (astroide, círculo grande), o `null` si no procede (ilimitada, o cabe en la vista base).
   * La geometría debe estar YA trazada en el SONDEO (`vpSondeo`, una vista grande): ver
   * `semiYAcotado`. Complementa a `encuadreAutomatico`, que solo ACERCA curvas pequeñas.
   */
  encuadreAcotado(vpSondeo: Viewport, semiYDefecto: number): number | null {
    const ramas = this.items.flatMap((it) => podarVerticesDePolo(it.geometria.ramas, vpSondeo));
    return semiYAcotado(ramas, vpSondeo, semiYDefecto);
  }

  /**
   * COSTOSO: recomputa la geometría de cada objeto para el viewport y la cachea. `pasada`:
   * "interactiva" = ligera durante un gesto; "final" = máxima calidad al asentarse.
   */
  actualizar(viewport: Viewport, pasada: "interactiva" | "final" = "final"): void {
    const tolerancia: Tolerancia = { desviacionMaxPx: 0.5, pasoMaxPx: 2, pasada };
    this.items = this.objetos.map((o) => ({
      geometria: o.proveedor.geometria(viewport, tolerancia),
      estilo: o.estilo,
    }));
    this.zonas = this.trocearZonas(viewport, pasada);
    // Sombreado de la integral: recorta cada curva a su franja [a,b].
    // Barato y recomputado en ambas pasadas (sigue a la curva mientras se re-traza).
    if (this.integrales.size > 0) {
      this.regionIntegral = [...this.integrales].flatMap(([i, { a, b }]) => this.items[i] ? recortarRegion(this.items[i].geometria.ramas, a, b) : []);
    }
    // Solo la pasada final expone asíntotas. Las FORMALES se acumulan en un latch monótono (una vez
    // vistas, la función las tiene aunque el zoom actual no las muestre); el blow-up de borde de
    // dominio se re-evalúa en cada final. Ver los campos.
    if (pasada === "final") {
      this.asintotasVertPorObjeto = this.items.map((it, i) => {
        if (it.geometria.asintotas.some((a) => a.tipo === "vertical")) this.asintotasFormalesPorObjeto[i] = true;
        return this.asintotasFormalesPorObjeto[i] === true ||
          curvaConBlowupVertical(it.geometria.ramas, viewport);
      });
    }
    // Intersecciones del sistema: propiedad del CONJUNTO (par de objetos), por eso
    // viven aquí y no en un proveedor (que es por-objeto). Solo en pasada final,
    // como los demás extras; durante el gesto se conservan las últimas (son puntos
    // de MUNDO → siguen siendo correctos mientras la cámara se mueve).
    if (this.buscarCruces && this.objetos.length >= 2 && pasada === "final") {
      const epsMundo = ((viewport.domX[1] - viewport.domX[0]) / viewport.anchoPx) * 3;
      // Región = la vista con un pequeño margen (no perder cruces justo en el borde);
      // el recorte a región acota los segmentos de polo y mantiene la rejilla sana.
      const region = {
        x0: viewport.domX[0] - epsMundo, x1: viewport.domX[1] + epsMundo,
        y0: viewport.domY[0] - epsMundo, y1: viewport.domY[1] + epsMundo,
      };
      const estado = { solapa: false };
      const crudos = crucesConSueltos(interseccionesDeGeometrias(
        this.items.map((it) => it.geometria), epsMundo, undefined, region, estado
      ), this.items.map((it) => it.geometria), viewport);
      this.cruceSolapa = estado.solapa;
      // Cap alcanzado = enumeración incompleta y sesgada por el orden de barrido:
      // mejor no pintar un subconjunto engañoso (el panel ⓘ avisa de la saturación).
      this.cruceSaturado = crudos.length >= MAX_PUNTOS;
      this.puntosCruce = this.cruceSaturado ? [] : crudos.filter((p) =>
        p.x >= viewport.domX[0] && p.x <= viewport.domX[1] &&
        p.y >= viewport.domY[0] && p.y <= viewport.domY[1]);
      this.separarVertices(viewport);
    }
  }

  /**
   * BARATO: dibuja overlay + asíntotas + ramas + puntos notables + crosshair, todo
   * sobre la geometría YA cacheada. `anclado` marca el crosshair en modo carril.
   */
  pintar(
    viewport: Viewport,
    cursorPx: number | null,
    anclado = false,
    yMundo?: number | null
  ): void {
    this.overlay.dibujar(viewport);
    if (this.zonas.length > 0) this.renderer.dibujarZonas(this.zonas, viewport);
    this.renderer.dibujarAsintotas(this.items, viewport);
    // Relleno de la integral ANTES de las ramas: el trazo de la curva queda encima.
    if (this.integrales.size > 0) this.renderer.dibujarRegion(this.regionIntegral, viewport);
    if (this.marcas.length > 0) this.renderer.dibujarMarcasFondo(this.marcas, viewport);
    this.renderer.dibujar(this.items, viewport);
    this.renderer.dibujarPuntosSueltos(this.items, viewport);
    if (this.marcas.length > 0) this.renderer.dibujarMarcasPunto(this.marcas, viewport);
    if (this.notablesVisibles) this.renderer.dibujarPuntosNotables(this.items, viewport);
    // Los vértices de una zona son parte de la respuesta, no una ayuda que se pueda apagar.
    if (this.notablesVisibles || this.zonas.length > 1) {
      this.renderer.dibujarIntersecciones(this.puntosCruce, viewport);
      if (this.crucesHuecos.length > 0) this.renderer.dibujarIntersecciones(this.crucesHuecos, viewport, true);
    }
    // Crosshair matemático (línea en cursorPx / railX, marcador sobre la curva).
    // Sigue la curva SELECCIONADA (selección de línea); solo si esa curva es RECORRIBLE
    // como y=f(x): sin fórmula, implícita no trazable o MULTIVALUADA (varias ramas en la
    // misma franja de x) no hay una y sin ambigüedad → se omite (igual que se oculta el ⌖).
    if (cursorPx !== null && this.curvaRecorrible()) {
      // La `y` se resuelve aquí y el crosshair recibe un número: en modo carril es la misma que
      // centró la cámara; en modo libre sale de `lecturaEnCurva`, que sabe si se evalúa o se interpola.
      const lectura = this.lecturaEnCurva(aMundoX(viewport, cursorPx));
      // El marcador se pega a la GEOMETRÍA (`yMundo` = railY en el carril, para no perder la
      // curva), pero el readout es la EVALUACIÓN PUNTUAL (`lectura.y`): en un hueco aislado
      // (p.ej. 0/x en x=0) el carril sigue dibujando el marcador sobre la recta que traza la
      // geometría, mientras el número dice que la función NO está definida ahí. En modo libre
      // ambas coinciden (lectura.y es también la posición).
      const y = yMundo !== undefined ? yMundo : lectura.y;
      this.crosshair.dibujar(
        viewport, cursorPx, this.items[this.seleccion], anclado, y, lectura.evaluada,
        lectura.y
      );
    }
  }

  /** Intersecciones del sistema visibles en la última pasada final (en MUNDO),
   *  para el panel de solución del host. Agnóstico: derivadas de las Ramas. */
  intersecciones(): readonly Punto[] {
    return this.puntosCruce;
  }

  /** true si en la última pasada final había MÁS intersecciones que el cap
   *  enumerable (vista demasiado alejada): la lista/los marcadores se omiten. */
  interseccionesSaturadas(): boolean {
    return this.cruceSaturado;
  }

  /** true si en la última pasada final DOS curvas coincidían en un tramo dentro de
   *  la vista: el sistema tiene INFINITAS soluciones (una recta/curva común), no un
   *  conjunto de puntos aislados. */
  solucionesInfinitas(): boolean {
    return this.cruceSolapa;
  }

  /**
   * y sobre la curva SELECCIONADA en un x de mundo. La usan el carril y el crosshair, y es el
   * ÚNICO sitio donde se decide de dónde sale ese número.
   *
   * Con lector exacto (la explícita `y = f(x)`) se EVALÚA la función: el valor es el mismo con
   * cualquier zoom y con cualquier paneo, porque no depende del trazado. Sin él —implícitas,
   * paramétricas, polares— se interpola la polilínea como siempre: ahí «la y en esta x» no tiene
   * respuesta única y la rama sabe por dónde pasó el trazador, que es la mejor fuente disponible.
   *
   * La elección vive aquí y no en el crosshair: el renderer dibuja, no decide de dónde viene la
   * matemática.
   */
  yEnCurva(worldX: number): number | null {
    return this.lecturaEnCurva(worldX).y;
  }

  /**
   * Lo mismo que `yEnCurva`, pero diciendo además **de dónde salió el número**.
   *
   * Lo necesita quien vaya a ESCRIBIRLO: una `y` evaluada trae todas sus cifras buenas y se
   * imprime con precisión de lectura; una interpolada entre dos vértices de la polilínea trae
   * el error del trazado, y enseñarle seis cifras significativas sería enseñar cuatro cifras de
   * ruido —además de hacerlas bailar con el zoom, porque la densidad de vértices depende del
   * encuadre—. La precisión que se puede mostrar no es una decisión del renderer: es una
   * propiedad de cómo se obtuvo el número, y el único sitio que lo sabe es este.
   */
  lecturaEnCurva(worldX: number): { y: number | null; evaluada: boolean } {
    const objeto = this.objetos[this.seleccion];
    if (objeto?.lectorY) return { y: objeto.lectorY(worldX), evaluada: true };
    const it = this.items[this.seleccion];
    return { y: it ? yEnRamas(it.geometria.ramas, worldX) : null, evaluada: false };
  }

  /** Ramas de la curva seleccionada listas para el carril. Con `recortar` (curvas con asíntota
   *  vertical) se descartan los tramos casi verticales (`recortarRamasPorPendiente`), para que la
   *  rama TERMINE donde la curva deja de ser recorrible y el arco pueda alcanzar ese extremo y
   *  saltar a la vecina. El corte es GEOMÉTRICO (pendiente), no depende del encuadre. Si no queda
   *  nada recorrible (el punto está dentro del chorro del polo), se devuelve la geometría cruda:
   *  el punto sigue subiendo por la asíntota en vez de quedarse sin polilínea bajo los pies. */
  private ramasCarril(ramas: readonly Rama[], viewport: Viewport, recortar: boolean): readonly Rama[] {
    // SIEMPRE se podan los vértices sintéticos con que el trazador cierra las ramas en un polo: son
    // para el render, y el carril los caminaría como si fueran curva (ver `podarVerticesDePolo`).
    const sanas = podarVerticesDePolo(ramas, viewport);
    if (!recortar) return sanas;
    const recortadas = recortarRamasPorPendiente(sanas, viewport, PENDIENTE_CORTE_CARRIL);
    return recortadas.length > 0 ? recortadas : sanas;
  }

  /** Avance de carril por LONGITUD DE ARCO EN PANTALLA sobre la curva seleccionada (nunca
   *  fuera de ella): camina `deltaPx` px a lo largo de la polilínea desde (x,y), saltando
   *  huecos o pegándose al borde. Con `recortar` se camina la geometría sin los tramos casi
   *  verticales (Caso A: así el arco acaba y salta a la vecina). Devuelve además el `evento`
   *  (salto/tope/normal). null si no hay curva legible. */
  avanzarArcoEnCurva(
    x: number, y: number, deltaPx: number, viewport: Viewport, recortar = false
  ): { x: number; y: number; evento: "normal" | "salto" | "tope"; hueco: number } | null {
    const it = this.items[this.seleccion];
    if (!it) return null;
    return avanzarPorArco(this.ramasCarril(it.geometria.ramas, viewport, recortar), x, y, deltaPx, viewport);
  }

  /** ¿Hay una RAMA VECINA ALCANZABLE a la que saltar avanzando en `dir` (+1/−1) desde (x,y)?
   *  Detección Caso A (tan x: al otro lado del polo sigue la curva) / Caso B (arccot(x²)/(2√x):
   *  convergencia real, el dominio TERMINA ahí) del carril, en tiempo real sobre la MISMA
   *  geometría recortada por pendiente que usa el avance → lo que detecta es exactamente lo que
   *  ocurrirá. Ver existeRamaVecina. */
  hayRamaVecinaCarril(x: number, y: number, dir: number, viewport: Viewport): boolean {
    const it = this.items[this.seleccion];
    if (!it) return false;
    return existeRamaVecina(this.ramasCarril(it.geometria.ramas, viewport, true), x, y, dir, viewport);
  }

  /** ¿La curva SELECCIONADA tiene asíntotas verticales (tan, sec, 1/x…)? El carril usa
   *  esto para activar su modo especial: congela el seguimiento vertical (para que la
   *  rama termine en el borde de la vista y el salto de rama se dispare) y rampa la
   *  velocidad hacia el borde. En curvas sin asíntota vertical (x²…) el carril no cambia. */
  tieneAsintotasVerticales(): boolean {
    // Lee la presencia capturada en la última pasada FINAL (no la geometría cacheada,
    // que durante el gesto es interactiva y no lleva asíntotas). Ver el campo.
    return this.asintotasVertPorObjeto[this.seleccion] === true;
  }

  /**
   * ¿La curva SELECCIONADA se puede RECORRER como y=f(x)? Necesita (a) que sus ramas
   * lleven el `parametro` x-monótono que `yEnRamas` usa Y (b) que sea SINGULAR-VALUADA:
   * las ramas no pueden SOLAPARSE en x (una recta vertical debe cortar la curva ≤1 vez).
   *
   * El (b) es lo que distingue una función de x de una relación multivaluada que, pese
   * a trazarse con ramas x-monótonas, NO es función: p.ej. `tan(y)·(x²+1)=√(x+1)` sale
   * por continuación como VARIAS ramas casi horizontales SOLAPADAS en la misma franja
   * de x (la vertical las corta a todas) → el crosshair vertical sería ambiguo. En
   * cambio `tan(x)` u otras con polos dan ramas en franjas de x DISJUNTAS → sí función.
   *
   * FALSO también para implícitas no separables (círculo x²+y²=9), separables
   * transpuestas x=g(y) (tan y=x) y paramétricas/polares (sin `parametro`). Gobierna si
   * el crosshair y el carril tienen sentido: si no, no se ofrecen (ni ⌖ ni crosshair).
   */
  curvaRecorrible(): boolean {
    const it = this.items[this.seleccion];
    if (!it) return false;
    // Ramas con geometría REAL (≥2 puntos). Las bandas de alta frecuencia (la envolvente sub-píxel
    // de sin(1/x), sin `parametro`) no son recorribles pero tampoco invalidan el resto —`yEnRamas`
    // ya las salta—: se excluyen del juicio para que el crosshair solo se omita sobre la banda.
    const conGeometria = it.geometria.ramas.filter(
      (r) => r.puntos.length >= 4 && r.calidad !== "incierta"
    );
    if (conGeometria.length === 0) return false;
    // TODA rama debe ser función de x: x-monótona, es decir con `parametro` (lo adjunta
    // parametrizarMonotonasEnX en las implícitas, y el sampler en las explícitas). Una sola
    // rama que se PLIEGUE en x —sin parametro: la semirrama inferior del astroide, un óvalo,
    // un lazo— ya hace la curva MULTIVALUADA aunque las demás sí sean monótonas: el crosshair
    // vertical no tendría una y única (el astroide: sus arcos superiores son monótonos y
    // disjuntos, pero los inferiores, plegados, cubren la misma franja de x).
    if (conGeometria.some((r) => r.parametro === undefined || r.parametro.length < 2))
      return false;
    const rangos = conGeometria
      .map((r): readonly [number, number] => {
        const t = r.parametro!;
        const a = t[0], b = t[t.length - 1];
        return a <= b ? [a, b] : [b, a];
      })
      .sort((p, q) => p[0] - q[0]);
    // Función de x ⇔ las franjas de x de las ramas NO se solapan (salvo un roce mínimo,
    // p.ej. el borde de un polo donde el muestreo se pasa un pelo). Un solape apreciable
    // ⇒ multivaluada ⇒ el crosshair vertical es ambiguo → no recorrible.
    for (let i = 1; i < rangos.length; i++) {
      const prev = rangos[i - 1], cur = rangos[i];
      const solape = Math.min(prev[1], cur[1]) - cur[0];
      const menor = Math.min(prev[1] - prev[0], cur[1] - cur[0]);
      if (solape > 1e-6 && solape > 0.05 * menor) return false;
    }
    return true;
  }

  /** La curva pulsada en un punto de la pantalla: la seleccionada si está a tiro o, si no, la más cercana. */
  curvaEn(px: number, py: number, viewport: Viewport, alcance: number): number | null {
    const distancias = this.items.map(({ geometria }) => distanciaARamas(podarVerticesDePolo(geometria.ramas, viewport), px, py, viewport));
    if (distancias[this.seleccion] <= alcance) return this.seleccion;
    const cercana = distancias.indexOf(Math.min(...distancias));
    return distancias[cercana] <= alcance ? cercana : null;
  }

  lineaDe(objeto: number): number {
    return this.objetos[objeto]?.linea ?? objeto;
  }

  /** Número de curvas del sistema (objetos de la escena). */
  numeroCurvas(): number {
    return this.objetos.length;
  }

  /** Color de cada curva (para los botones de selección del host). */
  colores(): ReadonlyArray<readonly [number, number, number, number]> {
    // Se resuelven contra la paleta ACTIVA (igual que al pintar la curva), para que los
    // botones de selección del host sigan al tema sin reconstruir la escena.
    return this.objetos.map((o) =>
      o.estilo.rol !== undefined ? colorCurva(o.estilo.rol) : o.estilo.color
    );
  }

  /** Índice de la curva que siguen crosshair y carril. */
  seleccionActual(): number {
    return this.seleccion;
  }

  /** Selecciona la curva que seguirán crosshair y carril (índice acotado). */
  seleccionar(indice: number): void {
    if (indice >= 0 && indice < this.objetos.length) this.seleccion = indice;
  }
}
