// ─────────────────────────────────────────────
// tests · Resolver ecuaciones y despejar letras
// ─────────────────────────────────────────────

import { describe, test, assert, igual as eq } from "../runner";
import { resolver, type Resuelta } from "../../src/expresiones/ecuacion";
import { evaluar } from "../../src/expresiones/evaluar";
import { noResoluble } from "../../src/expresiones/resoluble";
import { pasoLatex } from "../../src/expresiones/pasosEcuacion";

const ok = (cumple: boolean, aviso = "no se cumple"): void => assert(cumple, aviso);
const textos = (r: Resuelta): string[] => r.soluciones.map((s) => s.tex);
/** Los valores de una lista, con unas vueltas de cada familia, dentro de `[−r, r]`. */
const valores = (r: Resuelta, radio = 12): number[] => r.soluciones.flatMap((s) => (s.periodo ? Array.from({ length: 81 }, (_, k) => s.n + (k - 40) * evaluar(s.periodo!)) : [s.n])).filter((x) => Math.abs(x) <= radio).sort((a, b) => a - b);
const lanza = (f: () => unknown): boolean => { try { f(); return false; } catch { return true; } };

describe("Ecuaciones: la tabla, en forma exacta", () => {
  const TABLA: [string, string[], number[]][] = [
    ["x^3=2", ["\\sqrt[3]{2}"], [Math.cbrt(2)]],
    ["2^x=10", ["\\log_{2} 10"], [Math.log2(10)]],
    ["\\sqrt{x+3}=x-3", ["6"], [6]],
    ["\\ln x+\\ln(x-3)=2\\ln 2", ["4"], [4]],
    ["|x-1|=2x", ["\\frac{1}{3}"], [1 / 3]],
    ["e^{2x}-3e^x+2=0", ["0", "\\ln 2"], [0, Math.LN2]],
    ["\\sqrt{x+7}-\\sqrt{x}=1", ["9"], [9]],
    ["2^x=3^{x-1}", ["\\log_{\\frac{3}{2}} 3"], [Math.log(3) / Math.log(1.5)]],
    ["x^{2/3}=4", ["-8", "8"], [-8, 8]],
    ["|x-3|=|2x+1|", ["-4", "\\frac{2}{3}"], [-4, 2 / 3]],
    ["\\log_x 8=3", ["2"], [2]],
  ];
  for (const [tex, esperado, ns] of TABLA) test(tex, () => { const r = resolver(tex); eq(textos(r).join("|"), esperado.join("|")); ok(r.soluciones.every((s, i) => Math.abs(s.n - ns[i]) < 1e-9)); });
  const PERIODICAS: [string, string[], number[]][] = [
    ["\\sin x=\\frac12", ["\\frac{\\pi}{6}+2k\\pi", "\\frac{5\\pi}{6}+2k\\pi"], [Math.PI / 6, (5 * Math.PI) / 6]],
    ["2\\cos^2x-\\cos x-1=0", ["\\frac{2k\\pi}{3}"], [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3]],
    ["\\cos(3x)=\\sin(x)", ["\\frac{\\pi}{8}+\\frac{k\\pi}{2}", "\\frac{3\\pi}{4}+k\\pi"], [Math.PI / 8, (5 * Math.PI) / 8, (3 * Math.PI) / 4, (9 * Math.PI) / 8, (13 * Math.PI) / 8, (7 * Math.PI) / 4]],
  ];
  for (const [tex, esperado, ns] of PERIODICAS) test(tex, () => {
    const r = resolver(tex), vuelta = valores(r).filter((x) => x > -1e-9 && x < 2 * Math.PI - 1e-9);
    eq(textos(r).join("|"), esperado.join("|")); eq(vuelta.length, ns.length); ok(vuelta.every((x, i) => Math.abs(x - ns[i]) < 1e-9));
  });
});

describe("Ecuaciones: lo que no es una lista de soluciones", () => {
  test("(x²−1)/(x−1)=2 no tiene: el 1 está excluido", () => { const r = resolver("\\frac{x^2-1}{x-1}=2"); eq(r.estado, "ninguna"); eq(r.descartadas.map((d) => `${d.tex} ${d.motivo}`).join(), "1 noExiste"); });
  test("x/(x−1)=1/(x−1) enseña el 1 que se cuela al multiplicar", () => { const r = resolver("\\frac{x}{x-1}=\\frac{1}{x-1}"); eq(r.estado, "ninguna"); eq(r.descartadas.map((d) => d.tex).join(), "1"); });
  test("√(x+3)=x−3 descarta el 1 con la comprobación", () => { const [d] = resolver("\\sqrt{x+3}=x-3").descartadas; eq(`${d.tex} ${d.motivo} ${d.izquierda} ${d.derecha}`, "1 noCumple 2 -2"); });
  test("un logaritmo de un negativo no existe", () => eq(resolver("\\ln x+\\ln(x-3)=2\\ln 2").descartadas.map((d) => `${d.tex} ${d.motivo}`).join(), "-1 noExiste"));
  test("x=x: todos; x+1=x: ninguno; x/x=1: todos menos el 0", () => { eq(resolver("x=x").estado, "todas"); eq(resolver("x+1=x").estado, "ninguna"); const r = resolver("\\frac{x}{x}=1"); eq(r.estado, "todas"); eq(r.condiciones.join(), "x\\ne 0"); });
  test("√(x−3)+√(1−x)=0 no existe en ningún número", () => eq(resolver("\\sqrt{x-3}+\\sqrt{1-x}=0").estado, "vacia"));
  test("x²+x+1=0: ninguna real y dos complejas", () => { const r = resolver("x^2+x+1=0"); eq(r.estado, "ninguna"); eq(r.complejas.join(), "\\frac{-1\\pm \\sqrt{3}\\,i}{2}"); });
  test("x²−4x+13=0 y x²+4=0", () => { eq(resolver("x^2-4x+13=0").complejas.join(), "2\\pm 3i"); eq(resolver("x^2+4=0").complejas.join(), "\\pm 2i"); });
  test("lo mal escrito se rechaza", () => { for (const t of ["x=", "x+1", "x=1=2", "=3"]) ok(lanza(() => resolver(t)), t); });
});

describe("Ecuaciones: sin forma exacta, con ≈ y el porqué", () => {
  const CASOS: [string, number[], string][] = [["x^5-x-1=0", [1.1673039782614187], "sinRadicales,masComplejas"], ["xe^x=1", [0.5671432904097838], "sinFormaExacta"], ["\\cos x=x", [0.7390851332151607], "sinFormaExacta"], ["x^3-3x+1=0", [2, 4, 8].map((k) => 2 * Math.cos((k * Math.PI) / 9)).sort((a, b) => a - b), "formulaLarga"]];
  for (const [tex, ns, nota] of CASOS) test(tex, () => { const r = resolver(tex); eq(r.soluciones.length, ns.length); ok(r.soluciones.every((s, i) => Math.abs(s.n - ns[i]) < 1e-9 && s.tex.startsWith("{\\approx}"))); eq(r.notas.join(), nota); });
  test("una familia aproximada conserva su primer valor", () => { const r = resolver("\\cos(3x)=\\frac12\\sin x"); ok(r.soluciones.length === 3 && r.soluciones.every((s) => /^\{\\approx\}\d\.\d+\+k\\pi$/.test(s.tex)), textos(r).join()); });
  test("x sin x=1 dice dónde se ha buscado", () => { const r = resolver("x\\sin x=1"); eq(r.notas.join(), "sinFormaExacta,ventana"); eq(r.ventana?.join(), "-50,50"); eq(r.soluciones.length, 32); });
  test("x²=2^x mezcla exactas y aproximada", () => eq(textos(resolver("x^2=2^x")).join(), "{\\approx}-0.766665,2,4"));
  test("una raíz triple disfrazada no se repite", () => { eq(textos(resolver("\\sin x=x")).join(), "0"); eq(textos(resolver("e^x=x+1")).join(), "0"); eq(resolver("e^{-x}=0").estado, "ninguna"); });
  // x⁵−2 y x⁷−2 se resuelven con radicales; el grupo de x⁵−5x+12 es diédrico, también resoluble.
  test("no llama irresoluble a lo que sí se resuelve", () => { ok(!noResoluble([-2n, 0n, 0n, 0n, 0n, 1n])); ok(!noResoluble([-2n, 0n, 0n, 0n, 0n, 0n, 0n, 1n])); ok(!noResoluble([12n, -5n, 0n, 0n, 0n, 1n])); ok(!noResoluble([1n, 1n, 1n])); });
  test("x⁵−4x+2 y x⁷−x−1 son irresolubles", () => { ok(noResoluble([2n, -4n, 0n, 0n, 0n, 1n])); ok(noResoluble([-1n, -1n, 0n, 0n, 0n, 0n, 0n, 1n])); });
});

describe("Ecuaciones: con un intervalo", () => {
  const en = (t: string, ...rs: string[]): string => textos(resolver(t, { restricciones: rs })).join("|");
  test("sin 2x=cos x en 0≤x<2π", () => eq(en("\\sin 2x=\\cos x", "0\\le x<2\\pi"), "\\frac{\\pi}{6}|\\frac{\\pi}{2}|\\frac{5\\pi}{6}|\\frac{3\\pi}{2}"));
  test("los extremos cuentan según el signo", () => { eq(en("\\sin x=0", "0\\le x<2\\pi"), "0|\\pi"); eq(en("\\sin x=0", "0<x\\le 2\\pi"), "\\pi|2\\pi"); });
  test("x²=9 con x>0", () => { const r = resolver("x^2=9", { restricciones: ["x>0"] }); eq(textos(r).join(), "3"); eq(r.descartadas.map((d) => `${d.tex} ${d.motivo}`).join(), "-3 fuera"); });
  test("√x·sin x=0 deja las vueltas no negativas", () => { const [s] = resolver("\\sqrt{x}\\sin x=0").soluciones; eq(s.tex, "k\\pi"); eq(s.condiciones.join(), "k\\ge 0"); });
  test("sin 3x·cot x=0 quita las que no existen", () => eq(en("\\sin 3x\\cot x=0"), "\\frac{\\pi}{3}+k\\pi|\\frac{\\pi}{2}+k\\pi|\\frac{2\\pi}{3}+k\\pi"));
});

describe("Despejar una letra, con sus condiciones", () => {
  const CASOS: [string, string, string][] = [
    ["\\frac1f=\\frac1a+\\frac1b", "b", "\\frac{af}{a-f} {} [a\\ne 0,f\\ne 0,a\\ne f]"],
    ["V=\\frac{\\pi r^2h}{3}", "r", "\\sqrt{\\frac{3V}{\\pi h}} {} | -\\sqrt{\\frac{3V}{\\pi h}} {} [h\\ne 0,\\frac{V}{h}\\ge 0]"],
    ["A=P(1+r)^t", "t", "\\frac{\\ln{\\frac{A}{P}}}{\\ln\\left(r+1\\right)} {} [P\\ne 0,r> -1,r\\ne 0,\\frac{A}{P}> 0]"],
    ["e^{2y}-3e^y=x", "y", "\\ln{\\frac{\\sqrt{4x+9}+3}{2}} {x\\ge -\\frac{9}{4}} | \\ln{\\frac{3-\\sqrt{4x+9}}{2}} {-\\frac{9}{4}\\le x< 0} []"],
    ["\\log_2y-\\log_2(y-1)=x", "y", "\\frac{2^{x}}{2^{x}-1} {} [x> 0]"],
    ["ax=b", "x", "\\frac{b}{a} {} [a\\ne 0]"],
    ["\\sqrt{x}=a", "x", "a^{2} {} [a\\ge 0]"],
    ["T=2\\pi\\sqrt{\\frac{L}{g}}", "L", "\\frac{T^{2}g}{4\\pi^{2}} {} [g\\ne 0,T\\ge 0]"],
    ["C=\\frac59(F-32)", "F", "\\frac{9C}{5}+32 {} []"],
  ];
  for (const [tex, letra, esperado] of CASOS) test(`${tex}, ${letra}`, () => { const r = resolver(tex, { letra }); eq(`${r.soluciones.map((s) => `${s.tex} {${s.condiciones.join()}}`).join(" | ")} [${r.condiciones.join()}]`, esperado); });
  // Se perdía: al no poder comprobar la solución con letras, se daba por falsa.
  test("log₂x+log₂(x+a)=b tiene una, en cualquier a", () => {
    const r = resolver("\\log_2 x+\\log_2(x+a)=b", { letra: "x" });
    for (const en of [{ a: 1.522, b: -1.941 }, { a: -2.3, b: 1.7 }]) { const x = (-en.a + Math.sqrt(en.a ** 2 + 4 * 2 ** en.b)) / 2; ok(r.soluciones.some((s) => Math.abs(evaluar(s.v!, en) - x) < 1e-9), JSON.stringify(en)); }
  });
  test("con r>0 solo queda la raíz positiva", () => { const r = resolver("V=\\frac{\\pi r^2h}{3}", { letra: "r", restricciones: ["r>0"] }); eq(textos(r).join(), "\\sqrt{\\frac{3V}{\\pi h}}"); eq(r.descartadas[0]?.motivo, "fuera"); });
  test("s=vt+at²/2 da las dos ramas y cumplen", () => {
    const r = resolver("s=vt+\\frac{at^2}{2}", { letra: "t" }), en = { s: 3.7, v: -1.3, a: 2.9 }, D = Math.sqrt(en.v ** 2 + 2 * en.a * en.s);
    const ts = r.soluciones.map((x) => evaluar(x.v!, en)).sort((p, q) => p - q);
    ok(Math.abs(ts[0] - (-en.v - D) / en.a) < 1e-12 && Math.abs(ts[1] - (-en.v + D) / en.a) < 1e-12); ok(r.condiciones.includes("a\\ne 0"));
  });
});

describe("Ecuaciones: los renglones", () => {
  const renglones = (t: string, letra?: string): string[] => resolver(t, { letra }).pasos.map((p) => `${p.regla}: ${pasoLatex(p)}`);
  test("√(x+3)=x−3", () => eq(renglones("\\sqrt{x+3}=x-3").join(" // "), "elevarPotencia: x+3=\\left(x-3\\right)^{2} // pasarTodo: x^{2}-7x+6=0 // factores: \\left(x-1\\right)\\left(x-6\\right)=0 // productoNulo: x-1=0\\;\\lor\\;x-6=0 // pasarSumando: x=1\\;\\lor\\;x=6"));
  test("la fórmula pone entre paréntesis lo que eleva", () => ok(renglones("s=vt+\\frac{at^2}{2}", "t").some((s) => s.includes("\\sqrt{\\left(2v\\right)^{2}-4\\cdot a\\cdot \\left(-2s\\right)}"))));
  test("ningún renglón se repite", () => { for (const t of ["x^2+4=0", "|x|=-1", "xe^x=1", "\\cos x=x"]) { const r = renglones(t); eq(new Set(r).size, r.length, t); } });
});

describe("Ecuaciones al azar, contra un barrido hecho con Math", () => {
  type F = { t: string; f: (x: number) => number };
  let s = 20261224;
  const az = (): number => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; }, en = (a: number, b: number): number => a + Math.floor(az() * (b - a + 1)), nz = (a: number, b: number): number => en(a, b) || 1;
  const L = (a = nz(-3, 3), b = en(-6, 6)): F => ({ t: `${a}x+${b}`.replace("+-", "-"), f: (x) => a * x + b }), N = (): F => { const k = en(-4, 6); return { t: `${k}`, f: () => k }; };
  const w = (t: string, g: (y: number) => number, a: F): F => ({ t: t.replace("#", a.t), f: (x) => g(a.f(x)) }), k = (c: number, a: F): F => ({ t: `${c}\\cdot ${a.t}`, f: (x) => c * a.f(x) }), mas = (a: F, b: F): F => ({ t: `${a.t}+\\left(${b.t}\\right)`, f: (x) => a.f(x) + b.f(x) });
  const X = L(1, 0), Q = (): F => { const [a, b, c] = [nz(-2, 2), en(-5, 5), en(-6, 6)]; return { t: `${a}x^2+${b}x+${c}`.replace(/\+-/g, "-"), f: (x) => a * x * x + b * x + c }; };
  const TIPOS: Record<string, () => [F, F]> = {
    racionales: () => { const [a, b, c] = [L(), L(), L()]; return [{ t: `\\frac{${a.t}}{${b.t}}`, f: (x) => (b.f(x) ? a.f(x) / b.f(x) : NaN) }, c]; },
    radicales: () => [w("\\sqrt{#}", Math.sqrt, Q()), L()],
    "valor absoluto": () => [mas(w("\\left|#\\right|", Math.abs, L()), w("\\left|#\\right|", Math.abs, L())), N()],
    logaritmos: () => [mas(w("\\ln\\left(#\\right)", Math.log, L()), w("\\ln\\left(#\\right)", Math.log, L())), N()],
    exponenciales: () => [k(nz(-3, 3), w("e^{#}", Math.exp, k(2, X))), mas(k(nz(-4, 4), w("e^{#}", Math.exp, X)), N())],
    "senos y cosenos": () => [mas(k(nz(-3, 3), w("\\sin\\left(#\\right)", Math.sin, X)), k(nz(-3, 3), w("\\cos\\left(#\\right)", Math.cos, X))), N()],
    "ángulos distintos": () => [w("\\cos\\left(#\\right)", Math.cos, L(en(2, 3), 0)), w("\\sin\\left(#\\right)", Math.sin, X)],
  };
  for (const [nombre, tipo] of Object.entries(TIPOS)) test(nombre, () => {
    for (let i = 0; i < 10; i++) {
      const [a, b] = tipo(), tex = `${a.t}=${b.t}`, g = (x: number): number => a.f(x) - b.f(x), r = resolver(tex), vs = valores(r);
      if (r.estado === "todas") { ok([0.37, -1.91].every((x) => Math.abs(g(x)) < 1e-9), tex); continue; }
      for (const x of vs) { const ys = [x, x * (1 + 1e-10) + 1e-12, x * (1 - 1e-10) - 1e-12].map(g).filter(Number.isFinite); ok(ys.length > 0 && Math.min(...ys.map(Math.abs)) < 1e-4 * Math.max(1, Math.abs(b.f(x))), `${tex}: sobra ${x}`); }
      for (let j = 0, x0 = -11.99, y0 = g(x0); j < 6000; j++) {
        const x = -11.99 + (j + 1) * 0.0039983, y = g(x);
        if (y0 * y < 0 && Math.abs(y0) < 1 && Math.abs(y) < 1) ok(vs.some((v) => v >= x0 - 1e-6 && v <= x + 1e-6), `${tex}: falta una entre ${x0} y ${x}`);
        x0 = x; y0 = y;
      }
    }
  });
});

describe("Familias periódicas recortadas: se demuestra para todas las vueltas", () => {
  const S = String.raw, dice = (tex: string, ...restricciones: string[]): string => resolver(tex, { letra: "x", restricciones }).soluciones.map((s) => s.tex + (s.condiciones.length ? ` {${s.condiciones.join()}}` : "")).join(" ; ");
  const CASOS: [string, string[], string][] = [
    [S`\sin x=0`, [S`0\le x\le 1000`], S`k\pi {0\le k\le 318}`],
    [S`\frac{\sin x}{x}=0`, [], S`k\pi {k\ne 0}`],
    [S`\frac{\sin x}{x-100\pi}=0`, [], S`k\pi {k\ne 100}`],
    [S`\frac{\sin x}{x(x-\pi)}=0`, [], S`k\pi {k\notin\{0,\,1\}}`],
    [S`\sin(x)\sqrt{x^2-10000}=0`, [], S`-100 ; 100 ; k\pi {k\le -32\;\lor\;k\ge 32}`],
    [S`\frac{\sin x}{x\cos\frac{x}{2}}=0`, [], S`2k\pi {k\ne 0}`],
    [S`\sin x=0`, [S`0\le x<2\pi`], S`0 ; \pi`],
    [S`\frac{a\sin(x)}{x}=0`, [], S`k\pi {k\ne 0}`],
    [S`\frac{\sin(ax)}{x}=0`, [], S`\frac{k\pi}{a} {k\ne 0}`],
  ];
  for (const [tex, r, esperado] of CASOS) test(`${tex} ${r.join()}`, () => { eq(dice(tex, ...r), esperado); });
  test("al azar, contra la lista de ceros hecha con Math", () => {
    let s = 5555;
    const az = (n: number): number => (s = (s * 1664525 + 1013904223) % 4294967296) % n;
    const cumple = (cs: readonly string[], k: number): boolean => cs.every((c) => c.split(S`\;\lor\;`).some((o) => {
      const no = /^k\\notin\\\{(.*)\\\}$/.exec(o), entre = /^(-?\d+)\\le k\\le (-?\d+)$/.exec(o), uno = /^k(\\ne|\\le|\\ge|=) ?(-?\d+)$/.exec(o);
      if (no) return !no[1].split(S`,\,`).map(Number).includes(k);
      if (entre) return k >= +entre[1] && k <= +entre[2];
      if (!uno) throw new Error(`condición ${o}`);
      return uno[1] === "\\ne" ? k !== +uno[2] : uno[1] === "=" ? k === +uno[2] : uno[1] === "\\le" ? k <= +uno[2] : k >= +uno[2];
    }));
    const BASES: [string, (i: number) => number][] = [[S`\sin(x)`, (i) => i * Math.PI], [S`\cos(x)`, (i) => Math.PI / 2 + i * Math.PI], [S`\sin(2x)`, (i) => i * Math.PI / 2], [S`(2\sin(x)-1)`, (i) => (i % 2 ? 5 : 1) * Math.PI / 6 + 2 * Math.PI * Math.floor(i / 2)]];
    const EXTRA: (() => [string, (x: number) => boolean, number[]])[] = [
      () => { const n = az(9) - 4; return [S`\frac{1}{x-(${n})\pi}`, (x) => Math.abs(x - n * Math.PI) > 1e-6, []]; },
      () => { const n = az(700) - 350; return [S`\sqrt{x-(${n})}`, (x) => x > n - 1e-9, [n]]; },
      () => { const n = az(300) + 1; return [S`\sqrt{${n * n}-x^2}`, (x) => Math.abs(x) <= n, [n, -n]]; },
      () => { const n = az(60) + 1; return [S`\sqrt{x^2-${n * n}}`, (x) => Math.abs(x) >= n, [n, -n]]; },
      () => [S`\frac{1}{\cos\frac{x}{2}}`, (x) => Math.abs(Math.cos(x / 2)) > 1e-7, []],
    ];
    const lista = (xs: number[]): string => [...new Set(xs.filter((x) => Math.abs(x) < 400).map((x) => (x + 0).toFixed(5).replace(/^-(0\.0+)$/, "$1")))].sort().join();
    for (let q = 0; q < 40; q++) {
      const [b, f] = BASES[az(BASES.length)], cs = Array.from({ length: 1 + az(2) }, () => EXTRA[az(EXTRA.length)]()), tex = `${b}${cs.map((c) => c[0]).join("")}=0`, r = resolver(tex);
      const reales = [...Array.from({ length: 1201 }, (_, i) => f(i - 600)), ...cs.flatMap((c) => c[2])].filter((x) => cs.every((c) => c[1](x)));
      const suyas = r.soluciones.flatMap((z) => (z.periodo ? Array.from({ length: 1601 }, (_, i) => i - 800).filter((k) => cumple(z.condiciones, k)).map((k) => z.n + k * evaluar(z.periodo!)) : [z.n]));
      eq(lista(suyas), lista(reales), tex);
    }
  });
});
