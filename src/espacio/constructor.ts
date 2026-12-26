import type { Malla, Vec3 } from "./contratos";

export class Constructor {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly uv: number[] = [];
  private readonly idx: number[] = [];
  vertice(p: Vec3, n: Vec3, u = 0, v = 0): number {
    this.pos.push(p[0], p[1], p[2]); this.nor.push(n[0], n[1], n[2]); this.uv.push(u, v);
    return this.pos.length / 3 - 1;
  }
  en(i: number): Vec3 { return [this.pos[3 * i], this.pos[3 * i + 1], this.pos[3 * i + 2]]; }
  triangulo(a: number, b: number, c: number): void { this.idx.push(a, b, c); }
  malla(): Malla {
    return {
      posiciones: new Float32Array(this.pos), normales: new Float32Array(this.nor),
      uv: new Float32Array(this.uv), indices: new Uint32Array(this.idx),
    };
  }
}

/** Derivada numérica que en el borde del dominio usa solo el lado donde hay función. */
export function pendiente(f: (t: number) => number, t: number, h: number): number {
  const antes = f(t - h), despues = f(t + h);
  if (Number.isFinite(antes) && Number.isFinite(despues)) return (despues - antes) / (2 * h);
  const aqui = f(t);
  if (Number.isFinite(despues)) return (despues - aqui) / h;
  return Number.isFinite(antes) ? (aqui - antes) / h : 0;
}
