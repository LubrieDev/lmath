import type { Expresion } from "../nucleo/expresion";
import type { Algebraico } from "../numeros/algebraico";
import type { Polinomio } from "../../math/polinomio";
import { UNO } from "../../math/racional";
import type { PuntoLimiteRacional } from "./limiteRacional";
import type { PolinomiosExactos } from "../transformar/exactos/polinomios";
import { conRecursos, extraerFraccion, type FraccionExacta, type ResultadoExacto } from "../transformar/exactos/proveedores";
import { verificarProveedorExacto } from "../transformar/exactos/verificar";
import { FalloProveedor, type OpcionesExactas } from "../transformar/exactos/recursos";

export interface PeticionConvergenciaRacional {
  readonly expresion: Expresion;
  readonly variable: string;
  readonly inferior: PuntoLimiteRacional;
  readonly superior: PuntoLimiteRacional;
}
export interface ConvergenciaRacional {
  readonly convencion: "impropia-ordinaria-sin-valor-principal";
  readonly tipo: "propia" | "impropia-convergente" | "divergente";
  readonly absoluta: boolean;
  readonly orientacion: -1 | 0 | 1;
  readonly inferior: PuntoLimiteRacional;
  readonly superior: PuntoLimiteRacional;
  readonly fraccion: FraccionExacta;
  readonly polinomioPolos: Polinomio;
  readonly polinomioRemovibles: Polinomio;
  /** Todas las raíces reales globales, no solo las observadas en el intervalo. */
  readonly polos: readonly Algebraico[];
  readonly removibles: readonly Algebraico[];
  readonly polosEnIntervalo: readonly number[];
  readonly removiblesEnIntervalo: readonly number[];
  /** null para la función cero; en otro caso deg(D)-deg(N). */
  readonly ordenDecaimiento: number | null;
}
function validarPunto(a: PuntoLimiteRacional, p: PolinomiosExactos): void {
  if (a.tipo === "finito") p.r.entrada(a.valor);
  else if (a.tipo !== "infinito" || a.signo !== -1 && a.signo !== 1)
    throw new FalloProveedor("entrada-invalida", "extremo racional o infinito con signo");
}
function comparar(a: PuntoLimiteRacional, b: PuntoLimiteRacional, p: PolinomiosExactos): number {
  if (a.tipo === "infinito") return b.tipo === "infinito" ? a.signo - b.signo : a.signo;
  return b.tipo === "infinito" ? -b.signo : p.r.comparar(a.valor, b.valor);
}
function preparar(s: PeticionConvergenciaRacional, p: PolinomiosExactos) {
  validarPunto(s.inferior, p); validarPunto(s.superior, p);
  const orden = comparar(s.inferior, s.superior, p);
  const orientacion: ConvergenciaRacional["orientacion"] = orden < 0 ? 1 : orden > 0 ? -1 : 0;
  if (!orientacion && s.inferior.tipo === "infinito") throw new FalloProveedor("entrada-invalida", "intervalo degenerado en infinito");
  const f = extraerFraccion(s.expresion, s.variable, p);
  if (f.exclusiones.some(a => !a.length)) throw new FalloProveedor("entrada-invalida", "dominio vacío");
  if (!orientacion && s.inferior.tipo === "finito") {
    const punto = s.inferior.valor;
    if (f.exclusiones.some(a => !p.evaluar(a, punto).n))
      throw new FalloProveedor("entrada-invalida", "intervalo degenerado fuera del dominio original");
  }
  const polos = p.libre(f.denominador);
  let agujeros: Polinomio = [UNO];
  for (const a of f.exclusiones) {
    const libre = p.libre(a);
    agujeros = p.producto(agujeros, p.exacta(libre, p.mcd(agujeros, libre)));
  }
  const removibles = p.exacta(agujeros, p.mcd(agujeros, polos));
  const [a, b] = orientacion < 0 ? [s.superior, s.inferior] : [s.inferior, s.superior];
  return { f, polos, removibles, orientacion, a, b };
}
/** Compara una raíz en (a,b] con un racional; no refina ni aproxima la raíz. */
function compararRaiz(r: Algebraico, q: PuntoLimiteRacional, p: PolinomiosExactos): number {
  if (q.tipo === "infinito") return -q.signo;
  if (p.r.comparar(q.valor, r.a) <= 0) return 1;
  if (p.r.comparar(q.valor, r.b) > 0) return -1;
  if (!p.evaluar(r.polinomio, q.valor).n) return 0;
  const cadena = p.sturm(r.polinomio);
  return p.variaciones(cadena, r.a) - p.variaciones(cadena, q.valor) ? -1 : 1;
}
function dentro(raices: readonly Algebraico[], a: PuntoLimiteRacional, b: PuntoLimiteRacional, p: PolinomiosExactos): number[] {
  p.r.reservar(raices.length);
  const indices: number[] = [];
  for (let i = 0; i < raices.length; i++) {
    p.r.paso();
    if (compararRaiz(raices[i], a, p) >= 0 && compararRaiz(raices[i], b, p) <= 0) indices.push(i);
  }
  return indices;
}
function clasificar(f: FraccionExacta, a: PuntoLimiteRacional, b: PuntoLimiteRacional, polos: readonly number[], removibles: readonly number[]) {
  const ordenDecaimiento = f.numerador.length ? f.denominador.length - f.numerador.length : null;
  const cola = a.tipo === "infinito" || b.tipo === "infinito";
  const divergente = polos.length > 0 || cola && ordenDecaimiento !== null && ordenDecaimiento <= 1;
  const tipo: ConvergenciaRacional["tipo"] = divergente ? "divergente" : cola || removibles.length ? "impropia-convergente" : "propia";
  return { tipo, absoluta: !divergente, ordenDecaimiento };
}
/** Para una función racional reducida, todo polo real es no integrable. En el
 * infinito el criterio es deg(D)-deg(N)>1. Los huecos originales se conservan
 * como singularidades removibles, incluso en 0/g y en potencias cero. */
export function convergenciaRacional(s: PeticionConvergenciaRacional, opciones: OpcionesExactas = {}): ResultadoExacto<ConvergenciaRacional> {
  return conRecursos(opciones, p => {
    const t = preparar(s, p), polos = p.raices(t.polos), removibles = p.raices(t.removibles);
    const polosEnIntervalo = dentro(polos, t.a, t.b, p), removiblesEnIntervalo = dentro(removibles, t.a, t.b, p);
    return { convencion: "impropia-ordinaria-sin-valor-principal", ...clasificar(t.f, t.a, t.b, polosEnIntervalo, removiblesEnIntervalo),
      orientacion: t.orientacion, inferior: s.inferior, superior: s.superior, fraccion: t.f,
      polinomioPolos: t.polos, polinomioRemovibles: t.removibles, polos, removibles, polosEnIntervalo, removiblesEnIntervalo };
  });
}
/** Comprueba listas completas mediante Sturm y vuelve a enlazar dominio,
 * extremos y criterio asintótico. No llama al generador ni al aislamiento. */
export function verificarConvergenciaRacional(s: PeticionConvergenciaRacional, v: ConvergenciaRacional, opciones: OpcionesExactas = {}): boolean {
  const r = conRecursos(opciones, p => {
    const t = preparar(s, p), opt = { recursos: p.r };
    if (v.convencion !== "impropia-ordinaria-sin-valor-principal" || v.orientacion !== t.orientacion) return false;
    validarPunto(v.inferior, p); validarPunto(v.superior, p);
    if (comparar(v.inferior, s.inferior, p) || comparar(v.superior, s.superior, p)) return false;
    if (verificarProveedorExacto({ operacion: "fraccion", expresion: s.expresion, variable: s.variable },
      { operacion: "fraccion", fraccion: v.fraccion }, opt).estado !== "demostrada" ||
      !p.iguales(t.polos, p.entrada(v.polinomioPolos)) || !p.iguales(t.removibles, p.entrada(v.polinomioRemovibles))) return false;
    for (const [polinomio, raices] of [[t.polos, v.polos], [t.removibles, v.removibles]] as const) {
      if (verificarProveedorExacto({ operacion: "raices", polinomio }, { operacion: "raices", raices }, opt).estado !== "demostrada") return false;
    }
    const polos = dentro(v.polos, t.a, t.b, p), removibles = dentro(v.removibles, t.a, t.b, p);
    const indicesIguales = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((x, i) => x === b[i]);
    if (!indicesIguales(polos, v.polosEnIntervalo) || !indicesIguales(removibles, v.removiblesEnIntervalo)) return false;
    const c = clasificar(t.f, t.a, t.b, polos, removibles);
    return c.tipo === v.tipo && c.absoluta === v.absoluta && c.ordenDecaimiento === v.ordenDecaimiento;
  });
  return r.estado === "calculado" && r.valor;
}
