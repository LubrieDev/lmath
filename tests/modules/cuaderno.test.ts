import { assert, describe, igual, test } from "../runner";
import { evaluar } from "../../src/expresiones/evaluar";
import { leer } from "../../src/expresiones/arbol";
import { ACCIONES, PALABRAS, cambiarFila, conAccion, esFalla, leerLinea, renglones } from "../../src/cuaderno/lineas";
import type { Tarjeta } from "../../src/cuaderno/contratos";
import { calcularLinea, esImplicita } from "../../src/cuaderno/tarjeta";
import { calcularCASHost } from "../../src/host/cas/calcular";
import { validarResultadoCASHost } from "../../src/host/cas/contrato";

const S = String.raw;
const junto = (s: string): string => s.replace(/\\left|\\right|\\[,;]|[{}\s]/g, "");
const tarjeta = (linea: string): Tarjeta => { const r = calcularLinea(linea); if (!("tarjeta" in r)) throw new Error(`${linea} → ${JSON.stringify(r.falla)}`); return r.tarjeta; };
const falla = (linea: string): string => { const r = calcularLinea(linea); return "falla" in r ? `${r.falla.tipo}${"palabra" in r.falla ? ` ${r.falla.palabra}` : ""}` : "ninguna"; };

const EXPRESIONES: readonly (readonly [string, string])[] = [
  [S`(x^2-9)/(x+3)`, "x-3"],
  [S`factor: 6x^2+11x-10`, "(3x-2)(2x+5)"],
  [S`factor: x^4-16`, "(x-2)(x+2)(x^2+4)"],
  [S`factor: x^3+x^2-x-1`, "(x-1)(x+1)^2"],
  [S`factor complex: x^2+1`, "(x-i)(x+i)"],
  [S`factor real: x^2-2`, S`(x-\sqrt2)(x+\sqrt2)`],
  [S`square: x^2+6x+5`, "(x+3)^2-4"],
  [S`apart: \frac{3x+5}{x^2-1}`, S`\frac4x-1-\frac1x+1`],
  [S`expand: (x+2)^2`, "x^2+4x+4"],
];
const ECUACIONES: readonly (readonly [string, string, string])[] = [
  ["x^3=2", S`x=\sqrt[3]2`, ""],
  [S`\sqrt{x+3}=x-3`, "x=6", "x=1"],
  [S`\ln x+\ln(x-3)=2\ln 2`, "x=4", "x=-1"],
  [S`(x^2-1)/(x-1)=2`, "", "x=1"],
  [S`|x-1|=2x`, S`x=\frac13`, "x=-1"],
  [S`e^{2x}-3e^x+2=0`, S`x=0|x=\ln2`, ""],
  [S`\sin x=\frac12, 0 \le x < 2\pi`, S`x=\frac\pi6|x=\frac5\pi6`, ""],
  [S`1/f=1/a+1/b`, "", ""],
  [S`solve b: 1/f=1/a+1/b`, S`b=\fracafa-f`, ""],
  [S`solve t: A=P(1+r)^t`, "", ""],
];

const TABLAS: readonly string[] = [
  S`(x^2-5x+6)/(x^2-4)`,
  S`(x^3-8)/(x-2)`,
  S`(1/x-1/y)/(x-y)`,
  S`2x/(4x^2)`,
  S`\frac{1}{1+\sqrt{2}}`,
  S`\frac{1}{\sqrt{3}-\sqrt{2}}`,
  S`\sqrt{5+2\sqrt{6}}`,
  S`\frac{x-1}{\sqrt{x}-1}`,
  S`x^{1/2}x^{3/2}`,
  S`e^{2\ln x}`,
  S`\ln x+\ln 2`,
  S`1-\sin^2 x`,
  S`\cos^4 x-\sin^4 x`,
  S`\frac{\sin 2x}{\cos x}`,
  S`\tan x\cot x`,
  S`\frac{1}{1-\sin x}+\frac{1}{1+\sin x}`,
  S`\frac{n!}{(n-1)!}`,
  S`x^3=2`,
  S`2^x=10`,
  S`\ln x+\ln(x-3)=2\ln 2`,
  S`\frac{x^2-1}{x-1}=2`,
  S`|x-1|=2x`,
  S`e^{2x}-3e^x+2=0`,
  S`2\cos^2 x-\cos x-1=0`,
  S`x^2+x+1=0`,
  S`x^5-x-1=0`,
  S`xe^x=1`,
  S`solve b: 1/f=1/a+1/b`,
  S`solve r: V=\frac{\pi r^2h}{3}`,
  S`solve t: s=vt+\frac{at^2}{2}`,
  S`solve t: A=P(1+r)^t`,
  S`solve y: e^{2y}-3e^y=x`,
  S`solve y: \log_2 y-\log_2(y-1)=x`,
];

describe("_algebra · leer la línea", () => {
  test("la palabra clave, la letra y las restricciones se separan de la fórmula", () => {
    igual(JSON.stringify(leerLinea(S`solve \theta: \sin\theta=1, 0 \le \theta < 2\pi`)), JSON.stringify({ accion: "resolver", letra: S`\theta`, tex: S`\sin\theta=1`, restricciones: [S`0 \le \theta < 2\pi`] }));
    igual(JSON.stringify(leerLinea("Factor Real: x^2-2")), JSON.stringify({ accion: "factorizarReales", letra: null, tex: "x^2-2", restricciones: [] }));
    igual(renglones("% nota\n\n x+1 \nx=2").map((r) => `${r.fila}:${r.texto}`).join("|"), "2:x+1|3:x=2");
  });
  test("lo que no se entiende se dice, y no se calcula otra cosa en su lugar", () => {
    igual(falla("facto: x"), "desconocida facto");
    igual(falla("factor:"), "sinExpresion");
    igual(falla("solve q: x=2"), "letra q");
    igual(falla(S`apart z: \frac{1}{x^2-1}`), "letra z");
    igual(falla("x>3"), "desigualdad");
    igual(falla("x=y=2"), "variasIgualdades");
    igual(falla("prove: x"), "pideIgualdad");
    igual(falla("factor: x=2"), "pideExpresion");
    igual(falla("x^2=4, x>"), "restriccion x>");
    igual(falla("x^2=4, y>2"), "restriccion y>2");
    igual(falla("x^2-1, x>0"), "restriccion x>0");
    for (const mala of ["x^2+", S`\foo x`, S`x\text{ cm}`, "x+)"]) igual(falla(mala), "ilegible", mala);
  });
});

describe("_algebra · tarjetas", () => {
  test("las tablas del plan escritas como líneas", () => {
    for (const [linea, sale] of EXPRESIONES) igual(junto(tarjeta(linea).resultado ?? ""), sale, linea);
    for (const [linea, sale, tachada] of ECUACIONES) {
      const t = tarjeta(linea);
      if (sale || tachada) igual(t.soluciones.map((s) => junto(s.tex)).join("|"), sale, linea);
      else assert(t.soluciones.length > 0, linea);
      if (tachada) igual(t.descartadas.map((d) => junto(d.tex)).join("|"), tachada, `${linea} (tachadas)`);
    }
  });
  test("cada situación sin lista tiene su respuesta", () => {
    igual(tarjeta("x+1=x+1").notas.join(), "todosLosNumeros");
    igual(tarjeta(S`\frac{x}{x}=1`).notas.join(), "todas");
    igual(tarjeta("x=x+1").notas.join(), "ninguna");
    igual(tarjeta("x^2=4, x>5").notas.join(), "ningunaPedida");
    igual(tarjeta(S`\log_2 x=1, x>0`).condiciones.length, 1);
    igual(tarjeta("x^2=4, 0<=x").condiciones.join(), S`0\le x`);
    igual(tarjeta(S`\sqrt{-1-x^2}`).notas.join(), "vacia");
    igual(tarjeta("x+1").notas.join(), "igual");
    igual(tarjeta("factor: x^2+1").notas.join(), "irreducible");
    igual(tarjeta("x^5-x-1=0").notas.join(), "sinRadicales,masComplejas");
    igual(tarjeta(S`x e^x=1`).soluciones[0].tex, S`x\approx 0.567143`);
    igual(tarjeta(S`prove: \sin 2x=2\sin x`).ejemplo?.prueba, S`0\ne 2`);
    igual(tarjeta(S`prove: \frac{1-\cos 2x}{\sin 2x}=\tan x`).notas[0], "demostrada");
  });
  test("una fórmula con su letra ya sola despeja otra", () => {
    const t = tarjeta(S`V=\frac{\pi r^2 h}{3}`);
    igual(t.letra, "h");
    igual(t.letras.map((l) => l.nombre).join(""), "hrV");
  });
  test("la respuesta cruza entre hilos entera, y una alterada se rechaza", () => {
    for (const source of [...EXPRESIONES.map(([l]) => l), ...ECUACIONES.map(([l]) => l), "facto: x", S`prove: \sin 2x=2\sin x`]) {
      const trabajo = { tipo: "cuaderno-panel", source } as const, r = calcularCASHost(trabajo), copia = structuredClone(r);
      assert(validarResultadoCASHost(copia, trabajo), source);
      igual(JSON.stringify(copia), JSON.stringify(r), source);
      assert(!validarResultadoCASHost({ ...copia, vista: { tarjeta: { escrita: "x" } } }, trabajo), source);
    }
  });
  test("si no hay ninguna solución que enseñar, no se dice que puede haber más", () => {
    const c = calcularLinea("solve x: y = x^3 - 3x");
    igual("tarjeta" in c ? c.tarjeta.notas.join(" ") : "falla", "noSe");
  });
});

describe("_algebra · los botones", () => {
  test("cada botón deja una línea que se lee igual, con la acción pedida", () => {
    for (const linea of [...EXPRESIONES.map(([l]) => l), ...ECUACIONES.map(([l]) => l), ...TABLAS, "  factor: x^2-1", S`Solve T: T^2=4`]) {
      const t = tarjeta(linea), cambios = [...t.otras.map((a) => [a, null] as const), ...(t.clase === "ecuacion" ? t.letras.map((l) => ["resolver", l] as const) : [["simplificar", null] as const])];
      for (const [a, l] of cambios) {
        const nueva = conAccion(linea, a, l?.tex ?? null, esImplicita(t, a, l?.nombre ?? null)), u = tarjeta(nueva);
        igual(u.escrita, t.escrita, nueva);
        igual(u.accion, a, nueva);
        if (l) igual(u.letra, l.nombre, nueva);
      }
    }
  });
  test("ningún botón repite el resultado de otro", () => {
    for (const [linea] of EXPRESIONES) {
      const t = tarjeta(linea), salen = t.otras.map((a) => tarjeta(conAccion(linea, a, null, false)).resultado);
      igual(new Set([t.resultado, ...salen]).size, salen.length + 1, linea);
    }
  });
  test("lo que se ofrece vale lo mismo que lo escrito", () => {
    for (const linea of [S`\sin 2x\cos x`, S`\frac{1}{x-1}+\frac{2}{x+1}`, S`(x+2)^3`, "x^2+6x+5"]) {
      const t = tarjeta(linea), antes = leer(t.escrita).e;
      assert(t.otras.length > 0, linea);
      for (const a of t.otras) {
        const r = leer(tarjeta(conAccion(linea, a, null, false)).resultado!).e;
        for (const x of [-2.37, 0.413, 1.79]) assert(Math.abs(evaluar(r, { x }) - evaluar(antes, { x })) < 1e-9 * Math.max(1, Math.abs(evaluar(antes, { x }))), `${linea} · ${a}`);
      }
    }
  });
  test("la línea conserva su sangría, sus restricciones y el resto del bloque", () => {
    igual(conAccion("  factor: x^2-1", "desarrollar", null, false), "  expand: x^2-1");
    igual(conAccion("factor: x^2-1", "simplificar", null, true), "x^2-1");
    igual(conAccion("x^2=4, x>0", "resolver", "x", false), "solve x: x^2=4, x>0");
    igual(cambiarFila("a\r\nb\r\nc", 1, "z"), "a\r\nz\r\nc");
  });
  test("todas las palabras clave se leen", () => {
    for (const a of ACCIONES) { const l = leerLinea(`${PALABRAS[a]}: x`); assert(!esFalla(l) && l.accion === a, a); }
  });
});
