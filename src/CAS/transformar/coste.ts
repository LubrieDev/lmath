import { type Expresion } from "../nucleo/expresion";
import { type ContextoSimbolico } from "./contrato";
import { bits, hijosEscalares } from "./estructura";
import { fichaDe } from "../registro/catalogo";

export interface ComplejidadSimbolica {
  readonly nodos: number;
  readonly profundidad: number;
  readonly bitsCoeficientes: number;
  readonly divisiones: number;
  readonly radicales: number;
  readonly funciones: number;
  readonly oportunidadesExpansion: number;
  readonly valoresNotablesPendientes: number;
}

interface RasgosVariable {
  readonly depende: boolean;
  readonly porPotencias: boolean;
  readonly expansiones: number;
  readonly productosDependientes: number;
}
/** Rasgos sintácticos para preferencia, nunca certificados de integrabilidad,
 * pertenencia polinómica o estabilidad numérica. La búsqueda inspecciona antes. */
function rasgosVariable(e: Expresion, variable: string): RasgosVariable {
  const hs = hijosEscalares(e).map(h => rasgosVariable(h, variable));
  const depende = (e.clase === "simbolo" && e.nombre === variable) || hs.some(h => h.depende);
  let porPotencias = !depende || e.clase === "simbolo";
  let expansiones = hs.reduce((n, h) => n + h.expansiones, 0);
  let productosDependientes = hs.reduce((n, h) => n + h.productosDependientes, 0);
  if (e.clase === "suma" || e.clase === "producto") {
    porPotencias = hs.every(h => h.porPotencias);
    if (e.clase === "producto") {
      productosDependientes += Math.max(0, hs.filter(h => h.depende).length - 1);
      expansiones += e.factores.filter((f, i) => f.clase === "suma" && hs[i].depende).length;
    }
  } else if (e.clase === "potencia" && e.exponente.clase === "literal" && e.exponente.numero.clase === "racional") {
    const k = e.exponente.numero.valor;
    porPotencias = !depende || (hs[0].porPotencias && k.d === 1n && k.n > 0n);
    if (hs[0].depende && e.base.clase === "suma" && k.d === 1n && k.n > 1n) expansiones++;
  }
  return { depende, porPotencias, expansiones, productosDependientes };
}
export type PuntuacionSimbolica = readonly [adecuacion: number, estructura: number, aritmetica: number];

/** Interna: sobre árboles admitidos por el presupuesto. No imprime ni evalúa. */
export function medirComplejidad(e: Expresion): ComplejidadSimbolica {
  let nodos = 0, profundidad = 0, bitsCoeficientes = 0, divisiones = 0, radicales = 0, funciones = 0, oportunidadesExpansion = 0, valoresNotablesPendientes = 0;
  const pila = [{ e, nivel: 1 }];
  while (pila.length) {
    const { e: n, nivel } = pila.pop()!;
    nodos++; profundidad = Math.max(profundidad, nivel);
    if (n.clase === "literal" && n.numero.clase === "racional") {
      bitsCoeficientes += bits(n.numero.valor.n) + bits(n.numero.valor.d);
      if (n.numero.valor.d !== 1n) divisiones++;
    }
    if (n.clase === "aplicacion") { funciones++; if (n.funcion === "sqrt") radicales++; }
    if (n.clase === "aplicacion" && n.args.length === 1 && n.args[0].clase === "literal" && n.args[0].numero.clase === "racional" &&
      n.args[0].numero.valor.n === 0n && fichaDe(n.funcion)?.valoresExactos?.has("0")) valoresNotablesPendientes++;
    if (n.clase === "aplicacion" && n.funcion === "log" && n.args[0]?.clase === "potencia" &&
      n.args[0].exponente.clase === "literal" && n.args[0].exponente.numero.clase === "racional" &&
      n.args[0].exponente.numero.valor.n === 2n && n.args[0].exponente.numero.valor.d === 1n) oportunidadesExpansion++;
    if (n.clase === "producto") oportunidadesExpansion += n.factores.filter(f => f.clase === "suma").length;
    if (n.clase === "potencia" && n.exponente.clase === "literal" && n.exponente.numero.clase === "racional") {
      if (n.exponente.numero.valor.n < 0n) divisiones++;
      if (n.base.clase === "suma" && n.exponente.numero.valor.d === 1n && n.exponente.numero.valor.n > 1n) oportunidadesExpansion++;
    }
    for (const h of hijosEscalares(n)) pila.push({ e: h, nivel: nivel + 1 });
  }
  return { nodos, profundidad, bitsCoeficientes, divisiones, radicales, funciones, oportunidadesExpansion, valoresNotablesPendientes };
}

/** Preferencias del consumidor DESPUÉS del filtro de validez. No predicen
 * integrabilidad ni convierten un coste menor en una prueba matemática. */
export function puntuar(e: Expresion, c: ContextoSimbolico): PuntuacionSimbolica {
  const m = medirComplejidad(e);
  let adecuacion = c.uso === "expandir" || c.uso === "resolver" || c.uso === "sistema" ? m.oportunidadesExpansion : 0;
  if(c.uso === "presentar" || c.uso === "evaluar") adecuacion += m.valoresNotablesPendientes;
  if (c.uso === "derivar" || c.uso === "integrar") {
    const v = rasgosVariable(e, c.variable);
    adecuacion = c.uso === "derivar" ? v.productosDependientes : v.porPotencias ? v.expansiones : 0;
  } else if (c.uso === "desigualdad" || c.uso === "factorizar") adecuacion = e.clase === "suma" ? Math.max(0, e.sumandos.length - 1) : 0;
  else if (c.uso === "limite") adecuacion = m.divisiones * 2 + m.radicales;
  return [adecuacion,
    m.nodos * 4 + m.profundidad + m.divisiones * 3 + m.radicales * 2 + m.funciones,
    m.bitsCoeficientes];
}

export function compararPuntuacion(a: PuntuacionSimbolica, b: PuntuacionSimbolica): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}
