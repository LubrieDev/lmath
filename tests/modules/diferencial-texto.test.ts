import { assert, aprox, describe, igual, test } from "../runner";
import { derivarElementalTexto, derivarGeneral, leerEntradaSimbolica, normalizar, expresionExactaTexto,
  verificarDerivadaGeneral, verificarDominioDiferencialGeneral, verificarCondicionesDesdeDefinicionDiferencial,
  verificarImplicacionCondicionesDiferenciales, type Condicion } from "../../src/CAS/api";
import { RecursosExactos } from "../../src/CAS/transformar/exactos/recursos";
import { AlgebraReal } from "../../src/CAS/transformar/calculo/algebraReal";
import { derivarExpr, derivadaLatex } from "../../src/solver/derivar";
import { compilarFuncion } from "../../src/algebra/evaluador";
import { normalizarEntrada } from "../../src/algebra/parser";
import { insertarProductoImplicito } from "../../src/engine/parsing/productoImplicito";

const e = (s: string) => leerEntradaSimbolica(s, "lmath")!.expresion;
const opt = { reloj: () => 0 };
const f = (s: string) => compilarFuncion(insertarProductoImplicito(normalizarEntrada(s)), "x");
function exacta(s: string) {
  const r = derivarElementalTexto(s, opt);
  if (r.estado !== "verificada") throw Error(`${s}: ${r.estado} ${r.motivo}`);
  assert(!!r.diferencial && verificarDerivadaGeneral(r.original, "x", 1, r.diferencial, opt), "identidad diferencial independiente");
  assert(verificarDominioDiferencialGeneral(r.original, r.diferencial!.condiciones, opt), "dominio original probado por separado");
  return r;
}

describe("M6 · derivación escalar productiva exacta", () => {
  test("composiciones, cocientes, cadenas y escalones publican certificados", () => {
    for (const s of ["sin(x)*exp(x)", "x^x", "log(x,x+2)", "atan2(x,2)", "hypot(x,1,2)",
      "floor(x^2/x)", "abs(x^2-1)", "asec(x)", "acsc(x)", "nthRoot(x,0.5)", "0*csch(x)"])
      exacta(s);
  });
  test("las fracciones impares admiten ambos signos; los decimales conservan su rama", () => {
    for (const [s, esperado] of [["x^(1/3)", (x: number) => 1 / (3 * Math.cbrt(x) ** 2)],
      ["x^(2/3)", (x: number) => 2 / (3 * Math.cbrt(x))],
      ["x^(-1/3)", (x: number) => -1 / (3 * Math.cbrt(x) ** 4)]] as const) {
      const g = f(exacta(s).texto);
      for (const x of [-8, -1, 1, 8]) aprox(g(x) as number, esperado(x), 1e-12, s);
      assert(!Number.isFinite(g(0)), "singularidad conservada");
    }
    const g = f(exacta("x^0.2").texto);
    assert(!Number.isFinite(g(-1)), "decimal principal no adquiere raíz impar");
  });
  test("la raíz impar de la potencia correspondiente no fabrica un agujero intermedio", () => {
    for (const s of ["nthRoot(x^3,3)", "nthRoot(x^5,5)", "cbrt(x^3)", "nthRoot(x,1)"]) {
      const r = exacta(s), g = f(r.texto);
      for (const x of [-2, 0, 2]) aprox(g(x) as number, 1, 1e-12, s);
      igual(r.diferencial!.condiciones.length, 0, "sin singularidad falsa");
    }
    const r = exacta("nthRoot((1/x)^3,3)");
    assert(!Number.isFinite(f(r.texto)(0)), "el dominio propio de la base permanece");
  });
  test("las identidades cuadráticas permiten fracciones compactas sin elegir signos falsos", () => {
    const s = "atan(sqrt(x+1)/(x^2+1))", r = exacta(s);
    const compacta = e("(-3*x^2-4*x+1)/(2*sqrt(x+1)*(x+1+(x^2+1)^2))");
    assert(verificarDerivadaGeneral(r.original, "x", 1, { ...r.diferencial!, derivada: compacta }, opt), "reducción cuadrática exacta");
    const raiz = exacta("sqrt(x^2)");
    assert(!verificarDerivadaGeneral(raiz.original, "x", 1, { ...raiz.diferencial!, derivada: e("1") }, opt), "sqrt(x²) no elige x en la rama negativa");
    assert(!verificarDerivadaGeneral(r.original, "x", 1, { ...r.diferencial!, derivada: e("(-3*x^2-4*x+1)/(2*sqrt(x+1)*(x+1+(x^2+1)^2))+1") }, opt), "falsificación detectada");
  });
  test("las relaciones cuadráticas no eligen signos ni aceptan ciclos", () => {
    const algebra = () => new AlgebraReal({ uso: "presentar", variable: "x", supuestos: [] }, new RecursosExactos(opt));
    const relaciones = [{ simbolo: e("r"), cuadrado: e("x+1") }];
    assert(algebra().equivalentesCuadrados(e("r^2-1"), e("x"), relaciones), "identidad del anillo");
    assert(!algebra().equivalentesCuadrados(e("r"), e("-r"), relaciones), "ninguna elección de rama");
    assert(!algebra().equivalentesCuadrados(e("r^2"), e("r"), [{ simbolo: e("r"), cuadrado: e("r") }]), "relación cíclica rechazada");
    const r = exacta("sqrt(sqrt(x+1))^4");
    assert(verificarDerivadaGeneral(r.original, "x", 1, { ...r.diferencial!, derivada: e("1") }, opt), "relaciones anidadas triangulares");
  });
  test("raíces impares de índice negativo y exponentes escalonados conservan los huecos", () => {
    for (const s of ["0*nthRoot(x,-3)", "0*x^floor(-1)", "x^ceil(-0.5)"]) {
      const g = f(exacta(s).texto);
      aprox(g(-2) as number, 0, 1e-12, s);
      assert(!Number.isFinite(g(0)), s);
    }
  });
  test("la aritmética racional de escalones no depende de double", () => {
    for (const [s, valor] of [["floor(-7/3)", "(-3)"], ["ceil(-7/3)", "(-2)"], ["fix(-7/3)", "(-2)"],
      ["round(-3/2)", "(-1)"], ["round(3/2)", "2"], ["floor(9007199254740993/2)", "4503599627370496"]])
      igual(expresionExactaTexto(normalizar(e(s))), valor, s);
  });
  test("los formatos aproximados o falsos no sustituyen texto ni LaTeX exactos", () => {
    const s = "9007199254740993*sin(x)";
    for (const propuesta of ["9007199254740992*cos(x)", "0", "cos(x)+1"]) {
      const r = derivarElementalTexto(s, opt, (_texto, original) => original ? { texto: s, latex: s } : { texto: propuesta, latex: propuesta });
      assert(r.estado === "verificada" && r.texto.includes("9007199254740993") && r.latex.includes("9007199254740993"), "propuesta rechazada");
    }
    const r = derivarElementalTexto("sin(x)", opt, (_t, original) => original ? { texto: "sin(x)", latex: "sin(x)" } : { texto: "cos(x)", latex: "0" });
    assert(r.estado === "verificada" && !r.latex.startsWith("0"), "LaTeX falso rechazado aunque el escalar sea correcto");
  });
  test("un formato que cancela factores mantiene las restricciones del original", () => {
    const r = derivarElementalTexto("x^2/x", opt, (_t, original) => original ? { texto: "x^2/x", latex: "x^2/x" } : { texto: "1", latex: "1" });
    assert(r.estado === "verificada", "cancelación comprobada");
    if (r.estado !== "verificada") return;
    const g = f(r.texto); aprox(g(-2) as number, 1, 1e-12);
    assert(!Number.isFinite(g(0)) && r.latex.includes(String.raw`x \ne 0`), "hueco numérico y visible");
  });
  test("las guardas se leen como condiciones y no se diferencian", () => {
    const entrada = e("dom(1,floor(sqrt(x)))");
    igual(entrada.clase, "condicionado");
    const g = f(exacta("dom(1,floor(sqrt(x)))").texto);
    aprox(g(0) as number, 0, 1e-12);
    assert(!Number.isFinite(g(-1)), "guarda parcial conservada");
    for (const s of ["dom(x)", "dom(x,1,2)"]) igual(leerEntradaSimbolica(s, "lmath"), null, "aridad de guarda");
  });
  test("seis derivadas productivas conservan una guarda compacta", () => {
    let s = "x^2/x";
    for (let i = 0; i < 6; i++) {
      s = derivarExpr(s)!; assert(s !== null && s.length < 40, "sin crecimiento de condiciones");
      assert(derivarElementalTexto(s, opt).estado === "verificada", "la entrada sucesiva sigue en el núcleo exacto");
      const g = f(s); assert(!Number.isFinite(g(0)), "agujero retenido");
      aprox(g(2) as number, i ? 0 : 1, 1e-12);
    }
  });
  test("los teoremas de dominio no prueban signos a partir de identidades canceladas", () => {
    const positiva: Condicion = { tipo: "positivo", expr: e("x") }, noNula: Condicion = { tipo: "noCero", expr: e("x") };
    assert(verificarCondicionesDesdeDefinicionDiferencial(e("1/sqrt(x)"), [positiva], opt), "raíz no nula");
    assert(!verificarCondicionesDesdeDefinicionDiferencial(e("x^x"), [positiva], opt), "potencia variable no prueba positividad");
    assert(!verificarCondicionesDesdeDefinicionDiferencial(e("x"), [noNula], opt), "símbolo total no prueba exclusión");
    assert(verificarImplicacionCondicionesDiferenciales([{ tipo: "noNegativo", expr: e("0/x") }], [noNula], opt), "la guarda exige denominador definido");
    assert(!verificarImplicacionCondicionesDiferenciales([noNula], [positiva], opt), "no nulo no implica positivo");
  });
  test("una sesión compartida cubre generación, prueba, formato y guardas", () => {
    const r = new RecursosExactos({ reloj: opt.reloj });
    const salida = derivarElementalTexto("sin(x)*exp(x)", { recursos: r });
    assert(salida.estado === "verificada" && r.estadisticas.operaciones > 100, "contadores compartidos");
    const generado = new RecursosExactos({ reloj: opt.reloj });
    assert(derivarGeneral(e("sin(x)*exp(x)"), "x", 1, { recursos: generado }).estado === "calculado", "generación sola");
    igual(derivarElementalTexto("sin(x)*exp(x)", { reloj: opt.reloj, presupuesto: { operaciones: generado.estadisticas.operaciones } }).estado, "conservada", "no basta el presupuesto de generación");
    for (const presupuesto of [{ operaciones: 0 }, { celdas: 0 }, { bits: 0 }, { milisegundos: 0 }])
      igual(derivarElementalTexto("sin(x)", { ...opt, presupuesto }).estado, "conservada", JSON.stringify(presupuesto));
    igual(derivarElementalTexto("sin(x)", { cancelado: () => true }).estado, "conservada");
  });
  test("entradas ajenas no se adivinan y los fallos de callbacks se propagan", () => {
    for (const s of ["gamma(x)", "sin(y)", "x=a", "x+a", String.raw`\int x dx`, "x".repeat(513)])
      igual(derivarElementalTexto(s, opt).estado, "no-soportado", s);
    let recibido: unknown; const fallo = new Error("fallo del consumidor");
    try { derivarElementalTexto("sin(x)", opt, () => { throw fallo; }); } catch (e) { recibido = e; }
    igual(recibido, fallo);
  });
  test("el panel declara el abierto certificado y actualiza el exponente sin reutilizar otra curva", () => {
    for (const k of [1.01, 1.2, -0.75, 1.01]) {
      const s = `x^(${k})`, d = derivarExpr(s)!;
      assert(d !== null && derivadaLatex([s]).includes("x > 0"), "condición visible");
      aprox(f(d)(2) as number, k * 2 ** (k - 1), 1e-12);
      assert(!Number.isFinite(f(d)(-1)), "rama negativa excluida");
    }
  });
  test("la curva publicada usa logaritmo natural y conserva los polos trigonométricos", () => {
    const d = derivarExpr("x^x")!;
    for (const x of [0.4, 1, 2]) aprox(f(d)(x) as number, x ** x * (Math.log(x) + 1), 1e-12);
    for (const s of ["tan(x)", "sin(x)/cos(x)"]) {
      const g = f(derivarExpr(s)!);
      assert(!Number.isFinite(g(Math.PI / 2)) && !Number.isFinite(g(-9.5 * Math.PI)), "polo excluido en ambos sentidos");
      aprox(g(0) as number, 1, 1e-12, s);
    }
  });
});
