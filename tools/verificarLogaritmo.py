"""Independent high-precision numerical regression evidence, not proof.

The kernel's finite Horner polynomial plus rigorous remainder supplies the
mathematical enclosure check. These mpmath comparisons add a separate oracle.
"""
import json
import sys
import mpmath as mp


def rational(q):
    return mp.mpf(q['n']) / mp.mpf(q['d'])


results = []
for case in json.load(sys.stdin):
    references = []
    checks = []
    for precision in (4352, 4608):
        with mp.workprec(precision):
            reference = mp.log(rational(case['argumento']))
            checks.append(rational(case['inferior']) <= reference <= rational(case['superior']))
            references.append(reference)
    with mp.workprec(4608):
        stable = abs(references[0] - references[1]) < mp.power(2, -2000)
    results.append({'insideAtBothPrecisions': all(checks), 'stableAbsolute2000Bits': bool(stable)})
print(json.dumps({'mpmath': mp.__version__, 'referenceBits': [4352, 4608], 'results': results}))
