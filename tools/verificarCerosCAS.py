"""Independent original-domain admission and multivariate square-free reference."""
import json
import math
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tmp/e17/python"))
import sympy as sp
if sp.__version__ != "1.14.0":
    raise RuntimeError("Expected isolated SymPy 1.14.0")
x, y, z = variables = sp.symbols("x y z")


def total(text):
    raw = sp.sympify(text.replace("^", "**"), locals=dict(zip(("x", "y", "z"), variables)), evaluate=False, rational=True)

    def visit(e):
        if e.is_Rational:
            return e
        if e in variables:
            return e
        if e.is_Add:
            return sum(visit(a) for a in e.args)
        if e.is_Mul:
            # Visit ALL children even when a previous one has evaluated to zero.
            return sp.prod([visit(a) for a in e.args])
        if e.is_Pow:
            base = visit(e.base)
            if not e.exp.is_Integer:
                raise ValueError("Noninteger original power")
            if e.exp <= 0 and (base.free_symbols or base == 0):
                raise ValueError("Partial original power")
            return base ** e.exp
        raise ValueError("Outside total Q polynomials")

    return sp.Poly(visit(raw), *variables, domain=sp.QQ)


def check(c):
    try:
        source = total(c["original"])
    except ValueError:
        return dict(correcta=c["admitido"] is False, dominio="rechazado")
    if not c["admitido"]:
        return dict(correcta=False, dominio="total")
    v = c["propuesta"]
    reduced = total(v["reducida"])
    unit = sp.Rational(v["unidad"])
    if v["tipo"] == "todo":
        return dict(correcta=source.is_zero and reduced.is_zero and unit == 0 and not v["factores"])
    if v["tipo"] != "producto" or unit == 0 or source.is_zero:
        return dict(correcta=False)
    powered, product = unit, sp.Integer(1)
    factors = []
    for f in v["factores"]:
        degree = f["multiplicidad"]
        if type(degree) is not int or degree < 1:
            return dict(correcta=False)
        factor = total(f["expresion"]).as_expr()
        factors.append(factor)
        powered *= factor ** degree
        product *= factor
    good = sp.Poly(source.as_expr()-powered, *variables).is_zero and sp.Poly(reduced.as_expr()-product, *variables).is_zero
    good = good and source.sqf_part().monic() == reduced.sqf_part().monic()
    host = c.get("host")
    if host:
        evaluators = [sp.lambdify(variables, f, "math") for f in factors]
        gradients = [[sp.lambdify(variables, sp.diff(f, a), "math") for a in variables] for f in factors]
        good = good and host["triangulos"] > 0 and len(host["puntos"]) > 0
        for row in host["puntos"]:
            point, normal = row["p"], row["n"]
            unit_length = math.sqrt(sum(a*a for a in normal))
            normals = []
            for evaluate, derivative in zip(evaluators, gradients):
                if abs(evaluate(*point)) < 2e-5:
                    grad = [d(*point) for d in derivative]
                    length = math.sqrt(sum(a*a for a in grad))
                    if length > 1e-10:
                        normals.append(abs(sum(a*b for a, b in zip(normal, grad)) / length))
            good = good and abs(unit_length-1) < 1e-6 and any(a > 1-1e-5 for a in normals)
    return dict(correcta=bool(good),libre=str(source.sqf_part().monic().as_expr()))


results = []
for case in json.load(sys.stdin):
    try:
        results.append(check(case))
    except (ValueError, TypeError, ZeroDivisionError) as error:
        results.append(dict(correcta=False,error=str(error)))
json.dump(dict(sympy=sp.__version__,resultados=results), sys.stdout)
