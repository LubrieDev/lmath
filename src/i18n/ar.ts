// i18n · العربية
import type { EtiquetaVelo, Textos } from "./textos";

export const AR: Textos = {
  aviso: { cargado: "تم تحميل LMath بنجاح!" },
  calculo: {
    calculando: "جارٍ الحساب…",
    noDisponible: "الحساب غير متاح.",
    limite: "تجاوز الحساب حدّه.",
    precision: "لم يتم بلوغ الدقة المطلوبة.",
  },
  ajustes: {
    transformaciones: "التحويلات",
    despejarAuto: {
      etiqueta: "حلّ تلقائي",
      detalle:
        "عند عرض معادلة، اعرض النتيجة المحلولة (y = f(x)) مباشرة دون الضغط على «حلّ». " +
        "يُخفى زر «حلّ» من اللوحة.",
    },
    plano: "المستوى",
    unidadesEjes: {
      nombre: "وحدات المحور",
      detalle:
        "أعداد، أو مضاعفات π، أو كلاهما (يتبدل بينهما حسب التكبير)، أو تلقائي (π فقط في الكتل التي تحتوي على دوال مثلثية). عندما تستخدم المحاور π، ومع «كلاهما»، تحافظ الشبكة على نسبة 1:1.",
      numeros: "أعداد",
      pi: "مضاعفات π",
      ambos: "كلاهما", auto: "تلقائي (π مع الدوال المثلثية)",
    },
    bloquearLimites: {
      etiqueta: "قفل حدود العرض المكتوبة",
      detalle: "عندما تصرّح الكتلة بحدودها في الترويسة، مثل _graph(-4,4:-3,2)، يبقى التحريك والتكبير داخل تلك الحدود: يمكنك التكبير والتنقل، لكن لا يمكنك التصغير إلى ما وراءها. يمكن للكتلة تغيير ذلك بكتابة lock أو free في ترويستها، مثل _graph(-4,4:-3,2; free).",
    },
    puntosNotables: {
      etiqueta: "إظهار النقاط البارزة",
      detalle:
        "يرسم علامات الجذور والرؤوس وتقاطعات المحور y وحلول الأنظمة (تقاطعات المنحنيات) " +
        "على المستوى. عند التعطيل يبقى المستوى نظيفًا: لا يزال ملخص ⓘ يسردها، " +
        "ولا يتغير سلوك مؤشر التتبع أو تتبع المنحنى.",
    },
    encuadreAuto: {
      etiqueta: "التأطير التلقائي",
      detalle:
        "يكبّر العرض الأولي عندما يكون المنحنى محدودًا ويترك مساحة فارغة كبيرة على المستوى " +
        "(القلب، اللمنيسكات، الأسطرويد…). يكبّر فقط ولا يصغّر: إذا وصل المنحنى إلى حافة " +
        "العرض يُحتفظ بالتأطير المعتاد. يبقى العرض متمركزًا على نقطة الأصل، وهو العرض الذي " +
        "يعود إليه مفتاح الاستعادة.",
    },
    trig: {
      seccion: "الدائرة المثلثية",
      unidad: {
        etiqueta: "وحدة الزاوية",
        detalle:
          "الوحدة المستخدمة لتسمية الزوايا في كتل _trig (العلامات والقراءة واللوحة)، " +
          "وفي لوحة ⓘ للكتلة _vector التي لا تملك زرًا خاصًا. إنها للعرض فقط: ما تكتبه " +
          "في الكتلة يُقرأ دائمًا بالطريقة نفسها — العدد المجرد يعني الراديان و° تعني " +
          "الدرجات صراحةً — لذا لا يغيّر تبديل هذا الإعداد معنى تعبير كتبته سابقًا.",
      },
      opcionGrados: "درجات",
      opcionRadianes: "راديان",
      opcionGradianes: "غراديان",
      iman: {
        etiqueta: "الالتقاط إلى الزوايا الشهيرة",
        detalle:
          "أثناء سحب النقطة حول الدائرة، يلتقط إلى الزوايا الشهيرة (مضاعفات 15°). " +
          "اضغط Alt للسحب بحرية دون إيقاف هذا الإعداد.",
      },
    },
    fuente: {
      seccion: "النص",
      nombre: "خط النصوص",
      detalle: "خط نصوص LMath: الأزرار واللوحات وتسميات المحاور. تحتفظ الصيغ الرياضية بخطها.",
      opciones: {
        lora: "Lora (الافتراضي)", interface: "خط واجهة Obsidian", text: "خط نص الملاحظات",
        monospace: "خط ثابت العرض", custom: "خط مثبّت آخر",
      },
      personalizada: {
        etiqueta: "اسم الخط",
        detalle: "اكتبه كما يظهر في نظامك، مثل Georgia. إذا لم يكن مثبّتًا يُستخدم خط الواجهة.",
      },
    },
    idioma: {
      seccion: "اللغة",
      nombre: "اللغة",
      desc:
        "لغة واجهة الإضافة (التسميات والأزرار والرسائل). تُطبَّق كل إعدادات هذا التبويب " +
        "فورًا: تُعاد بناء الكتل المعروضة، ما يعيد التكبير والعرض إلى نقطة البداية.",
      opcionSistema: "اتباع لغة النظام",
      opcionObsidian: "اتباع لغة Obsidian",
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
  canvasNoDisponible: "خطأ: Canvas 2D غير متاح",
  limitesVista: {
    titulo: "حدود العرض غير صالحة",
    formato: "استخدم _graph(x1,x2:y1,y2) في ترويسة الكتلة. مثال: _graph(-4,4:3,-2).",
    valores: "يجب أن تكون الحدود الأربعة أعدادًا منتهية تشكّل فترات قابلة للتمثيل. استخدم النقطة العشرية.",
    orden: "على كل محور، يجب أن يختلف الحدّان؛ وفي سطر dom: يأتي الحدّ الأدنى أولًا.",
    duplicada: "صرّح بالحدود مرة واحدة فقط: في الترويسة أو في سطر dom:.",
    opcion: "خيار غير معروف أو مكرر في الترويسة. استخدم الحدود x1,x2:y1,y2 ووحدة واحدة (numbers أو pi أو both أو auto) وlock أو free، مفصولة بفواصل منقوطة. مثال: _graph(-4,4:-3,2; pi; lock).",
  },
  menuBloque: {
    chip: "إعدادات الكتلة",
    titulo: "إعدادات الكتلة",
    ejes: "المحاور",
    global: "عام",
    globalDetalle: "استخدام الإعداد العام للإضافة",
    numeros: "أعداد",
    pi: "مضاعفات π",
    ambos: "كلاهما",
    auto: "تلقائي",
    vista: "العرض",
    vistaAutomatica: "تلقائي (يتكيف مع المنحنيات)",
    fijarVista: "تثبيت هذا العرض",
    quitarVista: "إزالة",
    ayudaVista: "معاينة حية: اسحبها أو استخدم عجلة الفأرة، ثم اضغط «تثبيت هذا العرض» لحفظ هذا العرض.",
    bloquear: "قفل العرض",
    bloquearDetalle: "يبقى التكبير والتحريك داخل الحدود",
    bloquearSinVista: "ثبّت عرضًا لتتمكن من قفله",
    curvas: "المنحنيات",
    curva: (n: number) => `منحنى ${n}`,
    colorAuto: "تلقائي",
    colores: ["أزرق", "برتقالي", "أخضر", "بنفسجي", "أحمر", "سماوي"],
    trazos: { solid: "متصل", dashed: "متقطع", dotted: "منقط" },
    grosores: { thin: "رفيع", normal: "عادي", thick: "سميك" },
    curvaCompartida: "يشارك السطر مع معادلة أخرى: عدّله في الشيفرة.",
    cabeceraIlegible: "ترويسة الكتلة فيها خطأ. صحّحها في الشيفرة لاستخدام هذه الإعدادات.",
    sinNota: "هذه الكتلة ليست في ملاحظة قابلة للتحرير.",
    noEscrito: "تغيّرت الملاحظة في الأثناء؛ لم يُكتب شيء.",
    pestanaEcuaciones: "المعادلات",
    pestanaParametros: "المعاملات",
    ecuacionesAyuda: "معادلة في كل سطر. تُحفظ في الملاحظة عند التوقف عن الكتابة.",
    limites: "حدود دقيقة",
    aplicar: "تطبيق",
    limitesInvalidos: "يحتاج كل محور إلى عددين مختلفين.",
    desde: "من",
    hasta: "إلى",
    dominio: "الرسم على المجال فقط",
    dominioInvalido: "تعذّر تطبيق هذا المجال. تحقّق من الطرفين أو عدّله في المعادلات.",
    sinCurvas: "اكتب معادلة لضبط منحناها.",
    parametrosVacio: "لا توجد معاملات. يظهر معامل مثل A = 1 في الكتلة على شكل شريط تمرير.",
    nombre: "الاسم",
    valor: "القيمة",
    nuevoParametro: "معامل جديد",
    anadir: "إضافة",
    borrar: (nombre: string) => `حذف ${nombre}`,
    parametroInvalido: "اسم أو قيمة غير صالحة (لا يمكن أن يكون x أو y معاملًا ولا أن يتكرر الاسم).",
    cercaEnCodigo: "سطر يحوي ``` كان سيغلق الكتلة؛ لم يُحفظ شيء.",
    copiarImagen: "نسخ الصورة",
    guardarPng: "حفظ PNG",
    copiarCodigo: "نسخ الشيفرة",
    imagenCopiada: "نُسخت الصورة.",
    codigoCopiado: "نُسخت الشيفرة.",
    imagenGuardada: (ruta: string) => `حُفظت الصورة في ${ruta}`,
    noExportado: "تعذّر التصدير.",
  },
  botones: {
    vistaInicial: "العرض الأولي (التراجع عن التكبير والتحريك)",
    acercar: "تكبير (+)",
    alejar: "تصغير (−)",
    carril: "تتبع المنحنى: اتبع المنحنى بالمفتاحين A/D، وكبّر بالمفتاحين W/S (Shift = دقة)",
    seleccionarEcuacion: (n) => `تحديد المعادلة ${n}`,
    solucionesSistema: "حلول النظام",
    resumenNotables: "ملخص النقاط البارزة",
    parametros: "منزلقات المعاملات",
    resumenIntegral: "حول هذا التكامل",
    resumenDerivada: "ما تقوله المشتقة عن الدالة f",
    original: "الأصلية",
    verFormula: "إظهار الصيغة",
    verPlano: "إظهار المستوى",
    verCirculo: "إظهار الدائرة",
    cerrarFormula: "إخفاء الصيغة",
    editarBloque: "تحرير الكتلة",
    transformaciones: "التحويلات",
    cerrarMenu: "إغلاق القائمة",
    reproducir: "تشغيل (اجتياح الدائرة)",
    pausar: "إيقاف مؤقت",
    despejarY: "حلّ بالنسبة إلى y",
    operador: "المؤثر",
    derivadaEvaluada: "المشتقة المحسوبة",
    derivada: "المشتقة",
    operadorYDerivada: "المؤثر والمشتقة",
    primitivaEvaluada: "المشتقة العكسية المحسوبة",
    primitiva: "المشتقة العكسية",
    operadorYPrimitiva: "المؤثر والمشتقة العكسية",
  },
  crosshair: {
    indefinido: "غير معرّف",
  },
  solucion: {
    sinSistema: "لا يوجد نظام. اكتب معادلتين على الأقل (واحدة في كل سطر).",
    sistemaIncompleto:
      "النظام غير مكتمل: هناك معادلة واحدة على الأقل ناقصة. يحتاج النظام إلى معادلتين " +
      "ومجهولين على الأقل.",
    infinitasCoinciden:
      "حلول غير منتهية: يتطابق المنحنيان على مقطع (إنهما المنحنى نفسه).",
    infinitasPeriodico:
      "حلول غير منتهية: النظام دوري (تتكرر الحلول بلا نهاية).",
    sinSolucion: "المنحنيان لا يتقاطعان.",
    sinSolucionNumerica: "لم يتم العثور على حلول.",
    unaSolucion: "الحل:",
    nSoluciones: (n) => `الحلول (${n}):`,
    yMas: (n) => `… و${n} أخرى`,
    enIntervalo: (min, max, variable) => `تم البحث في ${min} ≤ ${variable} ≤ ${max}.`,
    noResoluble: "لا يمكن حل هذا النظام حلاً دقيقًا؛ لا تُسرد أي حلول.",
    parcial: "تعذّر حل بعض أزواج المنحنيات: قد توجد حلول أخرى.",
    sinSolucionParcial:
      "لم يتم العثور على حلول، لكن تعذّر حل بعض أزواج المنحنيات: عدم ظهورها في القائمة " +
      "لا يعني أنها غير موجودة.",
  },
  resumen: {
    raicesEstimadas: "تقديرات في [-10,10] (مجموعة غير موثّقة):",
    noRaicesEstimadas: "لم يكشف أخذ العينات عن أي جذور.",

    raicesIntervalo: (intervalo) => `الجذور في $${intervalo}$:`,
    noRaicesIntervalo: "لا توجد جذور في هذه الفترة.",
    raicesParcial: "بحث جزئي: بقيت بعض المناطق دون حل.",
    raicesNoCertificadas: "تعذّر إثبات مجموعة الجذور.",
    raicesCalculando: "جارٍ التحقق من الجذور…",

    interseccionesYInfinitas: "تقاطعات المحور y: غير منتهية",
    interseccionesYDemasiadas: "تقاطعات المحور y: أكثر من أن تُعرض",
    interseccionY: (punto) => `تقاطع المحور y: $${punto}$`,
    noCortaY: "لا يتقاطع مع المحور y",
    raicesInfinitas: "الجذور: غير منتهية",
    raicesDemasiadas: "الجذور: أكثر من أن تُعرض",
    raicesPrefijo: "الجذور: ",
    raicesAproximadasPrefijo: "الجذور (تقريبية): ",
    noRaices: "لا توجد جذور حقيقية",
    verticesInfinitos: "الرؤوس: غير منتهية",
    verticesDemasiados: "الرؤوس: أكثر من أن تُعرض",
    noVertices: "لا توجد رؤوس",
    vertice: (punto) => `الرأس: $${punto}$`,
    identicamenteCero: "كل قيمة لـ x جذر (دالة معدومة تطابقيًا).",
    interseccionYNoDefinida: "تقاطع المحور y: غير معرّف (انقطاع عند $x = 0$)",
    verticeMin: (punto) => `الرأس الأدنى: $${punto}$`,
    verticeMax: (punto) => `الرأس الأعلى: $${punto}$`,
    sinDeterminar: "تعذّر تحديد بعض النقاط البارزة.",
  },
  polar: {
    titulo: "منحنى قطبي",
    periodo: (p) => `يتكرر كل $${p}$`,
    ordenRotacional: (n) => `تماثل دوراني من الرتبة ${n}`,
    simetriasPrefijo: "التماثل: ",
    simetriaPolo: "حول القطب",
    simetriaEjePolar: "حول المحور القطبي",
    simetriaVertical: "حول $\\theta = \\frac{\\pi}{2}$",
    rangoRadial: (min, max) => `نصف القطر: $${min} \\le r \\le ${max}$`,
    radioConstante: (r) => `نصف قطر ثابت $r = ${r}$`,
    cambiaSigno: "تتغير إشارة r: يعبر المنحنى إلى الجهة المقابلة للقطب",
    extremosEn: (thetaMax, thetaMin) =>
      `القيمة العظمى عند $\\theta = ${thetaMax}$، والصغرى عند $\\theta = ${thetaMin}$`,
    masMultiplos: (texto, periodo) => `${texto} $\\left(+\\,k\\cdot ${periodo}\\right)$`,
    pasaPorPolo: (angulos) => `يمر بالقطب عند $\\theta = ${angulos}$`,
    noPasaPorPolo: "لا يمر بالقطب",
    poloDemasiados: "يمر بالقطب مرات عديدة",
    areaBarrida: (area, intervalo) => `المساحة المكنوسة على $${intervalo}$: $${area}$`,
    patron: {
      circunferenciaCentrada: "دائرة مركزها القطب",
      circunferenciaPorPolo: "دائرة تمر بالقطب",
      rosa: (petalos) => `منحنى وردي ذو ${petalos} بتلات`,
      cardioide: "منحنى قلبي",
      limaconLazo: "ليماسون ذو حلقة داخلية",
      limaconHoyuelo: "ليماسون منخفض",
      limaconConvexo: "ليماسون محدب",
    },
  },
  parametrica: {
    titulo: "منحنى وسيطي",
    intervalo: (a, b) => `$${a} \\le t \\le ${b}$`,
    cerrada: "مغلق",
    periodo: (p) => `الدورة $${p}$`,
    periodoExcede: (p) => `الدورة $${p}$: يُرسم جزء من المنحنى فقط`,
    caja: (xMin, xMax, yMin, yMax) =>
      `$${xMin} \\le x \\le ${xMax}$,  $${yMin} \\le y \\le ${yMax}$`,
    pasaPorOrigen: "يمر بنقطة الأصل",
    simetriasPrefijo: "التماثل: ",
    simetriaOrigen: "حول نقطة الأصل",
    simetriaEjeX: "حول المحور x",
    simetriaEjeY: "حول المحور y",
    autointersecciones: (n) => `نقاط التقاطع الذاتي: ${n}`,
    sinAutointersecciones: "لا يوجد تقاطع ذاتي",
    longitud: (l) => `الطول: $${l}$`,
    areaAlgebraica: (a) => `المساحة الجبرية: $${a}$`,
    familia: {
      lissajous: (a, b, desfase) => `ليساجو ${a}:${b}، الطور $${desfase}$`,
      elipse: "قطع ناقص",
      circunferencia: "دائرة",
    },
  },
  integral: {
    titulo: "تكامل محدد",
    impropia: (variable, x) => `غير سليم عند $${variable} = ${x}$، متقارب`,
    intervalo: (a, b, variable) => `$${a} \\le ${variable} \\le ${b}$`,
    intervaloVacio: "فترة فارغة: قيمة التكامل 0 بحكم التعريف",
    limitesInvertidos: "حدود التكامل مكتوبة بترتيب معاكس: تتغير إشارة القيمة",
    valorPrefijo: "القيمة: ",
    valorEsArea: "المساحة تحت المنحنى",
    valorBajoEje: "يبقى المنحنى تحت المحور، لذا تكون القيمة سالبة",
    valorFirmado: "مساحة موقّعة: تُطرح الأجزاء الواقعة تحت المحور",
    integrandoNulo: "الدالة تحت التكامل معدومة على كامل الفترة",
    cruces: (variable, lista) => `يتقاطع مع المحور عند $${variable} = ${lista}$`,
    crucesMuchos: "يتقاطع مع المحور مرات عديدة",
    areaPositiva: (area) => `المساحة الموجبة: $${area}$`,
    areaNegativa: (area) => `المساحة السالبة: $${area}$`,
    promedio: (v) => `القيمة المتوسطة: $${v}$`,
  },
  derivada: {
    titulo: "المشتقة",
    pendienteEn0: (m) => `الميل عند $x = 0$: $${m}$`,
    criticoUno: (item) => `نقطة حرجة: ${item}`,
    criticosPrefijo: "النقاط الحرجة:",
    criticoItem: (x, tipo) => `$x = ${x}$ (${tipo})`,
    tipo: {
      maximo: "قيمة عظمى محلية",
      minimo: "قيمة صغرى محلية",
      estacionario: "نقطة ثابتة",
      esquina: "زاوية",
      cuspide: "نقطة حدية",
      tangenteVertical: "مماس رأسي",
    },
    criticosInfinitos: "نقاط حرجة غير منتهية (دورية)",
    criticosDemasiados: "نقاط حرجة أكثر من أن تُسرد",
    creciente: (intervalo) => `متزايدة على $${intervalo}$`,
    decreciente: (intervalo) => `متناقصة على $${intervalo}$`,
    inflexionUna: (x) => `نقطة انعطاف: $x = ${x}$`,
    inflexionesPrefijo: "نقاط الانعطاف:",
    inflexionesInfinitas: "نقاط انعطاف غير منتهية (دورية)",
    inflexionesDemasiadas: "نقاط انعطاف أكثر من أن تُسرد",
    noDerivableUno: (x) => `غير قابلة للاشتقاق عند $x = ${x}$`,
    noDerivablesPrefijo: "غير قابلة للاشتقاق عند:",
    punto: (x) => `$x = ${x}$`,
    rangoAnalisis: (a, b) => `حُلّلت على $${a} \\le x \\le ${b}$`,
  },
  parametros: {
    mando: (nombre) => `قيمة ${nombre}`,
  },
  velo: {
    expresionNoValida: { etiqueta: "تعبير غير صالح", detalle: "تحقق من الأقواس والمؤثرات ووسائط الدوال." },
    simboloNoSoportado: "رمز غير مدعوم",
    simbolosNoSoportados: "رموز غير مدعومة",
    simboloDetalle: (lista) =>
      `لا يتعرف المحرك على ${lista}. أعد كتابة التعبير دون ذلك الرمز ` +
      "(أو استخدم مكافئه: \\cdot، \\times، \\div، \\pm، \\sqrt، \\frac…).",
    restriccionAjena: (escrita, propia) => ({
      etiqueta: "قيد على متغير آخر",
      detalle:
        `يقيّد قيد المجال ${escrita}، لكن هذه الكتلة تُرسم بدلالة ${propia}. ` +
        `اكتب الفترة بدلالة ${propia}، وإلا فلن يبقى ما يُرسم.`,
    }),
    restriccionIlegible: (texto) => ({
      etiqueta: "قيد مجال غير مقروء",
      detalle:
        `${texto} ليست فترة يستطيع هذا الربط قراءتها. اكتبها بالشكل {a ≤ x ≤ b} أو ` +
        "{x ≥ a} أو {x ≤ b}، مع أعداد أو ثوابت مسمّاة (\\pi، e، \\infty) في الطرفين.",
    }),
    restriccionVacia: (variable, min, max) => ({
      etiqueta: "فترة فارغة",
      detalle:
        `يطلب القيد ${variable} ≥ ${min} و${variable} ≤ ${max} في الوقت نفسه، لذا لا تحقق ` +
        "أي نقطة الشرط. بدّل الطرفين إذا كنت تقصد الاتجاه الآخر.",
    }),
    integrandoNoValido: {
      etiqueta: "دالة تكامل غير صالحة",
      detalle:
        "يجب أن تكون الدالة تحت التكامل دالة في x. لا تُكامل المعادلة (منحنى ضمني يحتوي `=` " +
        "أو `y`): ارسمها في كتلة _graph.",
    },
    sinIntegral: {
      etiqueta: "لا يوجد تكامل",
      detalle: "اكتب تكاملًا محددًا بصيغة LaTeX، مثل \\int_{a}^{b} f(x)\\,dx.",
    },
    sinSistema: {
      etiqueta: "لا يوجد نظام",
      detalle: "اكتب نظام معادلات، واحدة في كل سطر (اثنتان على الأقل).",
    },
    sistemaIncompleto: {
      etiqueta: "نظام غير مكتمل",
      detalle:
        "هناك معادلة واحدة على الأقل ناقصة: يحتاج النظام إلى معادلتين ومجهولين على الأقل.",
    },
    sinFuncion: {
      etiqueta: "لا توجد دالة",
      detalle: "اكتب تعبيرًا رياضيًا لرسمه.",
    },
    sinVector: {
      etiqueta: "لا يوجد متجه",
      detalle: "اكتب متجهًا واحدًا في كل سطر، مثل v = (3, 2).",
    },
    nadaQueDibujar: {
      etiqueta: "لا يوجد ما يُرسم",
      detalle:
        "ما كتبته معروض أعلاه. لرسم سهم، يحتاج المتجه إلى مركبات عددية، مثل v = (3, 2).",
    },
    motivosDivergencia: {
      primitivaPeriodica:
        "ليس للمشتقة العكسية الدورية نهاية عند الطرف اللانهائي، لذا لا يتقارب التكامل بالمعنى المعتاد.",
      primitivaSinLimite:
        "ليس للمشتقة العكسية نهاية منتهية عند الطرف اللانهائي، لذا لا يتقارب التكامل بالمعنى المعتاد.",
      poloInterior:
        "يمنع قطبٌ حقيقي داخل الفترة تقاربَ التكامل بالمعنى المعتاد.",
      racionalLenta:
        "لا تتناقص الدالة النسبية بسرعة كافية عند طرف لانهائي.",
      poloValorAbsoluto:
        "يمنع قطبٌ نسبي داخل القيمة المطلقة تقاربَ التكامل بالمعنى المعتاد.",
      poloTrigInterior:
        "يمنع قطبٌ مثلثي محدد بدقة داخل الفترة تقاربَ التكامل بالمعنى المعتاد.",
      poloExtremo:
        "يمنع قطبٌ عند أحد طرفي الفترة تقاربَ التكامل بالمعنى المعتاد.",
      poloTrigExtremo:
        "يمنع قطبٌ مثلثي محدد بدقة عند أحد طرفي الفترة تقاربَ التكامل بالمعنى المعتاد.",
    },
  },
  vector: {
    vistas: {
      escrito: "ما تصرّح به الكتلة",
      entrePuntos: "المتجه بين النقطتين",
      opciones: "صيغ الكتلة",
      ambas: "الصيغتان",
    },
    info: {
      chip: "تفاصيل المتجه",
      entre: (a, b) => `بين ${a} و${b}`,
      modulo: "المقدار",
      direccion: "الاتجاه",
      posicion: "الموضع",
      unitario: "متجه وحدة",
      escalar: "الضرب القياسي",
      angulo: "الزاوية",
      determinante: "المحدد",
      areaParalelogramo: "مساحة متوازي الأضلاع",
      areaTriangulo: "مساحة المثلث",
      perpendiculares: "متعامدان",
      paralelos: "متوازيان",
      distancia: "المسافة",
      puntoMedio: "نقطة المنتصف",
    },
  },
  trig: {
    anguloNoValido: (expr) => `زاوية غير صالحة: «${expr}»`,
    componentes: {
      chip: "المكوّنات", seno: "sin (y)", coseno: "cos (x)", tangente: "tan",
    },
    info: {
      chip: "تفاصيل الزاوية",
      seccionRazones: "النسب المثلثية الست",
      seccionMedida: "قياس الزاوية",
      seccionPosicion: "الموضع على الدائرة",
      seccionRelacionados: "الزوايا المرتبطة",
      grados: "درجات",
      radianes: "راديان",
      ladoTerminal: "الضلع النهائي",
      posicion: {
        "I": "الربع الأول",
        "II": "الربع الثاني",
        "III": "الربع الثالث",
        "IV": "الربع الرابع",
        "ejeX+": "المحور x الموجب",
        "ejeX-": "المحور x السالب",
        "ejeY+": "المحور y الموجب",
        "ejeY-": "المحور y السالب",
      },
      referencia: "الزاوية المرجعية",
      vueltas: "الدورات الكاملة",
      coterminal: "الزاوية الرئيسية المشتركة في الضلع النهائي",
      arco: "طول القوس",
      sector: "مساحة القطاع",
      complementario: "متممة",
      suplementario: "مكملة",
      opuesto: "معاكسة",
      antipoda: "مقابلة",
      pitagorica: "sin²θ + cos²θ",
      pitagoricaNota: "تحققت عدديًا",
      noDefinida: "غير معرّفة",
    },
  },
};

// Núcleo (español canónico) → árabe.
export const VELO_NUCLEO_AR: Record<string, EtiquetaVelo> = {
  "Indefinida": {
    etiqueta: "غير معرّفة",
    detalle: "التعبير غير معرّف على ℝ.",
  },
  "No definida en ℝ": {
    etiqueta: "غير معرّفة على ℝ",
    detalle: "ينتج التعبير قيمًا مركبة ولا يمكن تمثيله على المستوى الحقيقي.",
  },
  "Indeterminada": {
    etiqueta: "غير محدّدة",
    detalle: "ينتج التعبير صيغة غير محدّدة.",
  },
  "Integral divergente": {
    etiqueta: "تكامل متباعد",
    detalle: "التكامل لا يتقارب.",
  },
  "Fuera de dominio": {
    etiqueta: "خارج المجال",
    detalle: "تقع فترة التكامل خارج المجال الحقيقي للدالة.",
  },
  "Límites no numéricos": {
    etiqueta: "حدود غير عددية",
    detalle: "لا تُقيَّم حدود التكامل إلى عدد حقيقي.",
  },
};
