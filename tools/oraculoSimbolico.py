"""Corpus exacto independiente de SymPy; no lee ni ejecuta el CAS de LMath.

Solo Q[t], fracciones con exclusiones originales declaradas e integrales
polinómicas sobre [1,3]. No compara potencias principales/raíces complejas.
"""
import json
import sys
from pathlib import Path

# Instalación opcional aislada; no modifica las dependencias del plugin.
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tmp/e17/python"))
import sympy as sp

if sp.__version__ != "1.14.0":
    raise RuntimeError("El corpus requiere SymPy 1.14.0")
t = sp.Symbol("t", real=True)
state = 0xE17


def random():
    global state
    state = (1664525 * state + 1013904223) & 0xFFFFFFFF
    return state


def coefficients(p):
    p = sp.Poly(p, t, domain=sp.QQ)
    return [] if p.is_zero else [str(p.nth(i)) for i in range(p.degree() + 1)]


def polynomial(p):
    return sum(sp.Rational(q) * t**i for i, q in enumerate(p))


def generate(degree):
    p = [sp.Rational(random() % 19 - 9, random() % 7 + 1) for _ in range(degree + 1)]
    if not p[-1]:
        p[-1] = sp.Rational(1)
    return polynomial(p)


cases = []
for i in range(32):
    a, b = generate(i % 5), generate(i % 3 + 1)
    q, r = sp.div(a, b, t, domain=sp.QQ)
    cases.append(dict(tipo="dividir", a=coefficients(a), b=coefficients(b), cociente=coefficients(q), resto=coefficients(r)))
    common = (t - sp.Rational(i - 11, 7)) ** (i % 3 + 1)
    g = sp.Poly(sp.gcd(a * common, b * common, t), t).monic().as_expr()
    cases.append(dict(tipo="mcd", a=coefficients(a * common), b=coefficients(b * common), mcd=coefficients(g)))
    f = sp.Rational(i % 7 - 3 or 1, i % 5 + 1) * (t - i)**2 * (t**2 + i + 1)**(i % 3 + 1)
    content, factors = sp.sqf_list(f, t)
    cases.append(dict(tipo="factorizar", polinomio=coefficients(f), contenido=str(content),
                      factores=[dict(factor=coefficients(p), multiplicidad=int(m)) for p, m in factors]))
    # El factor común se conserva como exclusión aunque SymPy.cancel lo elimine.
    num, den = a * common, b * common
    n, d = sp.fraction(sp.cancel(num / den))
    lead = sp.Poly(d, t).LC()
    cases.append(dict(tipo="fraccion", numerador=coefficients(num), denominador=coefficients(den),
                      reducidoN=coefficients(n / lead), reducidoD=coefficients(d / lead)))
    f = generate(i % 4 + 1)
    # No fijar constante aditiva: únicamente comparar el valor orientado.
    cases.append(dict(tipo="integral", polinomio=coefficients(f), inferior="1", superior="3",
                      valor=str(sp.integrate(f, (t, 1, 3)))))

print(json.dumps(dict(schema=1, sympy=sp.__version__, semilla=0xE17,
                     semantica="Q[t]; denominadores originales excluidos; integral propia [1,3]",
                     casos=cases), ensure_ascii=True, indent=2))
