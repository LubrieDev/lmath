import { aprox, assert, describe, igual, test } from "../runner";
import { desarrollarDerivada } from "../../src/desarrollo/derivada";
import { esPrimitiva, integrarPorPasos } from "../../src/desarrollo/integral";
import { despejarInversa } from "../../src/desarrollo/inversas";
import { desarrollarSistema } from "../../src/desarrollo/sistema";
import { evaluarConstante, normalizarEntrada } from "../../src/CAS/api-legado";
import { insertarProductoImplicito } from "../../src/engine/parsing/productoImplicito";
import { construir } from "../../src/geometria/construccion";
import { crearLector } from "../../src/geometria/lector";
import { leerGeo } from "../../src/geometria/lectura";
import { seccionesGeo } from "../../src/host/info/geo";
import { calcularCASHost } from "../../src/host/cas/calcular";
import { validarResultadoCASHost } from "../../src/host/cas/contrato";
import { barrowCerrado } from "../../src/math/simbolico/constanteCerrada";
import { impropiaExacta } from "../../src/solver/impropia";
import { leerNodo } from "../../src/desarrollo/escritura";

const sistema = (s: string) => desarrollarSistema(s.split("|"));
const escrito = (ps: readonly { readonly tex: string }[]): string => ps.map((p) => p.tex).join("\n");

describe("procedimiento · sistemas", () => {
  test("termina en las soluciones exactas", () => {
    const casos: [string, readonly string[]][] = [
      ["x+y=5|x-y=1", ["3", "2"]], ["x^2+y^2=25|y=x+1", ["-4", "-3", "3", "4"]], ["y=\\sin x|y=\\frac{1}{2}", ["\\frac{\\pi}{6}", "\\frac{5\\pi}{6}"]],
      ["y=x^2-2|y=0", ["\\sqrt{2}"]],
    ];
    for (const [s, partes] of casos) {
      const t = escrito(sistema(s));
      for (const p of partes) assert(t.includes(p), `${s}: falta ${p}\n${t}`);
    }
  });
  test("dice cuándo no hay solución, cuándo hay infinitas y cuándo no hay forma exacta", () => {
    const avisos = (s: string): string => sistema(s).flatMap((p) => p.aviso ?? []).join();
    assert(avisos("4x+6y=10|6x+9y=20") !== "", "incompatible");
    assert(avisos("4x+6y=10|6x+9y=15") !== "", "indeterminado");
    assert(avisos("4x+6y=10|6x+9y=20") !== avisos("4x+6y=10|6x+9y=15"), "son avisos distintos");
    assert(avisos("y=\\sin x|y=\\frac{x}{2}") !== "", "sin forma exacta");
  });
  test("las raíces ajenas de una ecuación con radicales se descartan", () => {
    const pasos = sistema("y=\\sqrt{x+3}|y=x+1"), final = pasos[pasos.length - 1].tex;
    assert(final.includes("1") && !/-2/.test(final), final);
  });
  test("despejar una función periódica da las dos familias", () => {
    const formas = (f: string, k: string): string => { const r = despejarInversa(f, k); return r?.tipo === "periodicas" ? r.formas.join(" ; ") : String(r?.tipo); };
    igual(formas("sin(x)", "1/2"), "\\frac{\\pi}{6}+2n\\pi ; \\frac{5\\pi}{6}+2n\\pi");
    igual(formas("sin(x)", "-1/2"), "-\\frac{\\pi}{6}+2n\\pi ; \\frac{7\\pi}{6}+2n\\pi");
    igual(formas("cos(x)", "-1/2"), "\\pm\\frac{2\\pi}{3}+2n\\pi");
    igual(formas("tan(x)", "1"), "\\frac{\\pi}{4}+n\\pi");
  });
});

describe("procedimiento · derivadas e integrales", () => {
  test("cada derivada avanza y termina", () => {
    for (const f of ["x^2 \\sin x", "\\frac{x}{x^2+1}", "e^{3x}", "\\sqrt{x^2+1}", "\\frac{\\ln x}{x}", "(2x+1)^5"]) {
      const p = desarrollarDerivada(f);
      assert(p.length >= 2 && !p[p.length - 1].tex.includes(")'"), `${f}: ${escrito(p)}`);
    }
  });
  test("cada primitiva por pasos deriva en el integrando", () => {
    for (const f of ["x e^x", "\\ln x", "\\sin^2 x", "\\frac{2x+3}{x^2+3x+2}", "\\sqrt{x^2+1}", "e^x\\sin x", "x\\arctan x", "\\frac{1}{x\\ln x}", "\\sin^2 x\\cos^3 x"]) {
      const r = integrarPorPasos(f);
      assert(r !== null && r.vueltas.length > 0, `${f}: sin pasos`);
      assert(esPrimitiva(r!.F, insertarProductoImplicito(normalizarEntrada(f))), `${f}: ${r!.F.toString()}`);
    }
  });
  test("sin primitiva elemental no se inventa una", () => {
    for (const f of ["e^{-x^2}", "\\frac{\\sin x}{x}"]) igual(integrarPorPasos(f), null);
  });
  test("las impropias se cierran con el límite exacto, o divergen", () => {
    const impropia = (integrando: string, a: string, b: string) => impropiaExacta({ integrando, a, b });
    for (const [f, a, b, v] of [["x e^{-x}", "0", "\\infty", 1], ["\\ln x", "0", "1", -1], ["e^{-x}\\sin x", "0", "\\infty", 0.5]] as const) {
      const r = impropia(f, a, b);
      assert(r?.tipo === "valor", `${f}: ${r?.tipo}`);
      if (r?.tipo === "valor") aprox(r.valor, v, 1e-9);
    }
    igual(impropia("\\frac{1}{x}", "1", "\\infty")?.tipo ?? "diverge", "diverge");
    igual(impropia("e^{-x^2}", "0", "\\infty"), null);
  });
  test("una definida con valor exacto lo escribe, y rechaza el que no coincide", () => {
    const F = leerNodo("x^3/3");
    igual(barrowCerrado(F, leerNodo("0"), leerNodo("2"), 8 / 3, 1e-9), "\\frac{8}{3}");
    igual(barrowCerrado(F, leerNodo("0"), leerNodo("2"), 3, 1e-9), null);
  });
  test("lo que calcula el worker supera su propia validación tras copiarse", () => {
    for (const source of ["system\nx+y=5\nx-y=1", "derivate\nx^2 \\sin x", "integral\n\\int_0^1 x e^x dx", "integral\n\\int_{-1}^{1} \\frac{1}{x} dx"]) {
      const trabajo = { tipo: "desarrollo-panel" as const, source }, r = calcularCASHost(trabajo);
      igual(r.estado, "terminado");
      assert(validarResultadoCASHost(JSON.parse(JSON.stringify(r)), trabajo), source);
    }
  });
});

describe("procedimiento · áreas de _geo", () => {
  const filas = (s: string, completo = true) => {
    const f = construir(leerGeo(s).declaraciones, crearLector((x) => x)), ceros = Array<number>(40).fill(0);
    return seccionesGeo(f, { poligonos: ceros, circulos: ceros, rectas: ceros, arcos: ceros, angulos: ceros } as never, () => "#000", completo)
      .filter((x) => x.plegable).flatMap((x) => x.filas.map((q) => q.valor ?? ""));
  };
  test("tres lados racionales: Herón da el área exacta una sola vez", () => {
    for (const [a, b, c, S] of [[13, 14, 15, "84"], [3, 4, 5, "6"], [2, 3, 4, "\\frac{3\\sqrt{15}}{4}"]] as const) {
      const heron = filas(`triangle ABC: a = ${a}, b = ${b}, c = ${c}`).filter((x) => x.includes("\\left(s-a\\right)"));
      igual(heron.length, 1);
      assert(heron[0].includes(`&=${S}`), heron[0]);
      const s = (a + b + c) / 2, valor = evaluarConstante(S);
      aprox(valor ?? NaN, Math.sqrt(s * (s - a) * (s - b) * (s - c)), 1e-9);
    }
  });
  test("con un lado irracional no se ofrece Herón", () => {
    assert(!filas("A = (1, 1)\nB = (6, 2)\nC = (3, 5)\ntriangle ABC").some((x) => x.includes("s-a")), "Herón con radicales");
  });
  test("base por altura solo aparece con la altura dibujada", () => {
    const con = filas("triangle ABC: a = 13, b = 14, c = 15\naltitude A"), sin = filas("triangle ABC: a = 13, b = 14, c = 15");
    igual(con.filter((x) => x.includes("h_{a}}{2}")).length, 1);
    igual(sin.filter((x) => x.includes("h_{a}")).length, 0);
  });
  test("círculos y coronas, con π exacto y solo en la hoja", () => {
    assert(filas("O = (0, 0)\ncircle O: r = 3").some((x) => x.includes("9\\pi")), "área");
    assert(filas("O = (0, 0)\nannulus O: 2, 5").some((x) => x.includes("21\\pi")), "corona");
    igual(filas("O = (0, 0)\ncircle O: r = 3", false).length, 0);
  });
});
