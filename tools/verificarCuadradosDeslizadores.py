"""Independent exact-decimal reference; never invokes LMath's square algorithm."""
import json, sys
import sympy as s
x=s.Symbol('x',real=True)
assert s.__version__=='1.14.0'
def ast(e):
    k=e['clase']
    if k=='literal':
        assert e['numero']['clase']=='racional'
        q=e['numero']['valor'];return s.Rational(int(q['n']),int(q['d']))
    if k=='simbolo':assert e['nombre']=='x';return x
    if k=='suma':return s.Add(*(ast(h) for h in e['sumandos']))
    if k=='producto':return s.Mul(*(ast(h) for h in e['factores']))
    if k=='potencia':return ast(e['base'])**ast(e['exponente'])
    if k=='condicionado':return ast(e['cuerpo'])
    if k=='aplicacion':
        f=e['funcion'];args=list(map(ast,e['args']))
        if f=='potenciaReal':return args[0]**args[1]
        return {'sqrt':s.sqrt,'abs':s.Abs,'sign':s.sign}[f](*args)
    raise ValueError(k)
def canon(e):
    e=e.replace(s.Abs,lambda u:s.Abs(s.factor(u)))
    return s.factor(e)
data=json.load(sys.stdin);simplificados=primitivas=derivadas=legadas=vistas=conservadas=0
for c in data['casos']:
    if c.get('estado')=='presupuesto':
        assert c.get('math') and all('=' not in m and '\\approx' not in m for m in c['math'])
        assert isinstance(c.get('motivo'),str) and c['motivo']
        conservadas+=1;continue
    a,b,escala=map(s.Rational,c['parametros']);q=a*x**c.get('potencia',1)+b
    original=escala*s.Abs(q);mostrado=ast(c['panel'])
    assert s.simplify(canon(mostrado)-canon(original))==0,(c['id'],'panel',mostrado,original)
    simplificados+=c.get('simplificado',False)
    if 'primitiva' in c:
        f=ast(c['primitiva']);df=s.diff(f,x)
        if a:
            t=s.Symbol('t',positive=True)
            for signo in [-1,1]:
                sitio=(signo*t-b)/a
                assert s.simplify(canon(df.subs(x,sitio))-escala*t)==0,(c['id'],'primitiva')
            assert s.limit(f,x,-b/a,dir='+')==s.limit(f,x,-b/a,dir='-')
            cero=-b/a
            incremento=(f-f.subs(x,cero))/(x-cero)
            for lado in ['+','-']:
                assert s.limit(incremento,x,cero,dir=lado)==0,(c['id'],'derivada en el cero')
            # Independent endpoint integration of Abs(affine), split exactly at its zero.
            cortes=[s.Rational(-2),s.Rational(1)]
            if -2 < -b/a < 1:cortes.insert(1,-b/a)
            valor=0
            for lo,hi in zip(cortes,cortes[1:]):
                signo=s.sign(q.subs(x,(lo+hi)/2))
                valor+=s.integrate(escala*signo*q,(x,lo,hi))
        else:
            assert s.simplify(df-original)==0
            valor=3*escala*s.Abs(b)
        v=c['valor'];assert valor==s.Rational(int(v['n']),int(v['d'])),(c['id'],'Barrow')
        primitivas+=1
    if c.get('derivada') is not None:
        d=ast(c['derivada'])
        if a:
            t=s.Symbol('t',positive=True)
            for signo in [-1,1]:assert s.simplify(canon(d.subs(x,(signo*t-b)/a))-escala*a*signo)==0,(c['id'],'derivada',d)
        else:assert s.simplify(d)==0,(c['id'],'derivada constante')
        if a and escala:
            cero=-b/a
            assert not d.subs(x,cero).is_finite,(c['id'],'cúspide indebidamente extendida')
            cociente=(original-original.subs(x,cero))/(x-cero)
            assert s.limit(cociente,x,cero,dir='+')!=s.limit(cociente,x,cero,dir='-'),(c['id'],'no diferenciabilidad')
        if 'dominioDerivada' in c:
            dominio=c['dominioDerivada']
            if a and escala:
                assert dominio['tipo']=='excepto-punto'
                punto=dominio['punto'];assert s.Rational(int(punto['n']),int(punto['d']))==-b/a
            else:assert dominio['tipo']=='real-completo'
        if 'exclusion' in c:assert ast(c['exclusion'])==-b/a,(c['id'],'exclusión MathJax')
        derivadas+=1
    for clave in ['derivadaLegada','derivadaVista']:
        if c.get(clave) is None:continue
        d=ast(c[clave])
        if a:
            t=s.Symbol('t',positive=True)
            for signo in [-1,1]:assert s.simplify(canon(d.subs(x,(signo*t-b)/a))-escala*a*signo)==0,(c['id'],clave)
        else:assert s.simplify(d)==0,(c['id'],clave)
        if clave=='derivadaLegada':legadas+=1
        else:vistas+=1
print(json.dumps({'estado':'PASS','sympy':s.__version__,'casos':len(data['casos']),'simplificados':simplificados,
    'conservadas':conservadas,'verificadas':len(data['casos'])-conservadas,
    'primitivas':primitivas,'derivadas':derivadas,'derivadasLegadas':legadas,'derivadasVista':vistas,
    'alcance':'Identidades racionales exactas en ambos semiejes, continuidad y cocientes incrementales de la primitiva en el cero, Barrow independiente por partición. Dominio diferencial exacto y no diferenciabilidad en la cúspide; corpus finito, no tasa universal.'}))
