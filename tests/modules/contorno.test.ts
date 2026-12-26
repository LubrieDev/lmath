import { alternarContorno, anadirPunto, ErrorContorno, leerContorno, moverPunto, quitarPunto } from "../../src/contorno/lectura";
import { curvaDeNivel, gradienteEn, mallar, nivelesEn, tramoDe } from "../../src/contorno/curvas";
import type { Viewport } from "../../src/engine/contracts";
import { assert, describe, igual, test } from "../runner";

const vp: Viewport = { domX: [-5, 5], domY: [-5, 5], anchoPx: 400, altoPx: 400, dpr: 1 };
const falla = (s: string): string => { try { leerContorno(s); return "ninguna"; } catch (e) { if (e instanceof ErrorContorno) return e.falla.codigo; throw e; } };
const curva = (s: string, nivel: number) => {
  const { altura } = leerContorno(s), m = mallar(altura, vp, 4), t = curvaDeNivel(m, altura, nivel), p: [number, number][] = [];
  for (let i = 0; i < t.length; i += 2) p.push([m.x(t[i]), m.y(t[i + 1])]);
  return p;
};
const tramo = (s: string) => { const { altura } = leerContorno(s); return tramoDe(mallar(altura, vp, 4), altura)!; };
const cerca = (a: number, b: number, tol: number, que: string): void => assert(Math.abs(a - b) <= tol, `${que}: ${a} y no ${b}`);

describe("Curvas de nivel", () => {
  test("la función se escribe de tres maneras y vale lo mismo", () => {
    for (const s of ["z = x^2 - y", "f(x,y) = x^2 - y", "x^2 - y"]) igual(leerContorno(s).altura(3, 2), 7, s);
  });
  test("lo que no es una función de dos variables dice por qué", () => {
    const casos: readonly (readonly [string, string])[] = [["", "vacio"], ["x^2+y^2 = 4", "funcion"], ["y = x^2", "funcion"], ["z = x\nz = y", "varias"], ["z = x\nlevels: hola", "niveles"], ["z = x\nlevels: n = 41", "niveles"], ["z = a x", "ilegible"]];
    for (const [s, codigo] of casos) igual(falla(s), codigo, s);
  });
  test("una condición recorta el dominio por el lado correcto", () => {
    const dentro = leerContorno("z = x y {x^2+y^2 <= 4}").altura, fuera = leerContorno("z = x y {x^2+y^2 >= 4}").altura;
    igual(dentro(1, 1), 1); assert(Number.isNaN(dentro(2, 2)), "fuera del disco");
    igual(fuera(2, 2), 4); assert(Number.isNaN(fuera(1, 1)), "dentro del disco");
  });
  test("cada punto de la curva está en su nivel", () => {
    const circulo = curva("z = x^2 + y^2", 9);
    assert(circulo.length > 100, "faltan tramos");
    for (const [x, y] of circulo) cerca(Math.hypot(x, y), 3, 0.01, "radio");
    igual(curva("z = x^2 + y^2", -1).length, 0);
  });
  test("ni un salto ni un polo se confunden con una curva", () => {
    igual(curva("z = floor(x)", 0.5).length, 0, "salto");
    igual(curva("z = 1/(x-y)", 0).length, 0, "polo");
  });
  test("los colores llegan a una cima estrecha y no se van con un polo", () => {
    const [a, b] = tramo("z = 3x e^{-x^2-y^2}"), cima = 3 * Math.SQRT1_2 * Math.exp(-0.5);
    cerca(b, cima, 0.01, "máximo"); cerca(a, -cima, 0.01, "mínimo");
    const [p, q] = tramo("z = \\frac{x}{x^2+y^2}");
    assert(q < 3 && p > -3, `el polo se lleva la escala: ${p}, ${q}`);
  });
  test("los niveles pedidos y los que se eligen solos", () => {
    igual(nivelesEn(leerContorno("z = x\nlevels: 2, -1, 0").niveles, [-5, 5]).slice().sort((a, b) => a - b).join(), "-1,0,2");
    const solos = nivelesEn(leerContorno("z = x").niveles, [-5, 5]);
    assert(solos.length >= 5 && solos.includes(0), solos.join());
    igual(nivelesEn(leerContorno("z = 3").niveles, tramo("z = 3")).length, 0, "una constante no tiene curvas");
  });
  test("el gradiente", () => {
    const [a, b] = gradienteEn(leerContorno("z = x^2 y").altura, 2, 3, 0.02);
    cerca(a, 12, 1e-3, "fx"); cerca(b, 4, 1e-3, "fy");
  });
  test("los cambios hechos en el plano se escriben en el bloque", () => {
    const uno = anadirPunto("z = x y", "1", "2"), dos = anadirPunto(uno, "-1", "0.5");
    igual(uno, "z = x y\ngradient: 1, 2");
    igual(leerContorno(moverPunto(dos, 1, "3", "4")).escena.gradientes.map((g) => g.en.join()).join(";"), "1,2;3,4");
    igual(quitarPunto(dos, 0), "z = x y\ngradient: -1, 0.5");
    const sin = alternarContorno("z = x y", "colors");
    assert(!leerContorno(sin).aspecto.has("colors") && leerContorno(alternarContorno(sin, "colors")).aspecto.has("colors"), sin);
  });
});
