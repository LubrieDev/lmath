import { describe, test, assert, igual } from "../runner";
import { resolverEcuacionRadical, verificarEcuacionRadical, leerEntradaSimbolica, racionales,
  resolverSistemaRadicalAfin, verificarSistemaRadicalAfin, entero, simbolo, suma, producto, potencia, resta, aplicacion,
  type Expresion, type EcuacionRadicalReal, type PeticionSistemaRadicalAfin, type SistemaRadicalAfin } from "../../src/CAS/api";
import { CampoRaizReal } from "../../src/CAS/algebra/campoAlgebraico";
import { PolinomiosExactos } from "../../src/CAS/transformar/exactos/polinomios";
import { RecursosExactos } from "../../src/CAS/transformar/exactos/recursos";
const opt = { reloj: () => 0, presupuesto: { operaciones: 2000000, celdas: 2000000 } };
const leer = (s: string) => { const r = leerEntradaSimbolica(s, "matematico"); if (!r) throw new Error(s); return r.expresion; };
const solicitud = (s: string, variable = "x") => ({ expresion: leer(s), variable });
function resolver(s: string, variable = "x"): EcuacionRadicalReal {
  const peticion = solicitud(s, variable), r = resolverEcuacionRadical(peticion, opt);
  assert(r.estado === "calculado", `${s}: ${r.estado} ${"motivo" in r ? r.motivo : ""}`);
  if (r.estado !== "calculado") throw new Error("sin resultado");
  assert(verificarEcuacionRadical(peticion, r.valor, opt), s); return r.valor;
}
function comprobarRacionales(s: string, esperadas: readonly bigint[], variable = "x"): void {
  const v = resolver(s, variable);
  if (v.tipo === "vacio") { igual(esperadas.length, 0, s); return; }
  assert(v.tipo === "finitas", s); if (v.tipo !== "finitas") return;
  igual(v.admitidas.filter(Boolean).length, esperadas.length, s);
  const p = new PolinomiosExactos(new RecursosExactos(opt));
  const coordenada = v.sistema.coordenadas[v.sistema.certificado.variables.indexOf(variable)];
  for (const n of esperadas) assert(v.sistema.raices.some((r, i) => v.admitidas[i] && new CampoRaizReal(r, p).iguales(coordenada, [racionales.rac(n)])), `${s}: ${n}`);
}
describe("Ecuaciones radicales: eliminación exacta y validación original", () => {
  test("sqrt(x+1)=x-1 conserva solo 3 y rechaza la raíz espuria", () => {
    comprobarRacionales("sqrt(x+1)-(x-1)", [3n]);
    const v = resolver("sqrt(x+1)-(x-1)"); assert(v.tipo === "finitas" && v.admitidas.some(b => !b), "conserva la cobertura de candidatos rechazados");
    comprobarRacionales("sqrt(x+1)+1", []);
  });
  test("raíces pares e impares respetan sus ramas reales", () => {
    for (const n of [2, 4, 6, 8]) comprobarRacionales(`nthRoot(x,${n})-2`, [2n ** BigInt(n)]);
    for (const n of [3, 5, 7]) comprobarRacionales(`nthRoot(x,${n})+2`, [-(2n ** BigInt(n))]);
    comprobarRacionales("cbrt(x+1)+2", [-9n]);
  });
  test("radicales anidados se validan sin aproximar sus signos", () => {
    const v = resolver("sqrt(x+sqrt(x))-2"); assert(v.tipo === "finitas", "finito"); if (v.tipo !== "finitas") return;
    igual(v.admitidas.filter(Boolean).length, 1);
    const p = new PolinomiosExactos(new RecursosExactos(opt)), q = v.sistema.coordenadas[v.sistema.certificado.variables.indexOf("x")];
    for (let i = 0; i < v.admitidas.length; i++) if (v.admitidas[i]) {
      const c = new CampoRaizReal(v.sistema.raices[i], p);
      assert(c.cero(c.suma(c.resta(c.producto(q, q), c.producto([racionales.rac(9n)], q)), [racionales.rac(16n)])), "x²−9x+16");
      assert(c.signo(c.resta(q, [racionales.rac(2n)])) > 0 && c.signo(c.resta(q, [racionales.rac(3n)])) < 0, "rama 2<x<3");
    }
  });
  test("varios radicales y constantes racionales comparten una eliminación", () => {
    comprobarRacionales("sqrt(x+1)+sqrt(x-2)-3", [3n]);
    comprobarRacionales("sqrt(x)/2+sqrt(x)/3+sqrt(x)/6-2", [4n]);
    comprobarRacionales("sqrt(x-9007199254740993)-2", [9007199254740997n]);
  });
  test("los denominadores originales no desaparecen al cancelar", () => {
    comprobarRacionales("(sqrt(x)-1)/(x-1)", []);
    comprobarRacionales("0/(x-1)+sqrt(x)-1", []);
    comprobarRacionales("(sqrt(x)-2)/(sqrt(x)-1)", [4n]);
    comprobarRacionales("0*sqrt(x)+x+1", []);
  });
  test("identidades y familias positivas conservan una descripción condicional", () => {
    for (const s of ["sqrt(x)^2-x", "sqrt(x)^0-1", "0*sqrt(-1)", "sqrt(x^2)-x"]) {
      const v = resolver(s); igual(v.tipo, "condicional", s);
      igual(v.alcance, "algebraizacion-exacta-con-ramas-reales-sin-proyeccion");
    }
  });
  test("cambia la coordenada o usa un separador cuando colisiona la proyección", () => {
    comprobarRacionales("sqrt(x)^2-1", [1n]);
    comprobarRacionales("sqrt(1)*(x^2-1)", [-1n, 1n]);
    const v = resolver("sqrt(1)*(x^2-1)"); assert(!!v.algebraizacion.separador || !!v.refinamiento?.proyeccion.separador, "separador racional comprobado");
  });
  test("se resuelve respecto a la variable declarada sin capturar los auxiliares", () => {
    comprobarRacionales("sqrt(t+1)-(t-1)", [3n], "t");
    const x = simbolo("x__r0"), s = { expresion: resta(aplicacion("sqrt", [suma([x, entero(1)])]), resta(x, entero(1))), variable: x.nombre };
    const r = resolverEcuacionRadical(s, opt);
    assert(r.estado === "calculado" && r.valor.tipo === "finitas" && verificarEcuacionRadical(s, r.valor, opt), "nombre del AST sin captura");
    if (r.estado === "calculado" && r.valor.tipo === "finitas") igual(r.valor.admitidas.filter(Boolean).length, 1);
  });
  test("los nilpotentes auxiliares no ocultan soluciones radicales finitas", () => {
    for (const s of ["sqrt(x^2-2)+sqrt(2-x^2)", "sqrt(x^2-2)-sqrt(2-x^2)"]) {
      const v = resolver(s); assert(v.tipo === "finitas" && !!v.refinamiento, "proyección radical refinada"); if (v.tipo !== "finitas") continue;
      igual(v.admitidas.filter(Boolean).length, 2);
      const p = new PolinomiosExactos(new RecursosExactos(opt)), q = v.sistema.coordenadas[v.sistema.certificado.variables.indexOf("x")];
      for (const r of v.sistema.raices) assert(new CampoRaizReal(r, p).cero(p.suma(p.producto(q, q), [racionales.rac(-2n)])), "x²=2 exactamente");
    }
    comprobarRacionales("sqrt((x-1)^2)+sqrt(-(x-1)^2)", [1n]);
    comprobarRacionales("sqrt((x-9007199254740993)^2)+sqrt(-(x-9007199254740993)^2)", [9007199254740993n]);
  });
  test("el refinamiento conserva polos y ramas de constantes radicales", () => {
    comprobarRacionales("sqrt(x^2-2)+sqrt(2-x^2)+0/(x^2-2)", []);
    const v = resolver("sqrt(x^2-2)+sqrt(2-x^2)+0/(x-sqrt(2))");
    assert(v.tipo === "finitas" && !!v.refinamiento, "saturación y radicalización"); if (v.tipo !== "finitas") return;
    igual(v.admitidas.filter(Boolean).length, 1); assert(v.admitidas.some(b => !b), "conserva candidato de la otra rama constante");
    const p = new PolinomiosExactos(new RecursosExactos(opt)), q = v.sistema.coordenadas[v.sistema.certificado.variables.indexOf("x")];
    v.sistema.raices.forEach((r, i) => { if (v.admitidas[i]) igual(new CampoRaizReal(r, p).signo(q), -1, "solo -sqrt(2)"); });
  });
  test("la prueba de ceros refinados no se sustituye por igualdad de ideales", () => {
    const s = solicitud("sqrt(x^2-2)+sqrt(2-x^2)"), v = resolver("sqrt(x^2-2)+sqrt(2-x^2)");
    assert(v.tipo === "finitas" && !!v.refinamiento, "finito refinado"); if (v.tipo !== "finitas" || !v.refinamiento) return;
    const r = v.refinamiento, falsos: EcuacionRadicalReal[] = [
      { ...v, refinamiento: undefined }, { ...v, sistema: { ...v.sistema, raices: v.sistema.raices.slice(1) } },
      { ...v, refinamiento: { ...r, radical: { ...r.radical, radical: r.radical.original } } },
      { ...v, refinamiento: { ...r, proyeccion: { variables: [...r.proyeccion.variables].reverse() } } },
      { ...v, admitidas: v.admitidas.map(() => false) },
      { ...v, sistema: { ...v.sistema, coordenadas: v.sistema.coordenadas.map(() => []) } },
    ];
    for (const falso of falsos) assert(!verificarEcuacionRadical(s, falso, opt), "cadena de certificados alterada");
    assert(!verificarEcuacionRadical(solicitud("sqrt(x^2-3)+sqrt(3-x^2)"), v, opt), "fuente original obligatoria");
    const directo = resolver("sqrt(x+1)-(x-1)"), discriminanteFalso = { ...r, tipo: "directo" };
    assert(!verificarEcuacionRadical(solicitud("sqrt(x+1)-(x-1)"), { ...directo, refinamiento: discriminanteFalso }, opt),
      "propiedades extra del testigo no sustituyen el tipo de prueba requerido");
  });
  test("separadores refinados enlazan las coordenadas sin cambiar la algebraización original", () => {
    const s = solicitud("sqrt(1)*(x^2-1)"), v = resolver("sqrt(1)*(x^2-1)");
    assert(v.tipo === "finitas" && !!v.refinamiento?.proyeccion.separador, "separador"); if (v.tipo !== "finitas" || !v.refinamiento) return;
    igual(v.algebraizacion.ecuaciones.length, 2); igual(v.algebraizacion.variables.length, 2);
    igual(v.sistema.certificado.variables.length, 3);
    const r = v.refinamiento, separador = r.proyeccion.separador!;
    assert(!verificarEcuacionRadical(s, { ...v, refinamiento: { ...r, proyeccion: { ...r.proyeccion, separador: { ...separador, coeficientes: separador.coeficientes.map(() => racionales.UNO) } } } }, opt), "forma separadora enlazada");
  });
  test("el comprobador refinado no genera bases, factores ni aislamientos", () => {
    const s = solicitud("sqrt(x^2-2)+sqrt(2-x^2)"), v = resolver("sqrt(x^2-2)+sqrt(2-x^2)");
    const factorizar = PolinomiosExactos.prototype.factorizar, raices = PolinomiosExactos.prototype.raices;
    try {
      PolinomiosExactos.prototype.factorizar = () => { throw new Error("factorización prohibida en el comprobador"); };
      PolinomiosExactos.prototype.raices = () => { throw new Error("aislamiento prohibido en el comprobador"); };
      assert(verificarEcuacionRadical(s, structuredClone(v), opt), "prueba independiente");
    } finally { PolinomiosExactos.prototype.factorizar = factorizar; PolinomiosExactos.prototype.raices = raices; }
  });
  test("generación y prueba refinadas conservan una sola sesión de recursos", () => {
    const s = solicitud("sqrt(x^2-2)+sqrt(2-x^2)"), r = resolverEcuacionRadical(s, opt); if (r.estado !== "calculado") throw new Error(r.motivo);
    const recursos = new RecursosExactos({ ...opt, presupuesto: { operaciones: r.estadisticas.operaciones, celdas: 2000000 } });
    const v = resolverEcuacionRadical(s, { recursos }); assert(v.estado === "calculado", "generación financiada"); if (v.estado !== "calculado") return;
    assert(!verificarEcuacionRadical(s, v.valor, { recursos }) && recursos.falloSesion?.estado === "presupuesto", "prueba no reinicia el contador");
    igual(resolverEcuacionRadical(s, { cancelado: () => true }).estado, "cancelado");
  });
  test("el comprobador rechaza ramas, ecuaciones, raíces y metadatos alterados", () => {
    const s = solicitud("sqrt(x+1)-(x-1)"), v = resolver("sqrt(x+1)-(x-1)");
    assert(v.tipo === "finitas", "finito"); if (v.tipo !== "finitas") return;
    const falsos: EcuacionRadicalReal[] = [
      { ...v, admitidas: v.admitidas.map(() => true) }, { ...v, admitidas: v.admitidas.slice(1) },
      { ...v, variable: "y" }, { ...v, algebraizacion: { ...v.algebraizacion, ecuaciones: v.algebraizacion.ecuaciones.map(() => entero(0)) } },
      { ...v, algebraizacion: { ...v.algebraizacion, definiciones: [] } },
      { ...v, sistema: { ...v.sistema, raices: v.sistema.raices.slice(1) } },
      { ...v, sistema: { ...v.sistema, coordenadas: v.sistema.coordenadas.map(() => [racionales.rac(0n)]) } },
    ];
    for (const f of falsos) assert(!verificarEcuacionRadical(s, f, opt), "certificado falso");
  });
  test("la comprobación acepta nombres auxiliares distintos sin aislar raíces", () => {
    const s = solicitud("sqrt(x+1)-(x-1)"), v = resolver("sqrt(x+1)-(x-1)");
    assert(v.tipo === "finitas", "finito"); if (v.tipo !== "finitas") return;
    const viejo = v.algebraizacion.definiciones[0].variable, nuevo = "otroTestigo";
    const cambiar = (e: Expresion): Expresion => e.clase === "simbolo" ? simbolo(e.nombre === viejo ? nuevo : e.nombre)
      : e.clase === "suma" ? suma(e.sumandos.map(cambiar)) : e.clase === "producto" ? producto(e.factores.map(cambiar))
      : e.clase === "potencia" ? potencia(cambiar(e.base), cambiar(e.exponente)) : e;
    const f = { ...v, algebraizacion: { ...v.algebraizacion,
      definiciones: v.algebraizacion.definiciones.map(d => ({ ...d, variable: d.variable === viejo ? nuevo : d.variable })),
      variables: v.algebraizacion.variables.map(n => n === viejo ? nuevo : n), ecuaciones: v.algebraizacion.ecuaciones.map(cambiar) },
      sistema: { ...v.sistema, certificado: { ...v.sistema.certificado, variables: v.sistema.certificado.variables.map(n => n === viejo ? nuevo : n) } } };
    const raices = PolinomiosExactos.prototype.raices;
    try { PolinomiosExactos.prototype.raices = () => { throw new Error("aislamiento prohibido"); };
      assert(verificarEcuacionRadical(s, f, opt), "testigo alternativo independiente");
    } finally { PolinomiosExactos.prototype.raices = raices; }
  });
  test("presupuesto, cancelación y alcance siguen siendo estados distintos", () => {
    const s = solicitud("sqrt(x+1)-(x-1)");
    igual(resolverEcuacionRadical(s, { cancelado: () => true }).estado, "cancelado");
    for (const presupuesto of [{ operaciones: 0 }, { celdas: 1 }, { grado: 0 }, { nodos: 1 }])
      igual(resolverEcuacionRadical(s, { ...opt, presupuesto }).estado, "presupuesto");
    for (const texto of ["sin(x)", "sqrt(x+y)", "nthRoot(x,9)", "nthRoot(x,0)", "sqrt(x)^y"])
      igual(resolverEcuacionRadical(solicitud(texto), opt).estado, "no-soportado", texto);
    igual(resolverEcuacionRadical(solicitud("0^0+sqrt(x)"), opt).estado, "entrada-invalida");
  });
});

describe("Sistemas radicales con una recta afín certificada", () => {
  const sistema = (expresiones: readonly string[], indiceRadical = 0): PeticionSistemaRadicalAfin => ({ ecuaciones: expresiones.map(leer), variables: ["x", "y", "z"], indiceRadical });
  const calcular = (s: PeticionSistemaRadicalAfin): SistemaRadicalAfin => {
    const r = resolverSistemaRadicalAfin(s, opt); assert(r.estado === "calculado", `${r.estado}: ${"motivo" in r ? r.motivo : ""}`);
    if (r.estado !== "calculado") throw new Error("sin sistema");
    assert(verificarSistemaRadicalAfin(s, r.valor, opt), "certificado compuesto"); return r.valor;
  };
  test("la recta afín y la rama radical producen todas las coordenadas originales", () => {
    const s = sistema(["sqrt(x+1)-(x-1)", "y-2*x-1", "z+x-3"]), v = calcular(s);
    assert(v.tipo === "reducido" && v.radical.tipo === "finitas" && !!v.coordenadas, "finito");
    if (v.tipo !== "reducido" || v.radical.tipo !== "finitas" || !v.coordenadas) return;
    igual(v.radical.admitidas.filter(Boolean).length, 1);
    const p = new PolinomiosExactos(new RecursosExactos(opt));
    v.radical.sistema.raices.forEach((r, i) => { if (v.radical.tipo !== "finitas" || !v.radical.admitidas[i]) return;
      const c = new CampoRaizReal(r, p); [3n, 7n, 0n].forEach((n, j) => assert(c.iguales(v.coordenadas![j], [racionales.rac(n)]), `${j}`)); });
  });
  test("también admite sistemas de otras dimensiones y orden de ecuaciones", () => {
    const s: PeticionSistemaRadicalAfin = { ecuaciones: [leer("y-2*x"), leer("sqrt(x+1)-(x-1)")], variables: ["x", "y"], indiceRadical: 1 };
    const v = calcular(s); assert(v.tipo === "reducido" && v.coordenadas?.length === 2, "dos coordenadas");
    const cuatro: PeticionSistemaRadicalAfin = { ecuaciones: [leer("sqrt(w+1)-(w-1)"), leer("x-w"), leer("y-2*w"), leer("z+w")], variables: ["w", "x", "y", "z"], indiceRadical: 0 };
    const q = calcular(cuatro); assert(q.tipo === "reducido" && q.coordenadas?.length === 4, "cuatro coordenadas");
  });
  test("incompatibilidad afín y denominadores excluidos prueban conjuntos vacíos", () => {
    igual(calcular(sistema(["sin(z)", "x-1", "x-2"])).tipo, "vacio");
    const v = calcular(sistema(["(sqrt(x)-1)/(x-1)", "y", "z"]));
    assert(v.tipo === "reducido" && v.radical.tipo === "vacio" && v.coordenadas === null, "la saturación excluye x=1");
  });
  test("una reducción condicional no se confunde con ausencia de soluciones", () => {
    const v = calcular(sistema(["sqrt(x)^2-x", "y", "z"]));
    assert(v.tipo === "reducido" && v.radical.tipo === "condicional" && v.coordenadas === null, "familia real pendiente de proyección");
  });
  test("la recta afín compone coordenadas después de eliminar multiplicidades radicales", () => {
    const v = calcular(sistema(["sqrt(x^2-2)+sqrt(2-x^2)", "y-3*x-1", "z+2*x-5"]));
    assert(v.tipo === "reducido" && v.radical.tipo === "finitas" && !!v.radical.refinamiento && !!v.coordenadas, "finito refinado");
    if (v.tipo !== "reducido" || v.radical.tipo !== "finitas" || !v.coordenadas) return;
    igual(v.radical.admitidas.filter(Boolean).length, 2);
    const p = new PolinomiosExactos(new RecursosExactos(opt)), [x, y, z] = v.coordenadas;
    for (const r of v.radical.sistema.raices) {
      const c = new CampoRaizReal(r, p);
      assert(c.cero(p.suma(p.producto(x, x), [racionales.rac(-2n)])), "x²=2");
      assert(c.iguales(y, p.suma(p.escalar(x, racionales.rac(3n)), [racionales.UNO])), "y=3x+1");
      assert(c.iguales(z, p.suma(p.escalar(x, racionales.rac(-2n)), [racionales.rac(5n)])), "z=5−2x");
    }
  });
  test("rechaza coordenadas, reducción lineal y selección radical adulteradas", () => {
    const s = sistema(["sqrt(x+1)-(x-1)", "y-x", "z-2*x"]), v = calcular(s);
    assert(v.tipo === "reducido" && v.radical.tipo === "finitas" && !!v.coordenadas, "finito");
    if (v.tipo !== "reducido" || v.radical.tipo !== "finitas" || !v.coordenadas) return;
    const falsos: SistemaRadicalAfin[] = [
      { ...v, coordenadas: v.coordenadas.map(() => []) }, { ...v, parametro: "x" },
      { ...v, radical: { ...v.radical, admitidas: v.radical.admitidas.map(() => true) } },
      { ...v, lineal: { ...v.lineal, particular: v.lineal.particular.map(() => racionales.rac(5n)) } },
    ];
    for (const f of falsos) assert(!verificarSistemaRadicalAfin(s, f, opt), "falsificación");
    assert(!verificarSistemaRadicalAfin({ ...s, ecuaciones: [leer("sqrt(x+1)-(x-1)"), leer("y-x-1"), leer("z-2*x")] }, v, opt), "enlace a las ecuaciones originales");
  });
  test("el parámetro nuevo no captura variables ni parámetros no declarados", () => {
    const x = simbolo("parametroRadical"), y = simbolo("y"), z = simbolo("z");
    const s: PeticionSistemaRadicalAfin = { variables: [x.nombre, "y", "z"], indiceRadical: 0,
      ecuaciones: [resta(aplicacion("sqrt", [suma([x, entero(1)])]), resta(x, entero(1))), resta(y, x), resta(z, x)] };
    const v = calcular(s); assert(v.tipo === "reducido" && v.parametro !== x.nombre, "nombre fresco");
    const libre = sistema(["sqrt(x)-y", "y-x", "z"]);
    const bad = { ...libre, ecuaciones: [resta(aplicacion("sqrt", [simbolo("x")]), simbolo("parametroRadical")), ...libre.ecuaciones.slice(1)] };
    igual(resolverSistemaRadicalAfin(bad, opt).estado, "no-soportado", "el parámetro libre no se vuelve la incógnita auxiliar");
  });
  test("exige una recta afín y comparte el presupuesto hasta la comprobación", () => {
    const s = sistema(["sqrt(x+1)-(x-1)", "y-x", "z-2*x"]);
    igual(resolverSistemaRadicalAfin(s, { cancelado: () => true }).estado, "cancelado");
    for (const presupuesto of [{ operaciones: 0 }, { celdas: 1 }, { nodos: 1 }]) igual(resolverSistemaRadicalAfin(s, { ...opt, presupuesto }).estado, "presupuesto");
    igual(resolverSistemaRadicalAfin(sistema(["sqrt(x)-1", "y", "2*y"]), opt).estado, "no-soportado", "dos parámetros libres");
    igual(resolverSistemaRadicalAfin({ ...s, indiceRadical: 3 }, opt).estado, "entrada-invalida");
    const recursos = new RecursosExactos(opt), r = resolverSistemaRadicalAfin(s, { recursos }); assert(r.estado === "calculado", "generación");
    if (r.estado !== "calculado") return;
    const limitado = new RecursosExactos({ ...opt, presupuesto: { operaciones: recursos.estadisticas.operaciones, celdas: 2000000 } });
    const q = resolverSistemaRadicalAfin(s, { recursos: limitado }); assert(q.estado === "calculado", "solo generación financiada");
    if (q.estado !== "calculado") return;
    assert(!verificarSistemaRadicalAfin(s, q.valor, { recursos: limitado }) && limitado.falloSesion?.estado === "presupuesto", "no reinicia la sesión al verificar");
  });
});
