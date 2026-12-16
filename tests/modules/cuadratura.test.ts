import { describe, test, assert, igual, aprox } from "../runner";
import { cuadraturaAdaptativa, type ResultadoCuadratura } from "../../src/engine/analysis/cuadratura";
import { evaluarArea, cuerpoAreaLatexExacto } from "../../src/host/analysis/areaIntegral";
import { poloElementalEnExtremo, poloTrigonometricoEnIntervalo, diagnosticarPoloTrigonometricoEnIntervalo } from "../../src/host/analysis/polosElementales";
import { modeloDeAngulo } from "../../src/trig/modeloTrig";
import { areaDefinida } from "../../src/engine/analysis/areaBajoRama";
import { signoInfinitoTexto } from "../../src/CAS/api";
const valor = (r: ResultadoCuadratura) => { assert(r.tipo === "valor", JSON.stringify(r)); return r.tipo === "valor" ? r.valor : NaN; };
const fijo = { reloj: () => 0 };
describe("Cuadratura: estimaciones y fallos explícitos", () => {
  test("polinomios, orientación y cancelación global", () => {
    aprox(valor(cuadraturaAdaptativa(x => x*x, 0, 2, fijo)), 8/3, 1e-12);
    aprox(valor(cuadraturaAdaptativa(Math.sin, Math.PI, 0, fijo)), -2, 1e-10);
    aprox(valor(cuadraturaAdaptativa(Math.sin, 0, 2*Math.PI, fijo)), 0, 1e-10);
  });
  test("la siembra no se alinea con todos los extremos de una oscilación", () => {
    for (const n of [32, 64, 128]) aprox(valor(cuadraturaAdaptativa(x => Math.cos(n*Math.PI*x), 0, 1, fijo)), 0, 1e-9);
  });
  test("valores grandes finitos y error estimado conservan su procedencia", () => {
    for (const [f,a,b,v] of [[() => 1e16,0,1,1e16],[() => 1e300,0,1e-300,1]] as const) {
      const r = cuadraturaAdaptativa(f,a,b,fijo);
      aprox(valor(r), v, Math.abs(v)*1e-14);
      assert(r.tipo === "valor" && r.alcance === "estimacion-adaptativa" && r.errorEstimado >= 0, "no es prueba exacta ni intervalo certificado");
    }
  });
  test("evaluaciones, nodos, profundidad, tiempo y cancelación tienen estados propios", () => {
    for (const presupuesto of [{ evaluaciones: 0 }, { nodos: 0 }, { milisegundos: 0 }]) {
      const r = cuadraturaAdaptativa(Math.sin,0,1,{...fijo,presupuesto});
      assert(r.tipo === "fallo" && r.estado === "presupuesto", "agotamiento explícito");
    }
    const profundo = cuadraturaAdaptativa(Math.exp,0,1,{...fijo,presupuesto:{profundidad:0},toleranciaAbsoluta:1e-14,toleranciaRelativa:0});
    assert(profundo.tipo === "fallo" && profundo.estado === "precision", "no acepta un panel al agotar profundidad");
    const cancelado = cuadraturaAdaptativa(Math.sin,0,1,{cancelado:()=>true});
    assert(cancelado.tipo === "fallo" && cancelado.estado === "cancelado", "cancelación explícita");
  });
  test("redondeo, reloj inválido y oráculo inválido no publican números", () => {
    const redondeo = cuadraturaAdaptativa(()=>1,0,1,{...fijo,toleranciaAbsoluta:1e-20,toleranciaRelativa:0});
    assert(redondeo.tipo === "fallo" && redondeo.estado === "precision", "piso de redondeo");
    let t = 10;
    const reloj = cuadraturaAdaptativa(Math.sin,0,1,{reloj:()=>t--});
    assert(reloj.tipo === "fallo" && reloj.estado === "entrada-invalida", "reloj regresivo");
    const oraculo = cuadraturaAdaptativa(()=>{throw new Error("fallo");},0,1,fijo);
    assert(oraculo.tipo === "fallo" && oraculo.estado === "no-soportado", "fallo del oráculo");
  });
  test("un fallo numérico se puede reintentar y no inventa divergencia", () => {
    const s = String.raw`\int_0^1 exp(-x^2) dx`;
    const r = evaluarArea(s,false,{...fijo,presupuesto:{evaluaciones:0}});
    assert(r?.tipo === "fallo" && r.estado === "presupuesto", "no etiqueta matemática");
    igual(cuerpoAreaLatexExacto(s,r).cuerpo,null);
    assert(evaluarArea(s)?.tipo === "valor", "no envenena la caché");
  });
});
describe("Integrales impropias: huecos aislados y límites extendidos", () => {
  test("un NaN aislado no demuestra un intervalo fuera del dominio", () => {
    const r = areaDefinida({ eval: x => x === 0 ? NaN : 1 }, -1, 1, { ...fijo, partirSingularidades: true });
    assert(r.tipo === "valor" && r.impropia && r.numerica?.alcance === "extrapolacion-extremo", "estimación de ambos lados, no igualdad ni relleno del hueco");
    if (r.tipo === "valor") aprox(r.valor, 2, 2e-4);
  });
  test("sinc, logaritmo absoluto y salto acotado conservan sus integrales aproximadas", () => {
    for (const [e, esperado] of [["sin(x)/x", 1.892166140734366], ["ln(abs(x))", -2],
      ["sqrt(x^2)/x", 0], ["1/sqrt(abs(x))", 4], ["1/cbrt(x)", 0]] as const) {
      const source = `\\int_{-1}^{1}${e}dx`, r = evaluarArea(source, false, fijo);
      assert(r?.tipo === "valor" && r.impropia && !!r.numerica, e + ": valor numérico con procedencia");
      if (r?.tipo === "valor") {
        aprox(r.valor, esperado, 1e-4);
        assert(r.numerica!.errorEstimado <= r.numerica!.toleranciaAbsoluta,
          "el error combinado satisface el objetivo absoluto aunque las áreas se cancelen");
      }
      igual(cuerpoAreaLatexExacto(source, r).conector, "\\approx", "la convergencia observada no autoriza igualdad exacta");
    }
  });
  test("las dos colas deben estabilizar por separado y compartir todos los recursos", () => {
    const f = { eval: (x: number) => x === 0 ? NaN : 1/x };
    assert(areaDefinida(f, -1, 1, { ...fijo, partirSingularidades: true }).tipo === "fallo", "no inventa valor principal cero");
    const cortado = areaDefinida({ eval: x => x === 0 ? NaN : 1 }, -1, 1,
      { ...fijo, partirSingularidades: true, presupuesto: { evaluaciones: 1000 } });
    assert(cortado.tipo === "fallo" && cortado.estado === "presupuesto" && cortado.estadisticas.evaluaciones === 1000,
      "no reinicia el contador al dividir");
    let pasos = 0;
    const cancelado = areaDefinida({ eval: x => x === 0 ? NaN : 1 }, -1, 1,
      { ...fijo, partirSingularidades: true, cancelado: () => ++pasos > 800 });
    assert(cancelado.tipo === "fallo" && cancelado.estado === "cancelado", "cancelación compartida");
    const dominio = evaluarArea(String.raw`\int_0^2 sqrt(x-1)dx`, false, fijo);
    assert(dominio?.tipo === "etiqueta" && dominio.etiqueta === "Fuera de dominio", "el tramo no real sigue siendo un corte de dominio");
  });
  test("infinito es un límite válido que la cuadratura finita puede no soportar", () => {
    for (const [a,b] of [[0, Infinity], [-Infinity, 0], [-Infinity, Infinity]]) {
      const r = areaDefinida({ eval: Math.exp }, a, b, fijo);
      assert(r.tipo === "fallo" && r.estado === "no-soportado", "no muestra Límites no numéricos");
    }
    const invalido = areaDefinida({ eval: Math.exp }, NaN, 1, fijo);
    assert(invalido.tipo === "etiqueta" && invalido.etiqueta === "Límites no numéricos", "NaN sigue siendo inválido");
  });
  test("el lector compartido admite infinito escrito y no confunde desbordamiento ni división por cero", () => {
    for (const token of ["\\infty", "∞", "infty", "Infinity", "inf"])
      for (const [signo, esperado] of [["", 1], ["+", 1], ["-", -1]] as const)
        igual(signoInfinitoTexto(` ${signo}${token} `), esperado, token);
    for (const invalido of ["1/0", "1e10000", "exp(10000)", "a", "NaN", "infinity", "inf+1", " ".repeat(513) + "inf"])
      igual(signoInfinitoTexto(invalido), null, invalido.slice(0, 24));
    for (const source of [String.raw`\int_0^{\infty}exp(-x^2)dx`, String.raw`\int_0^{Infinity}sin(x)/x dx`,
      String.raw`\int_1^{inf}x^(-3/2)dx`]) {
      const r = evaluarArea(source, false, fijo);
      assert(r?.tipo === "fallo" && r.estado === "no-soportado", "no acusa límites inválidos ni inventa convergencia: " + source);
    }
  });
});
describe("Integral trigonométrica: diagnóstico antes de cuadratura", () => {
  test("los polos certificados coinciden con las seis razones de _trig en los semiejes", () => {
    for (const [angulo, radianes] of [["0", 0], ["pi/2", Math.PI/2], ["pi", Math.PI], ["3*pi/2", 3*Math.PI/2]] as const) {
      const modelo = modeloDeAngulo(radianes);
      for (const funcion of ["sin", "cos", "tan", "sec", "cot", "csc"] as const) {
        const d = diagnosticarPoloTrigonometricoEnIntervalo(`${funcion}(x)`, `${angulo}-1/100`, `${angulo}+1/100`, fijo);
        igual(d.estado, "calculado", funcion + " en " + angulo);
        if (d.estado === "calculado") igual(d.valor !== null, modelo.razones[funcion] === null, funcion + " en " + angulo);
      }
    }
  });
  test("los polos interiores de tan/sec/cot/csc impiden la integral ordinaria", () => {
    for (const s of [String.raw`\int_0^{\pi}tan(x)dx`, String.raw`\int_0^{\pi}sec(x)dx`,
      String.raw`\int_{\pi}^0 tan(x)dx`, String.raw`\int_1^4 cot(x)dx`, String.raw`\int_1^4 csc(x)dx`,
      String.raw`\int_0^2 tan(2*x+1)dx`, String.raw`\int_0^{\pi}tan(-x)dx`,
      String.raw`\int_0^{\pi}1/cos(x)dx`, String.raw`\int_0^{\pi}tan(t)dt`]) {
      const r = evaluarArea(s, false, { ...fijo, presupuesto: { evaluaciones: 0 } });
      assert(r?.tipo === "etiqueta" && r.etiqueta === "Integral divergente", s);
      igual(cuerpoAreaLatexExacto(s, r).cuerpo, null, "diagnóstico solo sobre el plano");
    }
  });
  test("múltiplos racionales no nulos y potencias enteras mantienen el polo no integrable", () => {
    for (const e of ["2*tan(x)", "-3/7*sec(x)", "tan(x)^2", "sec(x)^4", "1/cos(x)^2", "-2*(1/cos(x))^3",
      "1e-400*tan(x)", "2.00000000000000000001*tan(x)"]) {
      const d = diagnosticarPoloTrigonometricoEnIntervalo(e, "0", "pi", fijo);
      assert(d.estado === "calculado" && d.valor?.etiqueta === "Integral divergente", e);
    }
    for (const e of ["0*tan(x)", "tan(x)^0", "tan(x)^(-1)", "sqrt(tan(x))", "cos(x)*sec(x)", "x*tan(x)"])
      igual(poloTrigonometricoEnIntervalo(e, "0", "pi"), null, "no amplía productos/ramas sin prueba: " + e);
  });
  test("la pertenencia de un polo usa límites exactos, incluso si los floats colapsan", () => {
    const s = String.raw`\int_{\pi/2-1e-30}^{\pi/2+1e-30}tan(x)dx`;
    const r = evaluarArea(s, false, { ...fijo, presupuesto: { evaluaciones: 0 } });
    assert(r?.tipo === "etiqueta" && r.etiqueta === "Integral divergente", "el polo está entre límites exactos distintos");
    for (const [a, b] of [["0", "pi/4"], ["0", "pi/2-1e-30"],
      ["pi/2+1e-30", "pi"], ["pi/2", "pi/2"], ["pi/2", "2*pi/4"]])
      igual(poloTrigonometricoEnIntervalo("tan(x)", a, b), null, `${a}..${b}`);
  });
  test("un hueco removible o una singularidad integrable no se convierte en divergencia trigonométrica", () => {
    for (const e of ["cos(x)*sec(x)", "tan(x)-tan(x)", "sin(x)/sin(x)", "sin(x)/x", "1/sqrt(x)", "sin(x)"])
      igual(poloTrigonometricoEnIntervalo(e, "0", "pi"), null, e);
  });
  test("el diagnóstico acotado conserva tiempo, cancelación y presupuestos inválidos", () => {
    igual(diagnosticarPoloTrigonometricoEnIntervalo("tan(x)", "0", "pi", { cancelado: () => true }).estado, "cancelado");
    igual(diagnosticarPoloTrigonometricoEnIntervalo("tan(x)", "0", "pi", { presupuesto: { milisegundos: Infinity } }).estado, "entrada-invalida");
    let tick = 0;
    const agotado = diagnosticarPoloTrigonometricoEnIntervalo("tan(x)", "0", "pi", {
      reloj: () => tick++, presupuesto: { milisegundos: 1000 },
    });
    igual(agotado.estado, "presupuesto", "una petición mayor no amplía 24 ms");
    let reloj = 0;
    const area = evaluarArea(String.raw`\int_0^{\pi}tan(x)dx`, false, { reloj: () => reloj++ });
    assert(area?.tipo === "fallo" && area.estado === "presupuesto" && area.estadisticas.evaluaciones === 0,
      "no reinicia la cuadratura después de agotar el diagnóstico admitido");
  });
  test("sec y tan en pi/2: polos exactos antes de cualquier muestra numérica", () => {
    for (const s of [String.raw`\int_{0}^{\pi/2}sec(x)\,dx`,
      String.raw`\int_{\pi/2}^{0}sec(x)\,dx`, String.raw`\int_0^{\pi/2}tan(x)dx`,
      String.raw`\int_0^{\pi}csc(x)dx`, String.raw`\int_1^2 sec(pi*x/2)dx`,
      String.raw`\int_0^{\pi/2}1/cos(x)dx`, String.raw`\int_0^{\pi/2}sec(t)dt`]) {
      const r = evaluarArea(s, false, { ...fijo, presupuesto: { evaluaciones: 0 } });
      assert(r?.tipo === "etiqueta" && r.etiqueta === "Integral divergente", s);
      igual(cuerpoAreaLatexExacto(s, r).cuerpo, null, "la etiqueta no va al panel LaTeX");
    }
  });
  test("la proximidad a pi/2 y las cancelaciones no son una prueba de polo", () => {
    for (const [e, extremos] of [
      ["sec(x)", ["1.5707963267948966"]], ["sec(x)", ["pi/2-1e-30"]],
      ["sec(x)", ["pi/2+1e-30"]], ["sin(x)*sec(x)", ["0"]],
      ["cos(x)*sec(x)", ["pi/2"]], ["1/sec(x)", ["pi/2"]],
      ["sec(x)-sec(x)", ["pi/2"]], ["sec(abs(x))", ["0"]],
    ] as const) igual(poloElementalEnExtremo(e, extremos), null, e + " en " + extremos);
    const cero = evaluarArea(String.raw`\int_{\pi/2}^{\pi/2}sec(x)dx`);
    assert(cero?.tipo === "valor" && cero.valor === 0, "no etiqueta un intervalo nulo");
    const poloEnBorde = evaluarArea(String.raw`\int_{\pi/2}^{\pi/2+1e-30}sec(x)dx`, false, fijo);
    assert(poloEnBorde?.tipo === "etiqueta" && poloEnBorde.etiqueta === "Integral divergente", "el nuevo diagnóstico prueba el polo, no un ancho nulo");
    const distintos = evaluarArea(String.raw`\int_{\pi/2+1e-30}^{\pi/2+2e-30}sec(x)dx`, false, fijo);
    assert(distintos?.tipo === "fallo" && distintos.estado === "precision", "límites distintos sin polo no se igualan por redondeo");
  });
  test("el ejemplo literal, orientación inversa y variable alternativa conservan la etiqueta", () => {
    for (const s of [String.raw`\int_{0}^{\pi/2}\frac{1}{\csc{2x}-\cot{2x}}`,
      String.raw`\int_{\pi/2}^{0}\frac{1}{\csc{2x}-\cot{2x}}`,
      String.raw`\int_{0}^{\pi/2}\frac{1}{\csc{2*t}-\cot{2*t}}dt`,
      String.raw`\int_{1}^{2}1/sin(x-1)dx`]) {
      const r = evaluarArea(s,false,{...fijo,presupuesto:{evaluaciones:0}});
      assert(r?.tipo === "etiqueta" && r.etiqueta === "Integral divergente", s);
      igual(cuerpoAreaLatexExacto(s,r).cuerpo,null,"diagnóstico solo en el plano");
    }
  });
  test("una singularidad removible o una función oscilatoria no se etiqueta como polo", () => {
    for (const e of ["sin(x)/x", "sin(x)", "1/(csc(2*x)+cot(2*x))", "sin(1/x)", "1/sqrt(x)"])
      igual(poloElementalEnExtremo(e,["0"]),null,e);
    const cero = evaluarArea(String.raw`\int_0^0 cot(x)dx`);
    assert(cero?.tipo === "valor" && cero.valor === 0,"intervalo nulo");
  });
});
