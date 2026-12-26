// Composition root (el ÚNICO lugar que conoce implementaciones concretas)
//
// Arma el grafo de objetos del motor inyectando las implementaciones concretas en
// las costuras. Divide el bloque en ecuaciones (un SISTEMA = varias), clasifica cada
// una y le asigna su proveedor; todos viven tras la MISMA interfaz `ProveedorGeometria`,
// así que la Escena/render/interacción son idénticos. Cambiar un algoritmo (trazador,
// descubridor, render) o añadir un tipo de objeto es editar SOLO este archivo (OCP).

import { exponenteDespejado } from "../analysis/exponenteDespejado";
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
import { insertarProductoImplicito } from "../parsing/productoImplicito";
import { OverlayRecta, type DibujoRecta } from "../rendering/overlay/OverlayRecta";
import { ProveedorExplicito } from "../providers/ProveedorExplicito";
import { ProveedorImplicito } from "../providers/ProveedorImplicito";
import { ProveedorImplicitoSeparable } from "../providers/ProveedorImplicitoSeparable";
import { ProveedorImplicitoPeriodico } from "../providers/ProveedorImplicitoPeriodico";
import { ProveedorImplicitoTeselado } from "../providers/ProveedorImplicitoTeselado";
import { ProveedorImplicitoRasterizado } from "../providers/ProveedorImplicitoRasterizado";
import { ProveedorParametrico } from "../providers/ProveedorParametrico";
import { ProveedorConCache } from "../providers/ProveedorConCache";
import { ProveedorConPuntos } from "../providers/ProveedorConPuntos";
import { singularesDe } from "../../math/singulares";
import { huecosDe } from "../../solver/huecos";
import { ProveedorSinPuntosEje } from "../providers/ProveedorSinPuntosEje";
import { ProveedorRecortado } from "../providers/ProveedorRecortado";
import { ProveedorUnion } from "../providers/ProveedorUnion";
import { despejarRamas, tienePolos, campoTranspuesto, separarTrigY, ramasMonomioY } from "../analysis/separarImplicita";
import { despejeExplicito } from "../../solver/despejar";
import { detectarPeriodos } from "../analysis/periodicidadCampo";
import { RendererCanvas2D } from "../rendering/RendererCanvas2D";
import { colorCurva } from "../rendering/paleta";
import { Overlay } from "../rendering/overlay/Overlay";
import { UNIDADES_EJES_NUMERICAS, type UnidadesEjes } from "../rendering/overlay/graduacionPi";
import { Crosshair } from "../rendering/Crosshair";
import { Escena, type ObjetoEscena, type RegionesEscena } from "../scene/Escena";
import { esPorTrozos, leerTrozos } from "../parsing/trozos";
import { funcionEnTramo, puntosDeCorte } from "../analysis/trozosCurva";
import { lectorExacto } from "../../math/ordenada";
import { reducirPotenciaNula } from "../analysis/potenciaNula";
import { detectarCerosTrigAfines } from "../analysis/cerosTrigAfines";
import { desigualdadPlana } from "../analysis/desigualdadPlana";
import { bordeExcluido, contraLaEscrita, enUnPolo, fueraDeZona } from "../analysis/contraste";
import { zonaDeEcuacion } from "../analysis/zonasDeEcuacion";
import { reescribirImplicita } from "../analysis/reescribirImplicita";
import { partirImplicita, variablesDe, type PartesImplicita } from "../analysis/factoresImplicita";
import { ProveedorRectasMuestreadas } from "../providers/ProveedorRectasMuestreadas";
import { ProveedorRectas } from "../providers/ProveedorRectas";
import { separarRestriccion } from "../parsing/restriccionDominio";
import { restriccionesDe } from "../../math/dominio";
import { ProveedorFactores } from "../providers/ProveedorFactores";
import { ProveedorCerosTrigAfines } from "../providers/ProveedorCerosTrigAfines";


/**
 * Elige y construye el proveedor de geometría para UN objeto matemático (el dispatcher
 * de la arquitectura). Cada tipo → su mejor estrategia, todas tras `ProveedorGeometria`:
 *   • explícita      → sampler 1D adaptativo (calidad _graph).
 *   • implícita      → si es separable en y CON polos, ramas explícitas (sampler 1D, corta
 *                       limpio a cualquier zoom); si no, continuación predictor-corrector.
 *   • paramétrica/polar → trazador adaptativo en t (polar = paramétrica cartesiana).
 */
export function crearProveedor(objeto: ObjetoMatematico, omitirTrigAfin = false, omitirRectas = false, omitirTangencias = false): ProveedorGeometria {
  if (objeto.tipo === "implicita") {
    const familia = omitirTrigAfin ? null : detectarCerosTrigAfines(objeto.fuente);
    if (familia) return new ProveedorCerosTrigAfines(objeto.id, familia, () => crearProveedor(objeto, true));
    const partes = objeto.avisoRestriccion ? null : partirImplicita(objeto.fuente);
    if (partes) return proveedorDePartes(objeto.id, objeto.fuente, partes);
    const sola = omitirRectas || objeto.avisoRestriccion ? null : unicaVariable(objeto.fuente);
    if (sola) return new ProveedorRectasMuestreadas(objeto.id, objeto.F, sola, separarRestriccion(objeto.fuente).restriccion, crearProveedor(objeto, omitirTrigAfin, true), dominioCerrado(objeto.fuente));
    const otra = objeto.avisoRestriccion || omitirTangencias ? null : reescribirImplicita(objeto.fuente);
    if (otra?.periodica) {
      const ramas = new ProveedorImplicitoPeriodico(objeto.id, otra.periodica.separacion, new TrazadorExplicitoAdaptativo(), otra.periodica.transpuesta);
      return otra.piezas.length ? new ProveedorFactores(objeto.id, [ramas, ...otra.piezas.map((p) => crearProveedor(construirObjeto(p, objeto.id)))]) : ramas;
    }
    if (otra) {
      const piezas = otra.piezas.map((p) => crearProveedor(construirObjeto(p, objeto.id)));
      const juntas = new ProveedorFactores(objeto.id, otra.anadir ? [crearProveedor(objeto, omitirTrigAfin, omitirRectas, true), ...piezas] : piezas);
      return otra.contraste ? new ProveedorRecortado(juntas, contraLaEscrita(objeto.F, otra.contraste.nulos)) : juntas;
    }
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
    const fx = despejeExplicito(objeto.fuente) ?? exponenteDespejado(objeto.fuente);
    if (fx !== null) {
      const objExp = construirObjeto(`y=${fx}`, objeto.id);
      if (objExp.tipo === "explicita") return new ProveedorExplicito(objExp, new TrazadorExplicitoAdaptativo());
    }
    const sinPolos = (p: ProveedorGeometria): ProveedorGeometria => POLOS.test(objeto.fuente) ? new ProveedorRecortado(p, { sobra: enUnPolo(F, 2) }) : p;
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
      return sinPolos(new ProveedorImplicitoTeselado(
        objeto.id, F, periodos, new DescubrimientoMuestreado(), new TrazadorContinuacion(), generico
      ));
    }
    // Campo de ALTA FRECUENCIA no periódico por eje (la maraña de hebras hiperbólicas de
    // cos(xy)=∛(y²) al alejar el zoom) → rasterizado por signo (marching squares por píxel,
    // coste fijo); la continuación solo dibujaría ~10% (tope de componentes/presupuesto). Con
    // zoom-in (curva suave) el rasterizado delega en `generico` (misma geometría de siempre).
    return sinPolos(new ProveedorImplicitoRasterizado(objeto.id, F, generico));
  }
  if (objeto.tipo === "parametrica" || objeto.tipo === "polar") {
    return new ProveedorParametrico(objeto, new TrazadorParametricoAdaptativo());
  }
  return new ProveedorExplicito(objeto as ObjetoExplicito, new TrazadorExplicitoAdaptativo());
}

/**
 * La curva con lo que se deduce de su ecuación: huecos, puntos aislados, cruces y picos. En una
 * frontera `abierta`, la de `x^2+y^2>0`, el punto aislado queda fuera de la solución.
 */
function conSusPuntos(objeto: ObjetoMatematico, proveedor: ProveedorGeometria, abierta: boolean): ProveedorGeometria {
  if (objeto.avisoRestriccion) return proveedor;
  if (objeto.tipo === "implicita") {
    return new ProveedorConPuntos(proveedor, () => {
      const puntos = singularesDe(objeto.fuente)?.puntos ?? [];
      const en = (aislado: boolean) => puntos.filter((p) => (p.clase === "aislado") === aislado).map(({ solucion: { x, y } }) => ({ x, y }));
      const huecos = (singularesDe(objeto.fuente)?.huecos ?? []).map(({ x, y }) => ({ punto: { x, y }, hueco: true }));
      return { sueltos: [...en(true).map((punto) => ({ punto, hueco: abierta })), ...huecos], notables: en(false) };
    });
  }
  if (objeto.tipo !== "explicita" || objeto.expresion === undefined) return proveedor;
  const { f, expresion, salida } = objeto;
  return new ProveedorConPuntos(proveedor, (vp) => {
    const ventana = salida === "x" ? vp.domY : vp.domX, junto = (ventana[1] - ventana[0]) * 1e-6;
    const huecos = (huecosDe(expresion, ventana)?.puntos ?? []).filter(({ x }) => Number.isFinite(f.eval(x - junto)) || Number.isFinite(f.eval(x + junto)));
    return { sueltos: huecos.map(({ x, y }) => ({ punto: salida === "x" ? { x: y, y: x } : { x, y }, hueco: true })), notables: [] };
  });
}

/** Donde el denominador es una onda, la ecuación cambia de signo sin valer cero. */
const POLOS = /tan|cot|sec|csc|(?:frac|\/).*(?:sin|cos)/;

function unicaVariable(fuente: string): "x" | "y" | null {
  const vs = variablesDe(separarRestriccion(fuente).expr);
  return vs.length === 1 ? vs[0] : null;
}

function dominioCerrado(fuente: string): boolean {
  const lados = separarRestriccion(fuente).expr.split("=").map((s) => restriccionesDe(insertarProductoImplicito(normalizarEntrada(s))));
  return lados.every((l) => l !== null && l.every((r) => r.tipo === "noNegativo" || r.tipo === "acotado"));
}

function proveedorDePartes(id: string, fuente: string, { verticales, horizontales, curvas }: PartesImplicita): ProveedorGeometria {
  const internos: ProveedorGeometria[] = curvas.map((c) => {
    const { expr, restriccion } = separarRestriccion(c), f = restriccion?.variable === "y" ? null : despejeExplicito(expr);
    return crearProveedor(construirObjeto(f === null ? c : `y=${f} ${restriccion?.texto ?? ""}`, id));
  });
  if (verticales.length + horizontales.length > 0)
    internos.unshift(new ProveedorRectas(id, verticales, horizontales, separarRestriccion(fuente).restriccion));
  return internos.length === 1 ? internos[0] : new ProveedorFactores(id, internos);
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
  ec: string, id: string, abierta: boolean
): { proveedor: ProveedorGeometria; objetos: ObjetoMatematico[] } {
  if (esPorTrozos(ec)) return { proveedor: proveedorDeTrozos(ec, id), objetos: [construirObjeto(ec, id)] };
  const ramas = tieneDobleSigno(normalizarEntrada(ec)) ? expandirDobleSigno(normalizarEntrada(ec)) : [ec];
  const objetos = ramas.map((e) => construirObjeto(e, id)), borde = bordeExcluido(separarRestriccion(ec).restriccion);
  const trazado = objetos.length === 1
    ? conSusPuntos(objetos[0], crearProveedor(objetos[0]), abierta)
    : new ProveedorUnion(id, objetos.map((o) => conSusPuntos(o, crearProveedor(o), abierta)));
  return { proveedor: borde ? new ProveedorRecortado(trazado, borde) : trazado, objetos };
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
export function estiloDeCurva(indiceColor: number, pedido: EstiloLinea | null | undefined): Estilo {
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
  ec: string, id: string, indiceColor: number, ocultarPuntosEje = false, pedido: EstiloLinea | null = null, abierta = false,
): ObjetoEscena {
  const { proveedor: base, objetos } = proveedorDeEcuacion(ec, id, abierta);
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

/** Cada tramo se traza por separado, para que un salto no se una con una raya. */
function proveedorDeTrozos(ec: string, id: string): ProveedorGeometria {
  const F = leerTrozos(ec);
  if ("ilegible" in F) return new ProveedorUnion(id, []);
  const tramos = F.trozos.flatMap(({ expr, tramos: suyos }) => suyos.filter((t) => t.min < t.max).map((t): ObjetoExplicito =>
    ({ id, tipo: "explicita", fuente: ec, variables: ["x"], expresion: expr, f: funcionEnTramo(expr, t) })));
  const sueltos = puntosDeCorte(F);
  return new ProveedorConPuntos(new ProveedorUnion(id, tramos.map((o) => conSusPuntos(o, crearProveedor(o), false))), () => ({ sueltos, notables: [] }));
}

/** Una ecuación que se cumple en una zona entera añade la zona y su borde a la curva que ya dibuja. */
function conZona(objeto: ObjetoEscena, ec: string, i: number, pedido: EstiloLinea | null): { objetos: ObjetoEscena[]; zonas: RegionesEscena["zonas"][number][] } {
  const zona = esPorTrozos(ec) ? null : zonaDeEcuacion(ec);
  if (!zona) return { objetos: [objeto], zonas: [] };
  return {
    objetos: [{ ...objeto, proveedor: new ProveedorRecortado(objeto.proveedor, fueraDeZona(zona.cumple)), linea: i }, { ...objetoEscena(zona.borde, `zona-${i}`, i, true, pedido), linea: i }],
    zonas: [{ cumple: zona.cumple, rol: pedido?.color ?? i }],
  };
}

function montarEscena(ctx2d: CanvasRenderingContext2D, objetos: readonly ObjetoEscena[], unidades: UnidadesEjes, cruces = true): Escena {
  return new Escena(objetos, new Overlay(ctx2d, unidades), new RendererCanvas2D(ctx2d), new Crosshair(ctx2d), cruces);
}

function escenaConZonas(ctx2d: CanvasRenderingContext2D, objetos: readonly ObjetoEscena[], zonas: RegionesEscena["zonas"], estrictas: RegionesEscena["estrictas"], unidades: UnidadesEjes): Escena {
  const escena = montarEscena(ctx2d, objetos, unidades);
  if (zonas.length > 0) escena.fijarRegiones({ zonas, estrictas });
  return escena;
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
  if (!ec) return montarEscena(ctx2d, [], unidades);
  const { objetos, zonas } = conZona(objetoEscena(ec, "_graph", 0, false, estilos[0] ?? null), ec, 0, estilos[0] ?? null);
  return escenaConZonas(ctx2d, objetos, zonas, [], unidades);
}

/** Motor de una desigualdad de una variable: no hay curvas, solo la recta numérica. */
export function crearMotorRecta(ctx2d: CanvasRenderingContext2D, dibujo: DibujoRecta | null, unidades: UnidadesEjes = UNIDADES_EJES_NUMERICAS): Escena {
  return new Escena([], new OverlayRecta(ctx2d, dibujo, unidades), new RendererCanvas2D(ctx2d), new Crosshair(ctx2d));
}

/** Motor para el bloque `_system`: un SISTEMA (varias ecuaciones, cada una con su color). */
export function crearMotorSistema(
  ctx2d: CanvasRenderingContext2D, source: string, unidades: UnidadesEjes = UNIDADES_EJES_NUMERICAS,
  estilos: readonly (EstiloLinea | null)[] = [],
): Escena {
  const lineas = dividirEcuaciones(source), partes = construirObjetosEscena(source, estilos).map((o, i) => conZona(o, lineas[i], i, estilos[i] ?? null));
  return escenaConZonas(ctx2d, partes.flatMap((p) => p.objetos), partes.flatMap((p) => p.zonas), [], unidades);
}

/** Motor de los bloques de cálculo: curvas que se comparan, sin marcar dónde se cortan. */
export function crearMotorCurvas(
  ctx2d: CanvasRenderingContext2D, curvas: readonly string[], unidades: UnidadesEjes = UNIDADES_EJES_NUMERICAS,
  estilos: readonly (EstiloLinea | null)[] = [],
): Escena {
  const objetos = curvas.map((ec, i) => objetoEscena(ec, `curva-${i}`, i, true, estilos[i] ?? null));
  return montarEscena(ctx2d, objetos, unidades, false);
}

/**
 * Motor de un bloque con desigualdades: cada línea pone sus fronteras, discontinuas si no pertenecen
 * a la solución, y su zona. Las ecuaciones que las acompañan se dibujan como siempre.
 */
export function crearMotorRegiones(
  ctx2d: CanvasRenderingContext2D, lineas: readonly string[], unidades: UnidadesEjes = UNIDADES_EJES_NUMERICAS,
  estilos: readonly (EstiloLinea | null)[] = [],
): Escena {
  const objetos: ObjetoEscena[] = [], zonas: RegionesEscena["zonas"][number][] = [], estrictas: RegionesEscena["estrictas"][number][] = [];
  lineas.forEach((linea, i) => {
    const pedido = estilos[i] ?? null, plana = desigualdadPlana(linea);
    if (!plana) {
      const suya = conZona({ ...objetoEscena(linea, `region-${i}`, i, true, pedido), linea: i }, linea, i, pedido);
      objetos.push(...suya.objetos);
      zonas.push(...suya.zonas);
      return;
    }
    zonas.push({ cumple: plana.cumple, rol: pedido?.color ?? i });
    plana.fronteras.forEach(({ ecuacion, trazada, estricta, diferencia }, k) => {
      objetos.push({ ...objetoEscena(trazada ?? ecuacion, `region-${i}-${k}`, i, true, estricta ? { trazo: "dashed", ...pedido } : pedido, estricta), linea: i });
      if (estricta) estrictas.push(diferencia);
    });
  });
  return escenaConZonas(ctx2d, objetos, zonas, estrictas, unidades);
}
