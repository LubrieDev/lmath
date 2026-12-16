import { describe, test, assert, igual } from "../runner";
import { derivarPolinomioTexto, verificarDerivadaReal, leerEntradaSimbolica, entero, potencia, simbolo,
  ejecutarProveedorExacto,
  type ResultadoDerivadaTexto, type ContextoSimbolico } from "../../src/CAS/api";
import { derivarExpr, derivadaLatex, derivadaOperadorLatex, derivadaOperadorSimplificadoLatex } from "../../src/CAS/api-legado";
import { RecursosExactos } from "../../src/CAS/transformar/exactos/recursos";

const ctx: ContextoSimbolico = { uso: "derivar", variable: "x", supuestos: [] };
const e = (texto: string) => leerEntradaSimbolica(texto, "lmath")!.expresion;
function exacta(texto: string): Extract<ResultadoDerivadaTexto, { estado: "verificada" }> {
  const r = derivarPolinomioTexto(texto, { reloj: () => 0 });
  if (r.estado !== "verificada") throw Error(`${texto}: ${r.estado} ${r.motivo}`);
  assert(verificarDerivadaReal(r.original, r.derivada, ctx, { reloj: () => 0 }), "certificado independiente");
  return r;
}

describe("E18 · primera derivación productiva certificada", () => {
  test("x² conserva contratos públicos y tipografía", () => {
    igual(exacta("x^2").texto, "2 * x");
    igual(derivarExpr("x^2"), "2 * x");
    igual(derivadaLatex(["x^2"]), String.raw`f'\left(x\right) = 2x`);
  });
  test("decimales que mathjs redondeaba conservan todos los dígitos", () => {
    const r = exacta("0.10000000000000001*x^2");
    igual(r.texto, "(10000000000000001 / 50000000000000000) * x");
    igual(r.latex, String.raw`\frac{10000000000000001}{50000000000000000}x`);
    igual(derivadaLatex(["0.10000000000000001*x^2"]), `f'\\left(x\\right) = ${r.latex}`);
    assert(r.procedencia.texto === "0.10000000000000001*x^2" && r.procedencia.perfil === "lmath", "procedencia por texto");
  });
  test("entero superior a IEEE seguro llega exacto a la derivada", () => {
    igual(exacta("9007199254740993*x").texto, "9007199254740993");
    igual(derivarExpr("9007199254740993*x"), "9007199254740993");
  });
  test("fracciones escritas y lectura LaTeX son equivalentes", () => {
    igual(exacta(String.raw`\frac{x^3}{3}+x^2-5`).latex, "x^{2}+2x");
    igual(exacta("x^3/3+x^2-5").latex, "x^{2}+2x");
  });
  test("producto y cadena coinciden con coeficientes polinómicos", () => {
    igual(exacta("(x+1)*(x-1)").latex, "2x");
    igual(exacta("(2*x+1)^3").latex, "24x^{2}+24x+6");
    assert(verificarDerivadaReal(e("(x+1)^3"), e("3*(x+1)^2"), ctx), "forma anterior del dorado también válida");
    assert(verificarDerivadaReal(e("x^2+2*x+1"), e("2*(x+1)"), ctx), "segunda forma anterior válida");
  });
  test("constantes, cero y signos", () => {
    igual(exacta("7/3").texto, "0");
    igual(exacta("0*x+5").latex, "0");
    igual(exacta("-x^3/3-x").latex, "-x^{2}-1");
  });
  test("u¹ no fabrica un agujero 0^0 al diferenciar en u=0", () => {
    igual(exacta("(x-1)^1").texto, "1");
    assert(verificarDerivadaReal(potencia(simbolo("x"), entero(1)), entero(1), ctx), "incluye x=0");
  });
  test("operador simplificado y resultado conservan la misma función exacta", () => {
    const fuente = "0.10000000000000001*x^2";
    assert(derivadaOperadorLatex([fuente]).includes(String.raw`\frac{10000000000000001}{100000000000000000}`), "operador original exacto");
    igual(derivadaOperadorSimplificadoLatex([fuente]), String.raw`\frac{d}{dx}\left(\frac{10000000000000001}{100000000000000000}x^{2}\right)`);
  });
  test("declaración y notación del operador se extraen por el contrato existente", () => {
    igual(derivadaLatex(["y=x^2"]), String.raw`f'\left(x\right) = 2x`);
    igual(derivadaLatex([String.raw`\frac{d}{dx}(x^2)`]), String.raw`f'\left(x\right) = 2x`);
  });
  test("actualizaciones y expulsión de caché no reutilizan otros coeficientes", () => {
    for (let i = 1; i <= 12; i++) igual(derivarExpr(`${i}*x^2`), `${2*i} * x`);
    igual(derivarExpr("0.1*x^2"), "(1 / 5) * x");
    igual(derivarExpr("0.10000000000000001*x^2"), "(10000000000000001 / 50000000000000000) * x");
    igual(derivarExpr("x^2"), "2 * x");
  });
  test("40 familias con sumas, cadena y fracciones se verifican sin muestreo", () => {
    for (let i = 1; i <= 40; i++) {
      const r = exacta(`(${i}*x+1)^2/${i}`);
      assert(verificarDerivadaReal(r.original, e(`${2*i}*x+2`), ctx, { reloj: () => 0 }), "derivada esperada");
    }
  });
});

describe("E18 · puertas de dominio, alcance y recursos", () => {
  test("agujeros y degeneraciones jamás entran como polinomios totales", () => {
    for (const s of ["x/x", "(x^2-1)/(x-1)", "x^0", "0*(1/x)", "0/0", "1/(x-x)"])
      igual(derivarPolinomioTexto(s).estado, "no-soportado", s);
  });
  test("potencias decimales, fraccionarias y funciones conservan su ruta", () => {
    for (const s of ["x^0.2", "x^(1/3)", "sin(x)", "log(x)", "sqrt(x)", "2^x", "x^a"])
      igual(derivarPolinomioTexto(s).estado, "no-soportado", s);
    igual(exacta("x^2.0").latex, "2x"); // entero exacto: misma operación en todo ℝ
    igual(derivadaLatex(["sin(x)"]), String.raw`f'\left(x\right) = \cos x`);
    igual(derivadaLatex(["sqrt(x)"]), String.raw`f'\left(x\right) = \frac{1}{2\sqrt{x}}\quad\text{si }x > 0`);
  });
  test("variables ajenas, ligaduras, ecuaciones y comandos no se adivinan", () => {
    for (const s of ["a*x", "y+x", "t^2", "x=2", String.raw`\int x dx`, String.raw`\evil{x}`, "x{0<x<1}"])
      igual(derivarPolinomioTexto(s).estado, "no-soportado", s);
  });
  test("grado, AST y texto cortan la admisión antes de expandir", () => {
    for (const s of ["(x+1)^9", "x^8*x", "1".repeat(25)+"*x", "x+".repeat(130)+"x", "(".repeat(20)+"x"+")".repeat(20)])
      igual(derivarPolinomioTexto(s).estado, "no-soportado", s);
  });
  test("operaciones agotadas conservan el operador y no degradan a mathjs", () => {
    const r = derivarPolinomioTexto("x^2", { presupuesto: { operaciones: 0 }, reloj: () => 0 });
    igual(r.estado, "conservada");
    assert(r.estado === "conservada" && r.operadorOriginal === "x^{2}", "operador exacto disponible");
  });
  test("cancelación y plazo común impiden publicar un resultado parcial", () => {
    igual(derivarPolinomioTexto("x^2", { cancelado: () => true }).estado, "conservada");
    let t = 0;
    igual(derivarPolinomioTexto("x^2", { presupuesto: { milisegundos: 4 }, reloj: () => t++ }).estado, "conservada");
  });
  test("la sesión aportada acumula extracción, prueba y salida sin reiniciar contadores", () => {
    const recursos = new RecursosExactos({ reloj: () => 0 });
    recursos.paso(17);
    igual(derivarPolinomioTexto("(2*x+1)^3", { recursos }).estado, "verificada");
    assert(recursos.estadisticas.operaciones > 17 && recursos.estadisticas.celdas > 0, "trabajo cargado al padre");
    const operaciones = recursos.estadisticas.operaciones;
    igual(derivarPolinomioTexto("(2*x+1)^3", { recursos }).estado, "verificada");
    assert(recursos.estadisticas.operaciones > operaciones, "no reutiliza ni reinicia el contador");
  });
  test("el presupuesto de una extracción no basta para publicar sin financiar la prueba", () => {
    const recursos = new RecursosExactos({ reloj: () => 0 });
    const extraido = ejecutarProveedorExacto({ operacion: "polinomio", expresion: e("x^2"), variable: "x" }, { recursos });
    igual(extraido.estado, "calculado");
    const operaciones = recursos.estadisticas.operaciones;
    assert(operaciones > 0, "referencia de coste de extracción");
    const presupuesto = new RecursosExactos({ reloj: () => 0, presupuesto: { operaciones } });
    igual(derivarPolinomioTexto("x^2", { recursos: presupuesto }).estado, "conservada");
    assert(presupuesto.falloSesion?.estado === "presupuesto", "agotamiento compartido hasta el verificador");
  });
  test("no ignora recursos agotados, cancelación ni reloj del padre", () => {
    const agotado = new RecursosExactos({ reloj: () => 0, presupuesto: { operaciones: 0 } });
    igual(derivarPolinomioTexto("x^2", { recursos: agotado }).estado, "conservada");
    assert(agotado.falloSesion !== undefined, "agotamiento queda registrado");
    igual(derivarPolinomioTexto("1", { recursos: agotado }).estado, "conservada");
    let cancelar = false;
    const cancelable = new RecursosExactos({ reloj: () => 0, cancelado: () => cancelar });
    cancelar = true;
    igual(derivarPolinomioTexto("x^2", { recursos: cancelable }).estado, "conservada");
    let tiempo = 0;
    const caducado = new RecursosExactos({ reloj: () => tiempo, presupuesto: { milisegundos: 2 } });
    tiempo = 2;
    igual(derivarPolinomioTexto("x^2", { recursos: caducado }).estado, "conservada");
    const reloj = () => 0, padre = new RecursosExactos({ reloj });
    igual(derivarPolinomioTexto("x^2", { recursos: padre, reloj }).estado, "verificada");
    igual(derivarPolinomioTexto("x^2", { recursos: padre, reloj: () => 0 }).estado, "conservada");
  });
  test("el consumidor no puede subir techos ni aceptar relojes inválidos", () => {
    igual(derivarPolinomioTexto("x^2", { presupuesto: { operaciones: 2000000 }, reloj: () => 0 }).estado, "verificada");
    igual(derivarPolinomioTexto("x^2", { reloj: () => NaN }).estado, "conservada");
    let t = 10;
    igual(derivarPolinomioTexto("x^2", { reloj: () => t-- }).estado, "conservada");
  });
  test("derivada alterada, dominio parcial e igualdad puntual se rechazan", () => {
    assert(!verificarDerivadaReal(e("x^2"), e("2*x+1"), ctx), "valor falso");
    assert(!verificarDerivadaReal(e("x^2"), e("2*x*x/x"), ctx), "agujero en el resultado");
    assert(!verificarDerivadaReal(e("x^2"), entero(0), { ...ctx, condiciones: { tipo: "comparacion", izquierda: simbolo("x"), operador: "=", derecha: entero(0) } }), "igualdad puntual");
    assert(!verificarDerivadaReal(e("x^2"), e("2*x"), { ...ctx, uso: "integrar" }), "operación ajena");
  });
  test("excepciones del consumidor se propagan como errores", () => {
    let lanzo = false;
    try { derivarPolinomioTexto("x^2", { cancelado: () => { throw Error("fallo real"); } }); }
    catch (error) { lanzo = (error as Error).message === "fallo real"; }
    assert(lanzo, "no se oculta un bug como presupuesto");
  });
});
