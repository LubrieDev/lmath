import { latex } from "../expresiones/escribir";
import { evaluar } from "../expresiones/evaluar";
import type { E } from "../expresiones/arbol";
import { conCondiciones, hallarSegundo } from "./segundo";
import { hallarPrimero, porElPunto } from "./primero";
import { equilibriosDeUna, hallarSistema, sistemaPorElPunto } from "./sistemas";
import { type Hallada, paso } from "./comun";
import type { NotaEdo, Particular, PasoEdo, VistaEdo } from "./contratos";
import { type Edo, type Grupo, ErrorEdo, autonoma, inicial, leerEdo } from "./lectura";
import { type Campo, campoDe, valorEn } from "./numerico";

const L = latex;
/** Lo exacto de un bloque ya con los parámetros puestos; `null` si no se lee. */
export function calcularEdo(source: string): VistaEdo | null {
  let d: Edo;
  try { d = leerEdo(source); } catch (x) { if (x instanceof ErrorEdo) return null; throw x; }
  const F = campoDe(d), noNulo = d.noNulo ? L(d.noNulo) : null;
  if (d.funciones.length > 1) {
    const s = hallarSistema(d), pasos: PasoEdo[] = [...s.pasos];
    const particulares = d.grupos.map((g): Particular => {
      const r = sistemaPorElPunto(s, d, g);
      if (typeof r === "string") return nada(r);
      if (!coincide(F, g, d.libre, r.es)) return nada("soloNumerica");
      const tex = d.funciones.map((l, i) => `${l}=${L(r.es[i])}`).join(",\\quad ");
      pasos.push(paso("condiciones", `${datosTex(d, g)}:\\quad ${r.tex}`), paso("solucion", tex));
      return { tex, nota: null, pendiente: null };
    });
    return { tipo: s.tipo, general: s.explicitas.map((e, i) => `${d.funciones[i]}=${L(e)}`), singulares: [], noNulo, particulares, equilibrios: s.equilibrios, valoresPropios: s.valoresPropios, pasos, notas: s.notas };
  }
  const [y] = d.funciones, q = autonoma(d) ? equilibriosDeUna(d) : { equilibrios: [], notas: [] };
  const comun = (h: Hallada, particulares: Particular[], pasos: PasoEdo[]): VistaEdo => ({
    tipo: h.tipo, general: h.explicitas.length ? h.explicitas.map((e) => `${y}=${L(e)}`) : h.implicita ? [`${L(h.implicita)}=C`] : [], singulares: h.singulares.map((e) => `${y}=${L(e)}`), noNulo,
    particulares, equilibrios: q.equilibrios, valoresPropios: [], pasos, notas: [...new Set([...h.notas, ...q.notas])],
  });
  if (d.orden === 2) {
    const h = hallarSegundo(d), pasos = [...h.pasos];
    return comun(h, d.grupos.map((g): Particular => {
      const r = conCondiciones(h, d, g.datos), desde = inicial(g);
      if (typeof r === "string") {
        const pendiente = desde || r !== "soloNumerica" ? null : pendienteDe(F, g);
        return nada(!desde && r === "soloNumerica" && pendiente === null ? "sinMetodo" : r, pendiente);
      }
      if (desde && !coincide(F, g, d.libre, [r.e])) return nada("soloNumerica");
      pasos.push(paso("condiciones", `${datosTex(d, g)}:\\quad ${r.tex}`), paso("solucion", `${y}=${L(r.e)}`));
      return { tex: `${y}=${L(r.e)}`, nota: null, pendiente: desde ? null : pendienteDe(F, g) };
    }), pasos);
  }
  const h = hallarPrimero(d), pasos = [...h.pasos];
  return comun(h, d.grupos.map((g): Particular => {
    const [k] = g.datos, r = porElPunto(h, d, k.en, k.vale, (x) => valorEn(F, { x: k.x, u: [k.v] }, x)?.[0] ?? null);
    if (typeof r === "string") return nada(r);
    const tex = r.c ? `${L(r.e)}=${L(r.c)}` : `${y}=${L(r.e)}`;
    pasos.push(paso("condiciones", datosTex(d, g)), paso("solucion", tex));
    return { tex, nota: r.c ? "implicita" : null, pendiente: null };
  }), pasos);
}
const nada = (nota: NotaEdo, pendiente: number | null = null): Particular => ({ tex: null, nota, pendiente });
export const datosTex = (d: Edo, g: Grupo): string => cadaDatoTex(d, g).join(",\\ ");
export const cadaDatoTex = (d: Edo, g: Grupo): string[] => g.datos.map((k) => `${d.funciones.length > 1 ? d.funciones[k.cual] : d.funciones[0] + "'".repeat(k.cual)}\\left(${L(k.en)}\\right)=${L(k.vale)}`);

/** Lo hallado contra el cálculo numérico, que no comparte nada con él. */
function coincide(F: Campo, g: Grupo, libre: string, es: readonly E[]): boolean {
  const desde = inicial(g)!;
  let vistos = 0;
  for (const dx of [0.31, -0.27, 0.047, -0.039]) {
    const w = valorEn(F, desde, desde.x + dx);
    if (!w) continue;
    for (const [i, e] of es.entries()) { const v = evaluar(e, { [libre]: desde.x + dx }); if (!Number.isFinite(v) || Math.abs(v - w[i]) > 1e-6 * Math.max(1, Math.abs(w[i]))) return false; }
    vistos++;
  }
  return vistos > 0;
}
/** La pendiente con que hay que salir del primer punto para llegar al segundo. Con una lineal bastan dos tiros; si no lo es, el tercero lo delata. */
function pendienteDe(F: Campo, { datos: [a, b] }: Grupo): number | null {
  const tiro = (s: number): number => valorEn(F, { x: a.x, u: [a.v, s] }, b.x)?.[0] ?? NaN, p = tiro(0), q = tiro(1), s = (b.v - p) / (q - p);
  return Number.isFinite(s) && Math.abs(tiro(s) - b.v) < 1e-6 * Math.max(1, Math.abs(b.v)) && Math.abs(s) < 1e8 ? s : null;
}
