import { describe, test, assert, igual } from "../runner";
import { analizarMatrizExacta, verificarMatrizExacta, potenciaMatrizExacta, espectroRealMatrizExacta, verificarEspectroRealMatriz, racionales, type AnalisisMatrizExacta } from "../../src/CAS/api";
const q = (n: number) => racionales.rac(BigInt(n));
const matriz = (a: number[][]) => a.map(f => f.map(q));
const opciones = { reloj: () => 0, presupuesto: { operaciones: 2000000, celdas: 2000000 } };
function analizar(a: number[][]): AnalisisMatrizExacta {
  const b = matriz(a), r = analizarMatrizExacta(b, opciones);
  assert(r.estado === "calculado", "análisis admitido"); if (r.estado !== "calculado") throw new Error(r.motivo);
  assert(verificarMatrizExacta(b, r.valor, opciones), "verificación independiente"); return r.valor;
}
describe("Matrices racionales exactas", () => {
  test("inversa y característico conservan coeficientes racionales", () => {
    const v = analizar([[1, 2], [3, 4]]).cuadrada!;
    igual(racionales.aTexto(v.determinante), "-2"); igual(racionales.aTexto(v.traza), "5");
    igual(v.caracteristico.map(racionales.aTexto).join(), "-2,-5,1");
    igual(v.inversa!.map(f => f.map(racionales.aTexto).join()).join(";"), "-2,1;3/2,-1/2");
  });
  test("singularidad y núcleo completo se distinguen de una inversa", () => {
    const v = analizar([[1, 2, 3], [2, 4, 6], [0, 0, 0]]);
    igual(v.rango, 1); igual(v.baseNucleo.length, 2); igual(v.cuadrada!.inversa, null); igual(v.cuadrada!.determinante.n, 0n);
    igual(v.cuadrada!.caracteristico.map(racionales.aTexto).join(), "0,0,-5,1");
  });
  test("matrices rectangulares publican rango y núcleo sin determinante inventado", () => {
    const v = analizar([[1, 2, 3], [0, 1, 4]]); igual(v.rango, 2); igual(v.baseNucleo.length, 1); igual(v.cuadrada, undefined);
  });
  test("el verificador independiente admite permutaciones de filas y pivotes nulos", () => {
    const v = analizar([[0, 0, 1], [1, 0, 0], [0, 1, 0]]).cuadrada!;
    igual(v.determinante.n, 1n); igual(v.caracteristico.map(racionales.aTexto).join(), "-1,0,0,1");
    const w = analizar([[0, 1], [1, 0]]).cuadrada!; igual(w.determinante.n, -1n);
  });
  test("autovalores repetidos y bloques nilpotentes no se aproximan", () => {
    const v = analizar([[2, 1, 0], [0, 2, 1], [0, 0, 2]]).cuadrada!;
    igual(v.caracteristico.map(racionales.aTexto).join(), "-8,12,-6,1");
    const z = analizar([[0, 1, 0], [0, 0, 1], [0, 0, 0]]).cuadrada!;
    igual(z.caracteristico.map(racionales.aTexto).join(), "0,0,0,1");
  });
  test("determinantes coinciden con la fórmula explícita 3×3 en familias adversarias", () => {
    for (let seed = 1; seed <= 35; seed++) {
      const a = Array.from({ length: 3 }, (_, i) => Array.from({ length: 3 }, (_, j) => ((seed * 7 + i * 11 + j * j * 13 + i * j * seed) % 17) - 8));
      const d = a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1]) - a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0]) + a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0]);
      igual(analizar(a).cuadrada!.determinante.n, BigInt(d));
    }
  });
  test("un polinomio aniquilador diferente del característico se rechaza", () => {
    const a = matriz([[1, 0, 0], [0, 1, 0], [0, 0, 2]]), v = analizar([[1, 0, 0], [0, 1, 0], [0, 0, 2]]);
    // (t-1)(t-2)^2 aniquila A, pero no es su característico.
    const falso = { ...v, cuadrada: { ...v.cuadrada!, caracteristico: [q(-4), q(8), q(-5), q(1)] } };
    assert(!verificarMatrizExacta(a, falso, opciones), "los determinantes interpolados distinguen multiplicidades");
    const inv = { ...v, cuadrada: { ...v.cuadrada!, inversa: v.cuadrada!.inversa!.map((f, i) => f.map((x, j) => i === 0 && j === 0 ? q(3) : x)) } };
    assert(!verificarMatrizExacta(a, inv, opciones), "inversa falsificada");
  });
  test("potencias cero, positivas y negativas satisfacen referencias independientes", () => {
    const a = matriz([[1, 1], [0, 1]]);
    for (const n of [-5, -1, 0, 1, 7, 100]) {
      const r = potenciaMatrizExacta(a, n, opciones); assert(r.estado === "calculado", "potencia admitida");
      if (r.estado === "calculado") igual(r.valor.map(f => f.map(racionales.aTexto).join()).join(";"), `1,${n};0,1`);
    }
    igual(potenciaMatrizExacta(matriz([[1, 2], [2, 4]]), -1, opciones).estado, "no-soportado");
  });
  test("inercia simétrica: bloques de diagonal nula, nulidad y semidefinitud", () => {
    for (const [a, esperado] of [
      [[[0, 1, 0], [1, 0, 0], [0, 0, 0]], "1,1,1"],
      [[[1, 1], [1, 1]], "1,0,1"], [[[-1, -1], [-1, -1]], "0,1,1"],
      [[[0, 0, 0], [0, 0, 2], [0, 2, 0]], "1,1,1"],
      [[[0, 0], [0, 0]], "0,0,2"], [[[2, 1], [1, 2]], "2,0,0"],
    ] as const) {
      const m = a.map(f => [...f]), i = analizar(m).cuadrada!.inercia!;
      igual(`${i.positivos},${i.negativos},${i.ceros}`, esperado);
    }
    igual(analizar([[1, 2], [3, 4]]).cuadrada!.inercia, undefined);
  });
  test("espectro real completo conserva multiplicidades y distingue pares complejos", () => {
    for (const [a, cantidad, multiplicidades, noReales] of [
      [[[2, 1, 0], [0, 2, 1], [0, 0, 2]], 1, "3", 0],
      [[[0, -1], [1, 0]], 0, "", 2], [[[0, 2], [1, 0]], 2, "1,1", 0],
      [[[0, 0, 0], [0, 0, -1], [0, 1, 0]], 1, "1", 2],
    ] as const) {
      const m = matriz(a.map(f => [...f])), r = espectroRealMatrizExacta(m, opciones); assert(r.estado === "calculado", "espectro"); if (r.estado !== "calculado") continue;
      assert(verificarEspectroRealMatriz(m, r.valor, opciones), "recuento completo y multiplicidades independientes");
      igual(r.valor.reales.length, cantidad); igual(r.valor.reales.map(r => r.multiplicidadAlgebraica).join(), multiplicidades); igual(r.valor.multiplicidadesNoReales, noReales);
      if (r.valor.reales.length) { const f = { ...r.valor, reales: r.valor.reales.map((r, i) => i ? r : { ...r, multiplicidadAlgebraica: r.multiplicidadAlgebraica + 1 }) };
        assert(!verificarEspectroRealMatriz(m, f, opciones), "multiplicidad falsificada"); }
    }
  });
  test("agotamiento, cancelación y entradas inválidas conservan sus estados", () => {
    const a = matriz([[1, 2], [3, 4]]);
    igual(analizarMatrizExacta(a, { presupuesto: { operaciones: 0 } }).estado, "presupuesto");
    igual(analizarMatrizExacta(a, { cancelado: () => true }).estado, "cancelado");
    igual(analizarMatrizExacta(matriz([[1], [2, 3]])).estado, "entrada-invalida");
    for (const n of [1.5, Infinity, NaN, 4097]) igual(potenciaMatrizExacta(a, n).estado, "entrada-invalida");
  });
});
