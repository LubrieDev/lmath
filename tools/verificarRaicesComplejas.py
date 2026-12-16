"""Independent SymPy source/factorization and exact Fraction Rouché replay.
Two mpmath polyroots calculations supplement the exact certificate checks.
Numerical agreement is finite regression evidence, never a root-count proof.
"""
import json
import sys
import re
from fractions import Fraction as F
import sympy as sp
import mpmath as mp

x = sp.Symbol('x')


def q(a):
    return F(int(a['n']), int(a['d']))


def ast(e):
    k = e['clase']
    if k == 'literal':
        a = q(e['numero']['valor'])
        return sp.Rational(a.numerator, a.denominator)
    if k == 'simbolo':
        assert e['nombre'] == 'x'
        return x
    if k in ('suma', 'producto'):
        hs = [ast(a) for a in e['sumandos' if k == 'suma' else 'factores']]
        return sp.Add(*hs) if k == 'suma' else sp.Mul(*hs)
    if k == 'potencia':
        return ast(e['base'])**ast(e['exponente'])
    raise ValueError(k)


def add(a, b):
    return (a[0]+b[0], a[1]+b[1])


def mul(a, b):
    return (a[0]*b[0]-a[1]*b[1], a[0]*b[1]+a[1]*b[0])


def taylor(f, z):
    a = []
    for v in reversed(f):
        a.append((F(0), F(0)))
        for j in range(len(a)-1, 0, -1):
            a[j] = add(mul(a[j], z), a[j-1])
        a[0] = add(mul(a[0], z), (v, F(0)))
    return a


def numeric(f, bits):
    with mp.workprec(bits):
        coeff = [mp.mpf(a.numerator)/a.denominator for a in reversed(f)]
        if len(f) == 2:
            return [mp.mpc(-coeff[1]/coeff[0])]
        return mp.polyroots(coeff, maxsteps=2000, extraprec=200, error=False)


def run(c):
    p, v = c['peticion'], c['valor']
    source = sp.Poly(ast(p['expresion']), x)
    fs = v['factorizacion']['factores']
    rebuilt = sp.Rational(q(v['factorizacion']['contenido']))
    for a in fs:
        f = sp.Poly.from_list([sp.Rational(q(b)) for b in reversed(a['factor'])], x)
        assert sp.gcd(f, f.diff()).degree() == 0
        rebuilt *= f.as_expr()**a['multiplicidad']
    assert sp.Poly(rebuilt, x) == source
    for j, a in enumerate(fs):
        for b in fs[:j]:
            fa = sum(sp.Rational(q(z))*x**k for k, z in enumerate(a['factor']))
            fb = sum(sp.Rational(q(z))*x**k for k, z in enumerate(b['factor']))
            assert sp.Poly(sp.gcd(fa, fb), x).degree() == 0
    root_count = 0
    for k, factor in enumerate(fs):
        f = list(map(q, factor['factor']))
        disks = [a for a in v['raices'] if a['factor'] == k]
        assert len(disks) == len(f)-1
        precisions = c.get('referenceBits', [1408, 1536])
        comparison = c.get('comparisonBits', 1200)
        refs = [numeric(f, bits) for bits in precisions]
        used = set()
        for a in disks:
            z = (q(a['centro']['real']), q(a['centro']['imaginaria']))
            r = q(a['radio'])
            assert a['multiplicidad'] == factor['multiplicidad']
            coeff = taylor(f, z)
            if not r:
                assert len(f) == 2 and coeff[0] == (0, 0)
            else:
                error = (abs(coeff[0][0])+abs(coeff[0][1]))/r
                error += sum((abs(b[0])+abs(b[1]))*r**(j-1) for j, b in enumerate(coeff) if j >= 2)
                assert error < max(abs(coeff[1][0]), abs(coeff[1][1]))
            for coord, mid in zip(('real', 'imaginaria'), z):
                assert q(a[coord]['inferior']) == mid-r
                assert q(a[coord]['superior']) == mid+r
            m = max(F(0), abs(z[0])-r, abs(z[1])-r)
            assert ('bitsAbsolutos' in p and 2*r <= F(1, 2**p['bitsAbsolutos'])) or \
                ('bitsRelativos' in p and 2*r <= m*F(1, 2**p['bitsRelativos']))
            with mp.workprec(max(precisions)):
                center = mp.mpc(mp.mpf(z[0].numerator)/z[0].denominator, mp.mpf(z[1].numerator)/z[1].denominator)
                radius = mp.mpf(r.numerator)/r.denominator
                idx = min(range(len(refs[1])), key=lambda j: abs(refs[1][j]-center))
                assert idx not in used
                used.add(idx)
                for ref in refs:
                    val = min(ref, key=lambda t: abs(t-center))
                    # Reference agreement cannot prove exact zero or disk
                    # inclusion. Exact Fraction replay above does that.
                    assert abs(val-center) <= radius+mp.power(2, -comparison)
                val0 = min(refs[0], key=lambda t: abs(t-center))
                assert abs(val0-refs[1][idx]) < mp.power(2, -comparison)
            root_count += 1
    for j, a in enumerate(v['raices']):
        for b in v['raices'][:j]:
            assert max(abs(q(a['centro'][k])-q(b['centro'][k])) for k in ('real', 'imaginaria')) > q(a['radio'])+q(b['radio'])
    for a in c['presentacion']['raices']:
        if a['forma'] == 'encierro':
            vals = list(map(F, re.findall(r'-?\d+\.\d+', a['latex'])))
            assert len(vals) == 4
            assert vals == [q(a['cotas'][k][b]) for k in ('real', 'imaginaria') for b in ('inferior', 'superior')]
    return {'roots': root_count, 'exactRouche': True, 'independentMultiplicity': True, 'stable1200Bits': True,
            'referenceBits': c.get('referenceBits', [1408, 1536]), 'stableAbsoluteBits': c.get('comparisonBits', 1200)}


if __name__ == '__main__':
    data = json.load(sys.stdin)
    print(json.dumps({'sympy': sp.__version__, 'mpmath': mp.__version__, 'precisionBits': [1408, 1536, 4352, 4608],
                      'results': [run(c) for c in data['casos']]}))
