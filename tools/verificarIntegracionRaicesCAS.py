"""Independent exact derivative trace and original-domain check with SymPy."""
import json
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tmp/e17/python"))
import sympy as sp
if sp.__version__ != "1.14.0":
    raise RuntimeError("Expected isolated SymPy 1.14.0")
x, a = sp.symbols("x a")


def original(text):
    raw = sp.sympify(text.replace("^", "**"), locals={"x": x}, evaluate=False, rational=True)
    exclusions = []

    def visit(e):
        if e.is_Rational or e == x:
            return e
        if e.is_Add or e.is_Mul:
            children = [visit(c) for c in e.args]
            return sum(children) if e.is_Add else sp.prod(children)
        if e.is_Pow and e.exp.is_Integer:
            base = visit(e.base)
            if e.exp <= 0:
                n, _ = sp.fraction(sp.cancel(base))
                if n == 0:
                    raise ValueError("Empty original domain")
                exclusions.append(sp.Poly(n, x, domain=sp.QQ))
            return base ** e.exp
        raise ValueError("Outside admitted univariate rational expressions")

    return sp.cancel(visit(raw)), exclusions


def poly(coeffs):
    return sp.Poly(sum(sp.Rational(c) * x**i for i, c in enumerate(coeffs)), x, domain=sp.QQ)


def holes(polys):
    product = sp.prod(p.as_expr() for p in polys)
    return sp.Poly(product, x, domain=sp.QQ).sqf_part().monic()


def check(c):
    try:
        source, excluded = original(c["original"])
    except ValueError:
        return dict(correcta=c["admitido"] is False, dominio="rechazado")
    if not c["admitido"]:
        return dict(correcta=False, dominio="admitido")
    v, h = c["propuesta"], c["propuesta"]["hermite"]
    if v["tipo"] != "primitiva-racional-raices" or v["identidad"] != "derivada-real-en-dominio-original":
        return dict(correcta=False)
    if h["variable"] != "x" or h["metodo"] != "hermite-bezout-libre-de-cuadrados" or h["identidad"] != "integrando=derivada(polinomio+racional)+resto":
        return dict(correcta=False)
    P = poly(h["polinomio"])
    nA, dA = poly(h["racional"]["numerador"]), poly(h["racional"]["denominador"])
    N, S = poly(h["resto"]["numerador"]), poly(h["resto"]["denominador"])
    offered_holes = [poly(p) for p in h["exclusiones"]]
    if any(p.is_zero for p in offered_holes) or holes(excluded) != holes(offered_holes) or P.nth(0) != 0:
        return dict(correcta=False, dominio="agujeros o constante distintos")
    source_den = sp.Poly(sp.fraction(source)[1], x, domain=sp.QQ)
    for n, d in ((nA, dA), (N, S)):
        if d.is_zero or d.LC() != 1 or n.degree() >= d.degree() or sp.gcd(n, d).degree() != 0 or not sp.rem(source_den, d).is_zero:
            return dict(correcta=False)
    if sp.gcd(S, S.diff()).degree() != 0:
        return dict(correcta=False, estructura="resto no libre de cuadrados")
    A = nA.as_expr()/dA.as_expr()
    if sp.cancel(sp.diff(P.as_expr()+A, x)+N.as_expr()/S.as_expr()-source) != 0:
        return dict(correcta=False, identidad="Hermite falsa")
    log = v["logaritmos"]
    if N.is_zero:
        return dict(correcta=log is None, traza="0")
    if log is None:
        return dict(correcta=False)
    r, q = poly(log["residuos"]), poly(log["cociente"])
    if r*S.diff()-N != q*S:
        return dict(correcta=False, identidad="congruencia falsa")
    # Independent full rational RootSum trace, not substitution of N/S or
    # regeneration of the proposed inverse/certificate. This includes all
    # complex roots; rational coefficients imply conjugate-pair reality.
    trace = sp.RootSum(S.as_expr(), sp.Lambda(a, r.as_expr().subs(x, a)/(x-a)), x=x)
    derivative = sp.cancel(sp.diff(P.as_expr()+A, x) + trace)
    good = sp.cancel(derivative-source) == 0
    return dict(correcta=bool(good), traza=str(trace), grado=S.degree())


if __name__ == "__main__":
    results = []
    for case in json.load(sys.stdin):
        try:
            results.append(check(case))
        except (ValueError, TypeError, ZeroDivisionError, sp.PolynomialError) as error:
            results.append(dict(correcta=False, error=str(error)))
    json.dump(dict(sympy=sp.__version__, resultados=results), sys.stdout)
