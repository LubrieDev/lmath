import type { Vec3 } from "./contratos";
import { cruz, escalar, norma, punto, restar, sumar, unitario } from "./vectores";

const APERTURA = 30 * Math.PI / 180;
const CERCA = 0.05;
/** A cuántos radianes de una vista fija deja de apurarse el encuadre. */
const ALCANCE_VISTA = 0.55;
const RADIO_MAXIMO = 14;

export interface Orientacion { readonly acimut: number; readonly elevacion: number }
export const VISTA_INICIAL: Orientacion = { acimut: 0.56, elevacion: 0.42 };
const TOPE = Math.PI / 2;
/** Desde arriba, de frente y de lado; en planta la `x` queda hacia la derecha. */
export const VISTAS: readonly Orientacion[] = [
  VISTA_INICIAL,
  { acimut: -Math.PI / 2, elevacion: TOPE },
  { acimut: -Math.PI / 2, elevacion: 0 },
  { acimut: 0, elevacion: 0 },
];

/** Píxeles que la figura deja libres en cada lado: ahí van los números de los ejes y los botones. */
export interface Margenes { readonly izquierda: number; readonly derecha: number; readonly arriba: number; readonly abajo: number }
const SIN_MARGENES: Margenes = { izquierda: 8, derecha: 8, arriba: 8, abajo: 8 };

type Visto = readonly [number, number, number];
interface Encuadre { readonly distancia: number; readonly dx: number; readonly dy: number }

/** Cámara orbital con la `z` hacia arriba, sobre el espacio normalizado del bloque. */
export class Camara3D {
  acimut = VISTA_INICIAL.acimut;
  elevacion = VISTA_INICIAL.elevacion;
  zoom = 1;
  centro: Vec3 = [0, 0, 0];
  private ancho = 1;
  private alto = 1;
  private margenes = SIN_MARGENES;
  private mitad: Vec3 = [1, 1, 1];
  private clave = "";
  private guardado: Encuadre = { distancia: 1, dx: 0, dy: 0 };

  medidas(ancho: number, alto: number, margenes = SIN_MARGENES): void { this.ancho = ancho; this.alto = alto; this.margenes = margenes; }
  encajar(mitad: Vec3): void { this.mitad = mitad; }

  private encuadrar(vistos: readonly Visto[]): Encuadre {
    const { izquierda, derecha, arriba, abajo } = this.margenes, k = this.focal * this.alto / 2;
    const w = Math.max(40, this.ancho - izquierda - derecha), h = Math.max(40, this.alto - arriba - abajo);
    const medir = (d: number): [number, number, number, number] => {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const [x, y, f] of vistos) {
        const px = k * x / (d + f), py = k * y / (d + f);
        x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
      }
      return [x0, x1, y0, y1];
    };
    let cerca = Math.max(...vistos.map(([, , f]) => -f)) + CERCA, lejos = 400;
    for (let i = 0; i < 40; i++) {
      const d = (cerca + lejos) / 2, [x0, x1, y0, y1] = medir(d);
      if (x1 - x0 > w || y1 - y0 > h) cerca = d; else lejos = d;
    }
    const [x0, x1, y0, y1] = medir(lejos);
    return { distancia: lejos, dx: izquierda + w / 2 - this.ancho / 2 - (x0 + x1) / 2, dy: arriba + h / 2 - this.alto / 2 + (y0 + y1) / 2 };
  }

  /**
   * Encaja el cilindro que barre la caja al girar, así que dar vueltas no cambia el tamaño. Cerca de
   * una vista fija se apura hasta la caja misma, que en planta ocupa bastante menos que su cilindro.
   */
  private get encuadre(): Encuadre {
    const { acimut, elevacion, mitad, margenes: g } = this;
    const clave = [acimut, elevacion, this.ancho, this.alto, ...mitad, g.izquierda, g.derecha, g.arriba, g.abajo].join();
    if (clave === this.clave) return this.guardado;
    const rho = Math.hypot(mitad[0], mitad[1]), s = Math.sin(elevacion), c = Math.cos(elevacion);
    const visto = (lado: number, fondo: number, z: number): Visto => [lado, s * fondo + c * z, c * fondo - s * z];
    const cilindro = Array.from({ length: 96 }, (_, i): Visto => {
      const a = 2 * Math.PI * (i >> 1) / 48;
      return visto(rho * Math.sin(a), rho * Math.cos(a), i & 1 ? mitad[2] : -mitad[2]);
    });
    const amplio = this.encuadrar(cilindro);
    const lejania = Math.min(...VISTAS.map((v) => Math.hypot(
      Math.atan2(Math.sin(acimut - v.acimut), Math.cos(acimut - v.acimut)), elevacion - v.elevacion)));
    const u = Math.max(0, 1 - lejania / ALCANCE_VISTA), peso = u * u * (3 - 2 * u);
    let encuadre = amplio;
    if (peso > 0) {
      const sa = Math.sin(acimut), ca = Math.cos(acimut);
      const justo = this.encuadrar(Array.from({ length: 8 }, (_, i): Visto => {
        const x = i & 1 ? mitad[0] : -mitad[0], y = i & 2 ? mitad[1] : -mitad[1];
        return visto(ca * y - sa * x, -ca * x - sa * y, i & 4 ? mitad[2] : -mitad[2]);
      }));
      const mezclar = (a: number, b: number): number => a + (b - a) * peso;
      encuadre = { distancia: mezclar(amplio.distancia, justo.distancia), dx: mezclar(amplio.dx, justo.dx), dy: mezclar(amplio.dy, justo.dy) };
    }
    this.clave = clave;
    return this.guardado = encuadre;
  }

  get adelante(): Vec3 {
    const c = Math.cos(this.elevacion);
    return [-c * Math.cos(this.acimut), -c * Math.sin(this.acimut), -Math.sin(this.elevacion)];
  }
  get derecha(): Vec3 { return [-Math.sin(this.acimut), Math.cos(this.acimut), 0]; }
  get arriba(): Vec3 { return cruz(this.derecha, this.adelante); }
  get distancia(): number { return this.encuadre.distancia / this.zoom; }
  get ojo(): Vec3 { return sumar(this.centro, escalar(this.adelante, -this.distancia)); }
  private get focal(): number { return 1 / Math.tan(APERTURA / 2); }

  girar(dx: number, dy: number): void {
    this.acimut -= dx * 0.009;
    this.elevacion = Math.max(-TOPE, Math.min(TOPE, this.elevacion + dy * 0.009));
  }
  acercar(factor: number): void { this.zoom = Math.max(0.3, Math.min(12, this.zoom * factor)); }
  desplazar(dx: number, dy: number): void {
    const k = 2 * this.distancia / (this.focal * this.alto);
    const c = sumar(this.centro, sumar(escalar(this.derecha, -dx * k), escalar(this.arriba, dy * k)));
    const n = norma(c);
    this.centro = n > 3 ? escalar(c, 3 / n) : c;
  }

  /** Matriz de proyección por columnas, para WebGL. */
  matriz(): Float32Array {
    const r = this.derecha, u = this.arriba, f = this.adelante, o = this.ojo;
    const lejos = this.distancia + RADIO_MAXIMO, a = this.focal * this.alto / this.ancho, b = this.focal;
    const c = (lejos + CERCA) / (lejos - CERCA), d = -2 * lejos * CERCA / (lejos - CERCA);
    const m = new Float32Array(16);
    for (let i = 0; i < 3; i++) { m[4 * i] = a * r[i]; m[4 * i + 1] = b * u[i]; m[4 * i + 2] = c * f[i]; m[4 * i + 3] = f[i]; }
    m[12] = -a * punto(r, o); m[13] = -b * punto(u, o); m[14] = -c * punto(f, o) + d; m[15] = -punto(f, o);
    const { dx, dy } = this.encuadre;
    for (let i = 0; i < 4; i++) { m[4 * i] += 2 * dx / this.ancho * m[4 * i + 3]; m[4 * i + 1] -= 2 * dy / this.alto * m[4 * i + 3]; }
    return m;
  }

  /** Píxeles CSS de un punto, o `null` si queda detrás del ojo. */
  proyectar(p: Vec3): [number, number] | null {
    const d = restar(p, this.ojo), w = punto(d, this.adelante);
    if (w < CERCA) return null;
    const k = this.focal * this.alto / 2 / w, { dx, dy } = this.encuadre;
    return [this.ancho / 2 + dx + k * punto(d, this.derecha), this.alto / 2 + dy - k * punto(d, this.arriba)];
  }

  rayo(px: number, py: number): { origen: Vec3; dir: Vec3 } {
    const k = 2 / (this.focal * this.alto), { dx, dy } = this.encuadre;
    const lado = sumar(escalar(this.derecha, (px - dx - this.ancho / 2) * k), escalar(this.arriba, (this.alto / 2 + dy - py) * k));
    return { origen: this.ojo, dir: unitario(sumar(this.adelante, lado)) };
  }
}
