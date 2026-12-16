"""Fresh exact reference for expansion providers; never imports LMath outputs."""
import json
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tmp/e17/python"))
import sympy as sp
if sp.__version__ != "1.14.0":
    raise RuntimeError("Expected isolated SymPy 1.14.0")
x, y, z = sp.symbols("x y z", real=True)
names = dict(x=x, y=y, z=z, expm1=lambda u:sp.exp(u)-1)
def expression(text):
    return sp.sympify(text.replace("^", "**"), locals=names, rational=True)
def rational(q):
    return str(q)
def coefficients(p):
    return [rational(c) for c in reversed(p.all_coeffs())]
def sparse(p, order="lex"):
    return [[list(m), rational(c)] for m, c in p.terms(order=order)]

def nonzero_coefficients(p):
    return [] if p.is_zero else coefficients(p)

def factorization(p):
    if p.is_zero:
        return None
    content,fs = sp.factor_list(p)
    for f,m in fs:
        content *= f.LC() ** m
    return dict(contenido=rational(content),factores=sorted([[coefficients(f.monic()),m] for f,m in fs],key=lambda f:json.dumps(f,separators=(",",":"))))
def oracle(case):
    kind = case["tipo"]
    if kind == "operacion-expresion":
        f = expression(case["expresion"])
        operation = case["operacion"]
        if operation in ["expandir","agrupar"]:
            vs = [names[v] for v in case["variables"]]
            # collect and expand use separate SymPy operations; only the exact
            # coefficient map is compared, while LMath checks requested AST form.
            transformed = sp.expand(f) if operation == "expandir" else sp.collect(sp.expand(f),names[case["variable"]])
            return dict(polinomio=sparse(sp.Poly(transformed,*vs,domain=sp.QQ)))
        num,den = sp.cancel(f).as_numer_denom()
        n,d = sp.Poly(num,x,domain=sp.QQ),sp.Poly(den,x,domain=sp.QQ)
        n,d = n.mul_ground(1/d.LC()),d.monic()
        out = dict(numerador=nonzero_coefficients(n),denominador=coefficients(d))
        if operation == "factorizar":
            out.update(factorNumerador=factorization(n),factorDenominador=factorization(d))
        elif operation == "parciales":
            terms,polynomial = [],sp.S.Zero
            for term in sp.Add.make_args(sp.apart(f,x)):
                tn,td = term.as_numer_denom()
                a,b = sp.Poly(tn,x,domain=sp.QQ),sp.Poly(td,x,domain=sp.QQ)
                if b.degree() == 0:
                    polynomial += term
                else:
                    scale = b.LC()
                    a,b = a.mul_ground(1/scale),b.monic()
                    content,fs = sp.factor_list(b)
                    if content != 1 or len(fs) != 1:
                        raise ValueError("Expected one irreducible denominator per apart term")
                    factor,power = fs[0]
                    # factor_list can return primitive nonmonic factors.
                    a = a.mul_ground(1/factor.LC()**power)
                    terms.append([nonzero_coefficients(a),coefficients(factor.monic()),power])
            out.update(polinomio=nonzero_coefficients(sp.Poly(polynomial,x,domain=sp.QQ)),
                       terminos=sorted(terms,key=lambda t:json.dumps(t,separators=(",",":"))))
        return out
    if kind == "hermite":
        from sympy.integrals.rationaltools import ratint_ratpart
        num,den = sp.cancel(expression(case["expresion"])).as_numer_denom()
        n,d = sp.Poly(num,x,domain=sp.QQ),sp.Poly(den,x,domain=sp.QQ)
        quotient,remainder = n.div(d)
        primitive = quotient.integrate()
        a,b = ratint_ratpart(remainder,d,x) if not remainder.is_zero else (sp.S.Zero,sp.S.Zero)
        def fraction(f):
            nn,dd = sp.cancel(f).as_numer_denom()
            nn,dd = sp.Poly(nn,x,domain=sp.QQ),sp.Poly(dd,x,domain=sp.QQ)
            return dict(numerador=nonzero_coefficients(nn.mul_ground(1/dd.LC())),denominador=coefficients(dd.monic()))
        return dict(polinomio=nonzero_coefficients(primitive),racional=fraction(a),resto=fraction(b))
    if kind == "matriz":
        a = sp.Matrix(case["matriz"])
        return dict(rango=a.rank(), determinante=rational(a.det()),
                    caracteristico=coefficients(a.charpoly().as_poly()),
                    inversa=None if a.det() == 0 else [[rational(a.inv()[i,j]) for j in range(a.cols)] for i in range(a.rows)])
    if kind in ("groebner", "fglm"):
        variables = [names[n] for n in case["variables"]]
        order = case.get("orden", "lex")
        g = sp.groebner([expression(t) for t in case["ecuaciones"]], *variables, order=order, domain=sp.QQ)
        return dict(base=[sparse(p, order) for p in g.polys],
                    dimension="ideal-unidad" if len(g.polys) == 1 and g.polys[0].is_one else "cero-dimensional" if g.is_zero_dimensional else "positiva")
    if kind == "factor":
        f = sp.Poly(expression(case["expresion"]), x, domain=sp.QQ)
        contenido, fs = sp.factor_list(f)
        for p, multiplicidad in fs:
            contenido *= p.LC() ** multiplicidad
        return dict(contenido=rational(contenido), factores=sorted([[coefficients(p.monic()), m] for p, m in fs], key=lambda p: json.dumps(p)))
    if kind == "factor-finito":
        from sympy.polys.galoistools import gf_factor
        p = case["primo"]
        content,fs = gf_factor(list(reversed(case["polinomio"])),p,sp.ZZ)
        return dict(contenido=int(content),factores=sorted([[list(map(int,reversed(f))),int(m)] for f,m in fs],key=lambda t:json.dumps(t[0])))
    if kind == "hensel":
        from sympy.polys.galoistools import gf_factor
        from sympy.polys.factortools import dup_zz_hensel_lift
        p,n = case["primo"],case["exponente"]
        original = list(map(int,reversed(case["polinomio"])))
        content,fs = gf_factor([v%p for v in original],p,sp.ZZ)
        fs.sort(key=lambda t:json.dumps(list(map(int,reversed(t[0])))))
        if content != 1 or any(m != 1 for f,m in fs):
            raise ValueError("Expected square-free monic reduction")
        lifted = dup_zz_hensel_lift(p,original,[f for f,m in fs],n,sp.ZZ)
        return dict(modulo=str(p**n),factores=[[str(int(v)%(p**n)) for v in reversed(f)] for f in lifted])
    if kind == "serie":
        f = expression(case["expresion"])
        s = sp.series(f, x, 0, case["orden"]).removeO().expand()
        return dict(coeficientes=[rational(s.coeff(x, i)) for i in range(case["inicio"], case["orden"])])
    if kind == "suma":
        f = sp.Poly(expression(case["expresion"]), x, domain=sp.QQ)
        # Bernoulli difference equation, independent of LMath's Newton basis.
        antidifference = sum(a * (sp.bernoulli(j+1, x)-sp.bernoulli(j+1, 0))/(j+1) for (j,), a in f.terms())
        a, b = int(case["inferior"]), int(case["superior"])
        total = sp.summation(f.as_expr(), (x, a, b)) if b >= a else sp.S.Zero
        return dict(antidiferencia=coefficients(sp.Poly(antidifference, x)), valor=rational(total))
    if kind == "recurrencia":
        c, u = list(map(sp.Rational, case["coeficientes"])), list(map(sp.Rational, case["iniciales"]))
        k, n = len(c), int(case["indice"])
        companion = sp.zeros(k)
        for j in range(k):
            companion[0,j] = c[j]
        for j in range(1,k):
            companion[j,j-1] = 1
        term = u[n] if n < k else (companion ** (n-k+1) * sp.Matrix(list(reversed(u))))[0]
        D = 1-sum(c[j]*x**(j+1) for j in range(k))
        N = sp.Poly((D*sum(u[j]*x**j for j in range(k))).expand(), x)
        N = sum(N.nth(j)*x**j for j in range(k))
        A, B = map(lambda e: sp.Poly(e, x, domain=sp.QQ), sp.fraction(sp.cancel(N/D)))
        scale = B.nth(0)
        return dict(numerador=coefficients(A.mul_ground(1/scale)) if not A.is_zero else [],
                    denominador=coefficients(B.mul_ground(1/scale)), valor=rational(term))
    if kind == "edo":
        f = sp.Function("f")
        P = sum(sp.Rational(a)*x**j for j,a in enumerate(case["forzamiento"]))
        eq = sp.Eq(sp.Rational(case["a"])*sp.diff(f(x),x)+sp.Rational(case["b"])*f(x),P)
        solution = sp.dsolve(eq,f(x)).rhs
        constants = solution.free_symbols-{x}
        particular = sp.expand(solution.subs({c:0 for c in constants}))
        # Fix the additive normalization explicitly when b=0.
        if not sp.Rational(case["b"]):
            particular -= particular.subs(x,0)
        Q = sp.Poly(particular,x,domain=sp.QQ)
        return dict(particular=coefficients(Q) if not Q.is_zero else [], tasa=rational(-sp.Rational(case["b"])/sp.Rational(case["a"])))
    if kind == "campo":
        F = sp.Poly(sum(sp.Rational(a)*x**j for j,a in enumerate(case["polinomio"])),x,domain=sp.QQ)
        A = sp.Poly(sum(sp.Rational(a)*x**j for j,a in enumerate(case["a"])),x,domain=sp.QQ)
        B = sp.Poly(sum(sp.Rational(a)*x**j for j,a in enumerate(case["b"])),x,domain=sp.QQ)
        op = case["operacion"]
        result = (A+B).rem(F) if op == "sumar" else (A*B).rem(F) if op == "multiplicar" else (A*sp.invert(B,F)).rem(F)
        return dict(polinomio=coefficients(result) if not result.is_zero else [])
    if kind == "lineal-parametrica":
        A, B = [sp.Poly(expression(case[k]),x,domain=sp.QQ) for k in ("a","b")]
        original = A if not A.is_zero else B
        critical = original.sqf_part().monic() if original.degree() > 0 else sp.Poly(1,x,domain=sp.QQ)
        if not A.is_zero:
            N,D = [sp.Poly(e,x,domain=sp.QQ) for e in sp.fraction(sp.cancel(B.as_expr()/A.as_expr()))]
            scale = D.LC()
            generic = dict(tipo="unica",numerador=coefficients(N.mul_ground(1/scale)) if not N.is_zero else [],denominador=coefficients(D.mul_ground(1/scale)))
        else:
            generic = dict(tipo="familia" if B.is_zero else "incompatible")
        return dict(critico=coefficients(critical),generica=generic,
                    excepciones=["familia" if sp.simplify(B.eval(r)) == 0 else "incompatible" for r in sp.real_roots(critical)])
    if kind == "lineal-campo":
        alpha = sp.sqrt(case["radicando"])
        def element(cs):
            return sum(sp.Rational(c)*alpha**j for j,c in enumerate(cs))
        def representative(e):
            cs = list(reversed(sp.to_number_field(e,alpha).coeffs()))
            while cs and cs[-1] == 0:
                cs.pop()
            return [rational(c) for c in cs]
        A = sp.Matrix([[element(cs) for cs in row] for row in case["matriz"]])
        B = sp.Matrix([element(cs) for cs in case["independientes"]])
        R, pivots = A.row_join(B).rref()
        ps = [j for j in pivots if j < A.cols]
        if A.cols in pivots:
            return dict(tipo="incompatible",rango=len(ps))
        particular = [sp.S.Zero]*A.cols
        for i,j in enumerate(ps):
            particular[j] = R[i,A.cols]
        bases = []
        for free in range(A.cols):
            if free in ps:
                continue
            v = [sp.S.Zero]*A.cols
            v[free] = sp.S.One
            for i,j in enumerate(ps):
                v[j] = -R[i,free]
            bases.append(list(map(representative,v)))
        return dict(tipo="familia" if bases else "unica",rango=len(ps),particular=list(map(representative,particular)),baseNucleo=bases)
    if kind == "sistema-parametrico":
        A = sp.Matrix([[expression(t) for t in row] for row in case["matriz"]])
        B = sp.Matrix([expression(t) for t in case["independientes"]])
        critical = sp.Poly(expression(case["critico"]),x,domain=sp.QQ).sqf_part().monic()
        def solve(a,b,exact_vectors):
            R,pivots = a.row_join(b).rref()
            ps = [j for j in pivots if j < a.cols]
            result = dict(tipo="incompatible" if a.cols in pivots else "unica" if len(ps) == a.cols else "familia",rango=len(ps))
            if result["tipo"] == "incompatible" or not exact_vectors:
                return result
            def fraction(v):
                n,d = [sp.Poly(t,x,domain=sp.QQ) for t in sp.fraction(sp.cancel(v))]
                scale = d.LC()
                return dict(numerador=coefficients(n.mul_ground(1/scale)) if not n.is_zero else [],denominador=coefficients(d.mul_ground(1/scale)))
            particular = [sp.S.Zero]*a.cols
            for i,j in enumerate(ps):
                particular[j] = R[i,a.cols]
            bases = []
            for free in range(a.cols):
                if free in ps:
                    continue
                v = [sp.S.Zero]*a.cols
                v[free] = sp.S.One
                for i,j in enumerate(ps):
                    v[j] = -R[i,free]
                bases.append(list(map(fraction,v)))
            return dict(**result,particular=list(map(fraction,particular)),baseNucleo=bases)
        return dict(critico=coefficients(critical),generica=solve(A,B,True),
                    excepciones=[solve(A.subs(x,r),B.subs(x,r),False) for r in sp.real_roots(critical)])
    if kind == "espacios-propios":
        from functools import cmp_to_key
        A = sp.Matrix(case["matriz"])
        eigenvectors = [v for v in A.eigenvects() if v[0].is_real]
        eigenvectors.sort(key=cmp_to_key(lambda a,b:int(sp.sign(a[0]-b[0]))))
        dims = [len(v[2]) for v in eigenvectors]
        return dict(multiplicidadesAlgebraicas=[int(v[1]) for v in eigenvectors],dimensiones=dims,
                    multiplicidadesNoReales=A.rows-sum(v[1] for v in eigenvectors),diagonalizableSobreReales=sum(dims)==A.rows)
    if kind == "serie-elemental":
        t = sp.symbols("t",real=True)
        f = expression(case["expresion"]).subs(x,t+sp.Rational(case.get("centro",0)))
        s = sp.series(f,t,0,case["orden"]).removeO().expand()
        powers = [j for j in range(-32,case["orden"]) if s.coeff(t,j) != 0]
        start = min(powers) if powers else 0
        return dict(inicio=start,coeficientes=[rational(s.coeff(t,j)) for j in range(start,case["orden"])] if powers else [])
    if kind == "limite-elemental":
        f,c = expression(case["expresion"]),sp.Rational(case.get("centro",0))
        def encode(v):
            return dict(tipo="infinito",signo=1 if v == sp.oo else -1) if v in (sp.oo,-sp.oo) else dict(tipo="finito",valor=rational(v))
        left,right = sp.limit(f,x,c,dir="-"),sp.limit(f,x,c,dir="+")
        direction = case["direccion"]
        return encode(left) if direction == "izquierda" else encode(right) if direction == "derecha" else encode(left) if left == right else dict(tipo="no-existe",izquierda=encode(left),derecha=encode(right))
    raise ValueError(kind)
cases = json.load(sys.stdin)
print(json.dumps(dict(sympy=sp.__version__, resultados=[oracle(c) for c in cases]), separators=(",", ":")))
