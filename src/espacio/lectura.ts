import { evaluarConstante } from "../algebra/evaluador";
import { separarEstilosLinea, type EstiloLinea } from "../engine/parsing/estiloLinea";
import { separarParametros, type EntradaParametrizada } from "../engine/parsing/parametros";
import { fijar, leerAfin, leerCombinacion, leerSimetrica, leerTerna, nombreSuelto, ORIGEN, partirComas, todoLibre, variablesDeTerna, type Afin, type Nombres } from "./combinacion";
import { compilar3D, normalizar3D, variablesDe } from "./compilar";
import { diferencias, leerCadena, LIBRE, POLAR, separarCondiciones, sinPhi, type Cadena } from "./condiciones";
import {
  ASPECTOS, NOMBRES_EJE, type Aspecto, type Caja, type Componentes, type Coordenadas, type Distancia3D, type Eje, type Escena3D, type Gradiente3D, type Ligadura3D, type Motivo3D, type Objeto3D, type Punto3D, type Rango, type Triedro3D,
} from "./contratos";
import { aCartesianas, formaCurvilinea, sistemaDe } from "./coordenadas";
import { esCalculo, leerCalculo } from "./integrales";
import { escribirOrden, leerOrden, NOMBRE_PUNTO, normalDe, planoPor, resolverOrden, SOLO_PUNTOS } from "./ordenes";
import { noTras } from "../algebra/patronAislado";

export { leerTerna };

/** Nombres que en este bloque son variables y nunca parámetros con deslizador. */
export const RESERVADOS_3D: ReadonlySet<string> = new Set(["x", "y", "z", "t", "u", "v"]);
/** Los de las otras coordenadas lo son si ninguna otra línea los usa: `r = 2` es un cilindro o el valor de `z = r x`. */
const CURVILINEAS = ["r", "theta", "rho", "phi"];

const VUELTA: Rango = [0, 2 * Math.PI];
const FLECHA = /\\(?:to|rightarrow)(?![a-zA-Z])|->|→/;
const TANGENTE = /^\s*(tangent|normal)\s*:(.*)$/;
const GRADIENTE = /^\s*gradient\s*:(.*)$/, LIGADURA = /^\s*constraint\s*:(.*)$/, TRIEDRO = /^\s*frame\s*:(.*)$/;
/** Lo que nombra una orden de una línea; sus letras no son variables. */
const PALABRA = /^\s*(?:integral|revolve|tangent|normal|gradient|constraint|frame)(?=[\s:(\\])\s*:?/;
const ASPECTO = /^\s*(show|hide)\s*:(.*)$/i;
const DISTANCIA = /^\s*distance(?=[\s:])\s*:?\s*(.+)$/;
const LLAMADA = /^\s*(?:\\vec\s*\{?\s*)?([a-zA-Z]|\\rho)\s*\}?\s*(?:\\left)?\(([^()]*?)(?:\\right)?\)\s*$/;
const NOMBRE = /^\s*(?:(\\vec)\s*\{\s*([a-zA-Z]\w*)\s*\}|(\\vec)\s*([a-zA-Z])|([a-zA-Z](?:_?\{?\w+\}?)?))\s*$/;

function leerAspecto(texto: string): readonly Aspecto[] | null {
  const pedidos = texto.split(",").map((s) => s.trim().toLowerCase());
  return pedidos.every((p): p is Aspecto => (ASPECTOS as readonly string[]).includes(p)) ? pedidos : null;
}

/** Lo que se ve sin pedirlo; se quita con `hide:`. */
const DE_SERIE: readonly Aspecto[] = ["intersections"];
export const aspectosDe = (source: string): ReadonlySet<Aspecto> => aspectoDe(source.split(/\r?\n/));
function aspectoDe(lineas: readonly string[]): Set<Aspecto> {
  const puesto = new Set(DE_SERIE);
  for (const l of lineas) {
    const m = ASPECTO.exec(l);
    for (const a of m ? leerAspecto(m[2]) ?? [] : []) if (m![1].toLowerCase() === "show") puesto.add(a); else puesto.delete(a);
  }
  return puesto;
}

/** Pide o deja de pedir un aspecto; todos quedan en una sola línea `show:` y otra `hide:`, que se borran al vaciarse. */
export function alternarAspecto(source: string, cual: Aspecto): string {
  const lineas = source.split(/\r?\n/), puesto = aspectoDe(lineas);
  if (!puesto.delete(cual)) puesto.add(cual);
  const resto = lineas.filter((l) => !ASPECTO.test(l)).join("\n").replace(/\n+$/, "");
  const pedidos = ASPECTOS.filter((a) => puesto.has(a) && !DE_SERIE.includes(a)), quitados = DE_SERIE.filter((a) => !puesto.has(a));
  return [resto, ...(pedidos.length ? [`show: ${pedidos.join(", ")}`] : []), ...(quitados.length ? [`hide: ${quitados.join(", ")}`] : [])].join("\n");
}

const sinParentesis = (s: string): string => s.trim().replace(/^(?:\\left)?\((.*?)(?:\\right)?\)$/, "$1");
function leerNumeros(partes: readonly string[]): { en: number[]; escrito: string[] } | null {
  const en = partes.map((s) => evaluarConstante(s));
  return en.every((v): v is number => v !== null && Number.isFinite(v)) ? { en, escrito: [...partes] } : null;
}
function leerGradiente(texto: string, estilo: EstiloLinea | null): Gradiente3D | null {
  const [a, b, hacia, mas] = partirComas(texto), donde = b === undefined ? null : leerNumeros([a, b]), direccion = hacia === undefined ? null : leerNumeros(partirComas(sinParentesis(hacia)));
  if (!donde || mas !== undefined || hacia !== undefined && (direccion?.en.length !== 2 || !direccion.en.some((v) => v !== 0))) return null;
  return { en: [donde.en[0], donde.en[1]], escrito: [a, b], direccion: direccion && { en: [direccion.en[0], direccion.en[1]], escrito: [direccion.escrito[0], direccion.escrito[1]] }, estilo };
}
function leerLigadura(texto: string, estilo: EstiloLinea | null): Ligadura3D | null {
  const lados = texto.split("=").map((s) => normalizar3D(s)), expr = `(${lados[0]})-(${lados[1]})`, libres = variablesDe(expr);
  return lados.length === 2 && lados.every(Boolean) && libres && libres.size > 0 && !libres.has("z") && enEspacio(libres) && compilar3D(expr, NOMBRES_EJE) ? { expr, lados: [lados[0], lados[1]], estilo } : null;
}

const cerrado = (r: Rango | undefined): Rango | null => !r ? VUELTA : Number.isFinite(r[0]) && Number.isFinite(r[1]) ? r : null;
const enEspacio = (libres: Iterable<string>): boolean => [...libres].every((n) => (NOMBRES_EJE as readonly string[]).includes(n));

function condicion(expr: string): string | null {
  const libres = variablesDe(expr), cartesiana = libres && enEspacio(libres) ? expr : aCartesianas(expr);
  return cartesiana && compilar3D(cartesiana, NOMBRES_EJE) ? cartesiana : null;
}
function condicionesDe(cadenas: readonly Cadena[]): string[] | null {
  const todas = cadenas.flatMap(diferencias).map(condicion);
  return todas.every((c): c is string => c !== null) ? todas : null;
}
/** Los tramos de `r`, `\\theta`… que la figura no ha usado como suyos. */
const tramosCurvos = (tramos: ReadonlyMap<string, Rango>, usados: readonly string[]): string[] => [...tramos].flatMap(([v, [a, b]]) =>
  !["r", "theta", "rho", POLAR].includes(v) || usados.includes(v) ? []
    : [...(Number.isFinite(a) ? [`${v}-(${a})`] : []), ...(Number.isFinite(b) ? [`(${b})-${v}`] : [])].map((c) => aCartesianas(c)!));

type Resultado = Objeto3D | Motivo3D | null;

function leerObjeto(linea: string, escrita: string, estilo: EstiloLinea | null, nombres: Nombres, poner: (s: string) => string): Resultado {
  const { expr, tramos, cadenas, escritas, ilegible, vacia } = separarCondiciones(poner(linea));
  if (vacia && !ilegible) return "vacia";
  if (esCalculo(expr)) {
    const cuerpo = ilegible ? null : leerCalculo(expr, escritas);
    return cuerpo && typeof cuerpo !== "string" ? { linea: escrita, estilo, recorte: [LIBRE, LIBRE, LIBRE], condiciones: [], tipo: "cuerpo", cuerpo } : cuerpo;
  }
  const propias = condicionesDe(cadenas);
  if (ilegible || !propias) return null;
  const recorte = NOMBRES_EJE.map((n) => tramos.get(n) ?? LIBRE) as unknown as Caja;
  const base = { linea: escrita, estilo, recorte }, comun = { ...base, condiciones: [...propias, ...tramosCurvos(tramos, [])] };

  const orden = leerOrden(separarCondiciones(linea).expr, poner);
  if (orden) { const f = resolverOrden(orden, nombres); return f && typeof f !== "string" ? { ...comun, ...f, ...(f.tipo === "implicita" ? { expr: normalizar3D(f.expr) } : {}) } : f; }

  const cadena = FLECHA.test(expr) ? null : leerCadena(expr);
  if (cadena) { const c = condicionesDe([cadena]); return c && c.some((g) => (variablesDe(g)?.size ?? 0) > 0) ? { ...comun, tipo: "region", condiciones: [...c, ...comun.condiciones] } : null; }

  const afin = ({ en, direcciones }: Afin, nombre: string | null, tramo: Rango = LIBRE): Objeto3D => direcciones.length === 1
    ? { ...comun, tipo: "recta", nombre, en: en.en, direccion: direcciones[0].en, tramo, escrito: [en.escrito, direcciones[0].escrito], extremos: null }
    : { ...comun, tipo: "implicita", expr: normalizar3D(planoPor(normalDe(direcciones[0].escrito, direcciones[1].escrito), en.escrito)), plano: { clase: "direcciones", punto: en, direcciones: [direcciones[0].escrito, direcciones[1].escrito] } };

  const lados = expr.split("=");
  if (lados.some((l) => !l.trim())) return null;
  if (lados.length > 2) { const s = leerSimetrica(expr); return s && afin(s, null); }
  const derecha = lados[lados.length - 1], izquierda = lados.length === 2 ? lados[0] : null;
  const llamada = izquierda === null ? null : LLAMADA.exec(izquierda);
  const rotulo = izquierda === null ? null : NOMBRE.exec(izquierda);
  const nombre = rotulo ? rotulo[2] ?? rotulo[4] ?? rotulo[5] : null;
  const generico = izquierda !== null && leerTerna(izquierda)?.map((s) => s.trim()).join() === "x,y,z";

  const extremos = derecha.split(FLECHA);
  if (extremos.length === 2) {
    const [desde, hasta] = extremos.map((s) => { const t = leerTerna(s); return t ? fijar(t) : nombres.puntos.get(nombreSuelto(s)) ?? null; });
    return desde && hasta ? { ...comun, tipo: "vector", nombre, desde: desde.en, hasta: hasta.en, escrito: [desde.escrito, hasta.escrito] } : null;
  }

  const suelta = leerTerna(derecha), terna = suelta ?? (izquierda === null || nombre || llamada || generico ? leerCombinacion(derecha, nombres) : null);
  if (terna) {
    if (izquierda !== null && !nombre && !llamada && !generico) return null;
    const fijo = fijar(terna);
    if (fijo) {
      const esVector = nombre !== null && (rotulo![1] || rotulo![3] || /^[a-z]/.test(nombre));
      return esVector
        ? { ...comun, tipo: "vector", nombre, desde: ORIGEN.en, hasta: fijo.en, escrito: [ORIGEN.escrito, fijo.escrito] }
        : { ...comun, tipo: "punto", ...fijo, nombre };
    }
    const leida = variablesDeTerna(terna);
    if (!leida) return null;
    const { componentes, parametros } = leida, suyos = { ...base, condiciones: [...propias, ...tramosCurvos(tramos, parametros)] };
    if (NOMBRES_EJE.some((n) => parametros.includes(n)))
      return enEspacio(parametros) && componentes.every((c) => compilar3D(c, NOMBRES_EJE)) ? { ...comun, tipo: "campo", nombre: nombre ?? (llamada ? llamada[1] : null), componentes } : null;
    if (componentes.some((c) => !compilar3D(c, parametros))) return null;
    if (parametros.length <= 2) {
      const recta = leerAfin(componentes, parametros), tramo = tramos.get(parametros[0]) ?? LIBRE;
      if (recta && (todoLibre(parametros, tramos) || parametros.length === 1 && !tramo.every(Number.isFinite))) return afin(recta, nombre, parametros.length === 1 ? tramo : LIBRE);
    }
    const rangos = parametros.map((p) => p === POLAR && !tramos.has(p) ? [0, Math.PI] as const : cerrado(tramos.get(p)));
    if (rangos.some((r) => r === null)) return null;
    if (parametros.length === 1) return { ...suyos, tipo: "curva", componentes, parametro: parametros[0], rango: rangos[0]! };
    if (parametros.length !== 2) return null;
    return { ...suyos, tipo: "parametrica", componentes, parametros: [parametros[0], parametros[1]], rangos: [rangos[0]!, rangos[1]!] };
  }
  if (izquierda !== null && partirComas(expr).length > 1 && !llamada) { const s = leerSimetrica(expr); return s && afin(s, null); }

  const curva = leerCurvilinea(izquierda, derecha, llamada);
  if (curva) {
    const forma = formaCurvilinea(curva, tramos);
    if (!forma) return null;
    const suyos = { ...base, coordenadas: curva, condiciones: [...propias, ...tramosCurvos(tramos, forma.tipo === "parametrica" ? forma.parametros : []), ...("condicion" in forma && forma.condicion ? [forma.condicion] : [])] };
    if (forma.tipo === "eje") return { ...suyos, tipo: "recta", nombre: null, en: ORIGEN.en, direccion: [0, 0, 1], tramo: LIBRE, escrito: [ORIGEN.escrito, ["0", "0", "1"]], extremos: null };
    if (forma.tipo === "parametrica") return forma.componentes.every((c) => compilar3D(c, forma.parametros)) ? { ...suyos, ...forma } : null;
    return compilar3D(forma.expr, NOMBRES_EJE) ? forma.tipo === "superficie" ? { ...suyos, tipo: "superficie", eje: forma.eje, expr: forma.expr } : { ...suyos, tipo: "implicita", expr: forma.expr } : null;
  }

  const der = normalizar3D(derecha), libresDer = variablesDe(der);
  if (!libresDer || !enEspacio(libresDer) || !compilar3D(der, NOMBRES_EJE)) return null;
  if (izquierda === null)
    return libresDer.has("z") ? { ...comun, tipo: "implicita", expr: der } : { ...comun, tipo: "superficie", eje: 2, expr: der };
  if (llamada) {
    const args = llamada[2].split(",").map((s) => s.trim());
    const eje = NOMBRES_EJE.findIndex((n) => !args.includes(n));
    if (args.length === 2 && args.every((a) => (NOMBRES_EJE as readonly string[]).includes(a)) && !libresDer.has(NOMBRES_EJE[eje]))
      return { ...comun, tipo: "superficie", eje: eje as Eje, expr: der };
  }
  const izq = normalizar3D(izquierda);
  for (const [lado, otro, libres] of [[izq, der, libresDer], [der, izq, variablesDe(izq)]] as const) {
    const eje = (NOMBRES_EJE as readonly string[]).indexOf(lado);
    if (eje >= 0 && libres && !libres.has(lado) && compilar3D(otro, NOMBRES_EJE))
      return { ...comun, tipo: "superficie", eje: eje as Eje, expr: otro };
  }
  const libresIzq = variablesDe(izq), nivel = `(${izq})-(${der})`;
  if (!libresIzq || libresIzq.size + libresDer.size === 0 || !compilar3D(nivel, NOMBRES_EJE)) return null;
  return { ...comun, tipo: "implicita", expr: nivel };
}

/** Los lados de una ecuación en cilíndricas o esféricas; `null` si no lo es. */
function leerCurvilinea(izquierda: string | null, derecha: string, llamada: RegExpExecArray | null): Coordenadas | null {
  const der = sinPhi(normalizar3D(derecha));
  let izq = izquierda === null ? "z" : sinPhi(normalizar3D(izquierda));
  if (llamada) {
    const args = llamada[2].split(",").map((s) => sinPhi(normalizar3D(s)));
    if (args.every((a) => ["r", "theta", "rho", POLAR, "z"].includes(a))) izq = llamada[1] === "r" ? "r" : llamada[1] === "\\rho" ? "rho" : "z";
  }
  const sistema = sistemaDe([izq, der]);
  if (!sistema) return null;
  const polar = sistema === "esfericas" || sistemaDe([izq]) === "esfericas";
  return { sistema, lados: polar ? [izq, der] : [izq, normalizar3D(derecha)] };
}

/** Aparta los valores con deslizador; ver `CURVILINEAS`. */
export const separarParametros3D = (source: string): EntradaParametrizada => separarParametros(source, reservados3D(source));

export function reservados3D(source: string): ReadonlySet<string> {
  const lineas = source.split(/\r?\n/).filter((l) => l.trim()).map((l) => {
    if (DISTANCIA.test(l)) return { solo: null, texto: "" };
    const orden = leerOrden(separarCondiciones(separarEstilosLinea(l).source).expr);
    if (orden) return { solo: null, texto: [...orden.datos.values(), ...orden.sueltos].join(" ; ") };
    const { expr } = separarCondiciones(l.replace(PALABRA, "")), lados = expr.split("="), normal = (s: string): string => normalizar3D(s).replace(/\bvarphi\b/g, "phi");
    return lados.length === 2 ? { solo: normal(lados[0]), texto: normal(lados[1]) } : { solo: null, texto: normal(l) };
  });
  const usada = (v: string): boolean => {
    const cita = noTras(/[a-zA-Z]/, new RegExp(`${v}(?![a-zA-Z0-9])`));
    return lineas.some((l) => l.solo === v) && lineas.some((l) => l.solo === v ? false : cita.test(l.texto) || l.solo !== null && cita.test(l.solo));
  };
  return new Set([...RESERVADOS_3D, ...CURVILINEAS.filter((v) => !usada(v))]);
}

/** El bloque con los parámetros ya escritos; en una orden, solo en sus valores: `sphere O: r = r` nombra dos cosas. */
export function aplicarParametros(source: string, poner: (s: string) => string): string {
  return source.split(/\r?\n/).map((cruda) => {
    if (DISTANCIA.test(cruda)) return cruda;
    const { source: linea } = separarEstilosLinea(cruda), { expr } = separarCondiciones(linea), orden = leerOrden(expr, poner);
    return orden ? `${escribirOrden(orden)} ${poner(linea.trim().slice(expr.length))}` : poner(cruda);
  }).join("\n");
}

function leerNombres(lineas: readonly { linea: string }[], poner: (s: string) => string): Nombres {
  const puntos = new Map<string, Punto3D>(), vectores = new Map<string, Componentes>();
  for (let nuevos = true; nuevos;) {
    nuevos = false;
    for (const { linea } of lineas) {
      const lados = separarCondiciones(linea).expr.split("="), m = lados.length === 2 ? NOMBRE.exec(lados[0]) : null, escrito = m && (m[2] ?? m[4] ?? m[5]);
      if (!m || !escrito) continue;
      const nombre = nombreSuelto(escrito), derecha = poner(lados[1]), esVector = !!(m[1] || m[3]) || /^[a-z]/.test(nombre);
      if (puntos.has(nombre) || vectores.has(nombre)) continue;
      const flecha = derecha.split(FLECHA).map((s) => { const t = leerTerna(s); return t ? fijar(t) : puntos.get(nombreSuelto(s)) ?? null; });
      if (flecha.length === 2) {
        const [a, b] = flecha;
        if (a && b) { vectores.set(nombre, b.escrito.map((c, i) => `(${c})-(${a.escrito[i]})`) as unknown as Componentes); nuevos = true; }
        continue;
      }
      const terna = leerTerna(derecha) ?? leerCombinacion(derecha, { puntos, vectores }), fijo = terna && fijar(terna, nombre);
      if (!fijo) continue;
      if (esVector) vectores.set(nombre, fijo.escrito); else puntos.set(nombre, fijo);
      nuevos = true;
    }
  }
  return { puntos, vectores };
}

/**
 * Lee el bloque línea a línea. `paraMotor` pone los valores de los parámetros; `linea` conserva lo
 * escrito, que es lo que enseña el panel.
 */
export function leerEscena3D(source: string, paraMotor: (s: string) => string = (s) => s): Escena3D {
  const objetos: Objeto3D[] = [], tangentes: Escena3D["tangentes"][number][] = [], aspecto = aspectoDe(source.split(/\r?\n/));
  const medidas: { cruda: string; de: string; estilo: EstiloLinea | null }[] = [], distancias: Distancia3D[] = [];
  const lineas: { linea: string; cruda: string; estilo: EstiloLinea | null }[] = [];
  const gradientes: Gradiente3D[] = [], ligaduras: Ligadura3D[] = [], triedros: Triedro3D[] = [], sinObjeto: { cruda: string; de: "superficie" | "curva" }[] = [];
  let ilegible: string | null = null, motivo: Motivo3D | null = null;
  const noVale = (linea: string, porque: Motivo3D | null = null): void => { if (ilegible === null) { ilegible = linea.trim(); motivo = porque; } };
  for (const cruda of source.split(/\r?\n/)) {
    if (!cruda.trim()) continue;
    const pedido = ASPECTO.exec(cruda);
    if (pedido) {
      if (!leerAspecto(pedido[2])) noVale(cruda);
      continue;
    }
    const { source: linea, estilos } = separarEstilosLinea(cruda), estilo = estilos[0] ?? null;
    const tangente = TANGENTE.exec(linea);
    if (tangente) {
      const partes = partirComas(paraMotor(tangente[2]).trim().replace(/^\((.*)\)$/, "$1")), en = partes.map((s) => evaluarConstante(s));
      if (en.length < 2 || en.length > 3 || !en.every((v): v is number => v !== null && Number.isFinite(v))) noVale(cruda);
      else tangentes.push({ en, escrito: partes, estilo, ...(tangente[1] === "normal" ? { normal: true } : {}) });
      continue;
    }
    const gradiente = GRADIENTE.exec(linea), ligadura = LIGADURA.exec(linea), triedro = TRIEDRO.exec(linea);
    if (gradiente || ligadura || triedro) {
      const g = gradiente && leerGradiente(paraMotor(gradiente[1]), estilo), l = ligadura && leerLigadura(paraMotor(ligadura[1]), estilo), n = triedro && leerNumeros([paraMotor(triedro[1]).trim()]);
      if (g) gradientes.push(g); else if (l) ligaduras.push(l); else if (n) triedros.push({ en: n.en[0], escrito: n.escrito[0], estilo }); else { noVale(cruda); continue; }
      sinObjeto.push({ cruda, de: triedro ? "curva" : "superficie" });
      continue;
    }
    const medida = DISTANCIA.exec(linea);
    if (medida) { medidas.push({ cruda, de: medida[1], estilo }); continue; }
    lineas.push({ linea, cruda, estilo });
  }
  const nombres = leerNombres(lineas, paraMotor);
  for (const { linea, cruda, estilo } of lineas) {
    const o = leerObjeto(linea, linea, estilo, nombres, paraMotor);
    if (o === null || typeof o === "string") noVale(cruda, o); else objetos.push(o);
  }
  for (const { cruda, de, estilo } of medidas) {
    const nombrados = partirComas(de).flatMap((s) => SOLO_PUNTOS.test(s) ? s.match(NOMBRE_PUNTO) ?? [] : [s]).map(nombreSuelto);
    const [a, b, mas] = nombrados.map((n) => objetos.findIndex((o) => "nombre" in o && !!o.nombre && nombreSuelto(o.nombre) === n && MEDIBLES.has(o.tipo)));
    if (b === undefined || mas !== undefined || a === b && a >= 0) noVale(cruda);
    else if (a < 0 || b < 0) noVale(cruda, "nombre");
    else distancias.push({ entre: [a, b], estilo });
  }
  for (const { cruda, de } of sinObjeto) if (!objetos.some((o) => o.tipo === de && (o.tipo !== "superficie" || o.eje === 2))) noVale(cruda, de);
  return { objetos, tangentes, distancias, gradientes, ligaduras, triedros, aspecto, ilegible, motivo };
}

const MEDIBLES: ReadonlySet<Objeto3D["tipo"]> = new Set(["punto", "recta", "implicita"]);
const NUMERO = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;

/** `_graph3d(x1,x2:y1,y2:z1,z2)`; el tercer tramo es opcional. */
export function leerLimites3D(cabecera: string | null): { limites: readonly (Rango | null)[] | null; error: boolean } {
  const sufijo = cabecera?.replace(/^_graph3d/, "").trim() ?? "";
  if (!sufijo) return { limites: null, error: false };
  const fallo = { limites: null, error: true };
  const dentro = /^\(([^()]*)\)$/.exec(sufijo);
  if (!dentro) return fallo;
  const tramos = dentro[1].split(":").map((r) => r.split(",").map((v) => v.trim()));
  if (tramos.length < 2 || tramos.length > 3 || tramos.some((r) => r.length !== 2 || r.some((v) => !NUMERO.test(v)))) return fallo;
  const limites = tramos.map(([a, b]): Rango => [Math.min(Number(a), Number(b)), Math.max(Number(a), Number(b))]);
  if (limites.some(([a, b]) => !(b - a > 1e-9 && b - a < 1e9))) return fallo;
  return { limites: [limites[0], limites[1], limites[2] ?? null], error: false };
}
