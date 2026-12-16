// Español

import { MOTIVOS_DIVERGENCIA } from "../engine/analysis/areaBajoRama";
import type { Textos } from "./textos";

export const ES: Textos = {
  aviso: { cargado: "¡LMath se ha cargado correctamente!" },
  calculo: { calculando: "Calculando…", noDisponible: "No se pudo completar el cálculo.", limite: "El cálculo superó su límite.", precision: "No se alcanzó la precisión necesaria." },
  ajustes: {
    transformaciones: "Transformaciones",
    despejarAuto: {
      etiqueta: "Despejar automáticamente",
      detalle:
        "Al renderizar una ecuación, muestra directamente el resultado despejado " +
        "(y = f(x)) sin pulsar «Despejar». El botón «Despejar» se oculta del panel.",
    },
    plano: "Plano",
    unidadesEjes: {
      nombre: "Unidades de los ejes",
      detalle: "Números, múltiplos de π, Ambos (alterna entre los dos según el zoom) o Auto (π solo en los bloques con trigonometría). Cuando los ejes usan π, y con Ambos, la cuadrícula mantiene la proporción 1:1.",
      numeros: "Números", pi: "Múltiplos de π", ambos: "Ambos", auto: "Auto (π con trigonometría)",
    },
    bloquearLimites: {
      etiqueta: "Bloquear los límites escritos",
      detalle: "Cuando un bloque declara sus límites en el encabezado, como en _graph(-4,4:-3,2), el desplazamiento y el zoom se quedan dentro de ellos: se puede acercar y moverse, pero no alejarse más allá. Un bloque puede cambiarlo con lock o free en su encabezado, por ejemplo _graph(-4,4:-3,2; free).",
    },
    puntosNotables: {
      etiqueta: "Mostrar puntos notables",
      detalle:
        "Pinta en el plano los marcadores de raíces, vértices, intersecciones con el eje y y las " +
        "soluciones (cruces) de los sistemas. Al desactivarlo el plano queda limpio: " +
        "el resumen ⓘ los sigue listando, y el cursor en cruz y el seguimiento de curva no cambian.",
    },
    encuadreAuto: {
      etiqueta: "Encuadre automático",
      detalle:
        "Acerca la vista inicial cuando la curva es acotada y deja mucho plano vacío " +
        "(corazón, lemniscata, astroide…). Solo acerca, nunca aleja: si la curva llega al " +
        "borde de la vista se deja el encuadre de siempre. La vista queda centrada en el " +
        "origen y es a la que vuelve la tecla de restaurar.",
    },
    trig: {
      seccion: "Círculo trigonométrico",
      unidad: {
        etiqueta: "Unidad angular",
        detalle:
          "Unidad con la que se ROTULAN los ángulos en los bloques _trig (marcas, lectura " +
          "y panel), y en el panel ⓘ de _vector, que no tiene chip propio. Es solo " +
          "presentación: lo que escribes en un bloque se lee siempre igual —un número sin unidad " +
          "se interpreta en radianes y ° indica grados explícitamente—, así que cambiar esto nunca altera el significado " +
          "de una expresión ya escrita.",
      },
      opcionGrados: "Grados",
      opcionRadianes: "Radianes",
      opcionGradianes: "Gradianes",
      iman: {
        etiqueta: "Ajuste a ángulos notables",
        detalle:
          "Al arrastrar el punto por la circunferencia, se pega a los ángulos notables " +
          "(múltiplos de 15°). Manteniendo Alt se arrastra libre sin tener que desactivarlo.",
      },
    },
    fuente: {
      seccion: "Texto",
      nombre: "Fuente de los textos",
      detalle: "Letra de los textos de LMath: botones, paneles y rótulos de los ejes. Las fórmulas matemáticas conservan la suya.",
      opciones: {
        lora: "Lora (predeterminada)", interface: "Fuente de la interfaz de Obsidian", text: "Fuente del texto de las notas",
        monospace: "Fuente monoespaciada", custom: "Otra fuente instalada",
      },
      personalizada: {
        etiqueta: "Nombre de la fuente",
        detalle: "Escríbelo como aparece en tu sistema, por ejemplo Georgia. Si no está instalada, se usa la de la interfaz.",
      },
    },
    idioma: {
      seccion: "Idioma",
      nombre: "Idioma",
      desc:
        "Idioma de la interfaz del plugin (etiquetas, botones y mensajes). Todos los ajustes " +
        "de esta pestaña se aplican al momento: los bloques que estén a la vista se rehacen, " +
        "y eso devuelve su zoom y su vista al punto de partida.",
      opcionSistema: "Seguir el idioma del sistema",
      opcionObsidian: "Seguir el idioma de Obsidian",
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
  canvasNoDisponible: "Error: Canvas 2D no disponible",
  limitesVista: {
    titulo: "Límites de vista no válidos",
    formato: "Usa _graph(x1,x2:y1,y2) en el encabezado. Por ejemplo: _graph(-4,4:3,-2).",
    valores: "Los cuatro límites deben ser números finitos que formen intervalos representables. Usa punto para los decimales.",
    orden: "En cada eje, los dos límites deben ser distintos; en una línea dom: el mínimo va primero.",
    duplicada: "Declara los límites una sola vez: en el encabezado o en una línea dom:.",
    opcion: "Opción del encabezado desconocida o repetida. Usa los límites x1,x2:y1,y2, una unidad (numbers, pi, both, auto) y lock o free, separados por punto y coma. Por ejemplo: _graph(-4,4:-3,2; pi; lock).",
  },
  menuBloque: {
    chip: "Ajustes del bloque",
    titulo: "Ajustes del bloque",
    ejes: "Ejes",
    global: "Global",
    globalDetalle: "Usar el ajuste general del plugin",
    numeros: "Números",
    pi: "Múltiplos de π",
    ambos: "Ambos",
    auto: "Auto",
    vista: "Vista",
    vistaAutomatica: "Automática (se ajusta a las curvas)",
    fijarVista: "Fijar esta vista",
    quitarVista: "Quitar",
    ayudaVista: "Vista previa en vivo: arrástrala o usa la rueda y pulsa «Fijar esta vista» para guardar ese encuadre.",
    bloquear: "Bloquear la vista",
    bloquearDetalle: "El zoom y el desplazamiento no salen de los límites",
    bloquearSinVista: "Fija una vista para poder bloquearla",
    curvas: "Curvas",
    curva: (n: number) => `Curva ${n}`,
    colorAuto: "Automático",
    colores: ["Azul", "Naranja", "Verde", "Morado", "Rojo", "Cian"],
    trazos: { solid: "Continua", dashed: "Discontinua", dotted: "Punteada" },
    grosores: { thin: "Fina", normal: "Normal", thick: "Gruesa" },
    curvaCompartida: "Comparte línea con otra ecuación: edítala en el código.",
    cabeceraIlegible: "La cabecera del bloque tiene un error. Corrígela en el código para usar estos ajustes.",
    sinNota: "Este bloque no está en una nota editable.",
    noEscrito: "La nota cambió mientras tanto; no se escribió nada.",
    pestanaEcuaciones: "Ecuaciones",
    pestanaParametros: "Parámetros",
    ecuacionesAyuda: "Una ecuación por línea. Se guarda en la nota al dejar de escribir.",
    limites: "Límites exactos",
    aplicar: "Aplicar",
    limitesInvalidos: "Cada eje necesita dos números distintos.",
    desde: "desde",
    hasta: "hasta",
    dominio: "Dibujar solo en",
    dominioInvalido: "No se pudo aplicar ese intervalo. Revisa los extremos o edítalo en Ecuaciones.",
    sinCurvas: "Escribe una ecuación para ajustar su curva.",
    parametrosVacio: "No hay parámetros. Un parámetro como A = 1 aparece en el bloque como deslizador.",
    nombre: "nombre",
    valor: "valor",
    nuevoParametro: "Nuevo parámetro",
    anadir: "Añadir",
    borrar: (nombre: string) => `Borrar ${nombre}`,
    parametroInvalido: "Nombre o valor no válido (x e y no pueden ser parámetros, ni repetirse un nombre).",
    cercaEnCodigo: "Una línea con ``` cerraría el bloque; no se guardó.",
    copiarImagen: "Copiar imagen",
    guardarPng: "Guardar PNG",
    copiarCodigo: "Copiar código",
    imagenCopiada: "Imagen copiada.",
    codigoCopiado: "Código copiado.",
    imagenGuardada: (ruta: string) => `Imagen guardada en ${ruta}`,
    noExportado: "No se pudo exportar.",
  },
  botones: {
    vistaInicial: "Vista inicial (deshace zoom y desplazamiento)",
    acercar: "Acercar (zoom +)",
    alejar: "Alejar (zoom −)",
    carril: "Seguimiento de curva: recorrer la curva con A/D, zoom con W/S (Shift = precisión)",
    seleccionarEcuacion: (n) => `Seleccionar ecuación ${n}`,
    solucionesSistema: "Soluciones del sistema",
    resumenNotables: "Resumen de puntos notables",
    parametros: "Deslizadores de parámetros",
    resumenIntegral: "Sobre esta integral",
    resumenDerivada: "Qué dice la derivada de f",
    original: "Original",
    verFormula: "Ver la fórmula",
    verPlano: "Ver el plano",
    verCirculo: "Ver el círculo",
    cerrarFormula: "Ocultar la fórmula",
    editarBloque: "Editar el bloque",
    transformaciones: "Transformaciones",
    cerrarMenu: "Cerrar menú",
    reproducir: "Reproducir (recorrer el círculo)",
    pausar: "Pausar",
    despejarY: "Despejar y",
    operador: "Operador",
    derivadaEvaluada: "Derivada evaluada",
    derivada: "Derivada",
    operadorYDerivada: "Operador y derivada",
    primitivaEvaluada: "Primitiva evaluada",
    primitiva: "Primitiva",
    operadorYPrimitiva: "Operador y primitiva",
  },
  crosshair: {
    indefinido: "indefinido",
  },
  solucion: {
    sinSistema: "No hay ningún sistema. Escribe al menos dos ecuaciones (una por línea).",
    sistemaIncompleto:
      "Sistema incompleto: falta al menos una ecuación. Un sistema necesita como " +
      "mínimo dos ecuaciones y dos incógnitas.",
    infinitasCoinciden:
      "Infinitas soluciones: las curvas coinciden en un tramo (son la misma).",
    infinitasPeriodico:
      "Infinitas soluciones: el sistema es periódico (las soluciones se repiten sin fin).",
    sinSolucion: "Las curvas no se cortan.",
    sinSolucionNumerica: "No se encontraron soluciones.",
    unaSolucion: "Solución:",
    nSoluciones: (n) => `Soluciones (${n}):`,
    yMas: (n) => `… y ${n} más`,
    enIntervalo: (min, max, variable) => `Buscadas en ${min} ≤ ${variable} ≤ ${max}.`,
    noResoluble: "Este sistema no se puede resolver de forma exacta; no se enumeran soluciones.",
    parcial: "Alguna pareja de curvas no se ha podido resolver: puede haber más soluciones.",
    sinSolucionParcial:
      "No se han encontrado soluciones, pero alguna pareja de curvas no se ha podido resolver: que no se listen no significa que no existan.",
  },
  resumen: {
    raicesEstimadas: "Estimaciones en [-10,10] (conjunto sin certificar):",
    noRaicesEstimadas: "El muestreo no detectó raíces.",

    raicesIntervalo: (intervalo) => `Raíces en $${intervalo}$:`,
    noRaicesIntervalo: "No hay raíces en este intervalo.",
    raicesParcial: "Búsqueda parcial: quedan regiones sin resolver.",
    raicesNoCertificadas: "No se pudo certificar el conjunto de raíces.",
    raicesCalculando: "Comprobando raíces…",

    interseccionesYInfinitas: "Intersecciones con el eje y: infinitas",
    interseccionesYDemasiadas: "Intersecciones con el eje y: demasiadas para mostrar",
    interseccionY: (punto) => `Intersección con el eje y: $${punto}$`,
    noCortaY: "No corta el eje y",
    raicesInfinitas: "Raíces: infinitas",
    raicesDemasiadas: "Raíces: demasiadas para mostrar",
    raicesPrefijo: "Raíces: ",
    raicesAproximadasPrefijo: "Raíces (aprox.): ",
    noRaices: "No hay raíces reales",
    verticesInfinitos: "Vértices: infinitos",
    verticesDemasiados: "Vértices: demasiados para mostrar",
    noVertices: "No hay vértices",
    vertice: (punto) => `Vértice: $${punto}$`,
    identicamenteCero: "Todos los valores de x son raíces (función idénticamente cero).",
    interseccionYNoDefinida:
      "Intersección con el eje y: no definida (discontinuidad en $x = 0$)",
    verticeMin: (punto) => `Vértice mínimo: $${punto}$`,
    verticeMax: (punto) => `Vértice máximo: $${punto}$`,
    sinDeterminar: "Hay puntos notables que el motor no ha podido determinar.",
  },
  polar: {
    titulo: "Curva polar",
    periodo: (p) => `Se repite cada $${p}$`,
    ordenRotacional: (n) => `Simetría rotacional de orden ${n}`,
    simetriasPrefijo: "Simetría: ",
    simetriaPolo: "respecto al polo",
    simetriaEjePolar: "respecto al eje polar",
    simetriaVertical: "respecto a $\\theta = \\frac{\\pi}{2}$",
    rangoRadial: (min, max) => `Radio: $${min} \\le r \\le ${max}$`,
    radioConstante: (r) => `Radio constante $r = ${r}$`,
    cambiaSigno: "r cambia de signo: la curva pasa al lado opuesto del polo",
    extremosEn: (thetaMax, thetaMin) =>
      `Máximo en $\\theta = ${thetaMax}$, mínimo en $\\theta = ${thetaMin}$`,
    masMultiplos: (texto, periodo) => `${texto} $\\left(+\\,k\\cdot ${periodo}\\right)$`,
    pasaPorPolo: (angulos) => `Pasa por el polo en $\\theta = ${angulos}$`,
    noPasaPorPolo: "No pasa por el polo",
    poloDemasiados: "Pasa por el polo muchas veces",
    areaBarrida: (area, intervalo) => `Área barrida en $${intervalo}$: $${area}$`,
    patron: {
      circunferenciaCentrada: "circunferencia centrada en el polo",
      circunferenciaPorPolo: "circunferencia que pasa por el polo",
      rosa: (petalos) => `rosa de ${petalos} pétalos`,
      cardioide: "cardioide",
      limaconLazo: "limaçon con lazo interior",
      limaconHoyuelo: "limaçon con hoyuelo",
      limaconConvexo: "limaçon convexo",
    },
  },
  parametrica: {
    titulo: "Curva paramétrica",
    intervalo: (a, b) => `$${a} \\le t \\le ${b}$`,
    cerrada: "cerrada",
    periodo: (p) => `periodo $${p}$`,
    periodoExcede: (p) => `periodo $${p}$: solo se dibuja una parte de la curva`,
    caja: (xMin, xMax, yMin, yMax) =>
      `$${xMin} \\le x \\le ${xMax}$,  $${yMin} \\le y \\le ${yMax}$`,
    pasaPorOrigen: "Pasa por el origen",
    simetriasPrefijo: "Simetría: ",
    simetriaOrigen: "respecto al origen",
    simetriaEjeX: "respecto al eje x",
    simetriaEjeY: "respecto al eje y",
    autointersecciones: (n) => `Autointersecciones: ${n}`,
    sinAutointersecciones: "No presenta autointersecciones",
    longitud: (l) => `Longitud: $${l}$`,
    areaAlgebraica: (a) => `Área algebraica: $${a}$`,
    familia: {
      lissajous: (a, b, desfase) => `Lissajous ${a}:${b}, desfase $${desfase}$`,
      elipse: "elipse",
      circunferencia: "circunferencia",
    },
  },
  integral: {
    titulo: "Integral definida",
    impropia: (variable, x) => `impropia en $${variable} = ${x}$, converge`,
    intervalo: (a, b, variable) => `$${a} \\le ${variable} \\le ${b}$`,
    intervaloVacio: "Intervalo vacío: la integral es 0 por definición",
    limitesInvertidos: "Los límites están escritos al revés: el valor cambia de signo",
    valorPrefijo: "Valor: ",
    valorEsArea: "el área bajo la curva",
    valorBajoEje: "la curva se queda bajo el eje, así que el valor es negativo",
    valorFirmado: "área con signo: lo que queda bajo el eje resta",
    integrandoNulo: "El integrando es nulo en todo el intervalo",
    cruces: (variable, lista) => `Cruza el eje en $${variable} = ${lista}$`,
    crucesMuchos: "Cruza el eje muchas veces",
    areaPositiva: (area) => `Área positiva: $${area}$`,
    areaNegativa: (area) => `Área negativa: $${area}$`,
    promedio: (v) => `Valor medio: $${v}$`,
  },
  derivada: {
    titulo: "Derivada",
    pendienteEn0: (m) => `Pendiente en $x = 0$: $${m}$`,
    criticoUno: (item) => `Punto crítico: ${item}`,
    criticosPrefijo: "Puntos críticos:",
    criticoItem: (x, tipo) => `$x = ${x}$ (${tipo})`,
    tipo: {
      maximo: "máximo local",
      minimo: "mínimo local",
      estacionario: "punto estacionario",
      esquina: "punto angular",
      cuspide: "cúspide",
      tangenteVertical: "tangente vertical",
    },
    criticosInfinitos: "Infinitos puntos críticos (periódica)",
    criticosDemasiados: "Demasiados puntos críticos para listarlos",
    creciente: (intervalo) => `Creciente en $${intervalo}$`,
    decreciente: (intervalo) => `Decreciente en $${intervalo}$`,
    inflexionUna: (x) => `Punto de inflexión: $x = ${x}$`,
    inflexionesPrefijo: "Puntos de inflexión:",
    inflexionesInfinitas: "Infinitos puntos de inflexión (periódica)",
    inflexionesDemasiadas: "Demasiados puntos de inflexión para listarlos",
    noDerivableUno: (x) => `No derivable en $x = ${x}$`,
    noDerivablesPrefijo: "No derivable en:",
    punto: (x) => `$x = ${x}$`,
    rangoAnalisis: (a, b) => `Analizado en $${a} \\le x \\le ${b}$`,
  },
  parametros: {
    mando: (nombre) => `Valor de ${nombre}`,
  },
  velo: {
    expresionNoValida: { etiqueta: "Expresión no válida", detalle: "Revisa los paréntesis, operadores y argumentos de las funciones." },
    simboloNoSoportado: "Símbolo no soportado",
    simbolosNoSoportados: "Símbolos no soportados",
    simboloDetalle: (lista) =>
      `El motor no reconoce ${lista}. Reescribe la expresión sin ese símbolo ` +
      "(o usa su equivalente: \\cdot, \\times, \\div, \\pm, \\sqrt, \\frac…).",
    restriccionAjena: (escrita, propia) => ({
      etiqueta: "Restricción sobre otra variable",
      detalle:
        `La restricción de dominio acota ${escrita}, pero este bloque se dibuja en ${propia}. ` +
        `Escribe el intervalo en ${propia}, o no queda nada que dibujar.`,
    }),
    restriccionIlegible: (texto) => ({
      etiqueta: "Restricción de dominio ilegible",
      detalle:
        `${texto} no es un intervalo que este bloque sepa leer. Escríbelo como {a ≤ x ≤ b}, ` +
        "{x ≥ a} o {x ≤ b}, con números o constantes con nombre (\\pi, e, \\infty) en los extremos.",
    }),
    restriccionVacia: (variable, min, max) => ({
      etiqueta: "Intervalo vacío",
      detalle:
        `La restricción pide ${variable} ≥ ${min} y ${variable} ≤ ${max} a la vez, así que no ` +
        "queda ningún punto. Si los extremos están al revés, intercámbialos.",
    }),
    integrandoNoValido: {
      etiqueta: "Integrando no válido",
      detalle:
        "El integrando debe ser una función de x. Una ecuación (curva implícita, " +
        "con `=` o con `y`) no se integra: grafícala en un bloque _graph.",
    },
    sinIntegral: {
      etiqueta: "Sin integral",
      detalle: "Escribe una integral definida en LaTeX, p. ej. \\int_{a}^{b} f(x)\\,dx.",
    },
    sinSistema: {
      etiqueta: "Sin sistema",
      detalle: "Escribe un sistema de ecuaciones, una por línea (mínimo dos).",
    },
    sistemaIncompleto: {
      etiqueta: "Sistema incompleto",
      detalle:
        "Falta al menos una ecuación: un sistema necesita como mínimo dos ecuaciones " +
        "y dos incógnitas.",
    },
    sinFuncion: {
      etiqueta: "Sin función",
      detalle: "Escribe una expresión matemática para graficar.",
    },
    sinVector: {
      etiqueta: "Sin vector",
      detalle: "Escribe un vector por línea, por ejemplo v = (3, 2).",
    },
    nadaQueDibujar: {
      etiqueta: "Nada que dibujar",
      detalle:
        "Lo que has escrito se muestra arriba. Para dibujar una flecha hace falta un " +
        "vector con componentes numéricas, como v = (3, 2).",
    },
    motivosDivergencia: MOTIVOS_DIVERGENCIA,
  },
  vector: {
    vistas: {
      escrito: "Lo que declara el bloque",
      entrePuntos: "Vector entre los puntos",
      opciones: "Fórmulas del bloque",
      ambas: "Ambas fórmulas",
    },
    info: {
      chip: "Detalles de los vectores",
      entre: (a, b) => `Entre ${a} y ${b}`,
      modulo: "Módulo",
      direccion: "Dirección",
      // No «Cuadrante»: los mismos ocho valores cubren cuadrantes Y semiejes, igual que en el
      // círculo, de donde se toman ya traducidos.
      posicion: "Posición",
      unitario: "Vector unitario",
      escalar: "Producto escalar",
      angulo: "Ángulo",
      determinante: "Determinante",
      areaParalelogramo: "Área del paralelogramo",
      areaTriangulo: "Área del triángulo",
      perpendiculares: "Perpendiculares",
      paralelos: "Paralelos",
      distancia: "Distancia",
      puntoMedio: "Punto medio",
    },
  },
  trig: {
    anguloNoValido: (expr) => `No es un ángulo válido: «${expr}»`,
    // Se conserva la notación de LMath (`sin`, `cos`, `tan`) para que coincida con la
    // tabla, la fórmula y el panel ⓘ. Los nombres de las funciones sí son localizables.
    componentes: {
      chip: "Componentes", seno: "sin (y)", coseno: "cos (x)", tangente: "tan",
    },
    info: {
      chip: "Detalles del ángulo",
      seccionRazones: "Las seis razones trigonométricas",
      seccionMedida: "Medida del ángulo",
      seccionPosicion: "Posición en la circunferencia",
      seccionRelacionados: "Ángulos relacionados",
      grados: "Grados",
      radianes: "Radianes",
      ladoTerminal: "Lado terminal",
      posicion: {
        "I": "Cuadrante I",
        "II": "Cuadrante II",
        "III": "Cuadrante III",
        "IV": "Cuadrante IV",
        "ejeX+": "Eje X positivo",
        "ejeX-": "Eje X negativo",
        "ejeY+": "Eje Y positivo",
        "ejeY-": "Eje Y negativo",
      },
      referencia: "Ángulo de referencia",
      vueltas: "Vueltas completas",
      coterminal: "Ángulo coterminal principal",
      arco: "Longitud de arco",
      sector: "Área del sector",
      complementario: "Complementario",
      suplementario: "Suplementario",
      opuesto: "Opuesto",
      antipoda: "Antípoda",
      pitagorica: "sin²θ + cos²θ",
      pitagoricaNota: "comprobación numérica",
      noDefinida: "no definida",
    },
  },
};
