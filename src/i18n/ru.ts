// i18n · Русский
import type { EtiquetaVelo, Textos } from "./textos";

export const RU: Textos = {
  aviso: { cargado: "LMath успешно загружен!" },
  calculo: { calculando: "Вычисление…", noDisponible: "Не удалось завершить вычисление.", limite: "Превышен предел вычисления.", precision: "Не удалось достичь требуемой точности." },
  ajustes: {
    transformaciones: "Преобразования",
    despejarAuto: {
      etiqueta: "Автоматически выражать y",
      detalle:
        "При отображении уравнения сразу показывать результат в виде y = f(x), " +
        "без нажатия кнопки «Выразить y». Эта кнопка будет скрыта на панели.",
    },
    plano: "Координатная плоскость",
    unidadesEjes: {
      nombre: "Шкалы осей",
      detalle:
        "Числа, кратные π, «Оба» (переключается при изменении масштаба) или «Авто» (π только в блоках с тригонометрией). Когда на осях используется π, а также в режиме «Оба», сетка сохраняет соотношение 1:1.",
      numeros: "Числа",
      pi: "Кратные π",
      ambos: "Оба", auto: "Авто (π при тригонометрии)",
    },
    bloquearLimites: {
      etiqueta: "Фиксировать заданные границы вида",
      detalle: "Если блок задаёт границы в заголовке, например _graph(-4,4:-3,2), сдвиг и масштабирование остаются внутри них: можно приближать и перемещаться, но нельзя отдалиться за их пределы. Блок может изменить это словами lock или free в заголовке, например _graph(-4,4:-3,2; free).",
    },
    puntosNotables: {
      etiqueta: "Показывать характерные точки",
      detalle:
        "Отмечать на плоскости нули, вершины, пересечения с осью y и решения систем " +
        "(точки пересечения кривых). При отключении отметки исчезают, но остаются в " +
        "сводке ⓘ. Перекрестие курсора и режим движения по кривой продолжают работать.",
    },
    encuadreAuto: {
      etiqueta: "Автоматический подбор начального вида",
      detalle:
        "Увеличивает начальный масштаб, если кривая ограничена и на плоскости остаётся много " +
        "пустого места (сердце, лемниската, астроида…). Масштаб только увеличивается: если " +
        "кривая достигает края, сохраняется обычный вид. Центр остаётся в начале координат; " +
        "клавиша восстановления возвращает этот вид.",
    },
    trig: {
      seccion: "Единичная окружность",
      unidad: {
        etiqueta: "Единица измерения углов",
        detalle:
          "Единица для подписей углов в блоках _trig (деления, показания и панель), а также " +
          "на панели ⓘ блока _vector, у которого нет отдельной кнопки выбора единицы. " +
          "Настройка влияет только на отображение: число без единицы в блоке всегда " +
          "означает радианы, а ° явно задаёт градусы. Смена единицы не меняет смысла уже записанного выражения.",
      },
      opcionGrados: "Градусы",
      opcionRadianes: "Радианы",
      opcionGradianes: "Грады",
      iman: {
        etiqueta: "Привязка к характерным углам",
        detalle:
          "При перетаскивании точки по окружности привязывать её к характерным углам " +
          "(кратным 15°). Удерживайте Alt для свободного перемещения без отключения настройки.",
      },
    },
    fuente: {
      seccion: "Текст",
      nombre: "Шрифт текстов",
      detalle: "Шрифт текстов LMath: кнопки, панели и подписи осей. Математические формулы сохраняют свой шрифт.",
      opciones: {
        lora: "Lora (по умолчанию)", interface: "Шрифт интерфейса Obsidian", text: "Шрифт текста заметок",
        monospace: "Моноширинный шрифт", custom: "Другой установленный шрифт",
      },
      personalizada: {
        etiqueta: "Название шрифта",
        detalle: "Как он называется в системе, например Georgia. Если он не установлен, используется шрифт интерфейса.",
      },
    },
    idioma: {
      seccion: "Язык",
      nombre: "Язык",
      desc:
        "Язык интерфейса плагина (подписи, кнопки и сообщения). Все настройки на этой " +
        "вкладке применяются сразу: видимые блоки перестраиваются, а их масштаб и вид " +
        "возвращаются к начальным значениям.",
      opcionSistema: "Как в системе",
      opcionObsidian: "Как в Obsidian",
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
  canvasNoDisponible: "Ошибка: Canvas 2D недоступен",
  limitesVista: {
    titulo: "Недопустимые границы вида",
    formato: "Используйте заголовок блока _graph(x1,x2:y1,y2). Например: _graph(-4,4:3,-2).",
    valores: "Все четыре границы должны быть конечными числами и задавать представимые интервалы. Десятичный разделитель — точка.",
    orden: "На каждой оси две границы должны различаться; в строке dom: сначала идёт нижняя.",
    duplicada: "Задайте границы только один раз: в заголовке или в строке dom:.",
    opcion: "Неизвестный или повторяющийся параметр заголовка. Укажите границы x1,x2:y1,y2, одну единицу (numbers, pi, both, auto) и lock или free через точку с запятой. Например: _graph(-4,4:-3,2; pi; lock).",
  },
  menuBloque: {
    chip: "Настройки блока",
    titulo: "Настройки блока",
    ejes: "Оси",
    global: "Общая",
    globalDetalle: "Использовать общую настройку плагина",
    numeros: "Числа",
    pi: "Кратные π",
    ambos: "Оба",
    auto: "Авто",
    vista: "Вид",
    vistaAutomatica: "Автоматически (по кривым)",
    fijarVista: "Закрепить этот вид",
    quitarVista: "Убрать",
    ayudaVista: "Живой предпросмотр: перетащите или прокрутите колесо, затем «Закрепить этот вид» сохранит этот вид.",
    bloquear: "Заблокировать вид",
    bloquearDetalle: "Масштаб и сдвиг не выходят за границы",
    bloquearSinVista: "Закрепите вид, чтобы его заблокировать",
    curvas: "Кривые",
    curva: (n: number) => `Кривая ${n}`,
    colorAuto: "Авто",
    colores: ["Синий", "Оранжевый", "Зелёный", "Фиолетовый", "Красный", "Голубой"],
    trazos: { solid: "Сплошная", dashed: "Штриховая", dotted: "Пунктирная" },
    grosores: { thin: "Тонкая", normal: "Обычная", thick: "Толстая" },
    curvaCompartida: "Делит строку с другим уравнением: измените её в коде.",
    cabeceraIlegible: "В заголовке блока ошибка. Исправьте её в коде, чтобы пользоваться этими настройками.",
    sinNota: "Этот блок не находится в редактируемой заметке.",
    noEscrito: "Заметка за это время изменилась; ничего не записано.",
    pestanaEcuaciones: "Уравнения",
    pestanaParametros: "Параметры",
    ecuacionesAyuda: "Одно уравнение в строке. Сохраняется в заметке, когда вы перестаёте печатать.",
    limites: "Точные границы",
    aplicar: "Применить",
    limitesInvalidos: "Каждой оси нужны два разных числа.",
    desde: "от",
    hasta: "до",
    dominio: "Рисовать только на",
    dominioInvalido: "Этот интервал применить не удалось. Проверьте концы или измените его в «Уравнениях».",
    sinCurvas: "Напишите уравнение, чтобы настроить его кривую.",
    parametrosVacio: "Параметров пока нет. Параметр вроде A = 1 появляется в блоке как ползунок.",
    nombre: "имя",
    valor: "значение",
    nuevoParametro: "Новый параметр",
    anadir: "Добавить",
    borrar: (nombre: string) => `Удалить ${nombre}`,
    parametroInvalido: "Недопустимое имя или значение (x и y не могут быть параметрами, имена не должны повторяться).",
    cercaEnCodigo: "Строка с ``` закрыла бы блок; ничего не сохранено.",
    copiarImagen: "Копировать картинку",
    guardarPng: "Сохранить PNG",
    copiarCodigo: "Копировать код",
    imagenCopiada: "Картинка скопирована.",
    codigoCopiado: "Код скопирован.",
    imagenGuardada: (ruta: string) => `Картинка сохранена в ${ruta}`,
    noExportado: "Не удалось экспортировать.",
  },
  botones: {
    vistaInicial: "Начальный вид (сброс масштаба и смещения)",
    acercar: "Увеличить (+)",
    alejar: "Уменьшить (−)",
    carril: "Движение по кривой: A/D — перемещение, W/S — масштаб (Shift — точное управление)",
    seleccionarEcuacion: (n) => `Выбрать уравнение ${n}`,
    solucionesSistema: "Решения системы",
    resumenNotables: "Сводка характерных точек",
    parametros: "Ползунки параметров",
    resumenIntegral: "Об этом интеграле",
    resumenDerivada: "Что производная говорит о f",
    original: "Исходное выражение",
    verFormula: "Показать формулу",
    verPlano: "Показать плоскость",
    verCirculo: "Показать окружность",
    cerrarFormula: "Скрыть формулу",
    editarBloque: "Редактировать блок",
    transformaciones: "Преобразования",
    cerrarMenu: "Закрыть меню",
    reproducir: "Воспроизвести (движение по окружности)",
    pausar: "Приостановить",
    despejarY: "Выразить y",
    operador: "Оператор",
    derivadaEvaluada: "Результат дифференцирования",
    derivada: "Производная",
    operadorYDerivada: "Оператор и производная",
    primitivaEvaluada: "Разность значений первообразной на пределах интегрирования",
    primitiva: "Первообразная",
    operadorYPrimitiva: "Оператор и первообразная",
  },
  crosshair: { indefinido: "не определено" },
  solucion: {
    sinSistema: "Система не задана. Запишите не менее двух уравнений, по одному в строке.",
    sistemaIncompleto:
      "Неполная система: отсутствует хотя бы одно уравнение. Система должна содержать " +
      "не менее двух уравнений и двух неизвестных.",
    infinitasCoinciden: "Бесконечно много решений: кривые совпадают на некотором участке.",
    infinitasPeriodico: "Бесконечно много решений: система периодическая, решения повторяются неограниченно.",
    sinSolucion: "Кривые не пересекаются.",
    sinSolucionNumerica: "Решения не найдены.",
    unaSolucion: "Решение:",
    nSoluciones: (n) => `Решения (${n}):`,
    yMas: (n) => `… ещё: ${n}`,
    enIntervalo: (min, max, variable) => `Поиск выполнен на ${min} ≤ ${variable} ≤ ${max}.`,
    noResoluble: "Эту систему нельзя решить точно; решения не перечислены.",
    parcial: "Для некоторых пар кривых найти решения не удалось: возможны дополнительные решения.",
    sinSolucionParcial:
      "Решения не найдены, но для некоторых пар кривых решить задачу не удалось. " +
      "Отсутствие решений в списке не означает, что их нет.",
  },
  resumen: {
    raicesEstimadas: "Оценки на [-10,10] (множество не сертифицировано):",
    noRaicesEstimadas: "Выборка не обнаружила нулей.",

    raicesIntervalo: (intervalo) => `Нули на $${intervalo}$:`,
    noRaicesIntervalo: "На этом интервале нулей нет.",
    raicesParcial: "Поиск частичный: некоторые области не исследованы.",
    raicesNoCertificadas: "Множество нулей не удалось сертифицировать.",
    raicesCalculando: "Проверка нулей…",

    interseccionesYInfinitas: "Пересечения с осью y: бесконечно много",
    interseccionesYDemasiadas: "Пересечения с осью y: слишком много для отображения",
    interseccionY: (punto) => `Пересечение с осью y: $${punto}$`,
    noCortaY: "Не пересекает ось y",
    raicesInfinitas: "Нули: бесконечно много",
    raicesDemasiadas: "Нули: слишком много для отображения",
    raicesPrefijo: "Нули: ",
    raicesAproximadasPrefijo: "Корни (прибл.): ",
    noRaices: "Нет действительных нулей",
    verticesInfinitos: "Вершины: бесконечно много",
    verticesDemasiados: "Вершины: слишком много для отображения",
    noVertices: "Нет вершин",
    vertice: (punto) => `Вершина: $${punto}$`,
    identicamenteCero: "Любое значение x является нулём (функция тождественно равна нулю).",
    interseccionYNoDefinida: "Пересечение с осью y не определено (разрыв при $x = 0$)",
    verticeMin: (punto) => `Вершина минимума: $${punto}$`,
    verticeMax: (punto) => `Вершина максимума: $${punto}$`,
    sinDeterminar: "Некоторые характерные точки определить не удалось.",
  },
  polar: {
    titulo: "Полярная кривая",
    periodo: (p) => `Повторяется через $${p}$`,
    ordenRotacional: (n) => `Порядок вращательной симметрии: ${n}`,
    simetriasPrefijo: "Симметрия: ",
    simetriaPolo: "относительно полюса",
    simetriaEjePolar: "относительно полярной оси",
    simetriaVertical: "относительно $\\theta = \\frac{\\pi}{2}$",
    rangoRadial: (min, max) => `Радиальная координата: $${min} \\le r \\le ${max}$`,
    radioConstante: (r) => `Постоянная радиальная координата $r = ${r}$`,
    cambiaSigno: "r меняет знак: кривая переходит на противоположную сторону полюса",
    extremosEn: (thetaMax, thetaMin) =>
      `Максимум при $\\theta = ${thetaMax}$, минимум при $\\theta = ${thetaMin}$`,
    masMultiplos: (texto, periodo) => `${texto} $\\left(+\\,k\\cdot ${periodo}\\right)$`,
    pasaPorPolo: (angulos) => `Проходит через полюс при $\\theta = ${angulos}$`,
    noPasaPorPolo: "Не проходит через полюс",
    poloDemasiados: "Многократно проходит через полюс",
    areaBarrida: (area, intervalo) => `Площадь, заметаемая радиус-вектором на $${intervalo}$: $${area}$`,
    patron: {
      circunferenciaCentrada: "окружность с центром в полюсе",
      circunferenciaPorPolo: "окружность, проходящая через полюс",
      // El rótulo evita declinaciones dependientes de 1/2/5/11/21… y admite interpolaciones.
      rosa: (petalos) => `роза (число лепестков: ${petalos})`,
      cardioide: "кардиоида",
      limaconLazo: "улитка Паскаля с внутренней петлёй",
      limaconHoyuelo: "улитка Паскаля с вмятиной",
      limaconConvexo: "выпуклая улитка Паскаля",
    },
  },
  parametrica: {
    titulo: "Параметрическая кривая",
    intervalo: (a, b) => `$${a} \\le t \\le ${b}$`,
    cerrada: "замкнутая",
    periodo: (p) => `период $${p}$`,
    periodoExcede: (p) => `период $${p}$: показана только часть кривой`,
    caja: (xMin, xMax, yMin, yMax) =>
      `$${xMin} \\le x \\le ${xMax}$,  $${yMin} \\le y \\le ${yMax}$`,
    pasaPorOrigen: "Проходит через начало координат",
    simetriasPrefijo: "Симметрия: ",
    simetriaOrigen: "относительно начала координат",
    simetriaEjeX: "относительно оси x",
    simetriaEjeY: "относительно оси y",
    autointersecciones: (n) => `Самопересечения: ${n}`,
    sinAutointersecciones: "Нет самопересечений",
    longitud: (l) => `Длина: $${l}$`,
    areaAlgebraica: (a) => `Алгебраическая площадь: $${a}$`,
    familia: {
      lissajous: (a, b, desfase) => `Кривая Лиссажу ${a}:${b}, сдвиг фаз $${desfase}$`,
      elipse: "эллипс",
      circunferencia: "окружность",
    },
  },
  integral: {
    titulo: "Определённый интеграл",
    impropia: (variable, x) => `несобственный при $${variable} = ${x}$, сходится`,
    intervalo: (a, b, variable) => `$${a} \\le ${variable} \\le ${b}$`,
    intervaloVacio: "Пустой интервал: интеграл равен 0 по определению",
    limitesInvertidos: "Пределы интегрирования записаны в обратном порядке: значение меняет знак",
    valorPrefijo: "Значение: ",
    valorEsArea: "площадь под кривой",
    valorBajoEje: "кривая лежит ниже оси, поэтому значение отрицательно",
    valorFirmado: "площадь с учётом знака: части ниже оси вычитаются",
    integrandoNulo: "Подынтегральная функция равна нулю на всём интервале",
    cruces: (variable, lista) => `Пересекает ось при $${variable} = ${lista}$`,
    crucesMuchos: "Многократно пересекает ось",
    areaPositiva: (area) => `Положительная площадь: $${area}$`,
    areaNegativa: (area) => `Отрицательная площадь: $${area}$`,
    promedio: (v) => `Среднее значение: $${v}$`,
  },
  derivada: {
    titulo: "Производная",
    pendienteEn0: (m) => `Угловой коэффициент при $x = 0$: $${m}$`,
    criticoUno: (item) => `Критическая точка: ${item}`,
    criticosPrefijo: "Критические точки:",
    criticoItem: (x, tipo) => `$x = ${x}$ (${tipo})`,
    tipo: {
      maximo: "локальный максимум",
      minimo: "локальный минимум",
      estacionario: "стационарная точка",
      esquina: "угловая точка",
      cuspide: "точка возврата",
      tangenteVertical: "вертикальная касательная",
    },
    criticosInfinitos: "Бесконечно много критических точек (периодическая функция)",
    criticosDemasiados: "Слишком много критических точек для перечисления",
    creciente: (intervalo) => `Возрастает на $${intervalo}$`,
    decreciente: (intervalo) => `Убывает на $${intervalo}$`,
    inflexionUna: (x) => `Точка перегиба: $x = ${x}$`,
    inflexionesPrefijo: "Точки перегиба:",
    inflexionesInfinitas: "Бесконечно много точек перегиба (периодическая функция)",
    inflexionesDemasiadas: "Слишком много точек перегиба для перечисления",
    noDerivableUno: (x) => `Не дифференцируема при $x = ${x}$`,
    noDerivablesPrefijo: "Не дифференцируема в точках:",
    punto: (x) => `$x = ${x}$`,
    rangoAnalisis: (a, b) => `Исследовано на $${a} \\le x \\le ${b}$`,
  },
  parametros: { mando: (nombre) => `Значение ${nombre}` },
  velo: {
    expresionNoValida: {
      etiqueta: "Недопустимое выражение",
      detalle: "Проверьте скобки, операторы и аргументы функций.",
    },
    simboloNoSoportado: "Неподдерживаемый символ",
    simbolosNoSoportados: "Неподдерживаемые символы",
    simboloDetalle: (lista) =>
      `Вычислительный движок не распознаёт ${lista}. Перепишите выражение без этого символа ` +
      "или используйте эквивалент: \\cdot, \\times, \\div, \\pm, \\sqrt, \\frac…",
    restriccionAjena: (escrita, propia) => ({
      etiqueta: "Ограничение другой переменной",
      detalle:
        `Ограничение области определения задано для ${escrita}, но этот блок строится по ${propia}. ` +
        `Задайте интервал для ${propia}, иначе нечего будет строить.`,
    }),
    restriccionIlegible: (texto) => ({
      etiqueta: "Нераспознаваемое ограничение области определения",
      detalle:
        `${texto} не является интервалом, который этот блок может прочитать. Используйте {a ≤ x ≤ b}, ` +
        "{x ≥ a} или {x ≤ b}, с числами или именованными константами (\\pi, e, \\infty) на границах.",
    }),
    restriccionVacia: (variable, min, max) => ({
      etiqueta: "Пустой интервал",
      detalle:
        `Ограничение требует одновременно ${variable} ≥ ${min} и ${variable} ≤ ${max}; ` +
        "ни одна точка не подходит. Если границы перепутаны, поменяйте их местами.",
    }),
    integrandoNoValido: {
      etiqueta: "Недопустимая подынтегральная функция",
      detalle:
        "Подынтегральная функция должна зависеть от x. Уравнение (неявная кривая с `=` " +
        "или `y`) не интегрируется: постройте его в блоке _graph.",
    },
    sinIntegral: {
      etiqueta: "Интеграл не задан",
      detalle: "Запишите определённый интеграл в LaTeX, например \\int_{a}^{b} f(x)\\,dx.",
    },
    sinSistema: {
      etiqueta: "Система не задана",
      detalle: "Запишите систему уравнений, по одному в строке (не менее двух).",
    },
    sistemaIncompleto: {
      etiqueta: "Неполная система",
      detalle: "Отсутствует хотя бы одно уравнение: нужны не менее двух уравнений и двух неизвестных.",
    },
    sinFuncion: {
      etiqueta: "Функция не задана",
      detalle: "Запишите математическое выражение для построения графика.",
    },
    sinVector: {
      etiqueta: "Вектор не задан",
      detalle: "Запишите по одному вектору в строке, например v = (3, 2).",
    },
    nadaQueDibujar: {
      etiqueta: "Нечего строить",
      detalle:
        "Записанное выражение показано выше. Для построения стрелки нужны числовые " +
        "компоненты вектора, например v = (3, 2).",
    },
    motivosDivergencia: {
      primitivaPeriodica:
        "У периодической первообразной нет предела на бесконечной границе, поэтому интеграл не сходится в обычном смысле.",
      primitivaSinLimite:
        "У первообразной нет конечного предела на бесконечной границе, поэтому интеграл не сходится в обычном смысле.",
      poloInterior:
        "Вещественный полюс внутри интервала препятствует сходимости интеграла в обычном смысле.",
      racionalLenta:
        "Рациональная функция убывает недостаточно быстро на бесконечной границе.",
      poloValorAbsoluto:
        "Рациональный полюс под знаком модуля препятствует сходимости интеграла в обычном смысле.",
      poloTrigInterior:
        "Точный тригонометрический полюс внутри интервала препятствует сходимости интеграла в обычном смысле.",
      poloExtremo:
        "Полюс на границе интервала препятствует сходимости интеграла в обычном смысле.",
      poloTrigExtremo:
        "Точный тригонометрический полюс на границе интервала препятствует сходимости интеграла в обычном смысле.",
    },
  },
  vector: {
    vistas: {
      escrito: "То, что задано в блоке",
      entrePuntos: "Вектор между точками",
      opciones: "Формулы блока",
      ambas: "Обе формулы",
    },
    info: {
      chip: "Сведения о векторах",
      entre: (a, b) => `Между ${a} и ${b}`,
      modulo: "Длина",
      direccion: "Направление",
      posicion: "Положение",
      unitario: "Единичный вектор",
      escalar: "Скалярное произведение",
      angulo: "Угол",
      determinante: "Определитель",
      areaParalelogramo: "Площадь параллелограмма",
      areaTriangulo: "Площадь треугольника",
      perpendiculares: "Перпендикулярны",
      paralelos: "Параллельны",
      distancia: "Расстояние",
      puntoMedio: "Середина отрезка",
    },
  },
  trig: {
    anguloNoValido: (expr) => `Недопустимый угол: «${expr}»`,
    // Notación común a las fórmulas, la tabla y el panel; no cambia la sintaxis pública.
    componentes: { chip: "Компоненты", seno: "sin (y)", coseno: "cos (x)", tangente: "tan" },
    info: {
      chip: "Сведения об угле",
      seccionRazones: "Шесть тригонометрических отношений",
      seccionMedida: "Мера угла",
      seccionPosicion: "Положение на окружности",
      seccionRelacionados: "Связанные углы",
      grados: "Градусы",
      radianes: "Радианы",
      ladoTerminal: "Конечная сторона",
      posicion: {
        I: "I четверть",
        II: "II четверть",
        III: "III четверть",
        IV: "IV четверть",
        "ejeX+": "Положительная полуось x",
        "ejeX-": "Отрицательная полуось x",
        "ejeY+": "Положительная полуось y",
        "ejeY-": "Отрицательная полуось y",
      },
      referencia: "Опорный угол",
      vueltas: "Полные обороты",
      coterminal: "Основной угол с той же конечной стороной",
      arco: "Длина дуги",
      sector: "Площадь сектора",
      complementario: "Дополнение до 90°",
      suplementario: "Дополнение до 180°",
      opuesto: "Угол с противоположным знаком",
      antipoda: "Угол к диаметрально противоположной точке",
      pitagorica: "sin²θ + cos²θ",
      pitagoricaNota: "проверено численно",
      noDefinida: "не определено",
    },
  },
};

// Claves canónicas del núcleo; solo se traduce la presentación.
export const VELO_NUCLEO_RU: Record<string, EtiquetaVelo> = {
  "Indefinida": {
    etiqueta: "Не определено",
    detalle: "Выражение не определено на ℝ.",
  },
  "No definida en ℝ": {
    etiqueta: "Не определено на ℝ",
    detalle: "Выражение принимает комплексные значения и не может быть изображено на действительной плоскости.",
  },
  "Indeterminada": {
    etiqueta: "Неопределённость",
    detalle: "Выражение имеет неопределённую форму.",
  },
  "Integral divergente": {
    etiqueta: "Расходящийся интеграл",
    detalle: "Интеграл не сходится.",
  },
  "Fuera de dominio": {
    etiqueta: "Вне области определения",
    detalle: "Интервал интегрирования лежит вне действительной области определения функции.",
  },
  "Límites no numéricos": {
    etiqueta: "Нечисловые пределы интегрирования",
    detalle: "При вычислении пределов интегрирования не получаются действительные числа.",
  },
};
