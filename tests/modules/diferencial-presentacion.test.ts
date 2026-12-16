import { describe, test, assert as afirmar, igual, aprox } from "../runner";
import { leerEntradaSimbolica, derivarGeneral, gradienteGeneral, jacobianoGeneral, hessianoGeneral,
  derivarImplicitaGeneral, presentarDiferencial, expresionExactaLatex, aplicacion, entero, simbolo, suma,
  CATALOGO, type PeticionPresentacionDiferencial, type OpcionesExactas } from "../../src/CAS/api";
import { compilarFuncion, compilarExpresion } from "../../src/algebra/evaluador";
import { compilarNativo } from "../../src/algebra/compilador";
import { normalizarEntrada } from "../../src/algebra/parser";
import { insertarProductoImplicito } from "../../src/engine/parsing/productoImplicito";
import { ramasDe } from "../../src/math/ramas";

const opciones: OpcionesExactas = { reloj: () => 0 };
function assert(v: unknown, mensaje = "presentación diferencial"): asserts v { afirmar(!!v, mensaje); }
const leer = (s: string) => leerEntradaSimbolica(s, "matematico")!.expresion;
function peticion(s: string): Extract<PeticionPresentacionDiferencial, { tipo: "derivada" }> {
  const expresion = leer(s), r = derivarGeneral(expresion, "x", 1, opciones);
  if (r.estado !== "calculado") throw new Error(s + ": " + r.motivo);
  return { tipo: "derivada", expresion, variable: "x", orden: 1, valor: r.valor };
}
function presentar(p: PeticionPresentacionDiferencial) {
  const r = presentarDiferencial(p, opciones);
  if (r.estado !== "calculado") throw new Error(p.tipo + ": " + r.motivo);
  return r.valor;
}
const preparar = (s: string) => insertarProductoImplicito(normalizarEntrada(s));
const finito = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

describe("Presentación diferencial exacta con dominio comprobado", () => {
  test("la fórmula escalar conserva coeficientes más allá de doble precisión", () => {
    const r = presentar(peticion("9007199254740993*sin(x)"));
    assert(r.textos[0][0].includes("9007199254740993"));
    assert(r.latex.includes("9007199254740993"));
    igual(r.condiciones.length, 0); igual(r.dominio, "suficiente-abierto");
    igual(r.textosCondicionados[0][0], r.textos[0][0]);
    assert(!r.latex.includes("9007199254740992"), "no reconstruir desde un double");
  });
  test("valor y dominio son obligaciones distintas antes de mostrar una derivada", () => {
    const p = peticion("tan(x)");
    const r = presentarDiferencial({ ...p, valor: { ...p.valor, condiciones: [] } }, opciones);
    igual(r.estado, "no-soportado", "definida tan no puede quedar implícita sin ninguna condición");
    assert(presentar(p).condicionesLatex.includes("\\ne 0"));
    igual(presentarDiferencial({ ...p, valor: { ...p.valor, derivada: entero(0) } }, opciones).estado, "no-soportado");
  });
  test("las guardas conservan fronteras, huecos, saltos y ramas principales", () => {
    const casos = [
      { s: "abs(x)", fuera: [0], x: -2, y: -1 },
      { s: "sqrt(x)", fuera: [-1, 0], x: 4, y: 0.25 },
      { s: "cbrt(x)", fuera: [0], x: -8, y: 1 / 12 },
      { s: "floor(x)", fuera: [-1, 0, 1], x: 0.4, y: 0 },
      { s: "round(x)", fuera: [-0.5, 0.5], x: 0.4, y: 0 },
      { s: "0/x", fuera: [0], x: -2, y: 0 },
      { s: "log(x,e)", fuera: [-1, 0], x: 2, y: 0.5 },
      { s: "potenciaReal(x,1/5)", fuera: [-1, 0], x: 1, y: 0.2 },
      { s: "atan2(x,1)", fuera: [0], x: 1, y: 0.5 },
    ];
    for (const c of casos) {
      const r = presentar(peticion(c.s)), texto = preparar(r.textosCondicionados[0][0]);
      const nativa = compilarFuncion(texto, "x"), general = compilarExpresion(texto);
      for (const x of c.fuera) {
        assert(!finito(nativa(x)), c.s + ": dominio nativo en " + x);
        assert(!finito(general({ x })), c.s + ": dominio general en " + x);
      }
      aprox(nativa(c.x) as number, c.y, 1e-12, c.s);
      aprox(general({ x: c.x }) as number, c.y, 1e-12, c.s);
      const ramas = ramasDe("y=" + texto);
      assert(ramas !== null && ramas.length === 1 && ramas[0].guardas.length > 0, "guardas extraídas: " + c.s);
    }
  });
  test("no combinar dos restricciones negativas como un producto positivo", () => {
    const p = peticion("sin(x)");
    const r = presentar({ ...p, valor: { ...p.valor, condiciones: [
      { tipo: "noNegativo", expr: simbolo("x") }, { tipo: "noNegativo", expr: suma([simbolo("x"), entero(1)]) },
    ] } });
    const f = compilarFuncion(preparar(r.textosCondicionados[0][0]), "x");
    assert(!finito(f(-2)), "ambos negativos no producen una guarda positiva");
    aprox(f(1) as number, Math.cos(1), 1e-12);
    const parcial = presentar({ ...p, valor: { ...p.valor, condiciones: [{ tipo: "noCero", expr: leer("1/x") }] } });
    const d = preparar(parcial.textosCondicionados[0][0]), nativa = compilarFuncion(d, "x"), general = compilarExpresion(d);
    assert(!finito(nativa(0)) && !finito(general({ x: 0 })), "0/(1/0) no prueba que 1/0 sea un real no nulo");
    aprox(nativa(2) as number, Math.cos(2), 1e-12);
    for (const s of ["dom(1,0*sqrt(-1))", "dom(1,1/0)", "dom(1,-1)"]) {
      assert(!finito(compilarExpresion(s)({})) && !finito(compilarFuncion(s, "x")(0)), "una guarda debe ser real finita: " + s);
    }
    igual(compilarExpresion("dom(1,0)")({}), 1, "la guarda cerrada incluye cero");
  });
  test("gradiente, jacobiano y hessiano mantienen filas, columnas y funciones n-arias", () => {
    const e = leer("sin(x*y)+hypot(x,y,z)"), vs = ["x", "y", "z"];
    const g = gradienteGeneral(e, vs, opciones), h = hessianoGeneral(e, vs, opciones);
    const j = jacobianoGeneral([e, leer("exp(z)+x")], vs, opciones);
    if (g.estado !== "calculado" || h.estado !== "calculado" || j.estado !== "calculado") throw new Error("generación matricial");
    for (const [p, filas] of [
      [{ tipo: "gradiente", expresion: e, variables: vs, valor: g.valor }, 1],
      [{ tipo: "hessiano", expresion: e, variables: vs, valor: h.valor }, 3],
      [{ tipo: "jacobiano", expresiones: [e, leer("exp(z)+x")], variables: vs, valor: j.valor }, 2],
    ] as const) {
      const r = presentar(p); igual(r.textos.length, filas);
      assert(r.textos.every(f => f.length === 3));
      assert(r.latex.includes("\\begin{pmatrix}") && r.latex.includes("\\operatorname{hypot}"));
    }
    const f = compilarExpresion(preparar(presentar({ tipo: "gradiente", expresion: e, variables: vs, valor: g.valor }).textosCondicionados[0][0]));
    aprox(f({ x: 1, y: 2, z: 2 }) as number, 2 * Math.cos(2) + 1 / 3, 1e-12);
  });
  test("la ecuación implícita publica ambas derivadas y F_y distinto de cero", () => {
    const e = leer("x^2+y^2-1"), d = derivarImplicitaGeneral(e, "x", "y", 2, opciones);
    if (d.estado !== "calculado") throw new Error(d.motivo);
    const r = presentar({ tipo: "implicita", expresion: e, independiente: "x", dependiente: "y", orden: 2, valor: d.valor });
    igual(r.textos.length, 2); assert(r.textos.every(f => f.length === 1));
    assert(r.condicionesLatex.includes("\\ne 0"));
    assert(r.ecuacion !== undefined && r.condicionesLatex.includes("=0"), "F=0 también es una condición local");
    igual(r.variables.join(","), "x,y"); igual(r.orden, 2);
    const primera = compilarExpresion(preparar(r.textosCondicionados[0][0]));
    assert(!finito(primera({ x: 1, y: 0 })), "punto vertical excluido");
    assert(!finito(primera({ x: 0, y: 2 })), "la fórmula implícita no se aplica fuera de F=0");
    aprox(primera({ x: 0, y: 1 }) as number, 0, 1e-12);
  });
  test("escritura registrada comprueba aridad de las funciones con varios argumentos", () => {
    for (const ficha of CATALOGO.values()) {
      const args = Array.from({ length: ficha.aridad ?? 3 }, (_, i) => simbolo(["x", "y", "z"][i]));
      assert(expresionExactaLatex(aplicacion(ficha.id, args)).length > 0, "escritura real de " + ficha.id);
    }
    assert(expresionExactaLatex(leer("hypot(x,y,z)")).includes("x,y,z"));
    assert(expresionExactaLatex(leer("atan2(y,x)")).includes("y,x"));
    assert(expresionExactaLatex(leer("nthRoot(x,3)")).includes("x,3"));
    for (const e of [aplicacion("sin", [entero(1), entero(2)]), aplicacion("log", []), aplicacion("hypot", [])]) {
      let rechazo = false; try { expresionExactaLatex(e); } catch { rechazo = true; } assert(rechazo, "aridad inválida");
    }
  });
  test("operación principal explícita coincide entre compiladores sin adquirir raíces impares", () => {
    for (const s of ["potenciaReal(x,1/3)", "potenciaReal(x,x)", "hypot(x,3,4)", "expm1(x)"]) {
      const t = preparar(s), general = compilarExpresion(t), nativa = compilarNativo(t, ["x"], ([x]) => general({ x }));
      assert(nativa !== null, "compilación nativa: " + s);
      for (const x of [-8, -1, 0, 0.5, 1, 2]) {
        const a = nativa!(x), b = general({ x }); igual(finito(a), finito(b), s + " en " + x);
        if (finito(a) && finito(b)) aprox(a, b, 1e-12 * (1 + Math.abs(a)), s);
      }
    }
    assert(!finito(compilarFuncion("potenciaReal(x,1/3)", "x")(-8)));
    aprox(compilarFuncion("x^(1/3)", "x")(-8) as number, -2, 1e-12, "la potencia racional conserva su propia rama");
    assert(!finito(compilarExpresion("potenciaReal(x,0)")({ x: 0 })));
  });
  test("comprobación, serialización y guardas comparten los recursos", () => {
    const p = peticion("exp(sin(x))*log(1+x^2,e)");
    igual(presentarDiferencial(p, { cancelado: () => true }).estado, "cancelado");
    igual(presentarDiferencial(p, { presupuesto: { operaciones: 0 } }).estado, "presupuesto");
    igual(presentarDiferencial(p, { presupuesto: { celdas: 2 } }).estado, "presupuesto");
    let fallo = false;
    try { presentarDiferencial(p, { cancelado: () => { throw new Error("callback presentación"); } }); }
    catch (e) { fallo = (e as Error).message === "callback presentación"; }
    assert(fallo, "propagar fallos del consumidor");
  });
});
