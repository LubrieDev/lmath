// i18n · Bahasa Indonesia
import type { EtiquetaVelo, Textos } from "./textos";

export const ID: Textos = {
  aviso: { cargado: "LMath berhasil dimuat!" },
  calculo: { calculando: "Menghitung…", noDisponible: "Perhitungan tidak dapat diselesaikan.", limite: "Perhitungan melampaui batasnya.", precision: "Ketelitian yang diperlukan tidak tercapai." },
  ajustes: {
    transformaciones: "Transformasi",
    despejarAuto: {
      etiqueta: "Nyatakan y secara otomatis",
      detalle:
        "Saat menampilkan persamaan, langsung tampilkan hasil dalam bentuk y = f(x) " +
        "tanpa menekan tombol “Nyatakan y”. Tombol tersebut disembunyikan dari panel.",
    },
    plano: "Bidang koordinat",
    unidadesEjes: {
      nombre: "Skala sumbu",
      detalle:
        "Angka, kelipatan π, Keduanya (berganti sesuai tingkat zoom), atau Otomatis (π hanya pada blok dengan trigonometri). Saat sumbu memakai π, dan pada pilihan Keduanya, kisi mempertahankan rasio 1:1.",
      numeros: "Angka",
      pi: "Kelipatan π",
      ambos: "Keduanya", auto: "Otomatis (π jika ada trigonometri)",
    },
    bloquearLimites: {
      etiqueta: "Kunci batas tampilan yang ditulis",
      detalle: "Jika blok menyatakan batasnya pada judul blok, seperti _graph(-4,4:-3,2), geser dan zoom tetap berada di dalam batas itu: Anda dapat memperbesar dan bergerak, tetapi tidak dapat memperkecil melewatinya. Blok dapat mengubahnya dengan lock atau free pada judulnya, misalnya _graph(-4,4:-3,2; free).",
    },
    puntosNotables: {
      etiqueta: "Tampilkan titik penting",
      detalle:
        "Tampilkan penanda akar, titik puncak, titik potong dengan sumbu y, dan solusi " +
        "sistem persamaan (titik potong kurva) pada bidang. Jika dinonaktifkan, penanda " +
        "disembunyikan, tetapi ringkasan ⓘ tetap mencantumkannya. Kursor silang dan " +
        "penelusuran kurva tetap berfungsi seperti biasa.",
    },
    encuadreAuto: {
      etiqueta: "Sesuaikan tampilan awal secara otomatis",
      detalle:
        "Perbesar tampilan awal jika kurva terbatas dan menyisakan banyak ruang kosong " +
        "(bentuk hati, lemniskata, astroid…). Tampilan hanya diperbesar: jika kurva mencapai " +
        "tepi, tampilan biasa dipertahankan. Pusat tampilan tetap di titik asal dan tombol " +
        "pemulihan mengembalikan tampilan ini.",
    },
    trig: {
      seccion: "Lingkaran satuan",
      unidad: {
        etiqueta: "Satuan sudut",
        detalle:
          "Satuan untuk label sudut dalam blok _trig (tanda skala, nilai, dan panel) serta " +
          "panel ⓘ pada _vector, yang tidak memiliki tombol satuan tersendiri. Pengaturan ini " +
          "hanya memengaruhi tampilan: angka tanpa satuan selalu dibaca sebagai radian, " +
          "sedangkan ° secara eksplisit menyatakan derajat. Mengganti satuan tidak mengubah " +
          "makna ekspresi yang sudah ditulis.",
      },
      opcionGrados: "Derajat",
      opcionRadianes: "Radian",
      opcionGradianes: "Gradian",
      iman: {
        etiqueta: "Sesuaikan otomatis ke sudut istimewa",
        detalle:
          "Saat titik diseret sepanjang lingkaran, sesuaikan posisinya secara otomatis ke sudut istimewa " +
          "(kelipatan 15°). Tahan Alt untuk menyeret dengan bebas tanpa menonaktifkan pilihan ini.",
      },
    },
    fuente: {
      seccion: "Teks",
      nombre: "Jenis huruf teks",
      detalle: "Jenis huruf teks LMath: tombol, panel, dan label sumbu. Rumus matematika tetap memakai hurufnya sendiri.",
      opciones: {
        lora: "Lora (bawaan)", interface: "Huruf antarmuka Obsidian", text: "Huruf teks catatan",
        monospace: "Huruf monospace", custom: "Huruf terpasang lainnya",
      },
      personalizada: {
        etiqueta: "Nama huruf",
        detalle: "Tulis seperti tercantum di sistem, misalnya Georgia. Jika tidak terpasang, huruf antarmuka yang dipakai.",
      },
    },
    idioma: {
      seccion: "Bahasa",
      nombre: "Bahasa",
      desc:
        "Bahasa antarmuka plugin (label, tombol, dan pesan). Semua pengaturan pada tab ini " +
        "langsung berlaku: blok yang terlihat dibangun ulang, sehingga zoom dan tampilannya " +
        "kembali ke keadaan awal.",
      opcionSistema: "Ikuti bahasa sistem",
      opcionObsidian: "Ikuti bahasa Obsidian",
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
  canvasNoDisponible: "Kesalahan: Canvas 2D tidak tersedia",
  limitesVista: {
    titulo: "Batas tampilan tidak valid",
    formato: "Gunakan _graph(x1,x2:y1,y2) sebagai judul blok. Contoh: _graph(-4,4:3,-2).",
    valores: "Keempat batas harus berupa bilangan berhingga yang membentuk interval yang dapat direpresentasikan. Gunakan titik sebagai tanda desimal.",
    orden: "Pada setiap sumbu, kedua batas harus berbeda; pada baris dom: batas minimum ditulis lebih dulu.",
    duplicada: "Nyatakan batas hanya sekali: pada judul blok atau pada baris dom:.",
    opcion: "Opsi judul blok tidak dikenal atau diulang. Gunakan batas x1,x2:y1,y2, satu satuan (numbers, pi, both, auto), serta lock atau free, dipisahkan dengan titik koma. Contoh: _graph(-4,4:-3,2; pi; lock).",
  },
  menuBloque: {
    chip: "Pengaturan blok",
    titulo: "Pengaturan blok",
    ejes: "Sumbu",
    global: "Global",
    globalDetalle: "Gunakan pengaturan umum plugin",
    numeros: "Angka",
    pi: "Kelipatan π",
    ambos: "Keduanya",
    auto: "Otomatis",
    vista: "Tampilan",
    vistaAutomatica: "Otomatis (menyesuaikan kurva)",
    fijarVista: "Sematkan tampilan ini",
    quitarVista: "Hapus",
    ayudaVista: "Pratinjau langsung: seret atau gunakan roda tetikus, lalu tekan “Sematkan tampilan ini” untuk menyimpan tampilan itu.",
    bloquear: "Kunci tampilan",
    bloquearDetalle: "Zoom dan geser tetap di dalam batas",
    bloquearSinVista: "Sematkan tampilan agar bisa dikunci",
    curvas: "Kurva",
    curva: (n: number) => `Kurva ${n}`,
    colorAuto: "Otomatis",
    colores: ["Biru", "Oranye", "Hijau", "Ungu", "Merah", "Sian"],
    trazos: { solid: "Utuh", dashed: "Putus-putus", dotted: "Titik-titik" },
    grosores: { thin: "Tipis", normal: "Normal", thick: "Tebal" },
    curvaCompartida: "Berbagi baris dengan persamaan lain: sunting di kode.",
    cabeceraIlegible: "Header blok berisi kesalahan. Perbaiki di kode untuk memakai pengaturan ini.",
    sinNota: "Blok ini tidak berada di catatan yang dapat disunting.",
    noEscrito: "Catatan berubah sementara itu; tidak ada yang ditulis.",
    pestanaEcuaciones: "Persamaan",
    pestanaParametros: "Parameter",
    ecuacionesAyuda: "Satu persamaan per baris. Disimpan ke catatan saat Anda berhenti mengetik.",
    limites: "Batas tepat",
    aplicar: "Terapkan",
    limitesInvalidos: "Setiap sumbu memerlukan dua angka berbeda.",
    desde: "dari",
    hasta: "sampai",
    dominio: "Gambar hanya pada",
    dominioInvalido: "Selang itu tidak dapat diterapkan. Periksa ujungnya atau sunting di Persamaan.",
    sinCurvas: "Tulis persamaan untuk mengatur kurvanya.",
    parametrosVacio: "Belum ada parameter. Parameter seperti A = 1 muncul di blok sebagai penggeser.",
    nombre: "nama",
    valor: "nilai",
    nuevoParametro: "Parameter baru",
    anadir: "Tambah",
    borrar: (nombre: string) => `Hapus ${nombre}`,
    parametroInvalido: "Nama atau nilai tidak sah (x dan y tidak bisa jadi parameter, nama tidak boleh berulang).",
    cercaEnCodigo: "Baris berisi ``` akan menutup blok; tidak ada yang disimpan.",
    copiarImagen: "Salin gambar",
    guardarPng: "Simpan PNG",
    copiarCodigo: "Salin kode",
    imagenCopiada: "Gambar disalin.",
    codigoCopiado: "Kode disalin.",
    imagenGuardada: (ruta: string) => `Gambar disimpan di ${ruta}`,
    noExportado: "Tidak dapat mengekspor.",
  },
  botones: {
    vistaInicial: "Tampilan awal (atur ulang zoom dan pergeseran)",
    acercar: "Perbesar (+)",
    alejar: "Perkecil (−)",
    carril: "Penelusuran kurva: ikuti kurva dengan A/D, ubah zoom dengan W/S (Shift = kontrol presisi)",
    seleccionarEcuacion: (n) => `Pilih persamaan ${n}`,
    solucionesSistema: "Solusi sistem persamaan",
    resumenNotables: "Ringkasan titik penting",
    parametros: "Penggeser parameter",
    resumenIntegral: "Tentang integral ini",
    resumenDerivada: "Informasi tentang f dari turunannya",
    original: "Ekspresi awal",
    verFormula: "Tampilkan rumus",
    verPlano: "Tampilkan bidang",
    verCirculo: "Tampilkan lingkaran",
    cerrarFormula: "Sembunyikan rumus",
    editarBloque: "Edit blok",
    transformaciones: "Transformasi",
    cerrarMenu: "Tutup menu",
    reproducir: "Putar (gerakkan titik mengelilingi lingkaran)",
    pausar: "Jeda",
    despejarY: "Nyatakan y",
    operador: "Operator",
    derivadaEvaluada: "Hasil diferensiasi",
    derivada: "Turunan",
    operadorYDerivada: "Operator dan turunan",
    primitivaEvaluada: "Antiturunan yang dievaluasi pada batas integral",
    primitiva: "Antiturunan",
    operadorYPrimitiva: "Operator dan antiturunan",
  },
  crosshair: { indefinido: "tidak terdefinisi" },
  solucion: {
    sinSistema: "Tidak ada sistem persamaan. Tuliskan setidaknya dua persamaan, satu per baris.",
    sistemaIncompleto:
      "Sistem persamaan belum lengkap: setidaknya satu persamaan belum ditulis. " +
      "Sistem memerlukan setidaknya dua persamaan dan dua variabel yang belum diketahui.",
    infinitasCoinciden: "Tak hingga banyak solusi: kurva berimpit pada suatu bagian.",
    infinitasPeriodico: "Tak hingga banyak solusi: sistem bersifat periodik dan solusinya terus berulang.",
    sinSolucion: "Kurva tidak berpotongan.",
    sinSolucionNumerica: "Tidak ditemukan solusi.",
    unaSolucion: "Solusi:",
    nSoluciones: (n) => `Solusi (${n}):`,
    yMas: (n) => `… dan ${n} lainnya`,
    enIntervalo: (min, max, variable) => `Pencarian dilakukan pada ${min} ≤ ${variable} ≤ ${max}.`,
    noResoluble: "Sistem ini tidak dapat diselesaikan secara eksak; tidak ada solusi yang dicantumkan.",
    parcial: "Beberapa pasangan kurva belum dapat diselesaikan: mungkin masih ada solusi lain.",
    sinSolucionParcial:
      "Tidak ditemukan solusi, tetapi beberapa pasangan kurva belum dapat diselesaikan. " +
      "Tidak tercantum bukan berarti tidak ada.",
  },
  resumen: {
    raicesEstimadas: "Perkiraan dalam [-10,10] (himpunan belum tersertifikasi):",
    noRaicesEstimadas: "Pengambilan sampel tidak mendeteksi akar.",

    raicesIntervalo: (intervalo) => `Akar dalam $${intervalo}$:`,
    noRaicesIntervalo: "Tidak ada akar dalam interval ini.",
    raicesParcial: "Pencarian sebagian: beberapa daerah belum terselesaikan.",
    raicesNoCertificadas: "Himpunan akar belum dapat disertifikasi.",
    raicesCalculando: "Memeriksa akar…",

    interseccionesYInfinitas: "Titik potong dengan sumbu y: tak hingga banyak",
    interseccionesYDemasiadas: "Titik potong dengan sumbu y: terlalu banyak untuk ditampilkan",
    interseccionY: (punto) => `Titik potong dengan sumbu y: $${punto}$`,
    noCortaY: "Tidak memotong sumbu y",
    raicesInfinitas: "Akar: tak hingga banyak",
    raicesDemasiadas: "Akar: terlalu banyak untuk ditampilkan",
    raicesPrefijo: "Akar: ",
    raicesAproximadasPrefijo: "Akar (perkiraan): ",
    noRaices: "Tidak ada akar real",
    verticesInfinitos: "Titik puncak: tak hingga banyak",
    verticesDemasiados: "Titik puncak: terlalu banyak untuk ditampilkan",
    noVertices: "Tidak ada titik puncak",
    vertice: (punto) => `Titik puncak: $${punto}$`,
    identicamenteCero: "Setiap nilai x merupakan akar (fungsi identik nol).",
    interseccionYNoDefinida: "Titik potong dengan sumbu y tidak terdefinisi (diskontinuitas pada $x = 0$)",
    verticeMin: (punto) => `Titik puncak minimum: $${punto}$`,
    verticeMax: (punto) => `Titik puncak maksimum: $${punto}$`,
    sinDeterminar: "Beberapa titik penting belum dapat ditentukan.",
  },
  polar: {
    titulo: "Kurva polar",
    periodo: (p) => `Berulang setiap $${p}$`,
    ordenRotacional: (n) => `Simetri putar berorde ${n}`,
    simetriasPrefijo: "Simetri: ",
    simetriaPolo: "terhadap kutub",
    simetriaEjePolar: "terhadap sumbu polar",
    simetriaVertical: "terhadap $\\theta = \\frac{\\pi}{2}$",
    rangoRadial: (min, max) => `Koordinat radial: $${min} \\le r \\le ${max}$`,
    radioConstante: (r) => `Koordinat radial konstan $r = ${r}$`,
    cambiaSigno: "r berubah tanda: kurva berpindah ke sisi berlawanan dari kutub",
    extremosEn: (thetaMax, thetaMin) =>
      `Maksimum pada $\\theta = ${thetaMax}$, minimum pada $\\theta = ${thetaMin}$`,
    masMultiplos: (texto, periodo) => `${texto} $\\left(+\\,k\\cdot ${periodo}\\right)$`,
    pasaPorPolo: (angulos) => `Melalui kutub pada $\\theta = ${angulos}$`,
    noPasaPorPolo: "Tidak melalui kutub",
    poloDemasiados: "Melalui kutub berkali-kali",
    areaBarrida: (area, intervalo) => `Luas yang disapu pada $${intervalo}$: $${area}$`,
    patron: {
      circunferenciaCentrada: "lingkaran berpusat di kutub",
      circunferenciaPorPolo: "lingkaran yang melalui kutub",
      rosa: (petalos) => `kurva mawar dengan ${petalos} kelopak`,
      cardioide: "kardioid",
      limaconLazo: "limaçon dengan loop dalam",
      limaconHoyuelo: "limaçon berlekuk",
      limaconConvexo: "limaçon cembung",
    },
  },
  parametrica: {
    titulo: "Kurva parametrik",
    intervalo: (a, b) => `$${a} \\le t \\le ${b}$`,
    cerrada: "tertutup",
    periodo: (p) => `periode $${p}$`,
    periodoExcede: (p) => `periode $${p}$: hanya sebagian kurva yang digambar`,
    caja: (xMin, xMax, yMin, yMax) =>
      `$${xMin} \\le x \\le ${xMax}$,  $${yMin} \\le y \\le ${yMax}$`,
    pasaPorOrigen: "Melalui titik asal",
    simetriasPrefijo: "Simetri: ",
    simetriaOrigen: "terhadap titik asal",
    simetriaEjeX: "terhadap sumbu x",
    simetriaEjeY: "terhadap sumbu y",
    autointersecciones: (n) => `Titik potong diri: ${n}`,
    sinAutointersecciones: "Tidak memiliki titik potong diri",
    longitud: (l) => `Panjang: $${l}$`,
    areaAlgebraica: (a) => `Luas aljabar: $${a}$`,
    familia: {
      lissajous: (a, b, desfase) => `Kurva Lissajous ${a}:${b}, beda fase $${desfase}$`,
      elipse: "elips",
      circunferencia: "lingkaran",
    },
  },
  integral: {
    titulo: "Integral tentu",
    impropia: (variable, x) => `tak wajar pada $${variable} = ${x}$, konvergen`,
    intervalo: (a, b, variable) => `$${a} \\le ${variable} \\le ${b}$`,
    intervaloVacio: "Interval kosong: integral bernilai 0 menurut definisi",
    limitesInvertidos: "Batas ditulis dalam urutan terbalik: nilai berubah tanda",
    valorPrefijo: "Nilai: ",
    valorEsArea: "luas di bawah kurva",
    valorBajoEje: "kurva berada di bawah sumbu, sehingga nilainya negatif",
    valorFirmado: "luas bertanda: bagian di bawah sumbu dikurangkan",
    integrandoNulo: "Integran bernilai nol di seluruh interval",
    cruces: (variable, lista) => `Memotong sumbu pada $${variable} = ${lista}$`,
    crucesMuchos: "Memotong sumbu berkali-kali",
    areaPositiva: (area) => `Luas positif: $${area}$`,
    areaNegativa: (area) => `Luas negatif: $${area}$`,
    promedio: (v) => `Nilai rata-rata: $${v}$`,
  },
  derivada: {
    titulo: "Turunan",
    pendienteEn0: (m) => `Kemiringan pada $x = 0$: $${m}$`,
    criticoUno: (item) => `Titik kritis: ${item}`,
    criticosPrefijo: "Titik kritis:",
    criticoItem: (x, tipo) => `$x = ${x}$ (${tipo})`,
    tipo: {
      maximo: "maksimum lokal",
      minimo: "minimum lokal",
      estacionario: "titik stasioner",
      esquina: "titik sudut",
      cuspide: "titik cusp",
      tangenteVertical: "garis singgung vertikal",
    },
    criticosInfinitos: "Tak hingga banyak titik kritis (periodik)",
    criticosDemasiados: "Terlalu banyak titik kritis untuk dicantumkan",
    creciente: (intervalo) => `Naik pada $${intervalo}$`,
    decreciente: (intervalo) => `Turun pada $${intervalo}$`,
    inflexionUna: (x) => `Titik belok: $x = ${x}$`,
    inflexionesPrefijo: "Titik belok:",
    inflexionesInfinitas: "Tak hingga banyak titik belok (periodik)",
    inflexionesDemasiadas: "Terlalu banyak titik belok untuk dicantumkan",
    noDerivableUno: (x) => `Tidak terdiferensialkan pada $x = ${x}$`,
    noDerivablesPrefijo: "Tidak terdiferensialkan pada:",
    punto: (x) => `$x = ${x}$`,
    rangoAnalisis: (a, b) => `Dianalisis pada $${a} \\le x \\le ${b}$`,
  },
  parametros: { mando: (nombre) => `Nilai ${nombre}` },
  velo: {
    expresionNoValida: {
      etiqueta: "Ekspresi tidak valid",
      detalle: "Periksa tanda kurung, operator, dan argumen fungsi.",
    },
    simboloNoSoportado: "Simbol tidak didukung",
    simbolosNoSoportados: "Simbol tidak didukung",
    simboloDetalle: (lista) =>
      `Mesin perhitungan tidak mengenali ${lista}. Tulis ulang ekspresi tanpa simbol tersebut ` +
      "atau gunakan padanannya: \\cdot, \\times, \\div, \\pm, \\sqrt, \\frac…",
    restriccionAjena: (escrita, propia) => ({
      etiqueta: "Pembatasan pada variabel lain",
      detalle:
        `Pembatasan domain berlaku untuk ${escrita}, tetapi blok ini digambar terhadap ${propia}. ` +
        `Tuliskan interval untuk ${propia}, atau tidak ada yang dapat digambar.`,
    }),
    restriccionIlegible: (texto) => ({
      etiqueta: "Pembatasan domain tidak dapat dibaca",
      detalle:
        `${texto} bukan interval yang dapat dibaca oleh blok ini. Tuliskan dalam bentuk {a ≤ x ≤ b}, ` +
        "{x ≥ a}, atau {x ≤ b}, dengan angka atau konstanta bernama (\\pi, e, \\infty) sebagai batasnya.",
    }),
    restriccionVacia: (variable, min, max) => ({
      etiqueta: "Interval kosong",
      detalle:
        `Pembatasan mensyaratkan ${variable} ≥ ${min} dan ${variable} ≤ ${max} sekaligus, ` +
        "sehingga tidak ada titik yang memenuhi. Tukar batasnya jika urutannya terbalik.",
    }),
    integrandoNoValido: {
      etiqueta: "Integran tidak valid",
      detalle:
        "Integran harus berupa fungsi dari x. Persamaan (kurva implisit dengan `=` " +
        "atau `y`) tidak diintegralkan: gambarkan dalam blok _graph.",
    },
    sinIntegral: {
      etiqueta: "Tidak ada integral",
      detalle: "Tuliskan integral tentu dalam LaTeX, misalnya \\int_{a}^{b} f(x)\\,dx.",
    },
    sinSistema: {
      etiqueta: "Tidak ada sistem persamaan",
      detalle: "Tuliskan sistem persamaan, satu persamaan per baris (setidaknya dua).",
    },
    sistemaIncompleto: {
      etiqueta: "Sistem persamaan belum lengkap",
      detalle: "Setidaknya satu persamaan belum ditulis: diperlukan setidaknya dua persamaan dan dua variabel yang belum diketahui.",
    },
    sinFuncion: {
      etiqueta: "Tidak ada fungsi",
      detalle: "Tuliskan ekspresi matematika untuk digambar grafiknya.",
    },
    sinVector: {
      etiqueta: "Tidak ada vektor",
      detalle: "Tuliskan satu vektor per baris, misalnya v = (3, 2).",
    },
    nadaQueDibujar: {
      etiqueta: "Tidak ada yang dapat digambar",
      detalle:
        "Ekspresi yang Anda tulis ditampilkan di atas. Untuk menggambar panah, vektor harus " +
        "memiliki komponen numerik, seperti v = (3, 2).",
    },
    motivosDivergencia: {
      primitivaPeriodica:
        "Antiturunan periodik tidak memiliki limit di batas tak hingga, sehingga integral tidak konvergen dalam arti biasa.",
      primitivaSinLimite:
        "Antiturunan tidak memiliki limit berhingga di batas tak hingga, sehingga integral tidak konvergen dalam arti biasa.",
      poloInterior:
        "Kutub real di dalam interval membuat integral tidak konvergen dalam arti biasa.",
      racionalLenta:
        "Fungsi rasional tidak menurun cukup cepat di batas tak hingga.",
      poloValorAbsoluto:
        "Kutub rasional di dalam nilai mutlak membuat integral tidak konvergen dalam arti biasa.",
      poloTrigInterior:
        "Kutub trigonometri eksak di dalam interval membuat integral tidak konvergen dalam arti biasa.",
      poloExtremo:
        "Kutub di salah satu batas membuat integral tidak konvergen dalam arti biasa.",
      poloTrigExtremo:
        "Kutub trigonometri eksak di salah satu batas membuat integral tidak konvergen dalam arti biasa.",
    },
  },
  vector: {
    vistas: {
      escrito: "Yang dinyatakan dalam blok",
      entrePuntos: "Vektor di antara titik-titik",
      opciones: "Rumus dalam blok",
      ambas: "Kedua rumus",
    },
    info: {
      chip: "Detail vektor",
      entre: (a, b) => `Antara ${a} dan ${b}`,
      modulo: "Panjang",
      direccion: "Arah",
      posicion: "Posisi",
      unitario: "Vektor satuan",
      escalar: "Hasil kali titik",
      angulo: "Sudut",
      determinante: "Determinan",
      areaParalelogramo: "Luas jajargenjang",
      areaTriangulo: "Luas segitiga",
      perpendiculares: "Tegak lurus",
      paralelos: "Sejajar",
      distancia: "Jarak",
      puntoMedio: "Titik tengah",
    },
  },
  trig: {
    anguloNoValido: (expr) => `Sudut tidak valid: “${expr}”`,
    // Notación común a las fórmulas, la tabla y el panel; no cambia la sintaxis pública.
    componentes: { chip: "Komponen", seno: "sin (y)", coseno: "cos (x)", tangente: "tan" },
    info: {
      chip: "Detail sudut",
      seccionRazones: "Enam perbandingan trigonometri",
      seccionMedida: "Ukuran sudut",
      seccionPosicion: "Posisi pada lingkaran",
      seccionRelacionados: "Sudut terkait",
      grados: "Derajat",
      radianes: "Radian",
      ladoTerminal: "Sisi terminal",
      posicion: {
        I: "Kuadran I",
        II: "Kuadran II",
        III: "Kuadran III",
        IV: "Kuadran IV",
        "ejeX+": "Sumbu x positif",
        "ejeX-": "Sumbu x negatif",
        "ejeY+": "Sumbu y positif",
        "ejeY-": "Sumbu y negatif",
      },
      referencia: "Sudut acuan",
      vueltas: "Putaran penuh",
      coterminal: "Sudut koterminal utama",
      arco: "Panjang busur",
      sector: "Luas juring",
      complementario: "Sudut berpenyiku",
      suplementario: "Sudut berpelurus",
      opuesto: "Sudut dengan tanda berlawanan",
      antipoda: "Sudut ke titik yang berseberangan pada diameter",
      pitagorica: "sin²θ + cos²θ",
      pitagoricaNota: "diperiksa secara numerik",
      noDefinida: "tidak terdefinisi",
    },
  },
};

// Claves canónicas del núcleo; solo se traduce la presentación.
export const VELO_NUCLEO_ID: Record<string, EtiquetaVelo> = {
  "Indefinida": {
    etiqueta: "Tidak terdefinisi",
    detalle: "Ekspresi tidak terdefinisi pada ℝ.",
  },
  "No definida en ℝ": {
    etiqueta: "Tidak terdefinisi pada ℝ",
    detalle: "Ekspresi menghasilkan nilai kompleks dan tidak dapat digambar pada bidang real.",
  },
  "Indeterminada": {
    etiqueta: "Bentuk tak tentu",
    detalle: "Ekspresi menghasilkan bentuk tak tentu.",
  },
  "Integral divergente": {
    etiqueta: "Integral divergen",
    detalle: "Integral tidak konvergen.",
  },
  "Fuera de dominio": {
    etiqueta: "Di luar domain",
    detalle: "Interval integrasi berada di luar domain real fungsi.",
  },
  "Límites no numéricos": {
    etiqueta: "Batas bukan bilangan",
    detalle: "Batas integral tidak menghasilkan bilangan real saat dievaluasi.",
  },
};
