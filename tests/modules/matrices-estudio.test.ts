import { desarrolloDe } from "../../src/matrices/desarrollo";
import { leerMatrices, type PiezaEstudio } from "../../src/matrices/lectura";
import { altoDe, anchoDe, elevarM, esExacta, identidad, igualesM, multiplicarM, rango, transponer, crear, type Matriz } from "../../src/matrices/matriz";
import { entero } from "../../src/geometria/surdo";
import { assert, describe, igual, test } from "../runner";

const hallar = (s: string): PiezaEstudio["hallazgo"] => { const b = leerMatrices(s); assert(b.error === null, `${s}: ${JSON.stringify(b.error)}`); const p = b.piezas[b.piezas.length - 1] as PiezaEstudio; desarrolloDe(p); return p.hallazgo; };
const leida = (s: string): Matriz => (leerMatrices(s).piezas[0] as { cosa: { m: Matriz } }).cosa.m;
let semilla = 7;
const azar = (n: number): number => { semilla = (semilla * 1103515245 + 12345) % 2147483648; return Math.floor(semilla / 65536) % n; };
const alAzar = (f: number, c: number, tope = 4): string => `[${Array.from({ length: f }, () => Array.from({ length: c }, () => azar(2 * tope + 1) - tope).join(" ")).join("; ")}]`;

describe("Matrices — factorizaciones, espacios y proyecciones", () => {
  test("PA = LU con L triangular de unos, también rectangular y con pivotes nulos", () => {
    for (const s of ["[2 1; 1 3]", "[0 1; 2 3]", "[0 0 1; 1 2 3; 2 4 7]", "[1 2 3; 4 5 6]", "[1 2; 3 4; 5 6]", "[0 0; 0 0]", ...Array.from({ length: 40 }, () => alAzar(2 + azar(3), 2 + azar(3), 2))]) {
      const a = leida(s), { partes } = hallar(`lu ${s}`), l = partes.get("L")!, u = partes.get("U")!, p = partes.get("P");
      assert(igualesM(multiplicarM(p ?? identidad(altoDe(a)), a), multiplicarM(l, u)), s);
      assert(l.filas.every((f, i) => f.every((v, j) => j > i ? v.n === 0 : j < i || v.n === 1)) && u.filas.every((f, i) => f.every((v, j) => j >= i || v.n === 0)), `forma ${s}`);
    }
  });
  test("A = QR exacta, con QᵀQ = I", () => {
    for (const s of ["[1 1; 1 0]", "[3 4; 4 3]", "[1 1 0; 1 0 1; 0 1 1]", "[1 0; 1 1; 1 2]", "[2]"]) {
      const { partes } = hallar(`qr ${s}`), q = partes.get("Q")!, r = partes.get("R")!;
      assert(esExacta(q) && igualesM(multiplicarM(q, r), leida(s)) && igualesM(multiplicarM(transponer(q), q), identidad(anchoDe(q))), s);
    }
    igual(hallar("qr [1 2; 2 4]").aviso, "dependientes");
    igual(hallar("qr [1 2 3; 4 5 6]").aviso, "dependientes");
  });
  test("las bases generan su espacio y cumplen el teorema de la dimensión", () => {
    for (const s of ["[1 2 3; 2 4 6]", "[1 0; 0 1]", "[0 0; 0 0]", ...Array.from({ length: 30 }, () => alAzar(2 + azar(3), 2 + azar(3), 1))]) {
      const a = leida(s), n = hallar(`null ${s}`).partes.get("B"), c = hallar(`col ${s}`).partes.get("B"), f = hallar(`row ${s}`).partes.get("B"), r = rango(a), ancho = (m?: Matriz): number => m ? anchoDe(m) : 0;
      igual(ancho(n), anchoDe(a) - r, s); igual(ancho(c), r, s); igual(ancho(f), r, s);
      if (n) assert(rango(n) === ancho(n) && igualesM(multiplicarM(a, n), crear(altoDe(a), ancho(n), () => entero(0))), s);
      if (c) igual(rango({ filas: a.filas.map((x, i) => [...x, ...c.filas[i]]) }), r, s);
      if (f) igual(rango({ filas: [...a.filas, ...transponer(f).filas] }), r, s);
    }
    igual(hallar("null [1 0; 0 1]").halladas[0], "=\\left\\{\\vec{0}\\right\\}");
  });
  test("Jordan y diagonalización: A = PJP⁻¹ con los bloques esperados", () => {
    const bloques = (j: Matriz): string => { const l = [1]; for (let i = 1; i < altoDe(j); i++) if (j.filas[i - 1][i].n) l[l.length - 1]++; else l.push(1); return l.sort((a, b) => b - a).join(); };
    for (const [s, que, forma] of [
      ["[2 1; 1 2]", "diagonalize", "1,1"], ["[2 0; 0 2]", "diagonalize", "1,1"], ["[1 2; 1 1]", "diagonalize", "1,1"], ["[3 1; -1 1]", "jordan", "2"], ["[2 1 0; 0 2 1; 0 0 2]", "jordan", "3"], ["[2 0 0; 0 2 1; 0 0 2]", "jordan", "2,1"],
      ["[5 4 2 1; 0 1 -1 -1; -1 -1 3 0; 1 1 -1 2]", "jordan", "2,1,1"], ["[0 1 0 0; 0 0 0 0; 0 0 0 1; 0 0 0 0]", "jordan", "2,2"], ["[0 1 0 0; 0 0 1 0; 0 0 0 0; 0 0 0 0]", "jordan", "3,1"],
    ] as const) {
      const { partes, aviso } = hallar(`${que} ${s}`), p = partes.get("P")!, j = partes.get("J") ?? partes.get("D")!;
      igual(aviso, null, s); igual(bloques(j), forma, s);
      assert(igualesM(multiplicarM(multiplicarM(p, j), elevarM(p, -1)!), leida(s)), s);
    }
    igual(hallar("diagonalize [1 1; 0 1]").aviso, "noDiagonalizable"); igual(hallar("jordan [0 -1; 1 0]").aviso, "propiosComplejos");
  });
  test("mínimos cuadrados: el error es perpendicular a las columnas", () => {
    for (const s of ["[1 0; 1 1; 1 2], [6; 0; 0]", "[1 2; 3 4], [5; 6]", "[1 2; 2 4; 1 2], [1; 1; 1]"]) {
      const [a, b] = s.split(", ").map(leida), { partes } = hallar(`leastsquares ${s}`), p = partes.get("p")!, e: Matriz = { filas: b.filas.map(([v], i) => [{ n: v.n - p.filas[i][0].n, x: null }]) };
      assert(multiplicarM(transponer(a), e).filas.every(([v]) => Math.abs(v.n) < 1e-9), s);
    }
    igual(hallar("A = [1 0; 1 1; 1 2]\nb = [6; 0; 0]\nproject A, b").partes.get("x")!.filas.map(([v]) => v.n).join(), "5,-3");
    igual(hallar("project [1 2; 2 4; 1 2], [1; 1; 1]").aviso, "infinitas");
  });
  test("Cramer coincide con la eliminación, y avisa si el determinante es 0", () => {
    for (let k = 0; k < 25; k++) {
      const n = 2 + azar(3), a = alAzar(n, n), b = alAzar(n, 1), h = hallar(`cramer ${a}, ${b}`);
      if (h.aviso) { assert(rango(leida(a)) < n, a); continue; }
      assert(igualesM(multiplicarM(leida(a), h.partes.get("x")!), leida(b)), `${a} ${b}`);
    }
    igual(hallar("cramer [1 2; 2 4], [1; 2]").aviso, "sinCramer");
  });
  test("una matriz sin nombre no toma el de otra del bloque", () => {
    igual(hallar("A = [1 2; 3 4]\nlu A").titulo, "A=LU");
    const { titulo } = hallar("A = [1 2; 3 4]\nb = [1; 1]\ncramer [2 0; 0 2], [1; 3]");
    assert(titulo.startsWith("M= \\begin{bmatrix}2") && titulo.includes("c= \\begin{bmatrix}1") && titulo.endsWith("M\\vec{x}=c"), titulo);
  });
  test("los tamaños que no encajan y las órdenes incompletas se dicen", () => {
    for (const [s, tipo] of [["cramer [1 2 3; 4 5 6], [1; 2]", "cuadrada"], ["cramer [1 2; 3 4], [1; 2; 3]", "sistema"], ["cramer [1 2; 3 4]", "ilegible"], ["jordan [1 2 3; 4 5 6]", "cuadrada"], ["lu Q", "desconocido"]] as const) igual(leerMatrices(s).error?.falla.tipo, tipo, s);
  });
});
