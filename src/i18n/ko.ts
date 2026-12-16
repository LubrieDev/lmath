// i18n · 한국어
import type { EtiquetaVelo, Textos } from "./textos";

export const KO: Textos = {
  aviso: { cargado: "LMath가 로드되었습니다!" },
  calculo: {
    calculando: "계산 중…",
    noDisponible: "계산을 실행할 수 없습니다.",
    limite: "계산 한도를 초과했습니다.",
    precision: "필요한 정밀도에 도달하지 못했습니다.",
  },
  ajustes: {
    transformaciones: "변환",
    despejarAuto: {
      etiqueta: "자동으로 풀기",
      detalle:
        "방정식을 표시할 때 「풀기」를 누르지 않아도 푼 결과(y = f(x))를 바로 " +
        "표시합니다. 패널의 「풀기」 버튼은 숨겨집니다.",
    },
    plano: "평면",
    unidadesEjes: {
      nombre: "축 단위",
      detalle:
        "숫자, π의 배수, 둘 다(확대/축소에 따라 전환), 자동(삼각함수가 있는 블록에서만 π) 중에서 고릅니다. 축에 π를 사용할 때와 「둘 다」에서는 격자의 가로세로 비율이 1:1로 유지됩니다.",
      numeros: "숫자",
      pi: "π의 배수",
      ambos: "둘 다", auto: "자동 (삼각함수가 있으면 π)",
    },
    bloquearLimites: {
      etiqueta: "작성한 보기 한도 고정",
      detalle: "블록 머리말에 한도를 선언하면(예: _graph(-4,4:-3,2)) 이동과 확대/축소가 그 한도 안에 머뭅니다. 확대와 이동은 가능하지만 한도 밖으로 축소할 수는 없습니다. 머리말에 lock 또는 free를 쓰면 블록마다 바꿀 수 있습니다(예: _graph(-4,4:-3,2; free)).",
    },
    puntosNotables: {
      etiqueta: "주요 점 표시",
      detalle:
        "근, 꼭짓점, y절편, 방정식계의 해(곡선의 교점)를 평면에 표시합니다. " +
        "끄면 평면은 깨끗하게 유지되지만 ⓘ 요약에는 계속 표시되며, " +
        "십자 커서와 곡선 추적의 동작은 바뀌지 않습니다.",
    },
    encuadreAuto: {
      etiqueta: "자동 프레이밍",
      detalle:
        "곡선이 유계이고 평면에 빈 공간이 많이 남는 경우(하트 모양, 렘니스케이트, " +
        "아스트로이드 등) 초기 보기를 확대합니다. 확대만 하고 축소하지는 않습니다. " +
        "곡선이 보기 가장자리에 닿으면 일반적인 프레이밍을 유지합니다. 보기의 중심은 " +
        "원점에 유지되며, 복원 키는 이 보기로 돌아갑니다.",
    },
    trig: {
      seccion: "단위원",
      unidad: {
        etiqueta: "각도 단위",
        detalle:
          "_trig 블록(눈금, 판독값, 패널)과 별도 전환이 없는 _vector의 ⓘ 패널에서 " +
          "각도를 표시하는 단위입니다. 표시용 설정일 뿐입니다. 블록에 입력하는 내용은 " +
          "항상 같은 방식으로 해석되며, 단위 없는 숫자는 라디안, °는 도를 명시합니다. " +
          "이 설정을 바꿔도 이미 입력한 식의 의미는 달라지지 않습니다.",
      },
      opcionGrados: "도",
      opcionRadianes: "라디안",
      opcionGradianes: "그레이디안",
      iman: {
        etiqueta: "주요 각도에 맞추기",
        detalle:
          "원 위의 점을 끌 때 주요 각도(15°의 배수)에 맞춥니다. Alt를 누른 채로 " +
          "끌면 이 설정을 끄지 않고 자유롭게 움직일 수 있습니다.",
      },
    },
    fuente: {
      seccion: "글자",
      nombre: "텍스트 글꼴",
      detalle: "LMath 텍스트(버튼, 패널, 축 레이블)의 글꼴입니다. 수식 글꼴은 바뀌지 않습니다.",
      opciones: {
        lora: "Lora(기본값)", interface: "Obsidian 인터페이스 글꼴", text: "노트 본문 글꼴",
        monospace: "고정폭 글꼴", custom: "설치된 다른 글꼴",
      },
      personalizada: {
        etiqueta: "글꼴 이름",
        detalle: "시스템에 표시되는 이름을 입력하세요(예: Georgia). 설치되어 있지 않으면 인터페이스 글꼴을 사용합니다.",
      },
    },
    idioma: {
      seccion: "언어",
      nombre: "언어",
      desc:
        "플러그인 인터페이스(레이블, 버튼, 메시지)의 언어입니다. 이 탭의 모든 설정은 " +
        "즉시 적용되며, 화면에 표시된 블록도 다시 만들어집니다. 이때 확대/축소와 " +
        "보기는 초기 상태로 돌아갑니다.",
      opcionSistema: "시스템 언어 따르기",
      opcionObsidian: "Obsidian 언어 따르기",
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
  canvasNoDisponible: "오류: Canvas 2D를 사용할 수 없습니다",
  limitesVista: {
    titulo: "보기 한도가 올바르지 않습니다",
    formato: "블록 머리말에는 _graph(x1,x2:y1,y2)를 사용하세요. 예: _graph(-4,4:3,-2).",
    valores: "네 한도는 모두 유한한 숫자여야 하며 표현 가능한 구간을 이루어야 합니다. 소수점에는 마침표를 사용하세요.",
    orden: "각 축에서 두 한계는 서로 달라야 하며, dom: 줄에서는 최솟값을 먼저 씁니다.",
    duplicada: "한도는 머리말이나 dom: 줄 중 한 곳에서만 선언하세요.",
    opcion: "머리말 옵션을 알 수 없거나 중복되었습니다. 한도 x1,x2:y1,y2, 단위 하나(numbers, pi, both, auto), lock 또는 free를 세미콜론으로 구분해 쓰세요. 예: _graph(-4,4:-3,2; pi; lock).",
  },
  menuBloque: {
    chip: "블록 설정",
    titulo: "블록 설정",
    ejes: "축",
    global: "전체",
    globalDetalle: "플러그인 전체 설정 사용",
    numeros: "숫자",
    pi: "π의 배수",
    ambos: "둘 다",
    auto: "자동",
    vista: "보기 범위",
    vistaAutomatica: "자동(곡선에 맞춤)",
    fijarVista: "이 보기 고정",
    quitarVista: "해제",
    ayudaVista: "실시간 미리보기: 끌거나 휠로 조정한 뒤 “이 보기 고정”를 눌러 그 범위를 저장하세요.",
    bloquear: "보기 잠금",
    bloquearDetalle: "확대와 이동이 범위 안에 머뭅니다",
    bloquearSinVista: "잠그려면 먼저 보기를 고정하세요",
    curvas: "곡선",
    curva: (n: number) => `곡선 ${n}`,
    colorAuto: "자동",
    colores: ["파랑", "주황", "초록", "보라", "빨강", "청록"],
    trazos: { solid: "실선", dashed: "파선", dotted: "점선" },
    grosores: { thin: "가늘게", normal: "보통", thick: "굵게" },
    curvaCompartida: "다른 방정식과 같은 줄에 있습니다. 코드에서 편집하세요.",
    cabeceraIlegible: "블록 헤더에 오류가 있습니다. 이 설정을 쓰려면 코드에서 고치세요.",
    sinNota: "이 블록은 편집 가능한 노트에 있지 않습니다.",
    noEscrito: "그동안 노트가 바뀌어 아무것도 쓰지 않았습니다.",
    pestanaEcuaciones: "방정식",
    pestanaParametros: "매개변수",
    ecuacionesAyuda: "한 줄에 방정식 하나. 입력을 멈추면 노트에 저장됩니다.",
    limites: "정확한 범위",
    aplicar: "적용",
    limitesInvalidos: "각 축에는 서로 다른 두 수가 필요합니다.",
    desde: "시작",
    hasta: "끝",
    dominio: "그릴 구간",
    dominioInvalido: "이 구간을 적용할 수 없습니다. 끝값을 확인하거나 ‘방정식’에서 편집하세요.",
    sinCurvas: "방정식을 쓰면 곡선을 설정할 수 있습니다.",
    parametrosVacio: "매개변수가 없습니다. A = 1 같은 매개변수는 블록에 슬라이더로 나타납니다.",
    nombre: "이름",
    valor: "값",
    nuevoParametro: "새 매개변수",
    anadir: "추가",
    borrar: (nombre: string) => `${nombre} 삭제`,
    parametroInvalido: "이름이나 값이 올바르지 않습니다(x와 y는 매개변수가 될 수 없고 이름은 중복될 수 없습니다).",
    cercaEnCodigo: "``` 가 있는 줄은 블록을 닫으므로 저장하지 않았습니다.",
    copiarImagen: "이미지 복사",
    guardarPng: "PNG 저장",
    copiarCodigo: "코드 복사",
    imagenCopiada: "이미지를 복사했습니다.",
    codigoCopiado: "코드를 복사했습니다.",
    imagenGuardada: (ruta: string) => `이미지를 ${ruta}에 저장했습니다`,
    noExportado: "내보낼 수 없습니다.",
  },
  botones: {
    vistaInicial: "초기 보기(확대/축소와 이동 취소)",
    acercar: "확대(+)",
    alejar: "축소(−)",
    carril: "곡선 추적: A/D로 곡선을 따라가고 W/S로 확대/축소(Shift = 정밀)",
    seleccionarEcuacion: (n) => `${n}번 방정식 선택`,
    solucionesSistema: "방정식계의 해",
    resumenNotables: "주요 점 요약",
    parametros: "매개변수 슬라이더",
    resumenIntegral: "이 적분에 대하여",
    resumenDerivada: "도함수가 f에 대해 말하는 것",
    original: "원래 식",
    verFormula: "수식 표시",
    verPlano: "평면 표시",
    verCirculo: "원 표시",
    cerrarFormula: "수식 숨기기",
    editarBloque: "블록 편집",
    transformaciones: "변환",
    cerrarMenu: "메뉴 닫기",
    reproducir: "재생(원 한 바퀴)",
    pausar: "일시 정지",
    despejarY: "y에 대하여 풀기",
    operador: "연산자",
    derivadaEvaluada: "계산된 도함수",
    derivada: "도함수",
    operadorYDerivada: "연산자와 도함수",
    primitivaEvaluada: "계산된 원시함수",
    primitiva: "원시함수",
    operadorYPrimitiva: "연산자와 원시함수",
  },
  crosshair: {
    indefinido: "정의되지 않음",
  },
  solucion: {
    sinSistema: "방정식계가 없습니다. 방정식을 한 줄에 하나씩, 적어도 두 개 입력하세요.",
    sistemaIncompleto:
      "방정식계가 불완전합니다. 적어도 하나의 방정식이 빠졌습니다. 방정식계에는 " +
      "최소 두 개의 방정식과 두 개의 미지수가 필요합니다.",
    infinitasCoinciden:
      "해가 무한히 많습니다. 곡선이 일정 구간에서 일치합니다(같은 곡선입니다).",
    infinitasPeriodico:
      "해가 무한히 많습니다. 방정식계가 주기적이어서 해가 끝없이 반복됩니다.",
    sinSolucion: "곡선이 만나지 않습니다.",
    sinSolucionNumerica: "해를 찾지 못했습니다.",
    unaSolucion: "해:",
    nSoluciones: (n) => `해(${n}개):`,
    yMas: (n) => `…외 ${n}개`,
    enIntervalo: (min, max, variable) => `${min} ≤ ${variable} ≤ ${max} 범위를 탐색했습니다.`,
    noResoluble: "이 방정식계는 정확히 풀 수 없으며 해가 표시되지 않습니다.",
    parcial: "일부 곡선 쌍을 풀지 못했습니다. 해가 더 있을 수 있습니다.",
    sinSolucionParcial:
      "해를 찾지 못했지만 일부 곡선 쌍을 풀지 못했습니다. 표시되지 않는다고 해서 " +
      "해가 존재하지 않는 것은 아닙니다.",
  },
  resumen: {
    raicesEstimadas: "[-10,10] 구간의 추정값(미검증 집합):",
    noRaicesEstimadas: "표본 검사에서 근을 찾지 못했습니다.",

    raicesIntervalo: (intervalo) => `$${intervalo}$ 구간의 근:`,
    noRaicesIntervalo: "이 구간에는 근이 없습니다.",
    raicesParcial: "부분 탐색입니다. 아직 해결되지 않은 영역이 있습니다.",
    raicesNoCertificadas: "근의 집합을 검증하지 못했습니다.",
    raicesCalculando: "근을 확인하는 중…",

    interseccionesYInfinitas: "y축 교점: 무한히 많음",
    interseccionesYDemasiadas: "y축 교점: 너무 많아 표시할 수 없음",
    interseccionY: (punto) => `y절편: $${punto}$`,
    noCortaY: "y축과 만나지 않습니다",
    raicesInfinitas: "근: 무한히 많음",
    raicesDemasiadas: "근: 너무 많아 표시할 수 없음",
    raicesPrefijo: "근: ",
    raicesAproximadasPrefijo: "근(근사): ",
    noRaices: "실근이 없습니다",
    verticesInfinitos: "꼭짓점: 무한히 많음",
    verticesDemasiados: "꼭짓점: 너무 많아 표시할 수 없음",
    noVertices: "꼭짓점이 없습니다",
    vertice: (punto) => `꼭짓점: $${punto}$`,
    identicamenteCero: "x의 모든 값이 근입니다(항등적으로 영인 함수).",
    interseccionYNoDefinida: "y절편: 정의되지 않음($x = 0$에서 불연속)",
    verticeMin: (punto) => `최소 꼭짓점: $${punto}$`,
    verticeMax: (punto) => `최대 꼭짓점: $${punto}$`,
    sinDeterminar: "일부 주요 점을 결정하지 못했습니다.",
  },
  polar: {
    titulo: "극곡선",
    periodo: (p) => `주기 $${p}$마다 반복`,
    ordenRotacional: (n) => `${n}회 회전 대칭`,
    simetriasPrefijo: "대칭: ",
    simetriaPolo: "극에 대하여",
    simetriaEjePolar: "극축에 대하여",
    simetriaVertical: "$\\theta = \\frac{\\pi}{2}$에 대하여",
    rangoRadial: (min, max) => `반지름: $${min} \\le r \\le ${max}$`,
    radioConstante: (r) => `일정한 반지름 $r = ${r}$`,
    cambiaSigno: "r의 부호가 바뀌어 곡선이 극의 반대쪽으로 넘어갑니다",
    extremosEn: (thetaMax, thetaMin) =>
      `$\\theta = ${thetaMax}$에서 최대, $\\theta = ${thetaMin}$에서 최소`,
    masMultiplos: (texto, periodo) => `${texto} $\\left(+\\,k\\cdot ${periodo}\\right)$`,
    pasaPorPolo: (angulos) => `$\\theta = ${angulos}$에서 극을 지남`,
    noPasaPorPolo: "극을 지나지 않습니다",
    poloDemasiados: "극을 여러 번 지납니다",
    areaBarrida: (area, intervalo) => `$${intervalo}$에서 쓸린 넓이: $${area}$`,
    patron: {
      circunferenciaCentrada: "극을 중심으로 하는 원",
      circunferenciaPorPolo: "극을 지나는 원",
      rosa: (petalos) => `꽃잎 ${petalos}장의 장미곡선`,
      cardioide: "심장형",
      limaconLazo: "안쪽 고리가 있는 리마송",
      limaconHoyuelo: "움푹 들어간 리마송",
      limaconConvexo: "볼록 리마송",
    },
  },
  parametrica: {
    titulo: "매개변수 곡선",
    intervalo: (a, b) => `$${a} \\le t \\le ${b}$`,
    cerrada: "닫힌 곡선",
    periodo: (p) => `주기 $${p}$`,
    periodoExcede: (p) => `주기 $${p}$: 곡선의 일부만 그려집니다`,
    caja: (xMin, xMax, yMin, yMax) =>
      `$${xMin} \\le x \\le ${xMax}$,  $${yMin} \\le y \\le ${yMax}$`,
    pasaPorOrigen: "원점을 지납니다",
    simetriasPrefijo: "대칭: ",
    simetriaOrigen: "원점에 대하여",
    simetriaEjeX: "x축에 대하여",
    simetriaEjeY: "y축에 대하여",
    autointersecciones: (n) => `자기 교점: ${n}`,
    sinAutointersecciones: "자기 교점이 없습니다",
    longitud: (l) => `길이: $${l}$`,
    areaAlgebraica: (a) => `대수적 넓이: $${a}$`,
    familia: {
      lissajous: (a, b, desfase) => `리사주 ${a}:${b}, 위상 $${desfase}$`,
      elipse: "타원",
      circunferencia: "원",
    },
  },
  integral: {
    titulo: "정적분",
    impropia: (variable, x) => `$${variable} = ${x}$에서 이상적분, 수렴`,
    intervalo: (a, b, variable) => `$${a} \\le ${variable} \\le ${b}$`,
    intervaloVacio: "빈 구간: 정의에 따라 적분값은 0입니다",
    limitesInvertidos: "적분 한도가 거꾸로 쓰였습니다: 값의 부호가 바뀝니다",
    valorPrefijo: "값: ",
    valorEsArea: "곡선 아래의 넓이",
    valorBajoEje: "곡선이 축 아래에 있어 값이 음수입니다",
    valorFirmado: "부호 있는 넓이: 축 아래 부분은 빼집니다",
    integrandoNulo: "구간 전체에서 피적분 함수가 영입니다",
    cruces: (variable, lista) => `$${variable} = ${lista}$에서 축과 교차`,
    crucesMuchos: "축과 여러 번 교차합니다",
    areaPositiva: (area) => `양의 넓이: $${area}$`,
    areaNegativa: (area) => `음의 넓이: $${area}$`,
    promedio: (v) => `평균값: $${v}$`,
  },
  derivada: {
    titulo: "도함수",
    pendienteEn0: (m) => `$x = 0$에서의 기울기: $${m}$`,
    criticoUno: (item) => `임계점: ${item}`,
    criticosPrefijo: "임계점:",
    criticoItem: (x, tipo) => `$x = ${x}$(${tipo})`,
    tipo: {
      maximo: "극대",
      minimo: "극소",
      estacionario: "정류점",
      esquina: "모서리점",
      cuspide: "첨점",
      tangenteVertical: "수직 접선",
    },
    criticosInfinitos: "임계점이 무한히 많습니다(주기적)",
    criticosDemasiados: "임계점이 너무 많아 나열할 수 없습니다",
    creciente: (intervalo) => `$${intervalo}$에서 증가`,
    decreciente: (intervalo) => `$${intervalo}$에서 감소`,
    inflexionUna: (x) => `변곡점: $x = ${x}$`,
    inflexionesPrefijo: "변곡점:",
    inflexionesInfinitas: "변곡점이 무한히 많습니다(주기적)",
    inflexionesDemasiadas: "변곡점이 너무 많아 나열할 수 없습니다",
    noDerivableUno: (x) => `$x = ${x}$에서 미분 불가능`,
    noDerivablesPrefijo: "미분 불가능한 점:",
    punto: (x) => `$x = ${x}$`,
    rangoAnalisis: (a, b) => `$${a} \\le x \\le ${b}$에서 분석`,
  },
  parametros: {
    mando: (nombre) => `${nombre}의 값`,
  },
  velo: {
    expresionNoValida: { etiqueta: "잘못된 식", detalle: "괄호, 연산자, 함수 인수를 확인하세요." },
    simboloNoSoportado: "지원하지 않는 기호",
    simbolosNoSoportados: "지원하지 않는 기호",
    simboloDetalle: (lista) =>
      `엔진이 ${lista}을(를) 인식하지 못합니다. 해당 기호 없이 식을 다시 쓰거나 ` +
      "동등한 기호(\\cdot, \\times, \\div, \\pm, \\sqrt, \\frac 등)를 사용하세요.",
    restriccionAjena: (escrita, propia) => ({
      etiqueta: "다른 변수에 대한 제한",
      detalle:
        `정의역 제한이 ${escrita}을(를) 제한하지만 이 블록은 ${propia}(으)로 그려집니다. ` +
        `구간을 ${propia}(으)로 다시 쓰세요. 그렇지 않으면 그릴 내용이 남지 않습니다.`,
    }),
    restriccionIlegible: (texto) => ({
      etiqueta: "읽을 수 없는 정의역 제한",
      detalle:
        `${texto}은(는) 이 블록이 읽을 수 있는 구간이 아닙니다. {a ≤ x ≤ b}, {x ≥ a}, ` +
        "{x ≤ b} 형식으로 쓰고 양 끝에는 숫자나 이름 있는 상수(\\pi, e, \\infty)를 사용하세요.",
    }),
    restriccionVacia: (variable, min, max) => ({
      etiqueta: "빈 구간",
      detalle:
        `제한이 ${variable} ≥ ${min}과 ${variable} ≤ ${max}을(를) 동시에 요구하므로 ` +
        "조건을 만족하는 점이 없습니다. 의도가 반대라면 양 끝을 바꾸세요.",
    }),
    integrandoNoValido: {
      etiqueta: "잘못된 피적분 함수",
      detalle:
        "피적분 함수는 x의 함수여야 합니다. 방정식(`=` 또는 `y`가 있는 음함수 곡선)은 " +
        "적분할 수 없습니다. _graph 블록에서 그래프로 그리세요.",
    },
    sinIntegral: {
      etiqueta: "적분이 없습니다",
      detalle: "LaTeX로 정적분을 쓰세요. 예: \\int_{a}^{b} f(x)\\,dx.",
    },
    sinSistema: {
      etiqueta: "방정식계가 없습니다",
      detalle: "방정식계를 한 줄에 하나씩(적어도 두 개) 쓰세요.",
    },
    sistemaIncompleto: {
      etiqueta: "불완전한 방정식계",
      detalle:
        "적어도 하나의 방정식이 빠졌습니다. 방정식계에는 최소 두 개의 방정식과 " +
        "두 개의 미지수가 필요합니다.",
    },
    sinFuncion: {
      etiqueta: "함수가 없습니다",
      detalle: "그래프로 그릴 수학 식을 쓰세요.",
    },
    sinVector: {
      etiqueta: "벡터가 없습니다",
      detalle: "한 줄에 하나의 벡터를 쓰세요. 예: v = (3, 2).",
    },
    nadaQueDibujar: {
      etiqueta: "그릴 것이 없습니다",
      detalle:
        "입력한 내용은 위에 표시되어 있습니다. 화살표를 그리려면 벡터에 숫자 성분이 " +
        "필요합니다. 예: v = (3, 2).",
    },
    motivosDivergencia: {
      primitivaPeriodica:
        "주기 원시함수가 무한 끝점에서 극한을 갖지 않아 통상적인 의미의 적분이 수렴하지 않습니다.",
      primitivaSinLimite:
        "원시함수가 무한 끝점에서 유한한 극한을 갖지 않아 통상적인 의미의 적분이 수렴하지 않습니다.",
      poloInterior:
        "구간 안의 실수 극점 때문에 통상적인 의미의 적분이 수렴하지 않습니다.",
      racionalLenta:
        "유리함수가 무한 끝점에서 충분히 빠르게 감소하지 않습니다.",
      poloValorAbsoluto:
        "절댓값 안의 유리함수 극점 때문에 통상적인 의미의 적분이 수렴하지 않습니다.",
      poloTrigInterior:
        "구간 안에서 정확히 구한 삼각함수의 극점 때문에 통상적인 의미의 적분이 수렴하지 않습니다.",
      poloExtremo:
        "끝점의 극점 때문에 통상적인 의미의 적분이 수렴하지 않습니다.",
      poloTrigExtremo:
        "끝점에서 정확히 구한 삼각함수의 극점 때문에 통상적인 의미의 적분이 수렴하지 않습니다.",
    },
  },
  vector: {
    vistas: {
      escrito: "블록이 선언한 내용",
      entrePuntos: "점 사이의 벡터",
      opciones: "블록의 식",
      ambas: "두 식 모두",
    },
    info: {
      chip: "벡터 세부 정보",
      entre: (a, b) => `${a}과 ${b} 사이`,
      modulo: "크기",
      direccion: "방향",
      posicion: "위치",
      unitario: "단위벡터",
      escalar: "내적",
      angulo: "각도",
      determinante: "행렬식",
      areaParalelogramo: "평행사변형의 넓이",
      areaTriangulo: "삼각형의 넓이",
      perpendiculares: "수직",
      paralelos: "평행",
      distancia: "거리",
      puntoMedio: "중점",
    },
  },
  trig: {
    anguloNoValido: (expr) => `유효한 각도가 아닙니다: “${expr}”`,
    componentes: {
      chip: "성분", seno: "sin (y)", coseno: "cos (x)", tangente: "tan",
    },
    info: {
      chip: "각도 세부 정보",
      seccionRazones: "여섯 가지 삼각비",
      seccionMedida: "각도 측정",
      seccionPosicion: "원 위의 위치",
      seccionRelacionados: "관련 각도",
      grados: "도",
      radianes: "라디안",
      ladoTerminal: "동경",
      posicion: {
        "I": "제 I 사분면",
        "II": "제 II 사분면",
        "III": "제 III 사분면",
        "IV": "제 IV 사분면",
        "ejeX+": "양의 x축",
        "ejeX-": "음의 x축",
        "ejeY+": "양의 y축",
        "ejeY-": "음의 y축",
      },
      referencia: "기준각",
      vueltas: "회전 수",
      coterminal: "동경의 주각",
      arco: "호의 길이",
      sector: "부채꼴의 넓이",
      complementario: "여각",
      suplementario: "보각",
      opuesto: "반대각",
      antipoda: "대척각",
      pitagorica: "sin²θ + cos²θ",
      pitagoricaNota: "수치적으로 확인됨",
      noDefinida: "정의되지 않음",
    },
  },
};

// Núcleo (español canónico) → coreano.
export const VELO_NUCLEO_KO: Record<string, EtiquetaVelo> = {
  "Indefinida": {
    etiqueta: "정의되지 않음",
    detalle: "식이 ℝ에서 정의되지 않습니다.",
  },
  "No definida en ℝ": {
    etiqueta: "ℝ에서 정의되지 않음",
    detalle: "식이 복소수 값을 가지므로 실평면에 나타낼 수 없습니다.",
  },
  "Indeterminada": {
    etiqueta: "부정형",
    detalle: "식이 부정형이 됩니다.",
  },
  "Integral divergente": {
    etiqueta: "발산하는 적분",
    detalle: "적분이 수렴하지 않습니다.",
  },
  "Fuera de dominio": {
    etiqueta: "정의역 밖",
    detalle: "적분 구간이 함수의 실수 정의역 밖에 있습니다.",
  },
  "Límites no numéricos": {
    etiqueta: "숫자가 아닌 적분 한도",
    detalle: "적분 한도가 실수로 계산되지 않습니다.",
  },
};
