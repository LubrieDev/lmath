"""Proposed differential-result checks using a separate symbolic CAS.

Original ASTs are evaluated before simplifying any zero, quotient or power.
Local domain samples supplement, rather than replace, the native certificates.
"""
import ast
import json
import sys
import sympy as s


def expression(text, variables, point=None):
    source = text.replace('^', '**')

    def visit(n):
        if isinstance(n, ast.Constant) and isinstance(n.value, (int, float)):
            return s.Rational(ast.get_source_segment(source, n))
        if isinstance(n, ast.Name):
            return {'pi': s.pi, 'e': s.E}.get(n.id, (point or variables).get(n.id))
        if isinstance(n, ast.UnaryOp):
            a = visit(n.operand)
            return -a if isinstance(n.op, ast.USub) else a
        if isinstance(n, ast.BinOp):
            a, b = visit(n.left), visit(n.right)
            if isinstance(n.op, ast.Add):
                return a + b
            if isinstance(n.op, ast.Sub):
                return a - b
            if isinstance(n.op, ast.Mult):
                return a * b
            if isinstance(n.op, ast.Div):
                if point is not None and b == 0:
                    raise ValueError('zero denominator')
                return a / b
            if isinstance(n.op, ast.Pow):
                if point is not None and a == 0 and b <= 0:
                    raise ValueError('zero power')
                if b.is_Rational and b.q > 1 and b.q % 2:
                    return s.real_root(a, b.q) ** b.p
                return a ** b
        if isinstance(n, ast.Call):
            args = [visit(a) for a in n.args]
            f, a = n.func.id, args[0]
            if point is not None:
                if f == 'log' and (a <= 0 or args[1] <= 0 or args[1] == 1):
                    raise ValueError('log domain')
                if f == 'sqrt' and a < 0 or f in ('asin', 'acos') and abs(a) > 1:
                    raise ValueError('closed domain')
                if f in ('asec', 'acsc') and abs(a) < 1 or f == 'acosh' and a < 1:
                    raise ValueError('inverse domain')
                if f == 'atanh' and abs(a) >= 1 or f in ('csch', 'coth') and a == 0:
                    raise ValueError('open domain')
                if f == 'acoth' and abs(a) <= 1 or f == 'asech' and not 0 < a <= 1 or f == 'acsch' and a == 0:
                    raise ValueError('reciprocal inverse real domain')
                if f in ('tan', 'sec') and s.cos(a) == 0 or f in ('cot', 'csc') and s.sin(a) == 0:
                    raise ValueError('trigonometric pole')
            if f == 'cbrt':
                return s.real_root(a, 3)
            if f == 'acot':
                return s.pi / 2 - s.atan(a)
            if f in ('asec', 'acsc'):
                return (s.acos if f == 'asec' else s.asin)(1 / a)
            if f == 'expm1':
                return s.exp(a) - 1
            if f == 'ceil':
                return s.ceiling(a)
            if f == 'potenciaReal':
                b = args[1]
                if point is not None and (a == 0 and b <= 0 or a < 0 and b.is_integer is not True):
                    raise ValueError('principal real power')
                return a ** b
            if f == 'nthRoot':
                b = args[1]
                if point is not None and b == 0:
                    raise ValueError('zero index')
                if b.is_Integer and b % 2:
                    return s.real_root(a, b)
                return a ** (1 / b)
            if f == 'hypot':
                return s.sqrt(sum(v ** 2 for v in args))
            if f == 'abs':
                return s.Abs(a)
            return getattr(s, f)(*args)
        raise ValueError('unsupported AST')

    v = visit(ast.parse(source, mode='eval').body)
    if point is not None and (v.is_real is not True or v.is_finite is not True):
        raise ValueError('not a finite real value')
    return v


def reference(c, variables):
    fs = [expression(t, variables) for t in c['originales']]
    vs = [variables[v] for v in c['variables']]
    op = c['operacion']
    if op == 'derivada':
        return [[s.diff(fs[0], vs[0], c['orden'])]]
    if op == 'gradiente':
        return [[s.diff(fs[0], v) for v in vs]]
    if op == 'jacobiano':
        return [[s.diff(f, v) for v in vs] for f in fs]
    if op == 'hessiano':
        return [[s.diff(fs[0], u, v) for v in vs] for u in vs]
    f, (x, y) = fs[0], vs
    fx, fy = s.diff(f, x), s.diff(f, y)
    first = -fx / fy
    if c['orden'] == 1:
        return [[first]]
    second = -(s.diff(f, x, x) + 2 * s.diff(f, x, y) * first + s.diff(f, y, y) * first ** 2) / fy
    return [[first, second]]


def prove(a, b):
    difference = s.simplify(s.trigsimp(a - b))
    if difference == 0:
        return True
    if difference.is_number:
        return False
    if difference.has(s.sin, s.cos, s.tan, s.cot, s.sec, s.csc) and s.trigsimp(difference, method='fu') == 0:
        return True
    # The default heuristic can expand a shifted argument yet leave tanh^2 +
    # sech^2 untouched. Exponential definitions give a separate exact proof.
    definitions = {
        s.sinh: lambda z: (s.exp(z) - s.exp(-z)) / 2,
        s.cosh: lambda z: (s.exp(z) + s.exp(-z)) / 2,
        s.tanh: lambda z: (s.exp(2*z) - 1) / (s.exp(2*z) + 1),
        s.coth: lambda z: (s.exp(2*z) + 1) / (s.exp(2*z) - 1),
        s.sech: lambda z: 2*s.exp(z) / (s.exp(2*z) + 1),
        s.csch: lambda z: 2*s.exp(z) / (s.exp(2*z) - 1),
    }
    if difference.has(*definitions):
        expanded = difference.replace(lambda v: v.func in definitions, lambda v: definitions[v.func](*v.args))
        return s.simplify(expanded) == 0
    return False


def check(c):
    positive = {v: s.Symbol(v, positive=True) for v in 'xyz'}
    real = {v: s.Symbol(v, real=True) for v in 'xyz'}
    expected, expected_real = reference(c, positive), reference(c, real)
    proposed = [[expression(t, positive) for t in row] for row in c['resultados']]
    symbolic = all(prove(a, b) for u, v in zip(expected, proposed) for a, b in zip(u, v))
    exact, numeric, by_definition, failures = 0, 0, 0, []
    points = [s.Rational(t) for t in ('-3/2', '-3/4', '-1/2', '-1/4', '-1/8', '0', '1/4', '1/2', '3/4', '3/2', '5/2')]
    for x in points:
        point = {'x': x, 'y': s.Rational(3, 2), 'z': s.Rational(2, 3)}
        try:
            for text in c['originales']:
                expression(text, real, point)
            for h in c['condiciones']:
                q = expression(h['expr'], real, point)
                valid = {'positivo': lambda: q > 0, 'noNegativo': lambda: q >= 0, 'noCero': lambda: q != 0, 'acotado': lambda: abs(q) <= 1}[h['tipo']]()
                if not valid:
                    raise ValueError('outside declared regular domain')
        except (ValueError, ZeroDivisionError, TypeError):
            continue
        for row, texts in zip(expected_real, c['resultados']):
            for a, text in zip(row, texts):
                try:
                    b = expression(text, real, point)
                    ref = a.subs({real[v]: value for v, value in point.items()})
                    d = s.simplify(ref - b)
                    # SymPy represents real_root(x**3,3) as Abs(x)*sign(x**3).
                    # Substituting zero into its formal differentiated factors
                    # gives 0, although the derivative of the whole function is
                    # 1 there. Resolve such points from the derivative definition
                    # with two exact one-sided limits of the ORIGINAL, never
                    # with the proposed answer or a numerical tolerance.
                    if d != 0 and c['operacion'] == 'derivada' and c['orden'] == 1:
                        original = expression(c['originales'][0], real)
                        if original.has(s.sign):
                            variable = real[c['variables'][0]]
                            frozen = original.subs({real[v]: value for v, value in point.items() if real[v] != variable})
                            center = point[c['variables'][0]]
                            quotient = (frozen - expression(c['originales'][0], real, point)) / (variable - center)
                            left = s.limit(quotient, variable, center, dir='-')
                            right = s.limit(quotient, variable, center, dir='+')
                            if left.is_finite is True and s.simplify(left - right) == 0:
                                d = s.simplify(left - b)
                                by_definition += 1
                    if d == 0:
                        exact += 1
                    elif d.is_finite is False or abs(s.N(d, 120)) > s.Rational(1, 10 ** 100):
                        failures.append({'x': str(x), 'tipo': 'valor'})
                    else:
                        numeric += 1
                except (ValueError, ZeroDivisionError, TypeError):
                    failures.append({'x': str(x), 'tipo': 'dominio-de-la-propuesta'})
    return {'simbolica': symbolic, 'identidades': sum(map(len, proposed)), 'puntosExactos': exact, 'puntos120Digitos': numeric, 'puntosPorDefinicion': by_definition, 'contraejemplos': failures}


if __name__ == '__main__':
    assert s.__version__ == '1.14.0'
    print(json.dumps({'sympy': s.__version__, 'resultados': [check(c) for c in json.load(sys.stdin)]}))
