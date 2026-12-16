"""Independent real convergence, constant definedness and definite values."""
import ast
import json
import sys
from verificarConvergenciaCAS import sp, x, fraction_and_domain
from verificarPrimitivasCAS import defined as primitive_defined, read as read_primitive

def read(text):
    return sp.sympify(text.replace("^", "**"), locals=dict(pi=sp.pi, e=sp.E, log=sp.log, ln=sp.log, sqrt=sp.sqrt, atan=sp.atan), rational=True)
def constant_defined(text):
    source = text.replace("^", "**")
    def nonzero(a):
        return a.is_zero is False or sp.simplify(a).is_zero is False
    def visit(n):
        if isinstance(n, ast.Constant): return sp.Rational(ast.get_source_segment(source, n))
        if isinstance(n, ast.Name) and n.id in ("pi", "e"): return dict(pi=sp.pi, e=sp.E)[n.id]
        if isinstance(n, ast.UnaryOp):
            a = visit(n.operand)
            return -a if isinstance(n.op, ast.USub) else a
        if isinstance(n, ast.BinOp):
            a, b = visit(n.left), visit(n.right)
            if isinstance(n.op, ast.Add): return a+b
            if isinstance(n.op, ast.Sub): return a-b
            if isinstance(n.op, ast.Mult): return a*b
            if isinstance(n.op, ast.Div):
                if not nonzero(b): raise ValueError("division by zero")
                return a/b
            if isinstance(n.op, ast.Pow):
                if not b.is_Integer or b <= 0 and not nonzero(a): raise ValueError("invalid power")
                return a**b
        if isinstance(n, ast.Call) and isinstance(n.func, ast.Name):
            args = [visit(h) for h in n.args]
            if n.func.id in ("log", "ln"):
                if args[0].is_positive is not True: raise ValueError("nonpositive logarithm")
                if len(args)>1 and (args[1].is_positive is not True or not nonzero(args[1]-1)): raise ValueError("invalid logarithm base")
                return sp.log(*args)
            if n.func.id == "sqrt":
                if args[0].is_nonnegative is not True: raise ValueError("nonreal root")
                return sp.sqrt(*args)
            if n.func.id == "atan": return sp.atan(*args)
        raise ValueError("unsupported constant syntax")
    try:
        v = visit(ast.parse(source, mode="eval").body)
        return v.is_real is True and v.is_finite is True
    except (ValueError, ZeroDivisionError):
        return False

def check(c):
    N, D, P, H = fraction_and_domain(c["original"])
    a, b = (sp.sympify(v) for v in [c["inferior"], c["superior"]])
    lo, hi = (a, b) if a <= b else (b, a)
    tail = lo == -sp.oo or hi == sp.oo
    converges = P.count_roots(lo, hi) == 0 and (not tail or N.is_zero or D.degree()-N.degree()>1)
    if not converges: return dict(converge=False, definida=None, correcta=False)
    defined = constant_defined(c["valor"])
    if not defined: return dict(converge=True, definida=False, correcta=False)
    reference = sp.integrate(N.as_expr()/D.as_expr(), (x, a, b))
    proposed = read(c["valor"])
    delta = sp.simplify(sp.expand_log(proposed-reference, force=True))
    correct = delta == 0
    primitive_result = None
    if "primitiva" in c:
        primitive = read_primitive(c["primitiva"])
        formal = sp.expand_log(primitive, force=True).replace(
            lambda h: h.func is sp.log and len(h.args) == 1 and h.args[0].func is sp.Abs,
            lambda h: sp.log(h.args[0].args[0]))
        derivative = sp.cancel(sp.diff(formal, x)-N.as_expr()/D.as_expr(), extension=True) == 0
        forward = a < b
        lower = sp.limit(primitive, x, a, dir="+" if forward else "-")
        upper = sp.limit(primitive, x, b, dir="-" if forward else "+")
        finite = lower.is_finite is True and upper.is_finite is True
        matches = sp.simplify(sp.expand_log(upper-lower-proposed, force=True)) == 0
        continuous = True
        for hole in H.real_roots():
            if lo <= hole <= hi:
                left, right = sp.limit(primitive, x, hole, dir="-"), sp.limit(primitive, x, hole, dir="+")
                continuous = continuous and primitive_defined(c["primitiva"], hole) and left.is_finite is True and sp.simplify(left-right) == 0
        primitive_result = dict(derivada=derivative, extremosFinitos=finite, valor=matches, extensionContinua=continuous)
        correct = correct and derivative and finite and matches and continuous
    return dict(converge=True, definida=True, correcta=correct, referencia=str(reference),
                primitiva=primitive_result,
                diferencia=None if correct else str(delta), errorNumerico=str(sp.N(proposed-reference, 60)))
print(json.dumps(dict(sympy=sp.__version__, resultados=[check(c) for c in json.load(sys.stdin)])))
