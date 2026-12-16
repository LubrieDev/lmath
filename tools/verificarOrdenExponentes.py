"""Independent exact sum-order regression. No floating degree comparison."""
import ast
import json
import sys
from collections import Counter
from fractions import Fraction
import sympy as sp

def number(n):
    if isinstance(n, ast.Name) and n.id in ('pi', 'e'):
        return sp.pi if n.id == 'pi' else sp.E
    if isinstance(n, ast.Call) and n.func.id in ('sqrt', 'cbrt'):
        return sp.root(number(n.args[0]), 2 if n.func.id == 'sqrt' else 3)
    if isinstance(n, ast.Constant) and isinstance(n.value, int):
        return Fraction(n.value)
    if isinstance(n, ast.UnaryOp):
        return -number(n.operand) if isinstance(n.op, ast.USub) else number(n.operand)
    if isinstance(n, ast.BinOp):
        a, b = number(n.left), number(n.right)
        if isinstance(n.op, ast.Div): return a/b
        if isinstance(n.op, ast.Add): return a+b
        if isinstance(n.op, ast.Sub): return a-b
        if isinstance(n.op, ast.Mult): return a*b
    raise ValueError(ast.dump(n))

def degree(n):
    if isinstance(n, ast.Name):
        assert n.id in ('x', 'pi', 'e')
        return Fraction(1 if n.id == 'x' else 0)
    if isinstance(n, ast.Constant): return Fraction(0)
    if isinstance(n, ast.UnaryOp): return degree(n.operand)
    if isinstance(n, ast.BinOp):
        if isinstance(n.op, ast.Mult): return degree(n.left)+degree(n.right)
        if isinstance(n.op, ast.Div): return degree(n.left)-degree(n.right)
        if isinstance(n.op, ast.Pow): return degree(n.left)*number(n.right)
    if isinstance(n, ast.Call):
        assert n.func.id in ('sqrt', 'cbrt')
        return degree(n.args[0]) / (2 if n.func.id == 'sqrt' else 3)
    raise ValueError(ast.dump(n))

def terms(n, sign=1):
    if isinstance(n, ast.UnaryOp):
        return terms(n.operand, -sign if isinstance(n.op, ast.USub) else sign)
    if isinstance(n, ast.BinOp) and isinstance(n.op, (ast.Add, ast.Sub)):
        return terms(n.left, sign)+terms(n.right, -sign if isinstance(n.op, ast.Sub) else sign)
    return [(sign, n)]

def source(s):
    return ast.parse(s.replace('^', '**'), mode='eval').body

def expressions(s):
    x = sp.Symbol('x', positive=True)
    return sp.sympify(s.replace('^', '**'), locals={'x': x, 'pi': sp.pi, 'e': sp.E, 'sqrt': sp.sqrt, 'cbrt': lambda z:z**sp.Rational(1,3)})

def main(cases):
    term_checks = 0
    for c in cases:
        original = source(c['entrada'])
        for key in ('texto', 'presentacion', 'normal') + (('productivo',) if c.get('productivo') else ()):
            result = source(c[key])
            degrees = [degree(n) for _, n in terms(result)]
            assert degrees == sorted(degrees, reverse=True), (key, c, degrees)
            assert sp.simplify(expressions(c['entrada'])-expressions(c[key])) == 0, (key, c)
            if key in ('texto', 'presentacion'):
                # Exact multiplicities of signed terms; no combining equivalently
                # powered but differently written terms in this formatting pass.
                signature = lambda s: Counter(str(sign*expressions(ast.unparse(n))) for sign, n in terms(s))
                assert signature(original) == signature(result), (key, c)
                details = lambda s: Counter(ast.dump(n) for n in ast.walk(s) if isinstance(n, ast.Call)
                    or isinstance(n, ast.BinOp) and isinstance(n.op, ast.Pow))
                assert details(original) == details(result), (key, c)
            term_checks += len(terms(result))
    return {'estado':'PASS', 'sympy':sp.__version__, 'casos':len(cases), 'terminosComprobados':term_checks}

if __name__ == '__main__':
    print(json.dumps(main(json.load(sys.stdin))))
