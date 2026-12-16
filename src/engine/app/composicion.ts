// Composition root (el ÚNICO lugar que conoce implementaciones concretas)
//
// Arma el grafo de objetos del motor inyectando las implementaciones concretas en
// las costuras. Divide el bloque en ecuaciones (un SISTEMA = varias), clasifica cada
// una y le asigna su proveedor; todos viven tras la MISMA interfaz `ProveedorGeometria`,
// así que la Escena/render/interacción son idénticos. Cambiar un algoritmo (trazador,
// descubridor, render) o añadir un tipo de objeto es editar SOLO este archivo (OCP).

import type {
  Estilo, ObjetoMatematico, ObjetoExplicito, ProveedorGeometria,
} from "../contracts";
import { TrazadorExplicitoAdaptativo } from "../tracing/explicit/TrazadorExplicitoAdaptativo";
import { TrazadorContinuacion } from "../tracing/continuation/TrazadorContinuacion";
import { TrazadorParametricoAdaptativo } from "../tracing/parametric/TrazadorParametricoAdaptativo";
import { DescubrimientoMuestreado } from "../discovery/sampled/DescubrimientoMuestreado";
import { construirObjeto } from "../parsing/construirObjeto";
import { dividirEcuaciones } from "../parsing/dividirEcuaciones";
import type { EstiloLinea, GrosorLinea } from "../parsing/estiloLinea";
import { tieneDobleSigno, expandirDobleSigno } from "../parsing/dobleSigno";
import { normalizarEntrada } from "../../algebra/parser";
import { ProveedorExplicito } from "../providers/ProveedorExplicito";
import { ProveedorImplicito } from "../providers/ProveedorImplicito";
import { ProveedorImplicitoSeparable } from "../providers/ProveedorImplicitoSeparable";
import { ProveedorImplicitoPeriodico } from "../providers/ProveedorImplicitoPeriodico";
import { ProveedorImplicitoTeselado } from "../providers/ProveedorImplicitoTeselado";
import { ProveedorImplicitoRasterizado } from "../providers/ProveedorImplicitoRasterizado";
import { ProveedorParametrico } from "../providers/ProveedorParametrico";
import { ProveedorConCache } from "../providers/ProveedorConCache";
import { ProveedorSinPuntosEje } from "../providers/ProveedorSinPuntosEje";
import { ProveedorUnion } from "../providers/ProveedorUnion";
import { despejarRamas, tienePolos, campoTranspuesto, separarTrigY, ramasMonomioY } from "../analysis/separarImplicita";
import { despejeExplicito } from "../../solver/despejar";
import { detectarPeriodos } from "../analysis/periodicidadCampo";
import { RendererCanvas2D } from "../rendering/RendererCanvas2D";
import { colorCurva } from "../rendering/paleta";
import { Overlay } from "../rendering/overlay/Overlay";
import { UNIDADES_EJES_NUMERICAS, type UnidadesEjes } from "../rendering/overlay/graduacionPi";
import { Crosshair } from "../rendering/Crosshair";
import { Escena, type ObjetoEscena } from "../scene/Escena";
import { lectorExacto } from "../../math/ordenada";
import { reducirPotenciaNula } from "../analysis/potenciaNula";
import { detectarCerosTrigAfines } from "../analysis/cerosTrigAfines";
import { ProveedorCerosTrigAfines } from "../providers/ProveedorCerosTrigAfines";


/**
 * Elige y construye el proveedor de geometría para UN objeto matemático (el dispatcher
 * de la arquitectura). Cada tipo → su mejor estrategia, todas tras `ProveedorGeometria`:
 *   • explícita      → sampler 1D adaptativo (calidad _graph).
 *   • implícita      → si es separable en y CON polos, ramas explícitas (sampler 1D, corta
 *                       limpio a cualquier zoom); si no, continuación predictor-corrector.
 *   • paramétrica/polar → trazador adaptativo en t (polar = paramétrica cartesiana).
 */
export function crearProveedor(objeto: ObjetoMatematico, omitirTrigAfin = false): ProveedorGeometria {
  if (objeto.tipo === "implicita") {
    const familia = omitirTrigAfin ? null : detectarCerosTrigAfines(objeto.fuente);
    if (familia) return new ProveedorCerosTrigAfines(objeto.id, familia, () => crearProveedor(objeto, true));
    const auxiliar = reducirPotenciaNula(objeto.fuente);
    if (auxiliar !== null) return crearProveedor(construirObjeto(auxiliar, objeto.id));
    const F = objeto.F;
    // Separable en Y con polos (tan x+y²=2) → ramas y=f(x) con el sampler 1D.
    const ramasY = tienePolos(F) ? despejarRamas(F) : null;
    if (ramasY) {
      return new ProveedorImplicitoSeparable(objeto.id, ramasY, new TrazadorExplicitoAdaptativo(), F);
    }
    // Separable en X con polos (tan y+x=5 ⇒ x=5−tan y) → misma ruta, TRANSPUESTA
    // (se despeja Ft(x,y)=F(y,x) y el proveedor gira el resultado).
    const Ft = campoTranspuesto(F);
    const ramasX = tienePolos(Ft) ? despejarRamas(Ft) : null;
    if (ramasX) {
      return new ProveedorImplicitoSeparable(objeto.id, ramasX, new TrazadorExplicitoAdaptativo(), Ft, true);
    }
    // Trig periódica en y con coeficiente a(x) (tan(y)·(x²+1)=√(x+1)) → infinitas
    // ramas y = T⁻¹(g(x)) + k·período con el sampler 1D (la continuación las pierde
    // al alejar el zoom). También el caso simétrico en x, girando el resultado.
    const trigY = separarTrigY(F);
    if (trigY) {
      return new ProveedorImplicitoPeriodico(objeto.id, trigY, new TrazadorExplicitoAdaptativo());
    }
    const trigX = separarTrigY(Ft);
    if (trigX) {
      return new ProveedorImplicitoPeriodico(objeto.id, trigX, new TrazadorExplicitoAdaptativo(), true);
    }
    // Afín en un monomio RECÍPROCO/ABSOLUTO de y (1/|x|+1/|y|=1, 1/x+1/y=1, |x|+|y|=1)
    // → ramas explícitas y = M⁻¹(g(x)) con el sampler 1D. El descubrimiento por rejilla
    // las PIERDE al alejar el zoom: la curva se pega a su asíntota y el cambio de signo
    // de F cabe dentro de una celda (además la fila y=0 es un polo y se descarta) → sin
    // semillas, las ramas desaparecen. También el caso simétrico en x, girando el resultado.
    const monY = ramasMonomioY(F);
    if (monY) {
      return new ProveedorImplicitoSeparable(objeto.id, monY, new TrazadorExplicitoAdaptativo(), F);
    }
    const monX = ramasMonomioY(Ft);
    if (monX) {
      return new ProveedorImplicitoSeparable(objeto.id, monX, new TrazadorExplicitoAdaptativo(), Ft, true);
    }
    // Invertible en y a una función y=f(x) de UN SOLO VALOR (ln(y)=x ⇒ y=e^x; e^y=x ⇒ y=ln x;
    // (y+1)³=x ⇒ y=∛x−1; x−√y=c ⇒ y=(x−c)²…) → se grafica con el muestreo EXPLÍCITO, que traza
    // la curva entera hasta el borde de la vista. La continuación genérica de abajo la cortaría
    // en ~2× la vista (la cola de e^x desaparecía por la izquierda). Usa el despeje del keystone;
    // la guarda `dom` se respeta a NaN (media parábola, sin rama fantasma). Va tras las vías con
    // polos/periódicas (que tienen su propio motivo para el sampler 1D) y antes del genérico.
    const fx = despejeExplicito(objeto.fuente);
    if (fx !== null) {
      const objExp = construirObjeto(`y=${fx}`, objeto.id);
      if (objExp.tipo === "explicita") return new ProveedorExplicito(objExp, new TrazadorExplicitoAdaptativo());
    }
    const generico = new ProveedorImplicito(
      objeto, new DescubrimientoMuestreado(), new TrazadorContinuacion(),
      new TrazadorExplicitoAdaptativo() // para puntos notables por despeje (invariantes)
    );
    // Campo PERIÓDICO en x/y (la red de lazos de 4(cos x+cos y)+2cos(x+y)+…=7) → con
    // zoom-out se traza UNA celda y se tesela con traslaciones exactas; el pipeline
    // genérico no puede con miles de componentes (tope de componentes → incompleta).
    // Con zoom-in el teselado delega en `generico` (misma geometría que siempre).
    const periodos = detectarPeriodos(F);
    if (periodos.px !== null || periodos.py !== null) {
      return new ProveedorImplicitoTeselado(
        objeto.id, F, periodos, new DescubrimientoMuestreado(), new TrazadorContinuacion(), generico
      );
    }
    // Campo de ALTA FRECUENCIA no periódico por eje (la maraña de hebras hiperbólicas de
    // cos(xy)=∛(y²) al alejar el zoom) → rasterizado por signo (marching squares por píxel,
    // coste fijo); la continuación solo dibujaría ~10% (tope de componentes/presupuesto). Con
    // zoom-in (curva suave) el rasterizado delega en `generico` (misma geometría de siempre).
    return new ProveedorImplicitoRasterizado(objeto.id, F, generico);
  }
  if (objeto.tipo === "parametrica" || objeto.tipo === "polar") {
    return new ProveedorParametrico(objeto, new TrazadorParametricoAdaptativo());
  }
  return new ProveedorExplicito(objeto as ObjetoExplicito, new TrazadorExplicitoAdaptativo());
}

/**
 * Proveedor de UNA ecuación escrita. Casi siempre es `crearProveedor(construirObjeto(ec))`;
 * la excepción es el DOBLE SIGNO (`y = ±√(4−x²)`), que no es una función sino la familia de
 * dos: se expande en sus dos ecuaciones reales (`parsing/dobleSigno`), cada una recorre el
 * pipeline normal y `ProveedorUnion` las devuelve como UN objeto (mismo id → un color, una
 * curva del selector, sin cruces espurios entre las dos mitades). Sin ± no cambia nada:
 * la ecuación llega a `construirObjeto` tal cual se escribió.
 */
/**
 * El proveedor de geometría de una ecuación, y los OBJETOS de los que sale.
 *
 * Devuelve los dos porque hay un segundo interesado en el objeto matemático: el lector exacto de
 * la ordenada (`mate/ordenada`). Construirlo aparte obligaría a compilar la función dos veces por
 * ecuación, y —peor— abriría la puerta a que el crosshair leyera un objeto construido con otras
 * opciones que el que se dibuja.
 */
function proveedorDeEcuacion(
  ec: string, id: string
): { proveedor: ProveedorGeometria; objetos: ObjetoMatematico[] } {
  const ramas = tieneDobleSigno(normalizarEntrada(ec)) ? expandirDobleSigno(normalizarEntrada(ec)) : [ec];
  const objetos = ramas.map((e) => construirObjeto(e, id));
  const proveedor = objetos.length === 1
    ? crearProveedor(objetos[0])
    : new ProveedorUnion(id, objetos.map((o) => crearProveedor(o)));
  return { proveedor, objetos };
}

/**
 * Envuelve una ecuación escrita en su objeto de escena (proveedor cacheado + color).
 * `ocultarPuntosEje` (bloque _system) descarta los puntos notables sobre los ejes
 * —raíces y corte con Y— antes de cachear; los vértices y los cruces entre curvas se
 * conservan. El filtro va DENTRO de la caché para calcularse una sola vez por vista.
 */
/** Grosor de curva por defecto y sus dos variantes escritas (`[thin]`, `[thick]`). */
const GROSOR_PX: Readonly<Record<GrosorLinea, number>> = { thin: 1.25, normal: 2, thick: 3.5 };

/**
 * Traduce lo que pide una ecuación (`[dashed, thick, red]`) al estilo de render. El patrón de
 * guiones escala con el grosor para que un trazo grueso no quede con guiones diminutos; los
 * puntos son guiones de longitud casi nula con extremos redondeados.
 */
function estiloDeCurva(indiceColor: number, pedido: EstiloLinea | null | undefined): Estilo {
  const rol = pedido?.color ?? indiceColor;
  const grosorPx = GROSOR_PX[pedido?.grosor ?? "normal"];
  const trazo = pedido?.trazo ?? "solid";
  const guiones = trazo === "dashed" ? [grosorPx * 4, grosorPx * 3]
    : trazo === "dotted" ? [0.01, grosorPx * 2.5] : undefined;
  return {
    color: [...colorCurva(rol)] as [number, number, number, number],
    grosorPx,
    rol,
    ...(guiones ? { guiones, redondeado: trazo === "dotted" } : {}),
  };
}

function objetoEscena(
  ec: string, id: string, indiceColor: number, ocultarPuntosEje = false, pedido: EstiloLinea | null = null,
): ObjetoEscena {
  const { proveedor: base, objetos } = proveedorDeEcuacion(ec, id);
  const proveedor = new ProveedorConCache(ocultarPuntosEje ? new ProveedorSinPuntosEje(base) : base);
  // El color se declara por PAPEL (`rol` = índice de ecuación) y lo resuelve la paleta activa
  // al pintar: los seis matices del bloque son los mismos en ambos temas, pero en fondo claro
  // van oscurecidos para contrastar. `color` guarda el valor del tema en curso como respaldo
  // para quien lea el estilo sin pasar por el renderizador.
  const estilo = estiloDeCurva(indiceColor, pedido);
  // Lector EXACTO de la ordenada, si esta curva admite uno. Se exige UNA sola rama: `y = ±√(…)`
  // se expande en dos curvas y ahí «la y en esta x» vuelve a ser ambigua, que es justo la
  // condición que `lectorExacto` pide para existir.
  const lectorY = objetos.length === 1 ? lectorExacto(objetos[0]) : null;
  return lectorY ? { proveedor, estilo, lectorY } : { proveedor, estilo };
}

/**
 * Divide el bloque en ecuaciones y construye un objeto de escena por cada una (un SISTEMA).
 * PURO (sin Canvas) → testeable. Cada proveedor se envuelve en `ProveedorConCache`.
 */
export function construirObjetosEscena(
  source: string, estilos: readonly (EstiloLinea | null)[] = [],
): ObjetoEscena[] {
  return dividirEcuaciones(source).map((ec, i) => objetoEscena(ec, `eq-${i}`, i, true, estilos[i] ?? null));
}

function montarEscena(ctx2d: CanvasRenderingContext2D, objetos: readonly ObjetoEscena[], unidades: UnidadesEjes): Escena {
  return new Escena(objetos, new Overlay(ctx2d, unidades), new RendererCanvas2D(ctx2d), new Crosshair(ctx2d));
}

/**
 * Motor para el bloque `_graph`: UNA función/curva (la 1ª ecuación del bloque). Los
 * SISTEMAS de varias ecuaciones van en `_system` → `crearMotorSistema`.
 */
export function crearMotor(
  ctx2d: CanvasRenderingContext2D, source: string, unidades: UnidadesEjes = UNIDADES_EJES_NUMERICAS,
  estilos: readonly (EstiloLinea | null)[] = [],
): Escena {
  const ec = dividirEcuaciones(source)[0] ?? "";
  return montarEscena(ctx2d, ec ? [objetoEscena(ec, "_graph", 0, false, estilos[0] ?? null)] : [], unidades);
}

/** Motor para el bloque `_system`: un SISTEMA (varias ecuaciones, cada una con su color). */
export function crearMotorSistema(
  ctx2d: CanvasRenderingContext2D, source: string, unidades: UnidadesEjes = UNIDADES_EJES_NUMERICAS,
  estilos: readonly (EstiloLinea | null)[] = [],
): Escena {
  return montarEscena(ctx2d, construirObjetosEscena(source, estilos), unidades);
}
