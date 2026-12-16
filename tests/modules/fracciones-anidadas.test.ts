import { describe, test, assert, igual } from "../runner";
import { plazoSeguridad } from "../../src/CAS/api";
import { simplificarRacionalTexto, presentarRacionalTexto, LIMITES_SIMPLIFICACION_RACIONAL_TEXTO, presentarProductoCocientesTexto, leerEntradaSimbolica, verificarEquivalenciaReal, normalizarInversosDeProducto, iguales, expresionExactaLatex, entero, aplicacion, simbolo, expandirPolinomioTexto } from "../../src/CAS/api";
import { integralOperadorLatex } from "../../src/CAS/api-legado";
import compuesta from "../referencia/integrando-fraccion-compuesta.json";
import formal from "../referencia/integrando-fraccion-compuesta-formal.json";
import { simplificarEcuaciones, simplificarBloqueLatex } from "../../src/algebra/simplificar";
import { dividirEcuaciones } from "../../src/engine/parsing/dividirEcuaciones";
const fijo = { reloj: () => 0 };
// Presentation after completion is distinct from legitimate cold-budget source
// preservation. Control only these synchronous format regressions; resource
// tests below and the real-clock consumer benchmarks retain their own clocks.
function conRelojFijo(comprobar: () => void): void {
  const original = Object.getOwnPropertyDescriptor(globalThis, "performance");
  if (!original) throw new Error("performance debe existir para la prueba");
  try {
    Object.defineProperty(globalThis, "performance", { configurable: true, value: { now: () => 0 } });
    comprobar();
  } finally { Object.defineProperty(globalThis, "performance", original); }
}
const fraccion = (s: string) => {
  const r = simplificarRacionalTexto(s, fijo);
  if (r.estado !== "verificada") throw new Error(`${s}: ${r.motivo}`);
  return r;
};
describe("Fracciones anidadas exactas en el panel productivo", () => {
  for (const fuente of [
    "((x+3)^2-(17/12)^2)/(x+3-17/12)",
    "((x-4)^2-(3/8)^2)/(x-4-3/8)",
    "((x-4)^2-(15/6)^2)/(x-4-15/6)",
    "((x-2)^2-(16/9)^2)/(x-2-16/9)",
  ]) test(`el cociente con hueco no alterna de formato (reloj controlado): ${fuente}`, () => conRelojFijo(() => {
    const texto = simplificarEcuaciones([fuente])[0];
    igual(simplificarEcuaciones([texto])[0], texto, "segunda simplificación");
    const comprobada = simplificarRacionalTexto(fuente, fijo, () => texto);
    igual(comprobada.estado, "verificada", "identidad y exclusiones exactas");
    if (comprobada.estado === "verificada") igual(comprobada.texto, texto, "propuesta admitida");
    const latex = simplificarBloqueLatex([fuente]);
    igual(simplificarBloqueLatex([texto]), latex, "LaTeX publicado estable");
  }));
  test("el integrando trascendente se reduce a x^7 con el LaTeX formal solicitado", () => {
    const r = presentarProductoCocientesTexto(compuesta.integrand, fijo);
    igual(r.estado, "calculado"); if (r.estado !== "calculado") return;
    igual(r.valor.latex, formal.latex);
    assert(!r.valor.latex.includes("\\cdot"), "multiplicación implícita convencional");
    assert(!r.valor.latex.includes("x^{-10}"), "el dominio permite eliminar el denominador Laurent");
    assert(!/approx|pot_|operatorname/.test(r.valor.latex), "notación matemática convencional");
    const original = leerEntradaSimbolica(compuesta.integrand, "lmath")!.expresion;
    for (const s of [r.valor.texto, r.valor.latex]) {
      const e = leerEntradaSimbolica(s, "lmath"); assert(!!e, "salida legible");
      assert(verificarEquivalenciaReal(original, e!.expresion, fijo), "valor y dominios exactos");
    }
    const latex = integralOperadorLatex(compuesta.source);
    assert(latex.includes(formal.latex), "la integral muestra la misma forma certificada");
    assert(latex.startsWith("\\int_{-1}^{1}"), "no altera los límites para esconder el dominio inválido");
    igual(simplificarBloqueLatex([compuesta.integrand]), "f(x)=" + formal.latex);
    const texto = simplificarEcuaciones([compuesta.integrand])[0];
    assert(!texto.includes("potenciaReal"), "texto convencional compatible con los consumidores");
    assert(verificarEquivalenciaReal(original, leerEntradaSimbolica(texto, "lmath")!.expresion, fijo), "gráfica conserva valor y dominio");
    igual(simplificarBloqueLatex([texto]), "f(x)=" + formal.latex, "presentación idempotente");
  });
  test("solo limpia Laurent cuando la salida demuestra los huecos originales", () => {
    const e = (s: string) => leerEntradaSimbolica(s, "lmath")!.expresion;
    for (const [a,b] of [["(sin(x)/(x^-2+1))/x","x*sin(x)/(1+x^2)"],
      ["(cos(x)/(x^-2+1))/x","x*cos(x)/(1+x^2)"],
      ["(ln(1+x)/(x^-2+1))/x","x*ln(1+x)/(1+x^2)"]])
      assert(!verificarEquivalenciaReal(e(a),e(b),fijo), "el candidato rellena cero: "+a);
    const source = "(ln(x)/(x^-2+1))/x", r = presentarProductoCocientesTexto(source,fijo);
    igual(r.estado,"calculado"); if(r.estado!=="calculado")return;
    assert(!r.valor.latex.includes("x^{-2}"),"ln(x) ya excluye el origen");
    assert(verificarEquivalenciaReal(e(source),e(r.valor.latex),fijo),"identidad y dominio comprobados");
    assert(!verificarEquivalenciaReal(e(source),e("-x*ln(x)/(1+x^2)"),fijo),"rechaza el signo alterado");
    assert(!verificarEquivalenciaReal(e(source),e("x^2*ln(x)/(1+x^2)"),fijo),"rechaza el exponente alterado");
  });
  test("la multiplicación implícita no fusiona números, nombres ni comandos", () => {
    for (const source of ["6*pi^pi","2*3","pi*x","x*y","2*x","x*2"]) {
      const e=leerEntradaSimbolica(source,"lmath")!.expresion;
      const latex=expresionExactaLatex(e,{notacionLMath:true,multiplicacionImplicita:true});
      const vuelta=leerEntradaSimbolica(latex,"lmath"); assert(!!vuelta,"LaTeX legible: "+latex);
      assert(verificarEquivalenciaReal(e,vuelta!.expresion,fijo),"factores inequívocos: "+latex);
      if(source==="6*pi^pi")igual(latex,"6\\pi^{\\pi}");
      if(source==="2*3")igual(latex,"2\\cdot 3");
    }
  });
  test("las potencias exactas conservan coeficientes diminutos y relaciones cuadráticas", () => {
    const e = (s: string) => leerEntradaSimbolica(s, "lmath")!.expresion;
    const denominator = 10000000000000000000001n;
    assert(verificarEquivalenciaReal(e(`(x/${denominator})^17`),e(`x^17/${denominator**17n}`),fijo),"coeficiente exacto sin redondear ni desaparecer");
    for(const exponent of [2,8,16]) {
      const value=6n**BigInt(exponent/2);
      assert(verificarEquivalenciaReal(e(`(sqrt(2)*sqrt(3))^${exponent}`),e(String(value)),fijo),"relaciones cuadráticas exactas");
      assert(verificarEquivalenciaReal(e(`(sqrt(2)*sqrt(3))^(-${exponent})`),e(`1/${value}`),fijo),"potencia negativa exacta");
    }
    const binomial = "x^16+16*x^15+120*x^14+560*x^13+1820*x^12+4368*x^11+8008*x^10+11440*x^9+12870*x^8+11440*x^7+8008*x^6+4368*x^5+1820*x^4+560*x^3+120*x^2+16*x+1";
    assert(verificarEquivalenciaReal(e("(x+1)^16"),e(binomial),fijo),"potencia no monomial mediante el mismo campo exacto");
  });
  test("agrupar inversos es seguro; eliminar un inverso de inverso sigue perdiendo un hueco", () => {
    const e = (s: string) => leerEntradaSimbolica(s, "lmath")!.expresion;
    assert(iguales(normalizarInversosDeProducto(e("1/(x*y)")), normalizarInversosDeProducto(e("(1/x)*(1/y)"))), "misma forma multiplicativa");
    for (const [a, b] of [["1/(1/x)", "x"], ["x/x", "1"], ["0/(x*y)", "0"], ["(x^2-1)/(x-1)", "x+1"], ["sqrt(x)*sqrt(x)", "x"], ["0*log(-1,e)", "0"]])
      assert(!verificarEquivalenciaReal(e(a), e(b), fijo), `rechaza el dominio alterado: ${a}`);
    assert(verificarEquivalenciaReal(e("(sin(x)/y)/z"), e("sin(x)/(y*z)"), fijo), "aplana sin cancelación");
    igual(presentarProductoCocientesTexto("1/(1/x)", fijo).estado, "no-soportado");
  });
  test("la notación convencional no cambia potencias principales de bases negativas", () => {
    const e = leerEntradaSimbolica("potenciaReal(-32,1/5)", "lmath")!.expresion;
    assert(expresionExactaLatex(e, { notacionLMath: true }).includes("\\operatorname{pot}"), "rama principal explícita");
    igual(expresionExactaLatex(aplicacion("nthRoot", [simbolo("x"), entero(100)]), { notacionLMath: true }), "\\sqrt[100]{x}");
  });
  test("el aplanado conserva cancelación y presupuestos como resultados tipados", () => {
    igual(presentarProductoCocientesTexto(compuesta.integrand, { cancelado: () => true }).estado, "cancelado");
    for (const presupuesto of [{ operaciones: 0 }, { bits: 4 }, { celdas: 1 }, { milisegundos: 0 }])
      igual(presentarProductoCocientesTexto(compuesta.integrand, { ...fijo, presupuesto }).estado, "presupuesto");
    igual(presentarProductoCocientesTexto("(1e999999999/x)/y", fijo).estado, "presupuesto");
    let t = 0;
    igual(presentarProductoCocientesTexto(compuesta.integrand, { reloj: () => t += 5 }).estado, "presupuesto");
  });
  test("el cociente profundo con raíces perfectas y potencias negativas da 9/5", () => {
    const entrada = String.raw`\frac{\frac{\frac{\frac{\frac{\frac{7}{3}}{\frac{14}{9}}}{\frac{\frac{5}{2}}{\frac{15}{8}}}}{\frac{\frac{\frac{11}{6}}{\frac{22}{15}}}{\frac{\frac{9}{4}}{\frac{27}{16}}}}}{\frac{\frac{\frac{\sqrt{144}}{\sqrt{81}}}{\frac{2^{-3}}{4^{-2}}}}{\frac{\frac{3^4}{9^2}}{\frac{\sqrt[3]{216}}{\sqrt{36}}}}}
}{\frac{\frac{\frac{\frac{2}{3}}{\frac{4}{9}}}{\frac{\frac{5}{7}}{\frac{15}{14}}}}{\frac{\frac{\frac{8}{11}}{\frac{16}{33}}}{\frac{\frac{9}{10}}{\frac{27}{20}}}}}`;
    // Independently reduced blocks: (9/8)/(15/16), then divide by 2/3
    // and by (9/4)/(9/4). Every original denominator is nonzero.
    const texto = simplificarEcuaciones([entrada])[0];
    assert(/^9\s*\/\s*5$/.test(texto), texto);
    igual(simplificarBloqueLatex([entrada]), String.raw`f(x)=\frac{9}{5}`);
    const ecuaciones = dividirEcuaciones(entrada);
    igual(ecuaciones.length, 1, "la entrada literal del bloque conserva la fracción completa");
    igual(simplificarBloqueLatex(ecuaciones), String.raw`f(x)=\frac{9}{5}`);
    igual(simplificarEcuaciones([texto])[0], texto, "simplificación idempotente");
  });
  test("una fracción continua constante no se decimaliza silenciosamente", () => {
    const entrada = "1/((8/5)+1/((17/14)+1/((8/5)+(17/14))))";
    const f = fraccion(entrada).fraccion;
    igual(f.numerador.length, 1); igual(f.numerador[0].n, 21645n); igual(f.numerador[0].d, 48422n);
    const panel = simplificarEcuaciones([entrada])[0], v = fraccion(panel).fraccion;
    igual(v.numerador[0].n, 21645n); igual(v.numerador[0].d, 48422n);
    assert(simplificarBloqueLatex([entrada]).includes("48422"), "fracción exacta visible");
  });
  test("la suma finita de fracciones anidadas conserva su cociente exacto", () => {
    const entrada = "1/(8+1/(5+1/17))-1/(8+2/(5+2/17))+1/(8+3/(5+3/17))";
    for (const s of [entrada, simplificarEcuaciones([entrada])[0]]) {
      const f = fraccion(s).fraccion;
      igual(f.numerador[0].n, 1855207n); igual(f.numerador[0].d, 15542430n);
    }
  });
  test("no desplaza el polo al convertir 15/9 a un decimal cercano", () => {
    const fuente = "(0.863602938426705*x+17/12)/(x+15/9)";
    const r = simplificarRacionalTexto(fuente, fijo, () => "(0.863602938426705*x+1.4166666666666667)/(x+1.6666666666666667)");
    igual(r.estado, "verificada"); if (r.estado !== "verificada") return;
    assert(!r.texto.includes("6666666666666667"), "propuesta aproximada rechazada");
    const f = fraccion(simplificarEcuaciones([fuente])[0]).fraccion;
    igual(f.denominador[0].n, 5n); igual(f.denominador[0].d, 3n);
    igual(f.numerador[1].n, 172720587685341n); igual(f.numerador[1].d, 200000000000000n);
  });
  test("cancelaciones de una suma no introducen 26.999999999999996", () => {
    const fuente = "1/(1/(x+3))+(17/12)/(x+3)-(17/12)/(x+3)";
    const r = fraccion(simplificarEcuaciones([fuente])[0]);
    igual(r.fraccion.numerador.length, 2); igual(r.fraccion.numerador[0].n, 3n); igual(r.fraccion.numerador[1].n, 1n);
    assert(r.fraccion.exclusiones.some(p => p.length === 2 && p[0].n === 3n), "hueco -3 conservado");
  });
  test("el inverso de un inverso sigue excluyendo el cero original", () => {
    const r = fraccion("1/(1/x)");
    assert(r.texto !== "x", "no extensión silenciosa");
    igual(presentarRacionalTexto(r.texto, fijo, "x").estado, "conservada");
    const propuesta = simplificarRacionalTexto("1/(1/x)", fijo, () => "x");
    igual(propuesta.estado, "verificada"); if (propuesta.estado === "verificada") igual(propuesta.texto, r.texto);
  });
  test("aplana una fracción continua sin perder ceros intermedios", () => {
    const r = fraccion("1/(1+1/(1+1/x))");
    assert(r.fraccion.exclusiones.length >= 3, "exclusiones antes de cancelar");
    igual(presentarRacionalTexto(r.texto, fijo, "(x+1)/(2*x+1)").estado, "conservada");
    igual(fraccion(r.texto).estado, "verificada");
  });
  test("ceros parciales y x elevado a cero conservan su dominio", () => {
    for (const fuente of ["0/x", "x^0", "1/(x-1)-1/(x-1)", "(x/x)^0"]) {
      const r = fraccion(fuente);
      assert(r.fraccion.exclusiones.some(p => p.length > 1), fuente);
      assert(!["0", "1"].includes(simplificarEcuaciones([fuente])[0]), fuente);
    }
  });
  test("dominios vacíos no fabrican un valor", () => {
    for (const fuente of ["0/0", "0*(1/0)", "(x-x)^0", "x^(0*(1/0)+2)"])
      igual(simplificarRacionalTexto(fuente, fijo).estado, "conservada", fuente);
  });
  test("los enteros grandes permanecen exactos incluso en denominadores variables", () => {
    const r = fraccion("(9007199254740993*x+1)/(7*x+3)");
    igual(r.fraccion.numerador[1].n, 9007199254740993n); igual(r.fraccion.numerador[1].d, 7n);
    const v = fraccion(simplificarEcuaciones(["(9007199254740993*x+1)/(7*x+3)"])[0]);
    igual(v.fraccion.numerador[1].n, 9007199254740993n);
  });
  test("coeficientes negativos y potencias negativas no cambian de signo", () => {
    const r = fraccion("-2/(3*x^2)+5/(7*x^2)");
    igual(r.fraccion.numerador[0].n, 1n); igual(r.fraccion.numerador[0].d, 21n);
    igual(r.fraccion.denominador.length, 3);
  });
  test("un numerador monomial aplanado no se confunde con el inverso del denominador", () => {
    for (const fuente of ["4*x^3/291", "4*x^3", "32*x^2/171", "1/(291*x^(-3)/4)"]) {
      const r = simplificarRacionalTexto(fuente, fijo, texto => texto);
      igual(r.estado, "verificada", fuente);
    }
  });
  test("las exclusiones solo se omiten tras probar los límites escritos exactos", () => {
    const fuente = "1/(1/(x-1))", fuera = ["1.000000000000000000000000000001", "2"] as const;
    const r = simplificarRacionalTexto(fuente, { ...fijo, intervalo: fuera }, () => "x-1");
    igual(r.estado, "verificada"); if (r.estado === "verificada") igual(r.texto, "x-1");
    for (const intervalo of [["1", "2"], ["0", fuera[0]], ["1", "1"], ["2", "1"]] as const) {
      const c = simplificarRacionalTexto(fuente, { ...fijo, intervalo }, () => "x-1");
      igual(c.estado, "verificada"); if (c.estado === "verificada") assert(c.texto !== "x-1", intervalo.join(","));
    }
  });
  test("rechaza propuestas que añaden un hueco o cambian una cifra", () => {
    for (const propuesta of ["(x+1)/x", "1/(x+1)+0/(x-1)", "1.000000000000001/(x+1)"]) {
      const r = simplificarRacionalTexto("1/(x+1)", fijo, () => propuesta);
      igual(r.estado, "verificada"); if (r.estado === "verificada") igual(r.texto, fraccion("1/(x+1)").texto);
    }
  });
  test("interrupciones y cancelación no permiten respuesta parcial", () => {
    for (const opciones of [{ presupuesto: { operaciones: 0 } }, { presupuesto: { bits: 2 } },
      { presupuesto: { celdas: 1 } }, { cancelado: () => true }, { presupuesto: { milisegundos: 0 } }])
      igual(simplificarRacionalTexto("1/(8+1/17)", opciones).estado, "conservada");
    let t = 0;
    igual(simplificarRacionalTexto("1/(x+1)", { reloj: () => t }, texto => { t = 25; return texto; }).estado, "verificada",
      "25 ms simulados ya no cortan: el reloj es solo un plazo de seguridad");
    t = 0;
    igual(simplificarRacionalTexto("1/(x+1)", { reloj: () => t }, texto => { t = plazoSeguridad(24) + 1; return texto; }).estado, "conservada");
    igual(LIMITES_SIMPLIFICACION_RACIONAL_TEXTO.milisegundos, plazoSeguridad(24));
  });
  test("la expansión opcional del formato consume la sesión racional original", () => {
    let compartida = false;
    const r = simplificarRacionalTexto("1/(2*(x+1))", fijo, (_texto, opciones) => {
      assert(!!opciones?.recursos, "el formato recibe los recursos de la prueba original");
      const recursos = opciones.recursos!;
      igual(recursos.p.milisegundos, plazoSeguridad(24));
      const antes = recursos.estadisticas.operaciones;
      const expansion = expandirPolinomioTexto("2*(x+1)", opciones);
      igual(expansion.estado, "verificada");
      compartida = recursos.estadisticas.operaciones > antes;
      return "1/(2*x+2)";
    });
    igual(r.estado, "verificada"); assert(compartida, "las operaciones no se reinician en otra sesión");
    if (r.estado === "verificada") igual(r.texto, "1/(2*x+2)");
  });
  test("agotar o cancelar una expansión de formato no revive la sesión racional", () => {
    for (const limite of [{ presupuesto: { operaciones: 1 } }, { presupuesto: { celdas: 1 } },
      { presupuesto: { bits: 1 } }, { presupuesto: { milisegundos: 0 } }, { cancelado: () => true }]) {
      const r = simplificarRacionalTexto("1/(2*(x+1))", fijo, (texto, opciones) => {
        assert(!!opciones?.recursos, "sin presupuesto independiente para el formato");
        igual(expandirPolinomioTexto("(x+1)^4", { ...opciones, ...limite }).estado, "conservada");
        return texto;
      });
      igual(r.estado, "conservada", "no publica un resultado tras el fallo de sesión");
    }
  });
  test("una propuesta o límites no soportados no reabren la ruta aproximada tras admitir", () => {
    for (const propuesta of ["x^x", "x^(1/2)", "1/(x+1)+x^x-x^x"]) {
      const r = simplificarRacionalTexto("1/(x+1)", fijo, () => propuesta);
      igual(r.estado, "verificada", propuesta);
      if (r.estado === "verificada") igual(r.texto, fraccion("1/(x+1)").texto);
    }
    for (const intervalo of [["a", "2"], ["1", "b"]] as const)
      igual(simplificarRacionalTexto("1/(1/x)", { ...fijo, intervalo }).estado, "conservada", intervalo.join(","));
    const global = simplificarRacionalTexto("1/(1/x)", { ...fijo, intervalo: ["-Infinity", "Infinity"] }, () => "x");
    igual(global.estado, "verificada");
    if (global.estado === "verificada") assert(global.texto !== "x", "la identidad global mantiene el hueco sin necesitar límites finitos");
  });
  test("no reclama radicales, exponentes fraccionarios ni varias variables", () => {
    for (const fuente of ["sqrt(x)", "x^(1/2)", "x^x"])
      igual(simplificarRacionalTexto(fuente, fijo).estado, "no-soportado", fuente);
    igual(simplificarRacionalTexto("1+".repeat(300)+"1", fijo).estado, "conservada");
  });
  test("las fracciones anidadas con parámetros no pierden la hipersuperficie excluida", () => {
    for (const fuente of ["a/(b+1/(c+x))+a/(b+2/(c+x))", "y/(2+1/(3+x))+y/(2+2/(3+x))"]) {
      igual(simplificarRacionalTexto(fuente, fijo).estado, "conservada");
      igual(simplificarEcuaciones([fuente])[0].replace(/\s/g, ""), fuente);
      const latex = simplificarBloqueLatex([fuente]);
      assert(latex.includes("\\frac{1}") && latex.includes("\\frac{2}"), "conservar inversos internos: " + latex);
    }
  });
  test("cocientes y potencias cero conservan las diagonales excluidas", () => {
    for (const fuente of ["0/(x-y)", "0/(x+y)", "(x-y)^0", "(x-y)/(x-y)",
      "(x^2-y^2)/(x-y)", "y/(x-y)-y/(x-y)", "0/(a*x+b)",
      "9007199254740993/(x-y)", "0.100000000000000000000001/(x-y)"]) {
      igual(simplificarRacionalTexto(fuente, fijo).estado, "conservada", fuente);
      igual(simplificarEcuaciones([fuente])[0].replace(/\s/g, ""), fuente, fuente);
    }
    assert(simplificarBloqueLatex(["0/(x-y)"]).includes("\\frac{0}"), "no ocultar x=y en la fórmula real");
    igual(simplificarRacionalTexto("1/(x+y)", fijo).estado, "conservada");
  });
});
