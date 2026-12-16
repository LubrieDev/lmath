"""Independent standard-library Fraction oracle: original source, no LMath AST."""
import ast
import json
import sys
from fractions import Fraction


def root(q, k):
    if k.denominator != 1 or not 1 <= k <= 64:
        raise ValueError("root index outside declared real grammar")
    k = int(k)
    if q < 0 and k % 2 == 0:
        raise ValueError("nonreal root")

    def integer(n):
        lo, hi = 0, 1 << ((n.bit_length() + k - 1) // k)
        while lo < hi:
            mid = (lo + hi + 1) // 2
            if mid ** k <= n:
                lo = mid
            else:
                hi = mid - 1
        if lo ** k != n:
            raise ValueError("nonrational root")
        return lo

    return Fraction((-1 if q < 0 else 1) * integer(abs(q.numerator)), integer(q.denominator))


def evaluate(text):
    source = text.replace("^", "**")

    def written_integer(node):
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.UAdd, ast.USub)):
            return written_integer(node.operand)
        return isinstance(node, ast.Constant) and Fraction(ast.get_source_segment(source, node)).denominator == 1

    def visit(node):
        if isinstance(node, ast.Constant) and type(node.value) in (int, float):
            return Fraction(ast.get_source_segment(source, node))
        if isinstance(node, ast.UnaryOp):
            value = visit(node.operand)
            if isinstance(node.op, ast.USub):
                return -value
            if isinstance(node.op, ast.UAdd):
                return value
        if isinstance(node, ast.BinOp):
            a, b = visit(node.left), visit(node.right)
            if isinstance(node.op, ast.Add):
                return a + b
            if isinstance(node.op, ast.Sub):
                return a - b
            if isinstance(node.op, ast.Mult):
                return a * b
            if isinstance(node.op, ast.Div):
                return a / b
            if isinstance(node.op, ast.Pow):
                if not -64 <= b.numerator <= 64 or b.denominator > 64:
                    raise ValueError("power outside declared grammar")
                fraction = isinstance(node.right, ast.BinOp) and isinstance(node.right.op, ast.Div) and written_integer(node.right.left) and written_integer(node.right.right)
                if a < 0 and b.denominator != 1 and not fraction:
                    raise ValueError("principal real decimal/computed power")
                if a == 0 and b <= 0:
                    raise ValueError("undefined zero power")
                return root(a, Fraction(b.denominator)) ** b.numerator
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name):
            args = [visit(n) for n in node.args]
            if node.func.id == "sqrt" and len(args) == 1:
                return root(args[0], Fraction(2))
            if node.func.id == "cbrt" and len(args) == 1:
                return root(args[0], Fraction(3))
            if node.func.id == "nthRoot" and len(args) == 2:
                return root(*args)
            if node.func.id == "abs" and len(args) == 1:
                return abs(args[0])
        raise ValueError("outside rational grammar")

    try:
        q = visit(ast.parse(source, mode="eval").body)
        return {"n": str(q.numerator), "d": str(q.denominator)}
    except (ValueError, ZeroDivisionError, SyntaxError):
        return None


if __name__ == "__main__":
    assert evaluate("9007199254740993")["n"] == "9007199254740993"
    assert evaluate("(-32)^0.2") is None
    assert evaluate("0*(1/0)") is None
    assert evaluate("(-32)^(1/5)") == {"n": "-2", "d": "1"}
    print(json.dumps([evaluate(s) for s in json.load(sys.stdin)]))
