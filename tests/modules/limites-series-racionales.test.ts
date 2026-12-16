import { describe, test, assert, igual } from "../runner";
import { leerEntradaSimbolica, limiteRacional, verificarLimiteRacional, serieRacional, verificarSerieRacional, racionales,
  type Expresion, type PeticionLimiteRacional } from "../../src/CAS/api";
const leer = (s: string): Expresion => { const e = leerEntradaSimbolica(s, "matematico"); if (!e) throw new Error(s); return e.expresion; };
const q = (n: number, d = 1) => racionales.rac(BigInt(n), BigInt(d));
const peticion = (s: string, n = 0, direccion: PeticionLimiteRacional["direccion"] = "ambas"): PeticionLimiteRacional => ({ expresion: leer(s), variable: "x", punto: { tipo: "finito", valor: q(n) }, direccion });
describe("Límites racionales y series locales exactas", () => {
  test("singularidad removible y cero con un agujero original", () => {
    for (const [s, v] of [["(x^2-1)/(x-1)", "2"], ["0/(x-1)", "0"]]) {
      const p = peticion(s, 1), r = limiteRacional(p); if (r.estado !== "calculado" || r.valor.tipo !== "finito") throw new Error(s);
      igual(racionales.aTexto(r.valor.valor), v); assert(verificarLimiteRacional(p, r.valor), "verificación independiente");
    }
  });
  test("polo impar: los límites laterales difieren", () => {
    const p = peticion("1/(x-2)", 2), r = limiteRacional(p); if (r.estado !== "calculado" || r.valor.tipo !== "no-existe") throw new Error("bilateral");
    assert(verificarLimiteRacional(p, r.valor), "laterales opuestos");
    for (const lado of ["izquierda", "derecha"] as const) { const p = peticion("1/(x-2)", 2, lado), r = limiteRacional(p); if (r.estado !== "calculado" || r.valor.tipo !== "infinito") throw new Error(lado);
      igual(r.valor.signo, lado === "izquierda" ? -1 : 1); assert(verificarLimiteRacional(p, r.valor), lado); }
  });
  test("polo par y signos de coeficientes dominantes", () => {
    const p = peticion("-3/(x+1)^4", -1), r = limiteRacional(p); if (r.estado !== "calculado" || r.valor.tipo !== "infinito") throw new Error("polo");
    igual(r.valor.signo, -1); assert(verificarLimiteRacional(p, r.valor), "polo par");
  });
  test("ambos infinitos: grados y paridad", () => {
    for (const signo of [-1, 1] as const) for (const s of ["(3*x^2+1)/(2*x^2-7)", "x^3", "1/x^2", "-x^4"]) {
      const p: PeticionLimiteRacional = { ...peticion(s), punto: { tipo: "infinito", signo } }, r = limiteRacional(p);
      assert(r.estado === "calculado", s); if (r.estado === "calculado") assert(verificarLimiteRacional(p, r.valor), s);
    }
  });
  test("verificador rechaza valor o lado alterados", () => {
    const p = peticion("1/x^2"); assert(!verificarLimiteRacional(p, { tipo: "finito", valor: q(0) }), "falso valor");
    assert(!verificarLimiteRacional(p, { tipo: "infinito", signo: -1 }), "falso signo");
  });
  test("serie geométrica y Taylor en centro racional no nulo", () => {
    for (const [s, centro] of [["1/(1-x)", q(0)], ["1/(1-x)", q(1, 2)], ["(x^3+2)/(x^2+1)", q(2)]] as const) {
      const p = { expresion: leer(s), variable: "x", centro, orden: 6 }, r = serieRacional(p);
      if (r.estado !== "calculado") throw new Error(s); assert(verificarSerieRacional(p, r.valor), s); igual(r.valor.tipo, "Taylor");
      if (centro.n === 0n) igual(r.valor.coeficientes.map(racionales.aTexto).join(), "1,1,1,1,1,1");
    }
  });
  test("Laurent conserva el polo y el orden del resto", () => {
    const p = { expresion: leer("1/(x^2*(1-x))"), variable: "x", centro: q(0), orden: 5 }, r = serieRacional(p);
    if (r.estado !== "calculado") throw new Error("Laurent"); igual(r.valor.inicio, -2); igual(r.valor.tipo, "Laurent");
    igual(r.valor.coeficientes.map(racionales.aTexto).join(), "1,1,1,1,1,1,1"); assert(verificarSerieRacional(p, r.valor), "valoración exacta");
  });
  test("coeficientes alterados, agujeros y resto de orden falso", () => {
    const p = { expresion: leer("(x-1)/(x^2-1)"), variable: "x", centro: q(1), orden: 5 }, r = serieRacional(p);
    if (r.estado !== "calculado") throw new Error("Taylor"); assert(verificarSerieRacional(p, r.valor), "serie en agujero removible");
    assert(!verificarSerieRacional(p, { ...r.valor, coeficientes: r.valor.coeficientes.map(() => q(0)) }), "coeficientes");
    assert(!verificarSerieRacional(p, { ...r.valor, exclusiones: [] }), "dominio original");
    assert(!verificarSerieRacional(p, { ...r.valor, restoOrden: 6 }), "resto");
  });
  test("ceros, polinomios y orden inferior al término dominante", () => {
    for (const s of ["0/x", "x^2+3*x+1", "x^12"]) { const p = { expresion: leer(s), variable: "x", centro: q(0), orden: 5 }, r = serieRacional(p);
      if (r.estado !== "calculado") throw new Error(s); assert(verificarSerieRacional(p, r.valor), s); }
  });
  test("recursos y fragmentos no soportados siguen separados", () => {
    igual(limiteRacional(peticion("sin(x)/x")).estado, "no-soportado");
    igual(limiteRacional(peticion("1/0")).estado, "entrada-invalida");
    igual(limiteRacional(peticion("1/x"), { cancelado: () => true }).estado, "cancelado");
    igual(serieRacional({ expresion: leer("1/(1-x)"), variable: "x", centro: q(0), orden: 25 }).estado, "entrada-invalida");
    igual(serieRacional({ expresion: leer("1/(1-x)"), variable: "x", centro: q(0), orden: 5 }, { presupuesto: { operaciones: 5 } }).estado, "presupuesto");
  });
});
