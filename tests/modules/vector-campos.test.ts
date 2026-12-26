import { estudiarCampoPlano, esEstudioCampo } from "../../src/vector/estudioCampo";
import { parsearBloqueVector } from "../../src/vector/bloqueVector";
import { camposDeBloque, localesDe } from "../../src/vector/campo";
import { leer } from "../../src/expresiones/arbol";
import { evaluar } from "../../src/expresiones/evaluar";
import { assert, describe, igual, test } from "../runner";

const e = (P: string, Q: string) => { const v = estudiarCampoPlano(`F\nx\ny\n${P}\n${Q}`); assert(esEstudioCampo(v, () => true, () => true), "no pasa el contrato"); return v; };
const dato = (v: ReturnType<typeof e>, r: string): string | undefined => v.datos.find((d) => d.rotulo === r)?.valor;
const aviso = (v: ReturnType<typeof e>): string | undefined => v.pasos.find((p) => p.aviso)?.aviso;
const vale = (tex: string | undefined, f: (x: number, y: number) => number, que: string): void => {
  assert(tex !== undefined, `${que}: falta`);
  for (const [x, y] of [[0.7, 1.3], [1.9, 0.4]]) { const v = evaluar(leer(tex!).e, { x, y }); assert(Math.abs(v - f(x, y)) < 1e-9, `${que}: ${tex} vale ${v}`); }
};

describe("Vectores — campos del plano", () => {
  test("divergencia y rotacional, hechos a mano", () => {
    let v = e("-y", "x");
    igual(dato(v, "divergencia"), "0"); igual(dato(v, "rotacional"), "2"); igual(aviso(v), "noConservativo");
    v = e("x^2 y", "x - y^3");
    vale(dato(v, "divergencia"), (x, y) => 2 * x * y - 3 * y * y, "div"); vale(dato(v, "rotacional"), (x) => 1 - x * x, "rot");
  });
  test("el potencial, salvo una constante", () => {
    const casos: readonly (readonly [string, string, (x: number, y: number) => number])[] = [
      ["2x y", "x^2 + 1", (x, y) => x * x * y + y], ["y \\cos(x y)", "x \\cos(x y)", (x, y) => Math.sin(x * y)],
      ["e^x \\sin y", "e^x \\cos y", (x, y) => Math.exp(x) * Math.sin(y)], ["y e^{x y}", "x e^{x y}", (x, y) => Math.exp(x * y)], ["\\frac{y}{1+x^2 y^2}", "\\frac{x}{1+x^2 y^2}", (x, y) => Math.atan(x * y)],
      ["1/x", "0", (x) => Math.log(Math.abs(x))],
      ["\\frac{x}{x^2+y^2}", "\\frac{y}{x^2+y^2}", (x, y) => Math.log(x * x + y * y) / 2],
    ];
    for (const [P, Q, f] of casos) {
      const v = e(P, Q), tex = dato(v, "potencial");
      igual(aviso(v), "conservativo", `${P} | ${Q}`);
      const k = evaluar(leer(tex!).e, { x: 1.1, y: 0.6 }) - f(1.1, 0.6);
      vale(tex, (x, y) => f(x, y) + k, P);
    }
  });
  test("un remolino alrededor de un hueco no tiene potencial aunque su rotacional sea cero", () => {
    const v = e("\\frac{-y}{x^2+y^2}", "\\frac{x}{x^2+y^2}");
    igual(dato(v, "rotacional"), "0"); igual(aviso(v), "sinPotencial"); igual(dato(v, "potencial"), undefined);
    igual(aviso(e("\\frac{-(y-7)}{(x-12)^2+(y-7)^2}", "\\frac{x-12}{(x-12)^2+(y-7)^2}")), "sinPotencial", "hueco lejos del origen");
  });
  test("los ceros del campo y su clase", () => {
    const clases = (P: string, Q: string): string => e(P, Q).equilibrios.map((q) => `${q.en.join()}:${q.clase}`).sort().join(" ");
    igual(clases("-y", "x"), "0,0:centro"); igual(clases("x", "-y"), "0,0:silla"); igual(clases("-x", "-2y"), "0,0:nodoEstable");
    igual(clases("x^2 - 1", "y"), "-1,0:silla 1,0:nodoInestable");
    igual(clases("1", "2"), ""); igual(clases("\\frac{x}{x^2+y^2}", "\\frac{y}{x^2+y^2}"), "");
  });
  test("los ceros en una curva no se dan como puntos, y los exactos se escriben exactos", () => {
    igual(e("y \\cos(x y)", "x \\cos(x y)").equilibrios.map((q) => q.tex).join(), "\\left(0,\\ 0\\right)");
    const q = e("\\sin x", "\\cos y").equilibrios;
    assert(q.length > 4 && q.every((c) => !c.tex.includes("approx")), "múltiplos de π/2");
  });
  test("qué campos se dibujan", () => {
    const campos = (s: string) => camposDeBloque(parsearBloqueVector(s));
    igual(campos("F(x,y) = (-y, x)\nv = (1,2)\nG(u,v) = (u v, 1)").map((c) => c.nombre).join(), "F,G");
    for (const s of ["r(t) = (cos(t), sin(t))", "F(x,y) = (a x, y)", "F(x,x) = (x, 1)", "F(x,y) = (x"]) igual(campos(s).length, 0, s);
    const [c] = campos("F(x,y) = (x^2 y, x - y^3)"), [d, r] = localesDe(c)!(2, 1);
    igual(c.en(2, 1).join(), "4,1"); igual(d, 1); igual(r, -3);
  });
});
