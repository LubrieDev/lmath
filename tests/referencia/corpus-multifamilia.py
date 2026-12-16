"""Independent generated-family oracle; no LMath execution or distributed dependency."""
import importlib.util
import json
import math
from fractions import Fraction as Q
from pathlib import Path
import sympy as s
import mpmath as mp

assert s.__version__ == '1.14.0' and mp.__version__ == '1.3.0'
# Reuse maintained readers instead of implementing another AST/domain engine.
spec = importlib.util.spec_from_file_location('barrow_reference', 'tools/verificarBarrowEstresCAS.py')
barrow = importlib.util.module_from_spec(spec)
spec.loader.exec_module(barrow)
text = Path('tools/verificarFraccionesAnidadasCAS.py').read_text(encoding='utf-8')
marker = 'data = json.load(sys.stdin)'
assert text.count(marker) == 1
rational = {}
exec(compile(text.split(marker)[0], 'maintained-rational-reference-prefix', 'exec'), rational)
x, y = rational['x'], rational['y']
parse = lambda t: s.sympify(t, locals={'x': x, 'y': y, 'e': s.E, 'ln': s.log}, rational=True)
payload = json.load(__import__('sys').stdin)
failures, counts, partial = [], {}, 0

def near(got, expected, tolerance=3e-13):
    return got is not None and math.isfinite(float(got)) and abs(float(got)-float(expected)) <= tolerance*max(1, abs(float(expected)))

def require(ok, message):
    if not ok:
        raise AssertionError(message)

def projection(q):
    try:
        return float(q)
    except OverflowError:
        return math.inf if q > 0 else -math.inf

def pairs(source):
    named, vectors, points = {}, [], []
    for line in source.splitlines():
        if '=' not in line:
            a,b = named[line[0]],named[line[1]]
            vectors.append(tuple(v-u for u,v in zip(a,b)))
            continue
        name, body = line.split('=')
        values = []
        for text in body.strip('()').split(','):
            v = s.sympify(text, rational=True)
            require(v.is_Rational, 'generated rational coordinate')
            values.append(Q(int(v.p),int(v.q)))
        named[name] = tuple(values)
        (points if name[0].isupper() else vectors).append(tuple(values))
    return vectors,points

for row in payload['rows']:
    c, o = row['caso'], row['observado']
    f, d = c['familia'], c['datos']
    if row['estado'] == 'parcial':
        partial += 1
        continue
    counts[f] = counts.get(f, 0) + 1
    try:
        if f == 'explicita':
            expr = parse(c['fuente'])
            for v in o['samples']:
                if v['x'] == d[2]:
                    require(not math.isfinite(float(v['legacy'])) and not math.isfinite(float(v['native'])), 'original pole')
                else:
                    expected = expr.subs(x, s.Rational(str(v['x'])))
                    require(near(v['legacy'], expected) and near(v['native'], expected), 'numerical source agreement')
        elif f == 'implicita':
            if not o['despeje'] or not o['despeje']['completo']:
                partial += 1
                continue
            left, right = c['fuente'].split('=')
            equation = parse(left)-parse(right)
            rhs = o['despeje']['ecuacion'].split('=')[1]
            roots = [s.sympify(rhs, locals={'x': x, 'pm': lambda u, sign=sign: sign*u}, rational=True) for sign in [-1, 1]]
            for a in [-3, s.Rational(-1, 2), 0, s.Rational(1, 2), 3, d[2]]:
                expected = s.solve(equation.subs(x, a), y)
                actual = [r.subs(x, a) for r in roots]
                require(all(any(s.simplify(u-v)==0 for v in actual) for u in expected), 'missing implicit branch')
                require(all(any(s.simplify(u-v)==0 for v in expected) for u in actual), 'spurious implicit branch')
        elif f == 'sistema':
            eq = [parse(a)-parse(b) for a,b in (e.split('=') for e in c['fuente'].splitlines())]
            solutions = list(s.linsolve(eq, (x,y)))
            r = o['sistema']
            require(len(solutions)==1 and r['tipo']=='puntos' and len(r['puntos'])==1, 'linear completeness')
            p = r['puntos'][0]
            require(near(p['x'], solutions[0][0]) and near(p['y'], solutions[0][1]), 'linear coordinates')
        elif f == 'derivada':
            expected = s.diff(parse(c['fuente']), x)
            for kind in ['text', 'latex']:
                require(s.simplify(barrow.read(o['printed'][kind])-expected)==0, 'independent '+kind+' derivative')
        elif f == 'integral':
            a,b,h,lo,hi = d
            integrand = a*x**2+b*x+h
            printed = o['printed']
            require(printed['operator'] is not None and s.expand(barrow.read(printed['operator'])-integrand)==0, 'printed operator')
            require(printed['value'] is not None and barrow.read(printed['value'])==s.integrate(integrand,(x,lo,hi)), 'exact printed area')
            if printed['primitive'] is not None:
                require(s.simplify(s.diff(barrow.read(printed['primitive']),x)-integrand)==0, 'printed primitive')
        elif f == 'simplificacion':
            original = o['printed']['original']
            value, domain = rational['rational'](original)
            for kind in ['text','latex']:
                candidate = o['printed'][kind]
                actual, exclusion = rational['rational'](candidate)
                require(s.cancel(value-actual)==0, 'exact '+kind+' identity')
                same = rational['same_domain'](domain, exclusion)
                require(same is not False, 'changed '+kind+' domain')
                if same is None:
                    for a in [-2,-1,0,1,2]:
                        for b in [-1,0,2]:
                            def evaluate(e):
                                try: return rational['read'](e, {'x': s.Integer(a), 'y': s.Integer(b)})
                                except rational['Undefined']: return None
                            u,v = evaluate(original),evaluate(candidate)
                            require((u is None)==(v is None) and (u is None or s.simplify(u-v)==0), 'exact source-domain observation')
        elif f in ['vector','puntos']:
            vectors,points = pairs(c['fuente'])
            if f == 'puntos':
                expected = [(a+b)/2 for a,b in zip(*points)]
                require(all(math.isfinite(float(v)) and float(v)==projection(q) for v,q in zip(o['puntos']['medio'],expected)), 'finite midpoint')
                with mp.workdps(100):
                    delta = [mp.mpf((b-a).numerator)/(b-a).denominator for a,b in zip(*points)]
                    require(near(o['puntos']['distancia']['valor'],mp.hypot(*delta)), 'distance after exact subtraction')
            else:
                (ax,ay),(bx,by) = vectors
                dot,det = ax*bx+ay*by,ax*by-ay*bx
                nonzero = any([ax,ay]) and any([bx,by])
                relation = None if not nonzero else 'perpendicular' if dot==0 else 'paralelo' if det==0 else None
                p = o['vector']['par']
                require(p['relacion']==relation, 'exact written relation')
                for key,expected in [('escalar',dot),('determinante',det),('areaParalelogramo',abs(det)),('areaTriangulo',abs(det)/2)]:
                    require(float(p[key]['valor'])==projection(expected), 'rational projection: '+key)
                    require(p[key]['exacto'] is not None and Q(p[key]['exacto'])==expected, 'exact measure: '+key)
                for v,expected in zip(o['vector']['vectores'],vectors):
                    require(all(float(a)==projection(b) for a,b in zip(v['componentes'],expected)), 'component projection')
                if nonzero:
                    with mp.workdps(100):
                        expected = mp.atan2(abs(mp.mpf(det.numerator)/det.denominator),mp.mpf(dot.numerator)/dot.denominator)
                        require(near(p['angulo'],expected), 'scale-invariant angle')
                    for v in o['vector']['vectores']:
                        require(v['direccion'] is not None and v['unitario'] is not None and near(math.hypot(*v['unitario']),1), 'finite direction and unit norm')
                else:
                    require(p['angulo'] is None, 'zero vector angle')
    except Exception as error:
        failures.append({'id':c['id'],'family':f,'source':c['fuente'],'error':str(error)})

print(json.dumps({'seed':payload['seed'],'sympy':s.__version__,'mpmath':mp.__version__,'checked':counts,'partial':partial,'failures':failures,
 'scope':'Independent original-source SymPy/Fraction/mpmath checks and maintained actual-text/TeX AST readers. Rational domain identity where proved by the maintained oracle; otherwise exact finite domain observations. Not native MathJax pixels, mobile, timing or universal completeness.'}))
