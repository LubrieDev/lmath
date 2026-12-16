import { plazoSeguridad } from "../../CAS/api";
/** Adaptive numerical estimates, never interval enclosures or convergence
 * proofs. Resource failures and unattained precision remain explicit. */
export interface PresupuestoCuadratura {
  readonly evaluaciones: number;
  readonly nodos: number;
  readonly profundidad: number;
  readonly milisegundos: number;
}
export interface OpcionesCuadratura {
  readonly presupuesto?: Partial<PresupuestoCuadratura>;
  readonly toleranciaAbsoluta?: number;
  readonly toleranciaRelativa?: number;
  readonly reloj?: () => number;
  readonly cancelado?: () => boolean;
  /** Opt-in improper estimates: split isolated nonfinite observations and
   * require each side to stabilize separately, with the same resource session. */
  readonly partirSingularidades?: boolean;
  /** Internal shared session, including scans and every endpoint attempt. */
  readonly recursos?: RecursosCuadratura;
}
export interface EstadisticasCuadratura { readonly evaluaciones: number; readonly nodos: number; readonly profundidad: number }
export type EstadoFalloCuadratura = "presupuesto" | "cancelado" | "precision" | "no-soportado" | "entrada-invalida";
export interface FalloCuadraturaResultado {
  readonly tipo: "fallo";
  readonly estado: EstadoFalloCuadratura;
  readonly motivo: string;
  readonly estadisticas: EstadisticasCuadratura;
}
export interface ValorCuadratura {
  readonly tipo: "valor";
  readonly valor: number;
  readonly errorEstimado: number;
  readonly alcance: "estimacion-adaptativa";
  readonly toleranciaAbsoluta: number;
  readonly toleranciaRelativa: number;
  readonly estadisticas: EstadisticasCuadratura;
}
export type ResultadoCuadratura = ValorCuadratura | FalloCuadraturaResultado;
export const LIMITES_CUADRATURA: PresupuestoCuadratura = Object.freeze({
  evaluaciones: 500000, nodos: 200000, profundidad: 50, milisegundos: plazoSeguridad(250),
});
class Fallo extends Error {
  constructor(readonly estado: EstadoFalloCuadratura, readonly motivo: string) { super(motivo); }
}
export class RecursosCuadratura {
  readonly p: PresupuestoCuadratura;
  readonly absoluta: number;
  readonly relativa: number;
  private readonly reloj: () => number;
  private readonly inicio: number;
  private ultimo: number;
  private fallo?: Fallo;
  private evaluaciones = 0;
  private nodos = 0;
  private profundidad = 0;
  constructor(private readonly opciones: OpcionesCuadratura = {}) {
    this.p = { ...LIMITES_CUADRATURA, ...opciones.presupuesto };
    const techos: PresupuestoCuadratura = { evaluaciones: 1000000, nodos: 500000, profundidad: 64, milisegundos: 10000 };
    for (const k of Object.keys(techos) as Array<keyof PresupuestoCuadratura>)
      if (!Number.isSafeInteger(this.p[k]) || this.p[k] < 0 || this.p[k] > techos[k]) throw new Fallo("entrada-invalida", `presupuesto:${k}`);
    this.absoluta = opciones.toleranciaAbsoluta ?? 1e-11;
    this.relativa = opciones.toleranciaRelativa ?? 1e-11;
    if (!Number.isFinite(this.absoluta) || !Number.isFinite(this.relativa) || this.absoluta < 0 ||
      this.relativa < 0 || this.relativa >= 1 || this.absoluta === 0 && this.relativa === 0)
      throw new Fallo("entrada-invalida", "tolerancia");
    this.reloj = opciones.reloj ?? (() => performance.now());
    this.inicio = this.ultimo = this.reloj();
    if (!Number.isFinite(this.inicio)) this.fallar("entrada-invalida", "reloj-no-monotono");
    this.comprobar();
  }
  estadisticas(): EstadisticasCuadratura { return { evaluaciones: this.evaluaciones, nodos: this.nodos, profundidad: this.profundidad }; }
  fallar(estado: EstadoFalloCuadratura, motivo: string): never {
    this.fallo ??= new Fallo(estado, motivo); throw this.fallo;
  }
  comprobar(): void {
    if (this.fallo) throw this.fallo;
    if (this.opciones.cancelado?.()) this.fallar("cancelado", "cancelacion");
    const ahora = this.reloj();
    if (!Number.isFinite(ahora) || ahora < this.ultimo) this.fallar("entrada-invalida", "reloj-no-monotono");
    this.ultimo = ahora;
    if (ahora - this.inicio >= this.p.milisegundos) this.fallar("presupuesto", "tiempo");
  }
  evaluar(f: (x: number) => number, x: number): number {
    this.comprobar();
    if (this.evaluaciones >= this.p.evaluaciones) this.fallar("presupuesto", "evaluaciones");
    this.evaluaciones++;
    try {
      const valor = f(x);
      if (typeof valor !== "number") this.fallar("no-soportado", "oraculo-no-numerico");
      return valor;
    } catch (e) {
      if (e instanceof Fallo) throw e;
      return this.fallar("no-soportado", "oraculo");
    }
  }
  nodo(profundidad: number): void {
    this.comprobar();
    if (profundidad > this.p.profundidad) this.fallar("precision", "profundidad");
    if (this.nodos >= this.p.nodos) this.fallar("presupuesto", "nodos");
    this.nodos++; this.profundidad = Math.max(this.profundidad, profundidad);
  }
  finito(n: number): number {
    if (!Number.isFinite(n)) this.fallar("precision", "aritmetica-no-finita");
    return n;
  }
}
export function conCuadratura<T>(opciones: OpcionesCuadratura, fn: (r: RecursosCuadratura) => T): T | FalloCuadraturaResultado {
  let r: RecursosCuadratura | undefined;
  try { r = opciones.recursos ?? new RecursosCuadratura(opciones); r.comprobar(); const resultado = fn(r); r.comprobar(); return resultado; }
  catch (e) {
    if (!(e instanceof Fallo)) throw e;
    return { tipo: "fallo", estado: e.estado, motivo: e.motivo,
      estadisticas: r?.estadisticas() ?? { evaluaciones: 0, nodos: 0, profundidad: 0 } };
  }
}

interface Panel {
  readonly a: number; readonly b: number; readonly fa: number; readonly fm: number; readonly fb: number;
  readonly fl: number; readonly fr: number; readonly valor: number; readonly error: number; readonly redondeo: number; readonly profundidad: number;
}
/** Max-error heap: refine the worst estimate rather than spending the entire
 * budget in one depth-first branch. Ties use the left endpoint deterministically. */
class ColaPaneles {
  private readonly datos: Panel[] = [];
  private antes(a: Panel, b: Panel) { return a.error > b.error || a.error === b.error && a.a < b.a; }
  poner(p: Panel): void {
    let i = this.datos.length; this.datos.push(p);
    while (i) { const j = (i - 1) >> 1; if (!this.antes(p, this.datos[j])) break; this.datos[i] = this.datos[j]; i = j; }
    this.datos[i] = p;
  }
  sacar(): Panel {
    const primero = this.datos[0], ultimo = this.datos.pop()!;
    if (this.datos.length) {
      let i = 0;
      while (i * 2 + 1 < this.datos.length) {
        let j = i * 2 + 1;
        if (j + 1 < this.datos.length && this.antes(this.datos[j + 1], this.datos[j])) j++;
        if (!this.antes(this.datos[j], ultimo)) break;
        this.datos[i] = this.datos[j]; i = j;
      }
      this.datos[i] = ultimo;
    }
    return primero;
  }
}
class SumaCompensada {
  private suma = 0;
  private correccion = 0;
  agregar(x: number): void {
    const t = this.suma + x;
    this.correccion += Math.abs(this.suma) >= Math.abs(x) ? (this.suma - t) + x : (x - t) + this.suma;
    this.suma = t;
  }
  valor(): number { return this.suma + this.correccion; }
}
const medio = (a: number, b: number) => a / 2 + b / 2;
/** Normalize the weights first so finite large constants do not overflow the
 * 4*f(mid) term. The result still has ordinary binary64 rounding. */
function simpson(a: number, b: number, fa: number, fm: number, fb: number, r: RecursosCuadratura): number {
  const escala = Math.max(Math.abs(fa), Math.abs(fm), Math.abs(fb));
  if (escala === 0) return 0;
  const n = (fa / escala + 4 * (fm / escala) + fb / escala) / 6, ancho = r.finito(b - a);
  const amplitud = escala * ancho;
  return r.finito(Number.isFinite(amplitud) && amplitud !== 0 ? amplitud * n : (escala * n) * ancho);
}
function panel(a: number, b: number, fa: number, fm: number, fb: number, profundidad: number, f: (x: number) => number, r: RecursosCuadratura): Panel {
  r.nodo(profundidad);
  const m = medio(a, b), l = medio(a, m), d = medio(m, b);
  if (!(a < l && l < m && m < d && d < b)) r.fallar("precision", "resolucion-del-intervalo");
  const fl = r.evaluar(f, l), fr = r.evaluar(f, d);
  if (![fa, fm, fb, fl, fr].every(Number.isFinite)) r.fallar("no-soportado", "muestra-no-finita");
  const s = simpson(a, b, fa, fm, fb, r), izq = simpson(a, m, fa, fl, fm, r), der = simpson(m, b, fm, fr, fb, r);
  const total = r.finito(izq + der), delta = r.finito(total - s);
  const magnitud = r.finito(Math.abs(simpson(a, m, Math.abs(fa), Math.abs(fl), Math.abs(fm), r)) +
    Math.abs(simpson(m, b, Math.abs(fm), Math.abs(fr), Math.abs(fb), r)));
  const redondeo = r.finito(16 * Number.EPSILON * magnitud), error = r.finito(Math.abs(delta) / 15 + redondeo);
  return { a, b, fa, fm, fb, fl, fr, profundidad, valor: r.finito(total + delta / 15), error, redondeo };
}
export function cuadraturaAdaptativa(f: (x: number) => number, a: number, b: number, opciones: OpcionesCuadratura = {}): ResultadoCuadratura {
  return conCuadratura(opciones, r => {
    if (!Number.isFinite(a) || !Number.isFinite(b)) r.fallar("entrada-invalida", "extremos-no-finitos");
    const orientacion = a <= b ? 1 : -1, lo = Math.min(a, b), hi = Math.max(a, b);
    const valor = new SumaCompensada(), error = new SumaCompensada(), redondeo = new SumaCompensada(), cola = new ColaPaneles();
    if (lo !== hi) {
      const ancho = r.finito(hi - lo); let x = lo, fx = r.evaluar(f, x);
      // Seed independent subintervals to reduce ordinary midpoint aliasing.
      // Finite samples can never establish a rigorous error bound for all f.
      for (let i = 1; i <= 8; i++) {
        const y = i === 8 ? hi : lo + ancho * ((1 - Math.cos(i * Math.PI / 8)) / 2), fy = r.evaluar(f, y);
        const p = panel(x, y, fx, r.evaluar(f, medio(x, y)), fy, 0, f, r);
        cola.poner(p); valor.agregar(p.valor); error.agregar(p.error); redondeo.agregar(p.redondeo); x = y; fx = fy;
      }
      for (;;) {
        const v = r.finito(valor.valor()), e = Math.max(0, r.finito(error.valor()));
        const tolerancia = Math.max(r.absoluta, r.relativa * Math.abs(v));
        if (e <= tolerancia) break;
        if (redondeo.valor() > tolerancia) r.fallar("precision", "redondeo");
        const p = cola.sacar(), m = medio(p.a, p.b);
        const izq = panel(p.a, m, p.fa, p.fl, p.fm, p.profundidad + 1, f, r);
        const der = panel(m, p.b, p.fm, p.fr, p.fb, p.profundidad + 1, f, r);
        valor.agregar(-p.valor); valor.agregar(izq.valor); valor.agregar(der.valor);
        error.agregar(-p.error); error.agregar(izq.error); error.agregar(der.error);
        redondeo.agregar(-p.redondeo); redondeo.agregar(izq.redondeo); redondeo.agregar(der.redondeo);
        cola.poner(izq); cola.poner(der);
      }
    }
    return { tipo: "valor" as const, valor: orientacion * valor.valor(), errorEstimado: Math.max(0, error.valor()),
      alcance: "estimacion-adaptativa" as const, toleranciaAbsoluta: r.absoluta, toleranciaRelativa: r.relativa, estadisticas: r.estadisticas() };
  });
}
