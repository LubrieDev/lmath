import { describe, test, assert, igual } from "../runner";
import { MotorTrabajosSimbolicos, leerEntradaSimbolica, extraerPolinomiosMultivariantes, racionales, type TrabajoSimbolico } from "../../src/CAS/api";
const q = (n: number) => racionales.rac(BigInt(n));
const leer = (s: string) => { const r = leerEntradaSimbolica(s, "matematico"); if (!r) throw new Error(s); return r.expresion; };
const extraido = extraerPolinomiosMultivariantes([leer("x-y"), leer("y^2-2")], ["x", "y"], { reloj: () => 0 });
if (extraido.estado !== "calculado") throw new Error(extraido.motivo);
const trabajos: readonly Exclude<TrabajoSimbolico, { tipo: "buscar" }>[] = [
  { tipo: "ceros-polinomicos", expresion: leer("-3*(x-1)^2*(y+2)^4"), variables: ["x", "y"] },
  { tipo: "radical-ideal", polinomios: extraido.valor, variables: ["x", "y"] },
  { tipo: "sistema-polinomico-refinado", ecuaciones: [leer("x^2"), leer("y^2")], variables: ["x", "y"] },
  { tipo: "ecuacion-radical", peticion: { expresion: leer("sqrt(x+1)-(x-1)"), variable: "x" } },
  { tipo: "sistema-radical-afin", peticion: { ecuaciones: [leer("sqrt(x+1)-(x-1)"), leer("y-x"), leer("z-2*x")], variables: ["x", "y", "z"], indiceRadical: 0 } },
  { tipo: "integral-definida-racional", peticion: { expresion: leer("1/(x^2+1)"), variable: "x", inferior: { tipo: "infinito", signo: -1 }, superior: { tipo: "infinito", signo: 1 } } },
  { tipo: "convergencia-racional", peticion: { expresion: leer("(x^2-2)/((x^2-2)*(x^2+1))"), variable: "x", inferior: { tipo: "infinito", signo: -1 }, superior: { tipo: "infinito", signo: 1 } } },
  { tipo: "hermite-racional", expresion: leer("1/(x^3+x+1)^2"), variable: "x" },
  { tipo: "integral-racional-raices", expresion: leer("1/(x^5+1)"), variable: "x" },
  { tipo: "integral-definida-raices", peticion: { expresion: leer("1/(x^5+1)"), variable: "x", inferior: { tipo: "finito", valor: q(0) }, superior: { tipo: "infinito", signo: 1 } } },
  {tipo:"derivada-general",expresion:leer("exp(sin(x))*log(1+x^2,e)"),variable:"x",orden:1},
  {tipo:"gradiente-general",expresion:leer("sin(x*y)+z^2"),variables:["x","y","z"]},
  {tipo:"jacobiano-general",expresiones:[leer("x*y"),leer("exp(x)+z")],variables:["x","y","z"]},
  {tipo:"hessiano-general",expresion:leer("x^2+x*y+y^2+z^2"),variables:["x","y","z"]},
  {tipo:"derivada-implicita",expresion:leer("x^2+y^2-1"),independiente:"x",dependiente:"y",orden:2},
  { tipo: "operacion-expresion", peticion: { operacion: "parciales", expresion: leer("1/(x^3-x)"), variable: "x" } },
  { tipo: "lineal-general", matriz: [[q(1), q(2), q(0)], [q(0), q(1), q(3)], [q(0), q(0), q(1)]], independientes: [q(5), q(11), q(3)] },
  { tipo: "factor-racional", polinomio: [q(-1), q(0), q(0), q(0), q(1)] },
  {tipo:"factor-finito",polinomio:[1,0,0,0,1],primo:5},
  {tipo:"hensel",polinomio:[q(-1),q(0),q(0),q(0),q(1)],primo:3,exponente:6},
  { tipo: "integral-racional", expresion: leer("1/(x^2+x+1)"), variable: "x" },
  { tipo: "limite-racional", peticion: { expresion: leer("(x^2-1)/(x-1)"), variable: "x", punto: { tipo: "finito", valor: q(1) }, direccion: "ambas" } },
  { tipo: "serie-racional", peticion: { expresion: leer("1/(x*(1-x))"), variable: "x", centro: q(0), orden: 5 } },
  { tipo: "matriz-exacta", matriz: [[q(1), q(2)], [q(3), q(4)]] },
  { tipo: "groebner", polinomios: extraido.valor, variables: ["x", "y"] },
  { tipo: "sistema-polinomico", ecuaciones: [leer("x-y"), leer("y^2-2")], variables: ["x", "y"] },
  { tipo: "relacion-racional", peticion: { expresion: leer("(x^2-1)/(x-1)"), variable: "x", operador: ">=" } },
  { tipo: "cuadratica-exacta", expresion: leer("(x-1)^2+2*(y+2)^2+3"), variables: ["x", "y"] },
  { tipo: "suma-polinomica", peticion: { expresion: leer("x^3"), variable: "x", inferior: 1n, superior: 1000n } },
  { tipo: "recurrencia-racional", peticion: { coeficientes: [q(1), q(1)], iniciales: [q(0), q(1)] } },
  { tipo: "termino-recurrencia", peticion: { coeficientes: [q(1), q(1)], iniciales: [q(0), q(1)] }, indice: 100n },
  { tipo: "edo-lineal", peticion: { a:q(1),b:q(2),forzamiento:[q(0),q(0),q(1)],variable:"x",inicial:{punto:q(2),valor:q(5)} } },
  { tipo: "lineal-parametrica", peticion: {a:[q(-2),q(0),q(1)],b:[q(1)],parametro:"p",variable:"x"} },
  { tipo: "sistema-parametrico", peticion:{parametro:"p",variables:["x","y"],matriz:[[[q(-2),q(0),q(1)],[]],[[],[q(1)]]],independientes:[[q(1)],[q(2)]]} },
  { tipo: "lineal-algebraica", raiz: {polinomio:[q(-2),q(0),q(1)],a:q(1),b:q(2)},matriz:[[[q(0),q(1)],[q(1)]],[[q(1)],[q(0),q(1)]]],independientes:[[q(2),q(1)],[q(1),q(2)]] },
  { tipo: "espacios-propios-reales", matriz:[[q(0),q(2)],[q(1),q(0)]] },
  { tipo: "serie-elemental", peticion:{expresion:leer("sin(x)/x"),variable:"x",centro:q(0),orden:6} },
  { tipo: "limite-elemental", peticion:{expresion:leer("sin(x)/x"),variable:"x",punto:{tipo:"finito",valor:q(0)},direccion:"ambas"} },
];
describe("Ejecución compartida: operaciones de expansión del CAS", () => {
  test("cada operación publica proveedor, verificador y resultado discriminado", () => {
    const motor = new MotorTrabajosSimbolicos();
    for (const s of trabajos) { const r = motor.ejecutar(s);
      assert(r.estado === "terminado", s.tipo); if (r.estado !== "terminado") continue;
      igual(r.tipo, s.tipo); assert(!!r.diagnostico?.proveedor && !!r.diagnostico?.verificador && !r.diagnostico.verificador.startsWith("no-"), "verificación identificada");
      if (r.tipo === "lineal-general" && r.valor.estado === "demostrada" && r.valor.tipo !== "incompatible") igual(r.valor.particular.map(racionales.aTexto).join(), "1,2,3");
      if (r.tipo === "limite-racional" && r.valor.estado === "calculado" && r.valor.valor.tipo === "finito") igual(racionales.aTexto(r.valor.valor.valor), "2");
    }
  });
  test("solo se memorizan respuestas completas verificadas", () => {
    const motor = new MotorTrabajosSimbolicos({entradas:trabajos.length,bytes:4*1024*1024});
    for (const s of trabajos) { const a = motor.ejecutar(s), b = motor.ejecutar(s);
      assert(a.estado === "terminado" && !a.cache && b.estado === "terminado" && b.cache, s.tipo); }
    igual(motor.estadisticasCache().entradas, trabajos.length);
  });
  test("un resultado sin admisión conserva el estado y no entra en caché", () => {
    const motor = new MotorTrabajosSimbolicos(), s: TrabajoSimbolico = { tipo: "integral-racional", expresion: leer("sin(x)"), variable: "x" };
    for (let i = 0; i < 2; i++) { const r = motor.ejecutar(s);
      assert(r.estado === "terminado" && r.tipo === "integral-racional" && r.valor.estado === "no-soportado" && !r.cache, "alcance conservado"); }
    igual(motor.estadisticasCache().entradas, 0);
  });
  test("agotamiento conserva diagnóstico y no autoriza un valor parcial", () => {
    const motor = new MotorTrabajosSimbolicos();
    for (const s of trabajos) { const r = motor.ejecutar({ ...s, presupuesto: { operaciones: 0 } });
      assert(r.estado === "terminado" && "estado" in r.valor && r.valor.estado === "presupuesto" && !r.cache, s.tipo); }
    igual(motor.estadisticasCache().entradas, 0);
  });
  test("structured clone preserva bigint, familias y series negativas", () => {
    const motor = new MotorTrabajosSimbolicos();
    const s: TrabajoSimbolico = { tipo: "lineal-general", matriz: [[q(1), q(1)], [q(2), q(2)]], independientes: [q(1), q(2)] };
    const r = structuredClone(motor.ejecutar(structuredClone(s)));
    assert(r.estado === "terminado" && r.tipo === "lineal-general" && r.valor.estado === "demostrada" && r.valor.tipo === "familia", "familia exacta transportable");
    const l = structuredClone(motor.ejecutar(trabajos.find(t=>t.tipo==="serie-racional")!));
    assert(l.estado === "terminado" && l.tipo === "serie-racional" && l.valor.estado === "calculado" && l.valor.valor.inicio === -1, "Laurent transportable");
  });
  test("la clave distingue centro, dirección, variable y coeficientes", () => {
    const motor = new MotorTrabajosSimbolicos();
    for (const c of [0, 1, 2]) { const r = motor.ejecutar({ tipo: "limite-racional", peticion: { expresion: leer("x+1"), variable: "x", punto: { tipo: "finito", valor: q(c) }, direccion: "ambas" } });
      assert(r.estado === "terminado" && !r.cache, "centros distintos"); }
    igual(motor.estadisticasCache().entradas, 3);
  });
  test("el orden de Gröbner se transporta, se comprueba y separa la caché", () => {
    const motor = new MotorTrabajosSimbolicos();
    const ps = extraerPolinomiosMultivariantes([leer("x*z-y^2"), leer("x^2-z")], ["x", "y", "z"]);
    assert(ps.estado === "calculado", "entrada exacta"); if (ps.estado !== "calculado") return;
    for (const orden of ["lex", "grlex", "grevlex"] as const) {
      const s: TrabajoSimbolico = { tipo: "groebner", polinomios: ps.valor, variables: ["x", "y", "z"], orden };
      const a = motor.ejecutar(structuredClone(s)), b = motor.ejecutar(s);
      assert(a.estado === "terminado" && a.tipo === "groebner" && a.valor.estado === "calculado" &&
        a.valor.valor.orden === orden && !a.cache, "orden vinculado al pedido");
      assert(b.estado === "terminado" && b.cache, "caché de su orden");
    }
    igual(motor.estadisticasCache().entradas, 3);
    const r = motor.ejecutar({ tipo: "groebner", polinomios: ps.valor, variables: ["x", "y", "z"], orden: "local" } as unknown as TrabajoSimbolico);
    assert(r.estado === "terminado" && r.tipo === "groebner" && r.valor.estado === "entrada-invalida" && !r.cache, "orden ajeno explícito");
    igual(motor.estadisticasCache().entradas, 3);
  });
  test("la conversión de orden usa certificado, sesión y caché propios", () => {
    const motor = new MotorTrabajosSimbolicos();
    const f = extraerPolinomiosMultivariantes([leer("x^2-y"), leer("x*y-1")], ["x", "y"]);
    assert(f.estado === "calculado", "entrada total"); if (f.estado !== "calculado") return;
    const inicial = motor.ejecutar({ tipo: "groebner", polinomios: f.valor, variables: ["x", "y"], orden: "grevlex" });
    assert(inicial.estado === "terminado" && inicial.tipo === "groebner" && inicial.valor.estado === "calculado", "base inicial verificada");
    if (inicial.estado !== "terminado" || inicial.tipo !== "groebner" || inicial.valor.estado !== "calculado") return;
    for (const orden of ["lex", "grlex"] as const) {
      const s: TrabajoSimbolico = { tipo: "cambiar-orden-groebner", polinomios: f.valor, variables: ["x", "y"], inicial: inicial.valor.valor, orden };
      const r = motor.ejecutar(s), cache = motor.ejecutar(s);
      assert(r.estado === "terminado" && r.tipo === "cambiar-orden-groebner" && r.valor.estado === "calculado" &&
        r.valor.valor.orden === orden && !r.cache && r.diagnostico?.verificador === "verificarGroebner", "conversión verificada");
      assert(cache.estado === "terminado" && cache.cache, "caché ligada a ambas bases y al destino");
      const sinPresupuesto = motor.ejecutar({ ...s, presupuesto: { operaciones: 0 } });
      assert(sinPresupuesto.estado === "terminado" && sinPresupuesto.tipo === "cambiar-orden-groebner" && sinPresupuesto.valor.estado === "presupuesto" && !sinPresupuesto.cache, "no ignora el nuevo presupuesto");
    }
    const pipeline: TrabajoSimbolico = { tipo: "groebner", polinomios: f.valor, variables: ["x", "y"], orden: "lex", ordenInicial: "grevlex" };
    const r = motor.ejecutar(pipeline);
    assert(r.estado === "terminado" && r.tipo === "groebner" && r.valor.estado === "calculado" && r.valor.valor.orden === "lex" && !r.cache, "pipeline comparte presupuesto y publica destino verificado");
    const repetido = motor.ejecutar(pipeline);
    assert(repetido.estado === "terminado" && repetido.cache, "pipeline transportable y cacheado por el método");
  });
});
