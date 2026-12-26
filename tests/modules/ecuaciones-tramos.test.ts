// ─────────────────────────────────────────────
// tests · Ecuaciones con intervalos, bordes del dominio, raíces muy juntas y familias compuestas
// ─────────────────────────────────────────────

import { calcularLinea } from "../../src/cuaderno/tarjeta";
import type { Tarjeta } from "../../src/cuaderno/contratos";
import { describe, test, assert, igual } from "../runner";

const S = String.raw;
function tarjeta(linea: string): Tarjeta {
  const r = calcularLinea(linea);
  if (!("tarjeta" in r)) throw new Error(JSON.stringify(r.falla));
  return r.tarjeta;
}
const escritas = (linea: string): string => tarjeta(linea).soluciones.map((s) => s.tex + (s.condiciones.length ? ` {${s.condiciones.join()}}` : "")).join(" | ");
const tabla = (casos: readonly (readonly [string, string])[]): void => { for (const [linea, esperado] of casos) test(linea, () => igual(escritas(linea), esperado)); };

describe("Ecuaciones que se cumplen en intervalos enteros", () => tabla([
  ["|x|=x", S`x\in \left[0,\ {+\infty}\right)`], ["|x|=-x", S`x\in \left(-\infty,\ 0\right]`], [S`\sqrt{x^2}=x`, S`x\in \left[0,\ {+\infty}\right)`], [S`\sqrt{x^2-4x+4}=2-x`, S`x\in \left(-\infty,\ 2\right]`], [S`\sqrt[4]{x^4}=x`, S`x\in \left[0,\ {+\infty}\right)`], ["|x|^3=x^3", S`x\in \left[0,\ {+\infty}\right)`],
  ["|x|+|x-1|=1", S`x\in \left[0,\ 1\right]`], ["|x-1|-|x-3|=2", S`x\in \left[3,\ {+\infty}\right)`], ["|x-1|+|x-2|+|x-3|=x", S`x\in \left[2,\ 3\right]`], [S`\frac{|x|}{x}=1`, S`x\in \left(0,\ {+\infty}\right)`],
  ["|x|+|x-1|=|2x-1|", S`x\in \left(-\infty,\ 0\right]\cup \left[1,\ {+\infty}\right)`], ["|x^3-x|=x^3-x", S`x\in \left[{-1},\ 0\right]\cup \left[1,\ {+\infty}\right)`], ["(|x|-x)(x+3)=0", S`x\in \{{-3}\}\cup \left[0,\ {+\infty}\right)`], [S`(|x|+x)\sin x=0`, S`x=k\pi {k\ge 1} | x\in \left(-\infty,\ 0\right]`],
  [S`|\sin x|=\sin x`, S`x\in \left[2k\pi,\ \pi+2k\pi\right]`], [S`|\cos x|=\cos x`, S`x\in \left[-\frac{\pi}{2}+2k\pi,\ \frac{\pi}{2}+2k\pi\right]`], [S`|e^x-2|=2-e^x`, S`x\in \left(-\infty,\ \ln 2\right]`], [S`|\ln x|=\ln x`, S`x\in \left[1,\ {+\infty}\right)`],
  [S`\arctan x+\arctan(1/x)=\pi/2`, S`x\in \left(0,\ {+\infty}\right)`], [S`\arcsin(\sin x)=x`, S`x\in \left[{-\frac{\pi}{2}},\ \frac{\pi}{2}\right]`], ["|x-a|=x-a", S`x\in \left[a,\ {+\infty}\right)`],
  [S`\sqrt{x+3-4\sqrt{x-1}}+\sqrt{x+8-6\sqrt{x-1}}=1`, S`x\in \left[5,\ 10\right]`],
]));

describe("Ecuaciones: lo que se cumple donde existe se da como intervalo", () => tabla([
  [S`\sqrt{x}\cdot\sqrt{x}=x`, S`x\in \left[0,\ {+\infty}\right)`], [S`\ln(x)+\ln(1/x)=0`, S`x\in \left(0,\ {+\infty}\right)`], [S`\frac{x}{x}=1`, S`x\in \mathbb{R}\setminus\{0\}`], ["|x|=x, x<5", S`x\in \left[0,\ 5\right)`],
  ["|2x-a|=a-2x", S`x\in \left(-\infty,\ \frac{a}{2}\right]`], ["|ax|=ax", S`ax\ge 0`], ["|ax|=-ax", S`ax\le 0`],
]));

describe("Ecuaciones: tangentes de un ángulo curvo y letras con valores especiales", () => {
  tabla([
    [S`\tan(|x|)=0`, S`x=k\pi {k\ge 0} | x=-k\pi {k\ge 1}`], [S`\tan(\sqrt{x})=1`, S`x=\frac{\pi^{2}\left(4k+1\right)^{2}}{16} {k\ge 0}`],
    [S`\tan(x^2)=0`, S`x=\sqrt{k\pi} {k\ge 0} | x=-\sqrt{k\pi} {k\ge 1}`], [S`\frac{\sin(\sqrt x)}{\sin(\sqrt{x}/2)}=0`, S`x=\pi^{2}\left(2k+1\right)^{2} {k\ge 0}`],
    [S`\sin(\frac{4}{x^2+1})=0`, S`x=\sqrt{\frac{4-\pi}{\pi}} | x=-\sqrt{\frac{4-\pi}{\pi}}`], [S`(|\cos x|+\cos x)(\sin x-\frac{1}{2})=0`, S`x=\frac{\pi}{6}+2k\pi | x\in \left[\frac{\pi}{2}+2k\pi,\ \frac{3\pi}{2}+2k\pi\right]`],
    [S`(\frac{1}{x}-1)^x=1`, S`x=\frac{1}{2}`], [S`(5-x)^{x-2}=1`, "x=2 | x=4"], ["x^2+a^2=0", "x=0"], ["x^2+(a-1)^2=0", "x=0"],
  ]);
  test("a^x=1 pide a≠1", () => igual(tarjeta("a^x=1").condiciones.join(), S`a> 0,a\ne 1`));
  test("x²+a²=0 pide a=0", () => igual(tarjeta("x^2+a^2=0").condiciones.join(), "a=0"));
  test("una potencia x^{2x} no promete soluciones complejas", () => igual(tarjeta("x^{-2x-6}=x^{-2x+5}").notas.join(), ""));
  test("con cientos de soluciones se busca más cerca y se dice hasta dónde", () => {
    const t = tarjeta(S`\sin(x^3)+\sin(x)=1`);
    assert(t.soluciones.length > 20 && t.soluciones.length < 60 && t.notas.includes("ventana") && t.ventana !== null, `${t.soluciones.length} ${t.ventana}`);
  });
});

describe("Ecuaciones: dominio de un solo punto y potencias con la letra en los dos sitios", () => tabla([
  [S`\sqrt{x-1}+\sqrt{1-x}=0`, "x=1"], [S`\sqrt{x-1}=\sqrt{1-x}`, "x=1"], [S`\sqrt x+\sqrt{-x}=0`, "x=0"], [S`\sqrt{-(x-1)^2(x-2)^2}=0`, "x=1 | x=2"], [S`\sqrt{x^2(x+1)}=x\sqrt{x+1}`, S`x\in \{{-1}\}\cup \left[0,\ {+\infty}\right)`],
  ["x^x=1", "x=1"], ["|x|^x=1", "x=-1 | x=1"], ["x^x=x^2", "x=1 | x=2"], ["(x^2-3x+1)^{x+1}=1", "x=-1 | x=0 | x=3"], [S`x^{\sin x}=1`, S`x=1 | x=k\pi {k\ge 1}`], [S`x^{\cos x}=x`, S`x=0 | x=1 | x=2k\pi {k\ge 1}`],
  ["x^{100}=1", "x=-1 | x=1"], ["x^{100}=2", S`x=-\sqrt[100]{2} | x=\sqrt[100]{2}`],
]));

describe("Ecuaciones: raíces muy juntas y números diminutos", () => {
  tabla([
    ["(x-1000000000)(x-1000000001)=0", "x=1000000000 | x=1000000001"], ["(x-1)(x-1.0000000001)=0", S`x=1 | x=\frac{10000000001}{10000000000}`], ["(x-1/3)(x-0.3333333333)=0", S`x=\frac{3333333333}{10000000000} | x=\frac{1}{3}`],
    ["x^2=10^{-20}", S`x=-\frac{1}{10000000000} | x=\frac{1}{10000000000}`], ["x(x-10^{-10})=0", S`x=0 | x=\frac{1}{10000000000}`],
    [S`e^{2(x-5)}-2.001e^{x-5}+1.001=0`, S`x=5 | x=\ln \frac{1001}{1000}+5`], ["e^x=10^{-13}", S`x=-13\ln 10`],
    [S`\sin x=0.0000000001`, S`x=\arcsin \frac{1}{10000000000}+2k\pi | x=\pi-\arcsin \frac{1}{10000000000}+2k\pi`],
  ]);
  for (const linea of [S`\sin x=1.0000000000001`, "|x-1|=x-1.00000001", S`\sqrt{x}=-0.00000001`]) test(`${linea} no tiene solución`, () => { igual(escritas(linea), ""); igual(tarjeta(linea).notas.join(), "ninguna"); });
  test("un decimal aproximado no se lee como otro número", () => {
    igual(tarjeta("(x-1)(x-1.0000000001)=0").soluciones[1].aprox, "1.0000000001");
    igual(tarjeta("x=1000000001").soluciones[0].aprox, undefined);
    igual(tarjeta(S`x=\frac{1000000001}{3}`).soluciones[0].aprox, "333333333.667");
  });
});

describe("Ecuaciones: una familia dentro de otra función", () => tabla([
  [S`\sin(x^2)=0`, S`x=\sqrt{k\pi} {k\ge 0} | x=-\sqrt{k\pi} {k\ge 1}`], [S`\sin(1/x)=0`, S`x=\frac{1}{k\pi} {k\ne 0}`], [S`\sin(e^x)=0`, S`x=\ln{k\pi} {k\ge 1}`],
  [S`\cos(e^x)=0`, S`x=\ln\left(k\pi+\frac{\pi}{2}\right) {k\ge 0}`], [S`\sin(\sqrt{x})=0`, S`x=k^{2}\pi^{2} {k\ge 0}`], [S`\sin(\sin x)=0`, S`x=k\pi`], [S`\cos(\sin x)=1`, S`x=k\pi`], [S`\sin(\ln x)=0`, S`x=e^{k\pi}`],
]));

describe("Ecuaciones con letras: extremos, casos especiales y sumas de no negativos", () => {
  tabla([
    [S`\frac{|x-a|}{x-a}=1`, S`x\in \left(a,\ {+\infty}\right)`], [S`\frac{|x-a|}{x-a}=-1`, S`x\in \left(-\infty,\ a\right)`], [S`\frac{\sqrt{(x-a)^2}}{x-a}=1`, S`x\in \left(a,\ {+\infty}\right)`],
    [S`\frac{|ax|}{ax}=1`, "ax> 0"], [S`\frac{|x-a|(x-b)}{x-b}=x-a`, S`x\in \left[a,\ {+\infty}\right) {x\ne b}`],
    ["x+a=x", S`x\in\mathbb{R} {a=0}`], ["x+a=x+b", S`x\in\mathbb{R} {a=b}`], [S`\frac{a}{x^2}=0`, S`x\in \mathbb{R}\setminus\{0\} {a=0}`], [S`\ln(ax)=\ln x`, S`x\in \left(0,\ {+\infty}\right) {a=1}`],
    [S`\sqrt{x^2+a}=x`, S`x\in \left[0,\ {+\infty}\right) {a=0}`], ["x+a^2=x+4", S`x\in\mathbb{R} {a=2} | x\in\mathbb{R} {a=-2}`],
    ["|x|+a^2+1=0", ""], ["|x-a|+|x-1|+|x-2|=0", ""],
  ]);
  for (const [linea, sol, cond] of [["|x-a|+|x-b|=0", "x=b", "a=b"], [S`\sqrt{x-a}+\sqrt{x}=0`, "x=0", "a=0"], ["x^2+a^2+b^2=0", "x=0", "a=0,b=0"]]) test(linea, () => { igual(escritas(linea), sol); igual(tarjeta(linea).condiciones.join(), cond); });
});

describe("Ecuaciones con letras: potencias nulas, cortes compartidos y ondas iguales", () => {
  tabla([
    [S`\sqrt{x-a}=\sqrt{a-x}`, "x=a"], ["|x-a|=-|x-a|", "x=a"], ["|x^2-a^2|+|x-a|=0", "x=a"], [S`\sqrt{x-ab}=\sqrt{ab-x}`, "x=ab"],
    ["|x|=x+a", S`x=-\frac{a}{2} {a> 0} | x\in \left[0,\ {+\infty}\right) {a=0}`], ["|x+1|+|x-1|=a", S`x=\frac{a}{2} {a> 2} | x=-\frac{a}{2} {a> 2} | x\in \left[{-1},\ 1\right] {a=2}`],
    [S`\sin(x-a)=\sin(x-b)`, S`x=\frac{a+b+\pi}{2}+k\pi | x\in\mathbb{R} {a-b=2k\pi}`], [S`\sin(2x)=\sin(x+a)`, S`x=a+2k\pi | x=\frac{\pi-a}{3}+\frac{2k\pi}{3}`],
    [S`\cos(ax)=\cos(bx)`, S`x=\frac{2k\pi}{a-b} {a\ne b} | x=\frac{2k\pi}{a+b} {a\ne -b} | x\in\mathbb{R} {a= b} | x\in\mathbb{R} {a= -b}`],
    [S`\sin(x+a+\pi)=\sin(x+a)`, S`x=-a+k\pi`], [S`\sin{2ax}=1`, S`x=\frac{\pi}{4a}+\frac{k\pi}{a}`],
  ]);
  test("sen(x+a+2π)=sen(x+a) son todos los números", () => igual(tarjeta(S`\sin(x+a+2\pi)=\sin(x+a)`).notas.join(), "todosLosNumeros"));
  for (const [linea, sol, cond] of [["x^a=0", "x=0", "a> 0"], ["(x-1)^n=0", "x=1", "n> 0"], ["(x-a)^b=0", "x=a", "b> 0"], ["x^{a+1}=0", "x=0", "a> -1"], [S`|\sin x|+|a|=0`, S`x=k\pi`, "a=0"], ["(ax-b)^2+(x-1)^2=0", "x=1", "a=b"]]) test(linea, () => { igual(escritas(linea), sol); igual(tarjeta(linea).condiciones.join(), cond); });
});

describe("Ecuaciones con letras: ningún caso sin su condición", () => {
  tabla([
    ["|x-ab|+|x|=0", "x=0 {b=0} | x=0 {a=0}"], [S`|x-\sin(a)|+|x|=0`, "x=0"], ["|x-a^2b|+|x|=0", "x=0 {a=0} | x=0 {b=0}"], ["x^2+a^2b^2=0", "x=0 {b=0} | x=0 {a=0}"],
    ["|x|-|x-1|=a", S`x=\frac{a+1}{2} {-1< a< 1} | x\in \left[1,\ {+\infty}\right) {a=1} | x\in \left(-\infty,\ 0\right] {a=-1}`], ["|x-1|-2|x|=a", S`x=-a-1 {a\le -2} | x=\frac{1-a}{3} {-2\le a\le 1} | x=a-1 {a\le 1}`],
    ["|x|=ax", S`x=0 | x\in \left[0,\ {+\infty}\right) {a=1} | x\in \left(-\infty,\ 0\right] {a=-1}`], [S`\frac{|x-a|}{x-a}=b`, S`x\in \left(a,\ {+\infty}\right) {b=1} | x\in \left(-\infty,\ a\right) {b=-1}`],
    [S`\cos(a^2x)=\cos(x)`, S`x=\frac{2k\pi}{a^{2}-1} {a\ne -1,a\ne 1} | x=\frac{2k\pi}{a^{2}+1} | x\in\mathbb{R} {a= -1} | x\in\mathbb{R} {a= 1}`], [S`a\sin(x+b)=a\sin(x-b)`, S`x=\frac{\pi}{2}+k\pi | x\in\mathbb{R} {b=k\pi} | x\in\mathbb{R} {a=0}`],
    [S`|\sin(x+a)|=|\sin(x+b)|`, S`x=-\frac{a+b}{2}+\frac{k\pi}{2} | x\in\mathbb{R} {a-b=k\pi}`], ["(x-1)^{a}(x-2)=0", "x=1 {a> 0} | x=2"], ["x^{a}(x-1)=0", "x=0 {a> 0} | x=1"], [S`|\sin x|+|x^2-\pi^2|=0`, S`x=-\pi | x=\pi`], ["|x^2-1|+|x-1|=0", "x=1"],
    [S`\cos(\pi x)\cos(x^2)=1`, "x=0"], [S`|\sin(\pi x)|+|\sin x|=0`, "x=0"], [S`\cos(x)\cos(x^2)=2`, ""],
  ]);
  for (const [linea, sol, cond] of [["|x-ab|+|x-1|=0", "x=1", "ab= 1"], ["3x^{a}=0", "x=0", "a> 0"], ["bx^{a}=0", "x=0", "a> 0"], ["x^{a}x^{b}=0", "x=0", "a> 0,b> 0"], ["(x-b)^{x}=0", "x=b", "b> 0"]]) test(linea, () => { igual(escritas(linea), sol); igual(tarjeta(linea).condiciones.join(), cond); });
  test("cos(x)cos(|x|)=1 cuenta también el cero", () => assert(/(^|\| )x=0 /.test(`${escritas(S`\cos(x)\cos(|x|)=1`)} `), "falta x=0"));
  test("tan(x+a)=tan(x+b) vale para cualquier vuelta", () => assert(escritas(S`\tan(x+a)=\tan(x+b)`).includes(S`a-b=k\pi`), escritas(S`\tan(x+a)=\tan(x+b)`)));
});

describe("Ecuaciones con letras: potencias nulas y ondas iguales", () => {
  tabla([
    [S`\cos(ax)=\cos(3x), a>0`, S`x=\frac{2k\pi}{3-a} {a\ne 3} | x=\frac{2k\pi}{a+3} | x\in\mathbb{R} {a= 3}`], [S`\cos(\sqrt{a}x)=\cos(x)`, S`x=\frac{2k\pi}{\sqrt{a}-1} {a\ne 1} | x=\frac{2k\pi}{\sqrt{a}+1} | x\in\mathbb{R} {a= 1}`],
    [S`2\sin(x+a)=3\sin(x+a)`, S`x=-a+k\pi`], ["(ax-b)^{n}=0", S`x=\frac{b}{a}`], [S`(\cos x)^{n}=0`, S`x=\frac{\pi}{2}+k\pi`], [S`(\sin x)^{n}(x-1)=0`, S`x=1 | x=k\pi {n> 0}`],
    ["x^{a}=x", S`x=0 {a> 0} | x=1 {a\ne 1}`], [S`x^{a}=\sqrt{x}`, S`x=0 {a> 0} | x=1 {a\ne \frac{1}{2}}`], ["(x-1)^{a}=x-1", S`x=1 {a> 0} | x=2 {a\ne 1}`],
    ["x^{n}=2x", S`x=2^{\frac{1}{n-1}} {x> 0,n\ne 1} | x=0 {n> 0}`], ["(2x)^{a}=x", S`x=\frac{1}{2\cdot 2^{\frac{1}{a-1}}} {a\ne 1} | x=0 {a> 0}`],
    ["|x-a|+|x|=a", S`x\in \left[0,\ a\right] {a\ge 0}`], ["(|x|-b)^{a}=0", "x=b | x=-b"], ["(x^{a})^{b}=0", "x=0"], ["|x-1|=ax", S`x=\frac{1}{1-a} {0\le a< 1} | x=\frac{1}{a+1} {a< -1\ \lor\ a\ge 0}`],
    [S`\sin^2(ax)+b^2=0`, S`x=\frac{k\pi}{a}`], [S`\sin^4(x-a)=0`, S`x=a+k\pi`], [S`\sin(\frac{x}{a})=\sin(\frac{x}{b})`, S`x=\frac{2k\pi ab}{a-b} {a\ne b} | x=\frac{\pi ab}{a+b}-\frac{2k\pi ab}{a+b} {a\ne -b} | x\in\mathbb{R} {a= b}`],
    ["|x|+|x-a|=b", S`x=\frac{a+b}{2} {a\ge -b,a\le b} | x=\frac{a-b}{2} {a\le b,a\ge -b} | x\in \left[-b,\ 0\right] {a=-b,b\ge 0} | x\in \left[0,\ b\right] {a=b,b\ge 0}`],
  ]);
});

describe("La cuenta escrita y su resultado", () => {
  for (const [linea, escrita, sale] of [["2+3", "2+3", "5"], ["2*3", S`2\cdot 3`, "6"], [S`\frac{4}{6}`, S`\frac{4}{6}`, S`\frac{2}{3}`], [S`6/\frac{2}{3}`, S`6/\frac{2}{3}`, "9"], [S`2x\cdot 3x`, S`2x\cdot 3x`, "6x^{2}"], [S`x\cdot x`, "xx", "x^{2}"]])
    test(linea, () => { const t = tarjeta(linea); igual(t.escrita, escrita); igual(t.resultado, sale); igual(t.notas.join(), ""); });
});

describe("Dividir entre una fracción", () => {
  for (const [linea, sale] of [[S`x\cdot 6/\frac{2}{3}`, "9x"], [S`\frac{a}{b}/\frac{c}{d}`, S`\frac{ad}{bc}`], [S`x/\dfrac{1}{2}`, "2x"], [S`x\div\frac{1}{2}`, "2x"], [S`\frac{\frac{x}{4}}{\frac{\pi}{-3}}`, S`-\frac{3x}{4\pi}`]]) test(linea, () => igual(tarjeta(linea).resultado, sale));
  test("2/(x/3)=1 y (2/3)²x=1", () => { igual(escritas(S`2/\frac{x}{3}=1`), "x=6"); igual(escritas(S`\frac{2}{3}^2x=1`), S`x=\frac{9}{4}`); });
  test("lo que se vuelve a escribir vale lo mismo", () => assert(!/\{4-/.test(tarjeta(S`\frac{\frac{x}{4}}{\frac{\pi}{-3}}`).escrita), tarjeta(S`\frac{\frac{x}{4}}{\frac{\pi}{-3}}`).escrita));
});

describe("Ecuaciones: ondas que tienen que estar a la vez en su extremo", () => {
  tabla([
    [S`\cos(x)\cos(x^3)=1`, "x=0"], [S`\cos(x)\cos(x^3)=1, 0<x<3`, ""], [S`|\sin x|+|\sin(x^2)|=0`, "x=0"], [S`\cos(x)+\cos(x^3)=2`, "x=0"], [S`\sin x\sin(x^2)=1`, ""],
    [S`\cos x\cos 2x=1`, S`x=2k\pi`], [S`|\sin x|+|\sin 2x|=0`, S`x=k\pi`],
  ]);
  test("cos(x)cos(x³)=1/2 no rompe la tarjeta", () => assert(tarjeta(S`\cos(x)\cos(x^3)=\frac{1}{2}`).notas.includes("ventana"), "falta el aviso"));
  test("|sen x|+|cos x|=0 descarta porque no cumple, no por el intervalo", () => igual([...new Set(tarjeta(S`|\sin x|+|\cos x|=0`).descartadas.map((d) => d.motivo))].join(), "noCumple"));
});

describe("Ecuaciones: productos de ondas y ángulos muy rápidos", () => {
  tabla([
    [S`\sin x\sin(x^3)=0`, S`x=k\pi | x=\sqrt[3]{k\pi} {k\ne 0}`], [S`\sin x\sin(x^2)=0`, S`x=k\pi | x=\sqrt{k\pi} {k\ge 1} | x=-\sqrt{k\pi} {k\ge 1}`],
    [S`\cos x\sin(x^2)=0`, S`x=\frac{\pi}{2}+k\pi | x=\sqrt{k\pi} {k\ge 0} | x=-\sqrt{k\pi} {k\ge 1}`],
  ]);
  test("sen(x³)+sen x=1 dice hasta dónde ha mirado", () => assert(tarjeta(S`\sin(x^3)+\sin x=1`).notas.includes("ventana"), "falta el aviso"));
});

describe("La tarjeta de una ecuación dice todo lo que hace falta", () => {
  test("las soluciones complejas van reducidas", () => {
    igual(tarjeta("2x^2+2x+3=0").complejas.join(), S`x=\frac{-1\pm \sqrt{5}\,i}{2}`);
    igual(tarjeta("3x^2+6x+7=0").complejas.join(), S`x=\frac{-3\pm 2\sqrt{3}\,i}{3}`);
    igual(tarjeta("x^3=8").complejas.join(), S`x=-1\pm \sqrt{3}\,i`);
    igual(tarjeta("x^2-2x+5=0").complejas.join(), S`x=1\pm 2i`);
  });
  test("avisa de las complejas que no enseña, y solo entonces", () => {
    for (const l of ["x^8-1=0", "x^4+1=0", "x^3=2"]) assert(tarjeta(l).notas.includes("masComplejas"), l);
    for (const l of ["x^3=8", "x^2+1=0", "x^3-3x+1=0", "x^4-10x^2+1=0"]) assert(!tarjeta(l).notas.includes("masComplejas"), l);
  });
  test("los pasos terminan con lo que se descarta y por qué", () => {
    igual(tarjeta(S`\sqrt{x+2}=x`).pasos.filter((p) => p.regla === "descartar").map((p) => p.tex).join(), S`x=-1:\quad 1\ne -1`);
    igual(tarjeta("x^2=4").pasos.filter((p) => p.regla === "descartar").length, 0);
  });
  test("se admite pedir x≠2 y compararse con otra letra", () => {
    for (const l of [S`x^2=4, x\ne2`, S`x^2=4, x\neq 2`, "x^2=4, x!=2", "x^2=4, x≠2"]) igual(escritas(l), "x=-2");
    igual(escritas("x^2=4, x>a"), S`x=-2 {a< -2} | x=2 {a< 2}`);
    igual(escritas(S`\sin x=0, x\ne 0`), S`x=k\pi {k\ne 0}`);
  });
  test("potencias de base 0 y exponente con letra", () => {
    igual(tarjeta("0^x=0").condiciones.join(), "x> 0"); igual(tarjeta("0^x=0").notas.join(), "todas"); igual(tarjeta("0^x=1").notas.join(), "ninguna");
    igual(tarjeta("x^n=2").condiciones.join(), S`x> 0,n\ne 0`);
  });
});
