"""Independent exact domains/trace and high-precision values/printed root sums."""
import json
import re
import sys
from functools import lru_cache
from pathlib import Path
from verificarIntegracionRaicesCAS import original, poly, holes, check as primitive, sp, x
import mpmath as mp
mp.mp.dps = 80


def endpoint(q):
    return sp.Rational(q["valor"]) if q["tipo"] == "finito" else q["signo"] * sp.oo


def root_list(wanted, offered):
    roots = wanted.real_roots()
    minimal = [sp.Poly(sp.minpoly(root, x), x, domain=sp.QQ) for root in roots]
    selected = []
    for r in offered:
        P, a, b = poly(r["polinomio"]), sp.Rational(r["a"]), sp.Rational(r["b"])
        if not a < b or P.eval(a) == 0 or P.count_roots(a, b) != 1:
            return None
        matches = [i for i, root in enumerate(roots) if a < root <= b and sp.rem(P, minimal[i]).is_zero]
        if len(matches) != 1:
            return None
        selected.append(matches[0])
    return roots if selected == list(range(len(roots))) else None


def convergence(c, source, excluded):
    v, lo, hi = c["propuesta"]["convergencia"], endpoint(c["inferior"]), endpoint(c["superior"])
    orientation = 1 if lo < hi else -1 if hi < lo else 0
    if lo == hi and (lo in (sp.oo, -sp.oo) or any(p.eval(lo) == 0 for p in excluded)):
        raise ValueError("Invalid degenerate interval")
    n, d = [sp.Poly(e, x, domain=sp.QQ) for e in sp.fraction(source)]
    lc = d.LC()
    n, d = n.mul_ground(1/lc), d.monic()
    poles, removed = d.sqf_part().monic(), holes(excluded)
    removed = removed.exquo(sp.gcd(removed, poles)).monic()
    p_roots, h_roots = root_list(poles, v["polos"]), root_list(removed, v["removibles"])
    if p_roots is None or h_roots is None:
        return False
    a, b = min(lo, hi), max(lo, hi)
    pi = [i for i, r in enumerate(p_roots) if a <= r <= b]
    ri = [i for i, r in enumerate(h_roots) if a <= r <= b]
    decay = None if n.is_zero else d.degree()-n.degree()
    tail = lo in (sp.oo, -sp.oo) or hi in (sp.oo, -sp.oo)
    divergent = bool(pi) or tail and decay is not None and decay <= 1
    kind = "divergente" if divergent else "impropia-convergente" if tail or ri else "propia"
    f = v["fraccion"]
    return (v["convencion"] == "impropia-ordinaria-sin-valor-principal" and v["tipo"] == kind
            and v["absoluta"] == (not divergent) and v["orientacion"] == orientation
            and endpoint(v["inferior"]) == lo and endpoint(v["superior"]) == hi
            and f["variable"] == "x" and poly(f["numerador"]) == n and poly(f["denominador"]) == d
            and holes([poly(p) for p in f["exclusiones"]]) == holes(excluded)
            and poly(v["polinomioPolos"]) == poles and poly(v["polinomioRemovibles"]) == removed
            and v["polosEnIntervalo"] == pi and v["removiblesEnIntervalo"] == ri and v["ordenDecaimiento"] == decay)


def printed_poly(text):
    text = re.sub(r"\\frac\{(\d+)\}\{(\d+)\}", r"(\1/\2)", text)
    text = re.sub(r"\^\{(\d+)\}", r"**\1", text).replace("\\,", "*").replace("\\alpha", "x")
    if not re.fullmatch(r"[0-9x+*/(). -]+", text):
        raise ValueError("Unknown printed polynomial token")
    return sp.Poly(sp.sympify(text, locals={"x": x}, rational=True), x, domain=sp.QQ)


def printed_q(text):
    P = printed_poly(text or "0")
    if P.degree() > 0:
        raise ValueError("Nonconstant printed rational")
    return P.nth(0)


def printed_logs(body, complex_log):
    prefix = r"\operatorname{Log}\left(" if complex_log else r"\log\left|"
    suffix = r"\right)" if complex_log else r"\right|"
    rows, cursor = [], 0
    while cursor < len(body):
        start = body.find(prefix, cursor)
        if start < 0:
            raise ValueError("Unknown printed logarithm")
        coefficient = body[cursor:start].replace(r"\,", "")
        if rows and (not coefficient or coefficient[0] not in "+-"):
            raise ValueError("Missing printed term sign")
        weight = 1 if coefficient in ("", "+") else -1 if coefficient == "-" else printed_q(coefficient)
        end = body.find(suffix, start+len(prefix))
        if end < 0:
            raise ValueError("Unclosed printed logarithm")
        argument = body[start+len(prefix):end]
        if not argument.endswith(r"-\alpha"):
            raise ValueError("Unexpected printed logarithm argument")
        rows.append((printed_q(argument[:-len(r"-\alpha")]), weight))
        cursor = end+len(suffix)
    return rows


def printed_sum(block, condition, with_logs):
    prefix, separator = r"\sum_{\substack{", "=0\\\\"
    if not block.startswith(prefix):
        raise ValueError("Missing printed root sum")
    S, rest = block[len(prefix):].split(separator, 1)
    expected = condition + r"}}\left("
    if not rest.startswith(expected):
        raise ValueError("Incorrect printed root selection")
    r, rest = rest[len(expected):].split(r"\right)", 1)
    if with_logs:
        if not rest.startswith(r"\left(") or not rest.endswith(r"\right)"):
            raise ValueError("Missing printed log combination")
        rest = rest[len(r"\left("):-len(r"\right)")]
    elif rest:
        raise ValueError("Unknown printed phase suffix")
    return printed_poly(S), printed_poly(r), rest


def weights(rows):
    result = {}
    for point, weight in rows:
        result[point] = result.get(point, 0)+weight
    return {q: c for q, c in result.items() if c != 0}


def check_latex(text, value):
    L = value["logaritmos"]
    if L is None:
        return printed_q(text) == sp.Rational(value["racional"])
    phase, phase_sum = 0, None
    m = re.search(r"(?:^|(?P<sign>[+-]))2\\pi\\operatorname\{Im\}", text)
    if m:
        phase = -1 if m.group("sign") == "-" else 1
        phase_sum = printed_sum(text[m.end():], r"\operatorname{Im}(\alpha)>0", False)
        text = text[:m.start()]
    marker = r"+2\operatorname{Re}"
    root_start = text.find(r"\sum_")
    parts = []
    if root_start >= 0:
        scalar = printed_q(text[:root_start].removesuffix("+"))
        real, complex_part = text[root_start:].split(marker, 1)
        R = printed_sum(real, r"\alpha\in\mathbb{R}", True)
        C = printed_sum(complex_part, r"\operatorname{Im}(\alpha)>0", True)
        wr, wc = weights(printed_logs(R[2], False)), weights(printed_logs(C[2], True))
        if wr != wc or wr != weights([(sp.Rational(t["punto"]), sp.Rational(t["coeficiente"])) for t in L["terminos"]]):
            return False
        parts.extend((R, C))
    else:
        scalar = printed_q(text)
        if weights([(sp.Rational(t["punto"]), sp.Rational(t["coeficiente"])) for t in L["terminos"]]):
            return False
    if phase_sum:
        parts.append(phase_sum)
    S, r = poly(L["polinomio"]), poly(L["residuos"])
    return (scalar == sp.Rational(value["racional"]) and phase == sp.Rational(L["fase"]) and bool(parts)
            and all(A == S and sp.rem(B-r, S).is_zero for A, B, _ in parts))


def printed_group(text, start):
    if start >= len(text) or text[start] != "{":
        raise ValueError("Missing printed group")
    depth = 1
    for end in range(start+1, len(text)):
        depth += (text[end] == "{") - (text[end] == "}")
        if depth == 0:
            return text[start+1:end], end+1
    raise ValueError("Unclosed printed group")


def printed_rational(text, variable):
    def fractions(t):
        result, i = "", 0
        while i < len(t):
            if t.startswith(r"\frac", i):
                n, i = printed_group(t, i+len(r"\frac"))
                d, i = printed_group(t, i)
                result += "("+fractions(n)+")/("+fractions(d)+")"
            else:
                result += t[i]
                i += 1
        return result
    text = fractions(text or "0").replace(r"\,", "*").replace("{", "(").replace("}", ")").replace("^", "**")
    if variable != "x":
        text = re.sub(r"\b"+re.escape(variable)+r"\b", "x", text)
    if not re.fullmatch(r"[0-9x+*/(). -]+", text):
        raise ValueError("Unknown printed rational-function token")
    return sp.cancel(sp.sympify(text, locals={"x": x}, rational=True))


def check_primitive_latex(text, v, variable):
    h, log = v["hermite"], v["logaritmos"]
    rational = poly(h["polinomio"]).as_expr()+poly(h["racional"]["numerador"]).as_expr()/poly(h["racional"]["denominador"]).as_expr()
    if log is None:
        return sp.cancel(printed_rational(text, variable)-rational) == 0
    start = text.find(r"\sum_")
    if start < 0 or sp.cancel(printed_rational(text[:start].removesuffix("+"), variable)-rational) != 0:
        return False
    real, complex_part = text[start:].split(r"+2\operatorname{Re}", 1)
    parts = []
    for block, condition, suffix in (
            (real, r"\alpha\in\mathbb{R}", r"\log\left|"+variable+r"-\alpha\right|"),
            (complex_part, r"\operatorname{Im}(\alpha)>0", r"\operatorname{Log}\left("+variable+r"-\alpha\right)")):
        if not block.endswith(suffix):
            return False
        parts.append(printed_sum(block[:-len(suffix)], condition, False))
    S, residue = poly(h["resto"]["denominador"]), poly(log["residuos"])
    return all(A == S and sp.rem(B-residue, S).is_zero for A, B, _ in parts)


def printed_bound(text, expected, side=None):
    if expected in (sp.oo, -sp.oo):
        return text == ("-" if expected == -sp.oo else "")+r"\infty"
    if side:
        suffix = "^{"+side+"}"
        if not text.endswith(suffix):
            return False
        text = text[:-len(suffix)]
    return printed_q(text) == expected


def check_barrow(text, v, variable, lo, hi):
    if v["convergencia"]["tipo"] == "impropia-convergente":
        prefix, suffix = r"\lim_{\substack{\delta\to ", r"\right]_{\gamma}^{\delta}"
        if not text.startswith(prefix) or not text.endswith(suffix):
            return False
        header, body = text[len(prefix):-len(suffix)].split(r"}}\left[", 1)
        upper, lower = header.split(r"\\\gamma\to ", 1)
        forward = lo < hi
        if not printed_bound(upper, hi, "-" if forward else "+") or not printed_bound(lower, lo, "+" if forward else "-"):
            return False
    else:
        if not text.startswith(r"\left["):
            return False
        body, limits = text[len(r"\left["):].rsplit(r"\right]_", 1)
        lower, pos = printed_group(limits, 0)
        if pos >= len(limits) or limits[pos] != "^":
            return False
        upper, pos = printed_group(limits, pos+1)
        if pos != len(limits) or not printed_bound(lower, lo) or not printed_bound(upper, hi):
            return False
    return check_primitive_latex(body, v["primitiva"], variable)


@lru_cache(maxsize=64)
def algebraic_roots(coefficients):
    S, result = poly(coefficients), []
    # Exact domain/trace proofs above do not use these numerical roots. A
    # numerical cross-check needs high precision, not 90-digit CRootOf boxes.
    for z in S.nroots(n=90, maxsteps=400):
        point = mp.mpc(str(sp.re(z)), str(sp.im(z)))
        real = abs(mp.im(point)) < mp.mpf("1e-70")
        result.append((real, point))
    if sum(real for real, _ in result) != S.count_roots(-sp.oo, sp.oo):
        raise ValueError("Numerical real-root partition disagrees with exact count")
    return result


def mpq(q):
    r = sp.Rational(q)
    return mp.mpf(int(r.p))/int(r.q)


def numeric(value):
    total = mpq(value["racional"])
    L = value["logaritmos"]
    if L is None:
        return total
    for real, z in algebraic_roots(tuple(L["polinomio"])):
        residue = mp.mpc(0)
        for c in reversed(L["residuos"]):
            residue = residue*z+mpq(c)
        if real:
            total += mp.re(residue)*sum(mpq(t["coeficiente"])*mp.log(abs(mpq(t["punto"])-mp.re(z))) for t in L["terminos"])
        elif mp.im(z) > 0:
            total += 2*mp.re(residue*sum(mpq(t["coeficiente"])*mp.log(mpq(t["punto"])-z) for t in L["terminos"]))
            total += 2*mp.pi*mpq(L["fase"])*mp.im(residue)
    return total


def quadrature(source, lo, hi):
    if hi < lo:
        return -quadrature(source, hi, lo)
    if hi == lo:
        return mp.mpf(0)
    function = sp.lambdify(x, source, "mpmath")
    a = -mp.inf if lo == -sp.oo else mp.inf if lo == sp.oo else mpq(lo)
    b = -mp.inf if hi == -sp.oo else mp.inf if hi == sp.oo else mpq(hi)
    points = [a, 0, b] if mp.isinf(a) and mp.isinf(b) else [a, a+1, b] if mp.isinf(b) else [a, b-1, b] if mp.isinf(a) else [a, (a+b)/2, b]
    return mp.quad(function, points)


def check(c):
    try:
        source, excluded = original(c["original"])
    except ValueError:
        return dict(correcta=c["admitido"] is False)
    if not c["admitido"]:
        return dict(correcta=False)
    v, lo, hi = c["propuesta"], endpoint(c["inferior"]), endpoint(c["superior"])
    if not convergence(c, source, excluded):
        return dict(correcta=False, etapa="convergencia original")
    if v["tipo"] == "divergente":
        return dict(correcta=v["convergencia"]["tipo"] == "divergente")
    if v["convergencia"]["tipo"] == "divergente" or v["metodo"] != "barrow-raices-con-extremos-y-fases-verificados":
        return dict(correcta=False)
    if not primitive(dict(original=c["original"], admitido=True, propuesta=v["primitiva"]))["correcta"]:
        return dict(correcta=False, etapa="primitiva")
    h = v["primitiva"]["hermite"]
    P, A = poly(h["polinomio"]).as_expr(), poly(h["racional"]["numerador"]).as_expr()/poly(h["racional"]["denominador"]).as_expr()
    N, S = poly(h["resto"]["numerador"]), poly(h["resto"]["denominador"])
    for q, e in ((lo, v["inferior"]), (hi, v["superior"])):
        if q in (sp.oo, -sp.oo):
            if (e["tipo"] != "infinito" or e["signo"] != (1 if q == sp.oo else -1) or sp.Rational(e["racional"]) != 0
                    or sp.Rational(e["coeficienteLogaritmico"]) != 0 or P != 0 or N.nth(max(0, S.degree()-1)) != 0
                    or e["fase"] != (1 if q == -sp.oo and not N.is_zero else 0)):
                return dict(correcta=False, etapa="límite infinito")
        elif (e["tipo"] != "finito" or sp.Rational(e["punto"]) != q or sp.Rational(e["racional"]) != (P+A).subs(x, q)
              or S.eval(q) == 0):
            return dict(correcta=False, etapa="extremo finito")
    value = v["valor"]
    if sp.Rational(value["racional"]) != sp.Rational(v["superior"]["racional"])-sp.Rational(v["inferior"]["racional"]):
        return dict(correcta=False)
    expected_terms = weights([(q, c) for q, c in ((lo, -1), (hi, 1)) if q not in (sp.oo, -sp.oo)])
    phase = (1 if hi == -sp.oo else 0)-(1 if lo == -sp.oo else 0)
    L = value["logaritmos"]
    if N.is_zero or not expected_terms and not phase:
        if L is not None:
            return dict(correcta=False)
    elif (L is None or poly(L["polinomio"]) != S or not sp.rem(poly(L["residuos"])-poly(v["primitiva"]["logaritmos"]["residuos"]), S).is_zero
          or sp.Rational(L["fase"]) != phase or weights([(sp.Rational(t["punto"]), sp.Rational(t["coeficiente"])) for t in L["terminos"]]) != expected_terms):
        return dict(correcta=False, etapa="valor ofrecido")
    if not check_latex(c["latex"], value):
        return dict(correcta=False, etapa="LaTeX leído independientemente")
    host = c.get("host")
    if host and (host["conector"] != "=" or not check_latex(host["latex"], value)):
        return dict(correcta=False, etapa="panel real")
    if host and host.get("barrowRaices") is not None and not check_barrow(host["barrowRaices"], v, host["variable"], lo, hi):
        return dict(correcta=False, etapa="Barrow leído independientemente")
    observed, reference = numeric(value), quadrature(source, lo, hi)
    error = abs(observed-reference)/(1+abs(reference))
    if host and host.get("valorNumerico") is not None and abs(mp.mpf(host["valorNumerico"])-reference) > mp.mpf("1e-8")*(1+abs(reference)):
        return dict(correcta=False, etapa="proyección numérica")
    return dict(correcta=bool(error < mp.mpf("1e-45")), valor=str(observed), referencia=str(reference), errorRelativo=str(error))


results, cases = [], json.load(sys.stdin)
progress = Path(__file__).resolve().parents[1] / "tmp/cas-expansion/root-endpoints-reference-progress.json"
for index, case in enumerate(cases):
    progress.write_text(json.dumps(dict(indice=index, total=len(cases), original=case["original"])), encoding="utf8")
    try:
        results.append(check(case))
    except (ValueError, TypeError, ZeroDivisionError, KeyError, sp.PolynomialError) as error:
        results.append(dict(correcta=False, error=str(error)))
json.dump(dict(sympy=sp.__version__, precisionDecimal=mp.mp.dps, resultados=results), sys.stdout)
