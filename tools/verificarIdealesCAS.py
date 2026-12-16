"""Fresh coordinate elimination, ideal radical and complete real-point reference."""
import json
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tmp/e17/python"))
import sympy as sp
if sp.__version__ != "1.14.0":
    raise RuntimeError("Expected isolated SymPy 1.14.0")


def zero(value):
    value = sp.simplify(value)
    if value.is_zero is not None: return bool(value.is_zero)
    t = sp.Dummy("u")
    return sp.Poly(sp.minpoly(value, t), t).monic() == sp.Poly(t, t)


def same_point(a, b):
    return len(a) == len(b) and all(zero(x-y) for x, y in zip(a, b))


def reference(originales, variables):
    G = sp.groebner(originales, *variables, order="lex", domain=sp.QQ)
    if G.contains(sp.Integer(1)): return G, []
    if not G.is_zero_dimensional: raise ValueError("Expected a finite source ideal")
    additional = []
    for variable in variables:
        order = [v for v in variables if v != variable]+[variable]
        H = sp.groebner(originales, *order, order="lex", domain=sp.QQ)
        eliminants = [sp.Poly(p.as_expr(), variable) for p in H.polys if p.as_expr().free_symbols <= {variable} and not p.is_zero]
        if not eliminants: raise ValueError("Missing independent coordinate eliminant")
        q = eliminants[0]
        for h in eliminants[1:]: q = sp.gcd(q, h)
        additional.append(q.sqf_part().as_expr())
    R = sp.groebner(originales+additional, *variables, order="lex", domain=sp.QQ)
    all_points = sp.solve_poly_system([p.as_expr() for p in R.polys], *variables, strict=True)
    points = [p for p in (all_points or []) if all(v.is_real is True for v in p)]
    if any(any(v.is_real is None for v in p) for p in (all_points or [])):
        raise ValueError("Reference cannot decide real membership exactly")
    return R, points


def check(c):
    variables = sp.symbols(c["variables"])
    source = [sp.sympify(s.replace("^", "**"), locals=dict(zip(c["variables"], variables)), rational=True) for s in c["originales"]]
    R, expected = reference(source, variables)
    p = c["propuesta"]
    provided = []
    for polynomial in p["radical"]:
        provided.append(sum(sp.Rational(t["coeficiente"])*sp.prod(v**k for v, k in zip(variables, t["exponentes"])) for t in polynomial))
    # Compare the canonical basis itself, rather than just the points that the
    # offered ideal happens to have. Complex components must also be retained.
    good = len(provided) == len(R.polys) and all(sp.Poly(a-b.as_expr(), *variables).is_zero for a, b in zip(provided, R.polys))
    obtained = []
    if p["tipo"] == "finitas":
        t = sp.Dummy("alpha", real=True)
        q = sp.Poly(sum(sp.Rational(v)*t**i for i, v in enumerate(p["polinomio"])), t)
        roots = q.sqf_part().real_roots()
        good = good and len(roots) == len(p["raices"]) and len(p["coordenadas"]) == len(variables)
        for root, interval in zip(roots, p["raices"]):
            good = good and bool(sp.Rational(interval["a"]) < root <= sp.Rational(interval["b"]))
            point = tuple(sp.simplify(sum(sp.Rational(v)*root**i for i, v in enumerate(coordinate))) for coordinate in p["coordenadas"])
            good = good and all(zero(f.subs(dict(zip(variables, point)))) for f in source)
            obtained.append(point)
    else:
        good = good and p["tipo"] == "vacio" and R.contains(sp.Integer(1))
    good = good and len(expected) == len(obtained) and all(any(same_point(a, b) for b in obtained) for a in expected) and all(any(same_point(a, b) for b in expected) for a in obtained)
    host = c.get("host")
    if host:
        projected = [tuple(float(v.evalf(40)) for v in p) for p in expected]
        close = lambda a, b: len(a) == len(b) and all(abs(x-y) <= 1e-9*max(1, abs(y)) for x, y in zip(a, b))
        good = good and host["completo"] is True and len(host["puntos"]) == len(projected) and all(any(close(p,q) for q in projected) for p in host["puntos"])
    return dict(correcta=bool(good),soluciones=len(expected),radical=[str(p.as_expr()) for p in R.polys])


if __name__ == "__main__":
    print(json.dumps(dict(sympy=sp.__version__,resultados=[check(c) for c in json.load(sys.stdin)])))
