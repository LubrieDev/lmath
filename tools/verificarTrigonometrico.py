"""Independent numerical regression; kernel finite polynomial replay supplies proof."""
import json
import sys
from fractions import Fraction
import mpmath as mp

results=[]
for case in json.load(sys.stdin):
    value=case['valor']
    q=lambda v:Fraction(int(v['n']),int(v['d']))
    source=q(case['argumento'])
    width=all(0<=q(value[name]['superior'])-q(value[name]['inferior'])<=Fraction(1,2**value['bitsAbsolutos']) for name in ('seno','coseno'))
    references=[];checks=[]
    for precision in (4352,4608):
        with mp.workprec(precision):
            angle=mp.mpf(source.numerator)/source.denominator
            current=[mp.sin(angle),mp.cos(angle)];references.append(current)
            for name,reference in zip(('seno','coseno'),current):
                lower,upper=q(value[name]['inferior']),q(value[name]['superior'])
                lo,hi=mp.mpf(lower.numerator)/lower.denominator,mp.mpf(upper.numerator)/upper.denominator
                checks.append(lo<=reference<=hi)
    with mp.workprec(4608):
        stable=all(abs(a-b)<mp.power(2,-2000) for a,b in zip(*references))
    results.append({'correct':bool(width and all(checks)),'stableAbsolute2000Bits':bool(stable)})
print(json.dumps({'mpmath':mp.__version__,'referenceBits':[4352,4608],'results':results}))
