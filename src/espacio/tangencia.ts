import type { Funcion3 } from "./compilar";
import type { Caja, Eje, Objeto3D, Tangente3D, Vec3 } from "./contratos";
import { situar } from "./mallas";
import { alturaDe, conNivel, nivel } from "./niveles";
import { condicionesDe, cumple } from "./recorte";
import { finito } from "./vectores";

export function gradiente(F: Funcion3, p: Vec3): Vec3 {
  const h = 1e-4 * (1 + Math.max(...p.map(Math.abs)));
  const d = (e: number): number => {
    const g = (t: number): number => { const q: [number, number, number] = [...p]; q[e] += t; return F(...q); };
    return (8 * (g(h) - g(-h)) - (g(2 * h) - g(-2 * h))) / (12 * h);
  };
  return [d(0), d(1), d(2)];
}

/** Los ceros de `g` en un tramo, también los que lo tocan sin cambiar de signo. */
export function cerosDe(g: (t: number) => number, a: number, b: number): number[] {
  const N = 600, t = (i: number): number => a + (b - a) * i / N, v = Array.from({ length: N + 1 }, (_, i) => g(t(i)));
  const escala = Math.max(...v.filter(Number.isFinite).map(Math.abs), 1e-300), ceros: number[] = [];
  const poner = (x: number): void => { if (!ceros.some((c) => Math.abs(c - x) < 1e-7 * (b - a))) ceros.push(x); };
  for (let i = 0; i <= N; i++) {
    if (v[i] === 0) { poner(t(i)); continue; }
    if (i < N && v[i] * v[i + 1] < 0) {
      let [p, q] = [t(i), t(i + 1)];
      for (let k = 0; k < 80; k++) { const m = (p + q) / 2; if (g(m) * v[i] > 0) p = m; else q = m; }
      const x = (p + q) / 2;
      if (Math.abs(g(x)) < 1e-6 * escala) poner(x);
    } else if (i > 0 && i < N && Math.abs(v[i]) <= Math.abs(v[i - 1]) && Math.abs(v[i]) <= Math.abs(v[i + 1])) {
      let [p, q] = [t(i - 1), t(i + 1)];
      for (let k = 0; k < 100; k++) { const u = p + (q - p) / 3, w = q - (q - p) / 3; if (Math.abs(g(u)) < Math.abs(g(w))) q = w; else p = u; }
      if (Math.abs(g((p + q) / 2)) < 1e-12 * escala) poner((p + q) / 2);
    }
  }
  return ceros.sort((x, y) => x - y);
}

const MAX_CONTACTOS = 4;
const cerca = (F: Funcion3, p: Vec3): boolean => {
  const v = Math.abs(F(...p)), n = Math.hypot(...gradiente(F, p));
  return v <= 1e-9 * (1 + Math.max(...p.map(Math.abs))) * Math.max(1, Number.isFinite(n) ? n : 1);
};

/** Lo que puede haberse redondeado al escribir una coordenada: con menos de dos decimales se toma tal cual. */
const redondeo = (escrito: string): number => { const m = /^[+-]?\d*\.(\d{2,})$/.exec(escrito.trim()); return m ? 0.51 * 10 ** -m[1].length : 0; };

export function bajarPorEje(F: Funcion3, p: Vec3, e: Eje, lejos: number): Vec3 | null {
  const q: [number, number, number] = [...p];
  for (let k = 0; k < 30; k++) {
    const paso = F(...q) / gradiente(F, q)[e];
    if (!Number.isFinite(paso) || Math.abs(q[e] - paso - p[e]) > lejos) return null;
    q[e] -= paso;
    if (Math.abs(paso) < 1e-14 * (1 + Math.abs(q[e]))) break;
  }
  return cerca(F, q) ? q : null;
}
/** El eje en el que más empinada es la superficie: moverse por él es lo que menos aleja del punto. */
export function ejeEmpinado(F: Funcion3, p: Vec3, admitido: (e: Eje) => boolean): Eje | null {
  const d = gradiente(F, p).map(Math.abs), ejes = ([0, 1, 2] as const).filter((e) => admitido(e) && d[e] > 0);
  return ejes.length ? ejes.reduce((a, b) => d[b] > d[a] ? b : a) : null;
}

export interface Contactos {
  readonly indice: number;
  readonly puntos: readonly Vec3[];
  /** La coordenada que se ha calculado; las otras son las escritas. */
  readonly libre: Eje | null;
}
/** La superficie que se toca y sus puntos de contacto; sin puntos, la primera que hay. */
export function contactos(objetos: readonly Objeto3D[], t: Tangente3D, caja: Caja): Contactos | null {
  const candidatas = objetos.flatMap((o, indice) => conNivel(o) ? [{ indice, o }] : []);
  if (candidatas.length === 0) return null;
  const [x, y, z] = t.en;
  for (const { indice, o } of candidatas) {
    const gs = condicionesDe(o);
    if (z !== undefined) {
      const F = nivel(o), p: Vec3 = [x, y, z];
      if (cerca(F, p)) { if (cumple(gs, p)) return { indice, puntos: [p], libre: null }; continue; }
      const libre = ejeEmpinado(F, p, (e) => redondeo(t.escrito[e]) > 0), q = libre !== null && bajarPorEje(F, p, libre, redondeo(t.escrito[libre]));
      if (q && cumple(gs, q)) return { indice, puntos: [q], libre };
      continue;
    }
    if (o.tipo === "superficie" && o.eje === 2) {
      const h = alturaDe(o)(x, y);
      if (Number.isFinite(h) && cumple(gs, [x, y, h])) return { indice, puntos: [situar(2, x, y, h)], libre: 2 };
      continue;
    }
    const F = nivel(o), [a, b] = caja[2], m = (b - a) / 2;
    // Sobre un cilindro vertical vale cualquier altura: el plano es el mismo en toda la recta.
    if ([0.13, 0.46, 0.81].every((k) => cerca(F, [x, y, a + (b - a) * k]))) return { indice, puntos: [[x, y, a <= 0 && b >= 0 ? 0 : a + m]], libre: 2 };
    const puntos = cerosDe((h) => F(x, y, h), a - m, b + m).slice(0, MAX_CONTACTOS).map((h): Vec3 => [x, y, h]).filter((p) => cumple(gs, p));
    if (puntos.length) return { indice, puntos, libre: 2 };
  }
  return { indice: candidatas[0].indice, puntos: [], libre: null };
}

export interface Tangencia { readonly en: Vec3; readonly normal: Vec3 }
export function tangencias(objetos: readonly Objeto3D[], t: Tangente3D, caja: Caja): Tangencia[] {
  const c = contactos(objetos, t, caja);
  if (!c) return [];
  const o = objetos[c.indice];
  return conNivel(o) ? c.puntos.map((en) => ({ en, normal: gradiente(nivel(o), en) })).filter(({ normal }) => finito(normal) && Math.hypot(...normal) > 1e-7) : [];
}
