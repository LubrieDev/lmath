"""Independent root/range regression: SymPy exact rational roots and original
denominator exclusions; mpmath closed-form or separate root solving at 4352 and
4608 bits. This is test evidence, not a replacement for kernel certificates.
"""
import json
import sys
import re
from fractions import Fraction
import sympy as sp
import mpmath as mp

x = sp.Symbol('x', real=True)


def ast(e, holes=None):
    k = e['clase']
    if k == 'literal':
        q = e['numero']['valor']
        return sp.Rational(int(q['n']), int(q['d']))
    if k == 'simbolo':
        assert e['nombre'] == 'x'
        return x
    if k == 'constante':
        return {'pi': sp.pi, 'e': sp.E, 'tau': 2*sp.pi, 'phi': sp.GoldenRatio}[e['nombre']]
    if k in ('suma', 'producto'):
        hs = [ast(h, holes) for h in e['sumandos' if k == 'suma' else 'factores']]
        return sp.Add(*hs) if k == 'suma' else sp.Mul(*hs)
    if k == 'potencia':
        b, p = ast(e['base'], holes), ast(e['exponente'], holes)
        if holes is not None and p.is_integer and p <= 0:
            holes.append(b)
        return b**p
    if k == 'aplicacion':
        hs = [ast(h, holes) for h in e['args']]
        f = e['funcion']
        if f == 'log':
            return sp.log(hs[0])/sp.log(hs[1])
        if f == 'atan2':
            return sp.atan2(*hs)
        return {'abs': sp.Abs, 'sqrt': sp.sqrt}.get(f, getattr(sp, f, None))(*hs)
    raise ValueError(k)


def q(v):
    return Fraction(int(v['n']), int(v['d']))


def symq(v):
    return sp.Rational(int(v['n']), int(v['d']))


def high(v):
    return mp.mpf(str(v.evalf(mp.mp.dps+20)))


def expected(c):
    p = c['peticion']
    f = ast(p['expresion'])
    if c['familia'].startswith('ceros-'):
        return [], True
    if c['familia'] == 'periodica-afin':
        (t,) = f.atoms(sp.sin, sp.cos)
        line = sp.Poly(t.args[0], x)
        assert line.degree() == 1
        a, b = map(high, [line.nth(1), line.nth(0)])
        m = int(f.as_powers_dict().get(t, 1))
        assert m > 0 and sp.simplify(f/t**m).is_number
        lo, hi = (high(symq(p['intervalo'][k])) for k in ('inferior', 'superior'))
        u, v = sorted([a*lo+b, a*hi+b])
        delta = mp.mpf(0) if t.func == sp.sin else mp.mpf('0.5')
        eps = mp.power(2, -2000)
        roots = [(((k+delta)*mp.pi-b)/a, m)
                 for k in range(int(mp.floor(u/mp.pi-delta))-1, int(mp.ceil(v/mp.pi-delta))+2)]
        return sorted([(z, m) for z, m in roots if lo-eps <= z <= hi+eps]), False
    if c['familia'] == 'racional':
        holes = []
        f = sp.cancel(ast(p['expresion'], holes))
        n, d = sp.fraction(f)
        if n == 0:
            return [], True
        roots = sp.Poly(n, x).real_roots(multiple=False)
        roots = [(a, m) for a, m in roots if d.subs(x, a) != 0 and all(h.subs(x, a) != 0 for h in holes)]
        lo, hi = (symq(p['intervalo'][k]) for k in ('inferior', 'superior'))
        return [(high(a), m) for a, m in roots if lo <= a <= hi], False
    if c['familia'] == 'cos-fijo':
        return [(mp.findroot(lambda t: mp.cos(t)-t, (0, 1)), 1)], False
    if c['familia'] == 'producto-exp':
        return [(mp.log(2), 1), (mp.log(3), 1)], False
    if c['familia'] == 'sin-periodico':
        lo, hi = (high(symq(p['intervalo'][k])) for k in ('inferior', 'superior'))
        return [(k*mp.pi, 1) for k in range(-10, 11) if lo <= k*mp.pi <= hi], False
    if c['familia'] == 'parcial-tangente':
        return [(mp.mpf(0), 2)], False
    a = high(sp.Rational(c['parametro']))
    root = {'exp': mp.log, 'ln': mp.exp, 'atan': mp.tan, 'sin': mp.asin}[c['familia']](a)
    lo, hi = (high(symq(p['intervalo'][k])) for k in ('inferior', 'superior'))
    return ([(root, 1)] if lo <= root <= hi else []), False


def verify(c):
    p, v = c['peticion'], c['valor']
    bounds = [(q(a['inferior']), q(a['superior'])) for a in v['raices']]
    checks, refs = [], []
    for bits in (4352, 4608):
        with mp.workprec(bits):
            roots, continuum = expected(c)
            selected = []
            for j, (lo, hi) in enumerate(bounds):
                found = [(k, m) for k, (a, m) in enumerate(roots)
                         if mp.mpf(lo.numerator)/lo.denominator-mp.power(2, -2000) <= a <= mp.mpf(hi.numerator)/hi.denominator+mp.power(2, -2000)]
                assert len(found) == 1, (c['fuente'], j, found)
                k, m = found[0]
                if v['metodo'] == 'racional-sturm':
                    assert v['refinadas'][j]['multiplicidad'] == m
                if v['metodo'] == 'periodica-elemental':
                    assert v['multiplicidad'] == m
                assert c['presentacion']['raices'][j]['multiplicidad'] in (None, m)
                selected.append(k)
            assert len(set(selected)) == len(selected)
            if v['completitud'] == 'completa-en-intervalo' and not continuum:
                assert len(bounds) == len(roots), (c['fuente'], len(bounds), len(roots))
            checks.append(True)
            refs.append([a for a, _ in roots])
    with mp.workprec(4608):
        stable = all(abs(a-b) < mp.power(2, -2000) for a, b in zip(*refs))
    for lo, hi in bounds:
        assert lo <= hi
        m = lo if lo > 0 else -hi if hi < 0 else Fraction(0)
        absolute = 'bitsAbsolutos' in p and hi-lo <= Fraction(1, 2**p['bitsAbsolutos'])
        relative = 'bitsRelativos' in p and m > 0 and hi-lo <= m*Fraction(1, 2**p['bitsRelativos'])
        assert hi == lo or absolute or relative, c['fuente']
    for (lo, hi), display in zip(bounds, c['presentacion']['raices']):
        s = display['intervalo'].replace('\\left', '').replace('\\right', '')
        if s.startswith('\\{'):
            a = b = Fraction(s[2:-2])
        else:
            a, b = map(Fraction, s[1:-1].split(','))
        assert a <= lo <= hi <= b, c['fuente']
    if v['metodo'] == 'intervalos-monotonia':
        # A zero set may not be rounded outward like an enclosure of one root.
        displays = c['presentacion']['intervalosDeCeros']
        assert len(displays) == len(v['intervalosDeCeros'])
        for exact, display in zip(v['intervalosDeCeros'], displays):
            s = display.replace('\\left', '').replace('\\right', '')
            def texq(t):
                m = re.fullmatch(r'(-?)\\frac\{(\d+)\}\{(\d+)\}', t)
                return Fraction(int(m[1]+m[2]), int(m[3])) if m else Fraction(t)
            a, b = map(texq, s[1:-1].split(','))
            assert a == q(exact['inferior']) and b == q(exact['superior']), c['fuente']
            assert symq(p['intervalo']['inferior']) <= a <= b <= symq(p['intervalo']['superior'])
            fn = sp.lambdify(x, ast(p['expresion']), 'mpmath')
            with mp.workprec(4608):
                for t in [a, (a+b)/2, b]:
                    z = fn(mp.mpf(t.numerator)/t.denominator)
                    assert mp.isfinite(z) and z == 0
    return {'sound': all(checks), 'stable2000Bits': bool(stable), 'precision': True, 'directedText': True}


def verify_range(c):
    f = ast(c['peticion']['expresion'])
    fn = sp.lambdify(x, f, 'mpmath')
    lo, hi = (q(c['peticion']['intervalo'][k]) for k in ('inferior', 'superior'))
    a, b = (q(c['valor'][k]) for k in ('inferior', 'superior'))
    with mp.workprec(4608):
        for k in range(81):
            t = lo+(hi-lo)*Fraction(k, 80)
            value = fn(mp.mpf(t.numerator)/t.denominator)
            assert mp.mpf(a.numerator)/a.denominator-mp.power(2, -2000) <= value <= mp.mpf(b.numerator)/b.denominator+mp.power(2, -2000)
    return 81


if __name__ == '__main__':
    data = json.load(sys.stdin)
    print(json.dumps({'sympy': sp.__version__, 'mpmath': mp.__version__, 'referenceBits': [4352, 4608],
                      'results': [verify(c) for c in data['casos']],
                      'rangeComparisons': sum(verify_range(c) for c in data['rangos'])}))
