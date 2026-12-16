import { describe, test, assert, igual } from "../runner";
import { operarExpresionExacta, verificarOperacionExpresion, leerEntradaSimbolica, expresionExactaTexto,
  entero, condicionado, racionales, type PeticionOperacionExpresion, type OperacionExpresionExacta } from "../../src/CAS/api";
const opciones = { reloj: () => 0 };
const leer = (s: string) => { const r = leerEntradaSimbolica(s, "matematico"); if (!r) throw new Error(s); return r.expresion; };
function calcular(s: PeticionOperacionExpresion): OperacionExpresionExacta {
  const r = operarExpresionExacta(s, opciones);
  if (r.estado !== "calculado") throw new Error(`${r.estado}: ${r.motivo}`);
  assert(verificarOperacionExpresion(s, r.valor, opciones), "valor, dominio y forma certificados"); return r.valor;
}
describe("Operaciones explícitas sobre expresiones exactas", () => {
  test("expandir distribuye productos multivariantes y conserva coeficientes fuera de double", () => {
    const s: PeticionOperacionExpresion = { operacion: "expandir", expresion: leer("(x+y+z)^3+9007199254740993*x-x"), variables: ["x", "y", "z"] };
    const v = calcular(s); if (v.operacion !== "expandir") throw new Error("operación");
    igual(v.polinomio.length, 11);
    igual(racionales.aTexto(v.polinomio.find(t => t.exponentes.join() === "1,0,0")!.coeficiente), "9007199254740992");
    assert(!expresionExactaTexto(v.expresion).includes("x+y+z"), "productos distribuidos");
  });
  test("agrupar elige la variable sin modificar el anillo ni los coeficientes", () => {
    const s: PeticionOperacionExpresion = { operacion: "agrupar", expresion: leer("x*y+x*z+x^2*y+x^2+z"), variables: ["x", "y", "z"], variable: "x" };
    const v = calcular(s); igual(expresionExactaTexto(v.expresion), "(((y+1)*(x^2))+((y+z)*x)+z)");
    assert(!verificarOperacionExpresion(s, { ...v, variable: "y" } as OperacionExpresionExacta, opciones), "variable alterada");
    const e = calcular({ ...s, operacion: "expandir" });
    assert(!verificarOperacionExpresion(s, { ...v, expresion: e.expresion }, opciones), "misma función en forma distinta");
  });
  test("cancelar conserva agujeros, factores anulados y potencias cero", () => {
    for (const texto of ["(x^2-1)/(x-1)", "0*(1/x)", "x^0", "(1/x)^-1", "0/0"]) {
      const s = { operacion: "cancelar" as const, expresion: leer(texto), variable: "x" }, v = calcular(s);
      if (v.operacion !== "cancelar" || v.expresion.clase !== "condicionado") throw new Error(texto);
      assert(!verificarOperacionExpresion(s, { ...v, expresion: v.expresion.cuerpo }, opciones), "guardia borrada");
      assert(!verificarOperacionExpresion(s, { ...v, fraccion: { ...v.fraccion, exclusiones: [] } }, opciones), "dominio borrado");
      assert(!verificarOperacionExpresion(s, { ...v, expresion: condicionado(v.expresion.cuerpo, { tipo: "noCero", expr: entero(1) }) }, opciones), "guardia falsa");
    }
  });
  test("factorizar produce factores irreducibles Q y multiplicidades del numerador y denominador", () => {
    const s = { operacion: "factorizar" as const, expresion: leer("(x^4+5*x^2+4)/(x^2-2*x+1)"), variable: "x" }, v = calcular(s);
    if (v.operacion !== "factorizar") throw new Error("factorizar");
    igual(v.numerador!.factores.length, 2); igual(v.denominador.factores[0].multiplicidad, 2);
    assert(v.expresion.clase === "condicionado", "polos originales");
    assert(!verificarOperacionExpresion(s, { ...v, numerador: { ...v.numerador!, factores: [{ factor: v.fraccion.numerador, multiplicidad: 1 }] } }, opciones), "reconstrucción reducible");
  });
  test("parciales separa potencias repetidas y factores de grado arbitrario", () => {
    for (const texto of ["(x^5+2)/((x-1)^3*(x^2+1))", "1/(x^5+1)", "(x^2-1)/(x-1)", "0/x", "7/3"]) {
      const s = { operacion: "parciales" as const, expresion: leer(texto), variable: "x" }, v = calcular(s);
      if (v.operacion !== "parciales") throw new Error("parciales");
      assert(!verificarOperacionExpresion(s, { ...v, parciales: { ...v.parciales, polinomio: [racionales.rac(42n)] } }, opciones), "parte polinómica falsa");
      if (texto === "1/(x^5+1)") igual(v.parciales.terminos.map(t => t.factor.length - 1).sort().join(), "1,4");
    }
  });
  test("certificar parciales rechaza sumandos redundantes aunque se cancelen", () => {
    const s = { operacion: "parciales" as const, expresion: leer("1/(x^2-1)"), variable: "x" }, v = calcular(s);
    if (v.operacion !== "parciales") throw new Error("parciales");
    const t = v.parciales.terminos[0], falso = { ...v.parciales, terminos: [...v.parciales.terminos, t, { ...t, numerador: t.numerador.map(q => ({ ...q, n: -q.n })) }] };
    assert(!verificarOperacionExpresion(s, { ...v, parciales: falso }, opciones), "forma redundante");
  });
  test("operaciones polinómicas rechazan agujeros en vez de convertirlos en funciones totales", () => {
    for (const texto of ["x/x", "0/x", "x^0", "(x^2-1)/(x-1)", "sin(x)", "sqrt(x)"]) {
      igual(operarExpresionExacta({ operacion: "expandir", expresion: leer(texto), variables: ["x"] }, opciones).estado, "no-soportado", texto);
    }
    igual(operarExpresionExacta({ operacion: "agrupar", expresion: leer("x+y"), variables: ["x", "y"], variable: "z" }, opciones).estado, "entrada-invalida");
    igual(operarExpresionExacta({ operacion: "cancelar", expresion: leer("a*x"), variable: "x" }, opciones).estado, "no-soportado");
    igual(operarExpresionExacta({ operacion: "desconocida", expresion: leer("x"), variable: "x" } as unknown as PeticionOperacionExpresion, opciones).estado, "entrada-invalida");
  });
  test("presupuesto, cancelación y verificación usan la sesión compartida", () => {
    const s = { operacion: "factorizar" as const, expresion: leer("x^4+5*x^2+4"), variable: "x" }, v = calcular(s);
    igual(operarExpresionExacta(s, { presupuesto: { operaciones: 0 } }).estado, "presupuesto");
    igual(operarExpresionExacta(s, { cancelado: () => true }).estado, "cancelado");
    assert(!verificarOperacionExpresion(s, v, { presupuesto: { operaciones: 0 } }), "inconcluso no demuestra");
  });
  test("familias deterministas prueban las seis operaciones y los daños en coeficientes", () => {
    for (let k = 1; k <= 24; k++) {
      const texto = `(x-${k})*(x^2+${k+1})/(x-${k})^2`, expresion = leer(texto);
      for (const operacion of ["simplificar", "cancelar", "factorizar", "parciales"] as const) calcular({ operacion, expresion, variable: "x" });
      for (const operacion of ["expandir", "agrupar"] as const) {
        const s = { operacion, expresion: leer(`(x+${k}*y)^3`), variables: ["x", "y"], variable: "x" }, v = calcular(s);
        if (v.operacion !== "expandir" && v.operacion !== "agrupar") throw new Error("polinomio");
        assert(!verificarOperacionExpresion(s, { ...v, polinomio: v.polinomio.map((t, i) => i ? t : { ...t, coeficiente: racionales.rac(12345n) }) }, opciones), "coeficiente dañado");
      }
    }
  });
  test("las guardias cíclicas se rechazan dentro del presupuesto de recorrido", () => {
    const s = { operacion: "cancelar" as const, expresion: leer("x/x"), variable: "x" }, v = calcular(s);
    if (v.expresion.clase !== "condicionado") throw new Error("guardia");
    const partes: unknown[] = [], c = { tipo: "y", partes }; partes.push(c);
    const falso = { ...v, expresion: { ...v.expresion, condicion: c } } as unknown as OperacionExpresionExacta;
    assert(!verificarOperacionExpresion(s, falso, opciones), "ciclo no da prueba ni desborda la pila");
  });
});
