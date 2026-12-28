import { esReservado as reservadoEnCuentas } from "../calculadora/calculo";
import { type E, GRIEGAS, num, poner } from "../expresiones/arbol";
import { derivar } from "../expresiones/derivar";
import { resolver } from "../expresiones/ecuacion";
import { latex } from "../expresiones/escribir";
import { factorizarLeida } from "../expresiones/factorizar";
import { simplificarLeida } from "../expresiones/simplificar";
import { expandirLeida } from "../expresiones/transformar";
import { type Nodo, indiceColumna, nombreCelda, visitar } from "../lenguaje/arbol";
import { escribirValor, nodoLatex } from "../lenguaje/escribir";
import { type Entorno, evaluarNodo } from "../lenguaje/evaluador";
import { Falla } from "../lenguaje/fallas";
import { FUNCIONES } from "../lenguaje/funciones";
import { leerExpresion } from "../lenguaje/lector";
import { type Numero, type Valor, deRacional, enDecimal, entero, exigeEntero, exigeLogico, exigeNumero, exigeReal, iguales, numero } from "../lenguaje/valores";
import { desdeDecimal, desdeNumero, rac } from "../math/racional";
import type { CeldaVista, Paso, Renglon, Resultado, VistaAlgoritmo } from "./contratos";
import { COLUMNAS_MAXIMAS, CELDAS_MAXIMAS, type CeldaEscrita, FILAS_MAXIMAS, type Sentencia, leerDocumento, mapaDeCeldas } from "./documento";
import { noTras } from "../algebra/patronAislado";

/** Contados, no cronometrados: el mismo algoritmo llega siempre al mismo sitio. */
const NODOS_MAXIMOS = 1_500_000, SENTENCIAS_MAXIMAS = 50_000, PASOS_GUARDADOS = 1500, LLAMADAS_MAXIMAS = 150, SOLUCIONES_MAXIMAS = 50;
const PROPIAS: ReadonlySet<string> = new Set(["solve", "factor", "simplify", "expand", "diff", "item", "lookup", "cell"]);
const DE_EXCEL: Readonly<Record<string, string>> = { AVERAGE: "mean", POWER: "power", SQRT: "sqrt", LOG10: "log", COMBIN: "nCr", PERMUT: "nPr", FACT: "factorial", INT: "floor", CEILING: "ceil", ISNUMBER: "isnumber" };
const VACIO: Valor = { t: "vacio" };

class Parada extends Error {}

const deFalla = (x: unknown): Resultado => {
  if (x instanceof Falla) return { falla: x.codigo, dato: x.dato };
  if (x instanceof RangeError) return { falla: "limite", dato: "" };
  throw x;
};
const mostrado = (v: Valor): Resultado => {
  try { const e = escribirValor(v); return e.tex.length > 20000 || e.texto.length > 20000 ? { falla: "limite", dato: "" } : { tipo: v.t, ...e }; } catch (x) { return deFalla(x); }
};
/** `A[i]` es la celda de la columna A y la fila `i`; las funciones de Excel van en mayúsculas. */
const preparado = (expr: string): string => expr.replace(noTras(/[A-Za-z0-9_$\\]/, /"[^"]*"|([A-Z]{1,2})\s*\[|([A-Z][A-Z0-9]+)(?=\s*\()/g, "\""), (s, columna?: string, funcion?: string) => {
  if (columna) return `cell("${columna}",`;
  const f = funcion && (DE_EXCEL[funcion] ?? funcion.toLowerCase());
  return f && (f === "if" || f === "power" || FUNCIONES.has(f) || PROPIAS.has(f)) ? f : s;
});

export function calcularAlgoritmo(source: string): VistaAlgoritmo {
  const lineas = leerDocumento(source), { celdas, sobran } = mapaDeCeldas(lineas);
  const unidad = lineas.reduce<"deg" | "rad">((u, l) => (l.t === "angulos" ? l.unidad : u), "rad"), programa = lineas.find((l) => l.t === "pasos");
  const funciones = new Map<string, { letras: readonly string[]; expr: string }>(), escritos = new Map<string, { expr: string; linea: number }>();
  for (const l of lineas) {
    if (l.t === "funcion") { if (!FUNCIONES.has(l.nombre) && !PROPIAS.has(l.nombre)) funciones.set(l.nombre, l); }
    else if ((l.t === "formula" || l.t === "entrada") && !escritos.has(l.nombre)) escritos.set(l.nombre, l);
  }
  const delPrograma = new Set<string>(), columnasDelPrograma = new Set<number>();
  const mirar = (ss: readonly Sentencia[]): void => ss.forEach((s) => {
    if (s.t === "pon" || s.t === "para") delPrograma.add(s.nombre);
    if (s.t === "ponCelda") columnasDelPrograma.add(s.col);
    if (s.t === "si") s.ramas.forEach((r) => mirar(r.hacer)); else if ("hacer" in s) mirar(s.hacer);
  });
  if (programa?.t === "pasos") mirar(programa.hacer);
  // `for i = 1 to 5` es lo normal: quien define `i` o `e` deja de usar la constante en este bloque.
  const esReservado = (n: string): boolean => (n !== "i" && n !== "e" && reservadoEnCuentas(n)) || PROPIAS.has(n) || n === "power" || n === "row" || n === "col";

  let gastado = 0, llamadas = 0;
  const gastar = (): void => { if (++gastado > NODOS_MAXIMOS) throw new Falla("limite"); };
  const nodos = new Map<string, Nodo | Falla>();
  function nodoDe(expr: string, letras: readonly string[] = []): Nodo {
    const k = `${letras.join()}|${expr}`;
    let n = nodos.get(k);
    if (!n) {
      const esNombre = (x: string): boolean => letras.includes(x) || escritos.has(x) || delPrograma.has(x) || x === "row" || x === "col" || (x !== "ans" && reservadoEnCuentas(x) && !FUNCIONES.has(x));
      try { n = leerExpresion(preparado(expr), { esFuncion: (f) => f === "if" || f === "power" || FUNCIONES.has(f) || PROPIAS.has(f) || funciones.has(f), esNombre, celdas: true, libres: true }); }
      catch (x) { if (!(x instanceof Falla)) throw x; n = x; }
      nodos.set(k, n);
    }
    if (n instanceof Falla) throw n;
    return n;
  }

  // Valores de la hoja y de las fórmulas: se calculan al pedirlos y se guardan, también si fallan.
  const hechos = new Map<string, Valor | Falla>(), enCurso: string[] = [];
  function pedir(clave: string, calcular: () => Valor): Valor {
    const listo = hechos.get(clave);
    if (listo instanceof Falla) throw listo;
    if (listo) return listo;
    const i = enCurso.indexOf(clave);
    if (i >= 0) throw new Falla("ciclo", [...enCurso.slice(i), clave].join(" → "));
    enCurso.push(clave);
    try { const v = calcular(); hechos.set(clave, v); return v; }
    catch (x) { const f = x instanceof RangeError ? new Falla("limite") : x; if (f instanceof Falla) hechos.set(clave, f); throw f; }
    finally { enCurso.pop(); }
  }

  const variables = new Map<string, Valor>(), puestas = new Map<string, Valor>();
  let corriendo = false, corrido = false, ejecucion: VistaAlgoritmo["ejecucion"] = null;
  function trasElPrograma(quien: string): void {
    if (corriendo) throw new Falla("ciclo", quien);
    if (!corrido) correr();
  }

  const literal = (s: string): Valor => {
    const x = s.replace(/^"([^"]*)"$/, "$1");
    if (x !== s) return { t: "texto", v: x };
    const m = /^([+-]?)(\d+(?:[.,]\d+)?(?:[eE][+-]?\d+)?|[.,]\d+)(?:\s*\/\s*(\d+))?\s*(%?)$/.exec(s), v = m && desdeDecimal(m[2].replace(",", "."));
    if (!m || !v || (m[3] && BigInt(m[3]) === 0n)) return { t: "texto", v: s };
    return deRacional(rac((m[1] === "-" ? -v.n : v.n), v.d * BigInt(m[3] ?? 1) * (m[4] ? 100n : 1n)));
  };
  function valorCelda(col: number, fila: number, dentro: boolean): Valor {
    if (col < 0 || fila < 0 || col >= COLUMNAS_MAXIMAS || fila >= FILAS_MAXIMAS) throw new Falla("indice", col < 0 || fila < 0 ? "" : nombreCelda(col, fila));
    const k = nombreCelda(col, fila), c = celdas.get(k);
    if (dentro && puestas.has(k)) return puestas.get(k)!;
    if (c) return pedir(k, () => evaluarCelda(c));
    if (!columnasDelPrograma.has(col) || dentro) return VACIO;
    trasElPrograma(k);
    return puestas.get(k) ?? VACIO;
  }
  const evaluarCelda = (c: CeldaEscrita): Valor => c.contenido.startsWith("=") ? evaluarNodo(nodoDe(c.contenido.slice(1)), entorno(new Map([["row", entero(c.df)], ["col", entero(c.dc)]]), false)) : literal(c.contenido);
  function valorNombre(n: string, dentro: boolean): Valor | undefined {
    if (dentro && variables.has(n)) return variables.get(n);
    const f = escritos.get(n);
    if (f) return pedir(n, () => { if (esReservado(n)) throw new Falla("reservado", n); return evaluarNodo(nodoDe(f.expr), entorno(new Map(), false)); });
    if (!delPrograma.has(n)) return undefined;
    if (dentro) throw new Falla("nombre", n);
    trasElPrograma(n);
    const v = variables.get(n);
    if (!v) throw new Falla("nombre", n);
    return v;
  }

  function entorno(locales: ReadonlyMap<string, Valor>, dentro: boolean, incognitas: ReadonlySet<string> = new Set()): Entorno {
    const en: Entorno = {
      unidad, gastar,
      nombre: (n) => locales.get(n) ?? (incognitas.has(n) ? simbolo(n) : valorNombre(n, dentro)),
      celda: (c) => valorCelda(c.col, c.fila, dentro),
      rango: (a, b) => {
        const xs: Valor[] = [], c0 = Math.min(a.col, b.col), c1 = Math.max(a.col, b.col), f0 = Math.min(a.fila, b.fila), f1 = Math.max(a.fila, b.fila);
        if ((c1 - c0 + 1) * (f1 - f0 + 1) > CELDAS_MAXIMAS) throw new Falla("limite");
        for (let fila = f0; fila <= f1; fila++) for (let col = c0; col <= c1; col++) { gastar(); xs.push(valorCelda(col, fila, dentro)); }
        return { t: "lista", xs };
      },
      llamar: (f, xs, v) => propia(f, xs, v, locales, dentro, incognitas),
    };
    return en;
  }
  const simbolo = (n: string): Numero => numero({ t: "sim", s: n });
  const expresionDe = (v: Valor): E => { const x = exigeNumero(v); if (x.im) throw new Falla("noExiste"); if (x.aprox) throw new Falla("formaExacta"); return x.re; };

  function propia(f: string, xs: readonly Nodo[], v: (n: Nodo) => Valor, locales: ReadonlyMap<string, Valor>, dentro: boolean, incognitas: ReadonlySet<string>): Valor | undefined {
    const pide = (min: number, max = min): void => { if (xs.length < min || xs.length > max) throw new Falla("argumentos", f); };
    const mia = funciones.get(f);
    if (mia) {
      pide(mia.letras.length);
      if (++llamadas > LLAMADAS_MAXIMAS) { llamadas = 0; throw new Falla("limite", f); }
      try { return evaluarNodo(nodoDe(mia.expr, mia.letras), entorno(new Map(mia.letras.map((l, i) => [l, v(xs[i])])), dentro, incognitas)); }
      finally { llamadas = Math.max(0, llamadas - 1); }
    }
    if (f === "power") { pide(2); return v({ t: "op", op: "^", a: xs[0], b: xs[1] }); }
    if (!PROPIAS.has(f)) return undefined;
    if (f === "cell") {
      pide(2);
      const c = v(xs[0]), col = c.t === "texto" && /^[A-Z]{1,2}$/.test(c.v) ? indiceColumna(c.v) : exigeEntero(c, 1, COLUMNAS_MAXIMAS) - 1;
      return valorCelda(col, exigeEntero(v(xs[1])) - 1, dentro);
    }
    if (f === "item") {
      pide(2);
      const l = v(xs[0]), k = exigeEntero(v(xs[1]));
      if (l.t !== "lista") throw new Falla("tipo");
      if (k < 1 || k > l.xs.length) throw new Falla("indice", String(k));
      return l.xs[k - 1];
    }
    if (f === "lookup") {
      pide(3);
      const x = v(xs[0]), en = v(xs[1]), sale = v(xs[2]);
      if (en.t !== "lista" || sale.t !== "lista") throw new Falla("tipo");
      const i = en.xs.findIndex((y) => x.t === "num" && y.t === "num" ? iguales(x, y) === true : x.t === y.t && x.t === "texto" && x.v === (y as typeof x).v);
      if (i < 0 || i >= sale.xs.length) throw new Falla("noExiste");
      return sale.xs[i];
    }
    pide(f === "solve" || f === "diff" ? 2 : 1, f === "diff" ? 3 : f === "solve" ? 2 : 1);
    const pedida = xs[1]?.t === "nombre" ? xs[1].n : null;
    if (xs[1] && !pedida) throw new Falla("tipo");
    const libres = new Set(incognitas);
    if (pedida) libres.add(pedida);
    else visitar(xs[0], (n) => { if (n.t === "nombre" && (n.n.length === 1 || GRIEGAS.has(n.n) || n.n.includes("_")) && !locales.has(n.n) && !escritos.has(n.n) && !delPrograma.has(n.n) && !reservadoEnCuentas(n.n)) libres.add(n.n); });
    const fuera = pedida ? new Map([...locales].filter(([n]) => n !== pedida)) : locales;
    const simbolico = entorno(fuera, dentro, libres), conLetra: Entorno = { ...simbolico, nombre: (n) => (n === pedida ? simbolo(n) : simbolico.nombre(n)) }, e = (n: Nodo): E => expresionDe(evaluarNodo(n, conLetra));
    if (f === "solve") {
      const [n] = xs, igualdad = n.t === "op" && n.op === "=" ? [e(n.a), e(n.b)] : [e(n), num(0)], r = resolver(`${latex(igualdad[0])}=${latex(igualdad[1])}`, { letra: pedida!, conPasos: false, especiales: false });
      if (r.estado === "todas" || r.estado === "conjunto" || r.soluciones.some((s) => s.periodo)) throw new Falla("infinitas");
      if (r.estado === "noSe" || r.ventana || r.soluciones.length > SOLUCIONES_MAXIMAS) throw new Falla("sinDecidir");
      return { t: "lista", xs: r.soluciones.map((s) => (s.v ? numero(s.v) : deRacional(desdeNumero(s.n), true))) };
    }
    if (f === "diff") {
      const d = derivar(e(xs[0]), pedida!);
      if (!d) throw new Falla("formaExacta");
      return numero(simplificarLeida({ e: xs[2] ? poner(d, pedida!, expresionDe(v(xs[2]))) : d, noNegativos: [] }).e);
    }
    const leida = { e: e(xs[0]), noNegativos: [] }, r = f === "factor" ? factorizarLeida(leida) : f === "expand" ? expandirLeida(leida) : simplificarLeida(leida);
    return { t: "num", re: r.e, im: null, aprox: false };
  }

  function correr(): void {
    if (programa?.t !== "pasos") return;
    corriendo = true;
    const pasos: Paso[] = [];
    let total = 0, dados = 0, fin: "fin" | "parada" | "falla" = "fin", actual = programa.linea;
    const en = entorno(new Map(), true), dar = (linea: number, nombre: string, v: Valor | null): void => { dados++; if (pasos.length < PASOS_GUARDADOS) pasos.push({ linea, nombre, r: v && mostrado(v) }); };
    const sentencia = (linea: number): void => { actual = linea; if (++total > SENTENCIAS_MAXIMAS) throw new Falla("limite"); };
    const val = (expr: string): Valor => evaluarNodo(nodoDe(expr), en);
    const anotar = (n: string, v: Valor): void => { if (esReservado(n)) throw new Falla("reservado", n); variables.set(n, v); };
    const hacer = (ss: readonly Sentencia[]): void => {
      for (const s of ss) switch (s.t) {
        case "pon": { sentencia(s.linea); const v = val(s.expr); anotar(s.nombre, v); dar(s.linea, s.nombre, v); break; }
        case "ponCelda": {
          sentencia(s.linea);
          const fila = exigeEntero(val(s.fila)) - 1;
          if (fila < 0 || fila >= FILAS_MAXIMAS || s.col >= COLUMNAS_MAXIMAS) throw new Falla("indice", String(fila + 1));
          const k = nombreCelda(s.col, fila);
          if (celdas.has(k)) throw new Falla("ocupada", k);
          const v = val(s.expr);
          puestas.set(k, v);
          dar(s.linea, k, v);
          break;
        }
        case "muestra": { sentencia(s.linea); const vs = partes(s.expr).map(val); dar(s.linea, "", vs.length === 1 ? vs[0] : { t: "lista", xs: vs }); break; }
        case "si": {
          for (const r of s.ramas) {
            sentencia(r.linea);
            const v = r.cuando === null ? null : val(r.cuando);
            if (v) dar(r.linea, "", v);
            if (!v || exigeLogico(v)) { hacer(r.hacer); break; }
          }
          break;
        }
        case "repite": { sentencia(s.linea); const n = exigeEntero(val(s.expr), 0); for (let k = 0; k < n; k++) { sentencia(s.linea); dar(s.linea, "", entero(k + 1)); hacer(s.hacer); } break; }
        case "mientras": for (;;) { sentencia(s.linea); const v = val(s.expr); dar(s.linea, "", v); if (!exigeLogico(v)) break; hacer(s.hacer); } break;
        case "para": {
          sentencia(s.linea);
          const paso = s.paso ? exigeReal(val(s.paso)) : entero(1), signo = enDecimal(paso.re).n;
          if (signo === 0n) throw new Falla("limite");
          const dentroDelFin = (): boolean => exigeLogico(evaluarNodo({ t: "op", op: signo > 0n ? "<=" : ">=", a: { t: "nombre", n: s.nombre }, b: nodoDe(`(${s.hasta})`) }, en));
          for (anotar(s.nombre, val(s.desde)); dentroDelFin(); anotar(s.nombre, evaluarNodo({ t: "op", op: "+", a: { t: "nombre", n: s.nombre }, b: nodoDe(`(${s.paso ?? 1})`) }, en))) { sentencia(s.linea); dar(s.linea, s.nombre, variables.get(s.nombre)!); hacer(s.hacer); }
          break;
        }
        case "sal": sentencia(s.linea); throw new Parada();
      }
    };
    try { hacer(programa.hacer); } catch (x) {
      if (x instanceof Parada) fin = "parada";
      else { pasos.push({ linea: actual, nombre: "", r: deFalla(x) }); fin = "falla"; }
    } finally { corriendo = false; corrido = true; }
    ejecucion = { desde: programa.linea, hasta: programa.hasta, pasos, total: dados, fin };
  }

  /** Primero lo que cada celda nombra, con una pila propia: una columna larga no agota la del motor. */
  function calcularEnOrden(primera: string): void {
    const pila = [primera], vistas = new Set<string>();
    while (pila.length) {
      const k = pila[pila.length - 1], c = celdas.get(k);
      if (!c || hechos.has(k)) { pila.pop(); continue; }
      if (!vistas.has(k)) {
        vistas.add(k);
        if (c.contenido.startsWith("=")) try {
          visitar(nodoDe(c.contenido.slice(1)), (n) => {
            const poner = (col: number, fila: number): void => { const q = nombreCelda(col, fila); if (celdas.has(q) && !hechos.has(q) && !vistas.has(q)) pila.push(q); };
            if (n.t === "celda") poner(n.c.col, n.c.fila);
            else if (n.t === "rango" && (Math.abs(n.a.col - n.b.col) + 1) * (Math.abs(n.a.fila - n.b.fila) + 1) <= CELDAS_MAXIMAS) for (let fila = Math.min(n.a.fila, n.b.fila); fila <= Math.max(n.a.fila, n.b.fila); fila++) for (let col = Math.min(n.a.col, n.b.col); col <= Math.max(n.a.col, n.b.col); col++) poner(col, fila);
          });
        } catch (x) { deFalla(x); }
        continue;
      }
      pila.pop();
      intentar(() => valorCelda(c.col, c.fila, false));
    }
  }
  const intentar = (f: () => Valor): Resultado => { try { return mostrado(f()); } catch (x) { return deFalla(x); } };

  for (const k of celdas.keys()) calcularEnOrden(k);
  const tex = (expr: string, letras: readonly string[] = []): string => { try { return nodoLatex(nodoDe(expr, letras)); } catch (x) { deFalla(x); return ""; } };
  const deNombre = (n: string): string => nodoLatex({ t: "nombre", n });
  const renglones = lineas.flatMap((l): Renglon[] => {
    switch (l.t) {
      case "entrada": case "formula": {
        const r = escritos.get(l.nombre)?.linea === l.linea ? intentar(() => valorNombre(l.nombre, false)!) : deFalla(new Falla("reservado", l.nombre));
        return [{ t: l.t, linea: l.linea, nombre: l.nombre, tex: l.t === "entrada" ? l.expr : tex(l.expr), rotulo: l.t === "entrada" ? l.rotulo : deNombre(l.nombre), r }];
      }
      case "funcion": {
        const cabeza = `${deNombre(l.nombre)}\\left(${l.letras.map(deNombre).join(",\\,")}\\right)`;
        let r: Resultado | null = null;
        if (funciones.get(l.nombre) !== l) r = deFalla(new Falla("reservado", l.nombre)); else try { nodoDe(l.expr, l.letras); } catch (x) { r = deFalla(x); }
        return [{ t: "funcion", linea: l.linea, nombre: l.nombre, tex: `${cabeza}=${tex(l.expr, l.letras)}`, rotulo: "", r }];
      }
      case "comprueba": return [{ t: "comprueba", linea: l.linea, nombre: "", tex: tex(l.texto), rotulo: "", r: intentar(() => { const v = evaluarNodo(nodoDe(l.texto), entorno(new Map(), false)); if (v.t !== "logico") throw new Falla("tipo"); return v; }) }];
      case "mala": return [{ t: "mala", linea: l.linea, nombre: "", tex: l.texto, rotulo: "", r: { falla: "sintaxis", dato: l.texto.slice(0, 80) } }];
      default: return [];
    }
  });
  if (!corrido) correr();
  const vistas = [...celdas.values()].map((c): CeldaVista => ({ col: c.col, fila: c.fila, contenido: c.contenido, r: intentar(() => valorCelda(c.col, c.fila, false)) }));
  for (const [k, v] of puestas) { const m = /^([A-Z]+)(\d+)$/.exec(k)!; vistas.push({ col: indiceColumna(m[1]), fila: Number(m[2]) - 1, contenido: "", r: mostrado(v) }); }
  const comoNumero = (col: number, fila: number): number | null => {
    try { const v = valorCelda(col, fila, false); if (v.t !== "num" || v.im) return null; const d = enDecimal(v.re), n = Number(d.n * 10n ** 20n / d.d) / 1e20; return Number.isFinite(n) ? n : null; } catch (x) { deFalla(x); return null; }
  };
  const columna = ([a, b]: readonly [{ col: number; fila: number }, { col: number; fila: number }]): (number | null)[] => {
    const xs: (number | null)[] = [];
    for (let fila = a.fila; fila <= b.fila; fila++) for (let col = a.col; col <= b.col; col++) xs.push(comoNumero(col, fila));
    return xs;
  };
  const graficas = lineas.flatMap((l) => {
    if (l.t !== "grafica") return [];
    const [xs, ...series] = l.rangos.map(columna);
    return [series.map((ys) => xs.slice(0, ys.length).map((x, i): [number, number] | null => { const y = ys[i]; return x === null || y === null ? null : [x, y]; }))];
  });
  const titulo = lineas.reduce((s, l) => (l.t === "titulo" ? l.texto : s), "");
  return { titulo, renglones, celdas: vistas, graficas, ejecucion, sobran };
}

/** Las comas de fuera de los paréntesis y de los textos separan lo que se muestra. */
function partes(expr: string): string[] {
  const xs = [""];
  let hondo = 0, texto = false;
  for (const c of expr) {
    if (c === '"') texto = !texto;
    if (!texto) hondo += "([{".includes(c) ? 1 : ")]}".includes(c) ? -1 : 0;
    if (c === "," && !texto && hondo === 0) xs.push(""); else xs[xs.length - 1] += c;
  }
  return xs.map((x) => x.trim());
}
