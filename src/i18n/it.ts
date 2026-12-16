// i18n · Italiano
import type { EtiquetaVelo, Textos } from "./textos";

export const IT: Textos = {
  aviso: { cargado: "LMath caricato correttamente!" },
  calculo: {
    calculando: "Calcolo in corso…",
    noDisponible: "Il calcolo non è disponibile.",
    limite: "Il calcolo ha superato il limite.",
    precision: "La precisione richiesta non è stata raggiunta.",
  },
  ajustes: {
    transformaciones: "Trasformazioni",
    despejarAuto: {
      etiqueta: "Risolvi automaticamente",
      detalle:
        "Durante il rendering di un’equazione, mostra direttamente il risultato risolto " +
        "(y = f(x)) senza premere «Risolvi». Il pulsante «Risolvi» viene nascosto dal pannello.",
    },
    plano: "Piano",
    unidadesEjes: {
      nombre: "Unità degli assi",
      detalle:
        "Numeri, multipli di π, Entrambi (alterna in base allo zoom) o Auto (π solo nei blocchi con trigonometria). Quando gli assi usano π, e con «Entrambi», la griglia mantiene il rapporto 1:1.",
      numeros: "Numeri",
      pi: "Multipli di π",
      ambos: "Entrambi", auto: "Auto (π con trigonometria)",
    },
    bloquearLimites: {
      etiqueta: "Blocca i limiti scritti",
      detalle: "Quando un blocco dichiara i suoi limiti nell’intestazione, come in _graph(-4,4:-3,2), spostamento e zoom restano al loro interno: si può ingrandire e muoversi, ma non rimpicciolire oltre. Un blocco può cambiarlo con lock o free nell’intestazione, per esempio _graph(-4,4:-3,2; free).",
    },
    puntosNotables: {
      etiqueta: "Mostra i punti notevoli",
      detalle:
        "Disegna sul piano gli indicatori di radici, vertici, intercette con l’asse y e " +
        "soluzioni (intersezioni) dei sistemi. Se disattivato, il piano resta pulito: " +
        "il riepilogo ⓘ continua a elencarli e il mirino e la traccia della curva non cambiano.",
    },
    encuadreAuto: {
      etiqueta: "Inquadratura automatica",
      detalle:
        "Ingrandisce la vista iniziale quando la curva è limitata e lascia molto piano vuoto " +
        "(cuore, lemniscata, astroide…). Ingrandisce soltanto, non riduce mai: se la curva " +
        "raggiunge il bordo della vista, viene mantenuta l’inquadratura abituale. La vista " +
        "resta centrata sull’origine ed è quella a cui torna il tasto di ripristino.",
    },
    trig: {
      seccion: "Circonferenza goniometrica",
      unidad: {
        etiqueta: "Unità angolare",
        detalle:
          "Unità usata per ETICHETTARE gli angoli nei blocchi _trig (tacche, lettura e pannello) " +
          "e nel pannello ⓘ di _vector, che non ha un pulsante dedicato. Riguarda solo la " +
          "presentazione: ciò che si scrive in un blocco viene sempre letto allo stesso modo — " +
          "un numero senza unità sono radianti e ° indica esplicitamente i gradi — quindi " +
          "cambiare questa impostazione non modifica il significato di un’espressione già scritta.",
      },
      opcionGrados: "Gradi",
      opcionRadianes: "Radianti",
      opcionGradianes: "Gradi centesimali",
      iman: {
        etiqueta: "Aggancio agli angoli notevoli",
        detalle:
          "Durante il trascinamento del punto sulla circonferenza, si aggancia agli angoli " +
          "notevoli (multipli di 15°). Tieni premuto Alt per trascinare liberamente senza " +
          "disattivare questa impostazione.",
      },
    },
    fuente: {
      seccion: "Testo",
      nombre: "Carattere dei testi",
      detalle: "Carattere dei testi di LMath: pulsanti, pannelli ed etichette degli assi. Le formule matematiche mantengono il proprio.",
      opciones: {
        lora: "Lora (predefinito)", interface: "Carattere dell’interfaccia di Obsidian", text: "Carattere del testo delle note",
        monospace: "Carattere a spaziatura fissa", custom: "Altro carattere installato",
      },
      personalizada: {
        etiqueta: "Nome del carattere",
        detalle: "Scrivilo come appare nel sistema, per esempio Georgia. Se non è installato, si usa quello dell’interfaccia.",
      },
    },
    idioma: {
      seccion: "Lingua",
      nombre: "Lingua",
      desc:
        "Lingua dell’interfaccia del plugin (etichette, pulsanti e messaggi). Ogni impostazione " +
        "di questa scheda si applica subito: i blocchi già visualizzati vengono ricostruiti, " +
        "riportando lo zoom e la vista al punto di partenza.",
      opcionSistema: "Segui la lingua del sistema",
      opcionObsidian: "Segui la lingua di Obsidian",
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
  canvasNoDisponible: "Errore: Canvas 2D non disponibile",
  limitesVista: {
    titulo: "Limiti di visualizzazione non validi",
    formato: "Usa _graph(x1,x2:y1,y2) come intestazione del blocco. Per esempio: _graph(-4,4:3,-2).",
    valores: "Tutti e quattro i limiti devono essere numeri finiti che formano intervalli rappresentabili. Usa il punto per i decimali.",
    orden: "Su ciascun asse, i due limiti devono essere diversi; in una riga dom: il minimo va per primo.",
    duplicada: "Dichiara i limiti una sola volta: nell’intestazione o su una riga dom:.",
    opcion: "Opzione dell’intestazione sconosciuta o ripetuta. Usa i limiti x1,x2:y1,y2, un’unità (numbers, pi, both, auto) e lock o free, separati da punto e virgola. Per esempio: _graph(-4,4:-3,2; pi; lock).",
  },
  menuBloque: {
    chip: "Impostazioni del blocco",
    titulo: "Impostazioni del blocco",
    ejes: "Assi",
    global: "Globale",
    globalDetalle: "Usa l'impostazione generale del plugin",
    numeros: "Numeri",
    pi: "Multipli di π",
    ambos: "Entrambi",
    auto: "Auto",
    vista: "Vista",
    vistaAutomatica: "Automatica (si adatta alle curve)",
    fijarVista: "Fissa questa vista",
    quitarVista: "Rimuovi",
    ayudaVista: "Anteprima dal vivo: trascinala o usa la rotella, poi «Fissa questa vista» salva quell’inquadratura.",
    bloquear: "Blocca la vista",
    bloquearDetalle: "Zoom e spostamento restano entro i limiti",
    bloquearSinVista: "Fissa una vista per poterla bloccare",
    curvas: "Curve",
    curva: (n: number) => `Curva ${n}`,
    colorAuto: "Automatico",
    colores: ["Blu", "Arancione", "Verde", "Viola", "Rosso", "Ciano"],
    trazos: { solid: "Continua", dashed: "Tratteggiata", dotted: "Punteggiata" },
    grosores: { thin: "Sottile", normal: "Normale", thick: "Spessa" },
    curvaCompartida: "Condivide la riga con un'altra equazione: modificala nel codice.",
    cabeceraIlegible: "L'intestazione del blocco contiene un errore. Correggila nel codice per usare queste impostazioni.",
    sinNota: "Questo blocco non è in una nota modificabile.",
    noEscrito: "La nota è cambiata nel frattempo; non è stato scritto nulla.",
    pestanaEcuaciones: "Equazioni",
    pestanaParametros: "Parametri",
    ecuacionesAyuda: "Un’equazione per riga. Viene salvata nella nota quando smetti di scrivere.",
    limites: "Limiti esatti",
    aplicar: "Applica",
    limitesInvalidos: "Ogni asse richiede due numeri diversi.",
    desde: "da",
    hasta: "a",
    dominio: "Disegna solo su",
    dominioInvalido: "Impossibile applicare quell’intervallo. Controlla gli estremi o modificalo in Equazioni.",
    sinCurvas: "Scrivi un’equazione per regolarne la curva.",
    parametrosVacio: "Nessun parametro. Un parametro come A = 1 compare nel blocco come cursore.",
    nombre: "nome",
    valor: "valore",
    nuevoParametro: "Nuovo parametro",
    anadir: "Aggiungi",
    borrar: (nombre: string) => `Elimina ${nombre}`,
    parametroInvalido: "Nome o valore non valido (x e y non possono essere parametri e i nomi non possono ripetersi).",
    cercaEnCodigo: "Una riga con ``` chiuderebbe il blocco; non è stato salvato nulla.",
    copiarImagen: "Copia immagine",
    guardarPng: "Salva PNG",
    copiarCodigo: "Copia codice",
    imagenCopiada: "Immagine copiata.",
    codigoCopiado: "Codice copiato.",
    imagenGuardada: (ruta: string) => `Immagine salvata in ${ruta}`,
    noExportado: "Impossibile esportare.",
  },
  botones: {
    vistaInicial: "Vista iniziale (annulla zoom e spostamento)",
    acercar: "Ingrandisci (+)",
    alejar: "Riduci (−)",
    carril: "Traccia curva: segui la curva con A/D, ingrandisci con W/S (Maiusc = precisione)",
    seleccionarEcuacion: (n) => `Seleziona l’equazione ${n}`,
    solucionesSistema: "Soluzioni del sistema",
    resumenNotables: "Riepilogo dei punti notevoli",
    parametros: "Cursori dei parametri",
    resumenIntegral: "Informazioni su questo integrale",
    resumenDerivada: "Che cosa dice la derivata su f",
    original: "Originale",
    verFormula: "Mostra la formula",
    verPlano: "Mostra il piano",
    verCirculo: "Mostra la circonferenza",
    cerrarFormula: "Nascondi la formula",
    editarBloque: "Modifica il blocco",
    transformaciones: "Trasformazioni",
    cerrarMenu: "Chiudi menu",
    reproducir: "Riproduci (percorri la circonferenza)",
    pausar: "Pausa",
    despejarY: "Risolvi rispetto a y",
    operador: "Operatore",
    derivadaEvaluada: "Derivata calcolata",
    derivada: "Derivata",
    operadorYDerivada: "Operatore e derivata",
    primitivaEvaluada: "Primitiva calcolata",
    primitiva: "Primitiva",
    operadorYPrimitiva: "Operatore e primitiva",
  },
  crosshair: {
    indefinido: "non definito",
  },
  solucion: {
    sinSistema: "Non c’è alcun sistema. Scrivi almeno due equazioni (una per riga).",
    sistemaIncompleto:
      "Sistema incompleto: manca almeno un’equazione. Un sistema richiede almeno due " +
      "equazioni e due incognite.",
    infinitasCoinciden:
      "Infinite soluzioni: le curve coincidono su un tratto (sono la stessa curva).",
    infinitasPeriodico:
      "Infinite soluzioni: il sistema è periodico (le soluzioni si ripetono all’infinito).",
    sinSolucion: "Le curve non si incontrano.",
    sinSolucionNumerica: "Nessuna soluzione trovata.",
    unaSolucion: "Soluzione:",
    nSoluciones: (n) => `Soluzioni (${n}):`,
    yMas: (n) => `… e altre ${n}`,
    enIntervalo: (min, max, variable) => `Ricerca in ${min} ≤ ${variable} ≤ ${max}.`,
    noResoluble: "Questo sistema non può essere risolto esattamente; non viene elencata alcuna soluzione.",
    parcial: "Alcune coppie di curve non sono state risolte: potrebbero esserci altre soluzioni.",
    sinSolucionParcial:
      "Non sono state trovate soluzioni, ma alcune coppie di curve non sono state risolte: " +
      "la loro assenza dall’elenco non significa che non esistano.",
  },
  resumen: {
    raicesEstimadas: "Stime in [-10,10] (insieme non certificato):",
    noRaicesEstimadas: "Il campionamento non ha rilevato radici.",

    raicesIntervalo: (intervalo) => `Radici in $${intervalo}$:`,
    noRaicesIntervalo: "Nessuna radice in questo intervallo.",
    raicesParcial: "Ricerca parziale: alcune regioni restano irrisolte.",
    raicesNoCertificadas: "Non è stato possibile certificare l’insieme delle radici.",
    raicesCalculando: "Verifica delle radici…",

    interseccionesYInfinitas: "Intercette con l’asse y: infinite",
    interseccionesYDemasiadas: "Intercette con l’asse y: troppe da mostrare",
    interseccionY: (punto) => `Intercetta con l’asse y: $${punto}$`,
    noCortaY: "Non interseca l’asse y",
    raicesInfinitas: "Radici: infinite",
    raicesDemasiadas: "Radici: troppe da mostrare",
    raicesPrefijo: "Radici: ",
    raicesAproximadasPrefijo: "Radici (approx.): ",
    noRaices: "Nessuna radice reale",
    verticesInfinitos: "Vertici: infiniti",
    verticesDemasiados: "Vertici: troppi da mostrare",
    noVertices: "Nessun vertice",
    vertice: (punto) => `Vertice: $${punto}$`,
    identicamenteCero: "Ogni valore di x è una radice (funzione identicamente nulla).",
    interseccionYNoDefinida: "Intercetta con l’asse y: non definita (discontinuità in $x = 0$)",
    verticeMin: (punto) => `Vertice minimo: $${punto}$`,
    verticeMax: (punto) => `Vertice massimo: $${punto}$`,
    sinDeterminar: "Alcuni punti notevoli non sono stati determinati.",
  },
  polar: {
    titulo: "Curva polare",
    periodo: (p) => `Si ripete ogni $${p}$`,
    ordenRotacional: (n) => `Simmetria rotazionale di ordine ${n}`,
    simetriasPrefijo: "Simmetria: ",
    simetriaPolo: "rispetto al polo",
    simetriaEjePolar: "rispetto all’asse polare",
    simetriaVertical: "rispetto a $\\theta = \\frac{\\pi}{2}$",
    rangoRadial: (min, max) => `Raggio: $${min} \\le r \\le ${max}$`,
    radioConstante: (r) => `Raggio costante $r = ${r}$`,
    cambiaSigno: "r cambia segno: la curva passa dalla parte opposta del polo",
    extremosEn: (thetaMax, thetaMin) =>
      `Massimo in $\\theta = ${thetaMax}$, minimo in $\\theta = ${thetaMin}$`,
    masMultiplos: (texto, periodo) => `${texto} $\\left(+\\,k\\cdot ${periodo}\\right)$`,
    pasaPorPolo: (angulos) => `Passa per il polo in $\\theta = ${angulos}$`,
    noPasaPorPolo: "Non passa per il polo",
    poloDemasiados: "Passa più volte per il polo",
    areaBarrida: (area, intervalo) => `Area spazzata su $${intervalo}$: $${area}$`,
    patron: {
      circunferenciaCentrada: "circonferenza centrata nel polo",
      circunferenciaPorPolo: "circonferenza passante per il polo",
      rosa: (petalos) => `rosa con ${petalos} petali`,
      cardioide: "cardioide",
      limaconLazo: "limaçon con cappio interno",
      limaconHoyuelo: "limaçon incavato",
      limaconConvexo: "limaçon convesso",
    },
  },
  parametrica: {
    titulo: "Curva parametrica",
    intervalo: (a, b) => `$${a} \\le t \\le ${b}$`,
    cerrada: "chiusa",
    periodo: (p) => `periodo $${p}$`,
    periodoExcede: (p) => `periodo $${p}$: viene disegnata solo una parte della curva`,
    caja: (xMin, xMax, yMin, yMax) =>
      `$${xMin} \\le x \\le ${xMax}$,  $${yMin} \\le y \\le ${yMax}$`,
    pasaPorOrigen: "Passa per l’origine",
    simetriasPrefijo: "Simmetria: ",
    simetriaOrigen: "rispetto all’origine",
    simetriaEjeX: "rispetto all’asse x",
    simetriaEjeY: "rispetto all’asse y",
    autointersecciones: (n) => `Autointersezioni: ${n}`,
    sinAutointersecciones: "Nessuna autointersezione",
    longitud: (l) => `Lunghezza: $${l}$`,
    areaAlgebraica: (a) => `Area algebrica: $${a}$`,
    familia: {
      lissajous: (a, b, desfase) => `Lissajous ${a}:${b}, fase $${desfase}$`,
      elipse: "ellisse",
      circunferencia: "circonferenza",
    },
  },
  integral: {
    titulo: "Integrale definito",
    impropia: (variable, x) => `improprio in $${variable} = ${x}$, convergente`,
    intervalo: (a, b, variable) => `$${a} \\le ${variable} \\le ${b}$`,
    intervaloVacio: "Intervallo vuoto: l’integrale vale 0 per definizione",
    limitesInvertidos: "Gli estremi sono scritti in ordine inverso: il valore cambia segno",
    valorPrefijo: "Valore: ",
    valorEsArea: "l’area sotto la curva",
    valorBajoEje: "la curva resta sotto l’asse, quindi il valore è negativo",
    valorFirmado: "area con segno: le parti sotto l’asse si sottraggono",
    integrandoNulo: "L’integranda è nulla su tutto l’intervallo",
    cruces: (variable, lista) => `Interseca l’asse in $${variable} = ${lista}$`,
    crucesMuchos: "Interseca l’asse più volte",
    areaPositiva: (area) => `Area positiva: $${area}$`,
    areaNegativa: (area) => `Area negativa: $${area}$`,
    promedio: (v) => `Valore medio: $${v}$`,
  },
  derivada: {
    titulo: "Derivata",
    pendienteEn0: (m) => `Pendenza in $x = 0$: $${m}$`,
    criticoUno: (item) => `Punto critico: ${item}`,
    criticosPrefijo: "Punti critici:",
    criticoItem: (x, tipo) => `$x = ${x}$ (${tipo})`,
    tipo: {
      maximo: "massimo locale",
      minimo: "minimo locale",
      estacionario: "punto stazionario",
      esquina: "punto angoloso",
      cuspide: "cuspide",
      tangenteVertical: "tangente verticale",
    },
    criticosInfinitos: "Infiniti punti critici (periodico)",
    criticosDemasiados: "Troppi punti critici da elencare",
    creciente: (intervalo) => `Crescente su $${intervalo}$`,
    decreciente: (intervalo) => `Decrescente su $${intervalo}$`,
    inflexionUna: (x) => `Punto di flesso: $x = ${x}$`,
    inflexionesPrefijo: "Punti di flesso:",
    inflexionesInfinitas: "Infiniti punti di flesso (periodico)",
    inflexionesDemasiadas: "Troppi punti di flesso da elencare",
    noDerivableUno: (x) => `Non derivabile in $x = ${x}$`,
    noDerivablesPrefijo: "Non derivabile in:",
    punto: (x) => `$x = ${x}$`,
    rangoAnalisis: (a, b) => `Analizzata su $${a} \\le x \\le ${b}$`,
  },
  parametros: {
    mando: (nombre) => `Valore di ${nombre}`,
  },
  velo: {
    expresionNoValida: { etiqueta: "Espressione non valida", detalle: "Controlla le parentesi, gli operatori e gli argomenti delle funzioni." },
    simboloNoSoportado: "Simbolo non supportato",
    simbolosNoSoportados: "Simboli non supportati",
    simboloDetalle: (lista) =>
      `Il motore non riconosce ${lista}. Riscrivi l’espressione senza quel simbolo ` +
      "(oppure usa il suo equivalente: \\cdot, \\times, \\div, \\pm, \\sqrt, \\frac…).",
    restriccionAjena: (escrita, propia) => ({
      etiqueta: "Restrizione su un’altra variabile",
      detalle:
        `La restrizione del dominio limita ${escrita}, ma questo blocco viene disegnato in ` +
        `${propia}. Scrivi l’intervallo in ${propia}, altrimenti non resta nulla da disegnare.`,
    }),
    restriccionIlegible: (texto) => ({
      etiqueta: "Restrizione del dominio illeggibile",
      detalle:
        `${texto} non è un intervallo che questo blocco riesce a leggere. Scrivilo come ` +
        "{a ≤ x ≤ b}, {x ≥ a} oppure {x ≤ b}, con numeri o costanti denominate " +
        "(\\pi, e, \\infty) agli estremi.",
    }),
    restriccionVacia: (variable, min, max) => ({
      etiqueta: "Intervallo vuoto",
      detalle:
        `La restrizione richiede contemporaneamente ${variable} ≥ ${min} e ${variable} ≤ ${max}, ` +
        "quindi nessun punto la soddisfa. Inverti gli estremi se intendevi il contrario.",
    }),
    integrandoNoValido: {
      etiqueta: "Integranda non valida",
      detalle:
        "L’integranda deve essere una funzione di x. Un’equazione (curva implicita, con `=` " +
        "o con `y`) non si integra: rappresentala in un blocco _graph.",
    },
    sinIntegral: {
      etiqueta: "Nessun integrale",
      detalle: "Scrivi un integrale definito in LaTeX, ad esempio \\int_{a}^{b} f(x)\\,dx.",
    },
    sinSistema: {
      etiqueta: "Nessun sistema",
      detalle: "Scrivi un sistema di equazioni, una per riga (almeno due).",
    },
    sistemaIncompleto: {
      etiqueta: "Sistema incompleto",
      detalle:
        "Manca almeno un’equazione: un sistema richiede almeno due equazioni e due incognite.",
    },
    sinFuncion: {
      etiqueta: "Nessuna funzione",
      detalle: "Scrivi un’espressione matematica da rappresentare.",
    },
    sinVector: {
      etiqueta: "Nessun vettore",
      detalle: "Scrivi un vettore per riga, per esempio v = (3, 2).",
    },
    nadaQueDibujar: {
      etiqueta: "Niente da disegnare",
      detalle:
        "Ciò che hai scritto è composto qui sopra. Per disegnare una freccia, un vettore " +
        "necessita di componenti numeriche, come v = (3, 2).",
    },
    motivosDivergencia: {
      primitivaPeriodica:
        "La primitiva periodica non ha limite all’estremo infinito: l’integrale non converge in senso ordinario.",
      primitivaSinLimite:
        "La primitiva non ha un limite finito all’estremo infinito: l’integrale non converge in senso ordinario.",
      poloInterior:
        "Un polo reale nell’intervallo impedisce all’integrale di convergere in senso ordinario.",
      racionalLenta:
        "La funzione razionale non decresce abbastanza in fretta a un estremo infinito.",
      poloValorAbsoluto:
        "Un polo razionale dentro un valore assoluto impedisce all’integrale di convergere in senso ordinario.",
      poloTrigInterior:
        "Un polo trigonometrico esatto nell’intervallo impedisce all’integrale di convergere in senso ordinario.",
      poloExtremo:
        "Un polo in un estremo impedisce all’integrale di convergere in senso ordinario.",
      poloTrigExtremo:
        "Un polo trigonometrico esatto in un estremo impedisce all’integrale di convergere in senso ordinario.",
    },
  },
  vector: {
    vistas: {
      escrito: "Ciò che dichiara il blocco",
      entrePuntos: "Vettore tra i punti",
      opciones: "Formule del blocco",
      ambas: "Entrambe le formule",
    },
    info: {
      chip: "Dettagli del vettore",
      entre: (a, b) => `Tra ${a} e ${b}`,
      modulo: "Modulo",
      direccion: "Direzione",
      posicion: "Posizione",
      unitario: "Versore",
      escalar: "Prodotto scalare",
      angulo: "Angolo",
      determinante: "Determinante",
      areaParalelogramo: "Area del parallelogramma",
      areaTriangulo: "Area del triangolo",
      perpendiculares: "Perpendicolari",
      paralelos: "Paralleli",
      distancia: "Distanza",
      puntoMedio: "Punto medio",
    },
  },
  trig: {
    anguloNoValido: (expr) => `Angolo non valido: «${expr}»`,
    componentes: {
      chip: "Componenti", seno: "sin (y)", coseno: "cos (x)", tangente: "tan",
    },
    info: {
      chip: "Dettagli dell’angolo",
      seccionRazones: "I sei rapporti trigonometrici",
      seccionMedida: "Misura dell’angolo",
      seccionPosicion: "Posizione sulla circonferenza",
      seccionRelacionados: "Angoli associati",
      grados: "Gradi",
      radianes: "Radianti",
      ladoTerminal: "Lato terminale",
      posicion: {
        "I": "Quadrante I",
        "II": "Quadrante II",
        "III": "Quadrante III",
        "IV": "Quadrante IV",
        "ejeX+": "Semiasse x positivo",
        "ejeX-": "Semiasse x negativo",
        "ejeY+": "Semiasse y positivo",
        "ejeY-": "Semiasse y negativo",
      },
      referencia: "Angolo di riferimento",
      vueltas: "Giri completi",
      coterminal: "Angolo principale coterminale",
      arco: "Lunghezza dell’arco",
      sector: "Area del settore",
      complementario: "Complementare",
      suplementario: "Supplementare",
      opuesto: "Opposto",
      antipoda: "Antipodale",
      pitagorica: "sin²θ + cos²θ",
      pitagoricaNota: "verificata numericamente",
      noDefinida: "non definita",
    },
  },
};

// Núcleo (español canónico) → italiano.
export const VELO_NUCLEO_IT: Record<string, EtiquetaVelo> = {
  "Indefinida": {
    etiqueta: "Non definita",
    detalle: "L’espressione non è definita su ℝ.",
  },
  "No definida en ℝ": {
    etiqueta: "Non definita su ℝ",
    detalle: "L’espressione produce valori complessi e non può essere rappresentata sul piano reale.",
  },
  "Indeterminada": {
    etiqueta: "Indeterminata",
    detalle: "L’espressione produce una forma indeterminata.",
  },
  "Integral divergente": {
    etiqueta: "Integrale divergente",
    detalle: "L’integrale non converge.",
  },
  "Fuera de dominio": {
    etiqueta: "Fuori dominio",
    detalle: "L’intervallo di integrazione cade fuori dal dominio reale della funzione.",
  },
  "Límites no numéricos": {
    etiqueta: "Estremi non numerici",
    detalle: "Gli estremi di integrazione non si valutano in un numero reale.",
  },
};
