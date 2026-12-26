import { partirComas } from "./combinacion";
import { compilar3D, normalizar3D, variablesDe } from "./compilar";
import { POLAR, sinPhi, type Cadena } from "./condiciones";
import type { Barrido, Componentes, Motivo3D } from "./contratos";
import { aCartesianas } from "./coordenadas";
import { dominioDe, entreFunciones, leerP } from "./examen/dominios";
import { sinInterior } from "./examen/vacias";
import { escribir, leerPrograma, transformar } from "./programa";

const CALCULO = /^\s*(integral|revolve)(?=[\s:(\\])\s*:?\s*(.+)$/;
export const esCalculo = (linea: string): boolean => CALCULO.test(linea);

export function reemplazar(texto: string, mapa: Readonly<Record<string, string>>): string | null {
  const p = leerPrograma(texto);
  return p && escribir(transformar(p, (q) => q.clase === "nombre" && q.nombre in mapa ? leerPrograma(mapa[q.nombre]) : null));
}

const CURVAS = ["r", "theta", "rho", POLAR];
const nombres = (textos: readonly string[]): Set<string> => new Set(textos.flatMap((t) => [...variablesDe(t) ?? ["?"]]));

/** Las tres expresiones se leen en el orden en que se recorren y no se escapan al infinito. */
function sirve({ variables, tramos, cambio }: Omit<Barrido, "calculo">): boolean {
  const limites = tramos.map((t, i) => t.map((s) => compilar3D(s, i ? variables.slice(0, i) : ["x"]))), en = cambio.map((c) => compilar3D(c, variables));
  if (limites.some((t) => t.some((f) => !f)) || en.some((f) => !f)) return false;
  // Repartidos sin simetría: así no caen justo donde la función se dispara, que casi siempre es un punto redondo.
  const K = [0.0213, 0.3137, 0.5079, 0.7741, 0.9787], L = [0.0177, 0.2891, 0.5231, 0.7487, 0.9713];
  return K.every((i) => L.every((j) => K.every((k) => {
    const v: [number, number, number] = [0, 0, 0];
    [i, j, k].forEach((s, e) => { const [a, b] = limites[e].map((f) => f!(...v)); v[e] = a + (b - a) * s; });
    return en.every((f) => Number.isFinite(f!(...v)));
  })));
}

function leerIntegral(texto: string, escritas: readonly Cadena[]): Barrido | Motivo3D | null {
  const integrando = sinPhi(normalizar3D(texto)), suyos = nombres([integrando]), lados = nombres(escritas.flatMap((c) => c.lados.filter((l) => !/^[+-]?Infinity$/.test(l))));
  if (suyos.has("?") || ![...suyos].every((n) => ["x", "y", "z", ...CURVAS].includes(n))) return null;
  const dimension = ["z", "rho", POLAR].some((v) => lados.has(v)) ? 3 : 2;
  const d = dominioDe(escritas, dimension);
  if (!d) return sinInterior(escritas) ? "vacia" : "limites";
  const curvas = CURVAS.some((v) => lados.has(v)), base = !curvas && CURVAS.some((v) => suyos.has(v)) ? aCartesianas(integrando) : integrando;
  const mapa = Object.fromEntries([...["x", "y", "z"].slice(0, dimension).map((v, i) => [v, `(${d.cambio[i]})`]), ...(d.sistema === "esfericas" ? [["r", `(rho*sin(${POLAR}))`]] : [])]) as Record<string, string>;
  const cambiado = base && reemplazar(base, mapa);
  if (!cambiado || ![...nombres([cambiado])].every((v) => d.variables.includes(v))) return null;
  const forma = {
    clase: "barrido" as const,
    variables: (dimension === 2 ? [...d.variables, "z"] : d.variables) as unknown as Componentes,
    tramos: dimension === 2 ? [...d.tramos, ["0", cambiado] as const] : d.tramos,
    cambio: (dimension === 2 ? [...d.cambio, "z"] : d.cambio) as unknown as Componentes,
  };
  return sirve(forma) ? { ...forma, calculo: { clase: "integral", integrando, cambiado, jacobiano: d.jacobiano, sistema: d.sistema, condiciones: escritas, dimension, aproximado: !!d.aproximado } } : "limites";
}

const EJE = /^([xy])(?:\s*=\s*(.+))?$/, DESPEJADA = /^\s*(?:[xy]|[a-zA-Z]\s*\(\s*([xy])\s*\))\s*=\s*(.+)$/;
function leerRevolucion(texto: string, escritas: readonly Cadena[]): Barrido | Motivo3D | null {
  const [funciones, eje, mas] = texto.split(":"), giro = eje === undefined ? null : EJE.exec(eje.trim());
  if (mas !== undefined || eje !== undefined && !giro) return null;
  const partes = partirComas(funciones).map((f) => DESPEJADA.exec(f)?.[2] ?? f).map((f) => normalizar3D(f));
  if (partes.length > 2 || partes.some((f) => !f)) return null;
  const libres = nombres(partes);
  for (const c of escritas) for (const l of c.lados) if (l === "x" || l === "y") libres.add(l);
  if (libres.size !== 1 || !(libres.has("x") || libres.has("y"))) return null;
  const v = libres.has("x") ? "x" : "y", otra = v === "x" ? "y" : "x";
  // `: x` es el eje x, que es la recta y = 0.
  const recta = !giro ? { letra: otra, valor: "0" } as const : giro[2] === undefined ? { letra: giro[1] === "x" ? "y" : "x", valor: "0" } as const : { letra: giro[1] as "x" | "y", valor: normalizar3D(giro[2]) };
  const f = partes[0], g = partes[1] ?? "0", k = recta.valor, enK = compilar3D(k, ["§"])?.(0, 0, 0);
  if (enK === undefined || !Number.isFinite(enK)) return null;
  let rango: readonly [string, string] | null = null;
  if (escritas.length) {
    const [c, sobra] = escritas;
    if (sobra || c.lados.length !== 3 || c.lados[1] !== v) return null;
    rango = c.signos[0] === "le" ? [c.lados[0], c.lados[2]] : [c.lados[2], c.lados[0]];
  } else {
    const p = leerP(f), q = leerP(g);
    rango = p && q && entreFunciones(p, q, v);
  }
  const F = compilar3D(f, [v]), G = compilar3D(g, [v]), [a, b] = rango?.map((s) => compilar3D(s, ["§"])?.(0, 0, 0) ?? NaN) ?? [NaN, NaN];
  if (rango && b <= a) return "vacia";
  if (!rango || !F || !G || !(b > a) || !Number.isFinite(b - a)) return "limites";
  const porDiscos = recta.letra !== v, roce = 1e-9 * (1 + Math.abs(enK));
  const lados = porDiscos ? Array.from({ length: 201 }, (_, i) => a + (b - a) * (i + 0.5) / 201).map((x) => [F(x, 0, 0) - enK, G(x, 0, 0) - enK]) : [[a - enK, b - enK]];
  if (lados.some((d) => !d.every(Number.isFinite))) return "limites";
  // Por discos basta con que ningún corte cruce el eje: una curva que pasa de un lado a otro barre discos distintos.
  if (lados.some(([p, q]) => Math.min(p, q) < -roce && Math.max(p, q) > roce)) return "eje";
  const radio = porDiscos ? "r" : `(${v}-(${k}))`, cos = `(${k})+${radio}*cos(theta)`, sin = `${radio}*sin(theta)`;
  const forma = {
    clase: "barrido" as const,
    variables: [v, "theta", porDiscos ? "r" : otra] as const,
    tramos: [rango, ["0", "2*pi"] as const, porDiscos ? [`(${g})-(${k})`, `(${f})-(${k})`] as const : [g, f] as const],
    cambio: (recta.letra === "y" ? [porDiscos ? v : otra, cos, sin] : [cos, porDiscos ? v : otra, sin]) as unknown as Componentes,
  };
  return sirve(forma) ? { ...forma, calculo: { clase: "revolucion", funciones: [f, g], sola: partes.length === 1, variable: v, rango, eje: recta } } : "limites";
}

/** `integral f {región}` y `revolve f {tramo}`; `null` si no es ninguna de las dos o no se entiende. */
export function leerCalculo(expr: string, escritas: readonly Cadena[]): Barrido | Motivo3D | null {
  const m = CALCULO.exec(expr);
  return m && (m[1] === "integral" ? leerIntegral : leerRevolucion)(m[2], escritas);
}
