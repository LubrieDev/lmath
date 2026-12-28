// Contrato de los textos
//
// La FORMA que toda tabla de idioma debe cumplir, sin ninguna traducción dentro. Vive
// aparte de `index.ts` porque las tablas la importan y ninguna debe importar a otra:
// añadir un idioma es añadir un archivo que implementa este contrato, y el compilador
// señala exactamente qué entradas faltan.

import type { ClaseEquilibrio, NotaEdo, ReglaEdo, TipoEdo } from "../diferenciales/contratos";
import type { CodigoEdo, NombreMetodo } from "../diferenciales/lectura";
import type { CodigoFalla } from "../lenguaje/fallas";
import type { ModoBloque } from "../host/contexto";
import type { Apartado, Aviso, NombreCorte, NombreCuadrica, ReglaComun, ReglaEspacio } from "../desarrollo/contratos";
import type { Aspecto, Motivo3D, NombreSolido } from "../espacio/contratos";
import type { RotuloExamen } from "../espacio/examen/contratos";
import type { AspectoContorno, CodigoContorno } from "../contorno/lectura";
import type { Modelo } from "../engine/parsing/datos";
import type { PasoRegresion } from "../solver/desarrolloRegresion";
import type { ClaseConica, ClaseDegenerada } from "../solver/conica";
import type { ReglaConica } from "../solver/desarrolloConica";
import type { ElementoConica } from "../engine/parsing/directivas";
import type { MotivoDivergencia } from "../engine/analysis/motivosDivergencia";
import type { MetodoRiemann } from "../engine/parsing/directivas";
import type { ParejaAngulos, TipoAngulo } from "../geometria/angulos";
import type { Centro, CirculoNotable, ClaseAngulo, ClaseArco, ClaseTransformacion, DerivadoAngulo, Criterio as CriterioTriangulos, Relacion, LineaFigura, MotivoPoligono, MotivoTriangulo } from "../geometria/contratos";
import type { TipoCuadrilatero } from "../geometria/poligonos";
import type { Criterio } from "../solver/sumatoria";
import type { DescartadaTarjeta, FallaTarjeta, NotaTarjeta } from "../cuaderno/contratos";
import type { Accion } from "../cuaderno/lineas";
import type { ReglaEcuacion } from "../expresiones/pasosEcuacion";

/** Etiqueta + detalle de una tarjeta del velo (misma forma que `FuncionDegenerada`). */
export interface EtiquetaVelo { etiqueta: string; detalle: string }
/** `prueba`: lo que se propone hacer con el ejemplo de la página. */
export interface PaginaGuia extends EtiquetaVelo { prueba: string }

/** Contrato de todos los textos de la interfaz. Las entradas con interpolación son
 *  funciones; el resto, strings. Todos los idiomas implementan esta MISMA forma. */
export interface Textos {
  aviso: { cargado: string };
  calculo: { calculando: string; noDisponible: string; limite: string; precision: string };
  ajustes: {
    transformaciones: string;
    despejarAuto: EtiquetaVelo;
    plano: string;
    puntosNotables: EtiquetaVelo;
    encuadreAuto: EtiquetaVelo;
    unidadesEjes: { nombre: string; detalle: string; numeros: string; pi: string; ambos: string; auto: string };
    /** Encerrar la vista en los límites escritos en el encabezado. */
    bloquearLimites: EtiquetaVelo;
    /** Círculo trigonométrico (_trig). */
    trig: {
      seccion: string;
      unidad: EtiquetaVelo;
      opcionGrados: string;
      opcionRadianes: string;
      opcionGradianes: string;
      iman: EtiquetaVelo;
    };
    fuente: {
      seccion: string;
      nombre: string;
      detalle: string;
      opciones: { fluvent: string; interface: string; text: string; monospace: string; custom: string };
      personalizada: EtiquetaVelo;
    };
    idioma: {
      seccion: string;
      nombre: string;
      desc: string;
      opcionSistema: string;
      opcionObsidian: string;
      opcionEn: string;
      opcionEs: string;
      opcionPt: string;
      opcionDe: string;
      opcionZhCn: string;
      opcionHi: string;
      opcionRu: string;
      opcionId: string;
      opcionJa: string;
      opcionKo: string;
      opcionFr: string;
      opcionAr: string;
      opcionIt: string;
      opcionTr: string;
    };
  };
  canvasNoDisponible: string;
  /** Diagnósticos de la ventana inicial escrita con `dom:` en _graph. */
  limitesVista: {
    titulo: string;
    formato: string;
    valores: string;
    orden: string;
    duplicada: string;
    /** Una palabra del encabezado que no es una opción conocida, o una opción repetida. */
    opcion: string;
  };
  /** Menú flotante de ajustes del bloque: escribe la cabecera y los sufijos de línea. */
  menuBloque: {
    chip: string;
    titulo: string;
    ejes: string;
    /** Segmento «sin opción en la cabecera»: manda el ajuste general. */
    global: string;
    globalDetalle: string;
    numeros: string;
    pi: string;
    ambos: string;
    auto: string;
    vista: string;
    vistaAutomatica: string;
    fijarVista: string;
    quitarVista: string;
    /** Bajo la vista previa: que se puede mover, y qué guarda «fijar». */
    ayudaVista: string;
    ayudaVista3D: string;
    bloquear: string;
    bloquearDetalle: string;
    bloquearSinVista: string;
    curvas: string;
    curva: (n: number) => string;
    colorAuto: string;
    /** En el orden de los sufijos: blue, orange, green, purple, red, cyan. */
    colores: readonly [string, string, string, string, string, string];
    trazos: { solid: string; dashed: string; dotted: string };
    grosores: { thin: string; normal: string; thick: string };
    curvaCompartida: string;
    cabeceraIlegible: string;
    sinNota: string;
    noEscrito: string;
    /* Pestañas, límites, dominio, parámetros y exportación. */
    pestanaEcuaciones: string;
    pestanaParametros: string;
    ecuacionesAyuda: string;
    limites: string;
    aplicar: string;
    limitesInvalidos: string;
    desde: string;
    hasta: string;
    dominio: string;
    dominioInvalido: string;
    sinCurvas: string;
    parametrosVacio: string;
    nombre: string;
    valor: string;
    nuevoParametro: string;
    anadir: string;
    borrar: (nombre: string) => string;
    parametroInvalido: string;
    cercaEnCodigo: string;
    copiarImagen: string;
    guardarPng: string;
    copiarCodigo: string;
    imagenCopiada: string;
    codigoCopiado: string;
    imagenGuardada: (ruta: string) => string;
    noExportado: string;
  };
  /** Ventana de exportar un bloque como imagen. */
  exportar: {
    chip: string;
    nombre: string;
    marcador: string;
    formula: string;
    tema: string;
    temas: Record<"nota" | "claro" | "oscuro", string>;
    fondo: string;
    fondos: Record<"neutro" | "taupe" | "tinta" | "transparente", string>;
    proporcion: string;
    auto: string;
    tamano: string;
  };
  /** Pestaña de herramientas del editor de ajustes. */
  herramientas: {
    pestana: string;
    sobre: string;
    sinFuncion: string;
    enBloque: string;
    grupos: Record<import("../host/herramientas/catalogo").GrupoHerramienta, string>;
    nombres: Record<Exclude<import("../host/herramientas/catalogo").IdHerramienta, import("../host/herramientas/catalogo").HerramientaAlgebra | "campo"> | "superficie" | "redondo" | "caras" | "regular" | "ligadura3d" | "triedro3d", string>;
    campos: Record<Exclude<import("../host/herramientas/catalogo").Rotulo, "desde" | "hasta" | "arista" | "letra">, string>;
    /** Versión corta de los métodos de Riemann: caben cuatro en fila. */
    metodos: { left: string; right: string; midpoint: string; trapezoid: string };
    insertar: string;
    insertado: (bloque: string) => string;
    invalido: string;
    dibujar: {
      nombre: string;
      ayuda: string;
      nada: string;
      /** Escribe lo dibujado como un bloque `_geo`. */
      figura: string;
      ajuste: string;
      corte: string;
      borrar: string;
      familias: Record<import("../solver/ajusteTrazo").FamiliaTrazo, string>;
    };
  };
  botones: {
    vistaInicial: string;
    acercar: string;
    alejar: string;
    carril: string;
    seleccionarEcuacion: (n: number) => string;
    solucionesSistema: string;
    resumenNotables: string;
    parametros: string;
    /** Chip ⓘ de _integral: su cuadro describe la OPERACIÓN, no puntos notables. */
    resumenIntegral: string;
    /** Chip ⓘ de _derivate: su cuadro describe a f, no la curva f′ que se dibuja. */
    resumenDerivada: string;
    original: string;
    /** Botón flotante del plano que lleva al panel de la fórmula (bloque estrecho). */
    verFormula: string;
    /** El mismo botón desde el MODO fórmula: devuelve al plano (no cierra nada, cambia de cara). */
    verPlano: string;
    /** Y en `_trig`, cuya otra cara no es un plano sino el círculo unitario. */
    verCirculo: string;
    /** El mismo botón cuando el panel es una TARJETA posada sobre el plano: la cierra. */
    cerrarFormula: string;
    /** Chip táctil que lleva al código del bloque (sustituye al `</>` de escritorio). */
    editarBloque: string;
    transformaciones: string;
    cerrarMenu: string;
    reproducir: string;
    pausar: string;
    despejarY: string;
    operador: string;
    derivadaEvaluada: string;
    derivada: string;
    operadorYDerivada: string;
    primitivaEvaluada: string;
    primitiva: string;
    operadorYPrimitiva: string;
    resultado: string;
    resumenCalculo: string;
  };
  /**
   * Readout del crosshair/carril. La `x` y el rótulo `y = …` no se traducen (son la
   * convención de la etiqueta); lo único que necesita el idioma es la palabra para el
   * valor NO definido en el punto (una función con un hueco aislado, p.ej. 0/x en x=0).
   */
  crosshair: {
    indefinido: string;
  };
  /**
   * Panel de soluciones de _system. Las soluciones las calcula el motor matemático (`src/math/`)
   * y no el trazado, así que estas cadenas NO hablan de la vista: la respuesta es la misma con
   * cualquier zoom, y decir «en la vista actual» sería falso además de inútil.
   *
   * Lo que sí queda es un matiz HONESTO —`enIntervalo`—, y solo cuando de verdad aplica: un
   * sistema no polinómico se resuelve explorando un intervalo declarado, y ahí la lista es
   * completa dentro de él y no se puede prometer más. Un sistema polinómico no lleva matiz
   * ninguno porque no lo necesita: sus soluciones son todas las que hay sobre ℝ.
   */
  solucion: {
    sinSistema: string;
    sistemaIncompleto: string;
    infinitasCoinciden: string;
    infinitasPeriodico: string;
    sinSolucion: string;
    /** Empty numerical/partial search, without claiming global impossibility. */
    sinSolucionNumerica: string;
    unaSolucion: string;
    nSoluciones: (n: number) => string;
    yMas: (n: number) => string;
    /** El intervalo explorado por el camino numérico, con sus dos extremos y la VARIABLE que
     *  se barrió: el barrido puede ir en x o en y, y decir siempre «x» sería afirmar algo que
     *  no se ha comprobado. */
    enIntervalo: (min: string, max: string, variable: string) => string;
    /** Ni el camino exacto ni el numérico saben con este sistema. */
    noResoluble: string;
    /**
     * Alguna pareja de curvas del bloque no se pudo enumerar, pero otras sí. La lista es
     * verdadera y puede estar INCOMPLETA, que no es lo mismo que «no hay más»: sin esto, un
     * bloque con una pareja fuera de alcance presentaba su lista parcial como si fuera toda.
     */
    parcial: string;
    /** Ninguna pareja dio soluciones y alguna quedó sin enumerar: no se puede decir «no se
     *  cortan», porque de esa parte no se sabe nada. */
    sinSolucionParcial: string;
  };
  /**
   * Resumen cartesiano del ⓘ (_graph): intersección con Y, raíces y vértices.
   *
   * CONTRATO DE ESTAS LÍNEAS, y de las de `polar`, `parametrica`, `integral` y `derivada`:
   * lo que se interpola es **LaTeX**, no texto, y es CADA MENSAJE quien decide dónde van los
   * `$…$`. La razón de que la frontera la ponga el idioma y no el código es que solo el texto
   * sabe dónde acaba la matemática: en «Raíces: …» es la lista, en «Máximo en θ = …» es la
   * igualdad entera, y en «Vértice: …» es el par con sus paréntesis. Lo pinta
   * `pintarLineaPanel`, que compone con KaTeX lo que va entre `$` y deja el resto en la fuente
   * del panel.
   *
   * Dos consecuencias para quien traduzca: el símbolo va en su forma LaTeX (`\\pi`, `\\le`,
   * `\\theta`) cuando está DENTRO de los `$`, y una línea sin `$` es prosa pura y se pinta sin
   * pasar por el renderizador.
   */
  resumen: {
    enZona: string;
    interseccionesY: (tex: string) => string;
    interseccionesYInfinitas: string;
    interseccionesYDemasiadas: string;
    /** El par ENTERO llega compuesto (`\\left(0,\\ \\frac{\\pi}{2}\\right)`), no sus dos
     *  coordenadas por separado: los paréntesis son de la expresión y tienen que crecer con
     *  ella, y la coma que separa el par no es la de un decimal. */
    interseccionY: (punto: string) => string;
    noCortaY: string;
    raicesInfinitas: string;
    raicesDemasiadas: string;
    raicesPrefijo: string;
    raicesAproximadasPrefijo: string;
    raicesIntervalo: (intervalo:string) => string;
    noRaicesIntervalo: string;
    raicesParcial: string;
    raicesNoCertificadas: string;
    raicesCalculando: string;
    raicesEstimadas: string;
    noRaicesEstimadas: string;
    noRaices: string;
    verticesInfinitos: string;
    verticesDemasiados: string;
    noVertices: string;
    singulares: Record<"cruce" | "pico" | "aislado" | "multiple" | "singular", (punto: string) => string>;
    hueco: (punto: string) => string;
    /** Acompaña a los huecos cuando la lista puede no ser completa. */
    huecosBuscados: string;
    vertice: (punto: string) => string;
    identicamenteCero: string;
    interseccionYNoDefinida: string;
    verticeMin: (punto: string) => string;
    verticeMax: (punto: string) => string;
    /**
     * Algún grupo de puntos notables no se ha podido determinar (el sistema se le escapa al
     * motor, o se resolvió solo en parte). No habla del encuadre, porque la respuesta no depende
     * de él: dice que hay una pregunta sin responder, que es lo único que queda por matizar.
     *
     * Va SOLO cuando de verdad pasa. Una curva polinómica se resuelve entera y su resumen es
     * completo sobre ℝ: ahí no lleva pie ninguno.
     */
    sinDeterminar: string;
  };
  /** Panel ⓘ de una curva POLAR. No comparte cadenas con `resumen` a propósito: son
   *  otras categorías (nada de intersecciones ni vértices), no otra traducción. */
  polar: {
    titulo: string;
    periodo: (p: string) => string;
    ordenRotacional: (n: string) => string;
    simetriasPrefijo: string;
    simetriaPolo: string;
    simetriaEjePolar: string;
    simetriaVertical: string;
    rangoRadial: (min: string, max: string) => string;
    radioConstante: (r: string) => string;
    cambiaSigno: string;
    extremosEn: (thetaMax: string, thetaMin: string) => string;
    masMultiplos: (texto: string, periodo: string) => string;
    pasaPorPolo: (angulos: string) => string;
    noPasaPorPolo: string;
    poloDemasiados: string;
    areaBarrida: (area: string, intervalo: string) => string;
    patron: {
      circunferenciaCentrada: string;
      circunferenciaPorPolo: string;
      rosa: (petalos: string) => string;
      cardioide: string;
      limaconLazo: string;
      limaconHoyuelo: string;
      limaconConvexo: string;
    };
  };
  /** Panel ⓘ de una curva PARAMÉTRICA. Mismo criterio que `polar`: categorías propias de
   *  la representación, nada heredado de y=f(x). */
  parametrica: {
    titulo: string;
    intervalo: (a: string, b: string) => string;
    cerrada: string;
    periodo: (p: string) => string;
    periodoExcede: (p: string) => string;
    caja: (xMin: string, xMax: string, yMin: string, yMax: string) => string;
    pasaPorOrigen: string;
    simetriasPrefijo: string;
    simetriaOrigen: string;
    simetriaEjeX: string;
    simetriaEjeY: string;
    autointersecciones: (n: string) => string;
    sinAutointersecciones: string;
    longitud: (l: string) => string;
    areaAlgebraica: (a: string) => string;
    familia: {
      lissajous: (a: string, b: string, desfase: string) => string;
      elipse: string;
      circunferencia: string;
    };
  };
  /** Panel ⓘ de una INTEGRAL definida (_integral). Describe la operación —qué región se
   *  mide, cuánto vale, si el número es un área o una diferencia de áreas—, no la curva del
   *  integrando: para eso está `resumen`, y aplicado aquí no dice nada de la integral. */
  integral: {
    titulo: string;
    impropia: (variable: string, x: string) => string;
    intervalo: (a: string, b: string, variable: string) => string;
    intervaloVacio: string;
    limitesInvertidos: string;
    valorPrefijo: string;
    valorEsArea: string;
    valorBajoEje: string;
    valorFirmado: string;
    integrandoNulo: string;
    cruces: (variable: string, lista: string) => string;
    crucesMuchos: string;
    areaPositiva: (area: string) => string;
    areaNegativa: (area: string) => string;
    promedio: (v: string) => string;
  };
  /** Panel ⓘ de una DERIVADA (_derivate). Describe el comportamiento de f —dónde crece,
   *  dónde tiene extremos, dónde no es derivable—, no la curva de f′ que se dibuja: los
   *  números son los mismos que daba `resumen`, pero con el nombre que les corresponde. */
  derivada: {
    titulo: string;
    pendienteEn0: (m: string) => string;
    criticoUno: (item: string) => string;
    criticosPrefijo: string;
    criticoItem: (x: string, tipo: string) => string;
    tipo: {
      maximo: string;
      minimo: string;
      estacionario: string;
      esquina: string;
      cuspide: string;
      tangenteVertical: string;
    };
    criticosInfinitos: string;
    criticosDemasiados: string;
    creciente: (intervalo: string) => string;
    decreciente: (intervalo: string) => string;
    inflexionUna: (x: string) => string;
    inflexionesPrefijo: string;
    inflexionesInfinitas: string;
    inflexionesDemasiadas: string;
    noDerivableUno: (x: string) => string;
    noDerivablesPrefijo: string;
    punto: (x: string) => string;
    rangoAnalisis: (a: string, b: string) => string;
  };
  /** Los mandos de los parámetros declarados (`A = 1`) de un _graph / _system. */
  parametros: {
    /** Nombre accesible del deslizador; `nombre` es el del parámetro tal como se escribió. */
    mando: (nombre: string) => string;
    animar: (nombre: string) => string;
  };
  /** Las líneas del ⓘ de _limit. Los argumentos llegan como matemática entre `$…$`. */
  limite: {
    oscila: string;
    fuera: string;
    sinDeterminar: string;
    porIzquierda: (valor: string) => string;
    porDerecha: (valor: string) => string;
    noExiste: string;
    noExisteOscila: string;
    indeterminado: string;
    evitable: (punto: string) => string;
    continua: (punto: string) => string;
    coincide: (punto: string) => string;
    valorDistinto: (punto: string, valor: string) => string;
    asintotaVertical: (recta: string) => string;
    asintotaHorizontal: (recta: string) => string;
    estimado: string;
  };
  suma: {
    converge: string;
    convergeSinValor: string;
    diverge: string;
    indeterminada: string;
    criterio: (nombre: string) => string;
    criterios: Record<Criterio, string>;
    parcial: (n: number, valor: string) => string;
    terminos: (n: number) => string;
    leyenda: string;
    leyendaProducto: string;
  };
  taylor: {
    centro: (a: string, valor: string) => string;
    siguiente: (termino: string) => string;
    leyenda: string;
  };
  /** Lo que añaden al ⓘ las líneas `tangent:`, `area:` y `riemann:`. */
  directivas: {
    tangente: (punto: string, recta: string) => string;
    sinTangente: (punto: string) => string;
    riemann: (n: number, metodo: string, valor: string) => string;
    metodos: Record<MetodoRiemann, string>;
    errorRiemann: (valor: string) => string;
    area: (a: string, b: string, valor: string) => string;
    areaConSigno: (valor: string) => string;
    sinArea: (a: string, b: string) => string;
  };
  /** Lo que se le puede pedir a una curva al pulsarla. */
  conica: {
    clases: Record<ClaseConica, string>;
    degeneradas: Record<ClaseDegenerada, string>;
    elementos: Record<ElementoConica, string>;
    filas: Record<"general" | "canonica" | "giro" | "centro" | "radio" | "area" | "vertice" | "vertices" | "covertices" | "foco" | "focos"
      | "excentricidad" | "eje" | "directriz" | "directrices" | "asintotas" | "ladoRecto", string>;
    pasos: Record<ReglaConica, string>;
    desarrollo: string;
  };
  datos: {
    titulo: string;
    /** El modelo que elige LMath. */
    auto: string;
    sinAjuste: string;
    sinPuntos: (texto: string) => string;
    modelos: Record<Modelo, string>;
    filas: Record<"ecuacion" | "determinacion" | "correlacion" | "puntos" | "mediaX" | "mediaY", string>;
    residuos: string;
    comparacion: string;
    pasos: Record<PasoRegresion, string>;
    fallos: {
      vertical: string;
      pocos: (modelo: string, n: number) => string;
      sinForma: (modelo: string) => string;
      xPositiva: string;
      ambasPositivas: string;
      mismoSigno: string;
    };
  };
  desigualdad: {
    solucion: string;
    intervalo: string;
    condicion: string;
    ninguno: string;
    porSeparado: string;
    ceros: string;
    excluidos: string;
    criticos: string;
    tabla: string;
    leerTabla: Record<"menor" | "mayor", string>;
    fronteraAbierta: string;
    fronteraCerrada: string;
    pruebaDentro: string;
    pruebaFuera: string;
    vertices: string;
    verticesZona: string;
    verticesParcial: string;
    incluido: string;
    noIncluido: string;
    pasos: Record<"despejar" | "dividir" | "girar" | "unLado" | "factorizar" | "fraccion" | "absoluto" | "igualar" | "resolver", string>;
    demasiados: EtiquetaVelo;
  };
  menuCurva: {
    titulo: string;
    tangente: (punto: string) => string;
    raices: string;
    extremos: string;
    area: (a: string, b: string) => string;
  };
  trozos: {
    ilegible: (texto: string) => EtiquetaVelo;
    soloGraph: EtiquetaVelo;
    vacia: EtiquetaVelo;
    dominio: string;
    continuidad: string;
    continua: string;
    continuaPico: string;
    pendientes: string;
    salto: string;
    evitable: string;
    infinita: string;
    discontinua: string;
    noDefinida: string;
    puntos: string;
    corteY: string;
    raices: string;
    maximo: string;
    minimo: string;
    choque: string;
    choqueDetalle: (a: number, b: number) => string;
  };
  velo: {
    simboloSinValor: (lista: string) => EtiquetaVelo;
    sinLimite: EtiquetaVelo;
    limiteFuera: (punto: string) => EtiquetaVelo;
    sinSuma: EtiquetaVelo;
    extremosSuma: EtiquetaVelo;
    terminoSinValor: (indice: string) => EtiquetaVelo;
    sinTaylor: EtiquetaVelo;
    sinDesarrollo: (centro: string) => EtiquetaVelo;
    directiva: (texto: string) => EtiquetaVelo;
    simboloNoSoportado: string;
    simbolosNoSoportados: string;
    simboloDetalle: (lista: string) => string;
    restriccionAjena: (escrita: string, propia: string) => EtiquetaVelo;
    restriccionIlegible: (texto: string) => EtiquetaVelo;
    restriccionVacia: (variable: string, min: string, max: string) => EtiquetaVelo;
    integrandoNoValido: EtiquetaVelo;
    sinIntegral: EtiquetaVelo;
    /** Con `demostrado` en `false` solo se han probado puntos sueltos. */
    todoElPlano: (demostrado: boolean) => EtiquetaVelo;
    ningunPunto: (demostrado: boolean) => EtiquetaVelo;
    sinSistema: EtiquetaVelo;
    sistemaIncompleto: EtiquetaVelo;
    sinFuncion: EtiquetaVelo;
    expresionNoValida: EtiquetaVelo;
    /**
     * Los dos velos de `_vector`, y son DOS porque dicen cosas distintas: uno es «no has
     * escrito nada» y el otro «lo que has escrito no es una flecha». Un plano vacío y callado
     * sería peor que cualquiera de los dos: parece un bloque roto y no dice por qué.
     */
    sinVector: EtiquetaVelo;
    nadaQueDibujar: EtiquetaVelo;
    /** Traducción de cada motivo de divergencia del host; el español es el propio texto canónico. */
    motivosDivergencia: Record<MotivoDivergencia, string>;
  };
  /** Bloque _graph3d: cuadro ⓘ, mandos y avisos. */
  espacio: {
    chip: string;
    lienzo: string;
    vistas: string;
    aspecto: Readonly<Record<"titulo" | Aspecto, string>>;
    girar: string;
    pararGiro: string;
    verFigura: string;
    guardar: string;
    deshacer: string;
    /** El menú que se abre al pulsar una superficie. */
    preguntar: string;
    mover: (que: string) => string;
    cortar: (plano: string) => string;
    nivel: (plano: string) => string;
    quitar: (plano: string) => string;
    nombres: Readonly<Record<RotuloExamen | ReglaEspacio | Apartado, string>>;
    cuadricas: Readonly<Record<NombreCuadrica, string>>;
    cortes: Readonly<Record<NombreCorte, string>>;
    resolverSistema: string;
    solidos: Readonly<Record<NombreSolido, string>>;
    motivos: Readonly<Record<Motivo3D, EtiquetaVelo>>;
    sinWebgl: EtiquetaVelo;
    limites: EtiquetaVelo;
    vacio: EtiquetaVelo;
    fueraDeVista: EtiquetaVelo;
    ilegible: (linea: string) => EtiquetaVelo;
  };
  /** Bloque _geo: cuadro ⓘ, mandos y avisos. */
  /** Lo que trae la versión: se abre sola una vez al actualizar. */
  novedades: Readonly<Record<"mejoras" | "calculadora" | "herramientas" | "curva" | "procedimiento" | "imagen" | "tipografia" | "licencia" | "cerrar" | "ver", string>> & {
    ajuste: EtiquetaVelo;
    titulo: (version: string) => string;
    bloques: EtiquetaVelo;
    arreglos: Readonly<Record<"etiqueta" | "ios" | "tamano" | "familias" | "calculadora" | "terminos", string>>;
  };
  /** Guía de inicio, que se abre sola la primera vez. */
  bienvenida: {
    titulo: string;
    saltar: string;
    atras: string;
    siguiente: string;
    terminar: string;
    paso: (n: number, total: number) => string;
    /** Va delante de lo que se propone probar en cada página. */
    probar: string;
    restablecer: string;
    escribir: PaginaGuia;
    valores: PaginaGuia;
    explorar: { titulo: string; mover: string; info: string; inicio: string; plegar: string; imagen: string };
    curva: PaginaGuia;
    herramientas: PaginaGuia;
  procedimiento: PaginaGuia;
    figuras: PaginaGuia;
    algebra: PaginaGuia;
    tresD: PaginaGuia;
    bloques: EtiquetaVelo;
    descripciones: Readonly<Record<ModoBloque, string>>;
    geometria: string;
    copiar: string;
    copiado: string;
    listo: EtiquetaVelo;
    crearNota: string;
    ajuste: EtiquetaVelo;
    abrir: string;
  };
  procedimiento: {
    ver: string; nombre: string; sinPasos: string; heron: string; baseAltura: string;
    reglas: Readonly<Record<ReglaComun, string>>;
    avisos: Readonly<Record<Aviso, string>>;
  };
  matriz: {
    lienzo: string;
    chip: string;
    anadir: string;
    pasos: string;
    plano: string;
    animar: string;
    /** La letra que nombra las filas: `F_1`. */
    fila: string;
    tamano: string;
    tipo: string;
    determinante: string;
    traza: string;
    rango: string;
    inversa: string;
    efecto: string;
    areas: string;
    aplasta: string;
    invierte: string;
    diagonalizacion: string;
    noDiagonalizable: string;
    tipos: Record<import("../matrices/propiedades").Propiedad, string>;
    avisos: Record<import("../matrices/latex").TipoSistema | "sinVector" | "noDiagonalizable" | "dependientes" | "sinCramer" | "propiosComplejos", string>;
    errores: Record<"irregular" | "tamano" | "incalculable" | "division" | "cuadrada" | "singular" | "potencia" | "noLineal" | "cantidad", (linea: string) => EtiquetaVelo>
      & Record<"suma" | "producto" | "sistema", (a: string, b: string, linea: string) => EtiquetaVelo>
      & Record<"vacio" | "cabecera", EtiquetaVelo> & { desconocido: (nombre: string, linea: string) => EtiquetaVelo };
  };
  sucesion: {
    lienzo: string;
    chip: string;
    anadir: string;
    pasos: string;
    plano: string;
    animar: string;
    telarana: string;
    tipo: string;
    tipos: Record<"aritmetica" | "geometrica" | "constante" | "polinomica" | "recurrente" | "finita", string>;
    terminos: string;
    formula: string;
    regla: string;
    limite: string;
    limiteDesconocido: string;
    dentro: (n: number, epsilon: string) => string;
    crecimiento: string;
    monotonias: Record<"creciente" | "decreciente" | "constante" | "no", string>;
    desde: (n: number) => string;
    /** Cuando el crecimiento se ve en los términos pero no se ha demostrado. */
    comprobada: string;
    inferior: string;
    superior: string;
    sinCota: string;
    parcial: string;
    serie: string;
    avisos: Record<"estimado" | "masSencilla" | "sinRegla" | "noEsta" | "noEntero" | "converge" | "diverge" | "sinLimite", string>;
    errores: Record<"cantidad" | "progresion" | "indice", (linea: string) => EtiquetaVelo>
      & Record<"sinInicial" | "desconocida" | "simbolo" | "sinTermino", (nombre: string, linea: string) => EtiquetaVelo>
      & Record<"vacio" | "cabecera", EtiquetaVelo>;
  };
  contorno: {
    readonly lienzo: string;
    readonly mostrar: string;
    readonly aspectos: Readonly<Record<AspectoContorno, string>>;
    readonly errores: Readonly<Record<CodigoContorno, (dato: string) => EtiquetaVelo>> & { readonly cabecera: EtiquetaVelo };
  };
  edo: Readonly<Record<
    "lienzo" | "chip" | "anadir" | "fase" | "curvas" | "tipo" | "general" | "singulares" | "salvo" | "particular" | "equilibrios" | "valoresPropios" | "metodo" | "calculado" | "error" | "corta" | "faltaCondicion" | "sinHallar", string>> & {
    tipos: Readonly<Record<TipoEdo, string>>;
    reglas: Readonly<Record<ReglaEdo, string>>;
    clases: Readonly<Record<ClaseEquilibrio, string>>;
    notas: Readonly<Record<NotaEdo, string>>;
    metodos: Readonly<Record<NombreMetodo, string>>;
    /** El mayor paso con que el error no crece. */
    tope: (h: string) => string;
    errores: Readonly<Record<CodigoEdo, (dato: string) => EtiquetaVelo>> & { readonly cabecera: EtiquetaVelo };
  };
  calculadora: Readonly<Record<
    "nombre" | "abrir" | "escribe" | "ejemplo" | "grados" | "radianes" | "teclado" | "limpiar" | "copiar" | "copiado" | "insertar" | "cerrar" | "borrar" | "mover" | "masTeclas", string>>;
  lenguaje: { fallas: Readonly<Record<CodigoFalla, (dato: string) => string>> };
  algoritmo: Readonly<Record<
    "hoja" | "barra" | "opciones" | "deshacer" | "rellenar" | "meterFila" | "quitarFila" | "meterColumna" | "quitarColumna" | "pegar" | "cierto" | "falso" | "indeciso" | "sobran" | "pasos" | "inicio" | "anterior" | "reproducir" | "siguiente" | "grafica" | "sinPuntos" | "enBlanco", string>> & {
    readonly paso: (a: string, b: string) => string;
    readonly cortados: (a: string) => string;
    readonly vacio: { readonly titulo: string; readonly detalle: string };
    readonly plantillas: Readonly<Record<"cuadratica" | "euclides" | "newton" | "biseccion" | "interes", string>>;
  };
  tensor: {
    readonly nombres: Readonly<Record<"metric" | "inverse" | "christoffel" | "riemann" | "ricci" | "scalar" | "einstein" | "weyl" | "kretschmann" | "geodesics" | "volume" | "change", string>>;
    readonly fallas: Readonly<Record<"sinCoordenadas" | "sinMetrica" | "formaMetrica" | "noSimetrica" | "degenerada" | "ilegible" | "repetido" | "libres" | "desconocido" | "reservado" | "indices" | "dimension" | "pocas" | "cuantas" | "conFunciones" | "limite", (a: string) => string>>;
    readonly duda: string; readonly faltan: (a: string) => string; readonly convenio: string; readonly anadir: string;
    readonly vacio: { readonly titulo: string; readonly detalle: string };
    readonly plantillas: Readonly<Record<"polares" | "esfera" | "toro" | "schwarzschild" | "flrw", string>>;
  };
  algebra: {
    chip: string;
    mas: string;
    grafica: string;
    copiar: string;
    copiado: string;
    /** El grupo de letras de una ecuación con varias: la elegida es la que se despeja. */
    letra: string;
    resultado: string;
    descartadas: string;
    complejas: string;
    valores: string;
    /** Las que no están ya en `procedimiento.reglas`. */
    acciones: Record<Exclude<Accion, "simplificar" | "factorizar" | "desarrollar" | "separar" | "cuadrado">, string>;
    motivos: Record<DescartadaTarjeta["motivo"], string>;
    notas: Record<Exclude<NotaTarjeta, "ventana">, string>;
    ventana: (desde: string, hasta: string) => string;
    reglas: Record<Exclude<ReglaEcuacion, "factorComun" | "desarrollar" | "formulaCuadratica" | "identidadTrigonometrica" | "formarCuadrado">, string>;
    vacio: EtiquetaVelo;
    cabecera: EtiquetaVelo;
    fallas: Record<"desconocida" | "letra" | "restriccion", (palabra: string) => string> & Record<Exclude<FallaTarjeta["tipo"], "desconocida" | "letra" | "restriccion">, string>;
  };
  complejo: {
    lienzo: string;
    chip: string;
    opciones: string;
    formas: Record<import("../complejos/latex").Forma, string>;
    real: string;
    imaginaria: string;
    modulo: string;
    argumento: string;
    conjugado: string;
    raices: string;
    potencias: string;
    soluciones: string;
    /** Ángulo entre una raíz y la siguiente. */
    separacion: string;
    anadir: string;
    errores: {
      vacio: EtiquetaVelo;
      desconocido: (nombre: string, linea: string) => EtiquetaVelo;
      division: (linea: string) => EtiquetaVelo;
      sinIncognita: (linea: string) => EtiquetaVelo;
      incalculable: (linea: string) => EtiquetaVelo;
      cantidad: (linea: string) => EtiquetaVelo;
      cabecera: EtiquetaVelo;
    };
  };
  geo: {
    chip: string;
    lienzo: string;
    guardar: string;
    deshacer: string;
    lados: Record<"equilatero" | "isosceles" | "escaleno", string>;
    angulos: Record<"acutangulo" | "rectangulo" | "obtusangulo", string>;
    alineados: string;
    formas: Record<"convexo" | "concavo" | "cruzado", string>;
    perimetro: string;
    area: string;
    diametro: string;
    puntos: string;
    paralela: string;
    perpendicular: string;
    sinCorte: (nombre: string) => string;
    semiperimetro: string;
    centros: Record<Centro, string>;
    /** Qué cumple cada centro; se lee tras su nombre. */
    propiedades: Record<Centro, string>;
    /** Una y varias. */
    lineas: Record<LineaFigura, readonly [string, string]>;
    cuadrilateros: Record<TipoCuadrilatero, string>;
    /** Por su número de lados. */
    poligonos: Readonly<Record<5 | 6 | 7 | 8 | 9 | 10 | 12, string>>;
    poligono: (lados: number) => string;
    regular: string;
    /** Uno y varios. */
    clasesAngulo: Record<ClaseAngulo, readonly [string, string]>;
    notas: Record<"sinCircunscrito" | "sinInscrito" | "sinRegular" | "sinAltura" | "sinTangente" | "sinComplemento" | "sinSuplemento", string>;
    circulo: Record<ClaseArco | "corona" | "cuerda" | "tangente" | "tangentes" | "inscrito" | "abarcado" | "alCentro" | "potencia", string>;
    sinToque: (nombre: string) => string;
    fuera: (nombre: string) => string;
    circulos: Record<CirculoNotable, string>;
    transformar: string;
    transformaciones: Record<ClaseTransformacion, string>;
    razon: string;
    /** A dónde va un punto cualquiera, `(x, y) → …`. */
    regla: string;
    conserva: Record<"isometria" | "semejanza", string>;
    relaciones: Record<Relacion | "tales" | "division", string>;
    copias: Record<Relacion, string>;
    /** `otra` es una fórmula entre `$`. */
    comparar: (otra: string) => string;
    criterio: string;
    /** Las siglas de cada criterio, o `—` si en el idioma no se usan. */
    criterios: Record<CriterioTriangulos, string>;
    /** En qué se basa, en una frase. `otro` vale para figuras de más de tres lados. */
    porque: { congruentes: Record<"LLL" | "LAL" | "ALA" | "AAL" | "HC" | "otro", string>; semejantes: Record<"LLL" | "LAL" | "AA" | "otro", string> };
    sinRelacion: Record<Relacion | "soloSemejantes", string>;
    tiposAngulo: Record<TipoAngulo, string>;
    unidadesAngulo: Record<"grados" | "sexagesimal" | "radianes" | "coterminal", string>;
    parejas: Record<ParejaAngulos | "titulo", string>;
    derivados: Record<DerivadoAngulo | "transportador", string>;
    anadirAngulo: string;
    homologos: string;
    ladoComun: string;
    /** Por qué, con los mismos tres datos, un triángulo queda fuera: el ángulo no está entre los lados, o el lado no toca a los dos ángulos. */
    motivo: Record<"angulo" | "lado", (figura: string, dato: string, a: string, b: string) => string>;
    proporcion: string;
    pasos: Record<"abrir" | "anterior" | "siguiente" | "cerrar", string>;
    desarrollo: string;
    reglas: Record<"cosenos" | "senos" | "suma" | "pitagoras" | "metricas", string>;
    anadir: string;
    sinEuler: string;
    dosTriangulos: string;
    verOtro: string;
    errores: {
      sinTriangulo: (linea: string) => EtiquetaVelo;
      cualTriangulo: (linea: string) => EtiquetaVelo;
      sinPoligono: (linea: string) => EtiquetaVelo;
      cualPoligono: (linea: string) => EtiquetaVelo;
      sinCirculo: (linea: string) => EtiquetaVelo;
      cualCirculo: (linea: string) => EtiquetaVelo;
      anguloDado: (linea: string) => EtiquetaVelo;
      sinTotal: (linea: string) => EtiquetaVelo;
      sinSolucion: (linea: string) => EtiquetaVelo;
      figuraImposible: string;
      motivosPoligono: Record<Exclude<MotivoPoligono, "positivo">, (detalle: string) => string>;
      imposible: string;
      motivos: Record<MotivoTriangulo, (detalle: string) => string>;
      vacio: EtiquetaVelo;
      ilegible: (linea: string) => EtiquetaVelo;
      repetido: (nombre: string) => EtiquetaVelo;
      desconocido: (nombre: string, linea: string) => EtiquetaVelo;
      radio: (linea: string) => EtiquetaVelo;
      cabecera: EtiquetaVelo;
    };
  };
  /**
   * Contenido del panel ⓘ de _vector. El bloque en sí no tiene interfaz —ni opciones, ni
   * chips, ni avisos—, así que estas son sus ÚNICAS cadenas: las de un panel que describe lo
   * que se deduce de lo escrito. Los nombres (`v`, `AB`) no se traducen, claro: los escribe el
   * autor de la nota.
   */
  vector: {
    /**
     * Selector de las fórmulas escritas; «ambas» solo para dos entradas y con sitio.
     */
    vistas: {
      escrito: string;
      entrePuntos: string;
      opciones: string;
      ambas: string;
    };
    info: {
      chip: string;
      /** Título de la sección de una pareja: «Entre u y v». */
      entre: (a: string, b: string) => string;
      modulo: string;
      direccion: string;
      posicion: string;
      unitario: string;
      escalar: string;
      angulo: string;
      determinante: string;
      areaParalelogramo: string;
      areaTriangulo: string;
      perpendiculares: string;
      paralelos: string;
      distancia: string;
      puntoMedio: string;
    };
  };
  /** Avisos del bloque _trig. El parser los produce SIN traducir (tipo + fragmento
   *  culpable) y el host los redacta aquí, que es donde vive el idioma. */
  trig: {
    anguloNoValido: (expr: string) => string;
    /** Casillas del panel: qué razones se dibujan sobre la figura (ninguna, alguna o las tres). */
    componentes: {
      chip: string;
      seno: string;
      coseno: string;
      tangente: string;
    };
    /** Contenido del panel ⓘ. */
    info: {
      chip: string;
      seccionRazones: string;
      seccionMedida: string;
      seccionPosicion: string;
      seccionRelacionados: string;
      grados: string;
      radianes: string;
      /** Rótulo de la fila que sitúa el lado terminal. NO es «cuadrante»: los mismos ocho
       *  valores cubren los cuatro cuadrantes y los cuatro semiejes. */
      ladoTerminal: string;
      posicion: Record<
        "I" | "II" | "III" | "IV" | "ejeX+" | "ejeX-" | "ejeY+" | "ejeY-", string
      >;
      referencia: string;
      vueltas: string;
      coterminal: string;
      arco: string;
      sector: string;
      complementario: string;
      suplementario: string;
      opuesto: string;
      antipoda: string;
      noDefinida: string;
    };
  };
}
