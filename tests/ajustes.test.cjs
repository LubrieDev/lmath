// Persistencia y cableado de los selectores; no simula la presentación visual de Obsidian.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildSync } = require('esbuild');
const { runInNewContext } = require('node:vm');
const path = require('node:path');

// Lo que dicen Obsidian y el sistema, para las dos opciones de «seguir…».
const entorno = { obsidian: 'en', sistema: ['en-US'] };

function cargar(entrada, globales = {}) {
  const codigo = buildSync({
    entryPoints: [path.join(__dirname, '..', entrada)], bundle: true,
    platform: 'node', format: 'cjs', write: false,
    external: ['obsidian', './src/host/MotorExperimental', './src/host/fuentes'],
  }).outputFiles[0].text;
  const module = { exports: {} };
  runInNewContext(codigo, {
    module, exports: module.exports, ...globales,
    navigator: { get languages() { return entorno.sistema; } },
    require: (nombre) => {
      if (nombre === 'obsidian') return { Plugin: class {}, PluginSettingTab: class { containerEl = { addClass() {}, setCssProps() {} }; }, getLanguage: () => entorno.obsidian };
      if (nombre.endsWith('MotorExperimental')) return {};
      if (nombre.endsWith('fuentes')) return { asegurarFuentesFluvent() {} };
      throw new Error(`Importación inesperada: ${nombre}`);
    },
  });
  return module.exports;
}

const LMath = cargar('main.ts').default;
const { PestanaAjustesLMath } = cargar('src/host/ajustes.ts');

for (const [idioma, nombre, titulo] of [
  ['en', 'English', 'Language'], ['es', 'Español', 'Idioma'],
  ['pt', 'Português', 'Idioma'], ['de', 'Deutsch', 'Sprache'],
  ['zh-CN', '简体中文', '语言'], ['hi', 'हिन्दी', 'भाषा'],
  ['ru', 'Русский', 'Язык'], ['id', 'Bahasa Indonesia', 'Bahasa'],
  ['ja', '日本語', '言語'], ['ko', '한국어', '언어'], ['fr', 'Français', 'Langue'],
  ['ar', 'العربية', 'اللغة'], ['it', 'Italiano', 'Lingua'], ['tr', 'Türkçe', 'Dil'],
]) {
  test(`${idioma}: el selector ofrece el idioma, actualiza la interfaz, guarda y recarga`, async () => {
    const plugin = await pluginCon({ idioma: 'en' });
    const tab = new PestanaAjustesLMath({}, plugin);
    tab.update = () => {};
    await tab.setControlValue('idioma', 'en');
    const opciones = {};
    let seleccionado;
    let cambiar;
    let rotulo;
    let descripcion;
    const dropdown = {
      addOption(k, v) { opciones[k] = v; return this; },
      setValue(v) { seleccionado = v; return this; },
      onChange(fn) { cambiar = fn; return this; },
    };
    const fila = {
      settingEl: { ownerDocument: {} },
      setName(v) { rotulo = v; return this; },
      setDesc(v) { descripcion = v; return this; },
      addDropdown(fn) { fn(dropdown); return this; },
    };
    const limpiar = tab.getSettingDefinitions()[0].items[0].render(fila);
    assert.equal(opciones[idioma], nombre);
    assert.equal(Object.keys(opciones).length, 16);
    assert.equal(seleccionado, 'en');
    assert.equal(typeof cambiar, 'function');
    const descripcionAnterior = descripcion;
    let avisos = 0;
    const baja = plugin.alCambiarAjustes(() => avisos++);
    // Espera la notificación que emite el callback real después de guardar.
    const notificado = new Promise(resolve => {
      const dejar = plugin.alCambiarAjustes(() => { dejar(); resolve(); });
    });
    cambiar(idioma);
    await notificado;
    assert.equal(rotulo, titulo);
    if (idioma !== 'en') assert.notEqual(descripcion, descripcionAnterior);
    assert.equal(tab.getSettingDefinitions()[0].heading, titulo);
    assert.equal(plugin.guardado.idioma, idioma);
    assert.equal(avisos, 1);
    const recargado = await pluginCon(plugin.guardado);
    assert.equal(recargado.ajustes.idioma, idioma);
    assert.equal(tab.getControlValue('idioma'), idioma);
    baja();
    limpiar();
    await tab.setControlValue('idioma', 'en');
  });
}

test('seguir al sistema o a Obsidian se guarda como preferencia y se resuelve al cargar', async () => {
  for (const [preferencia, sistema, obsidian, titulo] of [
    ['system', ['es-MX', 'en'], 'de', 'Idioma'],
    ['system', ['nl-NL', 'fr-CA'], 'de', 'Langue'],
    ['system', ['zh-TW'], 'de', 'Language'],
    ['obsidian', ['es-ES'], 'de', 'Sprache'],
    ['obsidian', ['es-ES'], 'zh', '语言'],
    ['obsidian', ['es-ES'], 'pt-BR', 'Idioma'],
  ]) {
    Object.assign(entorno, { sistema, obsidian });
    // Cada `cargar` es su propio módulo i18n: la pestaña se lee del mismo que el plugin.
    const modulo = cargar('src/host/ajustes.ts');
    const guardado = {};
    const tab = new modulo.PestanaAjustesLMath({}, {
      ajustes: guardado, guardarAjustes: async () => {}, notificarCambioDeAjustes: () => {},
    });
    tab.update = () => {};
    await tab.setControlValue('idioma', preferencia);
    assert.equal(guardado.idioma, preferencia);
    assert.equal(tab.getSettingDefinitions()[0].heading, titulo, `${preferencia} ${sistema} ${obsidian}`);
    const recargado = await pluginCon({ idioma: preferencia });
    assert.equal(recargado.ajustes.idioma, preferencia);
  }
  Object.assign(entorno, { sistema: ['en-US'], obsidian: 'en' });
});

test('sin preferencia guardada, o con una desconocida, se sigue a Obsidian', async () => {
  for (const disco of [{}, { idioma: 'xx' }]) {
    assert.equal((await pluginCon(disco)).ajustes.idioma, 'obsidian');
  }
});

async function pluginCon(disco) {
  const plugin = new LMath();
  plugin.loadData = async () => disco;
  plugin.saveData = async (datos) => { plugin.guardado = JSON.parse(JSON.stringify(datos)); };
  await plugin.cargarAjustes();
  return plugin;
}

test('la guía de bienvenida solo espera a quien instala LMath por primera vez', async () => {
  assert.equal((await pluginCon(null)).ajustes.bienvenidaVista, false);
  assert.equal((await pluginCon({ idioma: 'es' })).ajustes.bienvenidaVista, true);
  assert.equal((await pluginCon({ bienvenidaVista: true })).ajustes.bienvenidaVista, true);
});

test('las novedades salen una sola vez al actualizar, y nunca a quien estrena LMath', async () => {
  const { hayNovedades, VERSION_NOVEDADES } = cargar('src/host/novedades.ts');
  for (const [vistas, espera] of [['', true], ['2.1.0', true], ['1.9.9', true], [VERSION_NOVEDADES, false], ['99.0.0', false]]) assert.equal(hayNovedades(vistas), espera, vistas);
  const arrancar = async (disco) => {
    const plugin = await pluginCon(disco), abiertas = [];
    plugin.abrirRecorrido = async (cual) => { abiertas.push(cual({ Bienvenida: 'guía', Novedades: 'novedades', Arreglos: 'arreglos' })); };
    if (!plugin.ajustes.bienvenidaVista) await plugin.abrirBienvenida();
    else if (hayNovedades(plugin.ajustes.novedadesVistas)) await plugin.abrirNovedades();
    return { abiertas, disco: plugin.guardado ?? disco };
  };
  for (const [antes, espera] of [[null, ['guía']], [{ idioma: 'es' }, ['novedades']], [{ idioma: 'es', bienvenidaVista: true, novedadesVistas: '2.1.0' }, ['novedades']], [{ idioma: 'es', bienvenidaVista: true, novedadesVistas: '3.0.0' }, ['arreglos']]]) {
    const primera = await arrancar(antes), segunda = await arrancar(primera.disco);
    assert.deepEqual(primera.abiertas, espera);
    assert.deepEqual(segunda.abiertas, []);
  }
});

test('los ajustes tienen un botón que vuelve a abrir la guía y otro las novedades', () => {
  const llamadas = [], pulsar = (item) => item.render({ addButton(dar) { const b = { setButtonText: () => b, onClick: (f) => { f(); return b; } }; dar(b); } });
  const tab = new PestanaAjustesLMath({}, { ajustes: { idioma: 'es' }, alCambiarAjustes: () => () => {}, abrirBienvenida: async (d) => { llamadas.push(['guía', d]); }, abrirNovedades: async (d) => { llamadas.push(['novedades', d]); } });
  tab.getSettingDefinitions()[0].items.slice(1, 3).forEach(pulsar);
  assert.deepEqual(llamadas, [['guía', true], ['novedades', true]]);
});

test('los ejemplos de la guía se escriben en su propio texto y no en una nota', async () => {
  const { abrirTextoEnMemoria, esTextoEnMemoria, escribirSeccion, insertarBloque } = cargar('tests/fixtures/guia.ts');
  const app = { vault: { getAbstractFileByPath() { throw new Error('la guía no toca el vault'); } } };
  let texto = '```_graph\ny = x\n```';
  const cerrar = abrirTextoEnMemoria(':guia', { leer: () => texto, escribir: (nuevo) => { texto = nuevo; } });
  const previa = { cabecera: '_graph', source: 'y = x' }, pedida = { cabecera: '_graph', source: 'y = x\ntangent: 0' };
  const { seccion } = await escribirSeccion(app, ':guia', 0, 'graph', previa, pedida);
  assert.equal(seccion.source, pedida.source);
  assert.equal(texto, '```_graph\ny = x\ntangent: 0\n```');
  assert.equal(await insertarBloque(app, ':guia', 0, 'graph', pedida, { cabecera: '_derivate', source: 'x' }), true);
  assert.match(texto, /```_derivate\nx\n```/);
  cerrar();
  assert.equal(esTextoEnMemoria(':guia'), false);
});

test('un vault anterior conserva ejes numéricos y sus preferencias existentes', async () => {
  const plugin = await pluginCon({ puntosNotables: true, idioma: 'es' });
  assert.equal(plugin.ajustes.unidadEjes, 'numbers');
  assert.equal(plugin.ajustes.puntosNotables, true);
  assert.equal(plugin.ajustes.idioma, 'es');
});

test('la carga migra los dos selectores a una unidad y elimina las claves antiguas', async () => {
  for (const disco of [
    { unidadEjeX: 'pi', unidadEjeY: 'numbers' },
    { unidadEjeX: 'numbers', unidadEjeY: 'pi' },
    { unidadEjeX: 'pi', unidadEjeY: 'pi' },
  ]) {
    const plugin = await pluginCon(disco);
    assert.equal(plugin.ajustes.unidadEjes, 'pi');
    assert.equal(plugin.guardado.unidadEjes, 'pi');
    assert.equal('unidadEjeX' in plugin.guardado, false);
    assert.equal('unidadEjeY' in plugin.guardado, false);
  }
  const explicito = await pluginCon({ unidadEjes: 'numbers', unidadEjeX: 'pi' });
  assert.equal(explicito.ajustes.unidadEjes, 'numbers');
  const invalido = await pluginCon({ unidadEjes: 'degrees' });
  assert.equal(invalido.ajustes.unidadEjes, 'numbers');
});

test('un único selector guarda, notifica y sobrevive a recargar', async () => {
  const plugin = await pluginCon({});
  const tab = new PestanaAjustesLMath({}, plugin);
  let avisos = 0;
  const baja = plugin.alCambiarAjustes(() => avisos++);
  const controles = tab.getSettingDefinitions().flatMap((g) => g.items ?? []).map((i) => i.control);
  const ejes = controles.filter((c) => c?.key?.startsWith('unidadEje'));
  assert.equal(ejes.length, 1);
  assert.equal(ejes[0].key, 'unidadEjes');
  assert.equal(ejes[0].type, 'dropdown');
  assert.deepEqual(Object.keys(ejes[0].options).sort(), ['auto', 'both', 'numbers', 'pi']);
  await tab.setControlValue('unidadEjes', 'pi');
  assert.equal(tab.getControlValue('unidadEjes'), 'pi');
  assert.equal(plugin.guardado.unidadEjes, 'pi');
  assert.equal(avisos, 1);
  const recargado = await pluginCon(plugin.guardado);
  assert.equal(recargado.ajustes.unidadEjes, 'pi');
  await tab.setControlValue('unidadEjes', 'numbers');
  assert.equal(plugin.guardado.unidadEjes, 'numbers');
  baja();
  await tab.setControlValue('unidadEjes', 'invalido');
  assert.equal(plugin.ajustes.unidadEjes, 'numbers');
  assert.equal(avisos, 2);
});

test('Auto y el bloqueo de límites se guardan, notifican y recuperan', async () => {
  const plugin = await pluginCon({});
  assert.equal(plugin.ajustes.bloquearLimites, true, 'bloqueo activo por defecto');
  const tab = new PestanaAjustesLMath({}, plugin);
  let avisos = 0;
  const baja = plugin.alCambiarAjustes(() => avisos++);
  const controles = tab.getSettingDefinitions().flatMap((g) => g.items ?? []).map((i) => i.control);
  const bloqueo = controles.filter((c) => c?.key === 'bloquearLimites');
  assert.equal(bloqueo.length, 1);
  assert.equal(bloqueo[0].type, 'toggle');
  await tab.setControlValue('unidadEjes', 'auto');
  await tab.setControlValue('bloquearLimites', false);
  assert.equal(plugin.guardado.unidadEjes, 'auto');
  assert.equal(plugin.guardado.bloquearLimites, false);
  assert.equal(avisos, 2);
  const recargado = await pluginCon(plugin.guardado);
  assert.equal(recargado.ajustes.unidadEjes, 'auto');
  assert.equal(recargado.ajustes.bloquearLimites, false);
  baja();
});

test('Ambos se guarda, notifica y se recupera sin migrarlo a números', async () => {
  const plugin = await pluginCon({ unidadEjes: 'pi' });
  const tab = new PestanaAjustesLMath({}, plugin);
  let avisos = 0;
  const baja = plugin.alCambiarAjustes(() => avisos++);
  await tab.setControlValue('unidadEjes', 'both');
  assert.equal(tab.getControlValue('unidadEjes'), 'both');
  assert.equal(plugin.guardado.unidadEjes, 'both');
  assert.equal(avisos, 1);
  const recargado = await pluginCon(plugin.guardado);
  assert.equal(recargado.ajustes.unidadEjes, 'both');
  baja();
});

test('la fuente se guarda, enseña el campo solo para «otra» y agrupa los avisos al teclear', async () => {
  const pendientes = [];
  const modulo = cargar('src/host/ajustes.ts', {
    window: {
      setTimeout: (fn) => pendientes.push(fn),
      clearTimeout: (id) => { if (id) pendientes[id - 1] = null; },
    },
  });
  const plugin = await pluginCon({});
  assert.equal(plugin.ajustes.fuente, 'fluvent');
  const tab = new modulo.PestanaAjustesLMath({}, plugin);
  let redibujos = 0;
  let avisos = 0;
  tab.update = () => redibujos++;
  const baja = plugin.alCambiarAjustes(() => avisos++);
  const filas = () => tab.getSettingDefinitions().flatMap((g) => g.items ?? []);
  const fila = (clave) => filas().find((i) => i.control?.key === clave);
  assert.deepEqual(Object.keys(fila('fuente').control.options), ['fluvent', 'interface', 'text', 'monospace', 'custom']);
  assert.equal(fila('fuentePersonalizada').visible(), false);

  await tab.setControlValue('fuente', 'custom');
  assert.equal(plugin.guardado.fuente, 'custom');
  assert.equal(fila('fuentePersonalizada').visible(), true);
  assert.equal(redibujos, 1);
  assert.equal(avisos, 1);

  for (const texto of ['G', 'Geo', 'Georgia']) await tab.setControlValue('fuentePersonalizada', texto);
  assert.equal(plugin.guardado.fuentePersonalizada, 'Georgia');
  assert.equal(avisos, 1, 'los bloques no se redibujan a cada tecla');
  pendientes.filter(Boolean).forEach((fn) => fn());
  assert.equal(avisos, 2);

  const recargado = await pluginCon(plugin.guardado);
  assert.equal(recargado.ajustes.fuente, 'custom');
  assert.equal(recargado.ajustes.fuentePersonalizada, 'Georgia');
  assert.equal((await pluginCon({ fuente: 'comic' })).ajustes.fuente, 'fluvent');
  baja();
});

test('cada opción pide su familia y la de fábrica no escribe nada', () => {
  const { aplicarFuente } = cargar('src/host/ui/fuenteElegida.ts');
  const aplicada = (fuente, fuentePersonalizada = '') => {
    let familia = 'la anterior';
    aplicarFuente({
      setCssProps: (p) => { familia = p['--lmath-fuente-elegida'] || null; },
    }, { fuente, fuentePersonalizada });
    return familia;
  };
  assert.equal(aplicada('fluvent'), null);
  assert.equal(aplicada('interface'), 'var(--font-interface)');
  assert.equal(aplicada('text'), 'var(--font-text)');
  assert.equal(aplicada('monospace'), 'var(--font-monospace)');
  assert.equal(aplicada('custom', '  Fira Sans '), '"Fira Sans", var(--font-interface)');
  assert.equal(aplicada('custom', 'A";}{<>,\'\\'), '"A", var(--font-interface)');
  assert.equal(aplicada('custom', '   '), null);
});
