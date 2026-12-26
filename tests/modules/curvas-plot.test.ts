import { aprox, assert, describe, igual, test } from "../runner";
import { evaluarConstante } from "../../src/CAS/api-legado";
import { pedidoDe, separarDirectivas } from "../../src/engine/parsing/directivas";
import { separarParametros, sustituirParametros } from "../../src/engine/parsing/parametros";
import { leerCurvaPlano } from "../../src/host/analysis/curvasPlano";
import { directivaImposible, resolverTangentes } from "../../src/host/analysis/directivasPlano";
import {
  alternarMarca, anadirParametro, anadirTangente, ecuacionesDe, fijarAjuste, fijarArea, fijarElementosConica, fijarParametro,
  lineaDeCurva, parametrosDeFuente, quitarLinea, quitarTangente,
} from "../../src/host/edicionFuente";
import { herramientasDe, type IdHerramienta } from "../../src/host/herramientas/catalogo";
import { curvasEscritas, leerFuncion } from "../../src/host/herramientas/funcion";

const leer = (s: string) => separarDirectivas(s).directivas;
const BASE = "y = x^2\nplot: y = x^2 - 4\nplot: \\frac{x^2}{9} + \\frac{y^2}{4} = 1";

describe("curvas de plot: · lo que se pide con @n", () => {
  test("cada petición llega a su curva", () => {
    const d = leer(`${BASE}\ntangent: 1 @2 [red]\ntangent: 3\nmark: roots, extrema @2\nmark: foci@3\narea: -2, 2 @2`);
    igual(d.tangentes.map((g) => `${g.punto}/${g.curva}`).join(), "1/2,3/1");
    igual(d.tangentes[0].estilo?.color, leer("y = x\ntangent: 1 [red]").tangentes[0].estilo?.color);
    igual(d.marcas.size, 0, "la curva del bloque no hereda nada:");
    igual([...pedidoDe(d, 2).marcas].join(), "roots,extrema");
    igual([...pedidoDe(d, 3).marcas].join(), "foci");
    igual(JSON.stringify(pedidoDe(d, 2).area), '{"a":"-2","b":"2"}');
    igual(d.ilegible, null);
  });
  test("sin @ o con @1 es la curva del bloque", () => {
    igual([...leer("y = x\nmark: roots @1").marcas].join(), "roots");
    igual([...leer("y = x\nmark: roots").marcas].join(), "roots");
  });
  test("una curva que no existe o que no admite lo pedido se dice", () => {
    const poner = (s: string) => s, si = { tangente: true, curva: true, conica: false }, no = { tangente: false, curva: false, conica: true };
    const de = (s: string) => directivaImposible(leer(s), { ...si, riemann: false, trazos: true, otras: [si, no] }, poner);
    igual(de(`${BASE}\ntangent: 1 @2\nmark: conic @3`), null);
    igual(de(`${BASE}\ntangent: 1 @3`), "tangent: 1 @3");
    igual(de(`${BASE}\nmark: roots @4`), "mark: roots @4");
    igual(de(`${BASE}\narea: 0, 1 @3`), "area: 0, 1 @3");
    igual(de(`${BASE}\ntangent@2: 1`), "tangent@2: 1");
  });
  test("la tangente se calcula sobre su curva", () => {
    // d/dx (x² − 4) en 3 es 6 y pasa por (3, 5).
    const curvas = ["y = x^3", "y = x^2 - 4"].map(leerCurvaPlano);
    const [g] = resolverTangentes(leer("y = x^3\nplot: y = x^2 - 4\ntangent: 3 @2"), (n) => curvas[n - 1].expr!, (s) => s);
    aprox(g.tangente!.pendiente, 6, 1e-9);
    aprox(g.tangente!.fa, 5, 1e-9);
  });
});

describe("curvas de plot: · escribir en la nota", () => {
  test("poner y quitar deja el bloque como estaba", () => {
    igual(quitarTangente(anadirTangente(BASE, "1", 2), 0), BASE);
    const marcada = alternarMarca(alternarMarca(BASE, "roots", 2), "extrema", 2);
    assert(marcada.endsWith("\nmark: roots, extrema @2"), marcada);
    igual(alternarMarca(alternarMarca(marcada, "extrema", 2), "roots", 2), BASE);
    igual(fijarArea(fijarArea(BASE, { a: "0", b: "1" }, 2), null, 2), BASE);
    igual(fijarElementosConica(fijarElementosConica(BASE, ["foci"], 3), [], 3), BASE);
  });
  test("lo de una curva no toca lo de otra", () => {
    const s = `${BASE}\nmark: roots\narea: 0, 1`;
    igual(alternarMarca(s, "roots", 2), `${s}\nmark: roots @2`);
    igual(fijarArea(s, { a: "2", b: "3" }, 2), `${s}\narea: 2, 3 @2`);
  });
  test("al quitar una curva se van sus peticiones y las demás conservan la suya", () => {
    const s = `${BASE}\ntangent: 1\ntangent: 1 @2 [dashed, red]\nmark: foci @3\ntangent: 2 @3 [red]`;
    igual(quitarLinea(s, 1), "y = x^2\nplot: \\frac{x^2}{9} + \\frac{y^2}{4} = 1\ntangent: 1\nmark: foci @2\ntangent: 2 @2 [red]");
    igual(quitarLinea(s, 2), "y = x^2\nplot: y = x^2 - 4\ntangent: 1\ntangent: 1 @2 [dashed, red]");
  });
  test("los ajustes de una tabla van delante y mueven el número de las demás", () => {
    const tabla = "data: (0, 1), (1, 3), (2, 5), (3, 8)\nfit: linear\nplot: y = x\nmark: roots @2";
    igual(lineaDeCurva(tabla, 2), 2);
    igual(fijarAjuste(tabla, ["linear", "quadratic"], false), "data: (0, 1), (1, 3), (2, 5), (3, 8)\nplot: y = x\nmark: roots @3\nfit: linear, quadratic");
  });
});

describe("curvas de plot: · herramientas", () => {
  const usar = (id: IdHerramienta, source: string, curva: number, v: Record<string, string> = {}): string | null => {
    const h = herramientasDe({ modo: "graph", source, curva }).lista.find((x) => x.id === id)!;
    const r = h.aplicar({ ...Object.fromEntries(h.campos.map((c) => [c.id, c.inicial])), ...v }, { modo: "graph", source, dominio: [-8, 8], curva });
    return r && "source" in r ? r.source : null;
  };
  test("trabajan sobre la curva elegida", () => {
    igual(curvasEscritas(BASE).join(" | "), "y = x^2 | y = x^2 - 4 | \\frac{x^2}{9} + \\frac{y^2}{4} = 1");
    igual(leerFuncion("graph", BASE, 2)?.tex, "x^2 - 4");
    igual(leerFuncion("graph", BASE, 3), null);
    igual(leerFuncion("graph", BASE, 9), null);
    igual(usar("tangente", BASE, 2, { a: "1" }), `${BASE}\ntangent: 1 @2`);
    igual(usar("area", BASE, 2, { a: "-2", b: "2" }), `${BASE}\narea: -2, 2 @2`);
    igual(usar("marcarConica", BASE, 3), `${BASE}\nmark: conic @3`);
    // La recta por (0, −4) y (1, −3) de x² − 4; con la curva 1 sería y = x.
    igual(usar("secante", BASE, 2, { a: "0", b: "1" }), `${BASE}\nplot: y = x-4`);
  });
  test("sombrear una curva de plot: cambia solo su línea", () => {
    const s = usar("sombrear", BASE, 2)!;
    igual(s.split("\n").length, 3);
    assert(/^plot: y \S+ x\^2 - 4$/.test(s.split("\n")[1]) && !s.split("\n")[1].includes("="), s);
  });
});

describe("parámetros que dependen de otros", () => {
  const valor = (source: string, expr: string, mandos: Record<string, number> = {}) => {
    const { parametros } = separarParametros(source);
    return evaluarConstante(sustituirParametros(expr, parametros, new Map(parametros.map((p) => [p.nombre, mandos[p.nombre] ?? p.valor]))));
  };
  test("siguen al mando del que salen", () => {
    const s = "a = 3\nb = 2a - 1\nc = b^2 + a\ny = cx";
    igual(separarParametros(s).source, "y = cx");
    igual(valor(s, "b"), 5);
    igual(valor(s, "c"), 28);
    // Con a = −0.5: b = −2 y c = 4 − 0.5.
    igual(valor(s, "c", { a: -0.5 }), 3.5);
    igual(valor("\\alpha = 2\nk = \\frac{1}{\\alpha}\ny = x", "k", { alpha: 8 }), 0.125);
  });
  test("solo los que no dependen tienen mando", () => {
    igual(separarParametros("a = 1\nb = 2a\ny = bx").parametros.filter((p) => !p.depende).map((p) => p.nombre).join(), "a");
  });
  test("si no hay valor, la línea no es un parámetro", () => {
    igual(separarParametros("a = 0\nb = \\frac{1}{a}").source, "b = \\frac{1}{a}");
    igual(separarParametros("b = 2a\na = 1").source, "b = 2a");
    igual(separarParametros("a = 1\ny = 2a").source, "y = 2a", "y es una coordenada:");
  });
  test("se editan como los demás y no cuentan como curvas", () => {
    const s = "a = 1\nb = 2a\ny = bx";
    igual(ecuacionesDe(s).join(), "y = bx");
    igual(parametrosDeFuente(s, undefined).map((p) => `${p.nombre}:${p.valor}`).join(), "a:1,b:2a");
    igual(fijarParametro(s, "b", "3a", undefined), "a = 1\nb = 3a\ny = bx");
    igual(fijarParametro(s, "b", "3q", undefined), null);
    igual(anadirParametro(s, "c", "a+b", undefined), "a = 1\nb = 2a\nc = a+b\ny = bx");
    igual(anadirParametro(s, "b", "4", undefined), null);
  });
  test("un bloque nuevo con la función lleva todo lo que necesita", () => {
    const h = herramientasDe({ modo: "graph", source: "a = 1\nq = 7\nb = 2a\ny = bx" }).lista.find((x) => x.id === "nuevaDerivada")!;
    const r = h.aplicar(Object.fromEntries(h.campos.map((c) => [c.id, c.inicial])), { modo: "graph", source: "a = 1\nq = 7\nb = 2a\ny = bx", dominio: [-8, 8] });
    const lineas = r && "bloque" in r ? r.bloque.source.split("\n") : [];
    assert(lineas.includes("a = 1") && lineas.includes("b = 2a") && !lineas.includes("q = 7"), lineas.join(" | "));
  });
});
