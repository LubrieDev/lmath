type Funcion2 = (a: number, b: number) => number;

const N = 80;
/** Por debajo de esta parte del semilado una figura con un solo punto notable quedaría sin contexto. */
const MINIMO = 0.6;
const HOLGURA = 1.5, HOLGURA_CORTE = 1.25;
/** Cuánto se deja subir y bajar a la figura más allá de sus puntos notables, en veces lo que distan. */
const AIRE_ALTURA = 1.5;
/** La rejilla no pasa por el origen ni por enteros: ahí suelen estar los polos y los empates exactos. */
const DESFASE = 0.37;
const ANILLO = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]] as const;

/** Con más vueltas del centro al borde las ondas se amontonan y no se distingue ninguna. */
const MAX_ONDAS = 4;

function hastaDondeSeLee(f: Funcion2, lado: number): number {
  const MUESTRAS = 600, apartado = 0.013 * lado;
  const alcance = (g: (t: number) => number): number => {
    let previo = g(0), signo = 0, vueltas = 0;
    for (let k = 1; k <= MUESTRAS; k++) {
      const v = g(lado * k / MUESTRAS), s = Math.sign(v - previo);
      if (Number.isFinite(v) && Number.isFinite(previo) && Math.abs(v - previo) > 1e-9 * (1 + Math.abs(v))) {
        if (signo && s !== signo && ++vueltas > MAX_ONDAS) return lado * k / MUESTRAS;
        signo = s;
      }
      previo = v;
    }
    return lado;
  };
  return Math.min(...[1, -1].flatMap((s) => [alcance((t) => f(s * t, apartado)), alcance((t) => f(apartado, s * t))]));
}

export interface Interes {
  readonly semilado: number;
  readonly alturas: readonly [number, number] | null;
}

/**
 * Qué parte del cuadrado `[-lado, lado]²` merece verse: la que rodea cimas, valles, sillas, polos y
 * cortes cerrados con el suelo. `null` si no hay ninguno, como en un plano inclinado.
 */
export function zonaDeInteres(f: Funcion2, lado: number): Interes | null {
  const en = (i: number): number => lado * (2 * (i + DESFASE) / N - 1);
  const v = new Float64Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) v[i + N * j] = f(en(i), en(j));
  let hay = false, radio = 0, corte = 0, corteCerrado = true, bajo = Infinity, alto = -Infinity;
  for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
    const c = v[i + N * j], signos: number[] = [], llanos: (readonly [number, number])[] = [];
    if (!Number.isFinite(c)) continue;
    let completo = true;
    for (const [di, dj] of ANILLO) {
      const w = v[i + di + N * (j + dj)], s = w - c;
      if (!Number.isFinite(w)) { completo = false; break; }
      if (Math.abs(s) <= 1e-12 * (1 + Math.abs(c))) llanos.push([di, dj]); else signos.push(Math.sign(s));
      if ((w > 0) !== (c > 0)) {
        corte = Math.max(corte, Math.abs(en(i)), Math.abs(en(j)));
        if (i < 2 || j < 2 || i > N - 3 || j > N - 3) corteCerrado = false;
      }
    }
    if (!completo || signos.length === 0) continue;
    if (llanos.length && !(llanos.length === 2 && llanos[0][0] === -llanos[1][0] && llanos[0][1] === -llanos[1][1])) continue;
    const cambios = signos.filter((s, q) => s !== signos[(q + 1) % signos.length]).length;
    if (cambios !== 0 && cambios < 4) continue;
    hay = true;
    bajo = Math.min(bajo, c); alto = Math.max(alto, c);
    // Una cresta recta atraviesa la vista entera: solo importa a qué distancia pasa del centro.
    radio = Math.max(radio, llanos.length
      ? Math.abs(en(i) * llanos[0][1] - en(j) * llanos[0][0]) / Math.hypot(...llanos[0])
      : Math.max(Math.abs(en(i)), Math.abs(en(j))));
  }
  if (!hay) return null;
  const pedido = Math.max(HOLGURA * radio, corteCerrado ? HOLGURA_CORTE * corte : 0);
  const paso = lado / 10, semilado = Math.min(lado, Math.max(MINIMO * lado, Math.round(pedido / paso) * paso));
  const aire = AIRE_ALTURA * (alto - bajo);
  return { semilado: Math.min(semilado, hastaDondeSeLee(f, lado)), alturas: aire > 1e-3 * (1 + Math.abs(alto)) ? [bajo - aire, alto + aire] : null };
}
