import { describe, test, assert, igual } from "../runner";
import { leerEntradaSimbolica, simplificarElementalTexto, verificarTrayectoria, verificarCandidato,
  LIMITES_SIMBOLICOS, integrarCuadradoAfin, verificarPrimitivaCuadradoAfin, integrarCuadradoAfinTexto,
  racionales, entero, producto, derivarCuadradoAfin, derivarCuadradoAfinTexto, verificarDerivadaCuadradoAfin,
  type PrimitivaCuadradoAfin, type DerivadaCuadradoAfin } from "../../src/CAS/api";
import { simplificarEcuaciones } from "../../src/algebra/simplificar";
import { integralPrimitivaLatex } from "../../src/solver/integral";
import { derivarExpr, derivarEcuacion, derivadaLatex } from "../../src/solver/derivar";
import { compilarFuncion } from "../../src/algebra/evaluador";
const leer = (s: string) => leerEntradaSimbolica(s, "matematico")!.expresion;
const contexto = { uso: "presentar" as const, variable: "x", supuestos: [] };
const fijo = { reloj: () => 0 };

describe("Cuadrados polinómicos reales y primitivas a través del cero", () => {
  test("extrae cuadrados racionales sin perder el valor absoluto", () => {
    for (const [s, esperado] of [["sqrt(9*x^2)", "(3*abs(x))"], ["sqrt(36*x^4)", "(6*(x^2))"],
      ["sqrt(4*x^2+12*x+9)", "abs(((2*x)+3))"], ["sqrt((x/3-2)^4)", "((((1/3)*x)+(-2))^2)"]]) {
      const r = simplificarElementalTexto(s, fijo);
      assert(r.estado === "verificada", s); if (r.estado !== "verificada") continue;
      igual(r.texto, esperado, s);
      assert(verificarTrayectoria(leer(s), r.trayectoria, contexto), s);
    }
  });
  test("la prueba acepta el cuadrado ofrecido por multiplicación y rechaza signos falsos", () => {
    const source = leer("sqrt(4*x^2+12*x+9)");
    for (const [destino, bueno] of [["abs(2*x+3)", true], ["2*x+3", false], ["-abs(2*x+3)", false],
      ["abs(2*x-3)", false], ["abs(2*x+3)+1", false], ["abs(2*y+3)", false]] as const) {
      igual(verificarCandidato(source, { transformacion: "raiz-cuadrado", ley: "raiz-cuadrado", ruta: [], resultado: leer(destino) }, contexto).estado === "demostrada", bueno, destino);
    }
  });
  test("no fabrica cuadrados a partir de intervalos, aproximaciones ni casi cuadrados", () => {
    for (const s of ["sqrt(4*x^2+12*x+9+1/10000000000000000)", "sqrt(-9*x^2)", "sqrt(9*x^3)", "sqrt(2*x^2)"])
      assert(!simplificarElementalTexto(s, fijo).estado.includes("verificada"), s);
  });
  test("conserva exclusiones originales y las identidades estructurales parciales", () => {
    for (const s of ["sqrt((x-1)^4/(x-1)^2)", "sqrt(0/x+9*x^2)", "sqrt(x^0*9*x^2)"])
      assert(simplificarElementalTexto(s, fijo).estado !== "verificada", s);
    for (const s of ["sqrt(sin(x)^2)", "sqrt((1/x)^2)"]) {
      const r = simplificarElementalTexto(s, fijo);
      assert(r.estado === "verificada", s);
      if (r.estado === "verificada") assert(verificarTrayectoria(leer(s), r.trayectoria, contexto), s);
    }
  });
  test("los límites de grado y bits conservan lo no admitido", () => {
    const p = { ...LIMITES_SIMBOLICOS, bits: 16 };
    igual(verificarCandidato(leer("sqrt(9*x^2)"), { transformacion: "raiz-cuadrado", ley: "raiz-cuadrado", ruta: [],
      resultado: leer("999999999999*abs(x)") }, contexto, p).estado, "rechazada");
    igual(simplificarElementalTexto("sqrt(9*x^2)", { cancelado: () => true }).estado, "conservada");
  });
  test("el panel usa la nueva regla con reloj real y permanece idempotente", () => {
    for (const s of ["sqrt(9*x^2)", "sqrt(4*x^2+12*x+9)", "sqrt(36*x^4)"]) {
      const texto = simplificarEcuaciones([s])[0]; assert(!texto.includes("sqrt"), texto);
      igual(simplificarEcuaciones([texto])[0], texto, "panel idempotente");
    }
  });
  test("la primitiva exacta cruza el cero del valor absoluto", () => {
    for (const [s, inferior, superior, valor] of [["sqrt(9*x^2)", "-2", "1", "15/2"],
      ["sqrt(4*x^2+12*x+9)", "-2", "1", "13/2"], ["-2*sqrt(4*x^2+12*x+9)", "-2", "1", "-13"],
      ["sqrt(4*x^2+12*x+9)", "1", "-2", "-13/2"]]) {
      const r = integrarCuadradoAfinTexto(s, [inferior, superior], fijo);
      assert(r.estado === "verificada", s); if (r.estado !== "verificada") continue;
      igual(racionales.aTexto(r.valor!), valor);
      assert(verificarPrimitivaCuadradoAfin(leer(s), "x", r.certificado, fijo), s);
    }
  });
  test("trata pendiente nula, raíz idénticamente cero y escala nula sin dividir por cero", () => {
    for (const [s, valor] of [["sqrt(0*x^2+9)", "9"], ["sqrt(0*x^2)", "0"], ["0*sqrt(4*x^2+12*x+9)", "0"]]) {
      const r = integrarCuadradoAfinTexto(s, ["-2", "1"], fijo);
      assert(r.estado === "verificada", s); if (r.estado === "verificada") igual(racionales.aTexto(r.valor!), valor);
    }
    igual(integrarCuadradoAfinTexto("0*sqrt(-x^2)", ["-2", "1"], fijo).estado, "no-soportado");
  });
  test("rechaza una primitiva válida a un solo lado del punto de cambio de signo", () => {
    const e = leer("sqrt(9*x^2)"), r = integrarCuadradoAfin(e, "x", fijo);
    assert(r.estado === "calculado", "primitiva calculada"); if (r.estado !== "calculado") return;
    for (const s of ["3*x^2/2", "-3*x^2/2", "3*x*abs(x)", "(3*x*abs(x))/2+1/x"])
      assert(!verificarPrimitivaCuadradoAfin(e, "x", { ...r.valor, primitiva: leer(s) }, fijo), s);
    assert(verificarPrimitivaCuadradoAfin(e, "x", { ...r.valor, primitiva: leer("3*x*abs(x)/2") }, fijo), "primitiva global");
  });
  test("certificados alterados no cambian la fuente, escala, variable o rama", () => {
    const e = leer("sqrt(4*x^2+12*x+9)"), r = integrarCuadradoAfin(e, "x", fijo);
    assert(r.estado === "calculado", "certificado calculado"); if (r.estado !== "calculado") return;
    const v = r.valor;
    for (const falso of [{ ...v, coeficiente: racionales.rac(2n) }, { ...v, raiz: [racionales.rac(4n), racionales.rac(2n)] },
      { ...v, primitiva: producto([entero(-1), v.primitiva]) }, { ...v, variable: "y" }, { ...v, dominio: "complejo" }])
      assert(!verificarPrimitivaCuadradoAfin(e, "x", falso as PrimitivaCuadradoAfin, fijo), "certificado alterado");
    assert(!verificarPrimitivaCuadradoAfin(leer("sqrt(4*x^2+12*x+10)"), "x", v, fijo), "fuente alterada");
  });
  test("dominio con agujeros y límites no racionales quedan fuera del proveedor nuevo", () => {
    for (const s of ["sqrt((x-1)^2/(x-1)^2)", "sqrt(0/x+9*x^2)", "sqrt(4*x^2+12*x+10)", "sqrt((x^2+1)^2)"])
      igual(integrarCuadradoAfinTexto(s, ["-2", "1"], fijo).estado, "no-soportado", s);
    igual(integrarCuadradoAfinTexto("sqrt(9*x^2)", ["0", "pi"], fijo).estado, "no-soportado");
  });
  test("presupuesto y cancelación no publican resultados parciales", () => {
    for (const presupuesto of [{ operaciones: 0 }, { bits: 1 }, { celdas: 0 }, { nodos: 0 }, { grado: 0 }, { milisegundos: 0 }]) {
      const r = integrarCuadradoAfinTexto("sqrt(9*x^2)", ["-1", "1"], { ...fijo, presupuesto });
      assert(r.estado === "conservada" && r.causa === "presupuesto", JSON.stringify(presupuesto));
    }
    const r = integrarCuadradoAfinTexto("sqrt(9*x^2)", undefined, { cancelado: () => true });
    assert(r.estado === "conservada" && r.causa === "cancelado", "cancelación explícita");
  });
  test("formato aproximado, polos y signos cambiados no sustituyen la primitiva exacta", () => {
    for (const propuesta of ["x^2", "0.3333333333333333*x*abs(x)", "(3*x*abs(x))/2+1/x", "-(3*x*abs(x))/2"]) {
      const r = integrarCuadradoAfinTexto("sqrt(9*x^2)", undefined, fijo, () => ({ texto: propuesta, latex: propuesta }));
      assert(r.estado === "verificada", propuesta); if (r.estado === "verificada") assert(!r.texto.includes(propuesta), propuesta);
    }
  });
  test("Barrow del consumidor mantiene un valor absoluto y una fracción exacta", () => {
    const p = integralPrimitivaLatex("\\int_{-2}^{1} sqrt(9*x^2) dx");
    assert(!!p && p.includes("\\left|") && p.includes("\\frac{3x"), String(p));
  });
  test("la misma sesión devuelve Barrow con extremos exactos y orientación", () => {
    const r = integrarCuadradoAfinTexto("1.2*sqrt(0.0625*x^2-0.25*x+0.25)", ["1", "-2"], fijo);
    assert(r.estado === "verificada", "primitiva decimal exacta"); if (r.estado !== "verificada") return;
    igual(racionales.aTexto(r.valor!), "-9/4");
    igual(r.barrowLatex, `\\left[${r.latex}\\right]_{1}^{-2}`);
    assert(verificarPrimitivaCuadradoAfin(leer("1.2*sqrt(0.0625*x^2-0.25*x+0.25)"), "x", r.certificado, fijo), "Barrow verificado");
  });
  test("la derivada de un radical constante degenerado conserva su dominio", () => {
    igual(derivarExpr("sqrt(0*x^2)"), "0");
    igual(derivarExpr("0*sqrt(4*x^2+12*x+9)"), "0");
    assert(derivarExpr("0*sqrt(-1)") !== "0", "cero por indefinido no es cero");
    assert(derivarExpr("sqrt(0/x)") !== "0", "no borrar la exclusión de cero");
  });
  test("el testigo local de una raíz sobrevive al aplanado del producto padre", () => {
    for (const s of ["8.07*sqrt((-7.46)^2*x^2)", "1+8.07*sqrt((-7.46)^2*x^2)", "y*sqrt(9*x^2)"]) {
      const r = simplificarElementalTexto(s, fijo);
      assert(r.estado === "verificada", s); if (r.estado !== "verificada") continue;
      assert(!r.texto.includes("sqrt"), r.texto);
      assert(verificarTrayectoria(leer(s), r.trayectoria, contexto), "testigo local del radical");
      const paso = r.trayectoria.pasos.find(p => p.propuesta.ley === "raiz-cuadrado");
      assert(!!paso?.propuesta.subresultado, "testigo retenido");
      if (paso) igual(verificarCandidato(paso.origen, { ...paso.propuesta, subresultado: entero(0) }, contexto).estado, "rechazada");
    }
  });
  test("el paso de una identidad elemental a un polinomio conserva su formato", () => {
    const r = simplificarElementalTexto("abs(y)^2", { reloj: () => 13 });
    assert(r.estado === "verificada", "potencia par del módulo"); if (r.estado !== "verificada") return;
    for (const s of [r.texto, "abs(y)^2", "sqrt(36*x^4)"]) {
      const p = simplificarEcuaciones([s])[0];
      igual(simplificarEcuaciones([p])[0], p, "escritor polinómico estable");
      if (s !== "sqrt(36*x^4)") igual(p, "y ^ 2");
    }
  });
  test("la derivada afín tiene dominio completo salvo la cúspide exacta", () => {
    for (const source of ["sqrt(9*x^2)", "-2*sqrt(4*x^2+12*x+9)", "sqrt((x/4-1/2)^2)"]) {
      const r = derivarCuadradoAfinTexto(source, fijo);
      assert(r.estado === "verificada" && !!r.certificado, source); if (r.estado !== "verificada" || !r.certificado) continue;
      const v = r.certificado;
      assert(verificarDerivadaCuadradoAfin(leer(source), "x", v, fijo), source);
      assert(!r.texto.includes("sqrt") && r.latex.includes("\\ne"), r.latex);
      assert(v.dominio.tipo === "excepto-punto", "punto de no diferenciabilidad");
      if (v.dominio.tipo === "excepto-punto") {
        const z = racionales.aNumero(v.dominio.punto), f = compilarFuncion(r.texto, "x");
        assert(!Number.isFinite(f(z) as number), "el cociente no se extiende a la cúspide");
        for (const t of [-1, 1]) assert(Number.isFinite(f(z + t) as number), "ambos lados definidos");
      }
    }
  });
  test("el verificador diferencial rechaza el signo, la cúspide o el denominador alterados", () => {
    const e = leer("sqrt(9*x^2)"), r = derivarCuadradoAfin(e, "x", fijo);
    assert(r.estado === "calculado", "derivada calculada"); if (r.estado !== "calculado") return;
    for (const s of ["3", "-3*x/abs(x)", "6*x/abs(x)", "3*sign(x)", "3*x/abs(x-1)", "3*x/abs(x)+0/(x-1)"])
      assert(!verificarDerivadaCuadradoAfin(e, "x", { ...r.valor, derivada: leer(s) }, fijo), s);
    for (const cambio of [{ ...r.valor, dominio: { tipo: "real-completo" } },
      { ...r.valor, dominio: { tipo: "excepto-punto", punto: racionales.rac(1n) } }, { ...r.valor, variable: "y" }])
      assert(!verificarDerivadaCuadradoAfin(e, "x", cambio as DerivadaCuadradoAfin, fijo), "dominio alterado");
    assert(verificarDerivadaCuadradoAfin(e, "x", { ...r.valor, derivada: leer("3*x/abs(-x)") }, fijo), "testigo equivalente");
  });
  test("las degeneraciones diferenciales y las capacidades no admitidas se distinguen", () => {
    for (const s of ["sqrt(0*x^2)", "sqrt(0*x^2+9)", "0*sqrt(4*x^2+12*x+9)"]) {
      const r = derivarCuadradoAfinTexto(s, fijo);
      assert(r.estado === "verificada", s); if (r.estado !== "verificada") continue;
      igual(r.texto, "0"); igual(r.certificado?.dominio.tipo, "real-completo");
    }
    for (const s of ["sqrt(2*x^2)", "0*sqrt(-x^2)", "sqrt(0/x+9*x^2)", "sqrt((x^2+1)^2)"])
      igual(derivarCuadradoAfinTexto(s, fijo).estado, "no-soportado", s);
    for (const presupuesto of [{ operaciones: 0 }, { nodos: 0 }, { bits: 1 }, { milisegundos: 0 }])
      igual(derivarCuadradoAfinTexto("sqrt(9*x^2)", { ...fijo, presupuesto }).estado, "conservada");
    igual(derivarCuadradoAfinTexto("sqrt(9*x^2)", { cancelado: () => true }).estado, "conservada");
  });
  test("la curva nativa y MathJax usan el nuevo proveedor sin alterar el contrato legado", () => {
    const s = "sqrt(x^2)", curva = derivarEcuacion(s);
    assert(!!curva && !curva.includes("sqrt"), String(curva));
    assert(derivadaLatex([s]).includes("\\ne 0"), "condición visible");
    igual(derivarExpr(s), "x / sqrt(x ^ 2)", "dorado legado preservado");
    const f = compilarFuncion(derivarEcuacion("sqrt((7.68*x+3.34)^2)")!, "x"), z = -3.34 / 7.68;
    for (const h of [-1e-9, -1e-12, 1e-12, 1e-9])
      assert(Math.abs((f(z + h) as number) - Math.sign(h) * 7.68) < 1e-10, "sin picos numéricos cerca de la cúspide");
  });
});
