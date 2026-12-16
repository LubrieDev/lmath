"""Independent source-AST regression, not interval proof or root evidence.

mpmath supplies principal complex functions at two higher precisions. Fraction
checks final max-norm width and directed decimal presentation independently.
The kernel must separately replay its source-bound certificates.
"""
import json
import sys
from fractions import Fraction
import mpmath as mp
import sympy as sp


def fraction(q):
    return Fraction(int(q['n']), int(q['d']))


def rational(q):
    return mp.mpf(int(q['n'])) / int(q['d'])


def evaluate(e, bindings=None):
    kind = e['clase']
    if kind == 'literal':
        n = e['numero']
        if n['clase'] == 'racional':
            return rational(n['valor'])
        assert n['clase'] == 'algebraico'
        a = n['valor']
        x = sp.Symbol('x')
        p = sp.Poly(sum(sp.Rational(int(q['n']), int(q['d']))*x**k
                        for k, q in enumerate(a['polinomio'])), x)
        lo, hi = (sp.Rational(int(a[k]['n']), int(a[k]['d'])) for k in ('a', 'b'))
        roots = [v for v in p.real_roots() if lo < v <= hi]
        assert len(set(roots)) == 1
        return mp.mpf(str(roots[0].evalf(mp.mp.dps+20)))
    if kind == 'simbolo':
        if e['nombre'] == 'i':
            return mp.j
        # Simultaneous closed substitution, without recursive environment lookup.
        return evaluate(bindings[e['nombre']])
    if kind == 'constante':
        return {'pi': mp.pi, 'e': mp.e, 'tau': 2*mp.pi, 'phi': (1+mp.sqrt(5))/2}[e['nombre']]
    if kind == 'suma':
        return mp.fsum([evaluate(h, bindings) for h in e['sumandos']])
    if kind == 'producto':
        return mp.fprod([evaluate(h, bindings) for h in e['factores']])
    if kind == 'potencia':
        z, w = evaluate(e['base'], bindings), evaluate(e['exponente'], bindings)
        assert z != 0 or (mp.im(w) == 0 and mp.re(w) > 0 and int(mp.re(w)) == mp.re(w))
        return mp.power(z, w)
    if kind == 'aplicacion':
        args = [evaluate(h, bindings) for h in e['args']]
        f, z = e['funcion'], args[0]
        if f in ('sqrt', 'cbrt', 'nthRoot'):
            k = 2 if f == 'sqrt' else 3 if f == 'cbrt' else int(args[1])
            return mp.root(z, k)
        if f == 'log':
            return mp.log(z)/mp.log(args[1])
        if f == 'acot':
            return mp.pi/2-mp.atan(z)  # LMath's continuous real branch.
        if f in ('asec', 'acsc'):
            return (mp.acos if f == 'asec' else mp.asin)(1/z)
        if f == 'atan2':
            assert all(mp.im(a) == 0 for a in args) and any(a != 0 for a in args)
            return mp.atan2(mp.re(z), mp.re(args[1]))
        if f == 'abs':
            return abs(z)
        return getattr(mp, f)(z)
    raise ValueError(f'Unsupported complex reference AST: {kind}')


def intervals(value):
    return [[fraction(value[k][j]) for j in ('inferior', 'superior')]
            for k in ('real', 'imaginaria')]


def verify(case):
    request, value = case['peticion'], case['valor']
    bindings = {v['simbolo']: v['valor'] for v in request.get('sustituciones', [])}
    refs, inside = [], []
    for bits in (4352, 4608):
        with mp.workprec(bits):
            z = evaluate(request['expresion'], bindings)
            refs.append(z)
            ok = []
            for k, coordinate in [('real', mp.re(z)), ('imaginaria', mp.im(z))]:
                lo, hi = (rational(value[k][j]) for j in ('inferior', 'superior'))
                # Singleton agreement uses a declared oracle rounding tolerance;
                # finite-precision mpmath does not prove exact equality.
                ok.append(lo <= coordinate <= hi if lo != hi else abs(coordinate-lo) < mp.power(2, -2000))
            inside.append(all(ok))
    with mp.workprec(4608):
        stable = abs(refs[0]-refs[1]) < mp.power(2, -2000)
    bounds = intervals(value)
    width = max(hi-lo for lo, hi in bounds)
    minimum = max(lo if lo > 0 else -hi if hi < 0 else Fraction(0) for lo, hi in bounds)
    absolute = 'bitsAbsolutos' in request and width <= Fraction(1, 2**request['bitsAbsolutos'])
    relative = 'bitsRelativos' in request and width <= minimum * Fraction(1, 2**request['bitsRelativos'])
    final_width = all(lo <= hi for lo, hi in bounds) and (width == 0 or absolute or relative)
    display_ok = True
    if 'presentacion' in case:
        display = case['presentacion']
        display_ok = all(dl <= lo <= hi <= dh for (lo, hi), (dl, dh) in zip(bounds, intervals(display['cotas'])))
        # Independently read the actual decimal/rational text, rather than trusting
        # the offered presentation rectangle alone.
        text = display['texto']
        if display['forma'] == 'encierro':
            re_text, im_text = text.split(' + i*')
            parsed = [[Fraction(v.strip()) for v in part[1:-1].split(',')] for part in (re_text, im_text)]
            display_ok = display_ok and parsed == intervals(display['cotas'])
        else:
            # Exact output grammar has rational coefficients and the symbol i.
            parsed = sp.sympify(text, locals={'i': sp.I})
            real, imag = parsed.as_real_imag()
            display_ok = display_ok and intervals(display['cotas']) == [[Fraction(real)]*2, [Fraction(imag)]*2]
    return {'insideOrExactAtOraclePrecision': all(inside), 'stableAbsolute2000Bits': bool(stable),
            'finalWidthCertified': bool(final_width), 'presentationCertified': bool(display_ok)}


if __name__ == '__main__':
    print(json.dumps({'mpmath': mp.__version__, 'sympy': sp.__version__, 'referenceBits': [4352, 4608],
                      'results': [verify(c) for c in json.load(sys.stdin)]}))
