"""Independent exact-point and high-precision checks of declared real branches.

This is a proposed-result checker, not an input-only expected-value generator.
It does not import LMath. Original AST evaluation preserves domain failures.
"""
import json
import sys
import sympy as s
from verificarIdentidadesElementales import expression, sample_value


def check(c):
    x = s.Symbol('x', real=True)
    exactos, aproximados, fallos = 0, 0, []
    for point in c['muestras']:
        p = expression(point, x, s.Integer(0))
        u, v = sample_value(c['original'], x, p), sample_value(c['resultado'], x, p)
        if (u is None) != (v is None):
            fallos.append({'x': str(p), 'tipo': 'dominio'})
        elif u is None:
            exactos += 1
        else:
            d = s.simplify(u - v)
            if d == 0:
                exactos += 1
            elif abs(s.N(d, 120)) > s.Rational(1, 10**100):
                fallos.append({'x': str(p), 'tipo': 'valor'})
            else:
                aproximados += 1
    return {'puntosExactos': exactos, 'puntos120Digitos': aproximados, 'contraejemplos': fallos}


if __name__ == '__main__':
    assert s.__version__ == '1.14.0'
    datos = json.load(sys.stdin)
    pi = s.N(s.pi, 400)
    intervalos = []
    for v in datos['pi']:
        lo, hi = map(s.Rational, (v['inferior'], v['superior']))
        intervalos.append(bool(s.N(lo, 400) < pi < s.N(hi, 400) and hi - lo <= s.Rational(1, 2**v['bits'])))
    print(json.dumps({'sympy': s.__version__, 'pi': intervalos, 'resultados': [check(c) for c in datos['casos']]}))
