// Reproducible reference inputs. Expected values follow the stated identities;
// this file neither imports the implementation nor obtains expected outputs from it.
const fs = require('node:fs');
const path = require('node:path');
const casos = [];
const agregar = (operacion, k, datos, prueba, ruta = 'opt-in') => casos.push({ id: `${operacion}-${String(k).padStart(3, '0')}`, operacion, ruta, ...datos, prueba });
for (let k = 1; k <= 35; k++) {
  const m = k % 3 + 1, n = k % 9 + 1;
  agregar('factorizar', k, { entrada: `(x^2-${k * k})^${m}`, raices: [-k, k], multiplicidad: m }, 'difference-of-squares-and-multiplicity');
  agregar('derivar', k, { entrada: `(x+${k})^${n}`, esperada: n === 1 ? '1' : `${n}*(x+${k})^${n - 1}` }, 'integer-power-chain-rule');
  const primitivas = [ [`${k}/(x^2+1)`, `${k}*atan(x)`], [`${k}*x*exp(x)`, `${k}*(x-1)*exp(x)`],
    [`${k}*log(x,e)`, `${k}*x*(log(x,e)-1)`], [`${k}*sin(x)^2`, `${k}*(x/2-sin(2*x)/4)`] ];
  agregar('integrar', k, { entrada: primitivas[k % 4][0], esperada: primitivas[k % 4][1], intervalo: [2, 3] }, 'elementary-primitive-identities', 'production');
  const limites = [ { entrada: `(x^2-${k * k})/(x-${k})`, punto: k, esperada: String(2 * k) },
    { entrada: `1/(x-${k})^2`, punto: k, esperada: '+infinity' }, { entrada: `1/(x-${k})`, punto: k, esperada: 'does-not-exist' },
    { entrada: `(${k}*x^2+1)/(2*x^2+3)`, punto: '+infinity', esperada: `${k}/2` } ];
  agregar('limite', k, limites[k % 4], 'local-leading-order-and-parity');
  agregar('lineal', k, { matriz: [[1, k, 0], [0, 1, 1], [0, 0, 1]], independientes: [k + k * (k + 1), k + 2, 1], esperada: [k, k + 1, 1] }, 'triangular-unit-diagonal-and-substitution');
  const polo = k % 3;
  agregar('serie', k, { entrada: polo ? `${k}/(x^${polo}*(1-x))` : `${k}/(1-x)`, centro: 0, orden: 6, inicio: -polo, coeficientes: Array(6 + polo).fill(k) }, 'geometric-series-times-Laurent-monomial');
  agregar('raices', k, { entrada: `x^2-${k * k}`, esperada: [-k, k] }, 'difference-of-squares-real-root-completeness');
}
agregar('gap-integral', 1, { entrada: 'sin(x^2)', objetivo: 'Fresnel S after an exact change of scale', puntoEntrada: 'integrarExpr' }, 'non-elementary-special-function-primitive', 'gap');
agregar('gap-derivada', 1, { entrada: 'gamma(x)', objetivo: 'gamma(x)*digamma(x) away from poles', puntoEntrada: 'derivarGeneral' }, 'gamma-logarithmic-derivative', 'gap');
agregar('limite-elemental', 1, { entrada: 'sin(x)/x', esperada: '1', puntoEntrada: 'limiteElemental' }, 'sine-standard-limit-with-independent-series-certificate');
agregar('agujero-integral', 1, { entrada: '(x^2-1)/(x-1)', exclusion: 'x=1' }, 'original-domain-survives-cancellation');
agregar('frontera-derivada', 1, { entrada: 'abs(x)', condicion: 'x!=0' }, 'ordinary-derivative-on-open-sign-components');
const corpus = { version: 1, descripcion: '250 cases reviewed by explicit algebraic identities; existing golden fixtures are preserved.',
  reglas: {
    'difference-of-squares-and-multiplicity': 'x^2-k^2=(x-k)(x+k); k>=1 makes the two rational roots distinct.',
    'integer-power-chain-rule': 'd(x+k)^n/dx=n(x+k)^(n-1), with n a positive integer and the n=1 endpoint handled directly.',
    'elementary-primitive-identities': 'Differentiate atan(x), (x-1)exp(x), x(log(x,e)-1) and x/2-sin(2x)/4; log intervals are strictly positive.',
    'local-leading-order-and-parity': 'Cancel x-k for the removable limit; odd inverse powers have opposite sides, even inverse squares are positive; equal degrees give the ratio of leading coefficients.',
    'triangular-unit-diagonal-and-substitution': 'An upper triangular matrix with all diagonal entries 1 has determinant 1; substitution yields the supplied right-hand side.',
    'geometric-series-times-Laurent-monomial': '1/(1-x)=sum x^j for |x|<1; multiplying by k*x^(-m) shifts each exponent by -m.',
    'difference-of-squares-real-root-completeness': 'A quadratic has at most two real roots; +k and -k are distinct and satisfy the equation.',
    'non-elementary-special-function-primitive': 'Fresnel S(t)=integral_0^t sin(pi*u^2/2)du gives the scaled primitive; an unsupported observation is a gap, not a permanent requirement.',
    'gamma-logarithmic-derivative': 'Digamma is the logarithmic derivative of Gamma; a symbolic rule needs pole/domain support.',
    'sine-standard-limit-with-independent-series-certificate': 'sin(x)=x+O(x^3); division by x on the punctured real neighborhood gives 1+O(x^2), hence the bilateral limit 1.',
    'original-domain-survives-cancellation': 'Cancelling x-1 preserves equality off 1 and must retain that excluded point.',
    'ordinary-derivative-on-open-sign-components': 'abs(x) has derivatives -1 and +1 on the two open half-lines and no ordinary derivative at zero.' }, casos };
if (casos.length !== 250) throw new Error('Unexpected corpus size.');
const destino = path.resolve(__dirname, '../tests/referencia/cas-expansion-v1.json');
fs.writeFileSync(destino, JSON.stringify(corpus, null, 2) + '\n'); console.log(destino);
