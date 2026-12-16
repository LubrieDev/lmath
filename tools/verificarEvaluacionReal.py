"""Independent high-precision regression for the source AST, not a proof.

The kernel's certificate replay proves the enclosure; mpmath supplies a
separate numerical implementation at two much higher working precisions.
"""
import json
import sys
import mpmath as mp
import sympy as sp
from functools import lru_cache
from fractions import Fraction

@lru_cache(maxsize=64)
def algebraic_roots(coefficients):
    x=sp.Symbol("x")
    return sp.real_roots(sum(sp.Rational(n,d)*x**i for i,(n,d) in enumerate(coefficients)))


def rational(q):
    return mp.mpf(q['n']) / mp.mpf(q['d'])


def evaluate(e, bindings=None):
    kind = e['clase']
    if kind == 'literal':
        if e['numero']['clase'] == 'racional':
            return rational(e['numero']['valor'])
        assert e['numero']['clase'] == 'algebraico'
        value=e['numero']['valor']
        coefficients=tuple((int(q['n']),int(q['d'])) for q in value['polinomio'])
        a,b=(sp.Rational(int(value[k]['n']),int(value[k]['d'])) for k in ('a','b'))
        selected=list(dict.fromkeys(root for root in algebraic_roots(coefficients) if root>a and root<=b))
        assert len(selected)==1
        return mp.mpf(str(selected[0].evalf(mp.mp.dps+20)))
    if kind == 'simbolo':
        assert bindings is not None and e['nombre'] in bindings
        # Simultaneous closed values: no environment enters a substituted AST.
        return evaluate(bindings[e['nombre']])
    if kind == 'constante':
        return {'pi': mp.pi, 'e': mp.e, 'tau': 2*mp.pi, 'phi': (1+mp.sqrt(5))/2}[e['nombre']]
    if kind == 'suma':
        return mp.fsum(evaluate(h, bindings) for h in e['sumandos'])
    if kind == 'producto':
        return mp.fprod(evaluate(h, bindings) for h in e['factores'])
    if kind == 'potencia':
        return mp.power(evaluate(e['base'], bindings), evaluate(e['exponente'], bindings))
    if kind == 'aplicacion':
        args = [evaluate(h, bindings) for h in e['args']]
        if e['funcion'] in ('sqrt','cbrt','nthRoot'):
            k=2 if e['funcion']=='sqrt' else 3 if e['funcion']=='cbrt' else int(args[1])
            assert k>=1 and (args[0]>=0 or k%2==1)
            return mp.sign(args[0])*mp.root(abs(args[0]),k)
        if e['funcion'] in ('sin','cos','tan','cot','sec','csc'):
            return getattr(mp,e['funcion'])(args[0])
        if e['funcion'] == 'acot':
            return mp.pi/2-mp.atan(args[0])  # continuous registry branch (0,pi)
        if e['funcion'] == 'atan2':
            assert len(args) == 2 and any(a != 0 for a in args)
            return mp.atan2(args[0], args[1])  # y,x; negative axis is +pi
        if e['funcion'] in ('asec','acsc'):
            return (mp.acos if e['funcion']=='asec' else mp.asin)(1/args[0])
        if e['funcion'] in ('asin','acos','atan','sinh','cosh','tanh','sech','csch','coth','asinh','acosh','atanh'):
            return getattr(mp,e['funcion'])(args[0])
        if e['funcion'] == 'exp':
            return mp.exp(args[0])
        if e['funcion'] == 'abs':
            return abs(args[0])
        if e['funcion'] == 'log':
            return mp.log(args[0]) / mp.log(args[1])
    raise ValueError(f'Unsupported reference AST: {kind}')


results = []
for case in json.load(sys.stdin):
    references, checks = [], []
    for precision in (4352, 4608):
        with mp.workprec(precision):
            if case.get('tipo') == 'comparacion':
                reference = evaluate(case['izquierda']) - evaluate(case['derecha'])
                checks.append(abs(reference) > mp.power(2, -2000))
            else:
                request = case['peticion']
                bindings = {v['simbolo']: v['valor'] for v in request.get('sustituciones', [])}
                reference = evaluate(request['expresion'], bindings)
                lo, hi = rational(case['valor']['inferior']), rational(case['valor']['superior'])
                # Exact rational arithmetic supplies singleton evidence; the
                # two oracle computations may round that rational differently.
                checks.append(lo <= reference <= hi if lo != hi else abs(reference-lo) < mp.power(2, -2000))
            references.append(reference)
    with mp.workprec(4608):
        stable = abs(references[0] - references[1]) < mp.power(2, -2000)
    if case.get('tipo') == 'comparacion':
        results.append({'signo': int(mp.sign(references[1])), 'stableNonzeroSign': bool(all(checks)), 'stableAbsolute2000Bits': bool(stable)})
    else:
        request = case['peticion']
        lo, hi = (Fraction(int(case['valor'][k]['n']), int(case['valor'][k]['d'])) for k in ('inferior', 'superior'))
        width = hi-lo
        minimum_magnitude = lo if lo>0 else -hi if hi<0 else Fraction(0)
        absolute = 'bitsAbsolutos' in request and width <= Fraction(1, 2**request['bitsAbsolutos'])
        relative = 'bitsRelativos' in request and width <= minimum_magnitude * Fraction(1, 2**request['bitsRelativos'])
        final_width = width >= 0 and (width == 0 or absolute or relative)
        results.append({'insideOrExactAtOraclePrecision': bool(all(checks)), 'stableAbsolute2000Bits': bool(stable), 'finalWidthCertified': bool(final_width)})
print(json.dumps({'mpmath': mp.__version__, 'referenceBits': [4352, 4608], 'results': results}))
