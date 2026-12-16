// i18n · Türkçe
import type { EtiquetaVelo, Textos } from "./textos";

export const TR: Textos = {
  aviso: { cargado: "LMath başarıyla yüklendi!" },
  calculo: {
    calculando: "Hesaplanıyor…",
    noDisponible: "Hesaplama kullanılamıyor.",
    limite: "Hesaplama sınırı aştı.",
    precision: "Gerekli hassasiyete ulaşılamadı.",
  },
  ajustes: {
    transformaciones: "Dönüşümler",
    despejarAuto: {
      etiqueta: "Otomatik çöz",
      detalle:
        "Bir denklem gösterilirken «Çöz» düğmesine basmadan çözülmüş sonucu (y = f(x)) " +
        "doğrudan gösterir. «Çöz» düğmesi panelden gizlenir.",
    },
    plano: "Düzlem",
    unidadesEjes: {
      nombre: "Eksen birimleri",
      detalle:
        "Sayılar, π’nin katları, Her ikisi (yakınlaştırmaya göre değişir) veya Otomatik (yalnızca trigonometri içeren bloklarda π). Eksenler π kullandığında ve «Her ikisi» seçildiğinde ızgara 1:1 oranını korur.",
      numeros: "Sayılar",
      pi: "π’nin katları",
      ambos: "Her ikisi", auto: "Otomatik (trigonometride π)",
    },
    bloquearLimites: {
      etiqueta: "Yazılan görünüm sınırlarını kilitle",
      detalle: "Bir blok sınırlarını başlıkta bildirdiğinde, örneğin _graph(-4,4:-3,2), kaydırma ve yakınlaştırma bu sınırların içinde kalır: yakınlaştırabilir ve gezinebilirsiniz ama sınırların ötesine uzaklaştıramazsınız. Bir blok bunu başlığına lock veya free yazarak değiştirebilir, örneğin _graph(-4,4:-3,2; free).",
    },
    puntosNotables: {
      etiqueta: "Önemli noktaları göster",
      detalle:
        "Kökleri, tepe noktalarını, y ekseni kesişimlerini ve sistemlerin çözümlerini " +
        "(eğrilerin kesişimlerini) düzlemde işaretler. Kapatıldığında düzlem temiz kalır: " +
        "ⓘ özeti bunları yine listeler; artı imleç ve eğri izleme değişmez.",
    },
    encuadreAuto: {
      etiqueta: "Otomatik çerçeveleme",
      detalle:
        "Eğri sınırlıysa ve düzlemde çok fazla boş alan kalıyorsa (kalp, lemniskat, " +
        "astroit…) başlangıç görünümünü yakınlaştırır. Yalnızca yakınlaştırır, asla " +
        "uzaklaştırmaz: eğri görünümün kenarına ulaşırsa olağan çerçeveleme korunur. " +
        "Görünüm orijinde ortalanmış kalır ve geri yükleme tuşu bu görünüme döner.",
    },
    trig: {
      seccion: "Birim çember",
      unidad: {
        etiqueta: "Açı birimi",
        detalle:
          "_trig bloklarında (işaretler, okuma ve panel) ve kendine ait bir düğmesi olmayan " +
          "_vector blokunun ⓘ panelinde açıları ETİKETLEMEK için kullanılan birim. Yalnızca " +
          "sunumla ilgilidir: bir bloğa yazdığınız şey her zaman aynı biçimde okunur — " +
          "birimsiz sayı radyan, ° ise açıkça derecedir — bu nedenle bu ayarı değiştirmek " +
          "daha önce yazdığınız bir ifadenin anlamını değiştirmez.",
      },
      opcionGrados: "Derece",
      opcionRadianes: "Radyan",
      opcionGradianes: "Grad",
      iman: {
        etiqueta: "Önemli açılara yapış",
        detalle:
          "Noktayı çember üzerinde sürüklerken önemli açılara (15°’nin katları) yapıştırır. " +
          "Bu ayarı kapatmadan serbestçe sürüklemek için Alt tuşunu basılı tutun.",
      },
    },
    fuente: {
      seccion: "Metin",
      nombre: "Metin yazı tipi",
      detalle: "LMath metinlerinin yazı tipi: düğmeler, paneller ve eksen etiketleri. Matematik formülleri kendi yazı tipini korur.",
      opciones: {
        lora: "Lora (varsayılan)", interface: "Obsidian arayüz yazı tipi", text: "Not metni yazı tipi",
        monospace: "Eş aralıklı yazı tipi", custom: "Yüklü başka bir yazı tipi",
      },
      personalizada: {
        etiqueta: "Yazı tipi adı",
        detalle: "Sisteminizde göründüğü gibi yazın, örneğin Georgia. Yüklü değilse arayüz yazı tipi kullanılır.",
      },
    },
    idioma: {
      seccion: "Dil",
      nombre: "Dil",
      desc:
        "Eklenti arayüzünün dili (etiketler, düğmeler ve mesajlar). Bu sekmedeki her ayar " +
        "hemen uygulanır: ekrandaki bloklar yeniden oluşturulur ve bu, yakınlaştırma ile " +
        "görünümlerini başlangıç noktasına döndürür.",
      opcionSistema: "Sistem dilini kullan",
      opcionObsidian: "Obsidian dilini kullan",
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
  canvasNoDisponible: "Hata: Canvas 2D kullanılamıyor",
  limitesVista: {
    titulo: "Geçersiz görünüm sınırları",
    formato: "Blok başlığı olarak _graph(x1,x2:y1,y2) kullanın. Örnek: _graph(-4,4:3,-2).",
    valores: "Dört sınır da sonlu sayılar olmalı ve temsil edilebilir aralıklar oluşturmalıdır. Ondalıklar için nokta kullanın.",
    orden: "Her eksende iki sınır birbirinden farklı olmalıdır; dom: satırında önce alt sınır yazılır.",
    duplicada: "Sınırları yalnızca bir kez bildirin: başlıkta veya dom: satırında.",
    opcion: "Başlık seçeneği bilinmiyor veya tekrarlanmış. Sınırları x1,x2:y1,y2, tek bir birimi (numbers, pi, both, auto) ve lock ya da free seçeneğini noktalı virgülle ayırarak yazın. Örneğin: _graph(-4,4:-3,2; pi; lock).",
  },
  menuBloque: {
    chip: "Blok ayarları",
    titulo: "Blok ayarları",
    ejes: "Eksenler",
    global: "Genel",
    globalDetalle: "Eklentinin genel ayarını kullan",
    numeros: "Sayılar",
    pi: "π'nin katları",
    ambos: "İkisi de",
    auto: "Otomatik",
    vista: "Görünüm",
    vistaAutomatica: "Otomatik (eğrilere uyar)",
    fijarVista: "Bu görünümü sabitle",
    quitarVista: "Kaldır",
    ayudaVista: "Canlı önizleme: sürükleyin veya tekerleği kullanın, ardından “Bu görünümü sabitle” bu görünümü kaydeder.",
    bloquear: "Görünümü kilitle",
    bloquearDetalle: "Yakınlaştırma ve kaydırma sınırların içinde kalır",
    bloquearSinVista: "Kilitlemek için önce bir görünüm sabitleyin",
    curvas: "Eğriler",
    curva: (n: number) => `Eğri ${n}`,
    colorAuto: "Otomatik",
    colores: ["Mavi", "Turuncu", "Yeşil", "Mor", "Kırmızı", "Camgöbeği"],
    trazos: { solid: "Düz", dashed: "Kesikli", dotted: "Noktalı" },
    grosores: { thin: "İnce", normal: "Normal", thick: "Kalın" },
    curvaCompartida: "Başka bir denklemle aynı satırda: kodda düzenleyin.",
    cabeceraIlegible: "Blok başlığında bir hata var. Bu ayarları kullanmak için kodda düzeltin.",
    sinNota: "Bu blok düzenlenebilir bir notta değil.",
    noEscrito: "Not bu sırada değişti; hiçbir şey yazılmadı.",
    pestanaEcuaciones: "Denklemler",
    pestanaParametros: "Parametreler",
    ecuacionesAyuda: "Her satıra bir denklem. Yazmayı bıraktığınızda nota kaydedilir.",
    limites: "Tam sınırlar",
    aplicar: "Uygula",
    limitesInvalidos: "Her eksen iki farklı sayı ister.",
    desde: "başlangıç",
    hasta: "bitiş",
    dominio: "Yalnızca şu aralıkta çiz",
    dominioInvalido: "Bu aralık uygulanamadı. Uçları kontrol edin veya Denklemler’de düzenleyin.",
    sinCurvas: "Eğrisini ayarlamak için bir denklem yazın.",
    parametrosVacio: "Henüz parametre yok. A = 1 gibi bir parametre blokta kaydırıcı olarak görünür.",
    nombre: "ad",
    valor: "değer",
    nuevoParametro: "Yeni parametre",
    anadir: "Ekle",
    borrar: (nombre: string) => `${nombre} sil`,
    parametroInvalido: "Geçersiz ad veya değer (x ve y parametre olamaz, adlar yinelenemez).",
    cercaEnCodigo: "``` içeren bir satır bloğu kapatırdı; hiçbir şey kaydedilmedi.",
    copiarImagen: "Resmi kopyala",
    guardarPng: "PNG kaydet",
    copiarCodigo: "Kodu kopyala",
    imagenCopiada: "Resim kopyalandı.",
    codigoCopiado: "Kod kopyalandı.",
    imagenGuardada: (ruta: string) => `Resim ${ruta} konumuna kaydedildi`,
    noExportado: "Dışa aktarılamadı.",
  },
  botones: {
    vistaInicial: "Başlangıç görünümü (yakınlaştırma ve kaydırmayı geri al)",
    acercar: "Yakınlaştır (+)",
    alejar: "Uzaklaştır (−)",
    carril: "Eğri izleme: A/D ile eğriyi izleyin, W/S ile yakınlaştırın (Shift = hassas)",
    seleccionarEcuacion: (n) => `${n}. denklemi seç`,
    solucionesSistema: "Sistem çözümleri",
    resumenNotables: "Önemli noktalar özeti",
    parametros: "Parametre kaydırıcıları",
    resumenIntegral: "Bu integral hakkında",
    resumenDerivada: "Türevin f hakkında söyledikleri",
    original: "Orijinal",
    verFormula: "Formülü göster",
    verPlano: "Düzlemi göster",
    verCirculo: "Çemberi göster",
    cerrarFormula: "Formülü gizle",
    editarBloque: "Bloku düzenle",
    transformaciones: "Dönüşümler",
    cerrarMenu: "Menüyü kapat",
    reproducir: "Oynat (çemberi tara)",
    pausar: "Duraklat",
    despejarY: "y için çöz",
    operador: "Operatör",
    derivadaEvaluada: "Hesaplanan türev",
    derivada: "Türev",
    operadorYDerivada: "Operatör ve türev",
    primitivaEvaluada: "Hesaplanan ilkel fonksiyon",
    primitiva: "İlkel fonksiyon",
    operadorYPrimitiva: "Operatör ve ilkel fonksiyon",
  },
  crosshair: {
    indefinido: "tanımsız",
  },
  solucion: {
    sinSistema: "Sistem yok. En az iki denklemi her satıra bir tane olacak şekilde yazın.",
    sistemaIncompleto:
      "Sistem eksik: en az bir denklem eksik. Bir sistem en az iki denklem ve iki " +
      "bilinmeyen gerektirir.",
    infinitasCoinciden:
      "Sonsuz çözüm var: eğriler bir aralıkta çakışıyor (aynı eğridirler).",
    infinitasPeriodico:
      "Sonsuz çözüm var: sistem periyodik (çözümler sonsuza dek yinelenir).",
    sinSolucion: "Eğriler kesişmiyor.",
    sinSolucionNumerica: "Çözüm bulunamadı.",
    unaSolucion: "Çözüm:",
    nSoluciones: (n) => `Çözümler (${n}):`,
    yMas: (n) => `… ve ${n} tane daha`,
    enIntervalo: (min, max, variable) => `${min} ≤ ${variable} ≤ ${max} aralığında arandı.`,
    noResoluble: "Bu sistem tam olarak çözülemez; hiçbir çözüm listelenmiyor.",
    parcial: "Bazı eğri çiftleri çözülemedi: başka çözümler olabilir.",
    sinSolucionParcial:
      "Çözüm bulunamadı, ancak bazı eğri çiftleri çözülemedi: listede görünmemeleri " +
      "var olmadıkları anlamına gelmez.",
  },
  resumen: {
    raicesEstimadas: "[-10,10] aralığında tahminler (sertifikasız küme):",
    noRaicesEstimadas: "Örnekleme kök bulamadı.",

    raicesIntervalo: (intervalo) => `$${intervalo}$ aralığındaki kökler:`,
    noRaicesIntervalo: "Bu aralıkta kök yok.",
    raicesParcial: "Kısmi arama: bazı bölgeler çözümsüz kaldı.",
    raicesNoCertificadas: "Kök kümesi sertifikalandırılamadı.",
    raicesCalculando: "Kökler denetleniyor…",

    interseccionesYInfinitas: "y ekseni kesişimleri: sonsuz",
    interseccionesYDemasiadas: "y ekseni kesişimleri: gösterilemeyecek kadar çok",
    interseccionY: (punto) => `y kesişimi: $${punto}$`,
    noCortaY: "y eksenini kesmiyor",
    raicesInfinitas: "Kökler: sonsuz",
    raicesDemasiadas: "Kökler: gösterilemeyecek kadar çok",
    raicesPrefijo: "Kökler: ",
    raicesAproximadasPrefijo: "Kökler (yaklaşık): ",
    noRaices: "Gerçek kök yok",
    verticesInfinitos: "Tepe noktaları: sonsuz",
    verticesDemasiados: "Tepe noktaları: gösterilemeyecek kadar çok",
    noVertices: "Tepe noktası yok",
    vertice: (punto) => `Tepe noktası: $${punto}$`,
    identicamenteCero: "x’in her değeri bir köktür (özdeş sıfır fonksiyonu).",
    interseccionYNoDefinida: "y kesişimi: tanımsız ($x = 0$ noktasında süreksizlik)",
    verticeMin: (punto) => `En küçük tepe noktası: $${punto}$`,
    verticeMax: (punto) => `En büyük tepe noktası: $${punto}$`,
    sinDeterminar: "Bazı önemli noktalar belirlenemedi.",
  },
  polar: {
    titulo: "Kutupsal eğri",
    periodo: (p) => `Her $${p}$ değerinde yinelenir`,
    ordenRotacional: (n) => `${n} katlı dönel simetri`,
    simetriasPrefijo: "Simetri: ",
    simetriaPolo: "kutba göre",
    simetriaEjePolar: "kutup eksenine göre",
    simetriaVertical: "$\\theta = \\frac{\\pi}{2}$ doğrusuna göre",
    rangoRadial: (min, max) => `Yarıçap: $${min} \\le r \\le ${max}$`,
    radioConstante: (r) => `Sabit yarıçap $r = ${r}$`,
    cambiaSigno: "r işaret değiştirir: eğri kutbun karşı tarafına geçer",
    extremosEn: (thetaMax, thetaMin) =>
      `En büyük değer $\\theta = ${thetaMax}$ konumunda, en küçük değer $\\theta = ${thetaMin}$ konumunda`,
    masMultiplos: (texto, periodo) => `${texto} $\\left(+\\,k\\cdot ${periodo}\\right)$`,
    pasaPorPolo: (angulos) => `$\\theta = ${angulos}$ konumunda kutuptan geçer`,
    noPasaPorPolo: "Kutuptan geçmez",
    poloDemasiados: "Kutuptan birçok kez geçer",
    areaBarrida: (area, intervalo) => `$${intervalo}$ üzerinde süpürülen alan: $${area}$`,
    patron: {
      circunferenciaCentrada: "merkezi kutupta olan çember",
      circunferenciaPorPolo: "kutuptan geçen çember",
      rosa: (petalos) => `${petalos} yapraklı gül eğrisi`,
      cardioide: "kardioid",
      limaconLazo: "iç ilmeği olan limason",
      limaconHoyuelo: "çökük limason",
      limaconConvexo: "dışbükey limason",
    },
  },
  parametrica: {
    titulo: "Parametrik eğri",
    intervalo: (a, b) => `$${a} \\le t \\le ${b}$`,
    cerrada: "kapalı",
    periodo: (p) => `periyot $${p}$`,
    periodoExcede: (p) => `periyot $${p}$: eğrinin yalnızca bir bölümü çiziliyor`,
    caja: (xMin, xMax, yMin, yMax) =>
      `$${xMin} \\le x \\le ${xMax}$,  $${yMin} \\le y \\le ${yMax}$`,
    pasaPorOrigen: "Orijinden geçer",
    simetriasPrefijo: "Simetri: ",
    simetriaOrigen: "orijine göre",
    simetriaEjeX: "x eksenine göre",
    simetriaEjeY: "y eksenine göre",
    autointersecciones: (n) => `Kendisiyle kesişimler: ${n}`,
    sinAutointersecciones: "Kendisiyle kesişimi yok",
    longitud: (l) => `Uzunluk: $${l}$`,
    areaAlgebraica: (a) => `Cebirsel alan: $${a}$`,
    familia: {
      lissajous: (a, b, desfase) => `Lissajous ${a}:${b}, faz $${desfase}$`,
      elipse: "elips",
      circunferencia: "çember",
    },
  },
  integral: {
    titulo: "Belirli integral",
    impropia: (variable, x) => `$${variable} = ${x}$ noktasında genelleştirilmiş, yakınsak`,
    intervalo: (a, b, variable) => `$${a} \\le ${variable} \\le ${b}$`,
    intervaloVacio: "Boş aralık: tanım gereği integral 0’dır",
    limitesInvertidos: "Sınırlar ters sırada yazılmış: değerin işareti değişir",
    valorPrefijo: "Değer: ",
    valorEsArea: "eğrinin altındaki alan",
    valorBajoEje: "eğri eksenin altında kaldığı için değer negatiftir",
    valorFirmado: "işaretli alan: eksenin altındaki parçalar çıkarılır",
    integrandoNulo: "İntegrand aralık boyunca sıfırdır",
    cruces: (variable, lista) => `Ekseni $${variable} = ${lista}$ noktalarında keser`,
    crucesMuchos: "Ekseni birçok kez keser",
    areaPositiva: (area) => `Pozitif alan: $${area}$`,
    areaNegativa: (area) => `Negatif alan: $${area}$`,
    promedio: (v) => `Ortalama değer: $${v}$`,
  },
  derivada: {
    titulo: "Türev",
    pendienteEn0: (m) => `$x = 0$ noktasındaki eğim: $${m}$`,
    criticoUno: (item) => `Kritik nokta: ${item}`,
    criticosPrefijo: "Kritik noktalar:",
    criticoItem: (x, tipo) => `$x = ${x}$ (${tipo})`,
    tipo: {
      maximo: "yerel maksimum",
      minimo: "yerel minimum",
      estacionario: "durağan nokta",
      esquina: "köşe noktası",
      cuspide: "sivri uç",
      tangenteVertical: "düşey teğet",
    },
    criticosInfinitos: "Sonsuz sayıda kritik nokta (periyodik)",
    criticosDemasiados: "Listelenemeyecek kadar çok kritik nokta",
    creciente: (intervalo) => `$${intervalo}$ üzerinde artan`,
    decreciente: (intervalo) => `$${intervalo}$ üzerinde azalan`,
    inflexionUna: (x) => `Büküm noktası: $x = ${x}$`,
    inflexionesPrefijo: "Büküm noktaları:",
    inflexionesInfinitas: "Sonsuz sayıda büküm noktası (periyodik)",
    inflexionesDemasiadas: "Listelenemeyecek kadar çok büküm noktası",
    noDerivableUno: (x) => `$x = ${x}$ noktasında türevlenemez`,
    noDerivablesPrefijo: "Türevlenemeyen noktalar:",
    punto: (x) => `$x = ${x}$`,
    rangoAnalisis: (a, b) => `$${a} \\le x \\le ${b}$ aralığında incelendi`,
  },
  parametros: {
    mando: (nombre) => `${nombre} değeri`,
  },
  velo: {
    expresionNoValida: { etiqueta: "Geçersiz ifade", detalle: "Parantezleri, operatörleri ve fonksiyon bağımsız değişkenlerini denetleyin." },
    simboloNoSoportado: "Desteklenmeyen simge",
    simbolosNoSoportados: "Desteklenmeyen simgeler",
    simboloDetalle: (lista) =>
      `Motor ${lista} simgesini tanımıyor. İfadeyi bu simge olmadan yeniden yazın ` +
      "(veya eşdeğerini kullanın: \\cdot, \\times, \\div, \\pm, \\sqrt, \\frac…).",
    restriccionAjena: (escrita, propia) => ({
      etiqueta: "Başka bir değişken üzerindeki kısıtlama",
      detalle:
        `Tanım kümesi kısıtlaması ${escrita} değişkenini sınırlıyor, ancak bu blok ${propia} ` +
        `değişkeniyle çiziliyor. Aralığı ${propia} cinsinden yazın; aksi hâlde çizilecek bir şey kalmaz.`,
    }),
    restriccionIlegible: (texto) => ({
      etiqueta: "Okunamayan tanım kümesi kısıtlaması",
      detalle:
        `${texto} bu bloğun okuyabildiği bir aralık değil. {a ≤ x ≤ b}, {x ≥ a} veya ` +
        "{x ≤ b} biçiminde yazın; uçlarda sayılar veya adlandırılmış sabitler " +
        "(\\pi, e, \\infty) kullanın.",
    }),
    restriccionVacia: (variable, min, max) => ({
      etiqueta: "Boş aralık",
      detalle:
        `Kısıtlama aynı anda ${variable} ≥ ${min} ve ${variable} ≤ ${max} istiyor, ` +
        "dolayısıyla hiçbir nokta koşulu sağlamıyor. Tersini kastettiyseniz uçları değiştirin.",
    }),
    integrandoNoValido: {
      etiqueta: "Geçersiz integrand",
      detalle:
        "İntegrand x’in bir fonksiyonu olmalıdır. Bir denklem (`=` veya `y` içeren kapalı " +
        "eğri) integrallenmez: onu bir _graph bloğunda çizin.",
    },
    sinIntegral: {
      etiqueta: "İntegral yok",
      detalle: "LaTeX biçiminde belirli bir integral yazın, örneğin \\int_{a}^{b} f(x)\\,dx.",
    },
    sinSistema: {
      etiqueta: "Sistem yok",
      detalle: "Her satıra bir denklemgelecek şekilde bir denklem sistemi yazın (en az iki).",
    },
    sistemaIncompleto: {
      etiqueta: "Eksik sistem",
      detalle:
        "En az bir denklem eksik: bir sistem en az iki denklem ve iki bilinmeyen gerektirir.",
    },
    sinFuncion: {
      etiqueta: "Fonksiyon yok",
      detalle: "Çizilecek bir matematik ifadesi yazın.",
    },
    sinVector: {
      etiqueta: "Vektör yok",
      detalle: "Her satıra bir vektör yazın, örneğin v = (3, 2).",
    },
    nadaQueDibujar: {
      etiqueta: "Çizilecek bir şey yok",
      detalle:
        "Yazdığınız içerik yukarıda dizildi. Bir ok çizmek için vektörün sayısal " +
        "bileşenleri olmalıdır; örneğin v = (3, 2).",
    },
    motivosDivergencia: {
      primitivaPeriodica:
        "Periyodik ilkel fonksiyonun sonsuz uçta limiti yok; bu yüzden integral olağan anlamda yakınsamıyor.",
      primitivaSinLimite:
        "İlkel fonksiyonun sonsuz uçta sonlu bir limiti yok; bu yüzden integral olağan anlamda yakınsamıyor.",
      poloInterior:
        "Aralıktaki gerçel bir kutup, integralin olağan anlamda yakınsamasını engelliyor.",
      racionalLenta:
        "Rasyonel fonksiyon sonsuz bir uçta yeterince hızlı azalmıyor.",
      poloValorAbsoluto:
        "Mutlak değerin içindeki rasyonel bir kutup, integralin olağan anlamda yakınsamasını engelliyor.",
      poloTrigInterior:
        "Aralıktaki tam olarak belirlenmiş trigonometrik bir kutup, integralin olağan anlamda yakınsamasını engelliyor.",
      poloExtremo:
        "Bir uçtaki kutup, integralin olağan anlamda yakınsamasını engelliyor.",
      poloTrigExtremo:
        "Bir uçtaki tam olarak belirlenmiş trigonometrik bir kutup, integralin olağan anlamda yakınsamasını engelliyor.",
    },
  },
  vector: {
    vistas: {
      escrito: "Bloğun bildirdiği ifade",
      entrePuntos: "Noktalar arasındaki vektör",
      opciones: "Blok formülleri",
      ambas: "Her iki formül",
    },
    info: {
      chip: "Vektör ayrıntıları",
      entre: (a, b) => `${a} ile ${b} arasında`,
      modulo: "Büyüklük",
      direccion: "Yön",
      posicion: "Konum",
      unitario: "Birim vektör",
      escalar: "İç çarpım",
      angulo: "Açı",
      determinante: "Determinant",
      areaParalelogramo: "Paralelkenar alanı",
      areaTriangulo: "Üçgen alanı",
      perpendiculares: "Dik",
      paralelos: "Paralel",
      distancia: "Uzaklık",
      puntoMedio: "Orta nokta",
    },
  },
  trig: {
    anguloNoValido: (expr) => `Geçerli bir açı değil: “${expr}”`,
    componentes: {
      chip: "Bileşenler", seno: "sin (y)", coseno: "cos (x)", tangente: "tan",
    },
    info: {
      chip: "Açı ayrıntıları",
      seccionRazones: "Altı trigonometrik oran",
      seccionMedida: "Açı ölçüsü",
      seccionPosicion: "Çember üzerindeki konum",
      seccionRelacionados: "İlişkili açılar",
      grados: "Derece",
      radianes: "Radyan",
      ladoTerminal: "Bitim kenarı",
      posicion: {
        "I": "I. bölge",
        "II": "II. bölge",
        "III": "III. bölge",
        "IV": "IV. bölge",
        "ejeX+": "Pozitif x ekseni",
        "ejeX-": "Negatif x ekseni",
        "ejeY+": "Pozitif y ekseni",
        "ejeY-": "Negatif y ekseni",
      },
      referencia: "Referans açı",
      vueltas: "Tam dönüşler",
      coterminal: "Eş terminal asal açı",
      arco: "Yay uzunluğu",
      sector: "Daire dilimi alanı",
      complementario: "Tümler",
      suplementario: "Bütünler",
      opuesto: "Ters açı",
      antipoda: "Karşıt açı",
      pitagorica: "sin²θ + cos²θ",
      pitagoricaNota: "sayısal olarak doğrulandı",
      noDefinida: "tanımsız",
    },
  },
};

// Núcleo (español canónico) → turco.
export const VELO_NUCLEO_TR: Record<string, EtiquetaVelo> = {
  "Indefinida": {
    etiqueta: "Tanımsız",
    detalle: "İfade ℝ üzerinde tanımlı değil.",
  },
  "No definida en ℝ": {
    etiqueta: "ℝ üzerinde tanımsız",
    detalle: "İfade karmaşık değerler üretiyor ve gerçek düzlemde gösterilemiyor.",
  },
  "Indeterminada": {
    etiqueta: "Belirsiz",
    detalle: "İfade belirsiz bir biçim üretiyor.",
  },
  "Integral divergente": {
    etiqueta: "Iraksak integral",
    detalle: "İntegral yakınsamıyor.",
  },
  "Fuera de dominio": {
    etiqueta: "Tanım kümesi dışında",
    detalle: "İntegral aralığı fonksiyonun gerçek tanım kümesinin dışında kalıyor.",
  },
  "Límites no numéricos": {
    etiqueta: "Sayısal olmayan sınırlar",
    detalle: "İntegral sınırları gerçek bir sayıya değerlendirilmiyor.",
  },
};
