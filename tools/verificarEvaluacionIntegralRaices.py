"""Independent exact root replay and direct integration, plus complex range samples.

Fraction proves disk claims and final widths. mpmath at two higher precisions
compares the ORIGINAL rational integrand, without evaluating the offered sum.
Finite samples supplement kernel range proofs; they do not prove a whole range.
"""
import json
import sys
from fractions import Fraction as F
import sympy as sp
import mpmath as mp
from verificarRaicesComplejas import run as roots, q, ast, x
from verificarEvaluacionCompleja import evaluate


def m(q0):
    return mp.mpf(q0.numerator)/q0.denominator


def endpoint(a):
    return sp.Rational(q(a['valor'])) if a['tipo'] == 'finito' else a['signo']*sp.oo


def integral(c):
    p, v = c['peticion'], c['valor']
    request = p['integral']
    f = sp.cancel(ast(request['expresion']))
    n, d = [sp.Poly(a, x) for a in sp.fraction(f)]
    a, b = endpoint(request['inferior']), endpoint(request['superior'])
    lo, hi = min(a, b), max(a, b)
    poles = d.count_roots(lo, hi) if d.degree() else 0
    divergent = bool(poles or (lo == -sp.oo or hi == sp.oo) and not n.is_zero and d.degree()-n.degree() <= 1)
    assert (v['tipo'] == 'divergente') == divergent
    if divergent:
        return {'ordinaryDivergence': True, 'valueNotInvented': True}
    L = v['integral']['valor']['logaritmos']
    if L:
        polynomial = L['polinomio']
        e = {'clase': 'suma', 'sumandos': [
            {'clase': 'producto', 'factores': [
                {'clase': 'literal', 'numero': {'clase': 'racional', 'valor': z}},
                {'clase': 'potencia', 'base': {'clase': 'simbolo', 'nombre': 'x'},
                 'exponente': {'clase': 'literal', 'numero': {'clase': 'racional', 'valor': {'n': str(k), 'd': '1'}}}}]}
            for k, z in enumerate(polynomial)]}
        roots({'peticion': {'expresion': e, 'bitsAbsolutos': min(1024, v['bitsTrabajo'])},
               'valor': v['raices'], 'presentacion': {'raices': []}})
        for root, contribution in zip(v['raices']['raices'], v['contribuciones']):
            classification = contribution['tipo']
            if classification == 'real-por-conjugacion-y-unicidad':
                assert q(root['centro']['imaginaria']) == 0
            elif classification == 'semiplano-superior':
                assert q(root['imaginaria']['inferior']) > 0
            else:
                assert classification == 'semiplano-inferior' and q(root['imaginaria']['superior']) < 0
    low, high = q(v['inferior']), q(v['superior'])
    width, minimum = high-low, max(F(0), low, -high)
    assert width >= 0 and (width == 0 or
        ('bitsAbsolutos' in p and width <= F(1, 2**p['bitsAbsolutos'])) or
        ('bitsRelativos' in p and width <= minimum*F(1, 2**p['bitsRelativos'])))
    presentation = c['presentacion']
    bounds = presentation['cotas']
    assert q(bounds['inferior']) <= low <= high <= q(bounds['superior'])
    if presentation['forma'] == 'encierro':
        parsed = list(map(F, presentation['texto'][1:-1].split(',')))
        assert parsed == [q(bounds[k]) for k in ('inferior', 'superior')]
        assert presentation['latex'] == '\\left['+presentation['texto'][1:-1]+'\\right]'
    else:
        assert low == high == F(presentation['texto'])
    refs = []
    # Higher precision cases use exact symbolic integration for the small
    # quadratic family. Others use direct quadrature of the original fraction.
    primitive = sp.integrate(f, x) if d.degree() <= 2 else None
    exact = (sp.limit(primitive, x, b)-sp.limit(primitive, x, a)) if primitive is not None else None
    bits_pair = c.get('referenceBits', (1408, 1536) if max(p.get('bitsAbsolutos', 0), p.get('bitsRelativos', 0)) > 256 else (384, 512))
    for bits in bits_pair:
        with mp.workprec(bits):
            if exact is not None:
                ref = mp.mpf(str(exact.evalf(mp.mp.dps+20)))
            else:
                fun = sp.lambdify(x, f, 'mpmath')
                av = (mp.inf if a > 0 else -mp.inf) if abs(a) == sp.oo else m(F(a))
                bv = (mp.inf if b > 0 else -mp.inf) if abs(b) == sp.oo else m(F(b))
                # Rational cancellation preserves the value off removable
                # holes; ordinary convergence was checked separately above.
                orientation = 1 if av <= bv else -1
                aa, bb = min(av, bv), max(av, bv)
                path = [aa, mp.mpf(0), bb] if aa < 0 < bb else [aa, bb]
                ref = orientation*mp.quad(fun, path)
            assert abs(mp.im(ref)) == 0
            assert m(low) <= ref <= m(high) if low != high else abs(ref-m(low)) < mp.power(2, -bits+48)
            refs.append(ref)
    with mp.workprec(bits_pair[1]):
        assert abs(refs[0]-refs[1]) < mp.power(2, -c.get('comparisonBits', bits_pair[0]-64))
    return {'originalIntegrandReference': str(refs[1]), 'referenceBits': bits_pair,
            'insideEnclosure': True, 'stable': True, 'exactFinalWidth': True, 'exactRootReplay': L is not None}


def ranges(c):
    p, v = c['peticion'], c['valor']
    n = 0
    for j in range(5):
        for k in range(5):
            coordinates = []
            for coord, index in [('real', j), ('imaginaria', k)]:
                a, b = (q(p['intervalo'][coord][t]) for t in ('inferior', 'superior'))
                coordinates.append(a+(b-a)*F(index, 4))
            re, im = coordinates
            lit = lambda z: {'clase': 'literal', 'numero': {'clase': 'racional', 'valor': {'n': str(z.numerator), 'd': str(z.denominator)}}}
            e = {'clase': 'suma', 'sumandos': [lit(re), {'clase': 'producto', 'factores': [lit(im), {'clase': 'simbolo', 'nombre': 'i'}]}]}
            refs = []
            for bits in (4352, 4608):
                with mp.workprec(bits):
                    z = evaluate(p['expresion'], {p['variable']: e})
                    for coord, component in [('real', mp.re(z)), ('imaginaria', mp.im(z))]:
                        a, b = (q(v[coord][t]) for t in ('inferior', 'superior'))
                        assert m(a) <= component <= m(b) if a != b else abs(component-m(a)) < mp.power(2, -2000)
                    refs.append(z)
            with mp.workprec(4608):
                assert abs(refs[0]-refs[1]) < mp.power(2, -2000)
            n += 1
    return {'samples': n, 'twoPrecisionsInside': True}


if __name__ == '__main__':
    data = json.load(sys.stdin)
    print(json.dumps({'sympy': sp.__version__, 'mpmath': mp.__version__,
                      'integrals': [integral(c) for c in data['integrales']],
                      'ranges': [ranges(c) for c in data['rangos']]}))
