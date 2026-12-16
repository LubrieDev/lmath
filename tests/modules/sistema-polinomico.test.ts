import { describe, test, assert, igual } from "../runner";
import { resolverSistemaPolinomicoExacto, verificarSistemaPolinomicoExacto, encerrarCoordenadasAlgebraicas,
  leerEntradaSimbolica, racionales, verificarGroebner, extraerPolinomiosMultivariantes,
  type SistemaPolinomicoExacto, type AproximacionAlgebraica } from "../../src/CAS/api";
const opciones = { reloj: () => 0, presupuesto: { operaciones: 2000000, celdas: 2000000 } };
const q = (n: number) => racionales.rac(BigInt(n));
const leer = (s: string) => { const r = leerEntradaSimbolica(s, "matematico"); if (!r) throw new Error(s); return r.expresion; };
function resolver(ss: string[], variables: string[]): SistemaPolinomicoExacto {
  const F = ss.map(leer), r = resolverSistemaPolinomicoExacto(F, variables, opciones); if (r.estado !== "calculado") throw new Error(r.motivo);
  assert(verificarSistemaPolinomicoExacto(F, variables, r.valor, opciones), "sistema y todas sus raíces verificados"); return r.valor;
}
function anchuras(v: AproximacionAlgebraica): void {
  const techo = racionales.rac(1n, 10n ** BigInt(v.digitosAbsolutos));
  for (const x of [v.parametro, ...v.coordenadas]) assert(racionales.comparar(racionales.resta(x.superior, x.inferior), techo) <= 0, "anchura absoluta declarada");
}
describe("Sistemas polinómicos exactos e intervalos algebraicos", () => {
  test("la representación de eliminación exige el orden lex declarado", () => {
    const ecuaciones = [leer("x-y"), leer("y^2-1")], variables = ["x", "y"];
    const v = resolver(["x-y", "y^2-1"], variables);
    const f = extraerPolinomiosMultivariantes(ecuaciones, variables, opciones);
    assert(f.estado === "calculado", "polinomios originales"); if (f.estado !== "calculado") return;
    const certificado = { ...v.certificado, orden: "grevlex" as const };
    assert(verificarGroebner(f.valor, variables, certificado, opciones), "base válida bajo otro orden");
    assert(!verificarSistemaPolinomicoExacto(ecuaciones, variables, { ...v, certificado }, opciones), "contrato de eliminación no se cambia por etiqueta");
  });
  test("esfera y planos: dos soluciones globales con coordenadas exactas", () => {
    const v = resolver(["x^2+y^2+z^2-9", "z-x/2", "y-1"], ["x", "y", "z"]); assert(v.tipo === "finitas", "forma exacta"); if (v.tipo !== "finitas") return;
    igual(v.raices.length, 2); igual(v.polinomio.map(racionales.aTexto).join(), "-8/5,0,1");
    igual(v.coordenadas.map(p => p.map(racionales.aTexto).join()).join(";"), "0,2;1;0,1");
    for (const raiz of v.raices) { const r = encerrarCoordenadasAlgebraicas(raiz, v.coordenadas, 12, opciones); assert(r.estado === "calculado", "encierro"); if (r.estado === "calculado") anchuras(r.valor); }
  });
  test("raíces múltiples no duplican los puntos del conjunto solución", () => {
    const v = resolver(["x-y", "(y-1)^3"], ["x", "y"]); assert(v.tipo === "finitas", "forma exacta"); if (v.tipo !== "finitas") return;
    igual(v.raices.length, 1); const r = encerrarCoordenadasAlgebraicas(v.raices[0], v.coordenadas, 30, opciones);
    assert(r.estado === "calculado", "raíz exacta"); if (r.estado === "calculado") anchuras(r.valor);
  });
  test("ideal unidad y ausencia exacta de raíces reales tienen pruebas distintas", () => {
    igual(resolver(["x*y-1", "x"], ["x", "y"]).tipo, "vacio");
    const v = resolver(["x-y", "y^2+1"], ["x", "y"]); assert(v.tipo === "finitas" && v.raices.length === 0, "Sturm prueba ausencia real");
  });
  test("formas no admitidas permanecen como sistemas implícitos equivalentes", () => {
    igual(resolver(["x*y"], ["x", "y"]).tipo, "implicito");
    const v = resolver(["x^2-1", "y^2-1"], ["x", "y"]); igual(v.tipo, "implicito"); igual(v.certificado.dimension, "cero-dimensional");
  });
  test("eliminar una raíz o falsificar una coordenada destruye la completitud", () => {
    const ss = ["x-y", "y^2-2"], v = resolver(ss, ["x", "y"]); if (v.tipo !== "finitas") throw new Error("forma exacta");
    assert(!verificarSistemaPolinomicoExacto(ss.map(leer), ["x", "y"], { ...v, raices: v.raices.slice(1) }, opciones), "raíz omitida");
    assert(!verificarSistemaPolinomicoExacto(ss.map(leer), ["x", "y"], { ...v, coordenadas: [[q(7)], v.coordenadas[1]] }, opciones), "coordenada inventada");
  });
  test("encierros de treinta decimales no dependen de coma flotante", () => {
    const v = resolver(["x^2-2"], ["x"]); if (v.tipo !== "finitas") throw new Error("forma exacta");
    const r = encerrarCoordenadasAlgebraicas(v.raices[1], [[q(0), q(1)], [q(-2), q(0), q(1)]], 30, opciones);
    assert(r.estado === "calculado", "precisión exacta"); if (r.estado !== "calculado") return; anchuras(r.valor);
    const cuadrado = r.valor.coordenadas[1];
    assert(racionales.comparar(cuadrado.inferior, q(0)) <= 0 && racionales.comparar(cuadrado.superior, q(0)) >= 0, "x²-2 encierra exactamente cero");
  });
  test("cancelación, presupuesto y un intervalo que no aísla son explícitos", () => {
    igual(resolverSistemaPolinomicoExacto([leer("x^2-2")], ["x"], { presupuesto: { operaciones: 0 } }).estado, "presupuesto");
    igual(resolverSistemaPolinomicoExacto([leer("x^2-2")], ["x"], { cancelado: () => true }).estado, "cancelado");
    const raiz = { polinomio: [q(-2), q(0), q(1)], a: q(-3), b: q(3) };
    igual(encerrarCoordenadasAlgebraicas(raiz, [[q(0), q(1)]], 12, opciones).estado, "entrada-invalida");
  });
});
