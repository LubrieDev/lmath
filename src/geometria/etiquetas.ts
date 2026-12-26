export interface Px { readonly x: number; readonly y: number }
export interface Etiqueta {
  readonly id: string;
  readonly ancho: number;
  readonly alto: number;
  /** Centros posibles, del preferido al último recurso. */
  readonly candidatos: readonly Px[];
}
export interface Obstaculos {
  readonly tramos: readonly (readonly [Px, Px])[];
  readonly circulos: readonly { readonly c: Px; readonly r: number }[];
  readonly puntos: readonly Px[];
}

const HOLGURA = 2;
const RADIO_PUNTO = 5;

/** Recorte de Liang–Barsky: cuánto del tramo cae dentro de la caja, en píxeles. */
function dentroDeCaja([a, b]: readonly [Px, Px], x0: number, y0: number, x1: number, y1: number): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  let t0 = 0, t1 = 1;
  for (const [p, q] of [[-dx, a.x - x0], [dx, x1 - a.x], [-dy, a.y - y0], [dy, y1 - a.y]]) {
    if (p === 0) { if (q < 0) return 0; continue; }
    const t = q / p;
    if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
    if (t0 >= t1) return 0;
  }
  return (t1 - t0) * Math.hypot(dx, dy);
}

/** Coloca cada etiqueta en su mejor sitio: sin pisar líneas, puntos ni las ya colocadas, y dentro del lienzo. */
export function colocarEtiquetas(
  etiquetas: readonly Etiqueta[], o: Obstaculos, lienzo: { readonly ancho: number; readonly alto: number },
  previas?: ReadonlyMap<string, number>,
): ReadonlyMap<string, Px & { readonly elegido: number }> {
  const cajas: (readonly [number, number, number, number])[] = [], sale = new Map<string, Px & { elegido: number }>();
  for (const e of etiquetas) {
    let mejor = 0, menor = Infinity;
    e.candidatos.forEach((c, i) => {
      const x0 = c.x - e.ancho / 2 - HOLGURA, x1 = c.x + e.ancho / 2 + HOLGURA, y0 = c.y - e.alto / 2 - HOLGURA, y1 = c.y + e.alto / 2 + HOLGURA;
      // Quien ya estaba en un sitio lo conserva salvo mejora clara: al arrastrar, las letras no saltan.
      let coste = i * 0.35 - (previas?.get(e.id) === i ? 3 : 0);
      for (const t of o.tramos) coste += Math.min(20, dentroDeCaja(t, x0, y0, x1, y1)) * 2;
      for (const { c: k, r } of o.circulos) {
        const cerca = Math.hypot(Math.max(x0 - k.x, 0, k.x - x1), Math.max(y0 - k.y, 0, k.y - y1));
        const lejos = Math.hypot(Math.max(Math.abs(x0 - k.x), Math.abs(x1 - k.x)), Math.max(Math.abs(y0 - k.y), Math.abs(y1 - k.y)));
        if (cerca < r && lejos > r) coste += 24;
      }
      for (const p of o.puntos) if (p.x > x0 - RADIO_PUNTO && p.x < x1 + RADIO_PUNTO && p.y > y0 - RADIO_PUNTO && p.y < y1 + RADIO_PUNTO) coste += 40;
      for (const [a, b, d, f] of cajas) coste += 1.5 * Math.max(0, Math.min(x1, d) - Math.max(x0, a)) * Math.max(0, Math.min(y1, f) - Math.max(y0, b)) ** 0.5;
      coste += 4 * (Math.max(0, -x0) + Math.max(0, x1 - lienzo.ancho) + Math.max(0, -y0) + Math.max(0, y1 - lienzo.alto));
      if (coste < menor) { menor = coste; mejor = i; }
    });
    const c = e.candidatos[mejor];
    cajas.push([c.x - e.ancho / 2, c.y - e.alto / 2, c.x + e.ancho / 2, c.y + e.alto / 2]);
    sale.set(e.id, { ...c, elegido: mejor });
  }
  return sale;
}
