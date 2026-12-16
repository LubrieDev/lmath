// i18n · Français
import type { EtiquetaVelo, Textos } from "./textos";

export const FR: Textos = {
  aviso: { cargado: "LMath chargé avec succès !" },
  calculo: {
    calculando: "Calcul en cours…",
    noDisponible: "Le calcul n’est pas disponible.",
    limite: "Le calcul a dépassé sa limite.",
    precision: "La précision requise n’a pas été atteinte.",
  },
  ajustes: {
    transformaciones: "Transformations",
    despejarAuto: {
      etiqueta: "Résoudre automatiquement",
      detalle:
        "Lors du rendu d’une équation, afficher directement le résultat résolu (y = f(x)) " +
        "sans appuyer sur « Résoudre ». Le bouton « Résoudre » est masqué dans le panneau.",
    },
    plano: "Plan",
    unidadesEjes: {
      nombre: "Unités des axes",
      detalle:
        "Nombres, multiples de π, Les deux (alterne selon le zoom) ou Auto (π seulement dans les blocs avec trigonométrie). Quand les axes utilisent π, ainsi qu’avec « Les deux », la grille garde un rapport de 1:1.",
      numeros: "Nombres",
      pi: "Multiples de π",
      ambos: "Les deux", auto: "Auto (π avec trigonométrie)",
    },
    bloquearLimites: {
      etiqueta: "Verrouiller les limites écrites",
      detalle: "Quand un bloc déclare ses limites dans l’en-tête, comme _graph(-4,4:-3,2), le déplacement et le zoom restent à l’intérieur : on peut zoomer et se déplacer, mais pas dézoomer au-delà. Un bloc peut changer ce comportement avec lock ou free dans son en-tête, par exemple _graph(-4,4:-3,2; free).",
    },
    puntosNotables: {
      etiqueta: "Afficher les points remarquables",
      detalle:
        "Trace les marqueurs des racines, des sommets, des ordonnées à l’origine et des " +
        "solutions (intersections) des systèmes sur le plan. Lorsque cette option est " +
        "désactivée, le plan reste net : le résumé ⓘ les liste toujours, et le réticule " +
        "ainsi que le suivi de courbe ne changent pas.",
    },
    encuadreAuto: {
      etiqueta: "Cadrage automatique",
      detalle:
        "Agrandit la vue initiale lorsque la courbe est bornée et laisse beaucoup de plan " +
        "vide (cœur, lemniscate, astroïde…). Il ne fait que zoomer, jamais dézoomer : si la " +
        "courbe atteint le bord de la vue, le cadrage habituel est conservé. La vue reste " +
        "centrée sur l’origine et c’est celle que la touche de restauration retrouve.",
    },
    trig: {
      seccion: "Cercle trigonométrique",
      unidad: {
        etiqueta: "Unité d’angle",
        detalle:
          "Unité utilisée pour ÉTIQUETER les angles dans les blocs _trig (repères, lecture " +
          "et panneau), ainsi que dans le panneau ⓘ de _vector, qui n’a pas de bouton " +
          "propre. Il s’agit uniquement de présentation : ce que vous écrivez dans un bloc " +
          "est toujours lu de la même manière — un nombre seul vaut des radians et ° est " +
          "explicite — donc changer cette option ne modifie jamais le sens d’une expression " +
          "déjà écrite.",
      },
      opcionGrados: "Degrés",
      opcionRadianes: "Radians",
      opcionGradianes: "Grades",
      iman: {
        etiqueta: "Aimantation aux angles remarquables",
        detalle:
          "Pendant le déplacement du point sur le cercle, s’aimante aux angles remarquables " +
          "(multiples de 15°). Maintenez Alt pour déplacer librement sans désactiver cette option.",
      },
    },
    fuente: {
      seccion: "Texte",
      nombre: "Police des textes",
      detalle: "Police des textes de LMath : boutons, panneaux et graduations des axes. Les formules mathématiques gardent la leur.",
      opciones: {
        lora: "Lora (par défaut)", interface: "Police de l’interface d’Obsidian", text: "Police du texte des notes",
        monospace: "Police à chasse fixe", custom: "Autre police installée",
      },
      personalizada: {
        etiqueta: "Nom de la police",
        detalle: "Tel qu’il apparaît dans le système, par exemple Georgia. Si elle n’est pas installée, la police de l’interface est utilisée.",
      },
    },
    idioma: {
      seccion: "Langue",
      nombre: "Langue",
      desc:
        "Langue de l’interface du plugin (libellés, boutons et messages). Tous les réglages " +
        "de cet onglet s’appliquent immédiatement : les blocs déjà affichés sont reconstruits, " +
        "ce qui ramène leur zoom et leur vue au point de départ.",
      opcionSistema: "Suivre la langue du système",
      opcionObsidian: "Suivre la langue d’Obsidian",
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
  canvasNoDisponible: "Erreur : Canvas 2D indisponible",
  limitesVista: {
    titulo: "Limites de vue non valides",
    formato: "Utilisez _graph(x1,x2:y1,y2) comme en-tête du bloc. Par exemple : _graph(-4,4:3,-2).",
    valores: "Les quatre limites doivent être des nombres finis formant des intervalles représentables. Utilisez un point pour les décimales.",
    orden: "Sur chaque axe, les deux limites doivent être différentes ; dans une ligne dom:, la limite minimale vient en premier.",
    duplicada: "Ne déclarez les limites qu’une seule fois : dans l’en-tête ou sur une ligne dom:.",
    opcion: "Option d’en-tête inconnue ou répétée. Utilisez les limites x1,x2:y1,y2, une unité (numbers, pi, both, auto) et lock ou free, séparés par des points-virgules. Par exemple : _graph(-4,4:-3,2; pi; lock).",
  },
  menuBloque: {
    chip: "Réglages du bloc",
    titulo: "Réglages du bloc",
    ejes: "Axes",
    global: "Global",
    globalDetalle: "Utiliser le réglage général du plugin",
    numeros: "Nombres",
    pi: "Multiples de π",
    ambos: "Les deux",
    auto: "Auto",
    vista: "Vue",
    vistaAutomatica: "Automatique (s'adapte aux courbes)",
    fijarVista: "Fixer cette vue",
    quitarVista: "Retirer",
    ayudaVista: "Aperçu en direct : faites-le glisser ou utilisez la molette, puis « Fixer cette vue » enregistre ce cadrage.",
    bloquear: "Verrouiller la vue",
    bloquearDetalle: "Le zoom et le déplacement restent dans les limites",
    bloquearSinVista: "Fixez une vue pour pouvoir la verrouiller",
    curvas: "Courbes",
    curva: (n: number) => `Courbe ${n}`,
    colorAuto: "Automatique",
    colores: ["Bleu", "Orange", "Vert", "Violet", "Rouge", "Cyan"],
    trazos: { solid: "Continue", dashed: "Tiretée", dotted: "Pointillée" },
    grosores: { thin: "Fine", normal: "Normale", thick: "Épaisse" },
    curvaCompartida: "Partage la ligne avec une autre équation : modifiez-la dans le code.",
    cabeceraIlegible: "L'en-tête du bloc contient une erreur. Corrigez-le dans le code pour utiliser ces réglages.",
    sinNota: "Ce bloc n'est pas dans une note modifiable.",
    noEscrito: "La note a changé entre-temps ; rien n'a été écrit.",
    pestanaEcuaciones: "Équations",
    pestanaParametros: "Paramètres",
    ecuacionesAyuda: "Une équation par ligne. Enregistrée dans la note quand vous cessez de taper.",
    limites: "Limites exactes",
    aplicar: "Appliquer",
    limitesInvalidos: "Chaque axe a besoin de deux nombres différents.",
    desde: "de",
    hasta: "à",
    dominio: "Tracer seulement sur",
    dominioInvalido: "Impossible d’appliquer cet intervalle. Vérifiez les bornes ou modifiez-le dans Équations.",
    sinCurvas: "Écrivez une équation pour régler sa courbe.",
    parametrosVacio: "Aucun paramètre. Un paramètre comme A = 1 apparaît dans le bloc sous forme de curseur.",
    nombre: "nom",
    valor: "valeur",
    nuevoParametro: "Nouveau paramètre",
    anadir: "Ajouter",
    borrar: (nombre: string) => `Supprimer ${nombre}`,
    parametroInvalido: "Nom ou valeur non valide (x et y ne peuvent pas être des paramètres et un nom ne peut pas se répéter).",
    cercaEnCodigo: "Une ligne avec ``` fermerait le bloc ; rien n’a été enregistré.",
    copiarImagen: "Copier l’image",
    guardarPng: "Enregistrer en PNG",
    copiarCodigo: "Copier le code",
    imagenCopiada: "Image copiée.",
    codigoCopiado: "Code copié.",
    imagenGuardada: (ruta: string) => `Image enregistrée dans ${ruta}`,
    noExportado: "Export impossible.",
  },
  botones: {
    vistaInicial: "Vue initiale (annuler le zoom et le déplacement)",
    acercar: "Zoom avant (+)",
    alejar: "Zoom arrière (−)",
    carril: "Suivi de courbe : suivez la courbe avec A/D, zoomez avec W/S (Maj = précision)",
    seleccionarEcuacion: (n) => `Sélectionner l’équation ${n}`,
    solucionesSistema: "Solutions du système",
    resumenNotables: "Résumé des points remarquables",
    parametros: "Curseurs des paramètres",
    resumenIntegral: "À propos de cette intégrale",
    resumenDerivada: "Ce que la dérivée dit de f",
    original: "Originale",
    verFormula: "Afficher la formule",
    verPlano: "Afficher le plan",
    verCirculo: "Afficher le cercle",
    cerrarFormula: "Masquer la formule",
    editarBloque: "Modifier le bloc",
    transformaciones: "Transformations",
    cerrarMenu: "Fermer le menu",
    reproducir: "Lire (parcourir le cercle)",
    pausar: "Pause",
    despejarY: "Résoudre en y",
    operador: "Opérateur",
    derivadaEvaluada: "Dérivée calculée",
    derivada: "Dérivée",
    operadorYDerivada: "Opérateur et dérivée",
    primitivaEvaluada: "Primitive calculée",
    primitiva: "Primitive",
    operadorYPrimitiva: "Opérateur et primitive",
  },
  crosshair: {
    indefinido: "non définie",
  },
  solucion: {
    sinSistema: "Il n’y a pas de système. Écrivez au moins deux équations (une par ligne).",
    sistemaIncompleto:
      "Système incomplet : il manque au moins une équation. Un système nécessite au moins " +
      "deux équations et deux inconnues.",
    infinitasCoinciden:
      "Une infinité de solutions : les courbes coïncident sur un intervalle (elles sont identiques).",
    infinitasPeriodico:
      "Une infinité de solutions : le système est périodique (les solutions se répètent sans fin).",
    sinSolucion: "Les courbes ne se rencontrent pas.",
    sinSolucionNumerica: "Aucune solution trouvée.",
    unaSolucion: "Solution :",
    nSoluciones: (n) => `Solutions (${n}) :`,
    yMas: (n) => `… et ${n} de plus`,
    enIntervalo: (min, max, variable) => `Recherche sur ${min} ≤ ${variable} ≤ ${max}.`,
    noResoluble: "Ce système ne peut pas être résolu exactement ; aucune solution n’est listée.",
    parcial: "Certaines paires de courbes n’ont pas pu être résolues : d’autres solutions sont possibles.",
    sinSolucionParcial:
      "Aucune solution n’a été trouvée, mais certaines paires de courbes n’ont pas pu être " +
      "résolues : leur absence de la liste ne signifie pas qu’elles n’existent pas.",
  },
  resumen: {
    raicesEstimadas: "Estimations dans [-10,10] (ensemble non certifié) :",
    noRaicesEstimadas: "L’échantillonnage n’a détecté aucune racine.",

    raicesIntervalo: (intervalo) => `Racines dans $${intervalo}$ :`,
    noRaicesIntervalo: "Aucune racine dans cet intervalle.",
    raicesParcial: "Recherche partielle : certaines régions restent non résolues.",
    raicesNoCertificadas: "L’ensemble des racines n’a pas pu être certifié.",
    raicesCalculando: "Vérification des racines…",

    interseccionesYInfinitas: "Intersections avec l’axe y : une infinité",
    interseccionesYDemasiadas: "Intersections avec l’axe y : trop nombreuses pour être affichées",
    interseccionY: (punto) => `Ordonnée à l’origine : $${punto}$`,
    noCortaY: "Ne coupe pas l’axe y",
    raicesInfinitas: "Racines : une infinité",
    raicesDemasiadas: "Racines : trop nombreuses pour être affichées",
    raicesPrefijo: "Racines : ",
    raicesAproximadasPrefijo: "Racines (approx.) : ",
    noRaices: "Aucune racine réelle",
    verticesInfinitos: "Sommets : une infinité",
    verticesDemasiados: "Sommets : trop nombreux pour être affichés",
    noVertices: "Aucun sommet",
    vertice: (punto) => `Sommet : $${punto}$`,
    identicamenteCero: "Toute valeur de x est une racine (fonction identiquement nulle).",
    interseccionYNoDefinida: "Ordonnée à l’origine : non définie (discontinuité en $x = 0$)",
    verticeMin: (punto) => `Sommet minimal : $${punto}$`,
    verticeMax: (punto) => `Sommet maximal : $${punto}$`,
    sinDeterminar: "Certains points remarquables n’ont pas pu être déterminés.",
  },
  polar: {
    titulo: "Courbe polaire",
    periodo: (p) => `Se répète tous les $${p}$`,
    ordenRotacional: (n) => `Symétrie de rotation d’ordre ${n}`,
    simetriasPrefijo: "Symétrie : ",
    simetriaPolo: "par rapport au pôle",
    simetriaEjePolar: "par rapport à l’axe polaire",
    simetriaVertical: "par rapport à $\\theta = \\frac{\\pi}{2}$",
    rangoRadial: (min, max) => `Rayon : $${min} \\le r \\le ${max}$`,
    radioConstante: (r) => `Rayon constant $r = ${r}$`,
    cambiaSigno: "r change de signe : la courbe passe du côté opposé au pôle",
    extremosEn: (thetaMax, thetaMin) =>
      `Maximum en $\\theta = ${thetaMax}$, minimum en $\\theta = ${thetaMin}$`,
    masMultiplos: (texto, periodo) => `${texto} $\\left(+\\,k\\cdot ${periodo}\\right)$`,
    pasaPorPolo: (angulos) => `Passe par le pôle en $\\theta = ${angulos}$`,
    noPasaPorPolo: "Ne passe pas par le pôle",
    poloDemasiados: "Passe plusieurs fois par le pôle",
    areaBarrida: (area, intervalo) => `Aire balayée sur $${intervalo}$ : $${area}$`,
    patron: {
      circunferenciaCentrada: "cercle centré sur le pôle",
      circunferenciaPorPolo: "cercle passant par le pôle",
      rosa: (petalos) => `rosace à ${petalos} pétales`,
      cardioide: "cardioïde",
      limaconLazo: "limaçon avec une boucle intérieure",
      limaconHoyuelo: "limaçon dimple",
      limaconConvexo: "limaçon convexe",
    },
  },
  parametrica: {
    titulo: "Courbe paramétrée",
    intervalo: (a, b) => `$${a} \\le t \\le ${b}$`,
    cerrada: "fermée",
    periodo: (p) => `période $${p}$`,
    periodoExcede: (p) => `période $${p}$ : seule une partie de la courbe est tracée`,
    caja: (xMin, xMax, yMin, yMax) =>
      `$${xMin} \\le x \\le ${xMax}$,  $${yMin} \\le y \\le ${yMax}$`,
    pasaPorOrigen: "Passe par l’origine",
    simetriasPrefijo: "Symétrie : ",
    simetriaOrigen: "par rapport à l’origine",
    simetriaEjeX: "par rapport à l’axe x",
    simetriaEjeY: "par rapport à l’axe y",
    autointersecciones: (n) => `Auto-intersections : ${n}`,
    sinAutointersecciones: "Aucune auto-intersection",
    longitud: (l) => `Longueur : $${l}$`,
    areaAlgebraica: (a) => `Aire algébrique : $${a}$`,
    familia: {
      lissajous: (a, b, desfase) => `Lissajous ${a}:${b}, phase $${desfase}$`,
      elipse: "ellipse",
      circunferencia: "cercle",
    },
  },
  integral: {
    titulo: "Intégrale définie",
    impropia: (variable, x) => `impropre en $${variable} = ${x}$, convergente`,
    intervalo: (a, b, variable) => `$${a} \\le ${variable} \\le ${b}$`,
    intervaloVacio: "Intervalle vide : l’intégrale vaut 0 par définition",
    limitesInvertidos: "Les bornes sont écrites dans l’ordre inverse : la valeur change de signe",
    valorPrefijo: "Valeur : ",
    valorEsArea: "l’aire sous la courbe",
    valorBajoEje: "la courbe reste sous l’axe, donc la valeur est négative",
    valorFirmado: "aire signée : les parties sous l’axe se soustraient",
    integrandoNulo: "L’intégrande est nulle sur tout l’intervalle",
    cruces: (variable, lista) => `Coupe l’axe en $${variable} = ${lista}$`,
    crucesMuchos: "Coupe l’axe plusieurs fois",
    areaPositiva: (area) => `Aire positive : $${area}$`,
    areaNegativa: (area) => `Aire négative : $${area}$`,
    promedio: (v) => `Valeur moyenne : $${v}$`,
  },
  derivada: {
    titulo: "Dérivée",
    pendienteEn0: (m) => `Pente en $x = 0$ : $${m}$`,
    criticoUno: (item) => `Point critique : ${item}`,
    criticosPrefijo: "Points critiques :",
    criticoItem: (x, tipo) => `$x = ${x}$ (${tipo})`,
    tipo: {
      maximo: "maximum local",
      minimo: "minimum local",
      estacionario: "point stationnaire",
      esquina: "point anguleux",
      cuspide: "point de rebroussement",
      tangenteVertical: "tangente verticale",
    },
    criticosInfinitos: "Une infinité de points critiques (périodique)",
    criticosDemasiados: "Trop de points critiques pour les énumérer",
    creciente: (intervalo) => `Croissante sur $${intervalo}$`,
    decreciente: (intervalo) => `Décroissante sur $${intervalo}$`,
    inflexionUna: (x) => `Point d’inflexion : $x = ${x}$`,
    inflexionesPrefijo: "Points d’inflexion :",
    inflexionesInfinitas: "Une infinité de points d’inflexion (périodique)",
    inflexionesDemasiadas: "Trop de points d’inflexion pour les énumérer",
    noDerivableUno: (x) => `Non dérivable en $x = ${x}$`,
    noDerivablesPrefijo: "Non dérivable en :",
    punto: (x) => `$x = ${x}$`,
    rangoAnalisis: (a, b) => `Analysée sur $${a} \\le x \\le ${b}$`,
  },
  parametros: {
    mando: (nombre) => `Valeur de ${nombre}`,
  },
  velo: {
    expresionNoValida: { etiqueta: "Expression non valide", detalle: "Vérifiez les parenthèses, les opérateurs et les arguments de fonction." },
    simboloNoSoportado: "Symbole non pris en charge",
    simbolosNoSoportados: "Symboles non pris en charge",
    simboloDetalle: (lista) =>
      `Le moteur ne reconnaît pas ${lista}. Réécrivez l’expression sans ce symbole ` +
      "(ou utilisez son équivalent : \\cdot, \\times, \\div, \\pm, \\sqrt, \\frac…).",
    restriccionAjena: (escrita, propia) => ({
      etiqueta: "Restriction sur une autre variable",
      detalle:
        `La restriction de domaine limite ${escrita}, mais ce bloc est tracé en ${propia}. ` +
        `Écrivez l’intervalle en ${propia}, sinon il ne reste rien à tracer.`,
    }),
    restriccionIlegible: (texto) => ({
      etiqueta: "Restriction de domaine illisible",
      detalle:
        `${texto} n’est pas un intervalle lisible par ce bloc. Écrivez-le sous la forme ` +
        "{a ≤ x ≤ b}, {x ≥ a} ou {x ≤ b}, avec des nombres ou des constantes nommées " +
        "(\\pi, e, \\infty) aux extrémités.",
    }),
    restriccionVacia: (variable, min, max) => ({
      etiqueta: "Intervalle vide",
      detalle:
        `La restriction demande ${variable} ≥ ${min} et ${variable} ≤ ${max} en même temps, ` +
        "donc aucun point ne convient. Inversez les bornes si vous vouliez l’autre sens.",
    }),
    integrandoNoValido: {
      etiqueta: "Intégrande non valide",
      detalle:
        "L’intégrande doit être une fonction de x. Une équation (courbe implicite, avec `=` " +
        "ou avec `y`) ne s’intègre pas : tracez-la dans un bloc _graph.",
    },
    sinIntegral: {
      etiqueta: "Aucune intégrale",
      detalle: "Écrivez une intégrale définie en LaTeX, par exemple \\int_{a}^{b} f(x)\\,dx.",
    },
    sinSistema: {
      etiqueta: "Aucun système",
      detalle: "Écrivez un système d’équations, une par ligne (au moins deux).",
    },
    sistemaIncompleto: {
      etiqueta: "Système incomplet",
      detalle:
        "Il manque au moins une équation : un système nécessite au moins deux équations " +
        "et deux inconnues.",
    },
    sinFuncion: {
      etiqueta: "Aucune fonction",
      detalle: "Écrivez une expression mathématique à représenter.",
    },
    sinVector: {
      etiqueta: "Aucun vecteur",
      detalle: "Écrivez un vecteur par ligne, par exemple v = (3, 2).",
    },
    nadaQueDibujar: {
      etiqueta: "Rien à tracer",
      detalle:
        "Ce que vous avez écrit est composé ci-dessus. Pour tracer une flèche, un vecteur " +
        "a besoin de composantes numériques, comme v = (3, 2).",
    },
    motivosDivergencia: {
      primitivaPeriodica:
        "La primitive périodique n’a pas de limite à la borne infinie : l’intégrale ne converge pas au sens ordinaire.",
      primitivaSinLimite:
        "La primitive n’a pas de limite finie à la borne infinie : l’intégrale ne converge pas au sens ordinaire.",
      poloInterior:
        "Un pôle réel dans l’intervalle empêche l’intégrale de converger au sens ordinaire.",
      racionalLenta:
        "La fonction rationnelle ne décroît pas assez vite en une borne infinie.",
      poloValorAbsoluto:
        "Un pôle rationnel à l’intérieur d’une valeur absolue empêche l’intégrale de converger au sens ordinaire.",
      poloTrigInterior:
        "Un pôle trigonométrique exact dans l’intervalle empêche l’intégrale de converger au sens ordinaire.",
      poloExtremo:
        "Un pôle en une borne empêche l’intégrale de converger au sens ordinaire.",
      poloTrigExtremo:
        "Un pôle trigonométrique exact en une borne empêche l’intégrale de converger au sens ordinaire.",
    },
  },
  vector: {
    vistas: {
      escrito: "Ce que le bloc déclare",
      entrePuntos: "Vecteur entre les points",
      opciones: "Formules du bloc",
      ambas: "Les deux formules",
    },
    info: {
      chip: "Détails du vecteur",
      entre: (a, b) => `Entre ${a} et ${b}`,
      modulo: "Norme",
      direccion: "Direction",
      posicion: "Position",
      unitario: "Vecteur unitaire",
      escalar: "Produit scalaire",
      angulo: "Angle",
      determinante: "Déterminant",
      areaParalelogramo: "Aire du parallélogramme",
      areaTriangulo: "Aire du triangle",
      perpendiculares: "Perpendiculaires",
      paralelos: "Parallèles",
      distancia: "Distance",
      puntoMedio: "Milieu",
    },
  },
  trig: {
    anguloNoValido: (expr) => `Angle non valide : « ${expr} »`,
    componentes: {
      chip: "Composantes", seno: "sin (y)", coseno: "cos (x)", tangente: "tan",
    },
    info: {
      chip: "Détails de l’angle",
      seccionRazones: "Les six rapports trigonométriques",
      seccionMedida: "Mesure de l’angle",
      seccionPosicion: "Position sur le cercle",
      seccionRelacionados: "Angles associés",
      grados: "Degrés",
      radianes: "Radians",
      ladoTerminal: "Côté terminal",
      posicion: {
        "I": "Quadrant I",
        "II": "Quadrant II",
        "III": "Quadrant III",
        "IV": "Quadrant IV",
        "ejeX+": "Demi-axe x positif",
        "ejeX-": "Demi-axe x négatif",
        "ejeY+": "Demi-axe y positif",
        "ejeY-": "Demi-axe y négatif",
      },
      referencia: "Angle de référence",
      vueltas: "Tours complets",
      coterminal: "Angle principal coterminal",
      arco: "Longueur d’arc",
      sector: "Aire du secteur",
      complementario: "Complémentaire",
      suplementario: "Supplémentaire",
      opuesto: "Opposé",
      antipoda: "Antipodal",
      pitagorica: "sin²θ + cos²θ",
      pitagoricaNota: "vérifié numériquement",
      noDefinida: "non définie",
    },
  },
};

// Núcleo (español canónico) → francés.
export const VELO_NUCLEO_FR: Record<string, EtiquetaVelo> = {
  "Indefinida": {
    etiqueta: "Indéfinie",
    detalle: "L’expression n’est pas définie sur ℝ.",
  },
  "No definida en ℝ": {
    etiqueta: "Non définie sur ℝ",
    detalle: "L’expression produit des valeurs complexes et ne peut pas être représentée sur le plan réel.",
  },
  "Indeterminada": {
    etiqueta: "Indéterminée",
    detalle: "L’expression produit une forme indéterminée.",
  },
  "Integral divergente": {
    etiqueta: "Intégrale divergente",
    detalle: "L’intégrale ne converge pas.",
  },
  "Fuera de dominio": {
    etiqueta: "Hors du domaine",
    detalle: "L’intervalle d’intégration sort du domaine réel de la fonction.",
  },
  "Límites no numéricos": {
    etiqueta: "Bornes non numériques",
    detalle: "Les bornes d’intégration ne s’évaluent pas en un nombre réel.",
  },
};
