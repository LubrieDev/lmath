import { describe, test, assert, igual, aprox } from '../runner';
import { analizarDecimal, radicalDecimalViable } from '../../src/algebra/potenciaRacional';
import { exprALatex, simplificarEcuaciones, normalizarEntrada, compilarFuncion, compilarExpresion } from '../../src/CAS/api-legado';
import { insertarProductoImplicito } from '../../src/engine/parsing/productoImplicito';

const preparar = (s: string) => insertarProductoImplicito(normalizarEntrada(s));
const casos = [
  ['0.5', String.raw`\sqrt{x}`],
  ['0.25', String.raw`\sqrt[4]{x}`],
  ['0.75', String.raw`\sqrt[4]{x^{3}}`],
  ['0.625', String.raw`\sqrt[8]{x^{5}}`],
  ['0.333', 'x^{0.333}'],
  ['0.555', 'x^{0.555}'],
  ['0.98', 'x^{0.98}'],
  ['0.1234', 'x^{0.1234}'],
  ['1.125', String.raw`x\sqrt[8]{x}`],
  ['-0.75', String.raw`\frac{1}{\sqrt[4]{x^{3}}}`],
  ['6.25e-1', String.raw`\sqrt[8]{x^{5}}`],
  ['0.5000', String.raw`\sqrt{x}`],
  ['-1.125', String.raw`\frac{1}{x\sqrt[8]{x}}`],
] as const;

describe('Exponentes decimales: exactitud, legibilidad y dominio', () => {
  test('cuenta cifras y reduce por MCD sin aproximar periódicos', () => {
    for (const [s,cifras,n,d] of [
      ['0.555',3,111n,200n], ['0.625',3,5n,8n], ['0.98',2,49n,50n],
      ['0.333',3,333n,1000n], ['0.1234',4,617n,5000n],
      ['0.5000',4,1n,2n], ['6.25e-1',3,5n,8n], ['-0.75',2,-3n,4n],
    ] as const) {
      const r=analizarDecimal(s);
      assert(r!==null,s);
      igual(r!.cifras,cifras,s); igual(r!.fraccion.n,n,s); igual(r!.fraccion.d,d,s);
    }
    igual(analizarDecimal('pi'),null); igual(analizarDecimal('1/3'),null);
  });
  for (const [exponente,latex] of casos) test(`x^(${exponente}): forma y equivalencia en las dos rutas`, () => {
    const source=`x^(${exponente})`, sencilla=simplificarEcuaciones([source])[0];
    igual(exprALatex(source),latex,source);
    igual(exprALatex(sencilla),latex,sencilla);
    igual(exprALatex(source,true),latex,'presentación exacta');
    igual(simplificarEcuaciones([sencilla])[0],sencilla,'idempotencia');
    for (const forma of [source,sencilla,latex]) {
      const norm=preparar(forma), nativa=compilarFuncion(norm,'x'), general=compilarExpresion(norm);
      for (const x of [-16,-1,0,0.001,0.125,1,2,16]) {
        const esperado=Math.pow(x,Number(exponente));
        for (const valor of [nativa(x),general({x})]) {
          if (Number.isFinite(esperado)) aprox(Number(valor),esperado,1e-10*(1+Math.abs(esperado)),`${forma}, x=${x}`);
          else assert(!Number.isFinite(valor),`${forma} amplía el dominio en ${x}`);
        }
      }
    }
  });
  test('un índice pequeño no basta: numerador y duplicación de la base cuentan', () => {
    for (const [s,base,viable] of [
      ['0.625','x',true], ['0.875','x',false], ['1.125','x',true],
      ['1.125','x + sin(x) + cos(x)',false], ['0.2','x',false],
    ] as const) igual(radicalDecimalViable(analizarDecimal(s)!.fraccion,base,s),viable,s);
    for (const source of ['x^0.875','x^-0.98','x^0.2','x^0.0625','x^0.3333333333333333','2^0.875','(x+sin(x)+cos(x))^1.125']) {
      const sencilla=simplificarEcuaciones([source])[0];
      assert(!exprALatex(source).includes('sqrt') && !exprALatex(sencilla).includes('sqrt'),sencilla);
      assert(/\d\.\d/.test(sencilla),sencilla);
    }
  });
  test('las fracciones escritas conservan las ramas negativas y no se vuelven decimales', () => {
    for (const source of ['x^(1/3)','x^(2/3)','x^(-1/3)','x^(5/64)','x^(7/8)']) {
      const sencilla=simplificarEcuaciones([source])[0];
      assert(!/\d\.\d/.test(exprALatex(sencilla)),sencilla);
      const original=compilarFuncion(preparar(source),'x'), final=compilarFuncion(preparar(exprALatex(sencilla)),'x');
      for (const x of [-8,-1,0,1,8]) {
        const v=Number(original(x)), w=Number(final(x));
        if (Number.isFinite(v)) aprox(w,v,1e-10,source); else assert(!Number.isFinite(w),source);
      }
    }
    igual(exprALatex('x^(6/4)'),String.raw`x\sqrt{x}`);
  });
  test('la reducción existente extrae factores perfectos y agrupa la base', () => {
    igual(exprALatex(simplificarEcuaciones(['(4*x)^0.5'])[0]),String.raw`2\sqrt{x}`);
    igual(exprALatex('(x+1)^0.75'),String.raw`\sqrt[4]{{\left( x+1\right)}^{3}}`);
    igual(simplificarEcuaciones(['256^0.875'])[0],'128');
  });
});
