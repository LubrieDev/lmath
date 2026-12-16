import { type Expresion, aplicacion, potencia, producto, simbolo, suma } from "../nucleo/expresion";
import { iguales } from "../nucleo/igualdad";
import { funcionEscalarAdmitida, hijosEscalares, inspeccionar, LIMITES_SIMBOLICOS } from "./estructura";

/** Capa formal opt-in: no amplía la unión histórica Expresion ni sus evaluadores. */
export type OperacionFormal = { readonly tipo: "suma" | "producto" | "potencia" }
  | { readonly tipo: "aplicacion"; readonly funcion: string };
export type LigaduraFormal =
  | { readonly tipo: "integral-definida" | "sumatorio"; readonly inferior: TerminoSimbolico; readonly superior: TerminoSimbolico }
  | { readonly tipo: "limite"; readonly punto: TerminoSimbolico; readonly lado: "ambos" | "izquierda" | "derecha" };
export type TerminoSimbolico =
  | { readonly tipo: "escalar"; readonly expresion: Expresion }
  | { readonly tipo: "composicion"; readonly operacion: OperacionFormal; readonly args: readonly TerminoSimbolico[] }
  | { readonly tipo: "ligadura"; readonly variable: string; readonly cuerpo: TerminoSimbolico; readonly operador: LigaduraFormal };
export interface LimitesAmbito { readonly nodos: number; readonly profundidad: number }
const LIMITES: LimitesAmbito = { nodos: 2048, profundidad: 48 };

export class ErrorAmbito extends Error {
  constructor(readonly motivo: "presupuesto" | "no-soportado", mensaje: string) { super(mensaje); this.name = "ErrorAmbito"; }
}
const escalar = (expresion: Expresion): TerminoSimbolico => ({ tipo: "escalar", expresion });
const externos = (o: LigaduraFormal): readonly TerminoSimbolico[] => o.tipo === "limite" ? [o.punto] : [o.inferior, o.superior];
const conExternos = (o: LigaduraFormal, xs: readonly TerminoSimbolico[]): LigaduraFormal =>
  o.tipo === "limite" ? { ...o, punto: xs[0] } : { ...o, inferior: xs[0], superior: xs[1] };
function operacionDe(e: Expresion): OperacionFormal {
  if (e.clase === "aplicacion") return { tipo: "aplicacion", funcion: e.funcion };
  if (e.clase === "suma" || e.clase === "producto" || e.clase === "potencia") return { tipo: e.clase };
  throw new ErrorAmbito("no-soportado", "El nodo no es una operación escalar");
}
function construir(o: OperacionFormal, args: readonly TerminoSimbolico[]): TerminoSimbolico {
  if (!args.every(a => a.tipo === "escalar")) return { tipo: "composicion", operacion: o, args: [...args] };
  const xs = args.map(a => (a).expresion);
  switch (o.tipo) {
    case "suma": return escalar(suma(xs));
    case "producto": return escalar(producto(xs));
    case "potencia": return escalar(potencia(xs[0], xs[1]));
    case "aplicacion": return escalar(aplicacion(o.funcion, xs));
  }
}

/** Inspección iterativa previa. Cuenta el árbol, incluidos DAG compartidos y ciclos,
 * antes de cualquier recorrido recursivo. No valida objetos JS arbitrarios sin tipo. */
export function validarAmbito(t: TerminoSimbolico, limites: LimitesAmbito = LIMITES): void {
  if (!Number.isSafeInteger(limites.nodos) || limites.nodos < 1 || limites.nodos > 8192 ||
      !Number.isSafeInteger(limites.profundidad) || limites.profundidad < 1 || limites.profundidad > 64)
    throw new ErrorAmbito("presupuesto", "Límites de ámbito inválidos");
  const pila: Array<{ t: TerminoSimbolico; profundidad: number }> = [{ t, profundidad: 1 }];
  let usados = 0;
  while (pila.length) {
    const { t: n, profundidad } = pila.pop()!;
    if (++usados > limites.nodos || profundidad > limites.profundidad)
      throw new ErrorAmbito("presupuesto", "Ámbito demasiado grande o profundo");
    if (n.tipo === "escalar") {
      const r = inspeccionar(n.expresion, { ...LIMITES_SIMBOLICOS, nodos: limites.nodos - usados + 1,
        profundidadAST: limites.profundidad - profundidad + 1 });
      if (!r.valida) throw new ErrorAmbito(["nodos", "profundidadAST", "bits"].includes(r.motivo) ? "presupuesto" : "no-soportado", r.motivo);
      usados += r.nodos - 1;
      continue;
    }
    let hs: readonly TerminoSimbolico[];
    if (n.tipo === "ligadura") {
      if (!n.variable.length || !["integral-definida", "sumatorio", "limite"].includes(n.operador.tipo) ||
          (n.operador.tipo === "limite" && !["ambos", "izquierda", "derecha"].includes(n.operador.lado)))
        throw new ErrorAmbito("no-soportado", "Ligadura inválida");
      hs = [...externos(n.operador), n.cuerpo];
    } else if (n.tipo === "composicion") {
      // El catálogo admisible y la aridad coinciden con el fragmento escalar.
      if (n.args.length + usados + pila.length > limites.nodos) throw new ErrorAmbito("presupuesto", "Demasiados argumentos");
      if ((n.operacion.tipo === "potencia" && n.args.length !== 2) ||
          (n.operacion.tipo === "aplicacion" && !funcionEscalarAdmitida(n.operacion.funcion, n.args.length)) ||
          !["suma", "producto", "potencia", "aplicacion"].includes(n.operacion.tipo))
        throw new ErrorAmbito("no-soportado", "Operación formal no admitida");
      hs = n.args;
    } else throw new ErrorAmbito("no-soportado", "Término desconocido");
    if (usados + pila.length + hs.length > limites.nodos) throw new ErrorAmbito("presupuesto", "Demasiados hijos");
    for (const h of hs) pila.push({ t: h, profundidad: profundidad + 1 });
  }
}

export function terminoEscalar(e: Expresion): TerminoSimbolico {
  const t = escalar(e); validarAmbito(t); return t;
}
export function componerTerminos(operacion: OperacionFormal, args: readonly TerminoSimbolico[]): TerminoSimbolico {
  // Validar antes de llamar constructores que recorren el árbol.
  validarAmbito({ tipo: "composicion", operacion, args });
  return construir(operacion, args);
}
export function ligarTermino(variable: string, cuerpo: TerminoSimbolico, operador: LigaduraFormal): TerminoSimbolico {
  const t: TerminoSimbolico = { tipo: "ligadura", variable, cuerpo, operador };
  validarAmbito(t); return t;
}

function libres(t: TerminoSimbolico, ligados: readonly string[], salida: Set<string>): void {
  if (t.tipo === "escalar") {
    const visitar = (e: Expresion): void => {
      if (e.clase === "simbolo" && !ligados.includes(e.nombre)) salida.add(e.nombre);
      for (const h of hijosEscalares(e)) visitar(h);
    };
    visitar(t.expresion);
  } else if (t.tipo === "composicion") for (const a of t.args) libres(a, ligados, salida);
  else {
    for (const a of externos(t.operador)) libres(a, ligados, salida);
    libres(t.cuerpo, [...ligados, t.variable], salida);
  }
}
export function variablesLibres(t: TerminoSimbolico, limites: LimitesAmbito = LIMITES): readonly string[] {
  validarAmbito(t, limites);
  const r = new Set<string>(); libres(t, [], r); return [...r];
}

/** Sustitución simultánea, no iterada: {x:y,y:1}(x) = y. Las imágenes se insertan
 * intactas; solo se renombran ligados del original que capturarían libres nuevos. */
export function sustituirLibres(t: TerminoSimbolico, sustituciones: ReadonlyMap<string, TerminoSimbolico>,
  limites: LimitesAmbito = LIMITES): TerminoSimbolico {
  validarAmbito(t, limites);
  if (sustituciones.size > 256) throw new ErrorAmbito("presupuesto", "Demasiadas sustituciones");
  const ocupados = new Set<string>(), libresImagen = new Map<string, Set<string>>();
  const nombres = (a: TerminoSimbolico): void => {
    if (a.tipo === "escalar") {
      const visitar = (e: Expresion): void => {
        if (e.clase === "simbolo") ocupados.add(e.nombre);
        for (const h of hijosEscalares(e)) visitar(h);
      }; visitar(a.expresion);
    } else if (a.tipo === "composicion") a.args.forEach(nombres);
    else { ocupados.add(a.variable); externos(a.operador).forEach(nombres); nombres(a.cuerpo); }
  };
  nombres(t);
  for (const [nombre, imagen] of sustituciones) {
    if (!nombre.length) throw new ErrorAmbito("no-soportado", "Nombre de sustitución vacío");
    validarAmbito(imagen, limites); nombres(imagen); ocupados.add(nombre);
    libresImagen.set(nombre, new Set(variablesLibres(imagen, limites)));
  }
  const fresco = (base: string): string => {
    let i = 1; while (ocupados.has(`${base}_${i}`)) i++;
    const n = `${base}_${i}`; ocupados.add(n); return n;
  };
  const combinar = (operacion: OperacionFormal, args: readonly TerminoSimbolico[]): TerminoSimbolico => {
    validarAmbito({ tipo: "composicion", operacion, args }, limites);
    return construir(operacion, args);
  };
  const visitar = (a: TerminoSimbolico, ss: ReadonlyMap<string, TerminoSimbolico>, renombres: ReadonlyMap<string, string>): TerminoSimbolico => {
    if (a.tipo === "escalar") {
      const bajar = (e: Expresion): TerminoSimbolico => {
        if (e.clase === "simbolo") return renombres.has(e.nombre) ? escalar(simbolo(renombres.get(e.nombre)!)) : ss.get(e.nombre) ?? escalar(e);
        const hs = hijosEscalares(e);
        return hs.length ? combinar(operacionDe(e), hs.map(bajar)) : escalar(e);
      }; return bajar(a.expresion);
    }
    if (a.tipo === "composicion") return combinar(a.operacion, a.args.map(h => visitar(h, ss, renombres)));
    const operador = conExternos(a.operador, externos(a.operador).map(h => visitar(h, ss, renombres)));
    const internas = new Map(ss); internas.delete(a.variable);
    const rs = new Map(renombres); rs.delete(a.variable);
    const usadas = new Set<string>(); libres(a.cuerpo, [a.variable], usadas);
    const captura = [...internas.keys()].some(n => usadas.has(n) && libresImagen.get(n)!.has(a.variable));
    const variable = captura ? fresco(a.variable) : a.variable;
    if (captura) rs.set(a.variable, variable);
    return { ...a, variable, operador, cuerpo: visitar(a.cuerpo, internas, rs) };
  };
  const resultado = visitar(t, sustituciones, new Map());
  validarAmbito(resultado, limites); // Nunca devuelve una sustitución parcial.
  return resultado;
}

/** Índices de ligadura relativos para comparar alfa, sin nombres frescos ni hashes. */
export function equivalentesAlfa(a: TerminoSimbolico, b: TerminoSimbolico, limites: LimitesAmbito = LIMITES): boolean {
  validarAmbito(a, limites); validarAmbito(b, limites);
  const simbolosIguales = (x: string, y: string, ax: readonly string[], ay: readonly string[]): boolean => {
    const ix = ax.lastIndexOf(x), iy = ay.lastIndexOf(y);
    return ix < 0 || iy < 0 ? ix === iy && x === y : ax.length - ix === ay.length - iy;
  };
  const expr = (x: Expresion, y: Expresion, ax: readonly string[], ay: readonly string[]): boolean => {
    if (x.clase !== y.clase) return false;
    if (x.clase === "simbolo" && y.clase === "simbolo") return simbolosIguales(x.nombre, y.nombre, ax, ay);
    const xs = hijosEscalares(x), ys = hijosEscalares(y);
    if (!xs.length && !ys.length) return iguales(x, y);
    return (x.clase !== "aplicacion" || (y.clase === "aplicacion" && x.funcion === y.funcion)) &&
      xs.length === ys.length && xs.every((h, i) => expr(h, ys[i], ax, ay));
  };
  const par = (x: TerminoSimbolico, y: TerminoSimbolico, ax: readonly string[], ay: readonly string[]): boolean => {
    if (x.tipo === "escalar" && y.tipo === "escalar") return expr(x.expresion, y.expresion, ax, ay);
    if (x.tipo === "composicion" && y.tipo === "composicion") return x.operacion.tipo === y.operacion.tipo &&
      (x.operacion.tipo !== "aplicacion" || (y.operacion.tipo === "aplicacion" && x.operacion.funcion === y.operacion.funcion)) &&
      x.args.length === y.args.length && x.args.every((h, i) => par(h, y.args[i], ax, ay));
    if (x.tipo !== "ligadura" || y.tipo !== "ligadura" || x.operador.tipo !== y.operador.tipo) return false;
    if (x.operador.tipo === "limite" && (y.operador.tipo !== "limite" || x.operador.lado !== y.operador.lado)) return false;
    const xs = externos(x.operador), ys = externos(y.operador);
    return xs.every((h, i) => par(h, ys[i], ax, ay)) && par(x.cuerpo, y.cuerpo, [...ax, x.variable], [...ay, y.variable]);
  };
  return par(a, b, [], []);
}
