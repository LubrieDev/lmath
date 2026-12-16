import { assert, describe, igual, test } from "../runner";
import {
  cambiarEstilo, componerCabecera, estiloDeLinea, fijarEstiloEnLinea, leerOpcionesCabecera,
  leerSeccion, lineasDeEcuaciones, rangoDeVista, redondearExtremo, reescribirSeccion,
} from "../../src/host/reescrituraBloque";
import { aCadenaRGBA, leerColorCalculado, limpiarFamilias } from "../../src/host/ui/paletaCSS";
import { dividirEcuaciones } from "../../src/engine/parsing/dividirEcuaciones";
import { separarLimitesVista } from "../../src/engine/parsing/limitesVista";
import { separarEstilosLinea } from "../../src/engine/parsing/estiloLinea";
import { separarParametros } from "../../src/engine/parsing/parametros";

// La misma tubería que monta MotorExperimental para el menú de ajustes.
const contar = (prefijo: string) => dividirEcuaciones(separarEstilosLinea(
  separarParametros(separarLimitesVista(prefijo, null).source).source).source).length;

describe("menú de ajustes · cabecera", () => {
  test("lee las tres opciones en cualquier orden y sin cabecera da todo null", () => {
    igual(JSON.stringify(leerOpcionesCabecera("_graph(-4,4:-3,2; pi; lock)")),
      JSON.stringify({ rango: "-4,4:-3,2", unidad: "pi", bloqueo: true }));
    igual(JSON.stringify(leerOpcionesCabecera("_system(free; auto)")),
      JSON.stringify({ rango: null, unidad: "auto", bloqueo: false }));
    igual(JSON.stringify(leerOpcionesCabecera(null)), JSON.stringify({ rango: null, unidad: null, bloqueo: null }));
    igual(JSON.stringify(leerOpcionesCabecera("_graph")), JSON.stringify({ rango: null, unidad: null, bloqueo: null }));
  });

  test("no reescribe lo que no entiende: palabra desconocida, repetida o paréntesis roto", () => {
    igual(leerOpcionesCabecera("_graph(pi; banana)"), null);
    igual(leerOpcionesCabecera("_graph(pi; numbers)"), null);
    igual(leerOpcionesCabecera("_graph(lock; free)"), null);
    igual(leerOpcionesCabecera("_graph(-4,4"), null);
    igual(leerOpcionesCabecera("_graph(pi;;lock)"), null);
  });

  test("compone en orden canónico y sin opciones deja el nombre a secas", () => {
    igual(componerCabecera("graph", { rango: "-1,1:-1,1", unidad: "both", bloqueo: false }), "_graph(-1,1:-1,1; both; free)");
    igual(componerCabecera("system", { rango: null, unidad: "pi", bloqueo: null }), "_system(pi)");
    igual(componerCabecera("derivate", { rango: null, unidad: null, bloqueo: null }), "_derivate");
  });

  test("leer y componer es la identidad sobre una cabecera canónica", () => {
    for (const c of ["_graph(-4,4:-3,2; pi; lock)", "_integral(auto)", "_graph(0,1:0,1; free)"]) {
      const o = leerOpcionesCabecera(c);
      assert(o !== null, c);
      igual(componerCabecera(c.slice(1).split("(")[0], o!), c);
    }
  });

  test("la vista fijada se escribe sin ruido de coma flotante", () => {
    igual(redondearExtremo(-3.9999999998, 8), "-4");
    igual(redondearExtremo(2.5000000001, 8), "2.5");
    igual(redondearExtremo(-0.0000001, 8), "0");
    igual(redondearExtremo(0.123456, 0.5), "0.1235");
    igual(rangoDeVista([-8.34530001, 8.34529999], [-4.0000002, 4.0000001]), "-8.35,8.35:-4,4");
  });
});

describe("menú de ajustes · sufijos de estilo", () => {
  test("lee y escribe el sufijo, omitiendo los valores por defecto", () => {
    igual(JSON.stringify(estiloDeLinea("y = x^2 [dashed, red]")), JSON.stringify({ trazo: "dashed", color: 4 }));
    igual(estiloDeLinea("y = x^2"), null);
    igual(fijarEstiloEnLinea("y = x^2", { trazo: "dotted", grosor: "thick", color: 0 }), "y = x^2 [dotted, thick, blue]");
    igual(fijarEstiloEnLinea("y = x^2 [dashed, red]", { trazo: "solid", grosor: "normal" }), "y = x^2");
    igual(fijarEstiloEnLinea("y = x^2   ", { color: 5 }), "y = x^2 [cyan]");
  });

  test("un corchete que no es estilo no se toca", () => {
    igual(fijarEstiloEnLinea("A = [1, 2]", { color: 1 }), "A = [1, 2] [orange]");
    igual(fijarEstiloEnLinea("y = f[x]", { trazo: "dashed" }), "y = f[x] [dashed]");
  });

  test("cambiar una propiedad conserva las demás y null la devuelve a su defecto", () => {
    const base = { trazo: "dashed" as const, color: 2 };
    igual(JSON.stringify(cambiarEstilo(base, { grosor: "thin" })), JSON.stringify({ trazo: "dashed", color: 2, grosor: "thin" }));
    igual(JSON.stringify(cambiarEstilo(base, { color: null })), JSON.stringify({ trazo: "dashed" }));
    igual(JSON.stringify(cambiarEstilo(null, { trazo: "dotted" })), JSON.stringify({ trazo: "dotted" }));
  });

  test("cada ecuación encuentra la línea donde su sufijo surte efecto", () => {
    const lineas = ["A = 2", "y = A x", "", "x^2 + y^2 = 9 [dashed]", "y = 1"];
    igual(JSON.stringify(lineasDeEcuaciones(lineas, 3, contar)), JSON.stringify([1, 3, 4]));
  });

  test("dos ecuaciones en la misma línea: la primera no tiene línea propia", () => {
    const lineas = ["\\begin{cases} y = x \\\\ y = -x \\end{cases}", "y = 2"];
    const r = lineasDeEcuaciones(lineas, 3, contar);
    igual(r[0], null);
    igual(r[1], 0);
    igual(r[2], 1);
  });

  test("lo que el menú escribe lo lee el analizador del bloque", () => {
    const linea = fijarEstiloEnLinea("y = \\sin x", { trazo: "dashed", grosor: "thick", color: 3 });
    const { estilos } = separarEstilosLinea(linea);
    igual(JSON.stringify(estilos[0]), JSON.stringify({ trazo: "dashed", grosor: "thick", color: 3 }));
  });
});

describe("menú de ajustes · reescritura del fichero", () => {
  const nota = ["# Nota", "", "```_graph(pi)", "y = x^2", "y = 1 [red]", "```", "fin"].join("\n");

  test("cambia la cabecera y las líneas pedidas, y nada más", () => {
    const r = reescribirSeccion(nota, 2, "graph", {
      cabecera: "_graph(-2,2:-1,3; pi)", lineas: new Map([[0, "y = x^2 [dashed]"]]),
    });
    igual(r, ["# Nota", "", "```_graph(-2,2:-1,3; pi)", "y = x^2 [dashed]", "y = 1 [red]", "```", "fin"].join("\n"));
  });

  test("conserva CRLF, el prefijo de cita y la marca de lista", () => {
    const cita = ["> ```_system", "> y = x", "> ```"].join("\r\n");
    igual(reescribirSeccion(cita, 0, "system", { cabecera: "_system(auto)", lineas: new Map([[0, "y = x [green]"]]) }),
      ["> ```_system(auto)", "> y = x [green]", "> ```"].join("\r\n"));
    const lista = ["- ```_graph", "  y = x", "  ```"].join("\n");
    igual(reescribirSeccion(lista, 0, "graph", { cabecera: "_graph(pi)" }), ["- ```_graph(pi)", "  y = x", "  ```"].join("\n"));
  });

  test("vuelve a leer el bloque escrito, sin cita ni sangría de la valla", () => {
    const leer = (t: string, n = 0, modo = "graph") => JSON.stringify(leerSeccion(t, n, modo));
    igual(leer(nota, 2), JSON.stringify({ cabecera: "_graph(pi)", source: "y = x^2\ny = 1 [red]" }));
    igual(leer(["> ```_graph", "> y = x", ">   + 1", "> ```", "> fin"].join("\r\n")),
      JSON.stringify({ cabecera: "_graph", source: "y = x\n  + 1" }));
    igual(leer(["- ```_graph", "  y = x", "  ```", "- otro"].join("\n")),
      JSON.stringify({ cabecera: "_graph", source: "y = x" }));
    igual(leer(["````_graph", "```", "y = x", "````"].join("\n")),
      JSON.stringify({ cabecera: "_graph", source: "```\ny = x" }));
    igual(leerSeccion(nota, 1, "graph"), null);
    igual(leerSeccion(nota, 2, "system"), null);
  });

  test("reescribir una línea sangrada no acumula sangría", () => {
    const sangrada = ["```_graph", "  y = x", "```"].join("\n");
    igual(reescribirSeccion(sangrada, 0, "graph", { lineas: new Map([[0, "  y = x [red]"]]) }),
      ["```_graph", "  y = x [red]", "```"].join("\n"));
  });

  test("si la sección ya no es la que se leyó, no escribe nada", () => {
    igual(reescribirSeccion(nota, 1, "graph", { cabecera: "_graph" }), null);          // no es una valla
    igual(reescribirSeccion(nota, 2, "system", { cabecera: "_system" }), null);        // otro bloque
    igual(reescribirSeccion(nota, 2, "graph", { lineas: new Map([[2, "x"]]) }), null); // la valla de cierre
    igual(reescribirSeccion(nota, 2, "graph", { lineas: new Map([[40, "x"]]) }), null);
    igual(reescribirSeccion(nota.replace("_graph(pi)", "_graphx"), 2, "graph", { cabecera: "_graph" }), null);
  });
});

describe("tinta del plano leída de CSS", () => {
  test("entiende rgb, rgba y color(srgb …) de color-mix", () => {
    igual(JSON.stringify(leerColorCalculado("rgb(255, 0, 51)")), JSON.stringify([1, 0, 0.2, 1]));
    igual(JSON.stringify(leerColorCalculado("rgba(0, 0, 0, 0.5)")), JSON.stringify([0, 0, 0, 0.5]));
    igual(JSON.stringify(leerColorCalculado("rgb(0 0 0 / 25%)")), JSON.stringify([0, 0, 0, 0.25]));
    igual(JSON.stringify(leerColorCalculado("color(srgb 0.5 1.2 -0.1 / 0.4)")), JSON.stringify([0.5, 1, 0, 0.4]));
    igual(leerColorCalculado("oklch(0.7 0.1 200)"), null);
    igual(leerColorCalculado(""), null);
  });

  test("ida y vuelta por la cadena que entiende el lienzo", () => {
    igual(aCadenaRGBA([1, 0.5, 0, 0.25]), "rgba(255, 128, 0, 0.25)");
    igual(JSON.stringify(leerColorCalculado(aCadenaRGBA([0, 1, 0, 1]))), JSON.stringify([0, 1, 0, 1]));
  });

  test("las familias vacías de las variables de Obsidian no rompen ctx.font", () => {
    igual(limpiarFamilias(' , , "Source Code Pro", monospace', "monospace"), '"Source Code Pro", monospace');
    igual(limpiarFamilias(" , ", "sans-serif"), "sans-serif");
  });
});
