import { aprox, assert, describe, igual, test } from "../runner";
import { separarDirectivas } from "../../src/engine/parsing/directivas";
import { separarParametros } from "../../src/engine/parsing/parametros";
import { elementosDe, elementosPedidos, encuadreConica, marcasConica, seccionesConica } from "../../src/host/analysis/conicaPlano";
import { baseAutomatica } from "../../src/host/analysis/transformaciones";
import { fijarElementosConica } from "../../src/host/edicionFuente";
import { herramientasDe } from "../../src/host/herramientas/catalogo";
import { esDegenerada, leerConica, type Conica } from "../../src/solver/conica";
import { canonicaLatex, pasosConica, puntoLatex, rectaConicaLatex } from "../../src/solver/desarrolloConica";
import { t } from "../../src/i18n";

const conica = (s: string): Conica => {
  const c = leerConica(s);
  assert(c !== null && !esDegenerada(c), `${s} es una cónica`);
  return c as Conica;
};
const par = (ps: readonly { x: { n: number }; y: { n: number } }[]): string => ps.map((p) => `${+p.x.n.toFixed(6) + 0},${+p.y.n.toFixed(6) + 0}`).join(" ");
const evaluar = (s: string, x: number, y: number): number => {
  const [A, B, C, D, E, F] = conica(s).coeficientes.map((v) => v.n);
  return A * x * x + B * x * y + C * y * y + D * x + E * y + F;
};

describe("Cónicas: elementos", () => {
  test("una elipse da centro, vértices, focos, directrices y excentricidad", () => {
    const c = conica("x^2/25 + y^2/9 = 1");
    igual(c.clase, "elipse");
    igual(par([c.en]), "0,0");
    igual(par(c.vertices), "-5,0 5,0");
    igual(par(c.focos), "-4,0 4,0");
    aprox(c.e.n, 0.8, 1e-12);
    igual(c.directrices.map(rectaConicaLatex).join(" "), "x = -\\frac{25}{4} x = \\frac{25}{4}");
  });
  test("una elipse vertical pone los focos en vertical", () => {
    const c = conica("9x^2 + 4y^2 - 36x + 8y + 4 = 0");
    igual(par([c.en]), "2,-1");
    igual(par(c.vertices), "2,-4 2,2");
    aprox(c.c.n, Math.sqrt(5), 1e-12);
  });
  test("una hipérbola da sus dos asíntotas", () => {
    const c = conica("(x-1)^2/9 - (y+1)^2/4 = 1");
    igual(c.clase, "hiperbola");
    igual(par(c.vertices), "-2,-1 4,-1");
    igual(c.asintotas.map((a) => Math.abs(a.dir.y.n / a.dir.x.n).toFixed(6)).join(" "), "0.666667 0.666667");
  });
  test("una parábola abre hacia su foco", () => {
    igual(par(conica("y^2 = 4x").focos), "1,0");
    igual(par(conica("y^2 = -4x").focos), "-1,0");
    igual(par(conica("x^2 = 8y").focos), "0,2");
    igual(par(conica("y = 2x^2 - 4x + 1").focos), "1,-0.875");
  });
  test("una circunferencia no tiene focos que marcar", () => {
    const c = conica("x^2 + y^2 - 4x + 6y = 3");
    igual(c.clase, "circunferencia");
    igual(par([c.en]), "2,-3");
    aprox(c.a.n, 4, 1e-12);
    igual(elementosDe(c).join(), "center,axes");
  });
  test("una cónica girada se reconoce, también con raíces en los coeficientes", () => {
    const h = conica("x*y = 1");
    igual(h.clase, "hiperbola");
    aprox(h.focos[1].x.n, Math.SQRT2, 1e-9);
    const c = conica("7x^2 - 6\\sqrt{3}xy + 13y^2 = 16");
    aprox(c.a.n, 2, 1e-9);
    aprox(c.b.n, 1, 1e-9);
    assert(c.girada, "girada");
  });
  test("todo punto de la curva cumple la definición por los focos", () => {
    for (const s of ["x^2/25 + y^2/9 = 1", "7x^2 - 6\\sqrt{3}xy + 13y^2 = 16", "(x-1)^2/9 - (y+1)^2/4 = 1", "x*y = 1"]) {
      const c = conica(s), v = { x: -c.eje.y.n, y: c.eje.x.n };
      for (const k of [0.3, 1.1, 2]) {
        const [p, q] = c.clase === "elipse" ? [c.a.n * Math.cos(k), c.b.n * Math.sin(k)] : [c.a.n * Math.cosh(k), c.b.n * Math.sinh(k)];
        const x = c.en.x.n + c.eje.x.n * p + v.x * q, y = c.en.y.n + c.eje.y.n * p + v.y * q;
        aprox(evaluar(s, x, y), 0, 1e-7);
        const [d1, d2] = c.focos.map((f) => Math.hypot(x - f.x.n, y - f.y.n));
        aprox(c.clase === "elipse" ? d1 + d2 : Math.abs(d1 - d2), 2 * c.a.n, 1e-7);
      }
    }
  });
  test("los casos degenerados dicen cuál son", () => {
    const clases: Record<string, string> = { "x^2 + y^2 = 0": "punto", "x^2 + y^2 = -1": "vacia", "x^2 - y^2 = 0": "secantes", "x^2 = 4": "paralelas", "x^2 = 0": "doble" };
    for (const [s, clase] of Object.entries(clases)) igual(leerConica(s)?.clase, clase, s);
  });
  test("lo que no es de segundo grado no es una cónica", () => {
    for (const s of ["y = x + 1", "y = x^3", "x^2 + y^4 = 1", "y = \\sin(x)", "y = (x^2-1)/(x-1)"]) igual(leerConica(s), null, s);
  });
});

describe("Cónicas: panel y marcas", () => {
  test("completa cuadrados hasta la forma canónica", () => {
    const c = conica("9x^2 + 4y^2 - 36x + 8y + 4 = 0"), pasos = pasosConica(c);
    igual(pasos.map((p) => p.regla).join(), "cuadrados,focos");
    assert(pasos[0].tex.includes("36"), pasos[0].tex);
    igual(canonicaLatex(c).replace(/\\left|\\right/g, ""), "\\frac{(x-2)^2}{4}+\\frac{(y+1)^2}{9}=1");
    igual(puntoLatex(c.en).replace(/\\left|\\right|\\ /g, ""), "(2,-1)");
  });
  test("el panel ⓘ nombra la curva y no repite desarrollo si es degenerada", () => {
    assert(seccionesConica(conica("y^2 = 4x")).length === 2, "elementos y pasos");
    igual(seccionesConica(leerConica("x^2 - y^2 = 0"))[0].prosa, t().conica.degeneradas.secantes);
    igual(seccionesConica(null).length, 0);
  });
  test("la forma canónica escrita no se desarrolla; una general sí se simplifica", () => {
    const ajustes = { despejarAuto: false } as Parameters<typeof baseAutomatica>[1];
    igual(baseAutomatica(["(x-1)^2/9 - (y+1)^2/4 = 1"], ajustes)[0], "(x-1)^2/9 - (y+1)^2/4 = 1");
    assert(baseAutomatica(["y = (x-1)^2"], ajustes)[0] !== "y = (x-1)^2", "una función se simplifica como siempre");
  });
  test("`mark: conic` pide todo y cada nombre pide lo suyo", () => {
    const c = conica("x^2/9 - y^2/4 = 1"), de = (m: string) => elementosPedidos(c, separarDirectivas(`x^2/9 - y^2/4 = 1\nmark: ${m}`).directivas.marcas).join();
    igual(de("conic"), "center,vertices,foci,axes,directrix,asymptotes");
    igual(de("foci, asymptotes"), "foci,asymptotes");
    igual(marcasConica(c, ["foci"]).length, 2);
    igual(marcasConica(c, []).length, 0);
  });
  test("el encuadre contiene los focos y los vértices", () => {
    for (const s of ["x^2/25 + y^2/9 = 1", "(x-1)^2/9 - (y+1)^2/4 = 1", "x^2 = 8y", "x*y = 1"]) {
      const c = conica(s), v = encuadreConica(c, elementosDe(c), 1.6);
      assert(v !== null, s);
      for (const p of [...c.focos, ...c.vertices]) {
        assert(Math.abs(p.x.n - v!.x) < v!.semiY * 1.6 && Math.abs(p.y.n - v!.y) < v!.semiY, `${s}: ${par([p])}`);
      }
    }
  });
});

describe("Cónicas: escribir en la nota", () => {
  test("los elementos se añaden y quitan sin tocar raíces ni extremos", () => {
    const s = "y = x^2\nmark: roots, foci";
    igual(fijarElementosConica(s, ["center", "directrix"]), "y = x^2\nmark: roots, center, directrix");
    igual(fijarElementosConica(s, "todos"), "y = x^2\nmark: roots, conic");
    igual(fijarElementosConica("x^2 + y^2 = 4\nmark: conic", []), "x^2 + y^2 = 4");
  });
  test("`xy = 1` es una curva, no un parámetro", () => {
    igual(separarParametros("xy = 1").parametros.length, 0);
    igual(separarParametros("ab = 1").parametros.length, 1);
  });
  test("la herramienta marca una cónica implícita y también la inserta por sus datos", () => {
    const lista = herramientasDe({ modo: "graph", source: "x^2/9 + y^2/4 = 1" }).lista;
    const marcar = lista.find((h) => h.id === "marcarConica");
    assert(marcar !== undefined, "se ofrece en una implícita");
    igual(marcar!.puesta, false);
    assert(!herramientasDe({ modo: "graph", source: "y = \\sin(x)" }).lista.some((h) => h.id === "marcarConica"), "no en un seno");
    const nueva = lista.find((h) => h.id === "conica")!, ctx = { modo: "graph", source: "", dominio: [-10, 10] as const };
    for (const [tipo, d, clase] of [["elipse", "a = 5, b = 3", "elipse"], ["parabola", "p = 1", "parabola"], ["hiperbola", "a = 3, b = 2", "hiperbola"], ["circunferencia", "r = 3", "circunferencia"]]) {
      const r = nueva.aplicar({ tipo, c: "(1, -2)", d, e: "x" }, ctx) as { bloque: { source: string } } | null;
      assert(r !== null, tipo);
      const c = conica(separarDirectivas(r!.bloque.source).source.trim());
      igual(c.clase, clase);
      igual(par([c.en]), "1,-2", tipo);
    }
  });
});
