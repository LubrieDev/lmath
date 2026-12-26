import type { MotivoTriangulo, Paso, Punto, Resuelto } from "./contratos";
import { entero, entre, leerSurdo, mas, menos, por, raiz, seguroIguales, valor, type Valor } from "./surdo";

type Tres<T> = readonly [T, T, T];
export type Resolucion =
  | { readonly ok: true; readonly vertices: Tres<Punto>; readonly resuelto: Resuelto }
  | { readonly ok: false; readonly motivo: MotivoTriangulo; readonly detalle: string };

const SENOS: Readonly<Record<number, string>> = {
  0: "0", 15: "(sqrt(6)-sqrt(2))/4", 30: "1/2", 45: "sqrt(2)/2", 60: "sqrt(3)/2", 75: "(sqrt(6)+sqrt(2))/4", 90: "1",
};
export function senoGrados(g: Valor): Valor {
  if (g.n < 0) return menos(entero(0), senoGrados(menos(entero(0), g)));
  if (g.n > 90) return senoGrados(menos(entero(180), g));
  const notable = g.x && SENOS[g.n];
  return notable ? valor(0, leerSurdo(notable)) : valor(Math.sin(g.n * Math.PI / 180));
}
export const cosenoGrados = (g: Valor): Valor => senoGrados(menos(entero(90), g));

const corto = (n: number): string => String(Number(n.toPrecision(5)));
const cuadrado = (v: Valor): Valor => por(v, v);
const grados = (cos: number): Valor => valor(Math.acos(Math.max(-1, Math.min(1, cos))) * 180 / Math.PI);

/** Un triángulo a partir de tres datos. Los lados van en el orden de su vértice opuesto; los ángulos, en grados. */
export function resolverTriangulo(
  letras: Tres<string>, ladosDados: readonly (Valor | null)[], angulosDados: readonly (Valor | null)[], segunda = false,
): Resolucion {
  const l = [...ladosDados], g = [...angulosDados], pasos: Paso[] = [];
  const fallo = (motivo: MotivoTriangulo, detalle: string): Resolucion => ({ ok: false, motivo, detalle });
  const minuscula = (k: number): string => letras[k].toLowerCase();
  const conocidos = (vs: readonly (Valor | null)[]): number[] => [0, 1, 2].filter((k) => vs[k] !== null);
  const conLado = conocidos(l), conAngulo = conocidos(g);

  for (const k of conLado) if (!(l[k]!.n > 0)) return fallo("positivo", `${minuscula(k)} = ${corto(l[k]!.n)}`);
  for (const k of conAngulo) if (!(g[k]!.n > 0 && g[k]!.n < 180)) return fallo("angulos", `${letras[k]} = ${corto(g[k]!.n)}°`);
  if (conLado.length === 0 || conLado.length + conAngulo.length !== 3) return fallo("datos", "");

  const porCosenos = (k: number): void => {
    const [i, j] = [(k + 1) % 3, (k + 2) % 3];
    g[k] = grados((l[i]!.n ** 2 + l[j]!.n ** 2 - l[k]!.n ** 2) / (2 * l[i]!.n * l[j]!.n));
    pasos.push({ regla: "cosenosAngulo", k, desde: k });
  };
  const porSuma = (k: number): void => {
    g[k] = menos(entero(180), mas(g[(k + 1) % 3]!, g[(k + 2) % 3]!));
    pasos.push({ regla: "suma", k, desde: k });
  };
  const porSenos = (k: number, desde: number): void => {
    l[k] = seguroIguales(g[k]!, g[desde]!) ? l[desde] : entre(por(l[desde]!, senoGrados(g[k]!)), senoGrados(g[desde]!));
    pasos.push({ regla: "senosLado", k, desde });
  };
  let dos = false;

  if (conLado.length === 3) {
    const k = [0, 1, 2].reduce((m, i) => l[i]!.n > l[m]!.n ? i : m, 0), [i, j] = [0, 1, 2].filter((x) => x !== k);
    const suma = l[i]!.n + l[j]!.n;
    if (suma <= l[k]!.n * (1 + 1e-12))
      return fallo("desigualdad", `${corto(l[i]!.n)} + ${corto(l[j]!.n)} ${suma < l[k]!.n * (1 - 1e-12) ? "<" : "="} ${corto(l[k]!.n)}`);
    porCosenos(0); porCosenos(1); porSuma(2);
  } else if (conLado.length === 1) {
    const falta = [0, 1, 2].find((k) => g[k] === null)!, [i, j] = conAngulo;
    if (g[i]!.n + g[j]!.n >= 180) return fallo("angulos", `${letras[i]} + ${letras[j]} = ${corto(g[i]!.n + g[j]!.n)}°`);
    porSuma(falta);
    for (const k of [0, 1, 2]) if (l[k] === null) porSenos(k, conLado[0]);
  } else {
    const falta = [0, 1, 2].find((k) => l[k] === null)!, k = conAngulo[0], [i, j] = conLado;
    if (k === falta) {
      const comun = seguroIguales(l[i]!, l[j]!) && g[k]!.x !== null && g[k]!.n === 60 ? l[i] : null;
      l[k] = comun ?? raiz(menos(mas(cuadrado(l[i]!), cuadrado(l[j]!)), por(por(entero(2), por(l[i]!, l[j]!)), cosenoGrados(g[k]!))));
      pasos.push({ regla: "cosenosLado", k, desde: k });
      if (seguroIguales(l[i]!, l[j]!)) g[i] = g[j] = entre(menos(entero(180), g[k]!), entero(2));
      if (g[i] === null) porCosenos(i);
      porSuma(j);
    } else {
      // El ángulo está enfrente de uno de los lados dados: el otro puede caer a los dos lados de la altura.
      const a = l[k]!, m = k === i ? j : i, b = l[m]!, h = por(b, senoGrados(g[k]!)), base = por(b, cosenoGrados(g[k]!));
      const d = menos(cuadrado(a), cuadrado(h)), nulo = Math.abs(d.n) <= 1e-12 * a.n ** 2;
      if (g[k]!.n >= 90 ? a.n <= b.n : d.n < 0 && !nulo)
        return fallo("corto", g[k]!.n >= 90 ? `${minuscula(k)} = ${corto(a.n)} ≤ ${minuscula(m)} = ${corto(b.n)}`
          : `${minuscula(k)} = ${corto(a.n)} < ${minuscula(m)} · sin ${letras[k]} = ${corto(h.n)}`);
      const r = nulo ? entero(0) : raiz(d);
      dos = !nulo && g[k]!.n < 90 && a.n < b.n && !seguroIguales(a, b);
      l[falta] = dos && segunda ? menos(base, r) : mas(base, r);
      const opuesto = grados((a.n ** 2 + l[falta]!.n ** 2 - b.n ** 2) / (2 * a.n * l[falta]!.n));
      g[m] = seguroIguales(a, b) ? g[k] : nulo ? entero(90) : opuesto;
      pasos.push({ regla: "senosAngulo", k: m, desde: k });
      porSuma(falta);
      pasos.push({ regla: "senosLado", k: falta, desde: k });
    }
  }

  const [a, b, c] = l as Valor[], [A, B, C] = g as Valor[];
  const cero = entero(0), exacto = (v: Valor): boolean => senoGrados(v).x !== null;
  const x = exacto(B) ? por(c, cosenoGrados(B)) : exacto(C) ? menos(a, por(b, cosenoGrados(C)))
    : entre(menos(mas(cuadrado(a), cuadrado(c)), cuadrado(b)), por(entero(2), a));
  const y = exacto(B) ? por(c, senoGrados(B)) : exacto(C) ? por(b, senoGrados(C))
    : exacto(A) ? entre(por(por(b, c), senoGrados(A)), a) : raiz(menos(cuadrado(c), cuadrado(x)));
  return {
    ok: true, vertices: [{ x, y }, { x: cero, y: cero }, { x: a, y: cero }],
    resuelto: { lados: [a, b, c], angulos: [A, B, C], pasos, dos },
  };
}
