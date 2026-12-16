"""Independent source algebraization, real elimination and original-domain checks."""
import ast
import json
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tmp/e17/python"))
import sympy as sp
if sp.__version__ != "1.14.0":
    raise RuntimeError("Expected isolated SymPy 1.14.0")


def zero(value):
    value = sp.simplify(value)
    if value.is_zero is not None:
        return bool(value.is_zero)
    # Every admitted expression is real algebraic. A zero minimal polynomial
    # is an exact fallback, rather than a tolerance or a floating comparison.
    u = sp.Dummy("u")
    return sp.Poly(sp.minpoly(value, u), u).monic() == sp.Poly(u, u)


def nonnegative(value):
    value = sp.simplify(value)
    if value.is_nonnegative is not None:
        return bool(value.is_nonnegative)
    root = sp.to_number_field(value).to_root(radicals=False)
    if root.is_nonnegative is None:
        raise ValueError("Reference could not decide an algebraic sign exactly")
    return bool(root.is_nonnegative)


def parse(text):
    source = text.replace("^", "**")
    return source, ast.parse(source, mode="eval").body


class Undefined(ValueError):
    pass


def walk(parsed, environment, definitions=None):
    source, tree = parsed
    def visit(n):
        if isinstance(n, ast.Constant):
            return sp.Rational(ast.get_source_segment(source, n))
        if isinstance(n, ast.Name):
            return environment[n.id]
        if isinstance(n, ast.UnaryOp):
            a = visit(n.operand)
            return -a if isinstance(n.op, ast.USub) else a
        if isinstance(n, ast.Call) and isinstance(n.func, ast.Name):
            a = visit(n.args[0])
            name = n.func.id
            index = 2 if name == "sqrt" else 3 if name == "cbrt" else int(visit(n.args[1])) if name == "nthRoot" else 0
            if index < 2 or index > 8:
                raise ValueError("Unsupported root")
            if definitions is not None:
                z = sp.Dummy(f"r{len(definitions)}")
                definitions.append((z, z**index-a))
                return z
            if index % 2 == 0:
                if not nonnegative(a):
                    raise Undefined("Negative even radicand")
                return sp.root(a, index)
            return sp.real_root(a, index)
        if isinstance(n, ast.BinOp):
            # Visit both operands even when later multiplication cancels them.
            a, b = visit(n.left), visit(n.right)
            if isinstance(n.op, ast.Add): return a+b
            if isinstance(n.op, ast.Sub): return a-b
            if isinstance(n.op, ast.Mult): return a*b
            if isinstance(n.op, ast.Div):
                if definitions is not None:
                    z = sp.Dummy(f"i{len(definitions)}")
                    definitions.append((z, z*b-1))
                    return a*z
                if zero(b): raise Undefined("Zero denominator")
                return a/b
            if isinstance(n.op, ast.Pow):
                if not b.is_Integer: raise ValueError("Noninteger power")
                if b <= 0:
                    if definitions is not None:
                        z = sp.Dummy(f"i{len(definitions)}")
                        definitions.append((z, z*a-1))
                        return z**(-b) if b < 0 else sp.Integer(1)
                    if zero(a): raise Undefined("Undefined nonpositive power")
                return a**b
        raise ValueError("Unsupported source syntax")
    return visit(tree)


def accepted(trees, env):
    try:
        return all(zero(walk(tree, env)) for tree in trees)
    except Undefined:
        return False


def independent(c, trees, variables):
    t = sp.Dummy("parameter", real=True)
    if len(variables) == 1:
        affine = (t,)
    else:
        equations = [walk(tree, dict(zip(c["variables"], variables))) for i, tree in enumerate(trees) if i != c["indiceRadical"]]
        solutions = sp.linsolve(equations, variables)
        if solutions is sp.EmptySet: return []
        affine = next(iter(solutions))
        free = set().union(*(p.free_symbols for p in affine))
        if len(free) != 1: raise ValueError("Expected one affine parameter")
        affine = tuple(p.subs(next(iter(free)), t) for p in affine)
    env = dict(zip(c["variables"], affine))
    definitions = []
    expression = walk(trees[c["indiceRadical"]], env, definitions)
    generators = [p for _, p in definitions]+[expression]
    G = sp.groebner(generators, *(z for z, _ in definitions), t, order="lex", domain=sp.QQ)
    if len(G.polys) == 1 and G.polys[0].as_expr() == 1: return []
    univariate = [sp.Poly(p.as_expr(), t) for p in G.polys if p.as_expr().free_symbols <= {t} and not p.is_zero]
    if not univariate: raise ValueError("Independent projection is not finite")
    q = univariate[0]
    for p in univariate[1:]: q = sp.gcd(q, p)
    result = []
    for root in q.sqf_part().real_roots():
        point = tuple(sp.simplify(p.subs(t, root)) for p in affine)
        if accepted(trees, dict(zip(c["variables"], point))): result.append(point)
    return result


def same_point(a, b):
    return len(a) == len(b) and all(zero(x-y) for x, y in zip(a, b))


def check(c):
    trees = [parse(s) for s in c["originales"]]
    variables = sp.symbols(c["variables"], real=True)
    expected = independent(c, trees, variables)
    p = c["propuesta"]
    good = True
    obtained = []
    if p["tipo"] == "finitas":
        t = sp.Dummy("alpha", real=True)
        poly = sp.Poly(sum(sp.Rational(q)*t**i for i, q in enumerate(p["polinomio"])), t)
        roots = poly.sqf_part().real_roots()
        good = len(roots) == len(p["raices"]) == len(p["admitidas"]) and len(p["coordenadas"]) == len(variables)
        for root, interval, flag in zip(roots, p["raices"], p["admitidas"]):
            good = good and bool(sp.Rational(interval["a"]) < root <= sp.Rational(interval["b"]))
            point = tuple(sp.simplify(sum(sp.Rational(q)*root**i for i, q in enumerate(coordinate))) for coordinate in p["coordenadas"])
            valid = accepted(trees, dict(zip(c["variables"], point)))
            evaluate = lambda polynomial: sp.simplify(sum(sp.Rational(q)*root**i for i, q in enumerate(polynomial)))
            radical_environment = {p["variableRadical"]: evaluate(p["coordenadaRadical"])}
            # Distinct auxiliary branches can project to the same valid x.
            # The mask classifies witnesses, so also check their original
            # principal roots/inverses, then compare the projected solution set.
            for witness in p["testigos"]:
                try:
                    argument = walk(parse(witness["argumento"]), radical_environment)
                    if witness["tipo"] == "inverso":
                        valid = valid and not zero(argument) and zero(evaluate(witness["coordenada"])*argument-1)
                    else:
                        index = witness["indice"]
                        if index % 2 == 0 and not nonnegative(argument):
                            valid = False
                        else:
                            principal = sp.root(argument, index) if index % 2 == 0 else sp.real_root(argument, index)
                            valid = valid and zero(evaluate(witness["coordenada"])-principal)
                except Undefined:
                    valid = False
            good = good and isinstance(flag, bool) and flag == valid
            if flag: obtained.append(point)
    else:
        good = p["tipo"] == "vacio"
    good = good and all(any(same_point(a, b) for b in obtained) for a in expected) and all(any(same_point(a, b) for b in expected) for a in obtained)
    host = c.get("host")
    if host:
        # Numerical comparisons concern only the displayed projection; all
        # completeness and branch checks above are exact algebraic decisions.
        projected = [tuple(float(v.evalf(40)) for v in p) for p in expected]
        close = lambda a, b: all(abs(x-y) <= 1e-9*max(1, abs(y)) for x, y in zip(a, b))
        good = good and host["completo"] is True and len(host["puntos"]) == len(projected)
        good = good and all(any(close(p["posicion"], q) for q in projected) for p in host["puntos"])
        good = good and all(p["origenResiduo"] == "certificado-exacto" and p["residuo"] == 0 for p in host["puntos"])
    return dict(correcta=bool(good),soluciones=len(expected),coordenadas=[[str(v) for v in p] for p in expected])


if __name__ == "__main__":
    print(json.dumps(dict(sympy=sp.__version__,resultados=[check(c) for c in json.load(sys.stdin)])))
