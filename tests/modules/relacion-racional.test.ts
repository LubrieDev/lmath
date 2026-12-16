import { describe, test, assert, igual } from "../runner";
import { resolverRelacionRacional, verificarRelacionRacional, leerEntradaSimbolica, type ConjuntoRacionalReal, type OperadorRacional } from "../../src/CAS/api";
const opciones = { reloj: () => 0, presupuesto: { operaciones: 2000000, celdas: 2000000 } };
const leer = (s: string) => { const r = leerEntradaSimbolica(s, "matematico"); if (!r) throw new Error(s); return r.expresion; };
function resolver(texto: string, operador: OperadorRacional): ConjuntoRacionalReal {
  const s = { expresion: leer(texto), variable: "x", operador }, r = resolverRelacionRacional(s, opciones); if (r.estado !== "calculado") throw new Error(r.motivo);
  assert(verificarRelacionRacional(s, r.valor, opciones), "signos y cobertura global verificados"); return r.valor;
}
const mascara = (xs: readonly boolean[]) => xs.map(v => v ? "1" : "0").join();
describe("Ecuaciones y desigualdades racionales exactas", () => {
  test("desigualdades estrictas y cerradas distinguen los extremos", () => {
    const a = resolver("x^2-1", "<"), b = resolver("x^2-1", "<=");
    igual(mascara(a.intervalos), "0,1,0"); igual(mascara(a.puntos), "0,0");
    igual(mascara(b.intervalos), "0,1,0"); igual(mascara(b.puntos), "1,1");
  });
  test("puntos removibles y polos jamás se cierran por una cancelación", () => {
    const a = resolver("(x^2-1)/(x-1)", ">="); igual(mascara(a.intervalos), "0,1,1"); igual(mascara(a.puntos), "1,0");
    const b = resolver("(x-1)/(x+1)", ">"); igual(mascara(b.intervalos), "1,0,1"); igual(mascara(b.puntos), "0,0");
    const c = resolver("1/(x-1)^2", ">"); igual(mascara(c.intervalos), "1,1"); igual(mascara(c.puntos), "0");
  });
  test("los extremos irracionales permanecen como raíces aisladas exactas", () => {
    const v = resolver("x^2-2", "<"); igual(v.criticos.length, 2); igual(mascara(v.intervalos), "0,1,0"); igual(mascara(v.puntos), "0,0");
    assert(v.criticos.every(r => r.polinomio[0].n === -2n), "polinomio exacto del extremo");
  });
  test("identidades restringidas y ceros originales conservan cada agujero", () => {
    const a = resolver("x/x-1", "="); igual(mascara(a.intervalos), "1,1"); igual(mascara(a.puntos), "0");
    const b = resolver("(x^2-2)/(x^2-2)", ">="); igual(mascara(b.intervalos), "1,1,1"); igual(mascara(b.puntos), "0,0");
    const c = resolver("0/x", "<="); igual(mascara(c.intervalos), "1,1"); igual(mascara(c.puntos), "0");
  });
  test("igualdad y desigualdad incluyen correctamente raíces repetidas", () => {
    const a = resolver("x^2", "="), b = resolver("x^2", "!=");
    igual(mascara(a.intervalos), "0,0"); igual(mascara(a.puntos), "1");
    igual(mascara(b.intervalos), "1,1"); igual(mascara(b.puntos), "0");
  });
  test("constantes producen el conjunto vacío o todos los reales", () => {
    igual(mascara(resolver("1", ">").intervalos), "1"); igual(mascara(resolver("-1", ">").intervalos), "0");
    igual(mascara(resolver("0", "=").intervalos), "1"); igual(mascara(resolver("0", "!=").intervalos), "0");
  });
  test("raíces cercanas se separan con muestras racionales exactas", () => {
    const v = resolver("(x-1)*(x-1.000000000001)", ">"); igual(v.criticos.length, 2); igual(mascara(v.intervalos), "1,0,1");
  });
  test("familias de signos coinciden con referencias independientes", () => {
    for (let k = 1; k <= 25; k++) { const a = resolver(`(x+${k})*(x-${k + 1})`, "<="); igual(mascara(a.intervalos), "0,1,0"); igual(mascara(a.puntos), "1,1"); }
  });
  test("muestras, signos y exclusiones falsificados invalidan el conjunto", () => {
    const s = { expresion: leer("(x^2-1)/(x-1)"), variable: "x", operador: ">=" as const }, v = resolver("(x^2-1)/(x-1)", ">=");
    assert(!verificarRelacionRacional(s, { ...v, puntos: [true, true] }, opciones), "agujero incluido");
    assert(!verificarRelacionRacional(s, { ...v, intervalos: [true, true, true] }, opciones), "signo inventado");
    assert(!verificarRelacionRacional(s, { ...v, exclusiones: [] }, opciones), "dominio borrado");
    assert(!verificarRelacionRacional(s, { ...v, criticos: v.criticos.slice(1) }, opciones), "raíz omitida");
  });
  test("funciones ajenas, cancelación y agotamiento siguen explícitos", () => {
    const s = { expresion: leer("x^2-2"), variable: "x", operador: "=" as const };
    igual(resolverRelacionRacional({ ...s, expresion: leer("sin(x)") }, opciones).estado, "no-soportado");
    igual(resolverRelacionRacional(s, { presupuesto: { operaciones: 0 } }).estado, "presupuesto");
    igual(resolverRelacionRacional(s, { cancelado: () => true }).estado, "cancelado");
  });
});
