"""Independent original-decimal reference for displayed integrals and real roots."""
import json,sys,math
from fractions import Fraction
import sympy as s
x=s.Symbol('x',real=True)
def ast(e):
    k=e['clase']
    if k=='literal':
        n=e['numero'];q=n['valor']
        return s.Rational(int(q['n']),int(q['d'])) if isinstance(q,dict) else s.Integer(q)
    if k=='simbolo':
        assert e['nombre']=='x'
        return x
    if k=='suma':return s.Add(*(ast(a) for a in e['sumandos']))
    if k=='producto':return s.Mul(*(ast(a) for a in e['factores']))
    if k=='potencia':return ast(e['base'])**ast(e['exponente'])
    if k=='aplicacion' and e['funcion']=='potenciaReal':return ast(e['args'][0])**ast(e['args'][1])
    raise ValueError('Unsupported displayed AST '+k)
data=json.load(sys.stdin)
for c in data['integrales']:
    a,b,v,d=map(s.Rational,c['parametros'])
    coefficient=v*(1-d)/(b**(1-d)-a**(1-d))
    shown,primitive,value=map(ast,[c['operador'],c['primitiva'],c['area']])
    assert s.cancel(shown-coefficient/x**d)==0,c['parametros']
    assert s.cancel(s.diff(primitive,x)-coefficient/x**d)==0,c['parametros']
    assert s.cancel(primitive.subs(x,b)-primitive.subs(x,a)-v)==0,c['parametros']
    assert value==v,c['parametros']
for c in data['raices']:
    a,xv=c['a'],c['x']
    expected=None
    if a!=0 and not (xv==0 and a<0):
        if xv>=0:expected=xv
        elif float(a).is_integer():expected=xv if int(a)%2 else -xv
    for name in ['nativa','respaldo']:
        value=c[name]
        if expected is None:assert value is None,(c,name)
        else:assert value is not None and math.isclose(value,expected,rel_tol=2e-12,abs_tol=1e-13),(c,name,expected)
print(json.dumps({'estado':'PASS','sympy':s.__version__,'integrales':len(data['integrales']),'raices':len(data['raices']),'comparacionesRaices':2*len(data['raices'])}))
