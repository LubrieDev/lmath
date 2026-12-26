// Verifica el contrato en el fuente, antes de que esbuild transforme las interpolaciones.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function contrato(idioma) {
  const archivo = path.join(__dirname, '..', 'src', 'i18n', `${idioma}.ts`);
  const fuente = ts.createSourceFile(archivo, readFileSync(archivo, 'utf8'), ts.ScriptTarget.Latest, true);
  const funciones = {};
  function visitar(nodo, ruta = []) {
    if (ts.isVariableDeclaration(nodo) && nodo.initializer && ts.isArrowFunction(nodo.initializer)) {
      visitar(nodo.initializer.body, ruta);
    } else if (ts.isPropertyAssignment(nodo)) {
      visitar(nodo.initializer, [...ruta, nodo.name.text]);
    } else if (ts.isArrowFunction(nodo)) {
      const placeholders = [];
      function interpolaciones(parte) {
        if (ts.isTemplateSpan(parte)) placeholders.push(parte.expression.getText(fuente));
        ts.forEachChild(parte, interpolaciones);
      }
      interpolaciones(nodo.body);
      funciones[ruta.join('.')] = {
        parametros: nodo.parameters.map(p => p.name.getText(fuente)),
        placeholders: placeholders.sort(),
      };
    } else {
      ts.forEachChild(nodo, hijo => visitar(hijo, ruta));
    }
  }
  visitar(fuente);
  return funciones;
}

const base = contrato('en');
for (const idioma of ['es', 'pt', 'de', 'zh-CN', 'hi', 'ru', 'id', 'ja', 'ko', 'fr', 'ar', 'it', 'tr']) {
  test(`${idioma}: parámetros y expresiones de interpolación coinciden con el catálogo base`, () => {
    const traducido = contrato(idioma);
    assert.ok(Object.keys(base).length > 50, 'La extracción debe encontrar funciones');
    assert.deepEqual(Object.keys(traducido).sort(), Object.keys(base).sort());
    for (const ruta of Object.keys(base)) {
      assert.deepEqual(traducido[ruta], base[ruta], `${idioma}.${ruta}`);
    }
  });
}

// Un archivo copiado y renombrado (por ejemplo, `ko.ts` exportando `JA`) compila, pero rompe
// el registro en silencio. Se comprueba el nombre del archivo contra sus exportaciones.
const SIMBOLOS = {
  en: 'EN', es: 'ES', pt: 'PT', de: 'DE', 'zh-CN': 'ZH_CN', hi: 'HI', ru: 'RU', id: 'ID',
  ja: 'JA', ko: 'KO', fr: 'FR', ar: 'AR', it: 'IT', tr: 'TR',
};
for (const [idioma, simbolo] of Object.entries(SIMBOLOS)) {
  test(`${idioma}: el archivo exporta su propio recurso y su mapa de velo`, () => {
    const archivo = path.join(__dirname, '..', 'src', 'i18n', `${idioma}.ts`);
    const fuente = ts.createSourceFile(archivo, readFileSync(archivo, 'utf8'), ts.ScriptTarget.Latest, true);
    const exportados = [];
    fuente.forEachChild((nodo) => {
      if (!ts.isVariableStatement(nodo)) return;
      const esExport = nodo.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
      if (!esExport) return;
      for (const declaracion of nodo.declarationList.declarations) {
        if (ts.isIdentifier(declaracion.name)) exportados.push(declaracion.name.text);
      }
    });
    const esperados = idioma === 'es' ? [simbolo] : [simbolo, `VELO_NUCLEO_${simbolo}`];
    assert.deepEqual(exportados.sort(), esperados.sort(), `${idioma}.ts`);
  });
}
