import { aprox, assert, describe, igual, test } from "../runner";
import { resolverBloque } from "../../src/math/resolverSistema";

const r2 = Math.SQRT2;
const soluciones = (ecuaciones: string[], esperadas: Array<[number, number]>): void => {
  const nombre = ecuaciones.join(" ; ");
  const puntos = [...(resolverBloque(ecuaciones).puntos ?? [])].sort((a, b) => a.x - b.x || a.y - b.y);
  igual(puntos.length, esperadas.length, nombre);
  [...esperadas].sort((a, b) => a[0] - b[0] || a[1] - b[1]).forEach(([x, y], i) => {
    aprox(puntos[i].x, x, 1e-9, nombre); aprox(puntos[i].y, y, 1e-9, nombre);
  });
};

describe("Sistemas · abscisas irracionales donde una ecuación se anula entera", () => {
  test("no se pierde ninguna solución", () => {
    soluciones(["y(x^2-2)=0", "x(y-1)=0"], [[0, 0], [r2, 1], [-r2, 1]]);
    soluciones(["x^2 y=2y", "x y^2=2x"], [[0, 0], [r2, r2], [r2, -r2], [-r2, r2], [-r2, -r2]]);
    soluciones(["x(x^2-2)=0", "y=0"], [[0, 0], [r2, 0], [-r2, 0]]);
  });
  test("conservan su forma exacta", () => {
    const puntos = resolverBloque(["y(x^2-2)=0", "x(y-1)=0"]).puntos ?? [];
    igual(puntos.length, 3);
    assert(puntos.every((p) => p.exactoX && p.exactoY), "todas exactas");
  });
  test("no aparecen soluciones que no lo son", () => {
    soluciones(["y^2(x^2-2)=0", "(y-1)^2(x+1)=0"], [[-1, 0], [r2, 1], [-r2, 1]]);
  });
});
