"""Independent Q(x) domain walk and exact real-root counts with SymPy."""
import ast
import json
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tmp/e17/python"))
import sympy as sp
if sp.__version__ != "1.14.0":
    raise RuntimeError("Expected isolated SymPy 1.14.0")
x = sp.Symbol("x", real=True)

def fraction_and_domain(text):
    source = text.replace("^", "**")
    exclusions = []
    def exclude(a):
        exclusions.append(sp.Poly(sp.cancel(a).as_numer_denom()[0], x))
    def visit(n):
        if isinstance(n, ast.Constant):
            return sp.Rational(ast.get_source_segment(source, n))
        if isinstance(n, ast.Name) and n.id == "x":
            return x
        if isinstance(n, ast.UnaryOp):
            a = visit(n.operand)
            return -a if isinstance(n.op, ast.USub) else a
        if isinstance(n, ast.BinOp):
            a, b = visit(n.left), visit(n.right)
            if isinstance(n.op, ast.Add): return a + b
            if isinstance(n.op, ast.Sub): return a - b
            if isinstance(n.op, ast.Mult): return a * b
            if isinstance(n.op, ast.Div):
                exclude(b)
                return a / b
            if isinstance(n.op, ast.Pow):
                if not b.is_Integer: raise ValueError("noninteger exponent")
                if b <= 0: exclude(a)
                return a ** b
        raise ValueError("unsupported rational syntax")
    value = visit(ast.parse(source, mode="eval").body)
    N, D = map(lambda a: sp.Poly(a, x), sp.cancel(value).as_numer_denom())
    if any(p.is_zero for p in exclusions): raise ValueError("empty domain")
    H = sp.Poly(1, x)
    for p in exclusions:
        H = sp.lcm(H, p.sqf_part())
    P = D.sqf_part()
    return N, D, P, H.exquo(sp.gcd(H, P))

def check(c):
    N, D, P, H = fraction_and_domain(c["original"])
    a, b = (sp.sympify(v) for v in [c["inferior"], c["superior"]])
    orientacion = 1 if a < b else -1 if a > b else 0
    lo, hi = (a, b) if a <= b else (b, a)
    polos = int(P.count_roots(lo, hi))
    removibles = int(H.count_roots(lo, hi))
    orden = None if N.is_zero else int(D.degree() - N.degree())
    cola = lo == -sp.oo or hi == sp.oo
    divergente = polos > 0 or cola and orden is not None and orden <= 1
    tipo = "divergente" if divergente else "impropia-convergente" if cola or removibles else "propia"
    expected = dict(tipo=tipo, absoluta=not divergente, orientacion=orientacion, ordenDecaimiento=orden,
                    polosEnIntervalo=polos, removiblesEnIntervalo=removibles,
                    polosGlobales=int(P.count_roots(-sp.oo, sp.oo)), removiblesGlobales=int(H.count_roots(-sp.oo, sp.oo)))
    host_ok = None
    if c.get("hostValor") is not None:
        exact = sp.integrate(N.as_expr()/D.as_expr(), (x, a, b))
        host_ok = abs(float(exact.evalf(40)) - c["hostValor"]) <= 1e-8
    return dict(esperado=expected, correcta=expected == c["propuesta"], hostValorCorrecto=host_ok)
if __name__ == "__main__":
    print(json.dumps(dict(sympy=sp.__version__, resultados=[check(c) for c in json.load(sys.stdin)])))
