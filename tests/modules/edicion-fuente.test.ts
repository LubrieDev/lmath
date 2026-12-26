import { assert, describe, igual, test } from "../runner";
import {
  anadirParametro, componerRango, dominioDeLinea, ecuacionesDe, fijarDominio, fijarDominioEnLinea,
  fijarParametro, parametrosDeFuente, rangoEscrito, sinDirectivaDom,
} from "../../src/host/edicionFuente";
import { leerSeccion, reescribirSeccion } from "../../src/host/reescrituraBloque";

const json = (v: unknown) => JSON.stringify(v);

describe("editor de ajustes · dominio", () => {
  test("lee los extremos de las formas de uno y dos lados", () => {
    igual(json(dominioDeLinea("y = \\sin x {0 \\leq x \\leq 2\\pi} [red]")),
      json({ variable: "x", desde: "0", hasta: "2\\pi" }));
    igual(json(dominioDeLinea("\\sqrt{x} {x \\geq 4}")), json({ variable: "x", desde: "4", hasta: "" }));
    igual(json(dominioDeLinea("x^2 {3 >= x}")), json({ variable: "x", desde: "", hasta: "3" }));
    igual(json(dominioDeLinea("x^2+y^2=9 {0 \\leq y \\leq 3}")), json({ variable: "y", desde: "0", hasta: "3" }));
    igual(dominioDeLinea("r = \\sin(3\\theta)").variable, "\\theta");
    igual(json(dominioDeLinea("r = 1 {θ \\geq 1}")), json({ variable: "θ", desde: "1", hasta: "" }));
    igual(json(dominioDeLinea("r = 1 {\\theta \\leq 2}")), json({ variable: "\\theta", desde: "", hasta: "2" }));
    igual(dominioDeLinea("(\\cos t, \\sin t)").variable, "t");
    igual(dominioDeLinea("y = x^{2}").variable, "x");
  });

  test("escribe, cambia y quita la restricción conservando el estilo", () => {
    igual(fijarDominioEnLinea("y = x^2 [dashed]", "0", "2\\pi"), "y = x^2 {0 \\leq x \\leq 2\\pi} [dashed]");
    igual(fijarDominioEnLinea("y = x^2 {0 \\leq x \\leq 1}", "-1", ""), "y = x^2 {x \\geq -1}");
    igual(fijarDominioEnLinea("r = 1 {0 \\leq \\theta \\leq 1}", "", "\\pi"), "r = 1 {\\theta \\leq \\pi}");
    igual(fijarDominioEnLinea("y = x {0 \\leq x \\leq 1} [red]", "", ""), "y = x [red]");
    igual(fijarDominioEnLinea("y = x", "2", "1"), null);
    igual(fijarDominioEnLinea("y = x", "chorizo", ""), null);
  });

  test("solo escribe si el motor atribuye la restricción a esa curva", () => {
    const source = "a = 1\ny = a x\ny = x^2 [red]";
    igual(fijarDominio(source, 1, 2, "0", "1"), "a = 1\ny = a x\ny = x^2 {0 \\leq x \\leq 1} [red]");
    igual(fijarDominio("\\begin{cases} y=x \\\\ y=1 \\end{cases}", 0, 2, "0", "1"), null);
    const r = fijarDominio("x(t) = \\cos t\ny(t) = \\sin t", 0, 1, "0", "\\pi");
    igual(r === null || ecuacionesDe(r).length === 1, true);
  });
});

describe("editor de ajustes · parámetros", () => {
  const source = "A = 1\nb = 2\\pi\ny = A x + b";

  test("lista, cambia, borra y añade", () => {
    igual(json(parametrosDeFuente(source, undefined).map((p) => [p.escrito, p.valor])), json([["A", "1"], ["b", "2\\pi"]]));
    igual(fijarParametro(source, "A", "-3.5", undefined), "A = -3.5\nb = 2\\pi\ny = A x + b");
    igual(fijarParametro(source, "b", null, undefined), "A = 1\ny = A x + b");
    igual(anadirParametro(source, "c", "4", undefined), "A = 1\nb = 2\\pi\nc = 4\ny = A x + b");
    igual(anadirParametro("y = k x", "k", "1", undefined), "k = 1\ny = k x");
  });

  test("rechaza coordenadas, repetidos y valores que no son constantes", () => {
    igual(anadirParametro(source, "x", "1", undefined), null);
    igual(anadirParametro(source, "A", "2", undefined), null);
    igual(anadirParametro(source, "c", "2q", undefined), null);
    assert(anadirParametro(source, "c", "2A", undefined)?.includes("\nc = 2A\n") === true, "de otro declarado encima, sí");
    igual(fijarParametro(source, "A", "x", undefined), null);
    igual(fijarParametro(source, "z", "1", undefined), null);
  });
});

describe("editor de ajustes · límites y cuerpo", () => {
  test("compone el rango solo si el bloque lo aceptaría", () => {
    igual(componerRango("-4", "4", "-3", "2.5"), "-4,4:-3,2.5");
    igual(componerRango("-4,5", "4", "0", "1"), "-4.5,4:0,1");
    igual(componerRango("9", "4", "5", "-3"), "4,9:-3,5");
    igual(componerRango("1", "1", "0", "1"), null);
    igual(componerRango("a", "1", "0", "1"), null);
  });

  test("reconoce y retira la línea dom:", () => {
    igual(rangoEscrito(null, "dom: -1,1:0,2\ny = x"), "-1,1:0,2");
    igual(rangoEscrito("-3,3:-1,1", "y = x"), "-3,3:-1,1");
    igual(rangoEscrito(null, "y = x"), null);
    igual(sinDirectivaDom("dom: -1,1:0,2\ny = x"), "y = x");
  });

  test("reemplaza el cuerpo entero conservando cita, lista y lo de alrededor", () => {
    const cita = "antes\n> ```_graph\n> y = x\n> ```\ndespués";
    const r = reescribirSeccion(cita, 1, "graph", { cuerpo: "a = 1\n\ny = a x" })!;
    igual(r, "antes\n> ```_graph\n> a = 1\n>\n> y = a x\n> ```\ndespués");
    igual(leerSeccion(r, 1, "graph")!.source, "a = 1\n\ny = a x");
    igual(reescribirSeccion("- ```_graph\n  y = x\n  ```", 0, "graph", { cuerpo: "y = 1\ny = 2" }),
      "- ```_graph\n  y = 1\n  y = 2\n  ```");
    igual(reescribirSeccion(cita, 1, "graph", { cuerpo: "```" }), null);
  });
});
