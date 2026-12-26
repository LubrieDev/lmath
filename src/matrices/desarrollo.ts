import { factor, igual, nombreLatex, numero, parentesis } from "../complejos/latex";
import { entero, entre, esNulo, type Valor } from "../geometria/surdo";
import {
  caracteristicaLatex, cosaLatex, determinanteLatex, escritaM, matrizLatex, polinomioLatex, propioLatex, rejillaLatex, restada, solucionLatex, tipoDe,
  lambda, vectorPropio, ecuacionesDe, nodoLatex, type TipoSistema,
} from "./latex";
import type { AvisoEstudio } from "./estudio";
import type { Operacion, Pieza, PiezaPropios, PiezaSistema } from "./lectura";
import {
  adjunta, altoDe, ampliar, anchoDe, columnas, determinante, elevarM, identidad, menorDe, multiplicarM, reducir, type Matriz, type OperacionFila, type Reduccion,
} from "./matriz";

/** Un renglón del desarrollo. `notas` es lo que se hizo para llegar a él, y `aviso`, una frase traducible. */
export interface Paso { readonly tex: string; readonly notas?: readonly string[]; readonly aviso?: TipoSistema | "sinVector" | AvisoEstudio }

const n = (v: Valor): string => numero(v).tex;
/** Un número como segundo factor o sumando: entre paréntesis si lleva signo o es una suma. */
const dentro = (v: Valor): string => { const t = n(v); return t.startsWith("-") ? parentesis(t) : factor(t); };
const esUno = (v: Valor): boolean => n(v) === "1";

export function operacionFilaLatex(o: OperacionFila, letra: string): string {
  const f = (i: number): string => `${letra}_{${i + 1}}`;
  if (o.op === "cambio") return `${f(o.i)}\\leftrightarrow ${f(o.j)}`;
  if (o.op === "escala") return `${f(o.i)}\\to ${n(o.k) === "-1" ? "-" : factor(n(o.k))}${f(o.i)}`;
  const k = n(o.k), signo = k.startsWith("-") && !/[+-]/.test(k.slice(1)) ? "+" : "-", c = signo === "+" ? k.slice(1) : factor(k);
  return `${f(o.i)}\\to ${f(o.i)}${signo}${c === "1" ? "" : c}${f(o.j)}`;
}
export const pasosDe = (r: Reduccion, letra: string): Paso[] => [
  { tex: matrizLatex(r.inicial) },
  ...r.pasos.map((p) => ({ notas: p.ops.map((o) => operacionFilaLatex(o, letra)), tex: matrizLatex(p.matriz) })),
];

const CUENTA_MAXIMA = 3;
const sumaDeProductos = (a: Matriz, b: Matriz, i: number, j: number): string => a.filas[i].map((v, k) => `${k ? "+" : ""}${k ? dentro(v) : factor(n(v))}\\cdot ${dentro(b.filas[k][j])}`).join("");
function producto(a: Matriz, b: Matriz): Paso[] {
  const r = multiplicarM(a, b), cabe = anchoDe(a) <= CUENTA_MAXIMA && altoDe(a) <= CUENTA_MAXIMA && anchoDe(b) <= CUENTA_MAXIMA;
  const cuentas = cabe ? `=${rejillaLatex(r.filas.map((f, i) => f.map((_, j) => sumaDeProductos(a, b, i, j))))}` : `c_{11}=${sumaDeProductos(a, b, 0, 0)}${igual(numero(r.filas[0][0]))}`;
  return [{ tex: `${matrizLatex(a)}${matrizLatex(b)}` }, { tex: cuentas }, { tex: igual(escritaM(r)) }];
}

function determinanteDe(a: Matriz, letra: string): Paso[] {
  const f = a.filas, d = determinante(a), final = { tex: igual(numero(d)) };
  if (altoDe(a) === 1) return [final];
  if (altoDe(a) === 2) return [{ tex: `${determinanteLatex(a)}=${factor(n(f[0][0]))}\\cdot ${dentro(f[1][1])}-${dentro(f[0][1])}\\cdot ${dentro(f[1][0])}` }, final];
  if (altoDe(a) === 3) {
    const usadas = [0, 1, 2].filter((j) => !esNulo(f[0][j]));
    const sumar = (de: (j: number) => string): string => usadas.map((j, k) => `${j === 1 ? "-" : k ? "+" : ""}${de(j)}`).join("") || "0";
    return [
      { tex: `${determinanteLatex(a)}=${sumar((j) => `${j || usadas[0] !== j ? dentro(f[0][j]) : factor(n(f[0][j]))}${determinanteLatex(menorDe(a, 0, j))}`)}` },
      { tex: `=${sumar((j) => `${j || usadas[0] !== j ? dentro(f[0][j]) : factor(n(f[0][j]))}\\cdot ${dentro(determinante(menorDe(a, 0, j)))}`)}` }, final,
    ];
  }
  const r = reducir(a, "triangular"), signo = r.cambios % 2 ? "-" : "";
  return [...pasosDe(r, letra), { tex: `\\det=${signo}${r.matriz.filas.map((x, i) => i || signo ? dentro(x[i]) : n(x[i])).join("\\cdot ")}${igual(numero(d))}` }];
}

function inversa(a: Matriz, letra: string): Paso[] {
  const lado = altoDe(a);
  if (lado === 2) {
    const d = determinante(a), k = entre(entero(1), d);
    return [
      { tex: `\\det=${factor(n(a.filas[0][0]))}\\cdot ${dentro(a.filas[1][1])}-${dentro(a.filas[0][1])}\\cdot ${dentro(a.filas[1][0])}${igual(numero(d))}` },
      { tex: `${esUno(k) ? "" : `\\frac{1}{${n(d)}}`}${matrizLatex(adjunta(a))}` }, { tex: igual(escritaM(elevarM(a, -1)!)) },
    ];
  }
  const r = reducir(ampliar(a, identidad(lado)), "reducida");
  return [...pasosDe(r, letra), { tex: igual(escritaM(columnas(r.matriz, lado, 2 * lado))) }];
}

function cofactoresDe(a: Matriz): Paso[] {
  return altoDe(a) > 3 || altoDe(a) < 2 ? [] : [{ tex: rejillaLatex(a.filas.map((f, i) => f.map((_, j) => { const m = menorDe(a, i, j); return `${(i + j) % 2 ? "-" : ""}${altoDe(a) === 2 ? (i + j) % 2 ? dentro(m.filas[0][0]) : n(m.filas[0][0]) : determinanteLatex(m)}`; }))) }];
}

/** El desarrollo de una operación, del planteo al resultado. `letra` nombra las filas y `base`, lo que se eleva. */
export function desarrollar(o: Operacion, letra = "R", base = "A"): readonly Paso[] {
  switch (o.op) {
    case "+": case "-": {
      if (o.a.t === "escalar" || o.b.t === "escalar") return [];
      const lado = altoDe((o.a.t === "matriz" ? o.a : o.b as { m: Matriz }).m), de = (c: typeof o.a): Matriz => c.t === "matriz" ? c.m : identidad(lado, (c as { k: Valor }).k);
      const a = de(o.a), b = de(o.b);
      return [{ tex: `${matrizLatex(a)}${o.op}${matrizLatex(b)}` }, { tex: `=${rejillaLatex(a.filas.map((f, i) => f.map((v, j) => `${n(v)}${o.op}${dentro(b.filas[i][j])}`)))}` }];
    }
    case "*": {
      if (o.a.t === "matriz" && o.b.t === "matriz") return producto(o.a.m, o.b.m);
      const k = o.a.t === "escalar" ? o.a.v : o.b.t === "escalar" ? o.b.v : null, m = o.a.t === "matriz" ? o.a.m : o.b.t === "matriz" ? o.b.m : null;
      return !k || !m || n(k) === "-1" ? [] : [{ tex: `${factor(n(k))}${matrizLatex(m)}` }, { tex: `=${rejillaLatex(m.filas.map((f) => f.map((v) => `${factor(n(k))}\\cdot ${dentro(v)}`)))}` }];
    }
    case "/": return [];
    case "pot": {
      if (o.n === -1) return inversa(o.a, letra);
      if (o.n === 2) return producto(o.a, o.a);
      const unidad = o.n < 0 ? elevarM(o.a, -1)! : o.a, veces = Math.abs(o.n);
      const potencias = veces <= 6 ? Array.from({ length: veces }, (_, k) => k + 1) : [1, 2, 3, veces];
      return o.n === 0 ? [] : potencias.slice(o.n < 0 ? 0 : 1, -1).map((k) => ({ tex: `${base}^{${o.n < 0 ? "-" : ""}${k}}${igual(escritaM(elevarM(unidad, k)!))}` }));
    }
    case "det": return determinanteDe(o.a, letra);
    case "tr": return [{ tex: `${o.a.filas.map((f, i) => i ? dentro(f[i]) : n(f[i])).join("+")}` }];
    case "rango": { const r = reducir(o.a, "escalonada", anchoDe(o.a)); return [...pasosDe(r, letra)]; }
    case "ref": return pasosDe(reducir(o.a, "escalonada"), letra);
    case "rref": return pasosDe(reducir(o.a, "reducida"), letra);
    case "tras": return [{ tex: `${matrizLatex(o.a)}^{T}` }];
    case "cof": return altoDe(o.a) === 2 ? [] : cofactoresDe(o.a);
    case "adj": return cofactoresDe(o.a).map(({ tex }) => ({ tex: `${tex}^{T}` }));
  }
}
/** Si el último renglón del desarrollo ya es el resultado, no hace falta repetirlo. */
const yaTermina = (o: Operacion): boolean => o.op === "det" || o.op === "ref" || o.op === "rref" || (o.op === "pot" && (o.n === -1 || o.n === 2)) || (o.op === "*" && o.a.t === "matriz" && o.b.t === "matriz");

export function desarrollarPropios(p: PiezaPropios): readonly Paso[] {
  const { polinomio, valores } = p.propios, a = p.nodo.t === "nombre" ? nodoLatex(p.nodo) : "A";
  const pasos: Paso[] = [{ tex: `\\det\\left(${a}-\\lambda I\\right)=0` }, { tex: caracteristicaLatex(p.de) }, { tex: polinomioLatex(polinomio) }];
  pasos.push({ tex: valores.map((v, k) => `${lambda(p, k)}${igual(propioLatex(v))}${v.multiplicidad > 1 ? `\\;(\\times ${v.multiplicidad})` : ""}`).join(",\\quad ") });
  valores.forEach((v, k) => {
    if (!v.vectores.length) { pasos.push({ notas: [`${lambda(p, k)}${igual(propioLatex(v))}`], tex: "", aviso: "sinVector" }); return; }
    pasos.push({
      notas: [`${lambda(p, k)}${igual(propioLatex(v))}`],
      tex: `${matrizLatex(restada(p.de, v.valor.re))}\\vec{v}=\\vec{0}\\;\\Rightarrow\\;${v.vectores.map((x, j) => `${vectorPropio(p, k, j)}${igual(escritaM(x))}`).join(",\\;")}`,
    });
  });
  return pasos;
}

export function desarrollarSistema(p: PiezaSistema, letra = "R"): readonly Paso[] {
  const pasos: Paso[] = p.planteo && p.traspuesta ? [{ tex: `${matrizLatex(p.a)}${nombreLatex(p.planteo.incognita)}^{T}=${matrizLatex(p.b)}` }] : [];
  if (!p.planteo && p.incognitas.length) pasos.push({ tex: `\\begin{cases}${ecuacionesDe(p).join("\\\\ ")}\\end{cases}` });
  pasos.push(...pasosDe(p.solucion.reduccion, letra));
  const tipo = tipoDe(p);
  if (tipo === "ninguna") {
    const { matriz } = p.solucion.reduccion, corte = matriz.corte!, mala = matriz.filas.slice(p.solucion.rangoA).flatMap((f) => f.slice(corte)).find((v) => !esNulo(v));
    pasos.push({ tex: mala ? `0=${n(mala)}` : "", aviso: tipo });
  } else pasos.push({ tex: solucionLatex(p).join(",\\quad "), aviso: tipo });
  return pasos;
}

/** Todo lo que se enseña de una pieza, ya con su resultado al final. */
export function desarrolloDe(p: Pieza, letra = "R"): readonly Paso[] {
  if (p.clase === "propios") return desarrollarPropios(p);
  if (p.clase === "sistema") return desarrollarSistema(p, letra);
  if (p.clase === "estudio") return p.hallazgo.pasos(letra);
  const base = p.nodo.t === "pot" && p.nodo.a.t === "nombre" ? nombreLatex(p.nodo.a.n) : "A", conBase = p.operacion?.op === "pot" && !yaTermina(p.operacion);
  const fin = { tex: `${conBase ? `${base}^{${(p.operacion as { n: number }).n}}` : ""}${igual(cosaLatex(p.cosa))}` }, pasos = p.operacion ? desarrollar(p.operacion, letra, base) : [];
  return p.operacion ? yaTermina(p.operacion) ? pasos : [...pasos, fin] : p.nodo.t === "lit" || p.nodo.t === "num" ? [{ tex: `${p.nombre ? `${nombreLatex(p.nombre)}=` : ""}${cosaLatex(p.cosa).tex}` }] : [{ tex: nodoLatex(p.nodo) }, fin];
}
