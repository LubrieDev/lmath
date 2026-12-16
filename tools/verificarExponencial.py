"""Independent high-precision numerical regression oracle, not symbolic proof.

mpmath at two working precisions checks offered rational intervals. The kernel's
Horner/remainder certificate checker supplies mathematical enclosure evidence;
numerical agreement here only adds an independently implemented regression check.
"""
import json
import sys
import mpmath as mp


def rational(q):
    return mp.mpf(q['n']) / mp.mpf(q['d'])


cases = json.load(sys.stdin)
results = []
for case in cases:
    references = []
    checks = []
    for precision in (4096, 4352):
        with mp.workprec(precision):
            reference = mp.exp(rational(case['argumento']))
            checks.append(rational(case['inferior']) <= reference <= rational(case['superior']))
            references.append(reference)
    with mp.workprec(4352):
        stable = abs(references[0] - references[1]) < mp.power(2, -2000)
    results.append({'insideAtBothPrecisions': all(checks), 'stableAbsolute2000Bits': bool(stable)})
print(json.dumps({'mpmath': mp.__version__, 'referenceBits': [4096, 4352], 'results': results}))
