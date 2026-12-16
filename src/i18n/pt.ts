// Português brasileiro

import type { EtiquetaVelo, Textos } from "./textos";

export const PT: Textos = {
  aviso: { cargado: "LMath foi carregado corretamente!" },
  calculo: { calculando: "Calculando…", noDisponible: "Não foi possível concluir o cálculo.", limite: "O cálculo excedeu seu limite.", precision: "Não foi alcançada a precisão necessária." },
  ajustes: {
    transformaciones: "Transformações",
    despejarAuto: {
      etiqueta: "Isolar automaticamente",
      detalle:
        "Ao renderizar uma equação, mostra diretamente o resultado isolado " +
        "(y = f(x)) sem pressionar «Isolar». O botão «Isolar» fica oculto no painel.",
    },
    plano: "Plano",
    unidadesEjes: {
      nombre: "Unidades dos eixos",
      detalle: "Números, múltiplos de π, Ambos (alterna entre os dois conforme o zoom) ou Auto (π apenas nos blocos com trigonometria). Quando os eixos usam π, e com Ambos, a grade mantém a proporção 1:1.",
      numeros: "Números", pi: "Múltiplos de π", ambos: "Ambos", auto: "Auto (π com trigonometria)",
    },
    bloquearLimites: {
      etiqueta: "Bloquear os limites escritos",
      detalle: "Quando um bloco declara seus limites no cabeçalho, como em _graph(-4,4:-3,2), o deslocamento e o zoom ficam dentro deles: é possível aproximar e mover-se, mas não afastar além deles. Um bloco pode mudar isso com lock ou free no cabeçalho, por exemplo _graph(-4,4:-3,2; free).",
    },
    puntosNotables: {
      etiqueta: "Mostrar pontos notáveis",
      detalle:
        "Desenha no plano os marcadores de raízes, vértices, interseções com o eixo y e as " +
        "soluções (cruzamentos) dos sistemas. Ao desativar, o plano fica limpo: " +
        "o resumo ⓘ continua a listá-los, e o cursor em cruz e o acompanhamento da curva não mudam.",
    },
    encuadreAuto: {
      etiqueta: "Enquadramento automático",
      detalle:
        "Aproxima a vista inicial quando a curva é limitada e deixa muito plano vazio " +
        "(coração, lemniscata, astroide…). Só aproxima, nunca afasta: se a curva chegar à " +
        "borda da vista, mantém-se o enquadramento de sempre. A vista fica centrada na " +
        "origem e é a ela que volta a tecla de restaurar.",
    },
    trig: {
      seccion: "Circunferência trigonométrica",
      unidad: {
        etiqueta: "Unidade angular",
        detalle:
          "Unidade com que os ângulos são ROTULADOS nos blocos _trig (marcas, leitura " +
          "e painel), e no painel ⓘ de _vector, que não tem chip próprio. É apenas " +
          "apresentação: o que você escreve em um bloco é sempre interpretado da mesma forma — um número sem unidade " +
          "é interpretado em radianos e ° indica graus explicitamente —, por isso mudar esta opção nunca altera o significado " +
          "de uma expressão já escrita.",
      },
      opcionGrados: "Graus",
      opcionRadianes: "Radianos",
      opcionGradianes: "Grados centesimais",
      iman: {
        etiqueta: "Ajuste a ângulos notáveis",
        detalle:
          "Ao arrastar o ponto pela circunferência, ele se ajusta aos ângulos notáveis " +
          "(múltiplos de 15°). Mantenha Alt pressionado para arrastar livremente sem desativar esta opção.",
      },
    },
    fuente: {
      seccion: "Texto",
      nombre: "Fonte dos textos",
      detalle: "Fonte dos textos do LMath: botões, painéis e rótulos dos eixos. As fórmulas matemáticas mantêm a sua.",
      opciones: {
        lora: "Lora (padrão)", interface: "Fonte da interface do Obsidian", text: "Fonte do texto das notas",
        monospace: "Fonte monoespaçada", custom: "Outra fonte instalada",
      },
      personalizada: {
        etiqueta: "Nome da fonte",
        detalle: "Escreva como aparece no seu sistema, por exemplo Georgia. Se não estiver instalada, usa-se a da interface.",
      },
    },
    idioma: {
      seccion: "Idioma",
      nombre: "Idioma",
      desc:
        "Idioma da interface do plugin (rótulos, botões e mensagens). Todas as configurações " +
        "desta aba são aplicadas imediatamente: os blocos visíveis são reconstruídos, " +
        "e isso devolve o zoom e a vista ao ponto de partida.",
      opcionSistema: "Seguir o idioma do sistema",
      opcionObsidian: "Seguir o idioma do Obsidian",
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
  canvasNoDisponible: "Erro: Canvas 2D não disponível",
  limitesVista: {
    titulo: "Limites de visualização inválidos",
    formato: "Use _graph(x1,x2:y1,y2) no cabeçalho. Por exemplo: _graph(-4,4:3,-2).",
    valores: "Os quatro limites devem ser números finitos que formem intervalos representáveis. Use ponto nos decimais.",
    orden: "Em cada eixo, os dois limites devem ser diferentes; numa linha dom: o mínimo vem primeiro.",
    duplicada: "Declare os limites uma única vez: no cabeçalho ou em uma linha dom:.",
    opcion: "Opção de cabeçalho desconhecida ou repetida. Use os limites x1,x2:y1,y2, uma unidade (numbers, pi, both, auto) e lock ou free, separados por ponto e vírgula. Por exemplo: _graph(-4,4:-3,2; pi; lock).",
  },
  menuBloque: {
    chip: "Ajustes do bloco",
    titulo: "Ajustes do bloco",
    ejes: "Eixos",
    global: "Global",
    globalDetalle: "Usar o ajuste geral do plugin",
    numeros: "Números",
    pi: "Múltiplos de π",
    ambos: "Ambos",
    auto: "Auto",
    vista: "Vista",
    vistaAutomatica: "Automática (ajusta-se às curvas)",
    fijarVista: "Fixar esta vista",
    quitarVista: "Remover",
    ayudaVista: "Pré-visualização ao vivo: arraste ou use a roda e clique em «Fixar esta vista» para guardar esse enquadramento.",
    bloquear: "Bloquear a vista",
    bloquearDetalle: "O zoom e o deslocamento não saem dos limites",
    bloquearSinVista: "Fixe uma vista para poder bloqueá-la",
    curvas: "Curvas",
    curva: (n: number) => `Curva ${n}`,
    colorAuto: "Automático",
    colores: ["Azul", "Laranja", "Verde", "Roxo", "Vermelho", "Ciano"],
    trazos: { solid: "Contínua", dashed: "Tracejada", dotted: "Pontilhada" },
    grosores: { thin: "Fina", normal: "Normal", thick: "Grossa" },
    curvaCompartida: "Compartilha a linha com outra equação: edite-a no código.",
    cabeceraIlegible: "O cabeçalho do bloco tem um erro. Corrija-o no código para usar estes ajustes.",
    sinNota: "Este bloco não está numa nota editável.",
    noEscrito: "A nota mudou entretanto; nada foi escrito.",
    pestanaEcuaciones: "Equações",
    pestanaParametros: "Parâmetros",
    ecuacionesAyuda: "Uma equação por linha. É guardada na nota quando parar de escrever.",
    limites: "Limites exatos",
    aplicar: "Aplicar",
    limitesInvalidos: "Cada eixo precisa de dois números diferentes.",
    desde: "de",
    hasta: "até",
    dominio: "Desenhar apenas em",
    dominioInvalido: "Não foi possível aplicar esse intervalo. Reveja os extremos ou edite-o em Equações.",
    sinCurvas: "Escreva uma equação para ajustar a sua curva.",
    parametrosVacio: "Não há parâmetros. Um parâmetro como A = 1 aparece no bloco como controlo deslizante.",
    nombre: "nome",
    valor: "valor",
    nuevoParametro: "Novo parâmetro",
    anadir: "Adicionar",
    borrar: (nombre: string) => `Eliminar ${nombre}`,
    parametroInvalido: "Nome ou valor inválido (x e y não podem ser parâmetros, nem se pode repetir um nome).",
    cercaEnCodigo: "Uma linha com ``` fecharia o bloco; nada foi guardado.",
    copiarImagen: "Copiar imagem",
    guardarPng: "Guardar PNG",
    copiarCodigo: "Copiar código",
    imagenCopiada: "Imagem copiada.",
    codigoCopiado: "Código copiado.",
    imagenGuardada: (ruta: string) => `Imagem guardada em ${ruta}`,
    noExportado: "Não foi possível exportar.",
  },
  botones: {
    vistaInicial: "Vista inicial (desfaz zoom e deslocamento)",
    acercar: "Aproximar (zoom +)",
    alejar: "Afastar (zoom −)",
    carril: "Acompanhamento da curva: percorra a curva com A/D, zoom com W/S (Shift = precisão)",
    seleccionarEcuacion: (n) => `Selecionar equação ${n}`,
    solucionesSistema: "Soluções do sistema",
    resumenNotables: "Resumo dos pontos notáveis",
    parametros: "Controles deslizantes de parâmetros",
    resumenIntegral: "Sobre esta integral",
    resumenDerivada: "O que diz a derivada de f",
    original: "Original",
    verFormula: "Ver a fórmula",
    verPlano: "Ver o plano",
    verCirculo: "Ver o círculo",
    cerrarFormula: "Ocultar a fórmula",
    editarBloque: "Editar o bloco",
    transformaciones: "Transformações",
    cerrarMenu: "Fechar menu",
    reproducir: "Reproduzir (percorrer o círculo)",
    pausar: "Pausar",
    despejarY: "Isolar y",
    operador: "Operador",
    derivadaEvaluada: "Derivada avaliada",
    derivada: "Derivada",
    operadorYDerivada: "Operador e derivada",
    primitivaEvaluada: "Primitiva avaliada",
    primitiva: "Primitiva",
    operadorYPrimitiva: "Operador e primitiva",
  },
  crosshair: {
    indefinido: "indefinido",
  },
  solucion: {
    sinSistema: "Não há nenhum sistema. Escreva pelo menos duas equações (uma por linha).",
    sistemaIncompleto:
      "Sistema incompleto: falta pelo menos uma equação. Um sistema precisa de, no " +
      "mínimo, duas equações e duas incógnitas.",
    infinitasCoinciden:
      "Infinitas soluções: as curvas coincidem em um trecho (são a mesma).",
    infinitasPeriodico:
      "Infinitas soluções: o sistema é periódico (as soluções repetem-se sem fim).",
    sinSolucion: "As curvas não se intersectam.",
    sinSolucionNumerica: "Não foram encontradas soluções.",
    unaSolucion: "Solução:",
    nSoluciones: (n) => `Soluções (${n}):`,
    yMas: (n) => `… e mais ${n}`,
    enIntervalo: (min, max, variable) => `Procuradas em ${min} ≤ ${variable} ≤ ${max}.`,
    noResoluble: "Este sistema não pode ser resolvido de forma exata; não se enumeram soluções.",
    parcial: "Algum par de curvas não pôde ser resolvido: pode haver mais soluções.",
    sinSolucionParcial:
      "Não se encontraram soluções, mas algum par de curvas não pôde ser resolvido: não estarem listadas não significa que não existam.",
  },
  resumen: {
    raicesEstimadas: "Estimativas em [-10,10] (conjunto não certificado):",
    noRaicesEstimadas: "A amostragem não detectou raízes.",

    raicesIntervalo: (intervalo) => `Raízes em $${intervalo}$:`,
    noRaicesIntervalo: "Não há raízes neste intervalo.",
    raicesParcial: "Busca parcial: há regiões por resolver.",
    raicesNoCertificadas: "Não foi possível certificar o conjunto de raízes.",
    raicesCalculando: "Verificando raízes…",

    interseccionesYInfinitas: "Interseções com o eixo y: infinitas",
    interseccionesYDemasiadas: "Interseções com o eixo y: demasiadas para mostrar",
    interseccionY: (punto) => `Interseção com o eixo y: $${punto}$`,
    noCortaY: "Não intersecta o eixo y",
    raicesInfinitas: "Raízes: infinitas",
    raicesDemasiadas: "Raízes: demasiadas para mostrar",
    raicesPrefijo: "Raízes: ",
    raicesAproximadasPrefijo: "Raízes (aprox.): ",
    noRaices: "Não há raízes reais",
    verticesInfinitos: "Vértices: infinitos",
    verticesDemasiados: "Vértices: demasiados para mostrar",
    noVertices: "Não há vértices",
    vertice: (punto) => `Vértice: $${punto}$`,
    identicamenteCero: "Todos os valores de x são raízes (função identicamente nula).",
    interseccionYNoDefinida: "Interseção com o eixo y: não definida (descontinuidade em $x = 0$)",
    verticeMin: (punto) => `Vértice mínimo: $${punto}$`,
    verticeMax: (punto) => `Vértice máximo: $${punto}$`,
    sinDeterminar: "Há pontos notáveis que o motor não conseguiu determinar.",
  },
  polar: {
    titulo: "Curva polar",
    periodo: (p) => `Repete-se a cada $${p}$`,
    ordenRotacional: (n) => `Simetria rotacional de ordem ${n}`,
    simetriasPrefijo: "Simetria: ",
    simetriaPolo: "em relação ao polo",
    simetriaEjePolar: "em relação ao eixo polar",
    simetriaVertical: "em relação a $\\theta = \\frac{\\pi}{2}$",
    rangoRadial: (min, max) => `Raio: $${min} \\le r \\le ${max}$`,
    radioConstante: (r) => `Raio constante $r = ${r}$`,
    cambiaSigno: "r muda de sinal: a curva passa para o lado oposto do polo",
    extremosEn: (thetaMax, thetaMin) =>
      `Máximo em $\\theta = ${thetaMax}$, mínimo em $\\theta = ${thetaMin}$`,
    masMultiplos: (texto, periodo) => `${texto} $\\left(+\\,k\\cdot ${periodo}\\right)$`,
    pasaPorPolo: (angulos) => `Passa pelo polo em $\\theta = ${angulos}$`,
    noPasaPorPolo: "Não passa pelo polo",
    poloDemasiados: "Passa pelo polo muitas vezes",
    areaBarrida: (area, intervalo) => `Área varrida em $${intervalo}$: $${area}$`,
    patron: {
      circunferenciaCentrada: "circunferência centrada no polo",
      circunferenciaPorPolo: "circunferência que passa pelo polo",
      rosa: (petalos) => `rosácea de ${petalos} pétalas`,
      cardioide: "cardioide",
      limaconLazo: "limaçon com laço interior",
      limaconHoyuelo: "limaçon com covinha",
      limaconConvexo: "limaçon convexo",
    },
  },
  parametrica: {
    titulo: "Curva paramétrica",
    intervalo: (a, b) => `$${a} \\le t \\le ${b}$`,
    cerrada: "fechada",
    periodo: (p) => `período $${p}$`,
    periodoExcede: (p) => `período $${p}$: só se desenha uma parte da curva`,
    caja: (xMin, xMax, yMin, yMax) =>
      `$${xMin} \\le x \\le ${xMax}$,  $${yMin} \\le y \\le ${yMax}$`,
    pasaPorOrigen: "Passa pela origem",
    simetriasPrefijo: "Simetria: ",
    simetriaOrigen: "em relação à origem",
    simetriaEjeX: "em relação ao eixo x",
    simetriaEjeY: "em relação ao eixo y",
    autointersecciones: (n) => `Autointerseções: ${n}`,
    sinAutointersecciones: "Não apresenta autointerseções",
    longitud: (l) => `Comprimento: $${l}$`,
    areaAlgebraica: (a) => `Área algébrica: $${a}$`,
    familia: {
      lissajous: (a, b, desfase) => `Lissajous ${a}:${b}, defasagem $${desfase}$`,
      elipse: "elipse",
      circunferencia: "circunferência",
    },
  },
  integral: {
    titulo: "Integral definida",
    impropia: (variable, x) => `imprópria em $${variable} = ${x}$, converge`,
    intervalo: (a, b, variable) => `$${a} \\le ${variable} \\le ${b}$`,
    intervaloVacio: "Intervalo vazio: a integral é 0 por definição",
    limitesInvertidos: "Os limites estão escritos ao contrário: o valor muda de sinal",
    valorPrefijo: "Valor: ",
    valorEsArea: "a área sob a curva",
    valorBajoEje: "a curva fica abaixo do eixo, por isso o valor é negativo",
    valorFirmado: "área com sinal: o que fica abaixo do eixo subtrai",
    integrandoNulo: "O integrando é nulo em todo o intervalo",
    cruces: (variable, lista) => `Intersecta o eixo em $${variable} = ${lista}$`,
    crucesMuchos: "Intersecta o eixo muitas vezes",
    areaPositiva: (area) => `Área positiva: $${area}$`,
    areaNegativa: (area) => `Área negativa: $${area}$`,
    promedio: (v) => `Valor médio: $${v}$`,
  },
  derivada: {
    titulo: "Derivada",
    pendienteEn0: (m) => `Inclinação em $x = 0$: $${m}$`,
    criticoUno: (item) => `Ponto crítico: ${item}`,
    criticosPrefijo: "Pontos críticos:",
    criticoItem: (x, tipo) => `$x = ${x}$ (${tipo})`,
    tipo: {
      maximo: "máximo local",
      minimo: "mínimo local",
      estacionario: "ponto estacionário",
      esquina: "ponto angular",
      cuspide: "cúspide",
      tangenteVertical: "tangente vertical",
    },
    criticosInfinitos: "Infinitos pontos críticos (periódica)",
    criticosDemasiados: "Demasiados pontos críticos para listar",
    creciente: (intervalo) => `Crescente em $${intervalo}$`,
    decreciente: (intervalo) => `Decrescente em $${intervalo}$`,
    inflexionUna: (x) => `Ponto de inflexão: $x = ${x}$`,
    inflexionesPrefijo: "Pontos de inflexão:",
    inflexionesInfinitas: "Infinitos pontos de inflexão (periódica)",
    inflexionesDemasiadas: "Demasiados pontos de inflexão para listar",
    noDerivableUno: (x) => `Não derivável em $x = ${x}$`,
    noDerivablesPrefijo: "Não derivável em:",
    punto: (x) => `$x = ${x}$`,
    rangoAnalisis: (a, b) => `Analisado em $${a} \\le x \\le ${b}$`,
  },
  parametros: {
    mando: (nombre) => `Valor de ${nombre}`,
  },
  velo: {
    expresionNoValida: { etiqueta: "Expressão inválida", detalle: "Verifique os parênteses, operadores e argumentos das funções." },
    simboloNoSoportado: "Símbolo não suportado",
    simbolosNoSoportados: "Símbolos não suportados",
    simboloDetalle: (lista) =>
      `O motor não reconhece ${lista}. Reescreva a expressão sem esse símbolo ` +
      "(ou use o equivalente: \\cdot, \\times, \\div, \\pm, \\sqrt, \\frac…).",
    restriccionAjena: (escrita, propia) => ({
      etiqueta: "Restrição sobre outra variável",
      detalle:
        `A restrição de domínio limita ${escrita}, mas este bloco é desenhado em ${propia}. ` +
        `Escreva o intervalo em ${propia}, ou não haverá nada para desenhar.`,
    }),
    restriccionIlegible: (texto) => ({
      etiqueta: "Restrição de domínio ilegível",
      detalle:
        `${texto} não é um intervalo que este bloco saiba ler. Escreva-o como {a ≤ x ≤ b}, ` +
        "{x ≥ a} ou {x ≤ b}, com números ou constantes com nome (\\pi, e, \\infty) nos extremos.",
    }),
    restriccionVacia: (variable, min, max) => ({
      etiqueta: "Intervalo vazio",
      detalle:
        `A restrição pede ${variable} ≥ ${min} e ${variable} ≤ ${max} ao mesmo tempo, por isso não ` +
        "fica nenhum ponto. Se os extremos estão trocados, inverta-os.",
    }),
    integrandoNoValido: {
      etiqueta: "Integrando não válido",
      detalle:
        "O integrando deve ser uma função de x. Uma equação (curva implícita, " +
        "com `=` ou com `y`) não se integra: trace seu gráfico em um bloco _graph.",
    },
    sinIntegral: {
      etiqueta: "Sem integral",
      detalle: "Escreva uma integral definida em LaTeX, p. ex. \\int_{a}^{b} f(x)\\,dx.",
    },
    sinSistema: {
      etiqueta: "Sem sistema",
      detalle: "Escreva um sistema de equações, uma por linha (mínimo duas).",
    },
    sistemaIncompleto: {
      etiqueta: "Sistema incompleto",
      detalle:
        "Falta pelo menos uma equação: um sistema precisa de, no mínimo, duas equações " +
        "e duas incógnitas.",
    },
    sinFuncion: {
      etiqueta: "Sem função",
      detalle: "Escreva uma expressão matemática para traçar o gráfico.",
    },
    sinVector: {
      etiqueta: "Sem vetor",
      detalle: "Escreva um vetor por linha, por exemplo v = (3, 2).",
    },
    nadaQueDibujar: {
      etiqueta: "Nada para desenhar",
      detalle:
        "O que você escreveu é exibido acima. Para desenhar uma seta é preciso um " +
        "vetor com componentes numéricas, como v = (3, 2).",
    },
    motivosDivergencia: {
      primitivaPeriodica:
        "A primitiva periódica não tem limite no extremo infinito da integral ordinária.",
      primitivaSinLimite:
        "A primitiva não tem limite finito no extremo infinito da integral ordinária.",
      poloInterior:
        "Um polo real no intervalo impede a convergência da integral ordinária.",
      racionalLenta:
        "A função racional não decresce o suficiente em um extremo infinito.",
      poloValorAbsoluto:
        "Um polo racional dentro de um valor absoluto impede a convergência da integral ordinária.",
      poloTrigInterior:
        "Um polo trigonométrico exato no intervalo impede a convergência da integral ordinária.",
      poloExtremo:
        "Um polo em um extremo impede a convergência da integral ordinária.",
      poloTrigExtremo:
        "Um polo trigonométrico exato em um extremo impede a convergência da integral ordinária.",
    },
  },
  vector: {
    vistas: {
      escrito: "O que o bloco declara",
      entrePuntos: "Vetor entre os pontos",
      opciones: "Fórmulas do bloco",
      ambas: "Ambas as fórmulas",
    },
    info: {
      chip: "Detalhes dos vetores",
      entre: (a, b) => `Entre ${a} e ${b}`,
      modulo: "Norma",
      direccion: "Direção",
      // Não «Quadrante»: os mesmos oito valores cobrem quadrantes E semieixos, tal como no
      // círculo, de onde são tomados já traduzidos.
      posicion: "Posição",
      unitario: "Vetor unitário",
      escalar: "Produto escalar",
      angulo: "Ângulo",
      determinante: "Determinante",
      areaParalelogramo: "Área do paralelogramo",
      areaTriangulo: "Área do triângulo",
      perpendiculares: "Perpendiculares",
      paralelos: "Paralelos",
      distancia: "Distância",
      puntoMedio: "Ponto médio",
    },
  },
  trig: {
    anguloNoValido: (expr) => `Não é um ângulo válido: «${expr}»`,
    // Se conserva la notación de LMath para coincidir con la tabla y el panel ⓘ.
    // En material brasileño también se usa `sen`; la sintaxis pública no se modifica.
    componentes: {
      chip: "Componentes", seno: "sin (y)", coseno: "cos (x)", tangente: "tan",
    },
    info: {
      chip: "Detalhes do ângulo",
      seccionRazones: "As seis razões trigonométricas",
      seccionMedida: "Medida do ângulo",
      seccionPosicion: "Posição na circunferência",
      seccionRelacionados: "Ângulos relacionados",
      grados: "Graus",
      radianes: "Radianos",
      ladoTerminal: "Lado terminal",
      posicion: {
        "I": "Quadrante I",
        "II": "Quadrante II",
        "III": "Quadrante III",
        "IV": "Quadrante IV",
        "ejeX+": "Eixo X positivo",
        "ejeX-": "Eixo X negativo",
        "ejeY+": "Eixo Y positivo",
        "ejeY-": "Eixo Y negativo",
      },
      referencia: "Ângulo de referência",
      vueltas: "Voltas completas",
      coterminal: "Ângulo coterminal principal",
      arco: "Comprimento de arco",
      sector: "Área do setor",
      complementario: "Complementar",
      suplementario: "Suplementar",
      opuesto: "Oposto",
      antipoda: "Antípoda",
      pitagorica: "sin²θ + cos²θ",
      pitagoricaNota: "verificação numérica",
      noDefinida: "não definida",
    },
  },
};

// Traducciones al PORTUGUÉS de esas mismas etiquetas del núcleo, con la misma clave canónica.
export const VELO_NUCLEO_PT: Record<string, EtiquetaVelo> = {
  "Indefinida": {
    etiqueta: "Indefinida",
    detalle: "A expressão não está definida em ℝ.",
  },
  "No definida en ℝ": {
    etiqueta: "Não definida em ℝ",
    detalle: "A expressão produz valores complexos e não pode ser representada no plano real.",
  },
  "Indeterminada": {
    etiqueta: "Indeterminada",
    detalle: "A expressão produz uma forma indeterminada.",
  },
  "Integral divergente": {
    etiqueta: "Integral divergente",
    detalle: "A integral não converge.",
  },
  "Fuera de dominio": {
    etiqueta: "Fora do domínio",
    detalle: "O intervalo de integração cai fora do domínio real da função.",
  },
  "Límites no numéricos": {
    etiqueta: "Limites não numéricos",
    detalle: "Os limites de integração não resultam em números reais.",
  },
};
