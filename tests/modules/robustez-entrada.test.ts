import { assert, aprox, describe, igual, test } from '../runner';
import { normalizarEntrada, comandosNoSoportados } from '../../src/algebra/parser';
import { insertarProductoImplicito } from '../../src/engine/parsing/productoImplicito';
import { compilarCampo, compilarExpresion, compilarFuncion } from '../../src/algebra/evaluador';
import { simplificarEcuaciones, simplificarEnIntervalo } from '../../src/algebra/simplificar';
import { mismaFuncion } from '../../src/math/dominio';

const norm = (s: string): string => insertarProductoImplicito(normalizarEntrada(s));
const valor = (s: string, scope: Record<string, number> = {}): unknown => compilarExpresion(norm(s))(scope);

describe('Robustez de entrada: espacios y grupos LaTeX', () => {
  for (const command of ['frac', 'dfrac', 'tfrac']) for (const gap of [' ', '\t', '\n']) {
    test(`${command}: espacios entre comando, numerador y denominador`, () => {
      const source = `\\${command}${gap}{x^2+1}${gap}{2}`;
      igual(comandosNoSoportados(source).length, 0);
      aprox(valor(source, { x: 3 }) as number, 5, 1e-12);
    });
  }
  test('fracciones y raíces anidadas conservan precedencia y dominio', () => {
    const source = String.raw`\dfrac {\sqrt [3] {x}} {1+\tfrac {x} {2}}`;
    aprox(valor(source, { x: -8 }) as number, 2 / 3, 1e-12);
    assert(!Number.isFinite(valor(source, { x: -2 })), 'el cero del divisor sigue excluido');
  });
  test('raíces con espacios conservan índice impar y raíz cuadrada', () => {
    igual(valor(String.raw`\sqrt [3] {-8}`), -2);
    igual(valor(String.raw`\sqrt {9}`), 3);
    assert(!Number.isFinite(valor(String.raw`\sqrt [2] {-8}`)), 'raíz par negativa no real');
  });
  test('envoltorios con espacios y funciones con llaves anidadas', () => {
    aprox(valor(String.raw`\operatorname {sin}(x)`, { x: .7 }) as number, Math.sin(.7), 1e-12);
    aprox(valor('sin{sin{x}}', { x: .7 }) as number, Math.sin(Math.sin(.7)), 1e-12);
    aprox(valor(String.raw`\ln {\ln {x}}`, { x: Math.E ** 2 }) as number, Math.log(2), 1e-12);
  });
  test('barras y llamadas atraviesan tabulaciones sin convertirlas en productos', () => {
    igual(valor('|\tx\t|', { x: -4 }), 4);
    igual(valor('atan2\t(1,1)'), Math.PI / 4);
  });
  test('los comandos incompletos conservan su error y no inventan una fracción', () => {
    for (const source of [String.raw`\frac {x}`, String.raw`\frac {x}{`, String.raw`\sqrt [3 {x}`]) {
      let v: unknown;
      try { v = valor(source, { x: 2 }); } catch { v = NaN; }
      assert(!Number.isFinite(v), source);
    }
  });
});

describe('Robustez trigonométrica: misma convención con espacios y anidamiento', () => {
  for (const literal of ['30', '3e1', '3E+1', '30.', '(30)', '.5', '0.5', '5e-1']) {
    test(`el literal ${literal} conserva los grados`, () => {
      const source = `sin \t(${literal})`;
      const n = normalizarEntrada(source);
      const number = Number(literal.replace(/[()]/g, ''));
      aprox(valor(source) as number, Math.sin(number * Math.PI / 180), 1e-12);
      igual(normalizarEntrada(n), n, 'no convierte dos veces');
    });
  }
  test('una llamada interna numérica usa grados; la composición externa usa radianes', () => {
    for (const fn of ['sin', 'cos', 'tan'] as const) {
      const source = `${fn}(${fn}(30))`;
      const inner = Math[fn](Math.PI / 6);
      aprox(valor(source) as number, Math[fn](inner), 1e-12, source);
      const n = normalizarEntrada(source);
      igual(normalizarEntrada(n), n, 'normalización idempotente');
    }
  });
  test('los signos alrededor de un literal agrupado conservan los grados', () => {
    for (const [literal, number] of [['-(30)', -30], ['-(-30)', 30], ['+(30)', 30],
      ['(45/2)', 22.5], ['-(45/2)', -22.5]] as const)
      aprox(valor(`sin(${literal})`) as number, Math.sin(number * Math.PI / 180), 1e-12);
  });
  test('las expresiones con variables/pi y las hiperbólicas conservan radianes', () => {
    aprox(valor('sin (x)', { x: .5 }) as number, Math.sin(.5), 1e-12);
    aprox(valor('sin (pi/6)') as number, .5, 1e-12);
    aprox(valor('sinh (30)') as number, Math.sinh(30), .01);
    aprox(valor('asin (.5)') as number, Math.PI / 6, 1e-12);
    aprox(valor('sin(30+60)') as number, Math.sin(90), 1e-12, 'no infiere grados de aritmética');
  });
});

describe('Robustez numérica: resto decimal en las tres rutas', () => {
  test('múltiplos desplazados y sus vecinos coinciden salvo el redondeo en el salto', () => {
    // En un múltiplo exacto, `0` y `divisor` son el mismo resto a un redondeo de distancia.
    const coincide = (v: number, w: number, d: number, m: string): void => {
      const lejos = Math.abs(v - w);
      assert(Math.min(lejos, d === 0 ? lejos : Math.abs(lejos - Math.abs(d))) < 1e-13, `${m}: ${v} y ${w}`);
    };
    for (const divisor of [.1, -.1, .3, -.3, 1, -1, 0]) {
      const expr = `(x-42) mod (${divisor})`;
      const reference = compilarExpresion(expr), fast = compilarFuncion(expr, 'x');
      const field = compilarCampo(`(x-y) mod (${divisor})`);
      for (const offset of [-5, -3, -1, 0, 1, 3, 5]) for (const epsilon of [-1e-10, 0, 1e-10]) {
        const x = 42 + offset * .1 + epsilon;
        const expected = reference({ x }) as number;
        coincide(fast(x) as number, expected, divisor, `${expr} @ ${x}`);
        coincide(field(x, 42) as number, expected, divisor, `campo ${expr} @ ${x}`);
        coincide(compilarFuncion(`mod(x-42,${divisor})`, 'x')(x) as number, expected, divisor, 'función y operador');
      }
    }
  });
});

describe('Robustez de simplificación: las muestras no autorizan perder exclusiones', () => {
  for (const [source, scope] of [
    ['tan(x)-tan(x)', { x: Math.PI / 2 }],
    ['0*tan(x)', { x: Math.PI / 2 }],
    ['0*sec(x)', { x: Math.PI / 2 }],
    ['0*csc(x-0.123)', { x: .123 }],
    ['cot(x-0.123)-cot(x-0.123)', { x: .123 }],
  ] as Array<[string, Record<string, number>]>) {
    test(source, () => {
      const output = simplificarEcuaciones([source])[0];
      assert(!Number.isFinite(valor(source, scope)), 'contraejemplo fuera del dominio');
      assert(!Number.isFinite(valor(output, scope)), `no rellena el agujero: ${output}`);
      igual(simplificarEcuaciones([output])[0], output, 'resultado idempotente');
    });
  }
  // El simplificador del panel todavía pierde estos agujeros (docs/KNOWN-LIMITATIONS.md); la función dibujada no.
  for (const [source, scope] of [
    ['sin(x-0.123)^2/sin(x-0.123)^2', { x: .123 }],
    ['(sin(x)-1)/(sin(x)-1)', { x: Math.PI / 2 }],
    ['(cos(x-0.123)-1)/(cos(x-0.123)-1)', { x: .123 }],
    ['abs(sin(x-0.123))/abs(sin(x-0.123))', { x: .123 }],
    ['(exp(x)-exp(40))/(exp(x)-exp(40))', { x: 40 }],
    ['(sin(x+y)-1)/(sin(x+y)-1)', { x: Math.PI / 2, y: 0 }],
    ['0*gamma(x)', { x: -1 }],
    ['gamma(x)-gamma(x)', { x: -1 }],
    ['0*nthRoot((x-42)^2,x-42)', { x: 42 }],
    ['0*(abs(x-42)^(x-42))', { x: 42 }],
    ['0*(abs(x-42)^(-pi))', { x: 42 }],
    ['0*pow(abs(x-42),-2)', { x: 42 }],
    ['0*log(abs(x-0.123))', { x: .123 }],
  ] as Array<[string, Record<string, number>]>)
    test(`${source}: la función evaluada conserva el agujero`, () => assert(!Number.isFinite(valor(source, scope)), source));
  test('admite restricciones equivalentes', () => {
    assert(mismaFuncion('tan(-x)', '-tan(x)'), 'misma familia de polos');
  });
  test('las transformaciones seguras y los intervalos escritos siguen simplificando', () => {
    igual(simplificarEcuaciones(['sqrt(x^2)'])[0], 'abs(x)');
    igual(simplificarEcuaciones(['sin(x)^2+cos(x)^2'])[0], '1');
    igual(simplificarEcuaciones(['ln(e^x)'])[0], 'x');
    igual(valor(simplificarEcuaciones(['pow(x,0)'])[0], { x: 0 }), 1, 'pow mantiene su contrato');
    const segura = simplificarEcuaciones(['(x^2+1)/(x^2+1)'])[0];
    for (const x of [-40, 0, 40]) igual(valor(segura, { x }), 1, 'denominador estrictamente positivo');
    assert(mismaFuncion('x/x', '1', { variable: 'x', min: 1, max: 2 }), 'equivalencia en intervalo');
    assert(mismaFuncion('t/t', '1', { variable: 't', min: 1, max: 2 }), 'misma regla para otra variable');
    igual(valor(simplificarEnIntervalo('x/x', { variable: 'x', min: 1, max: 2 }), { x: 1.5 }), 1);
    assert(!Number.isFinite(valor(simplificarEcuaciones(['x/x'])[0], { x: 0 })), 'global conserva el agujero');
  });
});
