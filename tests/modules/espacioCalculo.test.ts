import { aprox, assert, describe, igual, test } from "../runner";
import { leerEscena3D } from "../../src/espacio/lectura";
import { calcularCaja, construirPiezas } from "../../src/espacio/composicion";
import { examinar } from "../../src/espacio/examen/examinar";
import type { Examen } from "../../src/espacio/examen/contratos";

const S = String.raw;
const examen = (bloque: string): Examen => examinar(`${JSON.stringify(calcularCaja(leerEscena3D(bloque), null))}\n${bloque}`);
const dato = (e: Examen, rotulo: string): string => e.secciones.flatMap((s) => s.datos).filter((d) => (d.rotulo ?? d.tex?.replace(/[{} ]/g, "")) === rotulo.replace(/[{} ]/g, "")).map((d) => (d.valor ?? d.aviso ?? "").replace(/\\;/g, "").replace(/\s+/g, " ").trim()).join(" | ");
const avisos = (e: Examen): string[] => e.pasos.flatMap((p) => p.aviso ? [p.aviso] : []);
/** Un valor exacto y, detrás, su decimal. */
const vale = (bloque: string, rotulo: string, exacto: string, decimal: number): void => {
  const [forma, decimalEscrito] = dato(examen(bloque), rotulo).split(/\\approx|(?<=\d) = /);
  igual(forma.replace(/\s/g, ""), exacto.replace(/\s/g, ""), bloque);
  if (decimalEscrito !== undefined) aprox(Number(decimalEscrito), decimal, 1e-4 * (1 + Math.abs(decimal)), bloque);
};

describe("3D · sólidos de revolución", () => {
  test("discos, arandelas y capas dan el volumen exacto", () => {
    vale(S`revolve \sqrt{x} {0 \leq x \leq 4}`, "volumen", S`8\pi`, 8 * Math.PI);
    vale("revolve 2x - x^2: y", "volumen", S`\frac{8\pi}{3}`, 8 * Math.PI / 3);
    vale("revolve x, x^2", "volumen", S`\frac{2\pi}{15}`, 2 * Math.PI / 15);
    vale(S`revolve y^2: x=-1 {0 \leq y \leq 1}`, "volumen", S`\frac{13\pi}{15}`, 13 * Math.PI / 15);
  });
  test("el área lateral, y sin forma exacta lo dice", () => {
    vale(S`revolve \sqrt{x} {0 \leq x \leq 4}`, "areaLateral", S`\frac{17\sqrt{17}\pi}{6}-\frac{\pi}{6}`, 36.1769);
    assert(dato(examen("revolve 2x - x^2: y"), "areaLateral").startsWith(S`\approx`), "sin forma exacta");
    assert(examen("revolve 2x - x^2: y").pasos.some((p) => p.aviso === "sinPrimitiva"), "se dice que no hay primitiva");
  });
  test("un eje que corta la región no da un sólido", () => {
    igual(leerEscena3D(S`revolve x: x = 0.5 {0 \leq x \leq 1}`).motivo, "eje");
  });
  test("una curva que cruza el eje barre discos a los dos lados", () => {
    vale(S`revolve x^3 {-1 \leq x \leq 1}`, "volumen", S`\frac{2\pi}{7}`, 2 * Math.PI / 7);
    vale(S`revolve \sin x {0 \leq x \leq 2\pi}`, "volumen", S`\pi^{2}`, Math.PI ** 2);
    vale(S`revolve 2y {-1 \leq y \leq 1}`, "volumen", S`\frac{8\pi}{3}`, 8 * Math.PI / 3);
  });
});

describe("3D · integrales dobles y triples", () => {
  test("en polares, en cilíndricas y por rodajas", () => {
    vale(S`integral 4 - x^2 - y^2 {x^2 + y^2 \leq 4}`, "volumen", S`8\pi`, 8 * Math.PI);
    vale(S`integral z {x^2+y^2 \leq z} {z \leq 4}`, S`\iiint_{E} z\,dV`, S`\frac{64\pi}{3}`, 64 * Math.PI / 3);
    vale(S`integral 1 {x^2+y^2+z^2 \leq 4}`, "volumen", S`\frac{32\pi}{3}`, 32 * Math.PI / 3);
    vale(S`integral 1 {x^2+y^2+z^2 \leq 4} {z \geq 1}`, "volumen", S`\frac{5\pi}{3}`, 5 * Math.PI / 3);
  });
  test("cambia el orden cuando el escrito no tiene primitiva", () => {
    vale(S`integral e^{y^2} {0 \leq x \leq 1} {x \leq y \leq 1}`, "volumen", S`\frac{e}{2}-\frac{1}{2}`, (Math.E - 1) / 2);
  });
  test("el área de una superficie sobre su región", () => {
    vale(S`z = x^2+y^2 {x^2+y^2 \leq 4}`, "areaSuperficie", S`\frac{17\sqrt{17}\pi}{6}-\frac{\pi}{6}`, 36.1769);
  });
  test("sin región cerrada pide los límites", () => { igual(leerEscena3D("integral x y").motivo, "limites"); });
  test("un disco que pasa por el origen se mide en polares desde él", () => {
    vale(S`integral \sqrt{x^2+y^2} {x^2+y^2 \leq 2x}`, "volumen", S`\frac{32}{9}`, 32 / 9);
    vale(S`integral 1 {r \leq 2\cos\theta} {0 \leq z \leq r}`, "volumen", S`\frac{32}{9}`, 32 / 9);
  });
  test("una integral infinita lo dice, también si los dos lados de un polo se compensan", () => {
    for (const f of ["1/x", "1/(x-0.5)", "1/(x-0.3)"])
      assert(avisos(examen(S`integral ${f} {0 \leq x \leq 1} {0 \leq y \leq 1}`)).includes("diverge"), f);
    const centrada = leerEscena3D(S`integral 1/(x-0.5) {0 \leq x \leq 1} {0 \leq y \leq 1}`);
    assert(construirPiezas(centrada, calcularCaja(centrada, null), false).some((p) => p.clase === "superficie" && p.malla.indices.length > 0), "se dibuja con el polo en el centro");
    assert(avisos(examen(S`integral 1/(x^2+y^2) {x^2+y^2 \leq 1}`)).includes("diverge"), "en el origen");
    vale(S`integral 1/\sqrt{x} {0 \leq x \leq 1} {0 \leq y \leq 1}`, "volumen", "2", 2);
  });
});

describe("3D · regiones que no encierran nada", () => {
  test("una integral sobre ella se rechaza con su motivo", () => {
    for (const region of [S`{x^2+y^2 \leq 1} {x^2+y^2 \geq 4}`, S`{4 \leq x^2+y^2 \leq 1}`, S`{2 \leq x \leq 1} {0 \leq y \leq 1}`])
      igual(leerEscena3D("integral 1 " + region).motivo, "vacia", region);
  });
  test("un sólido y una superficie no dan medidas negativas", () => {
    const solido = examen(S`x^2+y^2 \leq 1 {0 \leq z \leq 1}` + "\n" + S`x^2+y^2 \geq 4`);
    igual(dato(solido, "volumen"), "vacia");
    igual(dato(examen(S`z = x {x^2+y^2 \leq 1} {x^2+y^2 \geq 4}`), "areaSuperficie"), "vacia");
  });
});

describe("3D · gradiente y extremos con condición", () => {
  test("gradiente y derivada direccional", () => {
    const e = examen("z = x^2 y\ngradient: 1, 2, (3, 4)");
    igual(dato(e, "gradiente"), S`\left(4,1\right)`);
    assert(dato(e, "direccional").startsWith(S`\frac{16}{5}`), "derivada direccional");
  });
  test("multiplicadores de Lagrange, primero los máximos", () => {
    const e = examen("z = x y\nconstraint: x^2+y^2=8");
    igual(dato(e, "maximoLigado"), S`\left(-2,-2,4\right),\quad \left(2,2,4\right)`);
    igual(dato(e, "minimoLigado"), S`\left(-2,2,-4\right),\quad \left(2,-2,-4\right)`);
    igual(e.secciones[0].clase, "pareja");
  });
  test("una condición abierta solo tiene el extremo que existe", () => {
    const e = examen("z = x^2 + y^2\nconstraint: x + y = 1");
    igual(dato(e, "maximoLigado"), "");
    igual(dato(e, "minimoLigado"), S`\left(\frac{1}{2},\frac{1}{2},\frac{1}{2}\right)`);
  });
  test("la vista se acerca a lo que se pide y marca los puntos", () => {
    const vista = (bloque: string) => JSON.stringify(calcularCaja(leerEscena3D(bloque), null));
    igual(vista("z = 4 - x^2 - y^2\ngradient: 2, 1"), vista("z = 4 - x^2 - y^2"), "pedir un gradiente a la vista no la mueve");
    const abierta = leerEscena3D("z = x^2 + y^2\nconstraint: x + y = 1"), caja = calcularCaja(abierta, null);
    assert(caja[0][1] - caja[0][0] <= 4, "vista cerca del punto");
    const puntos = construirPiezas(abierta, caja, false).flatMap((p) => p.clase === "punto" ? [p.en] : []);
    igual(puntos.length, 1); aprox(puntos[0][2], 0.5, 1e-6);
    const cerrada = leerEscena3D("z = x y\nconstraint: x^2+y^2=8");
    igual(construirPiezas(cerrada, calcularCaja(cerrada, null), false).filter((p) => p.clase === "punto").length, 4);
    const llana = leerEscena3D("z = 5\nconstraint: x^2+y^2=4");
    igual(construirPiezas(llana, calcularCaja(llana, null), false).filter((p) => p.clase === "punto").length, 0);
  });
  test("sin superficie no hay de qué derivar", () => { igual(leerEscena3D("gradient: 1, 2").motivo, "superficie"); });
});

describe("3D · curvas y campos", () => {
  test("longitud, curvatura, torsión y triedro de la hélice", () => {
    const h = S`(\cos t, \sin t, \frac{t}{4}) {0 \leq t \leq 12}` + "\n" + S`frame: \pi`;
    vale(h, "longitud", S`3\sqrt{17}`, 3 * Math.sqrt(17));
    vale(h, "curvatura", S`\frac{16}{17}`, 16 / 17);
    vale(h, "torsion", S`\frac{4}{17}`, 4 / 17);
    igual(dato(examen(h), "normalPrincipal"), S`\left(1,0,0\right)`);
    igual(construirPiezas(leerEscena3D(h), calcularCaja(leerEscena3D(h), null), false).filter((p) => p.clase === "vector").length, 3);
    igual(leerEscena3D("frame: 1").motivo, "curva");
  });
  test("divergencia, rotacional y potencial", () => {
    const e = examen("(-y, x, z)");
    igual(dato(e, "divergencia"), "1"); igual(dato(e, "rotacional"), S`\left(0,0,2\right)`);
    assert(avisos(e).includes("noConservativo"), "no conservativo");
    igual(dato(examen("(2x, 2y, 2z)"), "potencial"), "x^{2}+y^{2}+z^{2}");
  });
  test("rotacional nulo con un agujero no promete potencial", () => {
    const e = examen(S`(-\frac{y}{x^2+y^2}, \frac{x}{x^2+y^2}, 0)`);
    igual(dato(e, "rotacional"), S`\left(0,0,0\right)`);
    assert(avisos(e).includes("sinPotencial"), "sin potencial");
  });
});
