"""Independent proposed-identity checker, separate from input-only oracles.

SymPy proves values under declared real assumptions. An AST evaluator preserves
every written subexpression when checking domains at exact rational samples;
it never simplifies a quotient or a zero product before checking its children.
Sample agreement is reported as samples, never as a universal domain proof.
"""
import ast
import json
import sys
import sympy as s


def expression(text, x, sample=None):
    source = text.replace('^', '**')

    def visit(n):
        if isinstance(n, ast.Constant) and isinstance(n.value, (int, float)):
            return s.Rational(ast.get_source_segment(source, n))
        if isinstance(n, ast.Name):
            return {'x': x if sample is None else sample, 'pi': s.pi, 'e': s.E}[n.id]
        if isinstance(n, ast.UnaryOp) and isinstance(n.op, (ast.USub, ast.UAdd)):
            v = visit(n.operand)
            return -v if isinstance(n.op, ast.USub) else v
        if isinstance(n, ast.BinOp):
            a, b = visit(n.left), visit(n.right)
            if isinstance(n.op, ast.Add):
                return a + b
            if isinstance(n.op, ast.Sub):
                return a - b
            if isinstance(n.op, ast.Mult):
                return a * b
            if isinstance(n.op, ast.Div):
                if sample is not None and b == 0:
                    raise ValueError('zero denominator')
                return a / b
            if isinstance(n.op, ast.Pow):
                if sample is not None and a == 0 and b <= 0:
                    raise ValueError('zero power')
                return a ** b
        if isinstance(n, ast.Call) and isinstance(n.func, ast.Name):
            args = [visit(a) for a in n.args]
            f, a = n.func.id, args[0]
            if sample is not None:
                if f in ('ln', 'log') and a <= 0:
                    raise ValueError('log argument')
                if f == 'log' and len(args) == 2 and (args[1] <= 0 or args[1] == 1):
                    raise ValueError('log base')
                if f == 'sqrt' and a < 0:
                    raise ValueError('sqrt')
                if f in ('asin', 'acos') and abs(a) > 1:
                    raise ValueError('inverse trig')
                if f in ('asec', 'acsc') and abs(a) < 1:
                    raise ValueError('inverse reciprocal trig')
                if f == 'acosh' and a < 1:
                    raise ValueError('acosh')
                if f == 'atanh' and abs(a) >= 1:
                    raise ValueError('atanh')
                if f in ('csch', 'coth') and a == 0:
                    raise ValueError('hyperbolic pole')
                if f in ('tan', 'sec') and s.cos(a) == 0:
                    raise ValueError('cosine pole')
                if f in ('cot', 'csc') and s.sin(a) == 0:
                    raise ValueError('sine pole')
            if f == 'cbrt':
                return s.real_root(a, 3)
            if f == 'acot':
                # LMath uses the continuous real branch (0, pi), including x<0.
                return s.pi / 2 - s.atan(a)
            if f == 'expm1':
                return s.exp(a) - 1
            if f in ('ln', 'log'):
                return s.log(*args)
            if f == 'abs':
                return s.Abs(a)
            return getattr(s, f)(*args)
        raise ValueError('unsupported AST')

    value = visit(ast.parse(source, mode='eval').body)
    if sample is not None and (value.is_real is not True or value.is_finite is not True):
        raise ValueError('not a finite real value')
    return value


def sample_value(text, x, p):
    try:
        return expression(text, x, p)
    except (ValueError, ZeroDivisionError):
        return None


def check(c):
    sign = c.get('signo')
    x = s.Symbol('x', **({'positive': True} if sign == 'positivo' else {'nonnegative': True} if sign == 'noNegativo' else {'real': True}))
    a, b = expression(c['original'], x), expression(c['resultado'], x)
    difference = s.simplify(s.trigsimp(s.expand_log(a) - s.expand_log(b)))
    symbolic = difference == 0
    if not symbolic:
        # Split a real variable by sign without force=True or complex log rules.
        # Zero, including missing values, is checked on the original AST below.
        positive = s.Symbol('u', positive=True)
        branches = [positive] if sign == 'positivo' else [positive, -positive]
        symbolic = all(s.simplify(s.trigsimp(s.expand_log(expression(c['original'], u)) -
                                            s.expand_log(expression(c['resultado'], u)))) == 0 for u in branches)
    witnesses, samples = [], 0
    for p in map(s.Rational, c['muestras']):
        if sign == 'positivo' and p <= 0 or sign == 'noNegativo' and p < 0:
            continue
        u, v = sample_value(c['original'], x, p), sample_value(c['resultado'], x, p)
        samples += 1
        if (u is None) != (v is None):
            witnesses.append({'x': str(p), 'tipo': 'dominio'})
        elif u is not None:
            d = s.simplify(u - v)
            if d != 0 and abs(s.N(d, 60)) > s.Rational(1, 10**50):
                witnesses.append({'x': str(p), 'tipo': 'valor'})
    return {'valorSimbolicoDemostrado': symbolic, 'muestrasExactasDominio': samples, 'contraejemplos': witnesses}


if __name__ == '__main__':
    assert s.__version__ == '1.14.0', 'Reference version must be SymPy 1.14.0'
    print(json.dumps({'sympy': s.__version__, 'resultados': [check(c) for c in json.load(sys.stdin)]}))
