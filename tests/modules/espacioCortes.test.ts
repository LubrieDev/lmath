import { aprox, assert, describe, igual, test } from "../runner";
import { encajar, calcularCaja, construirPiezas } from "../../src/espacio/composicion";
import type { Caja, Vec3 } from "../../src/espacio/contratos";
import { nivelDeObjeto } from "../../src/espacio/cortes";
import { polinomioDe } from "../../src/espacio/examen/algebra";
import { estudiarCuadrica } from "../../src/espacio/examen/cuadrica";
import { examinar } from "../../src/espacio/examen/examinar";
import { deEnteros } from "../../src/espacio/examen/vector";
import { entero } from "../../src/espacio/examen/numero";
import { reducido, seccionPlana } from "../../src/espacio/examen/secciones";
import { alternarAspecto, leerEscena3D } from "../../src/espacio/lectura";
import { leerPrograma } from "../../src/espacio/programa";
import { leerMatrices } from "../../src/matrices/lectura";

const CUBO: Caja = [[-5, 5], [-5, 5], [-5, 5]];
const llano = (tex: string) => tex.replace(/\\left|\\right|\\;/g, "").replace(/ /g, "");
const examen = (bloque: string) => examinar(`${JSON.stringify(CUBO)}\n${bloque}`);
/** Los datos de cada pareja, en una línea. */
const parejas = (bloque: string): string[] => examen(bloque).secciones.filter((s) => s.clase === "pareja")
  .map((s) => s.datos.map((d) => llano(d.corte ?? d.aviso ?? d.valor ?? "")).join(" | "));
const dibujo = (bloque: string) => {
  const e = leerEscena3D(bloque), piezas = construirPiezas(e, calcularCaja(e, null), false).filter((p) => p.tinta);
  return { escena: e, curvas: piezas.flatMap((p) => p.clase === "curva" ? [p] : []), puntos: piezas.flatMap((p) => p.clase === "punto" ? [p.en] : []) };
};
const ESFERA = "x^2 + y^2 + z^2 = 9";

describe("3D · intersecciones", () => {
  test("tres planos: un punto, una recta o nada", () => {
    igual(parejas("x + y + z = 2\nx - y = 0\nz = 1")[0], "unPunto | (\\frac{1}{2},\\frac{1}{2},1)");
    igual(parejas("x + y + z = 1\nx - y = 0\n2x + z = 1")[0], "recta | (1,1,-2) | x=t,y=t,z=1-2t");
    igual(parejas("x + y + z = 1\nx - y = 0\n2x + z = 5")[0], "sinSolucion");
    igual(parejas("z = 1\nz = 2\nz = 3")[0], "sinSolucion");
  });
  test("dos planos", () => {
    igual(parejas("x + y + z = 2\nx - y = 0")[0], "recta | (1,1,-2) | x=1+t,y=1+t,z=-2t | 90^{\\circ}");
    igual(parejas("x + y + z = 1\n2x + 2y + 2z = 6")[0], "paralelos | \\frac{2\\sqrt{3}}{3}\\approx1.1547");
    igual(parejas("x + y = 1\n2x + 2y = 2")[0], "coincidentes");
  });
  test("una esfera y un plano", () => {
    igual(parejas(`${ESFERA}\nz = x`)[0].split(" | ").slice(0, 3).join(" | "), "circunferencia | (0,0,0) | 3");
    igual(parejas(`${ESFERA}\nz = 3`)[0], "unPunto | (0,0,3) | tangentes");
    igual(parejas(`${ESFERA}\nz = 4`)[0], "noSeCortan");
    igual(parejas(`${ESFERA} {z > 0}\nz = -1`)[0], "noSeCortan", "el corte cae en la parte que no se dibuja");
    assert(parejas(`${ESFERA} {x > 0}\nz = 1`)[0].endsWith("recortada"), "solo media circunferencia");
  });
  test("las cónicas de un cono", () => {
    const corte = (plano: string) => parejas(`z^2 = x^2 + y^2\n${plano}`)[0].split(" | ")[0];
    for (const [plano, nombre] of [["z = 1", "circunferencia"], ["z = x/2 + 1", "elipse"], ["z = x + 1", "parabola"], ["x = 1", "hiperbola"], ["x = 0", "rectasSecantes"], ["z = x", "recta"], ["z = 0", "unPunto"]]) igual(corte(plano), nombre, plano);
  });
  test("dos superficies de segundo grado", () => {
    igual(parejas("z = x^2 + y^2\nz = 2 - x^2 - y^2")[0], "circunferencia | z=1 | (0,0,1) | 1 | x=\\cost,y=\\sint,z=1");
    igual(parejas("x^2 + y^2 + z^2 = 1\n(x-2)^2 + y^2 + z^2 = 1")[0], "unPunto | x=1 | (1,0,0) | tangentes");
    igual(parejas("x^2 + y^2 + z^2 = 1\nx^2 + y^2 + z^2 = 4")[0], "noSeCortan");
    igual(parejas("x^2 + y^2 = 4\ny^2 + z^2 = 4")[0].split(" | ").filter((d) => d === "elipse").length, 2, "dos cilindros iguales");
    igual(parejas("x^2 + y^2 + z^2 = 4\nx^2 + y^2 = 4")[0].split(" | ")[0], "circunferencia");
    assert(parejas("x^2 + y^2 + z^2 = 4\nx^2 + y^2 = 4")[0].endsWith("tangentes"), "el cilindro roza la esfera por el ecuador");
  });
  test("una tangencia no se pierde en el dibujo", () => {
    for (const [bloque, p] of [["x^2 + y^2 + z^2 = 1\n(x-2)^2 + y^2 + z^2 = 1", [1, 0, 0]], [`${ESFERA}\nz = 3`, [0, 0, 3]], ["z = x^2 + y^2\nz = 2x - 1", [1, 0, 1]]] as [string, Vec3][]) {
      const { puntos, curvas } = dibujo(bloque);
      igual(`${puntos.length},${curvas.length}`, "1,0", bloque);
      puntos[0].forEach((v, e) => aprox(v, p[e], 1e-6));
    }
  });
  test("las curvas dibujadas están en las dos superficies", () => {
    for (const bloque of [`${ESFERA}\nz = x`, "x^2 + y^2 = 4\ny^2 + z^2 = 4", "z = \\sin x\\cos y\nz = 0.5", "x^2 + y^2 + z^2 = 4\n(x-1)^2 + y^2 = 1"]) {
      const { escena, curvas } = dibujo(bloque), niveles = escena.objetos.map((o) => nivelDeObjeto(o)!);
      assert(curvas.length > 0, bloque);
      for (const c of curvas) for (let i = 0; i < c.tramos.length; i += 7) for (const G of niveles) aprox(G(c.tramos[i], c.tramos[i + 1], c.tramos[i + 2]), 0, 1e-3, bloque);
    }
  });
  test("rectas: secantes, paralelas, coincidentes y que se cruzan", () => {
    igual(parejas("(t, t, 0)\n(2-t, t, 0)")[0], "unPunto | (1,1,0) | 90^{\\circ}");
    igual(parejas("(t, 0, 0)\n(0, t, 1)")[0], "seCruzan | 1 | (0,0,0),(0,0,1) | 90^{\\circ}");
    igual(parejas("(t, 0, 0)\n(1+2t, 3, 4)")[0], "paralelos | 5");
    igual(parejas("(t, 0, 0)\n(1-t, 0, 0)")[0], "coincidentes");
  });
  test("una recta con un plano o con una superficie", () => {
    igual(parejas("(t, t, t)\nx + y + z = 3")[0], "unPunto | (1,1,1) | 90^{\\circ}");
    igual(parejas("(t, -t, 3)\nx + y + z = 3")[0], "contenida");
    igual(parejas(`(x, y, z) = t(1, 1, 1)\n${ESFERA}`)[0], "(-\\sqrt{3},-\\sqrt{3},-\\sqrt{3}) | (\\sqrt{3},\\sqrt{3},\\sqrt{3})");
    igual(parejas(`(t, 0, 3)\n${ESFERA}`)[0], "(0,0,3) | tangentes");
    igual(parejas("(t, 0, 0)\nz = x*y")[0], "contenida");
    igual(parejas("A=(0,0,0)\nB=(1,0,0)\nsegment AB\nx = 2").pop(), "fueraDelTramo");
  });
  test("una curva con una superficie", () => {
    igual(parejas("(t, t^2, t^3) {-2 \\leq t \\leq 2}\nz = x")[0], "(-1,1,-1) | (0,0,0) | (1,1,1)");
    igual(parejas("(\\cos\\theta, \\sin\\theta, \\theta) {0 \\leq \\theta \\leq 7}\nz = \\pi")[0], "(-1,0,\\pi)");
  });
  test("distancias con su pie", () => {
    igual(parejas("A=(1,2,3)\nz = 2x - 1").pop(), "\\frac{2\\sqrt{5}}{5}\\approx0.894427 | (\\frac{9}{5},2,\\frac{13}{5})");
    igual(parejas("A=(1,2,3)\nO=(0,0,0)\nB=(1,0,0)\nsegment s: OB\ndistance A, s")[0], "\\sqrt{13}\\approx3.60555 | (1,0,0)");
    igual(leerEscena3D("A=(1,2,3)\ndistance A, r").motivo, "nombre");
  });
  test("lo que no tiene nombre lo dice", () => {
    igual(parejas("z = \\sin x\\cos y\nz = 0.5")[0], "sinNombre");
    igual(parejas("z = e^x\nz = 0")[0], "noSeCortan | enLaCaja", "la asíntota no es un corte");
  });
  test("la caja llega hasta el corte y hasta los pies de una distancia", () => {
    const caja = (bloque: string) => calcularCaja(leerEscena3D(bloque), null);
    assert(caja("x + y + z = 20\nx - y = 0\nz = 8").every(([, b], e) => b >= [6, 6, 8][e]), "tres planos lejos del origen");
    assert(caja("(t, 0, 0)\n(0, 1+t, 2+t)")[1][0] <= -0.5, "el pie está fuera de lo que se escribió");
  });
  test("un cilindro sin fin no aplasta la esfera que corta", () => {
    const caja = calcularCaja(leerEscena3D("x^2 + y^2 + z^2 = 4\n(x-1)^2 + y^2 = 1"), null), largos = caja.map(([a, b]) => b - a), { escala } = encajar(caja);
    assert(Math.max(...escala) - Math.min(...escala) < 1e-9, "la esfera se ve redonda: " + escala.join(" "));
    assert(largos[2] >= 4 && largos[2] <= 6.5 && largos[0] <= 6.5, largos.join(" "));
    assert(calcularCaja(leerEscena3D("x^2 + y^2 = 4"), null)[2][1] >= 4.9, "a solas conserva su altura");
  });
  test("se pueden ocultar", () => {
    const oculto = alternarAspecto(`${ESFERA}\nz = x`, "intersections");
    igual(dibujo(oculto).curvas.length, 0);
    igual(dibujo(alternarAspecto(oculto, "intersections")).curvas.length, 1);
  });
  test("los planos pasan a `_matrix` como un sistema que se lee igual", () => {
    for (const bloque of ["x + y + z = 2\nx - y = 0\nz = 1", "z = 1\nx = 2\ny = 3", "z = 2x - 1\nx + y = 3\ny = \\frac{1}{3}"]) {
      const { sistema } = examen(bloque), { piezas, error } = leerMatrices(sistema.join("\n"));
      igual(error, null, sistema.join(" ; "));
      igual(piezas.map((p) => p.clase).join(), "sistema", sistema.join(" ; "));
      const [p] = piezas;
      igual(p.clase === "sistema" ? p.incognitas.join("") : "", "xyz");
    }
  });
  test("cada cónica exacta cumple las dos ecuaciones", () => {
    let semilla = 7;
    const azar = () => { semilla = (semilla * 1103515245 + 12345) % 2147483648; return Math.floor(semilla / 65536) % 7 - 3; };
    const vistas = new Set<string>();
    for (let vuelta = 0; vuelta < 400; vuelta++) {
      const c = Array.from({ length: 10 }, azar), cruzada = vuelta % 2 ? c : c.map((v, i) => i > 2 && i < 6 ? 0 : v), n = [azar(), azar(), azar()], k = azar();
      if (n.every((v) => v === 0) || cruzada.slice(0, 6).every((v) => v === 0)) continue;
      const texto = cruzada.map((v, i) => `(${v})*${["x^2", "y^2", "z^2", "x*y", "x*z", "y*z", "x", "y", "z", "1"][i]}`).join("+");
      const F = polinomioDe(leerPrograma(texto)!, ["x", "y", "z"])!, q = estudiarCuadrica(F);
      if (!q) continue;
      const valor = ([x, y, z]: Vec3) => cruzada.reduce((s, v, i) => s + v * [x * x, y * y, z * z, x * y, x * z, y * z, x, y, z, 1][i], 0);
      const s = seccionPlana(F, q, [], reducido(deEnteros(n[0], n[1], n[2]), entero(k)));
      vistas.add(s.corte ?? "nada");
      for (const p of s.muestras) {
        const tamano = 1 + p.reduce((m, v) => m + v * v, 0);
        aprox(valor(p) / tamano, 0, 1e-7, `${texto} · ${n} = ${k} · ${s.corte}`);
        aprox((n[0] * p[0] + n[1] * p[1] + n[2] * p[2] - k) / tamano, 0, 1e-7);
      }
      const nn = n.reduce((m, v) => m + v * v, 0), e = Math.abs(n[0]) < Math.abs(n[1]) ? [1, 0, 0] : [0, 1, 0], u = [n[1] * e[2] - n[2] * e[1], n[2] * e[0] - n[0] * e[2], n[0] * e[1] - n[1] * e[0]], w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
      let mas = false, menos = false;
      for (let i = -30; i <= 30; i++) for (let j = -30; j <= 30; j++) {
        const f = valor([0, 1, 2].map((r) => n[r] * k / nn + u[r] * i * 0.31 + w[r] * j * 0.17) as unknown as Vec3);
        if (f > 1e-9) mas = true; else if (f < -1e-9) menos = true;
      }
      if (mas && menos) assert(s.corte !== null && !s.tangente, `${texto} · ${n} = ${k}: hay corte y salió ${s.corte}`);
    }
    assert(["circunferencia", "elipse", "parabola", "hiperbola", "nada"].every((v) => vistas.has(v)), [...vistas].join());
  });
});
