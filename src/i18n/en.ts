// Inglés (idioma por defecto)

import type { EtiquetaVelo, Textos } from "./textos";

export const EN: Textos = {
  aviso: { cargado: "LMath loaded successfully!" },
  calculo: { calculando: "Calculating…", noDisponible: "The calculation is unavailable.", limite: "The calculation exceeded its limit.", precision: "The required accuracy was not reached." },
  ajustes: {
    transformaciones: "Transformations",
    despejarAuto: {
      etiqueta: "Solve automatically",
      detalle:
        "When rendering an equation, show the solved result (y = f(x)) directly " +
        "without pressing “Solve”. The “Solve” button is hidden from the panel.",
    },
    plano: "Plane",
    unidadesEjes: {
      nombre: "Axis units",
      detalle: "Numbers, multiples of π, Both (switches between them as you zoom) or Auto (π only in blocks with trigonometry). When the axes use π, and with Both, the grid keeps a 1:1 aspect ratio.",
      numeros: "Numbers", pi: "Multiples of π", ambos: "Both", auto: "Auto (π with trigonometry)",
    },
    bloquearLimites: {
      etiqueta: "Lock written view limits",
      detalle: "When a block declares its limits in the header, as in _graph(-4,4:-3,2), panning and zooming stay inside them: you can zoom in and move around, but not out past them. A block can override this with lock or free in its header, for example _graph(-4,4:-3,2; free).",
    },
    puntosNotables: {
      etiqueta: "Show notable points",
      detalle:
        "Draws the markers for roots, vertices, y-intercepts and the solutions " +
        "(crossings) of systems on the plane. When disabled the plane stays clean: " +
        "the ⓘ summary still lists them, and the crosshair and curve trace do not change.",
    },
    encuadreAuto: {
      etiqueta: "Automatic framing",
      detalle:
        "Zooms the initial view in when the curve is bounded and leaves a lot of empty " +
        "plane (heart, lemniscate, astroid…). It only zooms in, never out: if the curve " +
        "reaches the edge of the view the usual framing is kept. The view stays centered " +
        "on the origin and is the one the restore key returns to.",
    },
    trig: {
      seccion: "Unit circle",
      unidad: {
        etiqueta: "Angle unit",
        detalle:
          "Unit used to LABEL angles in _trig blocks (marks, readout and panel), and in the " +
          "ⓘ panel of _vector, which has no chip of its own. It is presentation only: what " +
          "you write in a block is always read the same way — a bare number is radians and ° " +
          "is explicit — so switching this never changes the meaning of an expression you " +
          "already wrote.",
      },
      opcionGrados: "Degrees",
      opcionRadianes: "Radians",
      opcionGradianes: "Gradians",
      iman: {
        etiqueta: "Snap to notable angles",
        detalle:
          "While dragging the point around the circle, snap to notable angles (multiples of " +
          "15°). Hold Alt to drag freely without turning it off.",
      },
    },
    fuente: {
      seccion: "Text",
      nombre: "Text font",
      detalle: "Font for LMath's texts: buttons, panels and axis labels. Math formulas keep their own.",
      opciones: {
        lora: "Lora (default)", interface: "Obsidian interface font", text: "Note text font",
        monospace: "Monospace font", custom: "Another installed font",
      },
      personalizada: {
        etiqueta: "Font name",
        detalle: "Written as your system lists it, for example Georgia. If it is not installed, the interface font is used.",
      },
    },
    idioma: {
      seccion: "Language",
      nombre: "Language",
      desc:
        "Language of the plugin interface (labels, buttons and messages). Every setting on " +
        "this tab applies immediately: blocks already on screen rebuild themselves, which " +
        "returns their zoom and their view to the starting point.",
      opcionSistema: "Follow system language",
      opcionObsidian: "Follow Obsidian's language",
      opcionEn: "English",
      opcionEs: "Español",
      opcionPt: "Português",
      opcionDe: "Deutsch",
      opcionZhCn: "简体中文",
      opcionHi: "हिन्दी",
      opcionRu: "Русский",
      opcionId: "Bahasa Indonesia",
      opcionJa: "日本語",
      opcionKo: "한국어",
      opcionFr: "Français",
      opcionAr: "العربية",
      opcionIt: "Italiano",
      opcionTr: "Türkçe",
    },
  },
  canvasNoDisponible: "Error: Canvas 2D not available",
  limitesVista: {
    titulo: "Invalid view limits",
    formato: "Use _graph(x1,x2:y1,y2) as the block header. For example: _graph(-4,4:3,-2).",
    valores: "All four limits must be finite numbers forming representable intervals. Use a dot for decimals.",
    orden: "On each axis, the two limits must be different; in a dom: line the minimum goes first.",
    duplicada: "Declare limits only once: in the header or on a dom: line.",
    opcion: "Unknown or repeated header option. Use the limits x1,x2:y1,y2, one unit (numbers, pi, both, auto) and lock or free, separated by semicolons. For example: _graph(-4,4:-3,2; pi; lock).",
  },
  menuBloque: {
    chip: "Block settings",
    titulo: "Block settings",
    ejes: "Axes",
    global: "Global",
    globalDetalle: "Use the plugin's general setting",
    numeros: "Numbers",
    pi: "Multiples of π",
    ambos: "Both",
    auto: "Auto",
    vista: "View",
    vistaAutomatica: "Automatic (fits the curves)",
    fijarVista: "Pin this view",
    quitarVista: "Remove",
    ayudaVista: "Live preview: drag it or use the wheel, then press “Pin this view” to save that view.",
    bloquear: "Lock the view",
    bloquearDetalle: "Zoom and pan stay within the limits",
    bloquearSinVista: "Pin a view to be able to lock it",
    curvas: "Curves",
    curva: (n: number) => `Curve ${n}`,
    colorAuto: "Automatic",
    colores: ["Blue", "Orange", "Green", "Purple", "Red", "Cyan"],
    trazos: { solid: "Solid", dashed: "Dashed", dotted: "Dotted" },
    grosores: { thin: "Thin", normal: "Normal", thick: "Thick" },
    curvaCompartida: "Shares a line with another equation: edit it in the code.",
    cabeceraIlegible: "The block header has an error. Fix it in the code to use these settings.",
    sinNota: "This block is not in an editable note.",
    noEscrito: "The note changed in the meantime; nothing was written.",
    pestanaEcuaciones: "Equations",
    pestanaParametros: "Parameters",
    ecuacionesAyuda: "One equation per line. Saved to the note when you stop typing.",
    limites: "Exact limits",
    aplicar: "Apply",
    limitesInvalidos: "Each axis needs two different numbers.",
    desde: "from",
    hasta: "to",
    dominio: "Draw only on",
    dominioInvalido: "That interval could not be applied. Check the ends or edit it under Equations.",
    sinCurvas: "Write an equation to style its curve.",
    parametrosVacio: "No parameters yet. A parameter such as A = 1 shows up in the block as a slider.",
    nombre: "name",
    valor: "value",
    nuevoParametro: "New parameter",
    anadir: "Add",
    borrar: (nombre: string) => `Delete ${nombre}`,
    parametroInvalido: "Invalid name or value (x and y cannot be parameters, and names cannot repeat).",
    cercaEnCodigo: "A line with ``` would close the block; nothing was saved.",
    copiarImagen: "Copy image",
    guardarPng: "Save PNG",
    copiarCodigo: "Copy code",
    imagenCopiada: "Image copied.",
    codigoCopiado: "Code copied.",
    imagenGuardada: (ruta: string) => `Image saved to ${ruta}`,
    noExportado: "Could not export.",
  },
  botones: {
    vistaInicial: "Initial view (undo zoom and pan)",
    acercar: "Zoom in (+)",
    alejar: "Zoom out (−)",
    carril: "Curve trace: follow the curve with A/D, zoom with W/S (Shift = precision)",
    seleccionarEcuacion: (n) => `Select equation ${n}`,
    solucionesSistema: "System solutions",
    resumenNotables: "Notable points summary",
    parametros: "Parameter sliders",
    resumenIntegral: "About this integral",
    resumenDerivada: "What the derivative says about f",
    original: "Original",
    verFormula: "Show the formula",
    verPlano: "Show the plane",
    verCirculo: "Show the circle",
    cerrarFormula: "Hide the formula",
    editarBloque: "Edit the block",
    transformaciones: "Transformations",
    cerrarMenu: "Close menu",
    reproducir: "Play (sweep the circle)",
    pausar: "Pause",
    despejarY: "Solve for y",
    operador: "Operator",
    derivadaEvaluada: "Evaluated derivative",
    derivada: "Derivative",
    operadorYDerivada: "Operator and derivative",
    primitivaEvaluada: "Evaluated antiderivative",
    primitiva: "Antiderivative",
    operadorYPrimitiva: "Operator and antiderivative",
  },
  crosshair: {
    indefinido: "undefined",
  },
  solucion: {
    sinSistema: "There is no system. Write at least two equations (one per line).",
    sistemaIncompleto:
      "Incomplete system: at least one equation is missing. A system needs at least " +
      "two equations and two unknowns.",
    infinitasCoinciden:
      "Infinitely many solutions: the curves coincide over a stretch (they are the same).",
    infinitasPeriodico:
      "Infinitely many solutions: the system is periodic (the solutions repeat endlessly).",
    sinSolucion: "The curves do not meet.",
    sinSolucionNumerica: "No solutions found.",
    unaSolucion: "Solution:",
    nSoluciones: (n) => `Solutions (${n}):`,
    yMas: (n) => `… and ${n} more`,
    enIntervalo: (min, max, variable) => `Searched over ${min} ≤ ${variable} ≤ ${max}.`,
    noResoluble: "This system cannot be solved exactly; no solutions are listed.",
    parcial: "Some pair of curves could not be solved: there may be more solutions.",
    sinSolucionParcial:
      "No solutions were found, but some pair of curves could not be solved: not being listed does not mean they do not exist.",
  },
  resumen: {
    raicesEstimadas: "Estimates in [-10,10] (uncertified set):",
    noRaicesEstimadas: "Sampling did not detect roots.",

    raicesIntervalo: (intervalo) => `Roots in $${intervalo}$:`,
    noRaicesIntervalo: "No roots in this interval.",
    raicesParcial: "Partial search: some regions remain unresolved.",
    raicesNoCertificadas: "The root set could not be certified.",
    raicesCalculando: "Checking roots…",

    interseccionesYInfinitas: "y-axis intercepts: infinitely many",
    interseccionesYDemasiadas: "y-axis intercepts: too many to show",
    interseccionY: (punto) => `y-intercept: $${punto}$`,
    noCortaY: "Does not intersect the y-axis",
    raicesInfinitas: "Roots: infinitely many",
    raicesDemasiadas: "Roots: too many to show",
    raicesPrefijo: "Roots: ",
    raicesAproximadasPrefijo: "Roots (approx.): ",
    noRaices: "No real roots",
    verticesInfinitos: "Vertices: infinitely many",
    verticesDemasiados: "Vertices: too many to show",
    noVertices: "No vertices",
    vertice: (punto) => `Vertex: $${punto}$`,
    identicamenteCero: "Every value of x is a root (identically zero function).",
    interseccionYNoDefinida: "y-intercept: undefined (discontinuity at $x = 0$)",
    verticeMin: (punto) => `Minimum vertex: $${punto}$`,
    verticeMax: (punto) => `Maximum vertex: $${punto}$`,
    sinDeterminar: "Some notable points could not be determined.",
  },
  polar: {
    titulo: "Polar curve",
    periodo: (p) => `Repeats every $${p}$`,
    ordenRotacional: (n) => `${n}-fold rotational symmetry`,
    simetriasPrefijo: "Symmetry: ",
    simetriaPolo: "about the pole",
    simetriaEjePolar: "about the polar axis",
    simetriaVertical: "about $\\theta = \\frac{\\pi}{2}$",
    rangoRadial: (min, max) => `Radius: $${min} \\le r \\le ${max}$`,
    radioConstante: (r) => `Constant radius $r = ${r}$`,
    cambiaSigno: "r changes sign: the curve crosses to the opposite side of the pole",
    extremosEn: (thetaMax, thetaMin) =>
      `Max at $\\theta = ${thetaMax}$, min at $\\theta = ${thetaMin}$`,
    masMultiplos: (texto, periodo) => `${texto} $\\left(+\\,k\\cdot ${periodo}\\right)$`,
    pasaPorPolo: (angulos) => `Passes through the pole at $\\theta = ${angulos}$`,
    noPasaPorPolo: "Does not pass through the pole",
    poloDemasiados: "Passes through the pole many times",
    areaBarrida: (area, intervalo) => `Swept area over $${intervalo}$: $${area}$`,
    patron: {
      circunferenciaCentrada: "circle centred on the pole",
      circunferenciaPorPolo: "circle through the pole",
      rosa: (petalos) => `rose curve with ${petalos} petals`,
      cardioide: "cardioid",
      limaconLazo: "limaçon with an inner loop",
      limaconHoyuelo: "dimpled limaçon",
      limaconConvexo: "convex limaçon",
    },
  },
  parametrica: {
    titulo: "Parametric curve",
    intervalo: (a, b) => `$${a} \\le t \\le ${b}$`,
    cerrada: "closed",
    periodo: (p) => `period $${p}$`,
    periodoExcede: (p) => `period $${p}$: only part of the curve is drawn`,
    caja: (xMin, xMax, yMin, yMax) =>
      `$${xMin} \\le x \\le ${xMax}$,  $${yMin} \\le y \\le ${yMax}$`,
    pasaPorOrigen: "Passes through the origin",
    simetriasPrefijo: "Symmetry: ",
    simetriaOrigen: "about the origin",
    simetriaEjeX: "about the x axis",
    simetriaEjeY: "about the y axis",
    autointersecciones: (n) => `Self-intersections: ${n}`,
    sinAutointersecciones: "Has no self-intersections",
    longitud: (l) => `Length: $${l}$`,
    areaAlgebraica: (a) => `Algebraic area: $${a}$`,
    familia: {
      lissajous: (a, b, desfase) => `Lissajous ${a}:${b}, phase $${desfase}$`,
      elipse: "ellipse",
      circunferencia: "circle",
    },
  },
  integral: {
    titulo: "Definite integral",
    impropia: (variable, x) => `improper at $${variable} = ${x}$, converges`,
    intervalo: (a, b, variable) => `$${a} \\le ${variable} \\le ${b}$`,
    intervaloVacio: "Empty interval: the integral is 0 by definition",
    limitesInvertidos: "Limits are written in reverse order: the value changes sign",
    valorPrefijo: "Value: ",
    valorEsArea: "the area under the curve",
    valorBajoEje: "the curve stays below the axis, so the value is negative",
    valorFirmado: "signed area: the parts below the axis subtract",
    integrandoNulo: "The integrand is zero throughout the interval",
    cruces: (variable, lista) => `Crosses the axis at $${variable} = ${lista}$`,
    crucesMuchos: "Crosses the axis many times",
    areaPositiva: (area) => `Positive area: $${area}$`,
    areaNegativa: (area) => `Negative area: $${area}$`,
    promedio: (v) => `Average value: $${v}$`,
  },
  derivada: {
    titulo: "Derivative",
    pendienteEn0: (m) => `Slope at $x = 0$: $${m}$`,
    criticoUno: (item) => `Critical point: ${item}`,
    criticosPrefijo: "Critical points:",
    criticoItem: (x, tipo) => `$x = ${x}$ (${tipo})`,
    tipo: {
      maximo: "local maximum",
      minimo: "local minimum",
      estacionario: "stationary point",
      esquina: "corner",
      cuspide: "cusp",
      tangenteVertical: "vertical tangent",
    },
    criticosInfinitos: "Infinitely many critical points (periodic)",
    criticosDemasiados: "Too many critical points to list",
    creciente: (intervalo) => `Increasing on $${intervalo}$`,
    decreciente: (intervalo) => `Decreasing on $${intervalo}$`,
    inflexionUna: (x) => `Inflection point: $x = ${x}$`,
    inflexionesPrefijo: "Inflection points:",
    inflexionesInfinitas: "Infinitely many inflection points (periodic)",
    inflexionesDemasiadas: "Too many inflection points to list",
    noDerivableUno: (x) => `Not differentiable at $x = ${x}$`,
    noDerivablesPrefijo: "Not differentiable at:",
    punto: (x) => `$x = ${x}$`,
    rangoAnalisis: (a, b) => `Analysed on $${a} \\le x \\le ${b}$`,
  },
  parametros: {
    mando: (nombre) => `Value of ${nombre}`,
  },
  velo: {
    expresionNoValida: { etiqueta: "Invalid expression", detalle: "Check the parentheses, operators and function arguments." },
    simboloNoSoportado: "Unsupported symbol",
    simbolosNoSoportados: "Unsupported symbols",
    simboloDetalle: (lista) =>
      `The engine does not recognize ${lista}. Rewrite the expression without that ` +
      "symbol (or use its equivalent: \\cdot, \\times, \\div, \\pm, \\sqrt, \\frac…).",
    // Se nombran las DOS variables —la escrita y la del bloque— porque el arreglo está en esa
    // diferencia, y decir solo «restricción no válida» dejaría al autor buscando el error en
    // los números del intervalo, que están bien.
    restriccionAjena: (escrita, propia) => ({
      etiqueta: "Restriction on another variable",
      detalle:
        `The domain restriction bounds ${escrita}, but this block is drawn in ${propia}. ` +
        `Write the interval in ${propia}, or nothing is left to draw.`,
    }),
    // Se cita el grupo TAL COMO SE ESCRIBIÓ: el fallo está en un extremo concreto y verlo entre
    // comillas es lo que lo señala. Decir solo «restricción no válida» dejaría al autor mirando
    // el comparador, que casi siempre está bien.
    restriccionIlegible: (texto) => ({
      etiqueta: "Unreadable domain restriction",
      detalle:
        `${texto} is not an interval this block can read. Write it as {a ≤ x ≤ b}, {x ≥ a} ` +
        "or {x ≤ b}, with numbers or named constants (\\pi, e, \\infty) at the ends.",
    }),
    // El intervalo se LEE bien: lo que no existe es su contenido. Se dicen los dos extremos en el
    // orden en que quedaron, porque el error casi siempre es haberlos escrito al revés.
    restriccionVacia: (variable, min, max) => ({
      etiqueta: "Empty interval",
      detalle:
        `The restriction asks for ${variable} ≥ ${min} and ${variable} ≤ ${max} at the same ` +
        "time, so no point qualifies. Swap the ends if you meant the other way round.",
    }),
    integrandoNoValido: {
      etiqueta: "Invalid integrand",
      detalle:
        "The integrand must be a function of x. An equation (implicit curve, with `=` " +
        "or with `y`) is not integrated: graph it in an _graph block.",
    },
    sinIntegral: {
      etiqueta: "No integral",
      detalle: "Write a definite integral in LaTeX, e.g. \\int_{a}^{b} f(x)\\,dx.",
    },
    sinSistema: {
      etiqueta: "No system",
      detalle: "Write a system of equations, one per line (at least two).",
    },
    sistemaIncompleto: {
      etiqueta: "Incomplete system",
      detalle:
        "At least one equation is missing: a system needs at least two equations " +
        "and two unknowns.",
    },
    sinFuncion: {
      etiqueta: "No function",
      detalle: "Write a math expression to graph.",
    },
    sinVector: {
      etiqueta: "No vector",
      detalle: "Write one vector per line, for example v = (3, 2).",
    },
    nadaQueDibujar: {
      etiqueta: "Nothing to draw",
      detalle:
        "What you wrote is typeset above. To draw an arrow, a vector needs numeric " +
        "components, like v = (3, 2).",
    },
    motivosDivergencia: {
      primitivaPeriodica:
        "The periodic antiderivative has no limit at the infinite endpoint, so the integral does not converge in the ordinary sense.",
      primitivaSinLimite:
        "The antiderivative has no finite limit at the infinite endpoint, so the integral does not converge in the ordinary sense.",
      poloInterior:
        "A real pole inside the interval keeps the integral from converging in the ordinary sense.",
      racionalLenta:
        "The rational function does not decay fast enough at an infinite endpoint.",
      poloValorAbsoluto:
        "A rational pole inside an absolute value keeps the integral from converging in the ordinary sense.",
      poloTrigInterior:
        "An exact trigonometric pole inside the interval keeps the integral from converging in the ordinary sense.",
      poloExtremo:
        "A pole at an endpoint keeps the integral from converging in the ordinary sense.",
      poloTrigExtremo:
        "An exact trigonometric pole at an endpoint keeps the integral from converging in the ordinary sense.",
    },
  },
  vector: {
    vistas: {
      escrito: "What the block declares",
      entrePuntos: "Vector between the points",
      opciones: "Block formulas",
      ambas: "Both formulas",
    },
    info: {
      chip: "Vector details",
      entre: (a, b) => `Between ${a} and ${b}`,
      modulo: "Magnitude",
      direccion: "Direction",
      // No «Quadrant»: los mismos ocho valores cubren cuadrantes Y semiejes, igual que en el
      // círculo, de donde se toman ya traducidos.
      posicion: "Position",
      unitario: "Unit vector",
      escalar: "Dot product",
      angulo: "Angle",
      determinante: "Determinant",
      areaParalelogramo: "Parallelogram area",
      areaTriangulo: "Triangle area",
      perpendiculares: "Perpendicular",
      paralelos: "Parallel",
      distancia: "Distance",
      puntoMedio: "Midpoint",
    },
  },
  trig: {
    anguloNoValido: (expr) => `Not a valid angle: “${expr}”`,
    // Abreviadas, y en minúscula: son las mismas tres palabras que encabezan la tabla de la
    // lectura, justo encima. Escritas distinto (`Sine` arriba, `sin` abajo) parecerían dos cosas.
    // El eje entre paréntesis es lo único que la casilla añade sobre el nombre: dice DÓNDE se lee
    // esa razón en el plano, que es la mitad de lo que el dibujo enseña.
    componentes: {
      chip: "Components", seno: "sin (y)", coseno: "cos (x)", tangente: "tan",
    },
    info: {
      chip: "Angle details",
      seccionRazones: "The six trigonometric ratios",
      seccionMedida: "Angle measure",
      seccionPosicion: "Position on the circle",
      seccionRelacionados: "Related angles",
      grados: "Degrees",
      radianes: "Radians",
      ladoTerminal: "Terminal side",
      posicion: {
        "I": "Quadrant I",
        "II": "Quadrant II",
        "III": "Quadrant III",
        "IV": "Quadrant IV",
        "ejeX+": "Positive x-axis",
        "ejeX-": "Negative x-axis",
        "ejeY+": "Positive y-axis",
        "ejeY-": "Negative y-axis",
      },
      referencia: "Reference angle",
      vueltas: "Complete turns",
      coterminal: "Principal coterminal angle",
      arco: "Arc length",
      sector: "Sector area",
      complementario: "Complementary",
      suplementario: "Supplementary",
      opuesto: "Opposite",
      antipoda: "Antipodal",
      pitagorica: "sin²θ + cos²θ",
      pitagoricaNota: "checked numerically",
      noDefinida: "undefined",
    },
  },
};

// Traducciones al INGLÉS de las etiquetas del velo que produce el NÚCLEO (motor), indexadas
// por su texto CANÓNICO en español (el que fijan los tests). En español se devuelven tal
// cual (el núcleo ya las produce en ese idioma), así que solo se necesita el mapa es→en.
export const VELO_NUCLEO_EN: Record<string, EtiquetaVelo> = {
  "Indefinida": {
    etiqueta: "Undefined",
    detalle: "The expression is not defined over ℝ.",
  },
  "No definida en ℝ": {
    etiqueta: "Not defined over ℝ",
    detalle: "The expression produces complex values and cannot be represented on the real plane.",
  },
  "Indeterminada": {
    etiqueta: "Indeterminate",
    detalle: "The expression produces an indeterminate form.",
  },
  "Integral divergente": {
    etiqueta: "Divergent integral",
    detalle: "The integral does not converge.",
  },
  "Fuera de dominio": {
    etiqueta: "Out of domain",
    detalle: "The integration interval falls outside the function's real domain.",
  },
  "Límites no numéricos": {
    etiqueta: "Non-numeric limits",
    detalle: "The integration limits do not evaluate to a real number.",
  },
};
