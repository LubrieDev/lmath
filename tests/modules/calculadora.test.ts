import { entero } from "../../src/lenguaje/valores";
import { FUNCIONES } from "../../src/lenguaje/funciones";
import { assert, describe, igual, test } from "../runner";
import type { PeticionCalculadora, RespuestaCalculadora } from "../../src/calculadora/contratos";
import { calcularCASHost } from "../../src/host/cas/calcular";
import { type Cuenta, esRespuestaCalculadora } from "../../src/calculadora/contratos";
import type { Unidad } from "../../src/lenguaje/funciones";

function calcularEntrada(peticion: PeticionCalculadora): RespuestaCalculadora {
  const r = calcularCASHost({ tipo: "calculadora", source: JSON.stringify(peticion) });
  assert(r.estado === "terminado" && r.tipo === "calculadora", JSON.stringify(r));
  return (r as unknown as { vista: RespuestaCalculadora }).vista;
}
function sesion(unidad: Unidad = "rad") {
  const nombres = new Map<string, string>();
  return (entrada: string): string => {
    const r = calcularEntrada({ entrada, unidad, nombres: [...nombres] });
    assert(esRespuestaCalculadora(JSON.parse(JSON.stringify(r))), `cruza entre hilos: ${entrada}`);
    if ("falla" in r) return `!${r.falla}`;
    nombres.set("ans", r.valor);
    if (r.nombre) nombres.set(r.nombre, r.valor);
    return r.texto;
  };
}
const de = (entrada: string, unidad?: Unidad): string => sesion(unidad)(entrada);
const cuenta = (entrada: string): Cuenta => calcularEntrada({ entrada, unidad: "rad", nombres: [] }) as Cuenta;
function tabla(casos: readonly (readonly [string, string])[], unidad?: Unidad): void {
  const mal = casos.map(([e, r]) => [e, r, de(e, unidad)]).filter(([, r, s]) => r !== s);
  igual(mal.map(([e, r, s]) => `${e} → ${s}, y es ${r}`).join("\n"), "");
}

describe("Calculadora", () => {
  test("cuentas exactas", () => tabla([
    ["2+3*4", "14"], ["-2^2", "-4"], ["2^3^2", "512"], ["2^-1", "1/2"], ["0.1+0.2", "3/10"], ["1/3+1/6", "1/2"], ["7-2-1", "4"], ["12/3/2", "2"], ["3,5*2", "7"],
    ["1/2*4", "2"], ["(2)(3)", "6"], ["2(3+4)", "14"], ["5!", "120"], ["3!!", "720"], ["200*15%", "30"], ["|3-5|", "2"], ["2|3-5|", "4"], ["√16+1", "5"], ["2³", "8"], ["10 mod 3", "1"], ["-7 mod 3", "2"],
    ["max(3,5)", "5"], ["max(2, 3,5)", "5"], ["gcd(12,18)", "6"], ["lcm(4,6)", "12"], ["nCr(5,2)", "10"], ["nPr(5,2)", "20"], ["1e3", "1000"], ["floor(-1.5)", "-2"], ["round(2.5)", "3"], ["round(-2.5)", "-3"], ["round(3.14159, 2)", "157/50"],
    ["2^100", "1267650600228229401496703205376"], ["100!/98!", "9900"], ["mean(1,2,4)", "7/3"], ["median(5,1,3,2)", "5/2"], ["stdevp(2,4,4,4,5,5,7,9)", "2"],
  ]));
  test("LaTeX", () => tabla([
    ["\\frac{1}{2}+\\frac{1}{3}", "5/6"], ["\\sqrt{16}", "4"], ["\\sqrt[3]{27}", "3"], ["2\\cdot 3\\times 4", "24"], ["\\left(1+2\\right)^{2}", "9"], ["\\left|-3\\right|", "3"],
    ["\\sin\\left(\\frac{\\pi}{6}\\right)", "1/2"], ["\\log_{2}{8}", "3"], ["\\log_2 8", "3"], ["\\ln e^{2}", "2"], ["\\cos^{2}(1)+\\sin^2 1", "1"], ["\\sin 90^{\\circ}", "1"],
  ]));
  test("radicales, trigonometría y logaritmos", () => {
    tabla([["sqrt(8)", "2*sqrt(2)"], ["sqrt(2)*sqrt(3)-sqrt(6)", "0"], ["sin(pi/3)", "sqrt(3)/2"], ["cos(pi)", "-1"], ["asin(1/2)", "pi/6"], ["sin^-1(1)", "pi/2"], ["ln(e^3)", "3"], ["log(1000)", "3"], ["log2(1/8)", "-3"], ["exp(0)", "1"], ["sin(30°)", "1/2"], ["2pi", "2*pi"]]);
    tabla([["sin(30)", "1/2"], ["sin 30", "1/2"], ["cos(60)+1", "3/2"], ["tan 45", "1"], ["asin(1/2)", "30"], ["acos(0)", "90"], ["atan(1)", "45"], ["sin(1/2)", "sin(pi/360)"]], "deg");
  });
  test("complejos cuando hacen falta", () => tabla([["sqrt(-4)", "2*i"], ["i^2", "-1"], ["(1+i)(1-i)", "2"], ["(1+2i)/(3-i)", "1/10+(7/10)*i"], ["abs(3+4i)", "5"], ["sqrt(-7)^2", "-7"], ["sqrt(3+4i)", "2+i"]]));
  test("lo que no existe se dice", () => tabla([
    ["1/0", "!division"], ["1/(sqrt(2)*sqrt(3)-sqrt(6))", "!division"], ["0^0", "!noExiste"], ["0^-1", "!division"], ["ln(0)", "!noExiste"], ["ln(-1)", "!noExiste"], ["asin(2)", "!noExiste"], ["tan(pi/2)", "!noExiste"], ["(-1)!", "!limite"], ["2.5!", "!tipo"],
    ["2+", "!incompleta"], ["", "!incompleta"], ["2+*3", "!sintaxis"], ["(1+2", "!incompleta"], ["1)", "!sintaxis"], ["foo", "!nombre"], ["foo(2)", "!funcion"], ["sqrt()", "!argumentos"], ["constructor", "!nombre"], ["toString(1)", "!funcion"], ["pi = 3", "!reservado"], ["1 $ 2", "!sintaxis"],
    ["(".repeat(3000), "!limite"], ["9^9^9^9", "!limite"], ["1e999999", "!limite"],
  ]));
  test("nombres, ans y producto pegado", () => {
    const c = sesion();
    igual(c("a = 3"), "3"); igual(c("c = 2"), "2"); igual(c("4ac"), "24"); igual(c("ans/2"), "12"); igual(c("ans+1"), "13"); igual(c("a = a+1"), "4"); igual(c("a c"), "8"); igual(c("a(c+1)"), "12"); igual(c("2a^2"), "32"); igual(c("a=4"), "4"); igual(c("a==5"), "false");
  });
  test("comparar es exacto", () => tabla([["0.1+0.2 == 0.3", "true"], ["sqrt(2)^2 = 2", "true"], ["sqrt(2) < 1.41421356237309504880168872420969807857", "true"], ["1/3 == 0.333333333333333333", "false"], ["1 < 2 < 3", "true"], ["1<3<2", "false"], ["2 >= 2 and not 1 > 2", "true"], ["if(1 < 2, 7, 1/0)", "7"]]));
  test("los decimales llevan ≈ solo si se redondean", () => {
    igual(cuenta("1/4").aprox?.tex, "=0.25"); igual(cuenta("1/3").aprox?.tex, "\\approx 0.333333333333"); igual(cuenta("sqrt(2)").aprox?.tex, "\\approx 1.41421356237"); igual(cuenta("7").aprox, undefined);
    igual(cuenta("sqrt(10^16+1)-10^8").aprox?.tex, "\\approx 5\\cdot 10^{-9}");
    igual(cuenta("2^100000").tex, "\\approx 9.99002093014\\cdot 10^{30102}"); igual(cuenta("decimal(2/3)").aprox?.tex, "\\approx 0.666666666667");
  });
  test("lo escrito se enseña como fórmula", () => {
    igual(cuenta("(1+2)/3").entrada, "\\frac{1+2}{3}"); igual(cuenta("2*pi").entrada, "2\\pi"); igual(cuenta("2*3").entrada, "2\\cdot 3"); igual(cuenta("(-2)^2").entrada, "\\left(-2\\right)^{2}"); igual(cuenta("1-(2-3)").entrada, "1-\\left(2-3\\right)"); igual(cuenta("2-(-3)").entrada, "2-\\left(-3\\right)"); igual(cuenta("sqrt(2)").entrada, "\\sqrt{2}");
  });
  test("en grados, la fórmula lo dice", () => {
    const g = (entrada: string): Cuenta => calcularEntrada({ entrada, unidad: "deg", nombres: [] }) as Cuenta;
    igual(g("sin(10)").entrada, "\\sin\\left(10^{\\circ}\\right)"); igual(g("sin(10°)").entrada, "\\sin\\left(10^{\\circ}\\right)"); igual(g("2cos(5+5)").entrada, "2\\cdot \\cos\\left(\\left(5+5\\right)^{\\circ}\\right)");
    igual(g("asin(1/2)").tex, "30^{\\circ}"); igual(g("asin(1/2)").texto, "30"); igual(g("asin(1/2)+1").tex, "31"); igual(cuenta("sin(10)").entrada, "\\sin\\left(10\\right)");
  });
  test("ecuaciones, inecuaciones y sistemas", () => {
    tabla([
      ["x^2-5x+6=0", "x = 2, x = 3"], ["x^2=2", "x = -sqrt(2), x = sqrt(2)"], ["cos(x)=x", "x = 0.7390851332"], ["x=x+1", "∅"], ["1/x=0", "∅"], ["a x + b = 0", "x = -b/a"], ["solve(x^2-1)", "x = -1, x = 1"], ["x^2=4;x>0", "x = 2"], ["x_1^2=4", "x_1 = -2, x_1 = 2"],
      ["a+b=3;a-b=1", "a = 2, b = 1"], ["x+y=3, x-y=1", "x = 2, y = 1"], ["2x+y=1;3x-2y=4", "x = 6/7, y = -5/7"], ["x+y=1;x+y=2", "∅"], ["x+y=1;2x+2y=2", "!infinitas"], ["x^2+y^2=25;y=x+1", "(-4, -3), (3, 4)"], ["x+y+z=6;x-y=0;z=2", "x = 2, y = 2, z = 2"],
    ]);
    igual(cuenta("x^2+1=0").tex, "x=\\pm i"); igual(cuenta("0<x<3").tex, "x\\in \\left(0,\\ 3\\right)"); igual(cuenta("x^2=4").deduce, true); igual(cuenta("2+2").deduce, undefined);
    igual(de("sin(x)=1/2", "deg"), "x = 30 + k*(360), x = 150 + k*(360)");
  });
  test("una familia de soluciones dice que k es un entero", () => {
    const enGrados = (entrada: string): string => (calcularEntrada({ entrada, unidad: "deg", nombres: [] }) as Cuenta).tex;
    igual(enGrados("\\frac{\\sin{8x}}{e^{x}}=0"), "x=\\frac{45k}{2},\\quad k\\in\\mathbb{Z}");
    igual(cuenta("\\frac{\\sin{8x}}{e^{x}}=0").tex, "x=\\frac{k\\pi}{8},\\quad k\\in\\mathbb{Z}");
    igual(enGrados("\\frac{\\cos{x}-1}{e^x}=0"), "x=360k,\\quad k\\in\\mathbb{Z}"); igual(enGrados("\\frac{\\sin(2x)}{2^x}=0"), "x=90k,\\quad k\\in\\mathbb{Z}");
    igual(cuenta("\\frac{\\sin x}{e^x-e^{2x}}=0").tex, "x=k\\pi\\;\\left(k\\ne 0\\right),\\quad k\\in\\mathbb{Z}");
    igual(cuenta("\\frac{\\sin(kx)}{e^x}=0").tex, "x=\\frac{m\\pi}{k},\\quad m\\in\\mathbb{Z}");
    igual(cuenta("\\cos(e^x)=0").tex, "x=\\ln\\left(k\\pi+\\frac{\\pi}{2}\\right)\\;\\left(k\\ge 0\\right),\\quad k\\in\\mathbb{Z}");
    igual(cuenta("x^2=4").tex, "x=-2,\\;x=2");
  });
  test("derivadas, integrales, límites y sumas", () => {
    tabla([
      ["diff(x^3)", "3*x^2"], ["diff(x^4;x;2)", "12*x^2"], ["d/dx x^2 + 1", "2*x+1"], ["\\frac{d^2}{dx^2} x^4", "12*x^2"], ["int(x^2)", "x^3/3"], ["int(x^2;0;1)", "1/3"], ["int(a*x^2;x;0;1)", "a/3"], ["\\int_{0}^{1} x^2\\,dx+1", "4/3"], ["int(e^(-x^2))", "!formaExacta"],
      ["int(int(x*y;x;0;1);y;0;1)", "1/4"], ["\\int x y dx dy", "!incompleta"], ["int(int(x*y;x);y)", "x^2*y^2/4"],
      ["lim(sin(x)/x;0)", "1"], ["lim(1/x;0)", "!noExiste"], ["lim(1/x;0+)", "∞"], ["lim(((x+h)^2-x^2)/h;h;0)", "2*x"], ["lim(((x+h)^3-x^3)/h;h;0)", "3*x^2"], ["lim((1+1/n)^n;n;inf)", "e"],
      ["sum(n;n;1;100)", "5050"], ["sum(1/n^2;n;1;∞)", "pi^2/6"], ["sum((-1)^n;n;1;∞)", "!diverge"], ["prod(n;n;1;5)", "120"], ["sum(i^2;i;1;5)", "55"], ["sum(1,2,3)", "6"], ["prod(2,3)", "6"],
      ["diff = 3", "!reservado"], ["diff()", "!argumentos"], ["\\int x^2", "!incompleta"], ["inf", "!noExiste"],
    ]);
    tabla([["diff(sin(x))", "cos(x)"], ["sin(30)*x", "x/2"]], "deg");
    igual(cuenta("int(x)").tex, "\\frac{x^{2}}{2}+C");
  });
  test("expresiones con letras", () => {
    tabla([["x+x", "2*x"], ["x_1+x_1", "2*x_1"], ["expand((x+1)^3)", "x^3+3*x^2+3*x+1"], ["factor(x^2-5x+6)", "(x-2)*(x-3)"], ["factor(360)", "2^3*3^2*5"], ["factor(-12)", "-2^2*3"], ["1/(x-x)", "!noExiste"]]);
    igual(cuenta("(x^2-1)/(x-1)").tex, "x+1\\;\\left(x\\ne 1\\right)");
    const c = sesion();
    igual(c("f = x^2"), "x^2"); igual(c("diff(f)"), "2*x"); igual(c("int(f;0;3)"), "9"); igual(c("x = 3"), "3"); igual(c("f"), "9"); igual(c("diff(f;x)"), "2*x");
  });
  test("teoría de números", () => {
    tabla([
      ["isprime(97)", "true"], ["isprime(1)", "false"], ["isprime(2^61-1)", "true"], ["isprime(3215031751)", "false"], ["isprime(2^89-1)", "!sinDecidir"], ["isprime(2^89+1)", "false"], ["isprime(1/2)", "!tipo"],
      ["nextprime(100)", "101"], ["prevprime(100)", "97"], ["prevprime(2)", "!noExiste"], ["divisors(28)", "1, 2, 4, 7, 14, 28"], ["divisors(0)", "!noExiste"], ["sum(divisors(28))", "56"],
      ["totient(36)", "12"], ["totient(1)", "1"], ["mobius(30)", "-1"], ["mobius(12)", "0"], ["egcd(240;46)", "2 = 240*(-9)+46*47"], ["modinv(3;11)", "4"], ["modinv(2;4)", "!noExiste"], ["powmod(2;100;1000)", "376"], ["powmod(3;-1;11)", "4"],
      ["crt(2;3;3;5;2;7)", "23 (mod 105)"], ["crt(1;4;3;6)", "9 (mod 12)"], ["crt(1;4;2;6)", "!noExiste"], ["crt(1;2;3)", "!argumentos"], ["crt(2;3;3;5)+1", "9"], ["jacobi(2;7)", "1"], ["jacobi(3;7)", "-1"], ["fibonacci(100)", "354224848179261915075"],
      ["factor(1000000007*998244353)", "998244353*1000000007"], ["factor(2^64)", "2^64"], ["factor(-1)", "-1"], ["factor(0)", "0"], ["factor(1000003^2)", "1000003^2"], ["factor(600851475143)", "71*839*1471*6857"],
    ]);
  });
  test("fracciones continuas", () => {
    tabla([
      ["cfrac(415/93)", "[4; 2, 6, 7]"], ["cfrac(3.14)", "[3; 7, 7]"], ["cfrac(-415/93)", "[-5; 1, 1, 6, 7]"], ["cfrac(5)", "[5]"], ["cfrac(0)", "[0]"], ["cfrac(1/3)", "[0; 3]"], ["cfrac(415/93;2)", "[4; 2, ...]"], ["cfrac(415/93;4)", "[4; 2, 6, 7]"],
      ["cfrac(sqrt(2))", "[1; (2)]"], ["cfrac(sqrt(7))", "[2; (1, 1, 1, 4)]"], ["cfrac((1+sqrt(5))/2)", "[1; (1)]"], ["cfrac(1/sqrt(2))", "[0; 1, (2)]"], ["cfrac(-sqrt(2))", "[-2; 1, 1, (2)]"], ["cfrac((sqrt(8)+sqrt(2))/3)", "[1; (2)]"], ["cfrac(1/(3-sqrt(2)))", "[0; 1, 1, 1, (2)]"], ["cfrac(sqrt(2);4)", "[1; 2, 2, 2, ...]"],
      ["cfrac(pi)", "[3; 7, 15, 1, 292, 1, 1, 1, 2, 1, ...]"], ["cfrac(pi;22)", "[3; 7, 15, 1, 292, 1, 1, 1, 2, 1, 3, 1, 14, 2, 1, 1, 2, 2, 2, 2, 1, 84, ...]"], ["cfrac(e)", "[2; 1, 2, 1, 1, 4, 1, 1, 6, 1, ...]"], ["cfrac(cbrt(2))", "[1; 3, 1, 5, 1, 1, 4, 1, 1, 8, ...]"],
      ["convergents(415/93)", "4, 9/2, 58/13, 415/93"], ["convergents(pi;4)", "3, 22/7, 333/106, 355/113, ..."], ["convergents(-1/2)", "-1, -1/2"], ["fromcfrac(4;2;6;7)", "415/93"], ["fromcfrac(cfrac(415/93))", "415/93"], ["fromcfrac(-5;1,1,6,7)", "-415/93"],
      ["cfrac(i)", "!noExiste"], ["cfrac(pi;0)", "!limite"], ["cfrac(pi;201)", "!limite"], ["fromcfrac(1;0)", "!tipo"], ["fromcfrac(1;1/2)", "!tipo"], ["cfrac()", "!argumentos"], ["cfrac(1/0)", "!division"],
    ]);
    igual(cuenta("cfrac(sqrt(7))").tex, "\\left[2;\\,\\overline{1,\\,1,\\,1,\\,4}\\right]"); igual(cuenta("cfrac(415/93)").entrada, "\\frac{415}{93}"); igual(cuenta("fromcfrac(4;2;6)").entrada, "\\left[4;\\,2,\\,6\\right]");
    const c = sesion(); c("a = cfrac(415/93)"); igual(c("fromcfrac(a)"), "415/93");
  });
  test("ningún término de más: los que se dan de π y e son los verdaderos", () => {
    const terminos = (e: string): number[] => de(e).match(/\d+/g)!.map(Number), patron = [2, ...Array.from({ length: 199 }, (_, i) => i % 3 === 1 ? 2 * (i + 2) / 3 : 1)];
    const deE = terminos("cfrac(e;200)");
    assert(deE.length > 30 && deE.length < 200, `${deE.length} términos`); igual(deE.join(), patron.slice(0, deE.length).join());
    const deTan = terminos("cfrac(tan(1);200)");
    igual(deTan.join(), Array.from({ length: deTan.length }, (_, i) => i % 2 ? i : 1).join());
    const redondo = terminos("cfrac(decimal(e);200)");
    igual(redondo.join(), patron.slice(0, redondo.length).join(), "de un número redondeado");
  });
  test("el período coincide con el algoritmo clásico y la fracción vuelve al número", () => {
    for (let n = 2; n <= 300; n++) {
      const r = Math.floor(Math.sqrt(n));
      if (r * r === n) continue;
      const ciclo: number[] = [];
      for (let m = 0, d = 1, a = r; a !== 2 * r; ) { m = d * a - m; d = (n - m * m) / d; a = Math.floor((r + m) / d); ciclo.push(a); }
      igual(de(`cfrac(sqrt(${n}))`), `[${r}; (${ciclo.join(", ")})]`, `√${n}`);
    }
    for (let k = 1; k <= 120; k++) { const f = `${(k * 7919) % 2003 - 1000}/${(k * 104729) % 997 + 1}`; igual(de(`fromcfrac(cfrac(${f}))-(${f})`), "0", f); }
  });
  test("la teoría de números coincide con contar a mano", () => {
    const divide = (n: number): number[] => Array.from({ length: n }, (_, i) => i + 1).filter((d) => n % d === 0), mcd = (a: number, b: number): number => b ? mcd(b, a % b) : a;
    for (let n = 1; n <= 260; n++) {
      const ds = divide(n), junto = FUNCIONES, v = (f: string, ...xs: number[]): string => JSON.stringify(junto.get(f)!.f(xs.map((x) => entero(x)), "rad"), (_, x) => typeof x === "bigint" ? String(x) : x), num = (x: number): string => JSON.stringify(entero(x), (_, y) => typeof y === "bigint" ? String(y) : y);
      igual(v("isprime", n).includes("true"), ds.length === 2, String(n));
      igual((JSON.parse(v("divisors", n)) as { xs: unknown[] }).xs.length, ds.length, String(n));
      igual(v("totient", n), num(Array.from({ length: n }, (_, i) => i + 1).filter((k) => mcd(k, n) === 1).length), String(n));
      if (n > 1) for (const a of [2, 3, 7]) { let p = 1; for (let k = 0; k < 13; k++) p = p * a % n; igual(v("powmod", a, 13, n), num(p), `${a}^13 mod ${n}`); }
      if (divide(n).length === 2 && n > 2) for (let a = 0; a < n; a++) igual(v("jacobi", a, n), num(a === 0 ? 0 : Array.from({ length: n }, (_, k) => k * k % n).includes(a) ? 1 : -1), `${a}|${n}`);
    }
  });
  test("cada resultado, escrito de nuevo, es el mismo", () => {
    for (const e of ["sqrt(8)", "sin(1)+1/3", "2/3*pi", "ln(2)/3", "1-sqrt(5)", "e^(1/3)", "(1+2i)/(3-i)", "-pi^2/6", "5^(2/3)"]) igual(de(`(${de(e)})-(${e})`), "0", `${e} como ${de(e)}`);
  });
  test("coincide con los números de JavaScript en cuentas al azar", () => {
    let s = 7;
    const azar = (n: number): number => (s = (s * 48271) % 2147483647) % n;
    const arma = (h: number): string => h === 0 ? String(azar(9) + 1) : [() => `(${arma(h - 1)}+${arma(h - 1)})`, () => `(${arma(h - 1)}-${arma(h - 1)})`, () => `${arma(h - 1)}*${arma(h - 1)}`, () => `(${arma(h - 1)})/(${azar(8) + 1}+${azar(8) + 1})`, () => `Math.sin(${arma(h - 1)})`, () => `Math.sqrt(${azar(50) + 1})`, () => `(${arma(h - 1)})**2`][azar(7)]();
    for (let k = 0; k < 120; k++) {
      const js = arma(3), v = Number(new Function(`return ${js.replace(/\*\*/g, "**")}`)()), r = calcularEntrada({ entrada: js.replace(/Math\./g, ""), unidad: "rad", nombres: [] });
      assert(!("falla" in r), `${js}: ${JSON.stringify(r)}`);
      const n = Number((r as Cuenta).aprox?.texto ?? (r as Cuenta).texto);
      assert(Math.abs(n - v) <= 1e-9 * Math.max(1, Math.abs(v)), `${js}: ${n} y ${v}`);
    }
  });
});
