import { describe, test, assert, igual, aprox } from "../runner";
import { convergenciaRacional, verificarConvergenciaRacional, convergenciaRacionalTexto, leerEntradaSimbolica, racionales,
  type PeticionConvergenciaRacional, type ConvergenciaRacional, type PuntoLimiteRacional } from "../../src/CAS/api";
import { RecursosExactos } from "../../src/CAS/transformar/exactos/recursos";
import { PolinomiosExactos } from "../../src/CAS/transformar/exactos/polinomios";
import { evaluarArea, cuerpoAreaLatexExacto } from "../../src/host/analysis/areaIntegral";
import { integralPrimitivaLatex } from "../../src/solver/integral";
const opciones = { reloj: () => 0, presupuesto: { operaciones: 2000000, celdas: 2000000 } };
const q = (n: number, d = 1) => racionales.rac(BigInt(n), BigInt(d));
const finito = (n: number, d = 1): PuntoLimiteRacional => ({ tipo: "finito", valor: q(n, d) });
const infinito = (signo: 1 | -1): PuntoLimiteRacional => ({ tipo: "infinito", signo });
function peticion(texto: string, inferior = finito(0), superior = finito(1)): PeticionConvergenciaRacional {
  const e = leerEntradaSimbolica(texto, "matematico"); if (!e) throw new Error(texto);
  return { expresion: e.expresion, variable: "x", inferior, superior };
}
function calcular(s: PeticionConvergenciaRacional): ConvergenciaRacional {
  const r = convergenciaRacional(s, opciones); assert(r.estado === "calculado", r.estado);
  if (r.estado !== "calculado") throw new Error(r.motivo);
  assert(verificarConvergenciaRacional(s, r.valor, opciones), "prueba independiente"); return r.valor;
}
describe("Convergencia racional ordinaria exacta", () => {
  test("polinomios y denominadores sin ceros en el segmento son propios", () => {
    for (const texto of ["0", "x^7-2*x+1", "1/(x^2+1)", "1/(x^3+x+1)", "1/(x-2)^2"])
      igual(calcular(peticion(texto)).tipo, "propia");
  });
  test("polos interiores, pares y en extremos hacen divergir sin valor principal", () => {
    for (const texto of ["1/x", "1/(x-1)", "1/(x-1/3)^2", "1/(x^2-1/2)^3", "x/(x^2-1/4)"])
      igual(calcular(peticion(texto)).tipo, "divergente");
    const r = calcular(peticion("1/x", finito(-1), finito(1)));
    igual(r.polosEnIntervalo.length, 1); igual(r.absoluta, false);
    igual(r.convencion, "impropia-ordinaria-sin-valor-principal");
  });
  test("agujeros cancelados se conservan y son impropios convergentes", () => {
    for (const texto of ["x/x", "0/x", "x^0", "(x^2-1/4)/(x-1/2)", "0/(x^3-1/2)", "(x-1)/(x-1)"]){
      const r = calcular(peticion(texto)); igual(r.tipo, "impropia-convergente");
      igual(r.absoluta, true); igual(r.polosEnIntervalo.length, 0); igual(r.removiblesEnIntervalo.length, 1);
    }
    igual(calcular(peticion("(x-2)/(x-2)")).tipo, "propia");
  });
  test("separación completa de polos y huecos incluso en factores compartidos", () => {
    const r = calcular(peticion("(x-1/4)/((x-1/4)*(x-3/4)^2)"));
    igual(r.polos.length, 1); igual(r.removibles.length, 1); igual(r.tipo, "divergente");
    const a = calcular(peticion("(x-1/4)/((x-1/4)*(x-3/4)^2)", finito(0), finito(1, 2)));
    igual(a.tipo, "impropia-convergente"); igual(a.polosEnIntervalo.length, 0);
  });
  test("colas infinitas usan grados reducidos y nunca cancelación simétrica", () => {
    for (const [texto, tipo] of [["1/(x^2+1)", "impropia-convergente"], ["x/(x^2+1)", "divergente"],
      ["1", "divergente"], ["0*x/x", "impropia-convergente"], ["1/(x^2-1)", "divergente"]] as const) {
      for (const [a, b] of [[infinito(-1), infinito(1)], [infinito(1), infinito(-1)]] as const)
        igual(calcular(peticion(texto, a, b)).tipo, tipo);
    }
    igual(calcular(peticion("1/(x^2-1)", finito(2), infinito(1))).tipo, "impropia-convergente");
    igual(calcular(peticion("1/(x^2-1)", infinito(-1), finito(-2))).tipo, "impropia-convergente");
    igual(calcular(peticion("(x^3+1)/((x^3+1)*(x^2+1))", finito(0), infinito(1))).ordenDecaimiento, 2);
  });
  test("orientación y segmento degenerado respetan el dominio original", () => {
    igual(calcular(peticion("x", finito(3), finito(-2))).orientacion, -1);
    const r = calcular(peticion("x", finito(2), finito(2))); igual(r.orientacion, 0); igual(r.tipo, "propia");
    igual(convergenciaRacional(peticion("x/x", finito(0), finito(0)), opciones).estado, "entrada-invalida");
    igual(convergenciaRacional(peticion("x", infinito(1), infinito(1)), opciones).estado, "entrada-invalida");
    igual(convergenciaRacional(peticion("1/(x-x)"), opciones).estado, "entrada-invalida");
  });
  test("raíces algebraicas y racionales junto a extremos se comparan exactamente", () => {
    for (const [a, b, tipo] of [[0, 1, "propia"], [1, 2, "divergente"], [-2, -1, "divergente"], [2, 3, "propia"]] as const)
      igual(calcular(peticion("1/(x^2-2)", finito(a), finito(b))).tipo, tipo);
    const s = peticion("1/x", finito(0), finito(1)), r = calcular(s);
    const raiz = { polinomio: [q(0), q(1)], a: q(-1), b: q(0) };
    assert(verificarConvergenciaRacional(s, { ...r, polos: [raiz] }, opciones), "raíz en b inclusivo");
    const cercano = calcular(peticion("1/((1000000000000*x-1)*(1000000000000*x-2))"));
    igual(cercano.polos.length, 2); igual(cercano.polosEnIntervalo.length, 2);
  });
  test("certificados falsos no alteran raíz, dominio, extremos ni decaimiento", () => {
    const s = peticion("x/x+1/(x-1/2)^2"), r = calcular(s);
    const falsos: ConvergenciaRacional[] = [
      { ...r, tipo: "propia", absoluta: true }, { ...r, polos: [] }, { ...r, removibles: [] },
      { ...r, polosEnIntervalo: [] }, { ...r, removiblesEnIntervalo: [] }, { ...r, orientacion: -1 },
      { ...r, superior: finito(2) }, { ...r, ordenDecaimiento: 3 },
      { ...r, fraccion: { ...r.fraccion, exclusiones: [] } }, { ...r, polinomioPolos: [q(1)] },
      { ...r, polos: [{ ...r.polos[0], a: q(7), b: q(8) }] },
    ];
    for (const falso of falsos) assert(!verificarConvergenciaRacional(s, falso, opciones), "certificado falsificado");
    assert(!verificarConvergenciaRacional(peticion("1/(x+1)"), r, opciones), "otra fuente");
  });
  test("la prueba no llama al aislamiento ni al generador", () => {
    const s = peticion("(x^2-2)/((x^2-2)*(x^2-1/2))"), r = calcular(s), anterior = PolinomiosExactos.prototype.raices;
    try {
      PolinomiosExactos.prototype.raices = () => { throw new Error("aislamiento prohibido en el verificador"); };
      assert(verificarConvergenciaRacional(s, r, opciones), "solo identidades y Sturm");
    } finally { PolinomiosExactos.prototype.raices = anterior; }
  });
  test("sesión compartida, cancelación y agotamiento no publican clasificación", () => {
    const s = peticion("1/(x^4-x^2+1)"), recursos = new RecursosExactos(opciones);
    const r = convergenciaRacional(s, { recursos }); assert(r.estado === "calculado", "generación"); if (r.estado !== "calculado") return;
    const coste = recursos.estadisticas.operaciones;
    assert(verificarConvergenciaRacional(s, r.valor, { recursos }), "prueba"); assert(recursos.estadisticas.operaciones > coste, "mismo contador");
    const limitado = new RecursosExactos({ ...opciones, presupuesto: { operaciones: coste } });
    const parcial = convergenciaRacional(s, { recursos: limitado }); assert(parcial.estado === "calculado", "generador financiado");
    assert(!verificarConvergenciaRacional(s, r.valor, { recursos: limitado }), "no alcanza para probar"); igual(limitado.falloSesion?.estado, "presupuesto");
    igual(convergenciaRacional(s, { cancelado: () => true }).estado, "cancelado");
    for (const presupuesto of [{ operaciones: 0 }, { celdas: 0 }, { bits: 1 }, { grado: 1 }, { milisegundos: 0 }])
      igual(convergenciaRacional(s, { ...opciones, presupuesto }).estado, "presupuesto");
  });
  test("adaptador exacto admite infinitos y conserva enteros fuera de double", () => {
    for (const infinito of ["\\infty", "+∞", "Infinity", "inf"]) {
      const r = convergenciaRacionalTexto("1/(1+x^2)", "0", infinito, opciones);
      assert(r.estado === "calculado" && r.valor.tipo === "impropia-convergente", infinito);
    }
    const r = convergenciaRacionalTexto("1/(x-9007199254740993)", "9007199254740992", "9007199254740994", opciones);
    assert(r.estado === "calculado" && r.valor.tipo === "divergente", "sin redondear coeficientes ni extremos");
    const hueco = convergenciaRacionalTexto("x/x", "0", "1", opciones);
    assert(hueco.estado === "calculado" && hueco.valor.tipo === "impropia-convergente", "antes de simplificar");
    for (const [s, a, b] of [["sin(x)", "0", "1"], ["x^100", "0", "1"], ["x", "pi", "1"], ["x", "x/x", "1"]])
      igual(convergenciaRacionalTexto(s, a, b, opciones).estado, "no-soportado");
    igual(convergenciaRacionalTexto("1/(x^2+1)", "0", "1", { ...opciones, presupuesto: { operaciones: 0 } }).estado, "presupuesto");
  });
  test("panel: no publica Barrow ni cuadratura finita cruzando un polo oculto", () => {
    for (const s of ["\\int_{0}^{1} 1/(x-1/3)^2 \\,dx", "\\int_{-1}^{1} 1/x \\,dx",
      "\\int_{0}^{1} 1/(x^2-1/2) \\,dx", "\\int_{0}^{\\infty} x/(x^2+1) \\,dx"]) {
      const r = evaluarArea(s); assert(r?.tipo === "etiqueta" && r.etiqueta === "Integral divergente", s);
      igual(integralPrimitivaLatex(s), null, "Barrow no sustituye convergencia");
    }
  });
  test("panel: extensión continua usa valor exacto probado o aproximación declarada", () => {
    for (const [a, b, valor] of [[0, 1, 1], [1, 0, -1], [-1, 1, 2]]) {
      const s = `\\int_{${a}}^{${b}} x/x \\,dx`, r = evaluarArea(s);
      assert(r?.tipo === "valor", s); if (r?.tipo !== "valor") continue;
      aprox(r.valor, valor, 1e-10); assert(r.impropia && r.aproximada === undefined, "extensión y extremos probados");
      igual(cuerpoAreaLatexExacto(s).conector, "=", "el entero procede de la prueba, no de reconocimiento numérico");
    }
    const s = "\\int_{0}^{1} (x-1/2)/(x-1/2)/(1+x^2) \\,dx", r = evaluarArea(s);
    assert(r?.tipo === "valor" && r.impropia, "hueco interior"); if (r?.tipo === "valor") aprox(r.valor, Math.PI / 4, 1e-8);
    const cero = evaluarArea("\\int_{-\\infty}^{\\infty} 0/x \\,dx");
    assert(cero?.tipo === "valor" && cero.valor === 0 && cero.impropia, "función cero fuera de un punto");
    const conRaices = "\\int_{0}^{1} (x-1/2)/((x-1/2)*(x^4+x+1)) \\,dx", proyeccion = evaluarArea(conRaices);
    assert(proyeccion?.tipo === "valor" && proyeccion.impropia && proyeccion.aproximada === true, "la proyección conserva la procedencia de cuadratura");
    const valorProbado = cuerpoAreaLatexExacto(conRaices);
    igual(valorProbado.conector, "=", "el valor de raíces ahora tiene prueba exacta de extensión y extremos");
    assert(valorProbado.cuerpo?.includes("\\sum_") ?? false, "no se reconoce una constante desde la cuadratura");
  });
  test("panel: convergencia no evaluada y fallo numérico no se etiquetan divergentes", () => {
    const cola = evaluarArea("\\int_{0}^{\\infty} 1/(1+x^2) \\,dx");
    assert(cola?.tipo === "valor", "cola admitida ahora tiene extremos exactos");
    const grande = evaluarArea("\\int_{0}^{1} 10000000000000000/(x^4+x+1) \\,dx");
    assert(grande?.tipo === "valor" && Number.isFinite(grande.valor) && !!grande.numerica,
      "un valor grande finito no implica divergencia ni fallo de capacidad");
    const s = "\\int_{0}^{1} 2*(x-1/2)/((x-1/2)*(x^4+x+1)) \\,dx";
    igual(evaluarArea(s, true), null, "arrastre omite cuadratura");
    assert(evaluarArea(s)?.tipo === "valor", "el fallo no envenena la caché");
  });
});
