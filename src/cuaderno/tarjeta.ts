import { type E, NoLegible, contiene, leer, letrasDe, poner, porIncognita, sim } from "../expresiones/arbol";
import { type Descartada, type Resuelta, leerRestriccion, resolver } from "../expresiones/ecuacion";
import { latex } from "../expresiones/escribir";
import { factorizar, factorizarMas } from "../expresiones/factorizar";
import { comprobarIdentidad } from "../expresiones/identidad";
import type { PasoE } from "../expresiones/pasos";
import { igualdadLatex, pasoLatex } from "../expresiones/pasosEcuacion";
import { type Nota, type Simplificada, simplificar } from "../expresiones/simplificar";
import {
  abrirAngulos, completarCuadrado, expandir, fraccionesSimples, juntarEnUnLogaritmo, juntarFraccion, pasarASenosYCosenos, productoASuma, separarLogaritmos, sumaAProducto,
} from "../expresiones/transformar";
import type { Calculada, Dibujo, NotaTarjeta, PasoTarjeta, SolucionTarjeta, Tarjeta } from "./contratos";
import { ACCIONES, type Accion, type Linea, esFalla, leerLinea, nombreLetra } from "./lineas";
import { noTras } from "../algebra/patronAislado";

type Cambio = Simplificada & { readonly notas?: readonly Nota[] };
const CAMBIOS: Readonly<Record<Exclude<Accion, "resolver" | "demostrar">, (tex: string, letra?: string) => Cambio>> = {
  simplificar, factorizar, factorizarReales: (s) => factorizarMas(s, false), factorizarComplejos: (s) => factorizarMas(s, true), desarrollar: expandir, juntar: juntarFraccion,
  separar: fraccionesSimples, cuadrado: completarCuadrado, senosYCosenos: pasarASenosYCosenos, abrirAngulos, aSuma: productoASuma, aProducto: sumaAProducto,
  separarLogaritmos, juntarLogaritmos: juntarEnUnLogaritmo,
};
type DeExpresion = keyof typeof CAMBIOS;
const DE_EXPRESION = ACCIONES.filter((a): a is DeExpresion => a in CAMBIOS);

class SinLetra extends Error {}
class MalaRestriccion extends Error {}
/** Se entiende y habla de letras de la ecuación: si no, se ignoraría sin decirlo. */
function exigeRestriccion(r: string, letras: readonly string[]): void {
  try { if (leerRestriccion(r).every((c) => letrasDe(c.e).some((l) => letras.includes(l)))) return; } catch (e) { if (!(e instanceof NoLegible)) throw e; }
  throw new MalaRestriccion(r);
}

const paso = (p: PasoE): PasoTarjeta => ({ regla: p.regla, tex: p.tex ?? `=${latex(p.e)}`, ...(p.dato ? { dato: p.dato } : {}) });
const letra1 = (l: string): string => latex(sim(l));
const enX = (e: E, letra: string): string => latex(poner(e, letra, sim("x")));
/** Lo que el plano puede dibujar: una sola letra, y sin números complejos. */
const unica = (...es: readonly E[]): string | null => { const ls = [...new Set(es.flatMap(letrasDe))]; return ls.length === 1 && ls[0] !== "i" ? ls[0] : null; };

const VACIA = { resultado: null, soluciones: [], descartadas: [], complejas: [], ventana: null, ejemplo: null, letras: [], dibujo: null } as const;

const numerosDe = (tex: string): string => (tex.replace(/\\left|\\right/g, "").replace(/_(?:\{[^}]*\}|\w)/g, "").match(/\d+(?:\.\d+)?/g) ?? []).sort().join();
/** Al leer ya se hacen las cuentas entre números: `2 + 3` llega como 5. Si es así, lo que el usuario escribió, siempre que KaTeX lo entienda tal cual. */
const conSusCuentas = (tex: string, leida: string): string | null =>
  numerosDe(tex) === numerosDe(leida) || /,|\^\s*\(|\/\s*\(/.test(tex) || noTras(/[\\a-zA-Z]/, /[a-zA-Z]{3,}/).test(tex) ? null : tex.replace(/\s*\*\s*/g, "\\cdot ");

function deExpresion(linea: Linea, accion: DeExpresion): Tarjeta {
  const letra = linea.letra === null ? undefined : nombreLetra(linea.letra)!;
  if (letra !== undefined && !letrasDe(leer(linea.tex).e).includes(letra)) throw new SinLetra(linea.letra!);
  const r = CAMBIOS[accion](linea.tex, letra), leida = latex(r.de), cuentas = !r.vacia ? conSusCuentas(linea.tex, leida) : null, escrita = cuentas ?? leida, resultado = r.cambia ? r.tex : cuentas ? leida : null, notas = new Set<NotaTarjeta>(r.vacia ? ["vacia"] : r.notas ?? []);
  if (resultado === null && notas.size === 0) notas.add("igual");
  const vistos = new Set([leida, r.tex]), otras: Accion[] = [];
  if (!r.vacia) for (const a of DE_EXPRESION) {
    if (a === accion) continue;
    const o = CAMBIOS[a](linea.tex);
    if (!o.cambia || vistos.has(o.tex)) continue;
    vistos.add(o.tex);
    otras.push(a);
  }
  const x = unica(r.de), y = x && !contiene(r.e, "i") ? r.e : null, antes = x && `y=${enX(r.de, x)}`, despues = y && x && r.cambia ? `y=${enX(y, x)}` : null;
  return {
    ...VACIA, clase: "expresion", accion, letra: letra ?? null, escrita, resultado, condiciones: r.condiciones, notas: [...notas], pasos: r.cambia ? r.pasos.map(paso) : [], otras,
    copia: resultado === null ? escrita : `${escrita}=${resultado}`,
    dibujo: r.vacia || !antes ? null : despues ? { modo: "system", source: `${antes} [thick]\n${despues} [dashed]` } : { modo: "graph", source: antes },
  };
}

const decimales = (n: number, cifras = 7): string => String(Number(n.toPrecision(cifras))).replace(/e\+?(-?\d+)$/, "\\cdot 10^{$1}");
function aprox(s: Resuelta["soluciones"][number]): string | undefined {
  if (!s.v || s.periodo || letrasDe(s.v).length || !Number.isFinite(s.n)) return undefined;
  if (/^-?\d+$/.test(s.tex)) return undefined;
  const enteras = Math.floor(Math.log10(Math.abs(s.n) || 1)) + 1, d = decimales(s.n, Math.min(15, Math.max(7, enteras + 3)));
  // `1.00000001` no puede enseñarse como `1`: se leería como si fuera ese otro número.
  if (Number(d) !== Number(s.n.toPrecision(15)) && d.replace(/\\cdot.*|\D/g, "").replace(/^0+|0+$/g, "").length < 5) return decimales(s.n, 15);
  return d === s.tex ? undefined : d;
}
/** La primera es la que se despeja si nadie elige: no la que ya está sola, como la `V` de `V = πr²h/3`. */
export function porDespejar(a: E, b: E): string[] {
  const letras = porIncognita([...new Set([...letrasDe(a), ...letrasDe(b)])]), sola = (l: string): boolean => [[a, b], [b, a]].some(([p, q]) => p.t === "sim" && p.s === l && !contiene(q, l));
  return [...letras.filter((l) => !sola(l)), ...letras.filter(sola)];
}
const intervalo = (r: Resuelta): Tarjeta["ventana"] => r.ventana && [decimales(r.ventana[0]), decimales(r.ventana[1])];
/** Los dos lados y sus cortes; con `x` e `y`, la propia curva. */
function dibujoDe(a: E, b: E): Dibujo | null {
  const letras = [...new Set([...letrasDe(a), ...letrasDe(b)])].sort(), x = unica(a, b);
  if (x) return { modo: "system", source: `y=${enX(a, x)}\ny=${enX(b, x)}` };
  return letras.join() === "x,y" ? { modo: "graph", source: igualdadLatex({ a, b }) } : null;
}

const igualado = (letra: string, valor: string): string => valor.startsWith("{\\approx}") ? `${letra}\\approx ${valor.slice("{\\approx}".length)}` : `${letra}=${valor}`;
const comoLatex = (r: string): string => r.replace(/!=|≠/g, "\\ne ").replace(/<=|≤/g, "\\le ").replace(/>=|≥/g, "\\ge ");
const sinRepetir = (cs: readonly string[]): string[] => [...new Map(cs.map((c) => [c.replace(/\s/g, ""), c] as const)).values()];
function deEcuacion(linea: Linea, tex: string): Tarjeta {
  const [izquierda, derecha] = tex.split("=").map((s) => leer(s).e), letras = porDespejar(izquierda, derecha), letra = linea.letra === null ? letras[0] : nombreLetra(linea.letra)!;
  if (linea.letra !== null && !letras.includes(letra)) throw new SinLetra(linea.letra);
  for (const x of linea.restricciones) exigeRestriccion(x, letras);
  const r = resolver(tex, { letra, restricciones: linea.restricciones }), { a, b } = r.ecuacion, l = letra1(r.letra);
  const estado: readonly NotaTarjeta[] = r.estado === "soluciones" || r.estado === "conjunto" ? [] : r.estado === "ninguna" && r.descartadas.some((d) => d.motivo === "fuera") ? ["ningunaPedida"] : r.estado === "todas" && !r.condiciones.length && !linea.restricciones.length ? ["todosLosNumeros"] : [r.estado];
  const soluciones = r.conjuntos.length ? r.conjuntos.map((c): SolucionTarjeta => ({ tex: c.tex, condiciones: c.condiciones })) : r.soluciones.map((s): SolucionTarjeta => { const n = aprox(s); return { tex: igualado(l, s.tex), condiciones: s.condiciones, ...(n ? { aprox: n } : {}) }; });
  const prueba = (d: Descartada): string | undefined => d.motivo === "noCumple" && d.izquierda !== null && d.derecha !== null ? `${d.izquierda}\\ne ${d.derecha}` : undefined;
  const descartes = r.pasos.length ? r.descartadas.flatMap((d): PasoTarjeta[] => { const p = prueba(d); return p ? [{ regla: "descartar", tex: `${igualado(l, d.tex)}:\\quad ${p}` }] : d.motivo === "noExiste" ? [{ regla: "descartar", tex: `${l}\\ne ${d.tex}` }] : []; }) : [];
  return {
    ...VACIA, clase: "ecuacion", accion: "resolver", letra: r.letra, escrita: igualdadLatex(r.ecuacion), soluciones,
    descartadas: r.descartadas.map((d) => { const p = prueba(d); return { tex: igualado(l, d.tex), motivo: d.motivo, ...(p ? { prueba: p } : {}) }; }),
    complejas: linea.restricciones.length ? [] : r.complejas.map((c) => igualado(l, c)), condiciones: sinRepetir([...linea.restricciones.map(comoLatex), ...r.condiciones]), notas: [...estado, ...r.notas.filter((n) => (r.estado !== "noSe" || n !== "puedeFaltar") && (n !== "masComplejas" || !linea.restricciones.length))], ventana: intervalo(r),
    pasos: [...r.pasos.map((p): PasoTarjeta => ({ regla: p.regla, tex: pasoLatex(p) })), ...descartes], otras: r.estado === "todas" && linea.restricciones.length === 0 ? ["demostrar"] : [],
    letras: letras.map((nombre) => ({ nombre, tex: letra1(nombre) })),
    copia: soluciones.length ? soluciones.map((s) => s.tex).join(",\\quad ") : igualdadLatex(r.ecuacion), dibujo: r.estado === "vacia" ? null : dibujoDe(a, b),
  };
}

function deIdentidad(tex: string): Tarjeta {
  const [izquierda, derecha] = tex.split("="), r = comprobarIdentidad(izquierda, derecha), escrita = igualdadLatex(r);
  return {
    ...VACIA, clase: "ecuacion", accion: "demostrar", letra: null, escrita, condiciones: r.condiciones,
    notas: [r.estado, ...(r.dominiosDistintos ? ["dominiosDistintos" as const] : [])],
    ejemplo: r.ejemplo && { valores: r.ejemplo.valores, prueba: `${r.ejemplo.izquierda}\\ne ${r.ejemplo.derecha}` },
    pasos: r.estado === "demostrada" ? r.pasos.map(paso) : [], otras: ["resolver"], copia: escrita, dibujo: r.estado === "vacia" ? null : dibujoDe(r.a, r.b),
  };
}

const DESIGUALDAD = /[<>≤≥≠]|\\(?:leq?|geq?|lt|gt|neq?)(?![a-zA-Z])/;
/** Lee y calcula una línea del bloque. No lanza: lo que no se entiende es una respuesta más. */
export function calcularLinea(texto: string): Calculada {
  const linea = leerLinea(texto);
  if (esFalla(linea)) return { falla: linea };
  const iguales = linea.tex.split("=").length - 1, { accion } = linea;
  if (DESIGUALDAD.test(linea.tex)) return { falla: { tipo: "desigualdad" } };
  if (iguales > 1) return { falla: { tipo: "variasIgualdades" } };
  if (iguales === 0 && accion === "demostrar") return { falla: { tipo: "pideIgualdad" } };
  if (iguales === 1 && accion !== null && accion in CAMBIOS) return { falla: { tipo: "pideExpresion" } };
  const ecuacion = iguales === 1 || accion === "resolver";
  if (linea.restricciones.length && (!ecuacion || accion === "demostrar")) return { falla: { tipo: "restriccion", palabra: linea.restricciones[0] } };
  try {
    if (accion === "demostrar") return { tarjeta: deIdentidad(linea.tex) };
    return { tarjeta: ecuacion ? deEcuacion(linea, iguales ? linea.tex : `${linea.tex}=0`) : deExpresion(linea, (accion ?? "simplificar")) };
  } catch (e) {
    if (e instanceof SinLetra) return { falla: { tipo: "letra", palabra: e.message } };
    if (e instanceof MalaRestriccion) return { falla: { tipo: "restriccion", palabra: e.message } };
    if (!(e instanceof NoLegible)) throw e;
    return { falla: { tipo: "ilegible" } };
  }
}

/** Si la acción es la que LMath elige solo, la línea no lleva palabra clave. */
export function esImplicita(t: Tarjeta, accion: Accion, letra: string | null): boolean {
  return t.clase === "expresion" ? accion === "simplificar" : accion === "resolver" && (letra === null || letra === t.letras[0]?.nombre);
}
