import { alternarLinea, escribirMovidas, estaPuesta, lineasDe, moverInicial } from "../../src/sucesiones/edicion";
import { desarrolloDe } from "../../src/sucesiones/desarrollo";
import { texDe } from "../../src/sucesiones/exacto";
import { formulaLatex } from "../../src/sucesiones/latex";
import { leerSucesiones, type ConsultaCual, type Pieza, type Sucesion } from "../../src/sucesiones/lectura";
import { dentroDe, progresion, propiedadesDe, sumaHasta } from "../../src/sucesiones/propiedades";
import { limitesTelarana, limitesTerminos, puntoEn } from "../../src/sucesiones/renderSucesion";
import { rotuloDe, vistaDe } from "../../src/sucesiones/vista";
import { separarParametros } from "../../src/engine/parsing/parametros";
import { crearViewport } from "../../src/engine/scene/viewport-utils";
import { aprox, assert, describe, igual, test } from "../runner";

const leer = (s: string) => { const p = separarParametros(s, new Set(["n"])); return leerSucesiones(p.source, p.parametros, new Map(p.parametros.map((q) => [q.nombre, q.valor]))); };
const piezas = (s: string): readonly Pieza[] => { const b = leer(s); assert(b.error === null, `${s}: ${JSON.stringify(b.error)}`); return b.piezas; };
const suc = (s: string): Sucesion => piezas(s)[0] as Sucesion;
const primeros = (s: string, k: number): string => { const a = suc(s); return Array.from({ length: k }, (_, i) => texDe(a.valor(a.desde + i))).join(", "); };
const falla = (s: string): string => leer(s).error?.falla.tipo ?? "ninguna";
const limite = (s: string): string => { const l = propiedadesDe(suc(s)).limite; return !l ? "?" : l.tipo === "finito" ? texDe(l.v) : l.tipo === "infinito" ? `${l.signo < 0 ? "-" : ""}inf` : "no"; };

describe("Sucesiones — lectura y términos", () => {
  for (const [entrada, k, sale] of [
    ["a_n = 2n + 1", 4, "3, 5, 7, 9"], ["a_n = \\frac{1}{n}", 3, "1, \\frac{1}{2}, \\frac{1}{3}"], ["a_1 = 1\na_{n+1} = \\frac{a_n}{2} + 1", 4, "1, \\frac{3}{2}, \\frac{7}{4}, \\frac{15}{8}"],
    ["f_1 = 1, f_2 = 1\nf_n = f_{n-1} + f_{n-2}", 8, "1, 1, 2, 3, 5, 8, 13, 21"], ["arithmetic: a_1 = 3, d = 4", 4, "3, 7, 11, 15"], ["geometric: a_2 = 6, a_5 = 162", 4, "2, 6, 18, 54"], ["2, 5, 8, ...", 5, "2, 5, 8, 11, 14"],
    ["a₁ = 2\naₙ₊₁ = 3aₙ", 4, "2, 6, 18, 54"],
  ] as const) test(entrada.replace(/\n/g, " ; "), () => igual(primeros(entrada, k), sale));
  for (const [entrada, tipo] of [
    ["a_{n+1} = 2a_n", "sinInicial"], ["S_{10}(b_n)\na_n = n", "desconocida"], ["a_n = k n", "simbolo"], ["a_n = n\na_n = 2n", "repetida"], ["a_n = \\frac{1}{n-3}\na_3", "sinTermino"], ["arithmetic: a_1 = 3", "progresion"], ["a_n = n\na_0", "indice"], ["a_n = (n", "ilegible"],
  ] as const) test(`error ${tipo}: ${entrada.replace(/\n/g, " ; ")}`, () => igual(falla(entrada), tipo));
  test("el argumento de una función puede ir sin paréntesis", () => {
    for (const [corta, larga] of [["\\cos a_n", "\\cos(a_n)"], ["2\\sin a_n + 1", "2\\sin(a_n) + 1"], ["\\sqrt a_n", "\\sqrt{a_n}"]]) aprox(suc(`a_1 = 1\na_{n+1} = ${corta}`).numero(5), suc(`a_1 = 1\na_{n+1} = ${larga}`).numero(5), 1e-12, corta);
  });
  test("un parámetro entra en la regla", () => igual(primeros("a_n = k n\nk = 3", 3), "3, 6, 9"));
});

describe("Sucesiones — límite, crecimiento y sumas", () => {
  for (const [entrada, sale] of [
    ["a_n = \\frac{2n+1}{n+3}", "2"], ["a_n = (-1)^n", "no"], ["a_n = n^2", "inf"], ["a_n = \\left(1+\\frac{1}{n}\\right)^n", "e"], ["a_1 = 1\na_{n+1} = \\frac{a_n}{2} + 1", "2"], ["a_n = 3 - 2n", "-inf"], ["a_n = \\frac{2^n}{n!}", "0"],
  ] as const) test(`límite de ${entrada.replace(/\n/g, " ; ")}`, () => igual(limite(entrada), sale));
  test("cada rama de una recurrencia oscilante es la de sus términos", () => {
    for (const desde of [0, 1]) {
      const s = suc(`a_${desde} = 0.4\na_{n+1} = 1.5\\cos a_n`), l = propiedadesDe(s).limite;
      assert(l?.tipo === "no-existe" && l.ramas !== null, "sin ramas");
      if (l?.tipo === "no-existe" && l.ramas) { aprox(s.numero(200), l.ramas[0].n, 1e-6); aprox(s.numero(201), l.ramas[1].n, 1e-6); }
    }
  });
  test("un término inicial se rotula como está escrito", () => {
    const b = leer("a_1 = 1.3\na_{n+1} = \\cos a_n");
    igual(rotuloDe(vistaDe(b, b.piezas[0]).trazas[0], 1, true), "a_{1}=1.3");
  });
  test("crecimiento, cotas y progresión", () => {
    const p = propiedadesDe(suc("a_n = \\frac{2n+1}{n+3}"));
    igual(p.monotonia.tipo, "creciente");
    igual(p.cotas?.superior ? texDe(p.cotas.superior.v) : "", "2");
    igual(p.cotas?.inferior ? texDe(p.cotas.inferior.v) : "", "\\frac{3}{4}");
    igual(progresion(suc("a_n = 5 - 2n"))?.tipo, "aritmetica");
    igual(progresion(suc("a_n = 3 \\cdot 2^n"))?.tipo, "geometrica");
    igual(progresion(suc("a_n = n^2")), null);
  });
  test("el primer término dentro de la banda lo está, y el anterior no", () => {
    const s = suc("a_n = \\frac{2n+1}{n+3}"), n = dentroDe(s, 2, 0.1)!;
    assert(Math.abs(s.numero(n) - 2) < 0.1 && Math.abs(s.numero(n - 1) - 2) >= 0.1, String(n));
    igual(dentroDe(s, 2, 0.2), 23, "en n = 22 la distancia es justo 0.2");
  });
  test("sumas parciales exactas y series", () => {
    igual(texDe(sumaHasta(suc("a_n = n"), 100)), "5050");
    igual(texDe(sumaHasta(suc("a_n = \\frac{1}{2^n}"), 3)), "\\frac{7}{8}");
    const s = propiedadesDe(suc("a_n = \\frac{1}{2^n}")).serie;
    igual(s?.tipo === "finito" ? texDe(s.v) : "", "1");
    assert(propiedadesDe(suc("a_n = \\frac{1}{n}")).serie?.tipo !== "finito", "la armónica diverge");
  });
});

describe("Sucesiones — fórmula, pasos y consultas", () => {
  for (const [entrada, sale] of [
    ["a_1 = 1\na_{n+1} = \\frac{a_n}{2} + 1", "2-2\\cdot \\left(\\frac{1}{2}\\right)^{n}"], ["a_1 = 1, a_2 = 4\na_n = 4a_{n-1} - 4a_{n-2}", "\\frac{1}{2}n\\cdot 2^{n}"], ["2, 5, 8, ...", "3n-1"], ["1, 4, 9, 16, ...", "n^{2}"],
  ] as const) test(`término general de ${entrada.replace(/\n/g, " ; ")}`, () => {
    const s = suc(entrada);
    igual((formulaLatex(s) ?? "").replace(/\s/g, ""), sale.replace(/\s/g, ""));
  });
  test("cada consulta tiene su desarrollo", () => {
    const ps = piezas("arithmetic: a_1 = 3, d = 4\na_{20}\nS_{10}\na_n = 43\na_n = 44");
    for (const p of ps) assert(desarrolloDe(p, true).length > 0, p.clase);
    igual((ps[3] as ConsultaCual).n, 11);
    igual((ps[4] as ConsultaCual).n, null);
    igual(desarrolloDe(ps[4], true).some((x) => x.aviso === "noEsta" || x.aviso === "noEntero"), true);
  });
});

describe("Sucesiones — vista y edición", () => {
  const cabe = (s: string, web = false): void => {
    const b = leer(s), v = vistaDe(b, b.piezas[b.piezas.length - 1]), borde = { izquierdo: 60, derecho: 70, inferior: 40 }, l = web ? limitesTelarana(v.telarana!, v.limites[0]?.v.n ?? null, 600, 400, borde) : limitesTerminos(v, 600, 400, borde);
    assert([...l.domX, ...l.domY].every(Number.isFinite) && l.domX[0] < l.domX[1] && l.domY[0] < l.domY[1], `${s}: ${JSON.stringify(l)}`);
    if (!web) for (const t of v.trazas) if (!t.tenue) for (let n = Math.max(v.desde, t.s.desde); n <= Math.min(v.hasta, t.hasta); n++) { const y = t.y(n); if (Number.isFinite(y)) assert(y >= l.domY[0] && y <= l.domY[1] && n >= l.domX[0] && n <= l.domX[1], `${s}: n = ${n}`); }
  };
  test("los términos elegidos caben en el encuadre", () => { for (const s of ["a_n = n^2", "a_n = 7", "a_n = \\frac{1}{n}\nS_\\infty", "a_n = 2^n\na_{20}", "a_n = \\frac{1}{n}\na_{500}", "2, 5, 8", "a_n = 1000 + \\frac{1}{n}", "a_n = n!\nS_5"]) cabe(s); });
  test("la telaraña solo existe para una recurrencia de un paso", () => {
    cabe("a_1 = 1\na_{n+1} = \\cos a_n", true);
    cabe("a_1 = 1\na_{n+1} = 2a_n", true);
    for (const s of ["a_n = n", "f_1 = 1, f_2 = 1\nf_n = f_{n-1} + f_{n-2}"]) { const b = leer(s); igual(vistaDe(b, b.piezas[0]).telarana, null, s); }
  });
  test("se encuentra el punto que hay bajo el puntero", () => {
    const b = leer("a_n = 2n"), v = vistaDe(b, b.piezas[0]), vp = crearViewport([0, 10], [0, 20], 600, 400, 1);
    igual(puntoEn(vp, v, 183, 278, 14)?.n, 3);
    igual(puntoEn(vp, v, 183, 100, 14), null);
  });
  test("mover el primer término reescribe solo ese número", () => {
    const source = "a_1 = 1\na_{n+1} = \\frac{a_n}{2} + 1\nS_{10}", e = suc(source).iniciales[0].escrita!;
    igual(escribirMovidas(source, new Map([[e.texto, moverInicial(e, 3.02, 0.01)]])).split("\n")[0], "a_1 = 3");
    const f = suc("f_1 = 1, f_2 = 1\nf_n = f_{n-1} + f_{n-2}").iniciales[1].escrita!;
    igual(moverInicial(f, 4, 0.05), "f_1 = 1, f_2 = 4");
  });
  test("las líneas del menú se ponen, se leen y se quitan", () => {
    const source = "a_1 = 1\na_{n+1} = \\frac{a_n}{2} + 1", b = leer(source), lineas = lineasDe(b, b.piezas[0] as Sucesion);
    igual(lineas.map((l) => l.que).join(), "termino,suma,serie,banda");
    for (const { linea } of lineas) {
      const con = alternarLinea(source, linea);
      igual(leer(con).error, null, linea);
      assert(estaPuesta(con, linea) && !estaPuesta(source, linea), linea);
      igual(alternarLinea(con, linea), source, linea);
    }
    aprox(leer(alternarLinea(source, lineas[3].linea)).epsilon ?? 0, 0.1, 1e-12, "la banda");
  });
});
