import { describe, test, assert, igual } from "../runner";
import { verificarValorBarrowTexto, verificarEquivalenciaReal, verificarPrimitivaRealGeneral, verificarImplicacionCondicionesDiferenciales, simbolo, leerEntradaSimbolica, verificarDerivadaGeneral, derivarGeneral } from "../../src/CAS/api";
import { evaluarArea, cuerpoAreaLatexExacto, cuerpoAreaLatex } from "../../src/host/analysis/areaIntegral";
import { integrarExpr } from "../../src/solver/integrar";
import { integralOperadorLatex, integralPrimitivaLatex } from "../../src/solver/integral";
import { equivalenciaExactaPresentacion } from "../../src/algebra/expr/equivalenciaExacta";
import { INTEGRAL_ESTRES_LOG_SIGNO, INTEGRANDO_ESTRES_REAL } from "../referencia/integrales-estres";
const ast = (s: string) => { const r = leerEntradaSimbolica(s, "lmath"); if (!r) throw new Error(s); return r.expresion; };

const fijo = { reloj: () => 0 };
describe("Barrow: reconocer un número no demuestra su exactitud", () => {
  test("la diferencia se verifica con límites escritos exactos", () => {
    for (const [primitiva, inferior, superior, propuesta] of [
      ["x^3/3", "0", "2", "8/3"], ["2*x^(1/2)", "0", "1", "2"],
      ["-cos(x)", "0", "pi", "2"], ["x", "1", "1+1/10^30", "1/10^30"],
    ]) igual(verificarValorBarrowTexto({ primitiva, inferior, superior, propuesta }, fijo).estado, "verificada", primitiva);
  });
  test("valores cercanos a cero, racionales y constantes no se elevan a igualdad", () => {
    for (const [primitiva, inferior, superior, propuesta] of [
      ["exp(x)", "0", "1/10^10", "0"], ["sin(x)", "0", "1/10^10", "0"],
      ["(2+1/10^10)*x", "0", "1", "2"], ["(pi+1/10^10)*x", "0", "1", "pi"],
      ["x", "1", "1+1/10^30", "0"], ["sqrt(x)", "-1", "1", "2"],
    ]) assert(verificarValorBarrowTexto({ primitiva, inferior, superior, propuesta }, fijo).estado !== "verificada", primitiva);
  });
  test("presupuestos, cancelación y parámetros libres conservan el resultado", () => {
    const p = { primitiva: "x^3/3", inferior: "0", superior: "2", propuesta: "8/3" };
    for (const opciones of [{ presupuesto: { operaciones: 0 } }, { presupuesto: { milisegundos: 0 } }, { cancelado: () => true }])
      igual(verificarValorBarrowTexto(p, opciones).estado, "conservada");
    igual(verificarValorBarrowTexto({ ...p, superior: "a" }, fijo).estado, "no-soportado");
  });
  test("el panel no publica ceros falsos para integrales positivas pequeñas", () => {
    for (const f of ["exp(x)", "cos(x)", "exp(-x^2)"]) {
      const s = `\\int_0^{0.0000000001} ${f} dx`, a = evaluarArea(s);
      assert(a?.tipo === "valor" && a.valor > 0, s);
      const r = cuerpoAreaLatexExacto(s, a);
      igual(r.conector, "\\approx", s);
      assert(r.cuerpo !== null && r.cuerpo !== "0" && r.cuerpo.includes("10^{-10}"), JSON.stringify(r));
    }
  });
  test("la presentación aproxima magnitudes pequeñas y grandes con TeX científico", () => {
    for (const valor of [1e-10, -1e-10, 1e30, -1e30]) {
      const r = cuerpoAreaLatex({ tipo: "valor", valor, impropia: false, aproximada: true });
      igual(r.conector, "\\approx"); assert(r.cuerpo.includes("\\times 10^{") && !/e[+-]?\d/.test(r.cuerpo), r.cuerpo);
    }
  });
  test("límites exactos diferentes que colapsan en binary64 requieren mayor precisión", () => {
    const s = String.raw`\int_1^{1.000000000000000000000000000001} exp(x) dx`;
    const a = evaluarArea(s);
    assert(a?.tipo === "fallo" && a.estado === "precision", JSON.stringify(a));
    igual(cuerpoAreaLatexExacto(s, a).cuerpo, null);
    const cero = evaluarArea(String.raw`\int_1^{1} exp(x) dx`);
    assert(cero?.tipo === "valor" && cero.valor === 0, "los límites iguales siguen siendo válidos");
  });
  test("las pruebas de equivalencia preservan los dominios antes de plegar constantes", () => {
    for (const [a, b] of [["0/x", "0"], ["0/(x-y)", "0"], ["0*sqrt(-1)", "0"],
      ["x/x", "1"], ["(1+1/10^20)*cos(x)", "cos(x)"]]) {
      igual(verificarEquivalenciaReal(ast(a), ast(b), fijo), false, a);
      igual(equivalenciaExactaPresentacion(a,b), false, a);
    }
    assert(equivalenciaExactaPresentacion("sqrt(2)*sqrt(3)*x", "sqrt(6)*x"), "radicales exactos equivalentes");
    for(const s of ["2^(1/0)","(-2)^a"])
      igual(verificarImplicacionCondicionesDiferenciales([],[{tipo:"noCero",expr:ast(s)}],fijo),false,"el exponente también debe estar definido: "+s);
  });
  test("los logaritmos enteros se comprueban mediante potencias racionales", () => {
    for (const [a, b] of [["log(8,2)", "3"], ["log(1/8,2)", "-3"], ["log(8,1/2)", "-3"]])
      assert(verificarEquivalenciaReal(ast(a),ast(b),fijo), a);
    for (const a of ["log(8+1/10^10,2)", "log(-8,2)", "log(8,1)"])
      igual(verificarEquivalenciaReal(ast(a),ast("3"),fijo), false, a);
  });
  test("la presentación local exige límites exactos separados del polo", () => {
    igual(equivalenciaExactaPresentacion("1/(x^-3)","x^3"),false);
    for(const [inferior,superior] of [["1","2"],["2","1"],["-2","-1"]])
      assert(equivalenciaExactaPresentacion("1/(x^-3)","x^3",{variable:"x",inferior,superior}),inferior);
    for(const [inferior,superior] of [["0","2"],["-1","1"],["-1/10^30","1/10^30"]])
      igual(equivalenciaExactaPresentacion("1/(x^-3)","x^3",{variable:"x",inferior,superior}),false,inferior);
  });
  test("la limpieza de primitivas conserva coeficientes pequeños y su operador", () => {
    for (const n of [10, 12, 20]) {
      const e = `(1+1/10^${n})*sin(x)`, fuente = `\\int_0^{pi} ${e} dx`, p = integrarExpr(e);
      assert(p !== null, e);
      const f = ast(p!), d = derivarGeneral(f,"x",1,fijo);
      assert(d.estado === "calculado" && verificarDerivadaGeneral(f,"x",1,{...d.valor,derivada:ast(e)},fijo), p!);
      const op = integralOperadorLatex(fuente), barrow = integralPrimitivaLatex(fuente);
      assert(op.includes(String(n)) && barrow !== null && barrow.includes(String(n)), op + " · " + barrow);
      igual(cuerpoAreaLatexExacto(fuente).conector, "\\approx", "no confundir 2+epsilon con 2");
    }
  });
  test("las pendientes afines racionales y casi enteras se mantienen exactas", () => {
    for (const pendiente of ["1/3", "7/11", "1+1/10^10", "1+1/10^20", "1+18/10^12", "1-19/10^13"]) {
      const e = `sin((${pendiente})*x)`, p = integrarExpr(e);
      assert(p !== null, e); const f = ast(p!), d = derivarGeneral(f,"x",1,fijo);
      assert(d.estado === "calculado" && verificarDerivadaGeneral(f,"x",1,{...d.valor,derivada:ast(e)},fijo), p!);
      const tex = integralPrimitivaLatex(`\\int_0^1 ${e} dx`), cuerpo = tex?.match(/^\\left\[(.*)\\right\]_/);
      assert(!!cuerpo, String(tex));
      const impresa = ast(cuerpo![1]), di = derivarGeneral(impresa,"x",1,fijo);
      assert(di.estado === "calculado" && verificarDerivadaGeneral(impresa,"x",1,{...di.valor,derivada:ast(e)},fijo), String(tex));
    }
  });
  test("una primitiva alterada no autoriza un valor exacto para el integrando original", () => {
    igual(verificarValorBarrowTexto({ primitiva: "-cos(x)", integrando: "(1+1/10^10)*sin(x)",
      inferior: "0", superior: "pi", propuesta: "2" },fijo).estado, "conservada");
  });
  test("la identidad de primitiva usa ramas y radicales exactos, incluso con coeficiente negativo", () => {
    const p=ast("6/(x^(1/2)*(2*sqrt(6)-6*sqrt(2)))"),f=ast("-0.25/((6^(-0.5)-2^(-0.5))*x^1.5)"),condiciones=[{tipo:"positivo" as const,expr:simbolo("x")}];
    assert(verificarPrimitivaRealGeneral(p,f,"x",condiciones,fijo),"identidad racional en sqrt(x), sqrt(2) y sqrt(6)");
    igual(verificarPrimitivaRealGeneral(p,ast("1.00000000000000000001*(-0.25)/((6^(-0.5)-2^(-0.5))*x^1.5)"),"x",condiciones,fijo),false);
    igual(verificarPrimitivaRealGeneral(ast("x^3/3"),ast("x^2"),"x",[],{presupuesto:{operaciones:0}}),false);
    assert(verificarPrimitivaRealGeneral(ast("40*x^(7/2)/(343*sqrt(14)-27*sqrt(6))"),ast("8.75/((3.5^3.5-1.5^3.5)*x^(-2.5))"),"x",condiciones,fijo),"raíces equivalentes escritas con radicandos racionales distintos");
    igual(verificarValorBarrowTexto({primitiva:"6/(x^(1/2)*(2*sqrt(6)-6*sqrt(2)))",integrando:"-0.25/((6^(-0.5)-2^(-0.5))*x^1.5)",inferior:"2",superior:"6",propuesta:"1/2"},fijo).estado,"verificada");
  });
  test("la integral de estrés original conserva el diagnóstico de dominio", () => {
    const a = evaluarArea(INTEGRAL_ESTRES_LOG_SIGNO);
    assert(a?.tipo === "etiqueta" && a.etiqueta === "Fuera de dominio", JSON.stringify(a));
    igual(cuerpoAreaLatexExacto(INTEGRAL_ESTRES_LOG_SIGNO,a).cuerpo,null);
    igual(integralPrimitivaLatex(INTEGRAL_ESTRES_LOG_SIGNO),null);
  });
  test("una variante de estrés real distingue cálculo aproximado y agotamiento", () => {
    for (const superior of ["1.0625", "5"]) {
      const s = `\\int_1^{${superior}} ${INTEGRANDO_ESTRES_REAL} dx`, a = evaluarArea(s);
      assert(a?.tipo === "valor" || a?.tipo === "fallo" && ["presupuesto","precision"].includes(a.estado), JSON.stringify(a));
      const r = cuerpoAreaLatexExacto(s,a);
      if (a?.tipo === "valor") { assert(a.valor < 0, "signo del integrando"); igual(r.conector,"\\approx"); }
      else igual(r.cuerpo,null);
    }
  });
});
