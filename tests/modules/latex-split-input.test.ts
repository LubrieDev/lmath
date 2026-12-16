import { describe, test, igual } from "../runner";
import { dividirEcuaciones } from "../../src/engine/parsing/dividirEcuaciones";

describe("explicit LaTeX split input", () => {
  test("physical newlines inside braces/parentheses remain in their equation", () => {
    const rows = dividirEcuaciones("y=\\frac{1+\n\\frac{x}{2}}{3}\ny=(x+\n1)");
    igual(rows.length, 2);
    igual(rows[0].replace(/\s/g, ""), String.raw`y=\frac{1+\frac{x}{2}}{3}`);
    igual(rows[1].replace(/\s/g, ""), "y=(x+1)");
  });
  test("complete equations and cases keep their existing line boundaries", () => {
    const rows = dividirEcuaciones("y=(x+1)\ny=1/(x-1)");
    igual(rows.length, 2);
    igual(rows[0], "y=(x+1)"); igual(rows[1], "y=1/(x-1)");
    igual(dividirEcuaciones(String.raw`\begin{cases}x+y=2\\x-y=0\end{cases}`).length, 2);
  });
  test("continuation rows represent one equation", () => {
    const rows = dividirEcuaciones(String.raw`\begin{split}&y=x^{10}+2x^9\\&+3x^8+4x^7\end{split}`);
    igual(rows.length, 1);
    igual(rows[0].replace(/\s/g, ""), "y=x^{10}+2x^9+3x^8+4x^7");
  });
  test("a negative right-hand side and periodic family remain attached", () => {
    const rows = dividirEcuaciones(String.raw`\begin{split}&y=-\arctan(x)\\[1ex]&+k\pi,\quad k\in\mathbb{Z}\end{split}`);
    igual(rows.length, 1);
    igual(rows[0].replace(/\s/g, ""), String.raw`y=-\arctan(x)+k\pi,\quadk\in\mathbb{Z}`);
  });
});
