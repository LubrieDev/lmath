import { describe, test, assert, igual } from "../runner";
import { resolverLinealExacto, verificarLinealExacto, extraerSistemaLineal, leerEntradaSimbolica, racionales,
  type ResultadoLinealExacto } from "../../src/CAS/api";

const q = (n: number, d = 1) => racionales.rac(BigInt(n), BigInt(d));
const matriz = (a: number[][]) => a.map(f => f.map(n => q(n)));
const opciones = { reloj: () => 0 };
describe("Álgebra lineal general exacta: soluciones y certificados", () => {
  test("tres incógnitas: solución exacta y certificado independiente", () => {
    const a = matriz([[1, 1, 1], [2, -1, 1], [1, 2, -1]]), b = [q(6), q(3), q(2)];
    const r = resolverLinealExacto(a, b, opciones);
    assert(r.estado === "demostrada" && r.tipo === "unica", "solución única");
    if (r.estado !== "demostrada" || r.tipo === "incompatible") return;
    igual(r.particular.map(v => racionales.aTexto(v)).join(","), "1,2,3");
    assert(verificarLinealExacto(a, b, r, opciones), "identidades de matrices y sustitución exactas");
  });
  test("pivotes intercambiados y denominadores racionales", () => {
    const a = [[q(0), q(1, 3)], [q(2, 5), q(1)]], b = [q(2, 3), q(12, 5)];
    const r = resolverLinealExacto(a, b, opciones);
    assert(r.estado === "demostrada" && r.tipo === "unica" && verificarLinealExacto(a, b, r, opciones), "pivote y racionales");
  });
  test("sistema subdeterminado conserva toda la familia", () => {
    const a = matriz([[1, 2, -1], [2, 4, -2]]), b = [q(3), q(6)];
    const r = resolverLinealExacto(a, b, opciones);
    assert(r.estado === "demostrada" && r.tipo === "familia" && r.baseNucleo.length === 2, "dos parámetros libres");
    assert(verificarLinealExacto(a, b, r, opciones), "base completa");
  });
  test("contradicción: certificado de incompatibilidad", () => {
    const a = matriz([[1, 1], [2, 2]]), b = [q(1), q(3)], r = resolverLinealExacto(a, b, opciones);
    assert(r.estado === "demostrada" && r.tipo === "incompatible" && verificarLinealExacto(a, b, r, opciones), "fila 0=c");
  });
  test("todas las ecuaciones nulas conservan el espacio entero", () => {
    const a = matriz([[0, 0, 0]]), b = [q(0)], r = resolverLinealExacto(a, b, opciones);
    assert(r.estado === "demostrada" && r.tipo === "familia" && r.baseNucleo.length === 3 && verificarLinealExacto(a, b, r, opciones), "R³");
  });
  test("sobredeterminado: no descarta restricciones adicionales", () => {
    const a = matriz([[1, 0], [0, 1], [1, 1]]), b = [q(2), q(3), q(5)], r = resolverLinealExacto(a, b, opciones);
    assert(r.estado === "demostrada" && r.tipo === "unica" && verificarLinealExacto(a, b, r, opciones), "consistente");
    const mal = resolverLinealExacto(a, [q(2), q(3), q(6)], opciones);
    assert(mal.estado === "demostrada" && mal.tipo === "incompatible", "tercera ecuación incompatible");
  });
  test("solución, testigo y rango alterados se rechazan", () => {
    const a = matriz([[1, 2], [3, 4]]), b = [q(5), q(11)], r = resolverLinealExacto(a, b, opciones);
    assert(r.estado === "demostrada" && r.tipo !== "incompatible", "generada");
    if (r.estado !== "demostrada" || r.tipo === "incompatible") return;
    assert(!verificarLinealExacto(a, b, { ...r, particular: [q(0), q(0)] }, opciones), "punto falso");
    assert(!verificarLinealExacto(a, b, { ...r, rango: 0 }, opciones), "rango falso");
    assert(!verificarLinealExacto(a, b, { ...r, certificado: { ...r.certificado, transformacion: matriz([[0, 0], [0, 0]]) } }, opciones), "transformación no invertible");
  });
  test("base de núcleo duplicada no se acepta como familia completa", () => {
    const a = matriz([[1, 1, 1]]), b = [q(0)], r = resolverLinealExacto(a, b, opciones);
    assert(r.estado === "demostrada" && r.tipo === "familia", "familia");
    if (r.estado !== "demostrada" || r.tipo === "incompatible") return;
    assert(!verificarLinealExacto(a, b, { ...r, baseNucleo: [r.baseNucleo[0], r.baseNucleo[0]] }, opciones), "la satisfacción no garantiza la completitud");
  });
  test("dimensiones, presupuesto y cancelación mantienen estados separados", () => {
    igual(resolverLinealExacto([], [], opciones).estado, "entrada-invalida");
    igual(resolverLinealExacto(matriz([[1]]), [q(1)], { ...opciones, presupuesto: { operaciones: 1 } }).estado, "presupuesto");
    igual(resolverLinealExacto(matriz([[1]]), [q(1)], { ...opciones, cancelado: () => true }).estado, "cancelado");
  });
  test("lector exacto extrae ecuaciones con x,y,z y constante fraccionaria", () => {
    const ecs = ["x+y+z-6", "2x-y+z-3", "x+2y-z-2"].map(s => leerEntradaSimbolica(s, "matematico")!.expresion);
    const e = extraerSistemaLineal(ecs, ["x", "y", "z"], opciones);
    assert(e.estado === "extraido", "afines");
    if (e.estado !== "extraido") return;
    const r = resolverLinealExacto(e.matriz, e.independientes, opciones);
    assert(verificarLinealExacto(e.matriz, e.independientes, r, opciones), "proceso completo");
  });
  test("extracción no cancela agujeros ni ignora símbolos ajenos", () => {
    for (const expr of ["x/x", "0/x", "x^0", "a*x", "sin(x)", "x*y"]) {
      const e = leerEntradaSimbolica(expr, "matematico")!.expresion;
      igual(extraerSistemaLineal([e], ["x", "y", "z"], opciones).estado, "no-soportado", expr);
    }
  });
  test("80 sistemas generados: solución plantada y certificado con permutaciones", () => {
    for (let k = 0; k < 80; k++) {
      const n = 2 + k % 5, a = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => q(i === j ? 20 + k : (i * 3 + j * 7 + k) % 9 - 4)));
      const esperado = Array.from({ length: n }, (_, j) => q(j - 2, j + 1));
      const b = a.map(f => f.reduce((s, v, j) => racionales.suma(s, racionales.producto(v, esperado[j])), q(0)));
      if (k % 2) { a.reverse(); b.reverse(); }
      const r: ResultadoLinealExacto = resolverLinealExacto(a, b, opciones);
      assert(r.estado === "demostrada" && r.tipo === "unica", `caso ${k}`);
      if (r.estado !== "demostrada" || r.tipo === "incompatible") return;
      assert(r.particular.every((v, j) => racionales.iguales(v, esperado[j])) && verificarLinealExacto(a, b, r, opciones), `exacto ${k}`);
    }
  });
});
