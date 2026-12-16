import { describe, test, assert, igual } from "../runner";
import { radicalizarIdealCeroDimensional, verificarRadicalIdealCeroDimensional, resolverSistemaPolinomicoRefinado,
  verificarSistemaPolinomicoRefinado, resolverSistemaPolinomicoExacto, extraerPolinomiosMultivariantes, calcularGroebner,
  reducirPorGroebner, verificarCombinacionPolinomica, leerEntradaSimbolica, racionales,
  type RadicalIdealCeroDimensional, type SistemaPolinomicoRefinado, type PolinomioMultivariante } from "../../src/CAS/api";
import { PolinomiosExactos } from "../../src/CAS/transformar/exactos/polinomios";
import { RecursosExactos } from "../../src/CAS/transformar/exactos/recursos";
import { CampoRaizReal } from "../../src/CAS/algebra/campoAlgebraico";
const opt = { reloj: () => 0, presupuesto: { operaciones: 2000000, celdas: 2000000 } };
const q = (n: number | bigint) => racionales.rac(BigInt(n));
const leer = (s: string) => { const r = leerEntradaSimbolica(s, "matematico"); if (!r) throw new Error(s); return r.expresion; };
function polinomios(ss: readonly string[], vs: readonly string[]): readonly PolinomioMultivariante[] {
  const r = extraerPolinomiosMultivariantes(ss.map(leer), vs, opt); if (r.estado !== "calculado") throw new Error(r.motivo); return r.valor;
}
function radical(ss: readonly string[], vs: readonly string[]): RadicalIdealCeroDimensional {
  const F = polinomios(ss, vs), r = radicalizarIdealCeroDimensional(F, vs, opt); assert(r.estado === "calculado", "radical calculado");
  if (r.estado !== "calculado") throw new Error(r.motivo); assert(verificarRadicalIdealCeroDimensional(F, vs, r.valor, opt), "radical comprobado"); return r.valor;
}
function sistema(ss: readonly string[], vs: readonly string[]): SistemaPolinomicoRefinado {
  const F = ss.map(leer), r = resolverSistemaPolinomicoRefinado(F, vs, opt); assert(r.estado === "calculado", "sistema calculado");
  if (r.estado !== "calculado") throw new Error(r.motivo); assert(verificarSistemaPolinomicoRefinado(F, vs, r.valor, opt), "proyección comprobada"); return r.valor;
}
describe("Radical ordinario de ideales finitos sobre Q", () => {
  test("elimina nilpotentes con el mismo único punto, sin afirmar igualdad de ideales", () => {
    const v = radical(["x^2", "x*y", "y^3"], ["x", "y"]);
    igual(v.tipo, "cero-dimensional"); igual(v.anuladores.map(h => h.libre.map(racionales.aTexto).join()).join(";"), "0,1;0,1");
    assert(v.original.base.some(f => f.some(t => t.exponentes.reduce((a, b) => a+b, 0) > 1)), "ideal original no reducido");
    assert(v.radical.base.every(f => f.every(t => t.exponentes.reduce((a, b) => a+b, 0) <= 1)), "radical lineal");
  });
  test("traslaciones, coeficientes racionales grandes y multiplicidades diferentes", () => {
    const v = radical(["(x-9007199254740993)^3", "(y+2/7)^2"], ["x", "y"]);
    igual(v.anuladores[0].libre.map(racionales.aTexto).join(), "-9007199254740993,1");
    igual(v.anuladores[1].libre.map(racionales.aTexto).join(), "2/7,1");
    igual(v.anuladores.map(h => h.factorizacion.factores[0].multiplicidad).join(), "3,2");
  });
  test("un ideal radical con varios puntos conserva sus restricciones", () => {
    const v = radical(["x^2-1", "y^2-2", "z-x-y"], ["x", "y", "z"]);
    assert(v.anuladores.every(h => h.libre.length === h.polinomio.length), "sin multiplicidades");
    igual(v.anuladores[2].libre.map(racionales.aTexto).join(), "1,0,-6,0,1");
  });
  test("unidad y dimensión positiva siguen siendo resultados distintos", () => {
    igual(radical(["x*y-1", "x"], ["x", "y"]).tipo, "unidad");
    igual(radicalizarIdealCeroDimensional(polinomios(["x*y"], ["x", "y"]), ["x", "y"], opt).estado, "no-soportado");
  });
  test("rechaza pertenencia, factores, parte libre o radical adulterados", () => {
    const vs = ["x", "y"], F = polinomios(["x^2", "y^3"], vs), v = radical(["x^2", "y^3"], vs);
    if (v.tipo !== "cero-dimensional") throw new Error("finito");
    const cambiar = (h: Partial<(typeof v.anuladores)[number]>) => ({ ...v, anuladores: [{ ...v.anuladores[0], ...h }, v.anuladores[1]] });
    const falsos: RadicalIdealCeroDimensional[] = [cambiar({ polinomio: [q(-1), q(0), q(1)] }), cambiar({ cocientes: v.original.base.map(() => []) }),
      cambiar({ libre: [q(-1), q(1)] }), cambiar({ variable: "y" }), { ...v, radical: v.original }, { ...v, anuladores: v.anuladores.slice(1) },
      cambiar({ factorizacion: { ...v.anuladores[0].factorizacion, factores: [{ factor: [q(0), q(1)], multiplicidad: 1 }] } })];
    for (const f of falsos) assert(!verificarRadicalIdealCeroDimensional(F, vs, f, opt), "certificado falso");
  });
  test("los ceros finales de la representación no omiten restricciones necesarias", () => {
    const vs = ["x", "y"], F = polinomios(["x^2", "y^2"], vs), v = radical(["x^2", "y^2"], vs);
    if (v.tipo !== "cero-dimensional") throw new Error("finito");
    const padded = { ...v, anuladores: v.anuladores.map(h => ({ ...h, libre: [...h.libre, q(0), q(0)] })) };
    assert(verificarRadicalIdealCeroDimensional(F, vs, padded, opt), "representación equivalente");
    assert(!verificarRadicalIdealCeroDimensional(F, vs, { ...padded, radical: v.original }, opt), "el radical sigue siendo obligatorio");
  });
  test("acepta anuladores alternativos sin generar dependencia ni factorización", () => {
    const vs = ["x", "y"], F = polinomios(["x^2", "y^2"], vs), v = radical(["x^2", "y^2"], vs);
    if (v.tipo !== "cero-dimensional") throw new Error("finito");
    const f: PolinomioMultivariante = [{ exponentes: [4, 0], coeficiente: q(1) }], d = reducirPorGroebner(f, v.original, opt);
    if (d.estado !== "calculado") throw new Error(d.motivo);
    const alternativa = { ...v, anuladores: [{ ...v.anuladores[0], polinomio: [q(0), q(0), q(0), q(0), q(1)], cocientes: d.valor.cocientes,
      factorizacion: { contenido: q(1), factores: [{ factor: [q(0), q(1)], multiplicidad: 4 }], alcance: "libre-de-cuadrados" as const } }, v.anuladores[1]] };
    const factorizar = PolinomiosExactos.prototype.factorizar, raices = PolinomiosExactos.prototype.raices;
    try { PolinomiosExactos.prototype.factorizar = () => { throw new Error("factorización prohibida"); };
      PolinomiosExactos.prototype.raices = () => { throw new Error("aislamiento prohibido"); };
      assert(verificarRadicalIdealCeroDimensional(F, vs, alternativa, opt), "testigo no minimal válido");
    } finally { PolinomiosExactos.prototype.factorizar = factorizar; PolinomiosExactos.prototype.raices = raices; }
  });
  test("comparte recursos, comprueba bases iniciales y conserva cancelación", () => {
    const vs = ["x", "y"], F = polinomios(["x^2", "y^2"], vs);
    igual(radicalizarIdealCeroDimensional(F, vs, { cancelado: () => true }).estado, "cancelado");
    for (const presupuesto of [{ operaciones: 0 }, { celdas: 1 }, { grado: 1 }]) igual(radicalizarIdealCeroDimensional(F, vs, { ...opt, presupuesto }).estado, "presupuesto");
    const G = calcularGroebner(polinomios(["x-1", "y"], vs), vs, opt); if (G.estado !== "calculado") throw new Error(G.motivo);
    igual(radicalizarIdealCeroDimensional(F, vs, { ...opt, baseInicial: G.valor }).estado, "entrada-invalida");
    const recursos = new RecursosExactos(opt), v = radicalizarIdealCeroDimensional(F, vs, { recursos }); if (v.estado !== "calculado") throw new Error(v.motivo);
    const limitado = new RecursosExactos({ ...opt, presupuesto: { operaciones: recursos.estadisticas.operaciones, celdas: 2000000 } });
    const r = radicalizarIdealCeroDimensional(F, vs, { recursos: limitado }); if (r.estado !== "calculado") throw new Error(r.motivo);
    assert(!verificarRadicalIdealCeroDimensional(F, vs, r.valor, { recursos: limitado }) && limitado.falloSesion?.estado === "presupuesto", "la prueba no reinicia el presupuesto");
  });
  test("identidades de combinación prueban pertenencia sin división", () => {
    const vs = ["x", "y"], F = polinomios(["x", "y"], vs), uno = polinomios(["1"], vs)[0];
    assert(verificarCombinacionPolinomica(polinomios(["x+y"], vs)[0], F, [uno, uno], vs, opt), "suma exacta");
    assert(!verificarCombinacionPolinomica(polinomios(["x+y+1"], vs)[0], F, [uno, uno], vs, opt), "constante espuria");
  });
});

describe("Proyección completa de sistemas finitos refinados", () => {
  test("preserva el fragmento directo y los sistemas de dimensión positiva", () => {
    igual(sistema(["x-y", "y^2-2"], ["x", "y"]).tipo, "directo");
    const v = sistema(["x*y"], ["x", "y"]); igual(v.tipo, "directo"); igual(v.sistema.tipo, "implicito");
    const antiguo = resolverSistemaPolinomicoExacto(["x^2-1", "y^2-1"].map(leer), ["x", "y"], opt);
    assert(antiguo.estado === "calculado" && antiguo.valor.tipo === "implicito", "API de igualdad de ideales conservada");
  });
  test("un sistema con nilpotentes devuelve el único punto original", () => {
    const v = sistema(["x^2", "x*y", "y^3", "z^2"], ["x", "y", "z"]);
    assert(v.tipo === "refinado" && v.sistema.tipo === "finitas" && !!v.coordenadas, "proyección finita");
    if (v.tipo !== "refinado" || v.sistema.tipo !== "finitas" || !v.coordenadas) return;
    igual(v.sistema.raices.length, 1); const c = new CampoRaizReal(v.sistema.raices[0], new PolinomiosExactos(new RecursosExactos(opt)));
    assert(v.coordenadas.every(q => c.cero(q)), "único punto (0,0,0)");
  });
  test("otra coordenada recupera proyecciones con colisiones", () => {
    const v = sistema(["x^2-1", "y"], ["x", "y"]);
    assert(v.tipo === "refinado" && v.sistema.tipo === "finitas" && !!v.coordenadas && !v.proyeccion.separador, "proyección alternativa");
    if (v.tipo !== "refinado" || v.sistema.tipo !== "finitas" || !v.coordenadas) return;
    igual(v.proyeccion.variables.join(), "y,x"); igual(v.sistema.raices.length, 2);
    const p = new PolinomiosExactos(new RecursosExactos(opt));
    for (const r of v.sistema.raices) { const c = new CampoRaizReal(r, p); assert(c.iguales(c.producto(v.coordenadas[0], v.coordenadas[0]), [q(1)]) && c.cero(v.coordenadas[1]), "puntos ±1,0"); }
  });
  test("una coordenada separadora distingue todos los puntos, fuera de cualquier caja", () => {
    const v = sistema(["(x^2-1)^2", "(y^2-1)^2", "z-x-y"], ["x", "y", "z"]);
    assert(v.tipo === "refinado" && v.sistema.tipo === "finitas" && !!v.coordenadas && !!v.proyeccion.separador, "separador");
    if (v.tipo !== "refinado" || v.sistema.tipo !== "finitas" || !v.coordenadas) return;
    igual(v.sistema.raices.length, 4); const p = new PolinomiosExactos(new RecursosExactos(opt)), signos = new Set<string>();
    for (const r of v.sistema.raices) { const c = new CampoRaizReal(r, p), [x,y,z] = v.coordenadas;
      assert(c.iguales(c.producto(x,x), [q(1)]) && c.iguales(c.producto(y,y), [q(1)]) && c.iguales(z,c.suma(x,y)), "cuatro puntos originales");
      signos.add(`${c.signo(x)},${c.signo(y)}`); }
    igual(signos.size, 4);
  });
  test("la inexistencia real después de radicalizar conserva una prueba global", () => {
    const v = sistema(["(x^2+1)^2", "y^2", "z^2"], ["x", "y", "z"]);
    assert(v.tipo === "refinado" && v.sistema.tipo === "finitas" && v.sistema.raices.length === 0, "sin puntos reales");
  });
  test("rechaza raíces omitidas, coordenadas, separadores y fuentes adulteradas", () => {
    const vs = ["x","y","z"], ss = ["x^2-1","y^2-1","z-x-y"], F = ss.map(leer), v = sistema(ss,vs);
    if (v.tipo !== "refinado" || v.sistema.tipo !== "finitas" || !v.coordenadas || !v.proyeccion.separador) throw new Error("separador finito");
    const falsos: SistemaPolinomicoRefinado[] = [{ ...v, sistema: { ...v.sistema, raices: v.sistema.raices.slice(1) } },
      { ...v, coordenadas: v.coordenadas.map(() => [q(99)]) }, { ...v, radical: { ...v.radical, anuladores: [] } as RadicalIdealCeroDimensional },
      { ...v, proyeccion: { ...v.proyeccion, separador: { ...v.proyeccion.separador, coeficientes: vs.map(() => q(0)) } } },
      { ...v, proyeccion: { ...v.proyeccion, variables: ["x","y","z","x"] } }];
    for (const f of falsos) assert(!verificarSistemaPolinomicoRefinado(F,vs,f,opt), "falso refinamiento");
    assert(!verificarSistemaPolinomicoRefinado([leer("x^2-2"),...F.slice(1)],vs,v,opt), "enlace al sistema original");
  });
  test("la comprobación de la proyección no aísla raíces ni factoriza", () => {
    const vs = ["x","y"], ss = ["(x-1)^3","y^2"], F = ss.map(leer), v = sistema(ss,vs);
    const factorizar = PolinomiosExactos.prototype.factorizar, raices = PolinomiosExactos.prototype.raices;
    try { PolinomiosExactos.prototype.factorizar = () => { throw new Error("factorización prohibida"); };
      PolinomiosExactos.prototype.raices = () => { throw new Error("aislamiento prohibido"); };
      assert(verificarSistemaPolinomicoRefinado(F,vs,v,opt), "prueba independiente");
    } finally { PolinomiosExactos.prototype.factorizar = factorizar; PolinomiosExactos.prototype.raices = raices; }
  });
  test("presupuestos y cancelación no publican una proyección parcial como completa", () => {
    const vs = ["x","y"], F = ["x^2","y^2"].map(leer);
    igual(resolverSistemaPolinomicoRefinado(F,vs,{cancelado:()=>true}).estado,"cancelado");
    igual(resolverSistemaPolinomicoRefinado(F,vs,{...opt,presupuesto:{operaciones:1}}).estado,"presupuesto");
    const r = resolverSistemaPolinomicoRefinado(F,vs,{...opt,presupuesto:{celdas:1}}); igual(r.estado,"presupuesto");
  });
});
