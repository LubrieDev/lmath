import { type Racional, CERO } from "../../../math/racional";
import { plazoSeguridad } from "../../ejecucion/plazoSeguridad";

export interface PresupuestoExacto {
  readonly operaciones: number;
  readonly grado: number;
  readonly bits: number;
  /** Total acumulado de celdas reservadas, no estimación de bytes del heap. */
  readonly celdas: number;
  readonly nodos: number;
  readonly profundidad: number;
  readonly milisegundos: number;
}
export interface OpcionesExactas {
  readonly presupuesto?: Partial<PresupuestoExacto>;
  readonly cancelado?: () => boolean;
  readonly reloj?: () => number;
  /** Sesión interna compartida por cálculo y comprobación. No se transporta. */
  readonly recursos?: RecursosExactos;
}
export interface EstadisticasExactas { operaciones: number; celdas: number; bitsMaximos: number }
export const LIMITES_EXACTOS: PresupuestoExacto = /* @__PURE__ */ Object.freeze({
  operaciones: 200000, grado: 32, bits: 2048, celdas: 100000, nodos: 512,
  profundidad: 48, milisegundos: plazoSeguridad(250),
});
const TECHOS: PresupuestoExacto = /* @__PURE__ */ Object.freeze({
  operaciones: 2000000, grado: 128, bits: 8192, celdas: 2000000, nodos: 2048,
  profundidad: 64, milisegundos: 10000,
});
export class FalloProveedor extends Error {
  constructor(readonly estado: "presupuesto" | "cancelado" | "no-soportado" | "entrada-invalida", readonly motivo: string) {
    super(motivo);
  }
}
export const bits = (n: bigint): number => (n < 0n ? -n : n).toString(2).length;

export function presupuestoExactoDe(entrada: Partial<PresupuestoExacto> = {}): PresupuestoExacto {
  const p = { ...LIMITES_EXACTOS, ...entrada };
  for (const k of Object.keys(TECHOS) as Array<keyof PresupuestoExacto>) {
    const n = p[k];
    if (!Number.isSafeInteger(n) || n < 0 || n > TECHOS[k])
      throw new FalloProveedor("entrada-invalida", `presupuesto: ${k}`);
  }
  return p;
}

/** Un mismo contador atraviesa todos los algoritmos anidados. No se reinicia al
 * llamar a Euclides, Sturm o a un subárbol. Las operaciones bigint son síncronas,
 * pero sus operandos se acotan antes de multiplicar. */
export class RecursosExactos {
  readonly p: PresupuestoExacto;
  readonly estadisticas: EstadisticasExactas = { operaciones: 0, celdas: 0, bitsMaximos: 0 };
  private readonly inicio: number;
  private readonly reloj: () => number;
  private readonly raiz: RecursosExactos;
  private fallo?: FalloProveedor;
  /** Última lectura de toda la sesión, compartida incluso entre hermanos. */
  private ultimo = 0;
  constructor(private readonly opciones: OpcionesExactas = {}) {
    const padre = opciones.recursos;
    this.raiz = padre?.raiz ?? this;
    const solicitado = presupuestoExactoDe({ ...padre?.p, ...opciones.presupuesto });
    this.p = padre ? Object.fromEntries(Object.keys(solicitado).map(k =>
      [k, Math.min(solicitado[k as keyof PresupuestoExacto], padre.p[k as keyof PresupuestoExacto])])) as unknown as PresupuestoExacto : solicitado;
    if (padre && opciones.reloj && opciones.reloj !== padre.reloj)
      throw new FalloProveedor("entrada-invalida", "reloj incompatible con sesión compartida");
    this.reloj = padre?.reloj ?? opciones.reloj ?? (() => performance.now());
    this.inicio = padre?.inicio ?? this.reloj();
    if (!padre) this.ultimo = this.inicio;
    if (padre) this.estadisticas = padre.estadisticas;
    if (!Number.isFinite(this.inicio)) throw new FalloProveedor("entrada-invalida", "reloj");
    this.paso(0);
  }
  paso(n = 1): void {
    if (!Number.isSafeInteger(n) || n < 0) throw new FalloProveedor("entrada-invalida", "conteo de operaciones");
    if (this.raiz.fallo) throw this.raiz.fallo;
    if (this.cancelacionSolicitada()) this.interrumpir(new FalloProveedor("cancelado", "cancelación solicitada"));
    const ahora = this.reloj();
    if (!Number.isFinite(ahora) || ahora < this.raiz.ultimo)
      this.interrumpir(new FalloProveedor("entrada-invalida", "reloj no monótono"));
    this.raiz.ultimo = ahora;
    if (ahora - this.inicio >= this.p.milisegundos) this.limite("tiempo");
    if (this.estadisticas.operaciones + n > this.p.operaciones) this.limite("operaciones");
    this.estadisticas.operaciones += n;
  }
  private cancelacionSolicitada(): boolean {
    return !!this.opciones.cancelado?.() || !!this.opciones.recursos?.cancelacionSolicitada();
  }
  get falloSesion(): FalloProveedor | undefined { return this.raiz.fallo; }
  private interrumpir(fallo: FalloProveedor): never {
    this.raiz.fallo ??= fallo; throw this.raiz.fallo;
  }
  limite(motivo: string): never {
    this.interrumpir(new FalloProveedor("presupuesto", motivo));
  }
  comprobarBits(n: number): void {
    if (n > this.p.bits) this.limite("bits");
    this.estadisticas.bitsMaximos = Math.max(this.estadisticas.bitsMaximos, n);
  }
  reservar(n: number): void {
    if (!Number.isSafeInteger(n) || n < 0) throw new FalloProveedor("entrada-invalida", "conteo de reservas");
    this.paso();
    if (this.estadisticas.celdas + n > this.p.celdas) this.limite("celdas");
    this.estadisticas.celdas += n;
  }
  grado(n: number): void { this.paso(); if (n > this.p.grado) this.limite("grado"); }
  multiplicarEnteros(a: bigint, b: bigint): bigint {
    this.paso();
    this.comprobarBits(bits(a) + bits(b));
    return a * b;
  }
  racional(n: bigint, d = 1n): Racional {
    this.paso();
    if (d === 0n) throw new FalloProveedor("entrada-invalida", "denominador racional cero");
    this.comprobarBits(Math.max(bits(n), bits(d)));
    if (d < 0n) { n = -n; d = -d; }
    let a = n < 0n ? -n : n, b = d;
    while (b) { this.paso(); [a, b] = [b, a % b]; }
    return { n: n / a, d: d / a };
  }
  entrada(q: Racional): Racional {
    if (!q || typeof q.n !== "bigint" || typeof q.d !== "bigint" || q.d <= 0n)
      throw new FalloProveedor("entrada-invalida", "coeficiente racional inválido");
    // No convertir a texto un bigint externo enorme solo para medir sus bits.
    const techo = 1n << BigInt(this.p.bits);
    if (q.n >= techo || q.n <= -techo || q.d >= techo) this.limite("bits");
    const r = this.racional(q.n, q.d);
    if (r.n !== q.n || r.d !== q.d) throw new FalloProveedor("entrada-invalida", "coeficiente sin reducir");
    return r;
  }
  suma(a: Racional, b: Racional): Racional {
    const n = this.multiplicarEnteros(a.n, b.d), m = this.multiplicarEnteros(b.n, a.d);
    this.comprobarBits(Math.max(bits(n), bits(m)) + 1);
    return this.racional(n + m, this.multiplicarEnteros(a.d, b.d));
  }
  producto(a: Racional, b: Racional): Racional {
    return this.racional(this.multiplicarEnteros(a.n, b.n), this.multiplicarEnteros(a.d, b.d));
  }
  cociente(a: Racional, b: Racional): Racional {
    if (b.n === 0n) throw new FalloProveedor("entrada-invalida", "división racional por cero");
    return this.racional(this.multiplicarEnteros(a.n, b.d), this.multiplicarEnteros(a.d, b.n));
  }
  comparar(a: Racional, b: Racional): number {
    const n = this.multiplicarEnteros(a.n, b.d), m = this.multiplicarEnteros(b.n, a.d);
    return n < m ? -1 : n > m ? 1 : 0;
  }
  ceros(n: number): Racional[] { this.reservar(n); return new Array<Racional>(n).fill(CERO); }
}
