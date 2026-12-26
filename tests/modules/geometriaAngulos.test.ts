import { aprox, assert, describe, igual, test } from "../runner";
import { crearViewport } from "../../src/engine/scene/viewport-utils";
import { aberturaDe, nivelesDe, parejasDe, tipoAngulo } from "../../src/geometria/angulos";
import { construir } from "../../src/geometria/construccion";
import type { AnguloFigura, Figura } from "../../src/geometria/contratos";
import { pasosAngulo, radianesDe, medidaDeAngulo } from "../../src/geometria/desarrolloAngulo";
import { alternarPiezaAngulo, angulosEditables, piezasDeAngulo, piezasPara } from "../../src/geometria/edicionAngulo";
import { leerGrados, sexagesimal, sexagesimalLatex } from "../../src/geometria/grados";
import { crearLector } from "../../src/geometria/lector";
import { leerGeo } from "../../src/geometria/lectura";
import { marcasDe } from "../../src/geometria/marcas";
import { coloresDe, etiquetasDe } from "../../src/geometria/renderGeo";
import { seccionesGeo } from "../../src/host/info/geo";
import { t } from "../../src/i18n";

const lector = () => crearLector((x) => x);
const lineas = (s: string) => leerGeo(s).declaraciones;
const figura = (s: string): Figura => {
  const { declaraciones, error } = leerGeo(s);
  igual(error, null, s);
  const f = construir(declaraciones, lector());
  igual(f.error, null, s);
  return f;
};
const errorDe = (s: string): string | undefined => { const l = leerGeo(s); return (l.error ?? construir(l.declaraciones, lector()).error)?.tipo; };
const grados = (f: Figura): string => f.angulos.map((a) => Number(medidaDeAngulo(a).n.toFixed(6))).join(" ");
const angulo = (s: string): AnguloFigura => figura(s).angulos[0];
const parejas = (s: string): string => parejasDe(figura(s).angulos).map(({ a, b, son }) => `${a.nombres.join("")}-${b.nombres.join("")}:${son.join("+")}`).join(" ");

describe("_geo · ángulos por su medida", () => {
  test("coloca los lados y acepta grados, minutos, radianes y varias vueltas", () => {
    for (const [s, g] of [["60°", 60], ["48°34'23\"", 48.573056], ["5\\pi/12", 75], ["750°", 750], ["-315°", -315], ["360°", 360]] as const)
      aprox(medidaDeAngulo(angulo(s === "360°" ? "angle AOA: 360°" : `angle AOB: ${s}`)).n, g, 1e-5, s);
    const f = figura("angle AOB: 60°"), b = f.puntos.get("B")!.en;
    aprox(Math.atan2(b.y.n, b.x.n) * 180 / Math.PI, 60, 1e-9); igual(f.puntos.get("B")!.extremo, true);
  });
  test("el sentido y las vueltas se ven en el arco", () => {
    igual(aberturaDe(angulo("angle AOB: -315°")).giro, -315); igual(aberturaDe(angulo("angle AOB: 750°")).giro, 750);
    igual(marcasDe(figura("angle AOB: 90°")).rectos.length, 1); igual(marcasDe(figura("angle AOB: -270°")).rectos.length, 0); igual(marcasDe(figura("angle AOB: 450°")).rectos.length, 0);
  });
  test("tipos de ángulo", () => {
    igual([30, 90, 120, 180, 210, 360].map(tipoAngulo).join(), "agudo,recto,obtuso,llano,concavo,perigonal");
  });
  test("grados, minutos y segundos en los dos sentidos", () => {
    const v = leerGrados("48°34'23\"", lector())!;
    aprox(v.n, 48 + 34 / 60 + 23 / 3600, 1e-12); igual(sexagesimalLatex(sexagesimal(v)), "48^\\circ34'23''");
    igual(sexagesimalLatex(sexagesimal(leerGrados("58.41666666666667°", lector())!)), "58^\\circ25'");
  });
  test("dos ángulos que se solapan llevan el arco a distinta altura", () => {
    const f = figura("angle AOB: 30°\nangle AOC: 80°"), n = nivelesDe(f.angulos);
    igual(f.angulos.map((a) => n.get(a)).join(), "0,1");
    igual([...nivelesDe(figura("angles AOB, BOC: 30, 40").angulos).values()].join(), "0,0");
  });
});

describe("_geo · parejas y hallar la letra", () => {
  test("reparte un total entre medidas con letras", () => {
    const f = figura("angles AOB, BOC, COD: 2x, 3x, 4x = 90°");
    igual(grados(f), "20 30 40"); igual(f.ecuaciones[0].soluciones[0].tex, "x=10^\\circ");
    assert(f.ecuaciones[0].pasos[0].includes("9x&=90^\\circ"), f.ecuaciones[0].pasos[0]);
  });
  test("los opuestos por el vértice son iguales y de ahí sale la letra", () => {
    const f = figura("vertical angles AOB, COD: 2x + 10, 3x - 20");
    igual(grados(f), "70 70"); igual(f.ecuaciones[0].soluciones[0].tex, "x=30^\\circ");
    igual(parejas("vertical angles AOB, COD: 40°"), "AOB-COD:opuestos");
  });
  test("reconoce consecutivos, complementarios, suplementarios y conjugados", () => {
    igual(parejas("angles AOB, BOC: 30, 60"), "AOB-BOC:consecutivos+complementarios");
    igual(parejas("angles AOB, BOC: 30, 150"), "AOB-BOC:consecutivos+suplementarios");
    igual(parejas("angle AOB: 40°\nconjugate AOB"), "AOB-BOA:conjugados");
  });
  test("explica lo que falta o no puede ser", () => {
    igual(errorDe("angle AOB: 2x"), "sinTotal"); igual(errorDe("angles AOB, BOC: 2x, 2x + 100 = 90°"), "sinSolucion");
    igual(errorDe("A = (3, 0)\nO = (0, 0)\nB = (0, 3)\nangle AOB: 60°"), "anguloDado");
  });
});

describe("_geo · complemento, suplemento y panel de ángulos", () => {
  test("cada pieza mide lo que le falta al ángulo", () => {
    for (const [orden, g] of [["complement", "35 55"], ["supplement", "35 145"], ["conjugate", "35 325"], ["opposite", "35 35"]] as const) igual(grados(figura(`angle AOB: 35°\n${orden} AOB`)), g, orden);
    assert(figura("angle AOB: 120°\ncomplement AOB").avisos.has("sinComplemento"), "un obtuso no tiene");
  });
  test("resta en columnas con minutos y segundos", () => {
    const f = figura("angle AOB: 48°34'23\"\ncomplement AOB"), [paso] = pasosAngulo(f.angulos[1]);
    igual(paso.regla, "derivado"); assert(paso.tex.includes("89^\\circ 59'60''") && paso.tex.includes("41^\\circ 25'37''"), paso.tex);
    assert(pasosAngulo(figura("angle AOB: 58°25'\nsupplement AOB").angulos[1])[0].tex.includes("179^\\circ 60'00''"), "lleva solo un grado");
  });
  test("radianes con π y coterminal", () => {
    igual(radianesDe(medidaDeAngulo(angulo("angle AOB: 75°"))), "\\frac{5\\pi}{12}");
    assert(pasosAngulo(angulo("angle AOB: 750°")).some((p) => p.regla === "coterminal" && p.tex === "750^\\circ-2\\cdot 360^\\circ=30^\\circ"), "750°");
    assert(pasosAngulo(angulo("angle AOB: -315°")).some((p) => p.regla === "coterminal" && p.tex === "-315^\\circ+360^\\circ=45^\\circ"), "-315°");
  });
  test("el botón pone y quita cada pieza, y solo ofrece las que existen", () => {
    const s = "angle AOB: 35°", a = angulo(s);
    for (const p of piezasPara(a)) {
      const con = alternarPiezaAngulo(s, p, lineas(s), a), f = figura(con);
      assert(piezasDeAngulo(lineas(con), f.angulos[0]).has(p), con);
      igual(alternarPiezaAngulo(con, p, lineas(con), f.angulos[0]), s, p);
    }
    igual(piezasPara(angulo("angle AOB: 120°")).includes("complemento"), false); igual(angulosEditables(figura("angle AOB: 750°")).length, 0);
  });
  test("el panel da el tipo, la solución y las parejas, y las etiquetas no se pisan", () => {
    const f = figura("angles AOB, BOC, COD: 2x, 3x, 4x = 90°"), s = seccionesGeo(f, coloresDe(f), String);
    igual(s[0].titulo, "x=10^\\circ"); assert(s[1].plegable === true, "los pasos, plegados");
    assert(s.some((x) => x.prosa === t().geo.parejas.titulo) && s.some((x) => x.filas.some((r) => r.prosa === t().geo.tiposAngulo.agudo)), "tipo y parejas");
    assert(!s.some((x) => x.prosa === t().geo.puntos), "los extremos no se listan");
    const vp = crearViewport([-1, 5], [-1, 5], 600, 600, 1), e = etiquetasDe(f, vp, marcasDe(f)).etiquetas;
    igual(e.filter((x) => x.id.startsWith("a:")).map((x) => x.tex).join(), "2x,3x,4x");
  });
});
