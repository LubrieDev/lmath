"""Exact independent oracle, including holes before cancellation. No LMath call.

Univariate QQ outputs receive a whole-real-domain proof using polynomial
identities and exact Sturm counts. Equal square-free multivariate domain
polynomials are checked too; otherwise domain evidence is exact algebraic
substitution, explicitly not a whole-domain proof.
"""
import json
import sys
from collections import Counter
from functools import lru_cache
import sympy as s

assert s.__version__ == '1.14.0'
x, y = s.symbols('x y', real=True)

class Undefined(Exception):
    pass

def power(a, b):
    if a == 0 and b <= 0:
        raise Undefined()
    if b.is_Rational and a.is_negative:
        if b.q % 2 == 0:
            raise Undefined()
        return s.S.NegativeOne**b.p * (-a)**b
    value = a**b
    if value.is_real is False or value.is_finite is False:
        raise Undefined()
    return value

def indexed_root(a, index):
    # LMath's explicit real-root contract differs from an arbitrary rational
    # power: a negative radicand requires an odd INTEGER index.
    if not index.is_Rational:
        raise ValueError('nonrational root index outside this reference')
    if index == 0 or a.is_negative and not index.is_Integer:
        raise Undefined()
    return power(a, 1/index)

def read(e, env=None):
    k = e['clase']
    if k == 'literal':
        assert e['numero']['clase'] == 'racional'
        q = e['numero']['valor']
        return s.Rational(int(q['n']), int(q['d']))
    if k == 'simbolo':
        assert e['nombre'] in ['x', 'y', 'z', 't']
        return (env or {}).get(e['nombre'], s.Symbol(e['nombre'], real=True))
    if k in ['suma', 'producto']:
        args = [read(a, env) for a in e['sumandos' if k == 'suma' else 'factores']]
        return (s.Add if k == 'suma' else s.Mul)(*args)
    if k == 'potencia':
        return power(read(e['base'], env), read(e['exponente'], env))
    if k == 'aplicacion':
        args = [read(a, env) for a in e['args']]
        f = e['funcion']
        if f == 'potenciaReal':
            return power(*args)
        if f == 'sqrt':
            return power(args[0], s.Rational(1, 2))
        if f == 'nthRoot':
            return indexed_root(*args)
        if f == 'abs':
            return s.Abs(args[0])
        raise ValueError(f)
    raise ValueError(k)

def rational(e):
    """Value and original exclusion polynomial, before cancelling each division."""
    k = e['clase']
    if k in ['literal', 'simbolo']:
        a = read(e)
        if not a.is_rational_function(x, y) or a.free_symbols - {x, y}:
            raise ValueError('not univariate QQ')
        return a, s.S.One
    if k in ['suma', 'producto']:
        children = [rational(a) for a in e['sumandos' if k == 'suma' else 'factores']]
        return s.cancel((s.Add if k == 'suma' else s.Mul)(*(a for a, _ in children))), s.prod(d for _, d in children)
    if k == 'potencia' or k == 'aplicacion' and e['funcion'] == 'potenciaReal':
        a, d = rational(e['base'] if k == 'potencia' else e['args'][0])
        b, db = rational(e['exponente'] if k == 'potencia' else e['args'][1])
        if not b.is_Integer:
            raise ValueError('not integer power')
        if b <= 0:
            d *= s.fraction(s.cancel(a))[0]
        if a == 0 and b <= 0:
            return s.S.Zero, s.S.Zero
        return s.cancel(a**b), d*db
    raise ValueError('not rational grammar')

def exclusion(d):
    return s.Poly(d, x, domain=s.QQ).sqf_part().monic()

def same_domain(a, b):
    if (a.free_symbols | b.free_symbols) - {x}:
        # Equal square-free polynomials certify equal zero sets also in R^2.
        # Different multivariate polynomials require a separate domain solver;
        # this oracle then falls back to exact boundary observations.
        pa, pb = (s.Poly(d, x, y, domain=s.QQ).sqf_part().monic() for d in [a, b])
        if pa == pb:
            return True
        if pa.is_zero or pb.is_zero:
            return pa.is_zero == pb.is_zero
        # Distinct affine hyperplanes (or one versus a nonzero constant) have
        # different real zero sets. No sampling avoids or approximates x=y.
        if pa.total_degree() <= 1 and pb.total_degree() <= 1:
            return False
        return None
    a, b = exclusion(a), exclusion(b)
    if a.is_zero or b.is_zero:
        return a.is_zero == b.is_zero
    common = s.gcd(a, b)
    return all(p.exquo(common).count_roots(-s.oo, s.oo) == 0 for p in [a, b])

@lru_cache(maxsize=8192)
def zero(a):
    return a == 0 or s.cancel(a) == 0 or s.simplify(a) == 0

def evaluate(e, env):
    try:
        value = read(e, env)
        assert not value.has(s.Float), 'Independent reference must remain exact'
        if value.is_finite is False or value.is_real is False:
            return None
        return value
    except Undefined:
        return None

# Oracle self-checks include the Python negative-integer-power float pitfall.
assert power(s.Integer(-3), s.Integer(-1)) == s.Rational(-1, 3)
assert not power(s.Integer(-3), s.Integer(-1)).has(s.Float)
assert same_domain(x, s.S.One) is False
assert same_domain(x**2, x) is True
assert same_domain(x**2+1, s.S.One) is True
assert same_domain((x+1)*(y+2), (y+2)**2*(x+1)) is True
assert same_domain(x-y, s.S.One) is False
assert same_domain(x-y, x+y) is False
assert not zero(s.Rational(1, 10**80))
assert indexed_root(s.Integer(-8), s.Integer(3)) == -2
assert indexed_root(s.Integer(-8), s.Integer(-3)) == s.Rational(-1, 2)
assert indexed_root(s.S.Zero, s.Integer(3)) == 0
assert indexed_root(s.Integer(16), s.Rational(1, 2)) == 256
for a, index in [(-8, s.Rational(3, 2)), (0, -3), (1, 0)]:
    try:
        indexed_root(s.sympify(a), s.sympify(index))
    except Undefined:
        pass
    else:
        raise AssertionError(('undefined indexed root admitted', a, index))
data = json.load(sys.stdin)
failures, families, states, simplifier_states = [], Counter(), Counter(), Counter()
proofs = multivariate_proofs = observations = changed = stable = primitives = conserved = 0
for c in data['casos']:
    if c.get('estado') == 'presupuesto':
        assert c['motivo'] and all('=' not in t and '\\approx' not in t for t in c['math'])
        conserved += 1
        continue
    families[c['familia']] += 1
    states[c['estadoRacional']] += 1
    simplifier_states[c.get('estadoSimplificadorRacional', 'not-run')] += 1
    changed += 'texto' in c and c['texto'] != c['fuente']
    stable += 'texto' in c and c['texto'] == c.get('segundo')
    targets = [k for k in ['panel', 'presentado', 'repetido'] if k in c] + (['racional', 'racionalLatex'] if 'racional' in c else [])
    targets += ['simplificadorRacional', 'simplificadorRacionalLatex'] if 'simplificadorRacional' in c else []
    for name in targets:
        try:
            a, da = rational(c['original'])
            b, db = rational(c[name])
        except (ValueError, Undefined):
            pass
        else:
            domain = same_domain(da, db)
            if domain is not None:
                proofs += 1
                multivariate_proofs += bool((a.free_symbols | b.free_symbols | da.free_symbols | db.free_symbols) - {x})
            if domain is False or da != 0 and not zero(a-b):
                failures.append({'id': c['id'], 'family': c['familia'], 'target': name,
                                 'source': c['fuente'], 'text': c.get('texto'), 'latex': c.get('latex'),
                                 'valueDifference': str(s.cancel(a-b)), 'domainSource': str(da), 'domainOutput': str(db)})
            if domain is not None:
                continue
        points = [s.Rational(k, 2) for k in range(-8, 9)] + [s.Rational(1, 10**9), -s.Rational(1, 10**9), s.sqrt(2), -s.sqrt(2)]
        points += [s.sympify(p) for p in c['puntos']]
        for point in points:
            env = {'x': point, 'y': point+s.Rational(1, 3)}
            a, b = evaluate(c['original'], env), evaluate(c[name], env)
            observations += 1
            if (a is None) != (b is None) or a is not None and not zero(a-b):
                failures.append({'id': c['id'], 'family': c['familia'], 'target': name,
                                 'source': c['fuente'], 'text': c.get('texto'), 'latex': c.get('latex'),
                                 'point': str(point), 'sourceValue': str(a), 'outputValue': str(b)})
                break
    if 'primitiva' in c:
        f = read(c['original'])
        primitive = read(c['primitiva'])
        assert zero(s.diff(primitive, x)-f), (c['id'], 'native primitive')
        assert zero(read(c['valor'])-s.integrate(f, (x, -2, 1))), (c['id'], 'native definite value')
        primitives += 1
print(json.dumps({'estado': 'FAIL' if failures else 'PASS', 'sympy': s.__version__, 'semilla': data['semilla'],
                  'casos': len(data['casos']), 'familias': dict(families), 'estadosRacionales': dict(states),
                  'estadosSimplificadorRacional': dict(simplifier_states),
                  'identidadesYDominiosRacionales': proofs, 'sustitucionesAlgebraicasExactas': observations,
                  'identidadesYDominiosMultivariantes': multivariate_proofs, 'primitivasNativas': primitives, 'presupuestosNativos': conserved,
                  'autopruebasOraculo': 16,
                  'textosCambiados': changed, 'textosIdempotentes': stable, 'fallos': failures,
                  'alcance': 'QQ rational identities and pre-cancellation domains: univariate Sturm counts or identical square-free multivariate polynomials. Other expressions: exact algebraic substitutions only. Native rows, if present, check actual captured MathJax and primitives separately. Finite corpus, no universal percentage; no mobile evidence.'}))
