"""Independent exact SymPy checks of source-selected algebraic enclosures."""
import json
import sys
import sympy as sp

x=sp.Symbol('x')
def q(v):
    return sp.Rational(int(v['n']),int(v['d']))
results=[]
for case in json.load(sys.stdin):
    request,value=case['peticion'],case['valor']
    lo,hi=q(value['inferior']),q(value['superior'])
    width=0<=hi-lo<=sp.Rational(1,2**value['bitsAbsolutos'])
    if request['tipo']=='radical':
        n,k=q(request['radicando']),request['indice']
        correct=k>=1 and (k%2 or lo>=0) and lo**k<=n<=hi**k
    else:
        root=request['raiz']
        p=sp.Poly(sum(q(v)*x**i for i,v in enumerate(root['polinomio'])),x).sqf_part()
        a,b=q(root['a']),q(root['b'])
        original=p.count_roots(a,b)-int(p.eval(a)==0)
        selected=p.count_roots(lo,hi) if lo<hi else int(p.eval(lo)==0)
        if lo==a and p.eval(a)==0:
            selected-=1  # original left root is excluded, even in a closed bound
        correct=(a<=lo<=hi<=b and original==1 and selected>=1
                 and not (lo==hi==a))
    results.append({'correct':bool(width and correct)})
print(json.dumps({'sympy':sp.__version__,'results':results}))
