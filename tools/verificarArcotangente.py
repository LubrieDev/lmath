"""Independent numerical atan regression; kernel replay supplies the proof."""
import json
import sys
from fractions import Fraction
import mpmath as mp
results=[]
for case in json.load(sys.stdin):
    value=case['valor']
    q=lambda v:Fraction(int(v['n']),int(v['d']))
    source=q(case['argumento']);lower,upper=q(value['inferior']),q(value['superior'])
    width=0<=upper-lower<=Fraction(1,2**value['bitsAbsolutos'])
    references=[];checks=[]
    for precision in (4352,4608):
        with mp.workprec(precision):
            reference=mp.atan(mp.mpf(source.numerator)/source.denominator);references.append(reference)
            lo,hi=mp.mpf(lower.numerator)/lower.denominator,mp.mpf(upper.numerator)/upper.denominator
            checks.append(lo<=reference<=hi)
    with mp.workprec(4608):
        stable=abs(references[0]-references[1])<mp.power(2,-2000)
    results.append({'correct':bool(width and all(checks)),'stableAbsolute2000Bits':bool(stable)})
print(json.dumps({'mpmath':mp.__version__,'referenceBits':[4352,4608],'results':results}))
