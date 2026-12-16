"""Independent exact symbolic identities and two-precision numerical regression."""
import json
import sys
from collections import Counter
import sympy as s
import mpmath as mp

assert s.__version__ == '1.14.0'
assert mp.__version__ == '1.3.0'
x = s.Symbol('x', real=True)

def read(e):
    k = e['clase']
    if k == 'literal':
        q = e['numero']['valor']
        assert e['numero']['clase'] == 'racional'
        return s.Rational(int(q['n']), int(q['d']))
    if k == 'simbolo':
        assert e['nombre'] in ('x', 't')
        return x
    if k == 'constante':
        return {'pi': s.pi, 'e': s.E, 'tau': 2*s.pi, 'phi': s.GoldenRatio}[e['nombre']]
    if k in ('suma', 'producto'):
        args = [read(h) for h in e['sumandos' if k == 'suma' else 'factores']]
        return (s.Add if k == 'suma' else s.Mul)(*args)
    if k == 'potencia':
        return read(e['base'])**read(e['exponente'])
    assert k == 'aplicacion', k
    args = [read(h) for h in e['args']]
    f = e['funcion']
    if f == 'potenciaReal': return args[0]**args[1]
    if f == 'nthRoot': return args[0]**(1/args[1])
    if f == 'log': return s.log(args[0])/s.log(args[1])
    return {'sin': s.sin, 'cos': s.cos, 'exp': s.exp, 'sqrt': s.sqrt,
            'abs': s.Abs, 'atan': s.atan, 'cbrt': lambda a:a**s.Rational(1,3)}[f](*args)

def numerical(e, digits):
    value = e.evalf(digits)
    assert value.is_real is not False and value.is_finite is not False
    return mp.mpf(str(value))

def stress_integral(e, a, b, digits):
    with mp.workdps(digits):
        lo, hi = numerical(a, digits), numerical(b, digits)
        f = s.lambdify(x, e, 'mpmath')
        # Split independently by phase rather than replaying LMath's sampler.
        cuts = [lo]
        if hi > 2:
            for k in range(1, 400):
                u = (k*mp.pi/2-1)
                if u > 0:
                    v = mp.root(u, 4)
                    if lo < v < hi: cuts.append(v)
        cuts.append(hi)
        return +mp.quad(f, cuts)

def main(data):
    failures, families, statuses = [], Counter(), Counter()
    identities = primitives = exact_values = numerical_values = native = 0
    for i, row in enumerate(data['rows']):
        try:
            families[row['family']] += 1
            f, op, a, b = (read(row[k]) for k in ('original', 'operator', 'aAST', 'bAST'))
            assert s.simplify(f-op) == 0, 'operator changed the source'
            assert s.simplify(a-read(row['operatorA'])) == 0 and s.simplify(b-read(row['operatorB'])) == 0, 'operator changed the exact bounds'
            identities += 1
            if row.get('expected') == 'domain':
                # At x=2, 5*pi < 17 < 6*pi, so sin(17)<0 and the log is nonreal.
                assert bool(5*s.pi < 17) and bool(17 < 6*s.pi)
                assert f.subs(x, 2).evalf(40).is_real is False
                if row.get('native'):
                    assert 'domain' in row['nativeDiagnostic'].lower() or 'dominio' in row['nativeDiagnostic'].lower()
                else:
                    assert row['area']['tipo'] == 'etiqueta' and row['area']['etiqueta'] == 'Fuera de dominio'
                assert row['body'] is None
                statuses['domain'] += 1
                continue
            if row.get('expected') == 'precision':
                assert a != b and float(a) == float(b)
                assert row['area']['tipo'] == 'fallo' and row['area']['estado'] == 'precision'
                assert row['body'] is None
                statuses['precision'] += 1
                continue
            for key in ('primitive', 'barrow'):
                if row.get(key):
                    assert s.simplify(s.diff(read(row[key]), x)-f) == 0, key+' changed derivative'
                    primitives += 1
            if row.get('unresolved'):
                assert row.get('native') and row['body'] is None
                assert row['unresolved'] in ('presupuesto','precision')
                statuses[row['unresolved']] += 1
                continue
            if not row.get('allowUnsupportedPrimitive') and not row.get('native'):
                assert row['primitive'] is not None, 'lost supported primitive'
            area = row.get('area', {'tipo': 'valor'})
            if area['tipo'] == 'fallo':
                assert row.get('stress') and area['estado'] in ('presupuesto', 'precision')
                assert row['body'] is None
                statuses[area['estado']] += 1
                continue
            assert area['tipo'] == 'valor', area
            if row.get('stress'):
                v1, v2 = stress_integral(f,a,b,60), stress_integral(f,a,b,90)
                with mp.workdps(100):
                    assert abs(v1-v2) <= mp.mpf('1e-45')*(1+abs(v2))
                    expected = v2
            else:
                expected = s.integrate(f, (x, a, b))
            with mp.workdps(100):
                truth = expected if isinstance(expected, mp.mpf) else numerical(expected,100)
                if not row.get('native'):
                    observed = mp.mpf(str(area['valor']))
                    tolerance = max(mp.mpf('1e-300'), abs(truth)*mp.mpf('1e-6')) if truth else mp.mpf('1e-10')
                    assert abs(observed-truth) <= tolerance, ('area', observed, truth)
                body = read(row['body'])
                if row['panel']['conector'] == '=':
                    assert not row.get('stress') and s.simplify(body-expected) == 0, 'false exact value'
                    exact_values += 1
                else:
                    assert row['panel']['conector'] == '\\approx'
                    if truth: assert body != 0, 'nonzero value displayed as zero'
                    printed = numerical(body,100)
                    display_tolerance = abs(truth)*mp.mpf('0.000051') if truth and (abs(truth)<mp.mpf('0.001') or abs(truth)>=mp.mpf('1e21')) else mp.mpf('0.000051')
                    assert abs(printed-truth) <= display_tolerance
                numerical_values += 1
            statuses['value'] += 1
        except Exception as error:
            failures.append({'index': i, 'family': row['family'], 'source': row.get('source'), 'error': str(error)})
    return {'estado': 'FAIL' if failures else 'PASS', 'seed': data.get('seed'), 'cases': len(data['rows']),
            'families': dict(families), 'states': dict(statuses), 'operatorIdentities': identities,
            'primitiveIdentities': primitives, 'exactValues': exact_values, 'numericalValues': numerical_values,
            'failures': failures, 'sympy': s.__version__, 'mpmath': mp.__version__,
            'scope': 'Exact source/operator and derivative identities; exact = claims checked independently. '
                     'Stress rows, when present, use mpmath 60/90-digit phase partitions. '
                     'Native rows check captured MathJax separately; finite corpus, no universal success or mobile claim.'}

if __name__ == '__main__':
    print(json.dumps(main(json.load(sys.stdin))))
