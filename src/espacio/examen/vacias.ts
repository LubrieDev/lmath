import { POLAR, type Cadena } from "../condiciones";
import { constanteP, coeficiente, constanteDe, esPolinomio, productoP, restaP, sumaP, type Poli } from "./algebra";
import { despejar, hechosDe } from "./dominios";
import { aproximar } from "./numero";
import { simplificarP } from "./primitivas";

type Tramo = [number, number];
const NADA = 1e-12;

const multiplicar = ([a, b]: Tramo, [c, d]: Tramo): Tramo => {
  const ps = [a * c, a * d, b * c, b * d].map((x) => Number.isNaN(x) ? 0 : x);
  return [Math.min(...ps), Math.max(...ps)];
};
const elevar = ([a, b]: Tramo, k: number): Tramo => {
  const [p, q] = [a ** k, b ** k];
  return k % 2 ? [p, q] : [a <= 0 && b >= 0 ? 0 : Math.min(p, q), Math.max(p, q)];
};
/** Lo más que puede valer `p` si cada letra se queda en su tramo. */
function maximo(p: Poli, tramos: ReadonlyMap<string, Tramo>): number {
  if (!esPolinomio(p)) return Infinity;
  return p.reduce((s, t) => {
    const c = aproximar(t.c);
    return s + t.m.reduce<Tramo>((w, { a, k }) => multiplicar(w, elevar(tramos.get(a.clave) ?? [-Infinity, Infinity], k)), [c, c])[1];
  }, 0);
}

/** Suma dos desigualdades `≥ 0` con los pesos positivos que cancelan uno de sus términos. */
function combinadas(a: Poli, b: Poli): Poli[] {
  const clave = (t: Poli[number]): string => t.m.map((f) => `${f.a.clave}^${f.k}`).sort().join("*");
  return a.flatMap((t) => {
    const u = t.m.length ? b.find((o) => clave(o) === clave(t) && aproximar(o.c) * aproximar(t.c) < 0) : undefined;
    if (!u) return [];
    const [k, l] = aproximar(t.c) > 0 ? [restaP([], [{ c: u.c, m: [] }]), constanteP(t.c)] : [constanteP(u.c), restaP([], [{ c: t.c, m: [] }])];
    return [simplificarP(sumaP(productoP(a, k), productoP(b, l)))];
  });
}

/** Demuestra que las condiciones no encierran nada, ni área ni volumen. Con `false` no se sabe. */
export function sinInterior(cadenas: readonly Cadena[]): boolean {
  const hechos = hechosDe(cadenas);
  if (!hechos) return false;
  const tramos = new Map<string, Tramo>([["r", [0, Infinity]], ["rho", [0, Infinity]], [POLAR, [0, Math.PI]]]);
  const suyos = hechos.map((h) => restaP(h.mayor, h.menor)).filter((d) => d.length > 0), letras = ["x", "y", "z", "r", "theta", "rho", POLAR];
  for (let vuelta = 0; vuelta < 4; vuelta++) for (const h of hechos) for (const v of letras) {
    const de = tramos.get(v) ?? [-Infinity, Infinity], c = despejar(h, v), d = restaP(h.mayor, h.menor);
    const cota = (p: Poli | undefined): number | null => { const k = p && (p.length ? constanteDe(p) : []); return k ? aproximar(k) : null; };
    const bajo = cota(c?.bajo), alto = cota(c?.alto);
    if (bajo !== null) de[0] = Math.max(de[0], bajo);
    if (alto !== null) de[1] = Math.min(de[1], alto);
    const a = esPolinomio(d) ? coeficiente(d, { [v]: 2 }).n : 0, resto = d.filter((t) => t.m.some((f) => f.a.clave === v));
    if (a < 0 && resto.length === 1 && resto[0].m.length === 1) {
      const M = maximo(d.filter((t) => t !== resto[0]), tramos) / -a;
      if (M <= NADA) return true;
      de[0] = Math.max(de[0], -Math.sqrt(M)); de[1] = Math.min(de[1], Math.sqrt(M));
    }
    if (de[1] - de[0] <= NADA) return true;
    tramos.set(v, de);
  }
  return [...suyos, ...suyos.flatMap((a, i) => suyos.slice(i + 1).flatMap((b) => combinadas(a, b)))].some((d) => maximo(d, tramos) <= NADA);
}
