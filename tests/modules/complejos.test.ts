import { alternarLinea, escribirMovidas, estaPuesta, lineaDe, moverNumero } from "../../src/complejos/edicion";
import { desarrollar, desarrollarEcuacion, formulaRaices } from "../../src/complejos/desarrollo";
import { formaLatex, nodoLatex, type Forma } from "../../src/complejos/latex";
import { leerComplejos, type Pieza, type PiezaEcuacion, type PiezaNumero, type PiezaRaices } from "../../src/complejos/lectura";
import { puntosDe } from "../../src/complejos/vista";
import { aprox, assert, describe, igual, test } from "../runner";

const piezas = (s: string): readonly Pieza[] => { const b = leerComplejos(s); assert(b.error === null, `${s}: ${JSON.stringify(b.error)}`); return b.piezas; };
const ultimo = (s: string): PiezaNumero => { const p = piezas(s); return p[p.length - 1] as PiezaNumero; };
const forma = (s: string, f: Forma = "binomica"): string => { const e = formaLatex(ultimo(s).valor, f); return `${e.exacto ? "" : "≈"}${e.tex}`; };
const soluciones = (s: string): string => (piezas(s)[0] as PiezaEcuacion).resolucion.raices.map((r) => `${formaLatex(r.valor, "binomica").tex}${r.multiplicidad > 1 ? `×${r.multiplicidad}` : ""}`).join(" ; ");

describe("Complejos — cuentas exactas", () => {
  for (const [entrada, sale] of [
    ["z = 3+2i\nw = 1-i\nz+w", "4+i"], ["z = 3+2i\nw = 1-i\nz-w", "2+3i"], ["z = 3+2i\nw = 1-i\nz w", "5-i"], ["z = 3+2i\nw = 1-i\n\\frac{z}{w}", "\\frac{1}{2}+\\frac{5}{2}i"],
    ["z = 3+2i\n\\overline{z}", "3-2i"], ["z = 3+2i\nz^3", "-9+46i"], ["z = 3+2i\n|z|", "\\sqrt{13}"], ["(1+i)^{10}", "32i"], ["i^{27}", "-i"], ["(1+i)^{-2}", "-\\frac{1}{2}i"],
    ["\\sqrt{-4}", "2i"], ["\\sqrt{3+4i}", "2+i"], ["e^{i\\pi}", "-1"], ["e^{i\\pi/3}", "\\frac{1}{2}+\\frac{\\sqrt{3}}{2}i"], ["2(\\cos 30° + i\\sin 30°)", "\\sqrt{3}+i"],
    ["2∠30°", "\\sqrt{3}+i"], ["2∠30", "\\sqrt{3}+i"], ["cis(\\pi/6)", "\\frac{\\sqrt{3}}{2}+\\frac{1}{2}i"], ["z_1 = 1+2i\nz_1 \\cdot i", "-2+i"], ["\\operatorname{Re}(3-4i)", "3"], ["|3-4i|", "5"],
  ] as const) test(`${entrada.replace(/\n/g, " ; ")} = ${sale}`, () => igual(forma(entrada), sale, entrada));

  test("el argumento exacto se demuestra o no se afirma", () => {
    igual(forma("-1+\\sqrt3 i", "polar"), "2\\left(\\cos 120^\\circ+i\\sin 120^\\circ\\right)", "notable");
    igual(forma("1+i", "exponencial"), "\\sqrt{2}\\,e^{\\frac{\\pi}{4}i}", "exponencial");
    assert(forma("1.0000001+i", "polar").startsWith("≈"), "casi 45° no es 45°");
  });
  test("el producto en forma polar suma ángulos sin perder exactitud", () =>
    igual(forma("z = 2∠40°\nw = 3∠50°\nz w", "polar"), "6\\left(\\cos 90^\\circ+i\\sin 90^\\circ\\right)", "90°"));
  test("una expresión se vuelve a escribir legible", () => {
    igual(nodoLatex(ultimo("(3+2i)(1-i)").nodo), "\\left(3+2i\\right)\\left(1-i\\right)", "producto");
    igual(nodoLatex(ultimo("e^{i\\pi/3}").nodo), "e^{\\frac{i\\pi}{3}}", "exponencial");
  });
});

describe("Complejos — raíces y ecuaciones", () => {
  test("las raíces n-ésimas se reparten en el círculo y cumplen la ecuación", () => {
    const p = piezas("roots 5: 32")[0] as PiezaRaices;
    igual(p.raices.length, 5, "cinco");
    p.raices.forEach((r, k) => { aprox(r.mod.n, 2, 1e-12, "radio"); aprox((r.arg!.grados + 360) % 360, 72 * k, 1e-9, "ángulo"); });
    igual(formulaRaices(p.de, 5, p.raices[0])[0], "2\\left(\\cos \\frac{360^\\circ k}{5}+i\\sin \\frac{360^\\circ k}{5}\\right)", "fórmula");
  });
  test("el módulo que no se simplifica queda como radical", () =>
    igual(formaLatex((piezas("roots 3: 1+i")[0] as PiezaRaices).raices[0], "polar").tex, "\\sqrt[6]{2}\\left(\\cos 15^\\circ+i\\sin 15^\\circ\\right)", "sexta"));
  for (const [ec, sale] of [
    ["x^2+2x+5=0", "-1+2i ; -1-2i"], ["z^2 = 2i", "1+i ; -1-i"], ["z^2+(1-2i)z-2i=0", "2i ; -1"], ["(1+i)z = 2", "1-i"],
    ["z^3-3z^2+4z-12=0", "3 ; 2i ; -2i"], ["z^2-2z+1=0", "1×2"], ["z^4 = 1", "1 ; i ; -1 ; -i"], ["(z-1)^3 (z+2) = 0", "-2 ; 1×3"], ["z^3 = 0", "0×3"],
  ] as const) test(`${ec} → ${sale}`, () => igual(soluciones(ec), sale, ec));
  test("grado alto sin raíces racionales: cuatro y todas la cumplen", () => {
    const { raices } = (piezas("z^4+z+1=0")[0] as PiezaEcuacion).resolucion;
    igual(raices.length, 4, "cuatro");
    for (const { valor: { re: { n: x }, im: { n: y } } } of raices) {
      const [a, b] = [x * x - y * y, 2 * x * y];
      aprox(a * a - b * b + x + 1, 0, 1e-9, "parte real"); aprox(2 * a * b + y, 0, 1e-9, "parte imaginaria");
    }
  });
  test("los números ya escritos valen dentro de una ecuación", () => {
    const b = leerComplejos("a_1 = 1+i\nz^2 = a_1^2");
    assert(b.error === null && b.piezas[1].clase === "ecuacion", "ecuación con un nombre conocido");
  });
});

describe("Complejos — desarrollo", () => {
  const pasos = (s: string): readonly string[] => { const p = ultimo(s); return desarrollar(p.operacion!, p.valor); };
  test("el producto se desarrolla término a término", () =>
    igual(pasos("(3+2i)(1-i)").join(" | "), "(3+2i)(1-i)=3-3i+2i-2i^{2} | i^{2}=-1 | = 5-i", "producto"));
  test("el cociente multiplica por el conjugado", () =>
    igual(pasos("\\frac{3+2i}{1-i}")[0], "\\frac{3+2i}{1-i}\\cdot\\frac{1+i}{1+i}", "conjugado"));
  test("las potencias de i van por restos", () => igual(pasos("i^{27}")[1], "i^{27}=i^{4\\cdot 6+3}=i^{3}", "resto"));
  test("la cuadrática enseña su discriminante", () =>
    assert(desarrollarEcuacion(piezas("x^2+2x+5=0")[0] as PiezaEcuacion)[1].endsWith("= -16"), "Δ = −16"));
});

describe("Complejos — lectura y edición", () => {
  for (const [s, tipo] of [["z = 3+", "ilegible"], ["z = 1/0", "division"], ["z+u", "desconocido"], ["z^2 = z^2", "sinIncognita"], ["z = 1\nz = 2", "repetido"], ["roots 99: 1", "cantidad"], ["|z| = 2", "incalculable"], ["z = \\foo", "ilegible"]] as const) {
    test(`${s.replace("\n", " ; ")} avisa: ${tipo}`, () => igual(leerComplejos(s).error?.tipo, tipo, s));
  }
  test("una medida no es un punto del plano", () => igual(puntosDe(leerComplejos("z = 3+4i\n|z|")).length, 1, "solo z"));
  test("solo se arrastra lo escrito tal cual", () => {
    igual(ultimo("z = 3+2i").movible, "binomica", "binómica"); igual(ultimo("z = 2∠30°").movible, "polar", "polar");
    igual(ultimo("z = 3+2i\nz^2").movible, null, "resultado");
    igual((leerComplejos("z = a+2i", (s) => s.replace("a", "3")).piezas[0] as PiezaNumero).movible, null, "con parámetro");
  });
  test("al arrastrar se conserva la forma escrita y se vuelve a leer igual", () => {
    igual(moverNumero("z = 3 + 2i", "binomica", [1.02, -0.98], 0.02), "z = 1 - i", "binómica");
    for (const l of ["z = 2∠30°", "z = 2(\\cos 30° + i \\sin 30°)", "z = 2 e^{30° i}"]) {
      const nueva = moverNumero(l, "polar", [0, -3], 0.02), { re, im } = ultimo(nueva).valor;
      aprox(re.n, 0, 1e-9, nueva); aprox(im.n, -3, 1e-9, nueva);
    }
    igual(escribirMovidas("% nota\n  z = 1\nw = 2i", new Map([["z = 1", "z = 4"]])), "% nota\n  z = 4\nw = 2i", "sangría");
  });
  test("el menú añade una operación y la quita aunque esté escrita de otro modo", () => {
    const s = "z = 1+i\nw = 2", con = alternarLinea(s, lineaDe("*", "z", "w"));
    igual(con, `${s}\nz \\cdot w`, "añade");
    assert(estaPuesta(`${s}\nz w`, lineaDe("*", "z", "w")), "la reconoce");
    igual(alternarLinea(`${s}\nz w`, lineaDe("*", "z", "w")), s, "quita");
    igual(alternarLinea(alternarLinea(s, lineaDe("raices", "z")), lineaDe("raices", "z")), s, "raíces");
  });
});
