"""Independent numerical and symbolic checks for principal REAL inverses."""
import json
import sys
from fractions import Fraction
import mpmath as mp
import sympy as sp
from verificarEvaluacionCompleja import evaluate, rational

def frac(q):
    return Fraction(int(q['n']), int(q['d']))

def symbolic(e, x):
    k = e['clase']
    if k == 'literal':
        q = e['numero']['valor']
        return sp.Rational(int(q['n']), int(q['d']))
    if k == 'simbolo':
        assert e['nombre'] == 'x'
        return x
    if k == 'constante':
        return {'e': sp.E, 'pi': sp.pi}[e['nombre']]
    if k == 'suma':
        return sp.Add(*(symbolic(t, x) for t in e['sumandos']))
    if k == 'producto':
        return sp.Mul(*(symbolic(t, x) for t in e['factores']))
    if k == 'potencia':
        return symbolic(e['base'], x) ** symbolic(e['exponente'], x)
    assert k == 'aplicacion'
    f, args = e['funcion'], [symbolic(t, x) for t in e['args']]
    if f == 'log':
        return sp.log(args[0]) / sp.log(args[1])
    if f == 'abs':
        return sp.Abs(args[0])
    return getattr(sp, f)(*args)

def main(data):
    for c in data['casos']:
        p, v = c['peticion'], c['valor']
        lo, hi = frac(v['inferior']), frac(v['superior'])
        minimum = lo if lo > 0 else -hi if hi < 0 else Fraction(0)
        assert lo <= hi
        assert lo == hi or ('bitsAbsolutos' in p and hi-lo <= Fraction(1, 2**p['bitsAbsolutos'])) or (
            'bitsRelativos' in p and hi-lo <= minimum * Fraction(1, 2**p['bitsRelativos']))
        values = []
        for bits in (4352, 4608):
            with mp.workprec(bits):
                bindings = {b['simbolo']: b['valor'] for b in p.get('sustituciones', [])}
                ref = evaluate(p['expresion'], bindings)
                assert mp.im(ref) == 0 and mp.isfinite(ref), c['fuente']
                if lo == hi:
                    assert abs(ref-rational(v['inferior'])) < mp.power(2, -2000)
                else:
                    assert rational(v['inferior']) <= ref <= rational(v['superior']), c['fuente']
                values.append(ref)
        with mp.workprec(4608):
            assert abs(values[0]-values[1]) < mp.power(2, -2000)
    binary_checks = 0
    for c in data['nativos']:
        f, q = c['funcion'], c['x']
        x = frac(q) if q else None
        domain = x is not None and (abs(x) > 1 if f == 'acoth' else 0 < x <= 1 if f == 'asech' else x != 0)
        for v in c['valores']:
            if not domain:
                assert v['nan'] and v['q'] is None, c
                continue
            assert not v['nan'] and v['q'] is not None, c
            refs = []
            for bits in (4352, 4608):
                with mp.workprec(bits):
                    ref = getattr(mp, f)(rational(q))
                    actual = rational(v['q'])
                    tolerance = 16 * mp.power(2, -52) * abs(ref) + 2 * mp.power(2, -1074)
                    assert abs(actual-ref) <= tolerance, (f, c['entrada'], actual, ref)
                    if ref == 0:
                        assert actual == 0
                    refs.append(ref)
            with mp.workprec(4608):
                assert abs(refs[0]-refs[1]) < mp.power(2, -2000)
            binary_checks += 1
    x, t = sp.Symbol('x', real=True), sp.Symbol('t', positive=True)
    identities = 0
    for c in data['simbolicos']:
        f = c['funcion']
        # Rational parametrization exhausts (0,1) and keeps radicals exact.
        components = [1+t, -1-t] if f == 'acoth' else [t, -t] if f == 'acsch' else [t*(t+2)/(t*t+2*t+2)]
        F, d, fx = symbolic(c['primitiva'], x), symbolic(c['derivada'], x), getattr(sp, f)(x)
        for u in components:
            for delta in (sp.diff(fx, x)-d, sp.diff(F, x)-fx):
                exact = sp.simplify(delta.subs(x, u))
                assert exact == 0, (f, u, exact)
                identities += 1
    return {'estado': 'PASS', 'mpmath': mp.__version__, 'sympy': sp.__version__, 'referenceBits': [4352, 4608],
            'casosCertificados': len(data['casos']), 'entradasBinary64': len(data['nativos']),
            'comparacionesBinary64Validas': binary_checks, 'identidadesSimbolicas': identities}

if __name__ == '__main__':
    print(json.dumps(main(json.load(sys.stdin))))
