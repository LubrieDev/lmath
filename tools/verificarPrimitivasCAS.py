"""Independent differentiation and strict written-domain samples; no LMath code."""
import json
import sys
import ast
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tmp/e17/python"))
import sympy as sp
if sp.__version__ != "1.14.0":
    raise RuntimeError("Expected isolated SymPy 1.14.0")
x = sp.Symbol("x", real=True)
names = dict(x=x,e=sp.E,pi=sp.pi,ln=sp.log,log=sp.log,abs=sp.Abs,sqrt=sp.sqrt,atan=sp.atan)
def read(text, evaluate=True):
    return sp.sympify(text.replace("^", "**"),locals=names,rational=True,evaluate=evaluate)
def defined(text, point):
    source=text.replace("^", "**")
    def nonzero(a):
        zero=a.is_zero
        return zero is False or zero is None and sp.simplify(a).is_zero is False
    def visit(n):
        if isinstance(n,ast.Constant):
            return sp.Rational(ast.get_source_segment(source,n))
        if isinstance(n,ast.Name):
            return dict(x=point,e=sp.E,pi=sp.pi)[n.id]
        if isinstance(n,ast.UnaryOp):
            a=visit(n.operand)
            return -a if isinstance(n.op,ast.USub) else a
        if isinstance(n,ast.BinOp):
            a,b=visit(n.left),visit(n.right)
            if isinstance(n.op,ast.Add):return a+b
            if isinstance(n.op,ast.Sub):return a-b
            if isinstance(n.op,ast.Mult):return a*b
            if isinstance(n.op,ast.Div):
                if not nonzero(b):raise ValueError("zero denominator")
                return a/b
            if isinstance(n.op,ast.Pow):
                if not b.is_Rational:raise ValueError("nonrational exponent")
                if b<=0 and not nonzero(a):raise ValueError("zero power base")
                if b.q%2==0 and a.is_nonnegative is not True:raise ValueError("nonreal power")
                return a**b
        if isinstance(n,ast.Call) and isinstance(n.func,ast.Name):
            args=[visit(h) for h in n.args]
            if n.func.id in ("log","ln"):
                if args[0].is_positive is not True:raise ValueError("log argument")
                if len(args)>1 and (args[1].is_positive is not True or not nonzero(args[1]-1)):raise ValueError("log base")
                return sp.log(*args)
            if n.func.id=="sqrt":
                if args[0].is_nonnegative is not True:raise ValueError("nonreal root")
                return sp.sqrt(*args)
            if n.func.id=="abs":return sp.Abs(*args)
            if n.func.id=="atan":return sp.atan(*args)
        raise ValueError("unsupported syntax")
    try:
        visit(ast.parse(source,mode="eval").body)
        return True
    except (ValueError,ZeroDivisionError):
        return False
def check(case):
    source,primitive = read(case["original"]),read(case["primitiva"])
    # This replacement is used solely for a local derivative identity. It does
    # not equate real log(abs(u)) with log(u), or establish a domain statement.
    # Product expansion may introduce branch constants, whose local derivative
    # is zero. In particular log(3*abs(x)) must expose log(abs(x)).
    formal = sp.expand_log(primitive,force=True).replace(lambda h:h.func is sp.log and len(h.args)==1 and h.args[0].func is sp.Abs,
                               lambda h:sp.log(h.args[0].args[0]))
    derivative = sp.diff(formal,x)
    delta=sp.cancel(derivative-source,extension=True)
    equal = delta == 0
    checked,bad=0,[]
    for point in map(sp.Rational,[-7,-3,-2,-1,"-1/2",0,"1/2",1,2,3,7]):
        if not defined(case["original"],point):
            continue
        if not defined(case["primitiva"],point):
            bad.append(dict(punto=str(point),motivo="dominio"));continue
        if sp.simplify(delta.subs(x,point)) != 0:
            bad.append(dict(punto=str(point),motivo="valor"));continue
        checked+=1
    return dict(simbolica=equal,puntosExactos=checked,contraejemplos=bad)
if __name__ == "__main__":
    print(json.dumps(dict(sympy=sp.__version__,resultados=[check(c) for c in json.load(sys.stdin)])))
