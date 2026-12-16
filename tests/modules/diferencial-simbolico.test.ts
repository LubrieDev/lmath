import { describe, test, assert, igual } from "../runner";
import { ejecutarProveedorExacto, verificarProveedorExacto, racional, simbolo, entero, potencia, suma, producto, cociente,
  calcularIntegral, verificarCalculo, type PeticionExacta,
  type PeticionCalculo, type ContextoSimbolico } from "../../src/CAS/api";
import { fraccion, evaluar, modeloDe, type Fraccion, sumar, multiplicar } from "../referencia/generador-simbolico";
import * as fs from "node:fs";
import * as path from "node:path";

// JSON se lee únicamente desde la suite Node; no forma parte de CAS/api.ts.
type Caso = { tipo: "dividir"; a: string[]; b: string[]; cociente: string[]; resto: string[] }
  | { tipo: "mcd"; a: string[]; b: string[]; mcd: string[] }
  | { tipo: "factorizar"; polinomio: string[]; contenido: string; factores: { factor: string[]; multiplicidad: number }[] }
  | { tipo: "fraccion"; numerador: string[]; denominador: string[]; reducidoN: string[]; reducidoD: string[] }
  | { tipo: "integral"; polinomio: string[]; inferior: string; superior: string; valor: string };
const corpus = JSON.parse(fs.readFileSync(path.resolve("tests/referencia/sympy-exacto.json"), "utf8")) as
  { schema: number; sympy: string; semilla: number; casos: Caso[] };
const opciones = { reloj: () => 0 };
const c: ContextoSimbolico = { uso: "integrar", variable: "t", supuestos: [] };
const q = (s: string) => { const [n, d = "1"] = s.split("/"); const [a, b] = fraccion(BigInt(n), BigInt(d)); return { n: a, d: b }; };
const pol = (p: string[]) => p.map(q);
const texto = (p: readonly { n: bigint; d: bigint }[]) => p.map(q => `${q.n}/${q.d}`).join(",");
const expr = (p: string[]) => suma(p.map((a, i) => i === 0 ? racional(q(a)) : producto([racional(q(a)), potencia(simbolo("t"), entero(i))])));
function valor(p: PeticionExacta) {
  const r = ejecutarProveedorExacto(p, opciones);
  assert(r.estado === "calculado", `${p.operacion}: ${r.estado}`);
  if (r.estado !== "calculado") throw new Error("sin resultado");
  igual(verificarProveedorExacto(p, r.valor, opciones).estado, "demostrada", "verificación local independiente del oráculo");
  return r.valor;
}
describe("E17 · corpus externo SymPy exacto y semántica reconciliada", () => {
  test("corpus tiene versión, semilla y las cinco capacidades declaradas", () => {
    igual(corpus.schema, 1); igual(corpus.sympy, "1.14.0"); igual(corpus.semilla, 0xe17); igual(corpus.casos.length, 160);
    igual(new Set(corpus.casos.map(c => c.tipo)).size, 5);
  });
  for (const tipo of ["dividir", "mcd", "factorizar", "fraccion", "integral"] as const) test(`${tipo}: 32 casos contra coeficientes/valores externos`, () => {
    for (const [i, a] of corpus.casos.entries()) {
      if (a.tipo !== tipo) continue;
      const etiqueta = `SymPy semilla=${corpus.semilla} caso=${i} ${tipo}`;
      if (a.tipo === "dividir" || a.tipo === "mcd") {
        const v = valor({ operacion: a.tipo, a: pol(a.a), b: pol(a.b) });
        if (a.tipo === "dividir" && v.operacion === "dividir") {
          igual(texto(v.cociente), texto(pol(a.cociente)), etiqueta); igual(texto(v.resto), texto(pol(a.resto)), etiqueta);
        } else if (a.tipo === "mcd" && v.operacion === "mcd") igual(texto(v.mcd), texto(pol(a.mcd)), etiqueta);
        else throw new Error(etiqueta);
      } else if (a.tipo === "factorizar") {
        const v = valor({ operacion: "factorizar", polinomio: pol(a.polinomio) });
        if (v.operacion !== "factorizar") throw new Error(etiqueta);
        // SymPy.sqf_list no exige factores mónicos; trasladar sus líderes al contenido.
        let contenido = q(a.contenido);
        const factores = a.factores.map(f => {
          const p = pol(f.factor), l = p[p.length - 1];
          const [n, d] = multiplicar([contenido.n, contenido.d], [l.n ** BigInt(f.multiplicidad), l.d ** BigInt(f.multiplicidad)]);
          contenido = { n, d };
          return { multiplicidad: f.multiplicidad, factor: p.map(a => q(`${a.n * l.d}/${a.d * l.n}`)) };
        });
        igual(texto([v.contenido]), texto([contenido]), etiqueta);
        const clave = (f: { multiplicidad: number; factor: readonly { n: bigint; d: bigint }[] }) => `${f.multiplicidad}:${texto(f.factor)}`;
        igual(v.factores.map(clave).sort().join(";"), factores.map(clave).sort().join(";"), etiqueta);
      } else if (a.tipo === "fraccion") {
        const s = { operacion: "fraccion" as const, variable: "t", expresion: cociente(expr(a.numerador), expr(a.denominador)) };
        const v = valor(s);
        if (v.operacion !== "fraccion") throw new Error(etiqueta);
        igual(texto(v.fraccion.numerador), texto(pol(a.reducidoN)), etiqueta);
        igual(texto(v.fraccion.denominador), texto(pol(a.reducidoD)), etiqueta);
        assert(v.fraccion.exclusiones.length > 0, `${etiqueta}: denominador original retenido`);
        // Todas las raíces racionales originales conocidas incluyen la raíz común.
        const indice = Math.floor(i / 5), raiz = fraccion(BigInt(indice - 11), 7n);
        const evalRacional = (p: readonly { n: bigint; d: bigint }[]) => {
          let r: Fraccion = [0n, 1n];
          for (const a of [...p].reverse()) r = sumar(multiplicar(r, raiz), [a.n, a.d]);
          return r;
        };
        assert(v.fraccion.exclusiones.some(p => evalRacional(p)[0] === 0n), `${etiqueta}: agujero conservado`);
        igual(verificarProveedorExacto(s, { ...v, fraccion: { ...v.fraccion, exclusiones: [] } }, opciones).estado, "rechazada");
      } else {
        const peticion: PeticionCalculo = { tipo: "integral-propia", variable: "t", integrando: expr(a.polinomio),
          inferior: racional(q(a.inferior)), superior: racional(q(a.superior)) };
        const r = calcularIntegral(peticion, c, opciones);
        assert(r.estado === "demostrada", etiqueta);
        if (r.estado !== "demostrada") throw new Error(etiqueta);
        assert(verificarCalculo(peticion, r, c, opciones), etiqueta);
        assert(r.valor !== undefined, etiqueta);
        const actual = evaluar(modeloDe(r.valor!), {}), esperado = q(a.valor);
        assert(!!actual && actual[0] === esperado.n && actual[1] === esperado.d, `${etiqueta}: valor exacto independiente`);
      }
    }
  });
  test("los datos externos alterados producen discrepancia sin modificar el certificado local", () => {
    const a = corpus.casos.find((a): a is Extract<Caso, { tipo: "dividir" }> => a.tipo === "dividir")!;
    const v = valor({ operacion: "dividir", a: pol(a.a), b: pol(a.b) });
    if (v.operacion !== "dividir") throw new Error("división");
    const falso = pol(a.cociente), primero = falso[0] ?? q("0");
    falso[0] = { n: primero.n + primero.d, d: primero.d };
    assert(texto(falso) !== texto(v.cociente), "oráculo falso detectado");
  });
});
