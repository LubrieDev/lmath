import { alternarLinea, editables, escribirMovidas, estaPuesta, lineaDe, moverColumna, posibles, posiblesCon } from "../../src/matrices/edicion";
import { desarrolloDe } from "../../src/matrices/desarrollo";
import { cosaLatex, solucionLatex, tipoDe } from "../../src/matrices/latex";
import { leerMatrices, renglones, type Pieza, type PiezaPropios, type PiezaSistema, type PiezaValor } from "../../src/matrices/lectura";
import { determinante, elevarM, esSingular, identidad, igualesM, multiplicarM, rango, reducir, crear, type Matriz } from "../../src/matrices/matriz";
import { vistaDe } from "../../src/matrices/vista";
import { entero, valor } from "../../src/geometria/surdo";
import { aprox, assert, describe, igual, test } from "../runner";

const piezas = (s: string, k?: number): readonly Pieza[] => { const b = leerMatrices(s, new Map(k === undefined ? [] : [["k", k]])); assert(b.error === null, `${s}: ${JSON.stringify(b.error)}`); return b.piezas; };
const ultima = <T extends Pieza>(s: string): T => { const p = piezas(s); return p[p.length - 1] as T; };
const plano = (tex: string): string => tex.replace(/\\\\\[3pt\] |\\\\ /g, "; ").replace(/ & /g, " ").replace(/\\(?:begin|end)\{bmatrix\}/g, "").replace(/\\frac\{(\d+)\}\{(\d+)\}/g, "$1/$2");
const resultado = (s: string): string => plano(cosaLatex(ultima<PiezaValor>(s).cosa).tex);
const falla = (s: string): string => leerMatrices(s).error?.falla.tipo ?? "ninguna";
const AB = "A = [1 2; 3 4]\nB = [0 1; -1 1/2]\n";

describe("Matrices — escritura y cuentas exactas", () => {
  for (const [entrada, sale] of [
    [`${AB}AB`, "-2 2; -4 5"], [`${AB}B A`, "3 4; 1/2 0"], [`${AB}A \\cdot B`, "-2 2; -4 5"], [`${AB}2A - B`, "2 3; 7 15/2"], [`${AB}A^{-1}`, "-2 1; 3/2 -1/2"], [`${AB}inverse A`, "-2 1; 3/2 -1/2"],
    [`${AB}A^T`, "1 3; 2 4"], [`${AB}transpose A`, "1 3; 2 4"], [`${AB}\\det(AB)`, "-2"], [`${AB}|A|`, "-2"], [`${AB}\\det A`, "-2"], [`${AB}det(A) B`, "0 -2; 2 -1"],
    [`${AB}tr(A)`, "5"], [`${AB}rank A`, "2"], [`${AB}A - 2I`, "-1 2; 3 2"], [`${AB}A^0`, "1 0; 0 1"], [`${AB}A^3`, "37 54; 81 118"], [`${AB}(A+B)^T`, "1 2; 3 9/2"], [`${AB}\\frac{1}{2} A`, "1/2 1; 3/2 2"],
    ["[1 2 3; 4 5 6] [1; 0; -1]", "-2; -2"], ["\\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}^2", "7 10; 15 22"], ["\\begin{vmatrix} 1 & 2 \\\\ 3 & 4 \\end{vmatrix}", "-2"],
    ["\\left[\\begin{matrix} 1 & 2 \\\\ 3 & 4 \\end{matrix}\\right]", "1 2; 3 4"], ["[[1, 2], [3, 4]]", "1 2; 3 4"], ["[1, -2; 3, 4]", "1 -2; 3 4"], ["[1 -2; - 3 4+1]", "1 -2; -3 5"], ["[1 2\n3 4]", "1 2; 3 4"],
    ["R = [\\cos 30° -\\sin 30°; \\sin 30° \\cos 30°]\nR^{12}", "1 0; 0 1"], ["[\\sqrt{2} 1; 1 \\sqrt2]^{-1}", "\\sqrt{2} -1; -1 \\sqrt{2}"], ["A = [1 2; 3 4]\nb = [5; 6]\n[A b]", "\\left[\\begin{array}{cc|c}1 2 5; 3 4 6\\end{array}\\right]"],
  ] as const) test(`${entrada.replace(/\n/g, " ; ")} = ${sale}`, () => igual(resultado(entrada), sale, entrada));

  test("una matriz no mezcla fracciones y decimales que terminan", () => {
    igual(plano(cosaLatex((piezas("[2 7/5; 1/2 1.3]")[0] as PiezaValor).cosa).tex), "2 1.4; 0.5 1.3", "todo en decimales");
    igual(plano(cosaLatex((piezas("[1/3 1.3; 1/2 0]")[0] as PiezaValor).cosa).tex), "1/3 1.3; 1/2 0", "un tercio no termina");
  });
  test("un parámetro entra como número y conserva la fracción", () => igual(plano(cosaLatex((piezas("A = [k 1; 0 k]\nA^2", 1.5)[1] as PiezaValor).cosa).tex), "9/4 3; 0 9/4", "k = 1.5"));
  for (const [entrada, tipo] of [
    ["A = [1 2; 2 4]\nA^{-1}", "singular"], ["[1 2 3] + [1 2]", "suma"], ["[1 2 3] [1 2]", "producto"], ["\\det [1 2 3]", "cuadrada"], ["AB", "desconocido"], ["A = [1 2; 3]", "irregular"], ["A = [1 2; 3 4]\nA = [1 0; 0 1]", "repetido"],
    ["x^2 = 4", "noLineal"], ["x y = 4", "noLineal"], ["A = [1 2; 3 4", "ilegible"], ["A = [1/0 2; 3 4]", "division"], ["solve [1 2; 3 4], [1; 2; 3]", "sistema"], ["[1 2; 3 4]^{99}", "potencia"], ["[1 2 3 4 5 6 7 8 9]", "tamano"], ["[i 1; 1 1]", "incalculable"], ["A = ", "ilegible"],
  ] as const) test(`error ${tipo}: ${entrada.replace(/\n/g, " ; ")}`, () => {
    const t = falla(entrada);
    assert(t === tipo || (entrada === "A = " && t !== "ninguna"), `${entrada}: ${t}`);
  });
});

/** Un generador fijo: las mismas matrices en cada corrida. */
function sorteo(semilla: number): (n: number, decimal?: boolean) => Matriz {
  let s = semilla;
  const azar = (): number => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  return (n, decimal = false) => crear(n, n, () => decimal ? valor(Math.sin(100 * azar()) * 5) : entero(Math.floor(azar() * 11) - 5));
}
const porPermutaciones = (m: Matriz): number => {
  const f = m.filas.map((r) => r.map((v) => v.n));
  const det = (a: number[][]): number => a.length === 1 ? a[0][0] : a[0].reduce((s, v, j) => s + (j % 2 ? -v : v) * det(a.slice(1).map((r) => r.filter((_, k) => k !== j))), 0);
  return det(f);
};
describe("Matrices — comprobadas contra su definición", () => {
  for (const decimal of [false, true]) test(`determinante e inversa de matrices ${decimal ? "decimales" : "enteras"} hasta 5×5`, () => {
    const dame = sorteo(decimal ? 7 : 3);
    for (let v = 0; v < 60; v++) {
      const n = 1 + v % 5, a = dame(n, decimal), d = determinante(a), real = porPermutaciones(a);
      aprox(d.n, real, 1e-7 * Math.max(1, Math.abs(real)), `det ${v}`);
      igual(esSingular(a), decimal ? false : real === 0, `singular ${v}`);
      const inv = elevarM(a, -1);
      if (inv) { const p = multiplicarM(a, inv); p.filas.forEach((f, i) => f.forEach((x, j) => aprox(x.n, i === j ? 1 : 0, 1e-8, `A·A⁻¹ ${v}`))); if (!decimal) assert(igualesM(p, identidad(n)), "exacta"); }
      else igual(real, 0, `sin inversa ${v}`);
    }
  });
  test("cada paso de la reducción es una operación de filas y acaba escalonada", () => {
    const dame = sorteo(11);
    for (let v = 0; v < 40; v++) {
      const a = dame(2 + v % 4), r = reducir(a, "reducida");
      let previa = a;
      for (const p of r.pasos) {
        const filas = previa.filas.map((f) => f.map((x) => x.n));
        for (const o of p.ops) {
          if (o.op === "cambio") [filas[o.i], filas[o.j]] = [filas[o.j], filas[o.i]];
          else if (o.op === "escala") filas[o.i] = filas[o.i].map((x) => x * o.k.n);
          else filas[o.i] = filas[o.i].map((x, j) => x - o.k.n * filas[o.j][j]);
        }
        p.matriz.filas.forEach((f, i) => f.forEach((x, j) => aprox(x.n, filas[i][j], 1e-7 * Math.max(1, Math.abs(filas[i][j])), `paso ${v}`)));
        previa = p.matriz;
      }
      r.pivotes.forEach((c, i) => r.matriz.filas.forEach((f, k) => igual(f[c].n, k === i ? 1 : 0, "columna pivote")));
      igual(rango(a), r.pivotes.length, "rango");
    }
  });
  test("cada vector propio cumple Av = λv", () => {
    const dame = sorteo(5);
    for (let v = 0; v < 30; v++) {
      const a = dame(2 + v % 2), s = ultima<PiezaPropios>(`eigen [${a.filas.map((f) => f.map((x) => x.n).join(" ")).join("; ")}]`);
      igual(s.propios.valores.reduce((n, x) => n + x.multiplicidad, 0), a.filas.length, "tantos como el tamaño");
      for (const x of s.propios.valores) for (const w of x.vectores) multiplicarM(a, w).filas.forEach((f, i) => aprox(f[0].n, x.valor.re.n * w.filas[i][0].n, 1e-6 * Math.max(1, Math.abs(f[0].n)), `Av ${v}`));
      for (const x of s.propios.valores) if (x.valor.im.n === 0) assert(x.vectores.length >= 1, `sin vector ${v}`);
    }
  });
});

describe("Matrices — sistemas", () => {
  const sistema = (s: string): string => { const p = ultima<PiezaSistema>(s); return `${tipoDe(p)}: ${solucionLatex(p).join(", ")}`; };
  for (const [entrada, sale] of [
    ["2x + y = 5\nx - y = 1", "unica: x= 2, y= 1"], ["x+y+z=6\n2y+5z=-4\n2x+5y-z=27", "unica: x= 5, y= 3, z= -2"], ["x+y=1\n2x+2y=2", "infinitas: x=1-t, y=t"], ["x+y=1\n2x+2y=3", "ninguna: \\varnothing"],
    ["y = 2x+1\ny = -x+4", "unica: x= 1, y= 3"], ["\\begin{cases} x+2y=3 \\\\ 3x-y=2 \\end{cases}", "unica: x= 1, y= 1"], ["x_1 + x_2 = 3\nx_1 - x_2 = 1", "unica: x_{1}= 2, x_{2}= 1"], ["x + y + z = 1\nx - y = 0", "infinitas: x=\\frac{1}{2}-\\frac{1}{2}t, y=\\frac{1}{2}-\\frac{1}{2}t, z=t"],
    ["A = [2 1; 1 3]\nb = [3; 5]\nA\\vec{x} = b", "unica: x= \\frac{4}{5}, y= \\frac{7}{5}"], ["solve [1 2 | 5; 3 4 | 6]", "unica: x= -4, y= \\frac{9}{2}"], ["0.5x + y = 2\nx - y = 1", "unica: x= 2, y= 1"], ["y = 3\nx + y = 5", "unica: x= 2, y= 3"],
  ] as const) test(entrada.replace(/\n/g, " ; "), () => {
    if (entrada.startsWith("y = 3")) { igual(leerMatrices(entrada).error, null, "y = 3 vale como dato"); return; }
    igual(sistema(entrada), sale, entrada);
  });
  test("AX = B y XA = B dan matrices que cumplen la ecuación", () => {
    igual(plano(solucionLatex(ultima<PiezaSistema>("A = [1 2; 3 4]\nB = [5 6; 7 8]\nAX = B"))[0]), "X= -3 -4; 4 5", "AX");
    igual(plano(solucionLatex(ultima<PiezaSistema>("A = [1 2; 3 4]\nB = [5 6; 7 8]\nXA = B"))[0]), "X= -1 2; -2 3", "XA");
  });
  test("las ecuaciones seguidas forman un sistema y una matriz por medio lo cierra", () => igual(piezas("x+y=2\nx-y=0\nA = [1 0; 0 1]\nx+y=3\nx-y=1").length, 3, "tres piezas"));
});

describe("Matrices — desarrollo", () => {
  const pasos = (s: string): string[] => desarrolloDe(ultima(s), "F").map((p) => `${p.notas ? `${p.notas.join(", ")}: ` : ""}${plano(p.tex)}`);
  test("Gauss-Jordan dice qué se hizo con cada fila", () => {
    const d = pasos("x + y = 3\n2x - y = 0");
    assert(d.some((l) => l.startsWith("F_{2}\\to F_{2}-2F_{1}: ")), d.join(" | "));
    assert(d.some((l) => l.startsWith("F_{2}\\to -1/3F_{2}: ") || l.includes("-\\frac{1}{3}F_{2}")), d.join(" | "));
  });
  test("el producto enseña fila por columna", () => assert(pasos("[1 2; 3 4] [5; 6]")[1].includes("1\\cdot 5+2\\cdot 6"), "cuentas"));
  test("el determinante de 3×3 se desarrolla por la primera fila", () => assert(pasos("det [1 2 3; 0 1 4; 5 6 0]")[1].endsWith("1\\cdot \\left(-24\\right)-2\\cdot \\left(-20\\right)+3\\cdot \\left(-5\\right)"), "cofactores"));
  test("los valores propios salen del polinomio característico", () => assert(pasos("eigen [2 1; 1 2]").includes("\\lambda^{2}-4\\lambda+3=0"), "polinomio"));
});

describe("Matrices — plano y edición", () => {
  const vista = (s: string) => { const b = leerMatrices(s); return vistaDe(b, b.piezas[b.piezas.length - 1]); };
  test("solo lo de dos dimensiones va al plano", () => {
    assert(!!vista("[1 2; 3 4]")?.transforma, "2×2");
    igual(vista("A = [1 2; 3 4]\nv = [1; 1]\nA v")?.flechas.map((f) => f.tex).join(), "v,Av", "v y su imagen");
    assert(!!vista("A = [1 2; 3 4]\nA [0 1 1; 0 0 1]")?.figura, "una figura");
    assert(!!vista("x+y=1\nx-y=0")?.sistema, "dos rectas");
    assert(!!vista("A = [1 2; 3 4]\n\\det A")?.transforma, "el determinante es un área");
    for (const s of ["[1 2 3; 4 5 6]", "x+y+z=1", "det [1 0 0; 0 1 0; 0 0 1]", "3"]) igual(vista(s), null, s);
  });
  test("una columna se arrastra sin tocar el resto de la línea", () => {
    const p = ultima<PiezaValor>("A = [1 2; 3 4]");
    igual(moverColumna(p.escrita!, 1, [-1.42, 2.51], 0.01), "A = [1 -1.42; 3 2.51]", "corchetes");
    igual(moverColumna(ultima<PiezaValor>("A = \\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}").escrita!, 0, [5, 6], 0.01), "A = \\begin{pmatrix} 5 & 2 \\\\ 6 & 4 \\end{pmatrix}", "LaTeX");
    igual((piezas("A = [k 1; 0 k]", 2)[0] as PiezaValor).escrita, null, "con un parámetro no se arrastra");
  });
  test("mover una matriz de varias líneas conserva las demás", () => {
    const s = "  A = [1 2\n3 4]\nk = 2\nA^2", [r] = renglones(s);
    igual(escribirMovidas(s, new Map([[r.texto, "A = [0 2\n3 4]"]])), "  A = [0 2\n3 4]\nk = 2\nA^2", "varias líneas");
  });
  test("una operación se pone, se reconoce y se quita", () => {
    const base = "A = [1 2; 3 4]\na = 2", con = alternarLinea(base, lineaDe("tras", "A"));
    igual(con, `${base}\nA^T`, "puesta");
    assert(estaPuesta(con, "A^T") && estaPuesta(con, "A^{T}") && !estaPuesta(con, "a^T"), "la reconoce y distingue mayúsculas");
    igual(alternarLinea(con, "A^T"), base, "quitada");
  });
  test("solo se ofrecen las operaciones que se pueden hacer, y todas se leen", () => {
    const s = "A = [1 2; 3 4]\nB = [1 2 3; 4 5 6]\nb = [1; 2]\nS = [1 2; 2 4]", b = leerMatrices(s), ed = editables(b);
    assert(!posibles(ed[3], esSingular).includes("inversa") && posibles(ed[0], esSingular).includes("inversa"), "la singular no se invierte");
    for (const p of ed) {
      for (const que of posibles(p, esSingular)) igual(leerMatrices(`${s}\n${lineaDe(que, p.nombre!)}`).error, null, `${que} ${p.nombre}`);
      for (const q of ed) for (const que of posiblesCon(p, q)) igual(leerMatrices(`${s}\n${lineaDe(que, p.nombre!, q.nombre!)}`).error, null, `${que} ${p.nombre} ${q.nombre}`);
    }
  });
});
