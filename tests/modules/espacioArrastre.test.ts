import { alternarLinea, asasDe, ejesLibres, enPlano, enRecta, estaEscrita, moverAsa, peticionesEn, type Asa } from "../../src/espacio/arrastre";
import { calcularCaja, construirPiezas } from "../../src/espacio/composicion";
import type { Caja, Vec3 } from "../../src/espacio/contratos";
import { examinar } from "../../src/espacio/examen/examinar";
import { leerEscena3D } from "../../src/espacio/lectura";
import { contactos } from "../../src/espacio/tangencia";
import { aprox as cerca, assert, describe, igual, test } from "../runner";

const aprox = (a: number, b: number, margen = 1e-9): void => cerca(a, b, margen);
const CAJA: Caja = [[-5, 5], [-5, 5], [-5, 5]], PX: Vec3 = [0.02, 0.02, 0.02];
const asas = (s: string, poner: (t: string) => string = (t) => t): Asa[] => asasDe(s, leerEscena3D(s, poner), CAJA, poner);
const mover = (s: string, i: number, a: Vec3): string => moverAsa(s, asas(s)[i], a, PX);
const conA = (s: string): string => s.replace(/(?<![a-zA-Z\\])a(?![a-zA-Z])/g, "(2)");

describe("3D · agarrar y mover", () => {
  test("un punto cambia solo sus coordenadas y solo su línea", () => {
    const s = "z = x^2\nA = (1, 2, 3) [red]\nB = (0,0,1)";
    igual(mover(s, 0, [1.4983, 2, 3]), "z = x^2\nA = (1.5, 2, 3) [red]\nB = (0,0,1)");
    igual(mover(s, 1, [-1, 2.52, 1]), "z = x^2\nA = (1, 2, 3) [red]\nB = (-1,2.5,1)");
    igual(mover("A = \\left( 1 , 2, 3 \\right)", 0, [1, 4, 3]), "A = \\left( 1 , 4, 3 \\right)");
  });
  test("lo que no se mueve queda como estaba escrito", () => {
    igual(mover("A = (\\sqrt{2}, 1, \\frac{1}{2})", 0, [Math.SQRT2, 3, 0.5]), "A = (\\sqrt{2}, 3, \\frac{1}{2})");
  });
  test("una coordenada con un parámetro no se puede llevar", () => {
    const [a] = asas("P = (a, 1, 2)", conA);
    igual(ejesLibres(a).join(), "1,2");
    igual(moverAsa("P = (a, 1, 2)", a, [4, 3, 2], PX), "P = (a, 3, 2)");
    igual(asas("P = (a, a, a)", conA).length, 0);
  });
  test("un vector se agarra por la punta, y por los dos extremos si están escritos", () => {
    igual(mover("\\vec{v} = (1, 0, 2)", 0, [1, 1, 2]), "\\vec{v} = (1, 1, 2)");
    const s = "(0,0,0) -> (1,2,3)";
    igual(asas(s).length, 2);
    igual(mover(s, 1, [1, 2, 4]), "(0,0,0) -> (1,2,4)");
    igual(mover("A = (1,1,1)\nu = A \\to (1,2,3)", 1, [2, 2, 3]), "A = (1,1,1)\nu = A \\to (2,2,3)");
  });
  test("un plano se desliza cambiando su término independiente", () => {
    igual(mover("x = 1", 0, [2.5, 0, 0]), "x = 2.5");
    igual(mover("z = 1 {x > 0}", 0, [0, 0, -2]), "z = -2 {x > 0}");
    for (const s of ["2x + y - z = 3", "3 = 2x + y - z"]) {
      const [a] = asas(s);
      aprox(2 * a.en[0] + a.en[1] - a.en[2], 3);
      igual(mover(s, 0, [a.en[0] + 1, a.en[1], a.en[2]]), s.replace("3", "5"));
    }
  });
  test("lo que no es un número escrito no se mueve", () => {
    for (const s of ["z = x^2 + y^2", "z = 2x - 1", "x^2 + y^2 + z^2 = 9", "(\\cos t, \\sin t, t)", "(x, y, z) = (1, 2, 3) + t(1, 0, 1)"]) igual(asas(s).length, 0, s);
    igual(asas("x = a", conA).length, 0);
  });
  test("un contacto con tres coordenadas sigue en la superficie", () => {
    const s = "x^2 + y^2 + z^2 = 9\ntangent: 1, 2, 2 [red]", [a] = asasDe(s, leerEscena3D(s), CAJA, (x) => x);
    igual(moverAsa(s, a, [1.004, 1, 2.6], PX), "x^2 + y^2 + z^2 = 9\ntangent: 1, 1, 2.646 [red]");
    igual(moverAsa(s, a, [1, 2.1, 2], PX, 1).split("tangent: ")[1].startsWith("1, 2.1, "), true);
    igual(asasDe("x^2 + y^2 + z^2 = 9\ntangent: 1, 2, 5", leerEscena3D("x^2 + y^2 + z^2 = 9"), CAJA, (x) => x).length, 0);
  });
  test("los contactos se mueven por el suelo", () => {
    const s = "z = x^2 + y^2\ntangent: 1, 1\ngradient: (0, 1), (1, 1)";
    const [a] = asas(s);
    aprox(a.en[2], 2);
    igual(moverAsa(s, a, [2, -1, 5], PX), "z = x^2 + y^2\ntangent: 2, -1\ngradient: (0, 1), (1, 1)");
    igual(mover("z = x y\ntangent: (1, 2)", 0, [1, 3, 3]), "z = x y\ntangent: (1, 3)");
  });
  test("el rayo del puntero lleva por un plano o por un eje", () => {
    const p = enPlano([1, 1, 1], 0, [10, 0, 0], [-1, 0.2, 0.1])!;
    aprox(p[0], 1); aprox(p[1], 1.8); aprox(p[2], 0.9);
    const q = enRecta([0, 0, 0], [0, 0, 1], [10, 0, 2], [-1, 0, 0])!;
    aprox(q[2], 2);
    igual(enRecta([0, 0, 0], [1, 0, 0], [10, 0, 0], [-1, 0, 0]), null);
  });
});

describe("3D · preguntar a la superficie", () => {
  const pedir = (s: string, en: Vec3) => { const e = leerEscena3D(s); return { ...peticionesEn(e, e.objetos[0], en, PX, CAJA), e }; };
  test("sobre z = f(x, y) basta con dos números", () => {
    const p = pedir("z = x^2 + y^2", [0.996, 1.004, 2]);
    igual(p.tangente, "1, 1"); igual(p.gradiente, "1, 1"); igual(p.cortes.join(" | "), "x = 1 | y = 1 | z = 2");
  });
  test("en una implícita se escribe el punto y queda uno solo", () => {
    const p = pedir("x^2 + y^2 + z^2 = 9", [1.003, 1.996, 2]);
    igual(p.tangente, "1, 2, 2");
    const q = pedir("x^2 + y^2 + z^2 = 9", [1, 1, Math.sqrt(7)]);
    igual(q.tangente, "1, 1, 2.646");
    igual(pedir("x^2 + y^2 = 4", [1.01, Math.sqrt(3), 2]).tangente, "1, 1.732, 2");
    igual(pedir("x^2 + y^2 = 4", [2, 0.01, 2]).gradiente, null);
  });
  test("los tres decimales se leen como el punto exacto de la superficie", () => {
    const s = "x^2 + y^2 + z^2 = 9\ntangent: 1, 1, 2.646", e = leerEscena3D(s), c = contactos(e.objetos, e.tangentes[0], CAJA)!;
    igual(c.puntos.length, 1); aprox(c.puntos[0][2], Math.sqrt(7), 1e-12);
    const { secciones } = examinar(`${JSON.stringify(CAJA)}\n${s}`), t = secciones.find((x) => x.clase === "tangente")!;
    assert(t.datos[0].valor!.includes("\\sqrt{7}") && !t.datos[0].valor!.includes("approx"), t.datos[0].valor!);
    const lejos = leerEscena3D("x^2 + y^2 + z^2 = 9\ntangent: 1, 1, 2.5");
    igual(contactos(lejos.objetos, lejos.tangentes[0], CAJA)!.puntos.length, 0);
  });
  test("normal: dibuja y explica solo la recta", () => {
    const s = "z = x^2 + y^2\nnormal: 1, 1", e = leerEscena3D(s);
    igual(e.ilegible, null);
    const piezas = construirPiezas(e, calcularCaja(e, null), true).filter((p) => p.objeto === null);
    igual(piezas.map((p) => p.clase).sort().join(), "curva,punto");
    const { secciones } = examinar(`${JSON.stringify(CAJA)}\n${s}`), t = secciones.find((x) => x.clase === "tangente")!;
    igual(t.datos.map((d) => d.rotulo).join(), "punto,rectaNormal");
    assert(t.datos[1].valor!.includes("2"), t.datos[1].valor!);
  });
  test("una línea pedida dos veces se quita", () => {
    const s = "z = x^2\nx = 1 [red]";
    assert(estaEscrita(s, "x=1"), "se reconoce con otro espaciado y con estilo");
    igual(alternarLinea(s, "x = 1"), "z = x^2");
    igual(alternarLinea("z = x^2\n", "tangent: 1, 1"), "z = x^2\ntangent: 1, 1");
  });
});
