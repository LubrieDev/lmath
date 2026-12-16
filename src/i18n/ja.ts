// i18n · 日本語
import type { EtiquetaVelo, Textos } from "./textos";

export const JA: Textos = {
  aviso: { cargado: "LMath を読み込みました！" },
  calculo: {
    calculando: "計算中…",
    noDisponible: "計算を実行できません。",
    limite: "計算の上限を超えました。",
    precision: "必要な精度に達しませんでした。",
  },
  ajustes: {
    transformaciones: "変換",
    despejarAuto: {
      etiqueta: "自動的に解く",
      detalle:
        "方程式を表示するときに「解く」を押さなくても、解いた結果（y = f(x)）を" +
        "そのまま表示します。パネルの「解く」ボタンは非表示になります。",
    },
    plano: "平面",
    unidadesEjes: {
      nombre: "軸の単位",
      detalle:
        "数値、π の倍数、両方（ズームに応じて切り替え）、自動（三角関数を含むブロックのみ π）から選びます。軸に π を使うときと「両方」では、方眼の縦横比は 1:1 に保たれます。",
      numeros: "数値",
      pi: "π の倍数",
      ambos: "両方", auto: "自動（三角関数があれば π）",
    },
    bloquearLimites: {
      etiqueta: "記述した表示範囲を固定",
      detalle: "ブロックの見出しで範囲を宣言した場合（例: _graph(-4,4:-3,2)）、移動とズームはその範囲内に制限されます。拡大や移動はできますが、範囲の外まで縮小することはできません。見出しに lock または free を書くとブロックごとに変更できます（例: _graph(-4,4:-3,2; free)）。",
    },
    puntosNotables: {
      etiqueta: "主要点を表示",
      detalle:
        "根、頂点、y 切片、および方程式系の解（曲線の交点）を平面上に描きます。" +
        "無効にすると平面はきれいなままですが、ⓘ の概要には引き続き表示され、" +
        "十字カーソルと曲線トレースの動作は変わりません。",
    },
    encuadreAuto: {
      etiqueta: "自動フレーミング",
      detalle:
        "曲線が有界で平面に余白が多く残る場合（ハート形、レムニスケート、アストロイドなど）、" +
        "初期表示を拡大します。拡大のみで縮小はしません。曲線が表示範囲の端に達する場合は" +
        "通常のフレーミングを保ちます。表示の中心は原点のままで、復元キーはこの表示に戻ります。",
    },
    trig: {
      seccion: "単位円",
      unidad: {
        etiqueta: "角度の単位",
        detalle:
          "_trig ブロック（目盛り、読み取り値、パネル）と、専用の切り替えがない _vector の " +
          "ⓘ パネルで角度を表示する単位です。表示だけの設定です。ブロックに入力する内容は" +
          "常に同じように解釈され、単位のない数値はラジアン、° は度を明示します。" +
          "切り替えても、すでに入力した式の意味は変わりません。",
      },
      opcionGrados: "度",
      opcionRadianes: "ラジアン",
      opcionGradianes: "グラード",
      iman: {
        etiqueta: "特別な角にスナップ",
        detalle:
          "円周上の点をドラッグするとき、特別な角（15° の倍数）にスナップします。" +
          "Alt を押しながらドラッグすると、この設定を変えずに自由に動かせます。",
      },
    },
    fuente: {
      seccion: "文字",
      nombre: "テキストのフォント",
      detalle: "LMath の文字（ボタン、パネル、軸ラベル）のフォントです。数式のフォントは変わりません。",
      opciones: {
        lora: "Lora（既定）", interface: "Obsidian のインターフェースフォント", text: "ノート本文のフォント",
        monospace: "等幅フォント", custom: "その他のインストール済みフォント",
      },
      personalizada: {
        etiqueta: "フォント名",
        detalle: "システムに表示される名前を入力します（例：Georgia）。インストールされていない場合はインターフェースフォントを使います。",
      },
    },
    idioma: {
      seccion: "言語",
      nombre: "言語",
      desc:
        "プラグインのインターフェース（ラベル、ボタン、メッセージ）の言語です。" +
        "このタブの設定はすべて即座に反映され、表示中のブロックも再構築されます。" +
        "その際、ズームと表示は初期状態に戻ります。",
      opcionSistema: "システムの言語に合わせる",
      opcionObsidian: "Obsidian の言語に合わせる",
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
  canvasNoDisponible: "エラー: Canvas 2D を利用できません",
  limitesVista: {
    titulo: "表示範囲の指定が無効です",
    formato: "ブロックの見出しには _graph(x1,x2:y1,y2) を使います。例: _graph(-4,4:3,-2)。",
    valores: "4 つの範囲はすべて有限の数値で、表現可能な区間を構成する必要があります。小数にはドットを使ってください。",
    orden: "各軸の二つの限界値は異なっていなければならず、dom: 行では最小値を先に書きます。",
    duplicada: "範囲は見出しまたは dom: 行のどちらか一方だけで宣言してください。",
    opcion: "見出しのオプションが不明か重複しています。範囲 x1,x2:y1,y2、単位を 1 つ（numbers、pi、both、auto）、lock または free をセミコロンで区切って指定してください。例: _graph(-4,4:-3,2; pi; lock)。",
  },
  menuBloque: {
    chip: "ブロック設定",
    titulo: "ブロック設定",
    ejes: "軸",
    global: "全体",
    globalDetalle: "プラグイン全体の設定を使う",
    numeros: "数値",
    pi: "πの倍数",
    ambos: "両方",
    auto: "自動",
    vista: "表示範囲",
    vistaAutomatica: "自動(曲線に合わせる)",
    fijarVista: "この表示を固定",
    quitarVista: "解除",
    ayudaVista: "ライブプレビュー:ドラッグやホイールで調整し、「この表示を固定」でその表示範囲を保存します。",
    bloquear: "表示をロック",
    bloquearDetalle: "ズームと移動を範囲内に制限します",
    bloquearSinVista: "ロックするには表示を固定してください",
    curvas: "曲線",
    curva: (n: number) => `曲線 ${n}`,
    colorAuto: "自動",
    colores: ["青", "オレンジ", "緑", "紫", "赤", "シアン"],
    trazos: { solid: "実線", dashed: "破線", dotted: "点線" },
    grosores: { thin: "細い", normal: "標準", thick: "太い" },
    curvaCompartida: "他の式と同じ行にあります。コードで編集してください。",
    cabeceraIlegible: "ブロックのヘッダーにエラーがあります。この設定を使うにはコードで修正してください。",
    sinNota: "このブロックは編集可能なノートにありません。",
    noEscrito: "その間にノートが変更されたため、何も書き込まれませんでした。",
    pestanaEcuaciones: "数式",
    pestanaParametros: "パラメータ",
    ecuacionesAyuda: "1行に1つの式。入力を止めるとノートに保存されます。",
    limites: "正確な範囲",
    aplicar: "適用",
    limitesInvalidos: "各軸には異なる2つの数が必要です。",
    desde: "開始",
    hasta: "終了",
    dominio: "描画する区間",
    dominioInvalido: "この区間は適用できません。端点を確認するか、「数式」で編集してください。",
    sinCurvas: "式を書くと曲線を設定できます。",
    parametrosVacio: "パラメータはありません。A = 1 のようなパラメータはブロックにスライダーとして表示されます。",
    nombre: "名前",
    valor: "値",
    nuevoParametro: "新しいパラメータ",
    anadir: "追加",
    borrar: (nombre: string) => `${nombre} を削除`,
    parametroInvalido: "名前か値が無効です(x と y はパラメータにできず、名前の重複もできません)。",
    cercaEnCodigo: "``` を含む行はブロックを閉じてしまうため、保存しませんでした。",
    copiarImagen: "画像をコピー",
    guardarPng: "PNGを保存",
    copiarCodigo: "コードをコピー",
    imagenCopiada: "画像をコピーしました。",
    codigoCopiado: "コードをコピーしました。",
    imagenGuardada: (ruta: string) => `画像を ${ruta} に保存しました`,
    noExportado: "書き出せませんでした。",
  },
  botones: {
    vistaInicial: "初期表示（ズームと移動を元に戻す）",
    acercar: "拡大（+）",
    alejar: "縮小（−）",
    carril: "曲線トレース: A/D で曲線をたどり、W/S でズーム（Shift で微調整）",
    seleccionarEcuacion: (n) => `方程式 ${n} を選択`,
    solucionesSistema: "方程式系の解",
    resumenNotables: "主要点の概要",
    parametros: "パラメータのスライダー",
    resumenIntegral: "この積分について",
    resumenDerivada: "導関数が f について示すこと",
    original: "元の式",
    verFormula: "数式を表示",
    verPlano: "平面を表示",
    verCirculo: "円を表示",
    cerrarFormula: "数式を隠す",
    editarBloque: "ブロックを編集",
    transformaciones: "変換",
    cerrarMenu: "メニューを閉じる",
    reproducir: "再生（円を一周）",
    pausar: "一時停止",
    despejarY: "y について解く",
    operador: "演算子",
    derivadaEvaluada: "計算した導関数",
    derivada: "導関数",
    operadorYDerivada: "演算子と導関数",
    primitivaEvaluada: "計算した原始関数",
    primitiva: "原始関数",
    operadorYPrimitiva: "演算子と原始関数",
  },
  crosshair: {
    indefinido: "未定義",
  },
  solucion: {
    sinSistema: "方程式系がありません。少なくとも 2 つの方程式を 1 行ずつ入力してください。",
    sistemaIncompleto:
      "方程式系が不完全です。少なくとも 1 つの方程式がありません。方程式系には" +
      "最低 2 つの方程式と 2 つの未知数が必要です。",
    infinitasCoinciden:
      "解が無限にあります。曲線が一定の区間で一致しています（同じ曲線です）。",
    infinitasPeriodico:
      "解が無限にあります。方程式系が周期的で、解が終わりなく繰り返されます。",
    sinSolucion: "曲線は交わりません。",
    sinSolucionNumerica: "解が見つかりませんでした。",
    unaSolucion: "解:",
    nSoluciones: (n) => `解（${n} 個）:`,
    yMas: (n) => `…ほか ${n} 個`,
    enIntervalo: (min, max, variable) => `${min} ≤ ${variable} ≤ ${max} の範囲を探索しました。`,
    noResoluble: "この方程式系は厳密には解けません。解は表示されていません。",
    parcial: "一部の曲線の組を解けませんでした。さらに解が存在する可能性があります。",
    sinSolucionParcial:
      "解は見つかりませんでしたが、一部の曲線の組を解けませんでした。" +
      "表示されていないからといって、解が存在しないわけではありません。",
  },
  resumen: {
    raicesEstimadas: "[-10,10] 内の推定値（未証明の集合）:",
    noRaicesEstimadas: "サンプリングでは根を検出できませんでした。",

    raicesIntervalo: (intervalo) => `区間 $${intervalo}$ の根:`,
    noRaicesIntervalo: "この区間には根がありません。",
    raicesParcial: "部分的な探索です。未解決の領域が残っています。",
    raicesNoCertificadas: "根の集合を証明できませんでした。",
    raicesCalculando: "根を確認しています…",

    interseccionesYInfinitas: "y 軸との交点: 無限にあり",
    interseccionesYDemasiadas: "y 軸との交点: 多すぎて表示できません",
    interseccionY: (punto) => `y 切片: $${punto}$`,
    noCortaY: "y 軸とは交わりません",
    raicesInfinitas: "根: 無限にあり",
    raicesDemasiadas: "根: 多すぎて表示できません",
    raicesPrefijo: "根: ",
    raicesAproximadasPrefijo: "根（近似）: ",
    noRaices: "実数根はありません",
    verticesInfinitos: "頂点: 無限にあり",
    verticesDemasiados: "頂点: 多すぎて表示できません",
    noVertices: "頂点はありません",
    vertice: (punto) => `頂点: $${punto}$`,
    identicamenteCero: "x のすべての値が根です（恒等的に零の関数）。",
    interseccionYNoDefinida: "y 切片: 未定義（$x = 0$ で不連続）",
    verticeMin: (punto) => `最小頂点: $${punto}$`,
    verticeMax: (punto) => `最大頂点: $${punto}$`,
    sinDeterminar: "一部の主要点を特定できませんでした。",
  },
  polar: {
    titulo: "極座標曲線",
    periodo: (p) => `周期 $${p}$ で繰り返す`,
    ordenRotacional: (n) => `${n} 回回転対称`,
    simetriasPrefijo: "対称性: ",
    simetriaPolo: "極に関して",
    simetriaEjePolar: "極軸に関して",
    simetriaVertical: "$\\theta = \\frac{\\pi}{2}$ に関して",
    rangoRadial: (min, max) => `半径: $${min} \\le r \\le ${max}$`,
    radioConstante: (r) => `一定の半径 $r = ${r}$`,
    cambiaSigno: "r の符号が変わるため、曲線は極の反対側へ移ります",
    extremosEn: (thetaMax, thetaMin) =>
      `$\\theta = ${thetaMax}$ で最大、$\\theta = ${thetaMin}$ で最小`,
    masMultiplos: (texto, periodo) => `${texto} $\\left(+\\,k\\cdot ${periodo}\\right)$`,
    pasaPorPolo: (angulos) => `$\\theta = ${angulos}$ で極を通る`,
    noPasaPorPolo: "極を通りません",
    poloDemasiados: "極を何度も通ります",
    areaBarrida: (area, intervalo) => `$${intervalo}$ で掃引される面積: $${area}$`,
    patron: {
      circunferenciaCentrada: "極を中心とする円",
      circunferenciaPorPolo: "極を通る円",
      rosa: (petalos) => `花びら ${petalos} 枚のバラ曲線`,
      cardioide: "カージオイド",
      limaconLazo: "内側のループをもつリマソン",
      limaconHoyuelo: "くぼみのあるリマソン",
      limaconConvexo: "凸リマソン",
    },
  },
  parametrica: {
    titulo: "媒介変数曲線",
    intervalo: (a, b) => `$${a} \\le t \\le ${b}$`,
    cerrada: "閉曲線",
    periodo: (p) => `周期 $${p}$`,
    periodoExcede: (p) => `周期 $${p}$: 曲線の一部のみを描画しています`,
    caja: (xMin, xMax, yMin, yMax) =>
      `$${xMin} \\le x \\le ${xMax}$,  $${yMin} \\le y \\le ${yMax}$`,
    pasaPorOrigen: "原点を通ります",
    simetriasPrefijo: "対称性: ",
    simetriaOrigen: "原点に関して",
    simetriaEjeX: "x 軸に関して",
    simetriaEjeY: "y 軸に関して",
    autointersecciones: (n) => `自己交点: ${n}`,
    sinAutointersecciones: "自己交点はありません",
    longitud: (l) => `長さ: $${l}$`,
    areaAlgebraica: (a) => `代数的面積: $${a}$`,
    familia: {
      lissajous: (a, b, desfase) => `リサージュ ${a}:${b}、位相 $${desfase}$`,
      elipse: "楕円",
      circunferencia: "円",
    },
  },
  integral: {
    titulo: "定積分",
    impropia: (variable, x) => `$${variable} = ${x}$ で広義積分、収束`,
    intervalo: (a, b, variable) => `$${a} \\le ${variable} \\le ${b}$`,
    intervaloVacio: "空区間: 定義により積分値は 0 です",
    limitesInvertidos: "積分範囲が逆順に書かれています: 値の符号が変わります",
    valorPrefijo: "値: ",
    valorEsArea: "曲線の下の面積",
    valorBajoEje: "曲線が軸の下にあるため、値は負です",
    valorFirmado: "符号付き面積: 軸の下の部分は減算されます",
    integrandoNulo: "区間全体で被積分関数は零です",
    cruces: (variable, lista) => `$${variable} = ${lista}$ で軸と交差`,
    crucesMuchos: "軸と何度も交差します",
    areaPositiva: (area) => `正の面積: $${area}$`,
    areaNegativa: (area) => `負の面積: $${area}$`,
    promedio: (v) => `平均値: $${v}$`,
  },
  derivada: {
    titulo: "導関数",
    pendienteEn0: (m) => `$x = 0$ における傾き: $${m}$`,
    criticoUno: (item) => `臨界点: ${item}`,
    criticosPrefijo: "臨界点:",
    criticoItem: (x, tipo) => `$x = ${x}$（${tipo}）`,
    tipo: {
      maximo: "極大",
      minimo: "極小",
      estacionario: "停留点",
      esquina: "角点",
      cuspide: "尖点",
      tangenteVertical: "垂直接線",
    },
    criticosInfinitos: "臨界点が無限にあります（周期的）",
    criticosDemasiados: "臨界点が多すぎて列挙できません",
    creciente: (intervalo) => `$${intervalo}$ で増加`,
    decreciente: (intervalo) => `$${intervalo}$ で減少`,
    inflexionUna: (x) => `変曲点: $x = ${x}$`,
    inflexionesPrefijo: "変曲点:",
    inflexionesInfinitas: "変曲点が無限にあります（周期的）",
    inflexionesDemasiadas: "変曲点が多すぎて列挙できません",
    noDerivableUno: (x) => `$x = ${x}$ で微分不可能`,
    noDerivablesPrefijo: "微分不可能な点:",
    punto: (x) => `$x = ${x}$`,
    rangoAnalisis: (a, b) => `$${a} \\le x \\le ${b}$ で解析`,
  },
  parametros: {
    mando: (nombre) => `${nombre} の値`,
  },
  velo: {
    expresionNoValida: { etiqueta: "無効な式", detalle: "括弧、演算子、関数の引数を確認してください。" },
    simboloNoSoportado: "未対応の記号",
    simbolosNoSoportados: "未対応の記号",
    simboloDetalle: (lista) =>
      `エンジンは ${lista} を認識できません。その記号を使わずに式を書き直すか、` +
      "同等の記号（\\cdot、\\times、\\div、\\pm、\\sqrt、\\frac など）を使ってください。",
    restriccionAjena: (escrita, propia) => ({
      etiqueta: "別の変数に対する制限",
      detalle:
        `定義域の制限は ${escrita} を制限していますが、このブロックは ${propia} で描画されます。` +
        `区間を ${propia} で書き直すか、そうしなければ描画できるものが残りません。`,
    }),
    restriccionIlegible: (texto) => ({
      etiqueta: "解読できない定義域の制限",
      detalle:
        `${texto} はこのブロックが読み取れる区間ではありません。{a ≤ x ≤ b}、{x ≥ a}、` +
        "{x ≤ b} のいずれかの形式で、両端には数値または名前付き定数（\\pi、e、\\infty）を書いてください。",
    }),
    restriccionVacia: (variable, min, max) => ({
      etiqueta: "空区間",
      detalle:
        `制限は ${variable} ≥ ${min} かつ ${variable} ≤ ${max} を同時に求めているため、` +
        "条件を満たす点がありません。意図が逆であれば両端を入れ替えてください。",
    }),
    integrandoNoValido: {
      etiqueta: "無効な被積分関数",
      detalle:
        "被積分関数は x の関数でなければなりません。方程式（`=` や `y` を含む陰関数曲線）は" +
        "積分できません。_graph ブロックでグラフにしてください。",
    },
    sinIntegral: {
      etiqueta: "積分がありません",
      detalle: "LaTeX で定積分を書いてください。例: \\int_{a}^{b} f(x)\\,dx。",
    },
    sinSistema: {
      etiqueta: "方程式系がありません",
      detalle: "方程式系を 1 行に 1 つずつ（少なくとも 2 つ）書いてください。",
    },
    sistemaIncompleto: {
      etiqueta: "不完全な方程式系",
      detalle:
        "少なくとも 1 つの方程式がありません。方程式系には最低 2 つの方程式と" +
        "2 つの未知数が必要です。",
    },
    sinFuncion: {
      etiqueta: "関数がありません",
      detalle: "グラフにする数学式を書いてください。",
    },
    sinVector: {
      etiqueta: "ベクトルがありません",
      detalle: "1 行に 1 つのベクトルを書いてください。例: v = (3, 2)。",
    },
    nadaQueDibujar: {
      etiqueta: "描画するものがありません",
      detalle:
        "入力した内容は上に表示されています。矢印を描くには、数値成分をもつベクトルが必要です。" +
        "例: v = (3, 2)。",
    },
    motivosDivergencia: {
      primitivaPeriodica:
        "周期的な原始関数は無限端で極限を持たないため、積分は通常の意味で収束しません。",
      primitivaSinLimite:
        "原始関数は無限端で有限の極限を持たないため、積分は通常の意味で収束しません。",
      poloInterior:
        "区間内に実数の極があるため、積分は通常の意味で収束しません。",
      racionalLenta:
        "有理関数は無限端で十分に速く減衰しません。",
      poloValorAbsoluto:
        "絶対値の中に有理関数の極があるため、積分は通常の意味で収束しません。",
      poloTrigInterior:
        "区間内に厳密に求めた三角関数の極があるため、積分は通常の意味で収束しません。",
      poloExtremo:
        "端点に極があるため、積分は通常の意味で収束しません。",
      poloTrigExtremo:
        "端点に厳密に求めた三角関数の極があるため、積分は通常の意味で収束しません。",
    },
  },
  vector: {
    vistas: {
      escrito: "ブロックの宣言内容",
      entrePuntos: "点の間のベクトル",
      opciones: "ブロックの式",
      ambas: "両方の式",
    },
    info: {
      chip: "ベクトルの詳細",
      entre: (a, b) => `${a} と ${b} の間`,
      modulo: "大きさ",
      direccion: "向き",
      posicion: "位置",
      unitario: "単位ベクトル",
      escalar: "内積",
      angulo: "角度",
      determinante: "行列式",
      areaParalelogramo: "平行四辺形の面積",
      areaTriangulo: "三角形の面積",
      perpendiculares: "垂直",
      paralelos: "平行",
      distancia: "距離",
      puntoMedio: "中点",
    },
  },
  trig: {
    anguloNoValido: (expr) => `有効な角度ではありません: 「${expr}」`,
    componentes: {
      chip: "成分", seno: "sin (y)", coseno: "cos (x)", tangente: "tan",
    },
    info: {
      chip: "角度の詳細",
      seccionRazones: "6 つの三角比",
      seccionMedida: "角度の測り方",
      seccionPosicion: "円周上の位置",
      seccionRelacionados: "関連する角",
      grados: "度",
      radianes: "ラジアン",
      ladoTerminal: "動径",
      posicion: {
        "I": "第 I 象限",
        "II": "第 II 象限",
        "III": "第 III 象限",
        "IV": "第 IV 象限",
        "ejeX+": "正の x 軸",
        "ejeX-": "負の x 軸",
        "ejeY+": "正の y 軸",
        "ejeY-": "負の y 軸",
      },
      referencia: "基準角",
      vueltas: "回転数",
      coterminal: "主な終辺角",
      arco: "弧の長さ",
      sector: "扇形の面積",
      complementario: "余角",
      suplementario: "補角",
      opuesto: "反対角",
      antipoda: "対蹠角",
      pitagorica: "sin²θ + cos²θ",
      pitagoricaNota: "数値的に確認済み",
      noDefinida: "未定義",
    },
  },
};

// Núcleo (español canónico) → japonés.
export const VELO_NUCLEO_JA: Record<string, EtiquetaVelo> = {
  "Indefinida": {
    etiqueta: "未定義",
    detalle: "式は ℝ 上で定義されていません。",
  },
  "No definida en ℝ": {
    etiqueta: "ℝ 上で未定義",
    detalle: "式は複素数値をとるため、実平面上に表せません。",
  },
  "Indeterminada": {
    etiqueta: "不定形",
    detalle: "式は不定形になります。",
  },
  "Integral divergente": {
    etiqueta: "発散積分",
    detalle: "積分は収束しません。",
  },
  "Fuera de dominio": {
    etiqueta: "定義域外",
    detalle: "積分区間が関数の実定義域の外にあります。",
  },
  "Límites no numéricos": {
    etiqueta: "数値でない積分範囲",
    detalle: "積分の上限・下限が実数値に評価されません。",
  },
};
