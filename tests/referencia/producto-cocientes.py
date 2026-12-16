"""Independent finite domain/value regression, not a proof by sampling."""
import json
import sys
import mpmath as mp
import sympy as sp


class Indefinida(Exception):
    pass


def real_sqrt(u):
    if u < 0:
        raise Indefinida()
    return mp.sqrt(u)


def real_log(u, b=mp.e):
    if u <= 0 or b <= 0 or b == 1:
        raise Indefinida()
    return mp.log(u) / mp.log(b)


def real_power(u, v):
    if (u == 0 and v <= 0) or (u < 0 and not mp.isint(v)):
        raise Indefinida()
    return mp.power(u, v)


def root(u, k):
    if k == 0 or (u < 0 and (not mp.isint(k) or int(k) % 2 == 0)):
        raise Indefinida()
    return -mp.root(-u, int(k)) if u < 0 else mp.root(u, int(k))


def evaluate(e, x):
    kind = e['clase']
    if kind == 'literal':
        q = e['numero']['valor']
        return mp.mpf(q['n']) / mp.mpf(q['d'])
    if kind == 'simbolo':
        assert e['nombre'] == 'x'
        return x
    if kind == 'constante':
        return {'e': mp.e, 'pi': mp.pi}[e['nombre']]
    if kind == 'suma':
        return mp.fsum(evaluate(h, x) for h in e['sumandos'])
    if kind == 'producto':
        return mp.fprod([evaluate(h, x) for h in e['factores']])
    if kind == 'potencia':
        return real_power(evaluate(e['base'], x), evaluate(e['exponente'], x))
    assert kind == 'aplicacion'
    args = [evaluate(h, x) for h in e['args']]
    f = {'potenciaReal': real_power, 'log': real_log, 'sqrt': real_sqrt,
         'nthRoot': root, 'sin': mp.sin, 'cos': mp.cos, 'exp': mp.exp}[e['funcion']]
    return f(*args)


def original(case, x):
    if case['kind'] == 'user':
        # Transcribed directly from the ORIGINAL written expression. In
        # particular sin and the fifth root belong INSIDE their logarithms.
        a = mp.exp(mp.cos(x*x)) * real_log((x**3 + real_sqrt(x)) * mp.sin(x**4 + 1))
        b = real_power(x, -10) * (6 * mp.power(mp.pi, mp.pi)) + root(mp.power(948, mp.exp(mp.pi)), 100) + mp.exp(-mp.pi**2)
        c = -x**3 * real_log((x*x + mp.pi) * root(x**7 + mp.exp(x), 5))
        if b == 0 or c == 0:
            raise Indefinida()
        return (a/b)/c
    if case['kind'] == 'laurent':
        a, b, m, k, fn = map(int, case['parameters'])
        u = [lambda: mp.sin(x), lambda: real_log(x), lambda: real_log(x**3+real_sqrt(x))][fn]()
        denominator = a*real_power(x, -m)+b
        other = real_power(x, k)
        if denominator == 0 or other == 0:
            raise Indefinida()
        return (u/denominator)/other
    a, b, c = map(mp.mpf, case['parameters'])
    denominator = x-a
    other = real_sqrt(x+b)+c
    if denominator == 0 or other == 0:
        raise Indefinida()
    return (mp.sin(x)/denominator)/other


def observed(fn):
    try:
        value = fn()
        return value if mp.isfinite(value) else None
    except (Indefinida, ZeroDivisionError):
        return None


payload = json.load(sys.stdin)
# Exact independent ring identity and its explicit original denominator domain.
A, B, C = sp.symbols('A B C', real=True)
assert sp.cancel((A/B)/C - A/(B*C)) == 0
x = sp.Symbol('x', real=True, nonzero=True)
for m in range(1, 7):
    for k in range(1, 5):
        assert sp.cancel((A/(B*x**(-m)+C))/x**k - A*x**(m-k)/(B+C*x**m)) == 0
origin = sp.Symbol('origin', nonnegative=True)
assert (origin**3+sp.sqrt(origin)).subs(origin, 0) == 0
checks = defined = undefined = 0
for precision in [100, 140]:
    with mp.workdps(precision):
        for case in payload['cases']:
            for point in payload['points']:
                x = mp.mpf(point[0]) / mp.mpf(point[1])
                expected = observed(lambda: original(case, x))
                for output in case['printed']:
                    actual = observed(lambda: evaluate(output, x))
                    assert (expected is None) == (actual is None), (case['source'], point, 'domain')
                    if expected is not None:
                        assert abs(actual-expected) <= mp.mpf('1e-80')*max(1, abs(expected)), (case['source'], point, 'value')
                        defined += 1
                    else:
                        undefined += 1
                    checks += 1
print(json.dumps({'estado': 'PASS', 'cases': len(payload['cases']), 'checks': checks,
                  'defined': defined, 'undefined': undefined, 'mpmath': mp.__version__,
                  'sympy': sp.__version__, 'digits': [100, 140],
                  'scope': 'Independent handwritten original formulas versus actual text/TeX ASTs; two precision levels and explicit domain failures. Finite sampling supplements kernel domain proofs; no definite-integral value or universal coverage claim.'}))
