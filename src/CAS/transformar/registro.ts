import { type Expresion } from "../nucleo/expresion";
import { iguales } from "../nucleo/igualdad";
import { type ContextoSimbolico, type PresupuestoSimbolico, type Propuesta, type Transformacion } from "./contrato";
import { enRuta, posiciones, reemplazar } from "./estructura";
import { inferir } from "./inferencias";
import { LEYES_ELEMENTALES } from "./elementales";

const base = { version: 1, riesgo: "certificada-en-fragmento" as const };
export const TRANSFORMACIONES_GENERALES: readonly Transformacion[] = /* @__PURE__ */ (() => Object.freeze([
  ...LEYES_ELEMENTALES.map(ley => ({ ...base, id: ley, ley, familia: "dominio" as const,
    patron: "identidad elemental real", condiciones: "conservar dominio y comprobar las precondiciones de la identidad",
    coste: 2, crecimiento: "neutro" as const, usos: ["presentar", "derivar", "integrar", "limite"] as const, prioridad: 1,
    coincide: (e: Expresion) => ["aplicacion", "potencia", "suma"].includes(e.clase) })),
  { ...base, id: "estructura", ley: "estructura", familia: "estructura", patron: "suma, producto o potencia entera",
    condiciones: "aritmética exacta acotada; al borrar operandos, demostrar que están definidos",
    coste: 1, crecimiento: "neutro", usos: [], prioridad: 0,
    coincide: e => e.clase === "suma" || e.clase === "producto" || e.clase === "potencia" ||
      (e.clase === "aplicacion" && e.funcion === "potenciaReal") },
  { ...base, id: "raiz-cuadrado", ley: "raiz-cuadrado", familia: "dominio", patron: "sqrt(u^2)",
    condiciones: "semántica real; conserva el dominio de u", coste: 1, crecimiento: "reduce",
    usos: ["presentar", "integrar", "derivar", "limite", "desigualdad"], prioridad: 1, coincide: e => e.clase === "aplicacion" && e.funcion === "sqrt" },
  { ...base, id: "modulo-signo", ley: "modulo-signo", familia: "dominio", patron: "abs(u)",
    condiciones: "signo de u demostrado", coste: 1, crecimiento: "reduce", usos: ["presentar", "integrar", "derivar", "limite", "desigualdad"],
    prioridad: 1, coincide: e => e.clase === "aplicacion" && e.funcion === "abs" },
  { ...base, id: "cancelar-inversos", ley: "cancelar-inversos", familia: "dominio", patron: "u*u^(-1)*resto",
    condiciones: "u definido y no nulo bajo supuestos", coste: 2, crecimiento: "reduce", usos: [], prioridad: 2,
    coincide: e => e.clase === "producto" },
  { ...base, id: "factor-comun", ley: "factor-comun", familia: "algebra", patron: "u*v+u*w+...",
    condiciones: "escalares conmutativos; conserva subexpresiones parciales", coste: 3, crecimiento: "reduce",
    usos: ["factorizar", "presentar", "derivar", "desigualdad"], inversa: "distributiva", prioridad: 3, coincide: e => e.clase === "suma" },
  { ...base, id: "distributiva", ley: "distributiva", familia: "algebra", patron: "u*(v+w)",
    condiciones: "escalares conmutativos; crecimiento acotado", coste: 3, crecimiento: "puede-crecer",
    usos: ["expandir", "resolver", "sistema", "integrar"], inversa: "factor-comun", prioridad: 4, coincide: e => e.clase === "producto" },
  { ...base, id: "cuadrado-suma", ley: "cuadrado-suma", familia: "algebra", patron: "(u+v)^2",
    condiciones: "escalares conmutativos; exponente dos exacto", coste: 3, crecimiento: "puede-crecer",
    usos: ["expandir", "resolver", "sistema", "integrar"], prioridad: 4, coincide: e => e.clase === "potencia" },
] satisfies Transformacion[]))();

export function registroTransformaciones(ts: readonly Transformacion[] = TRANSFORMACIONES_GENERALES): readonly Transformacion[] {
  const ids = new Set<string>();
  return Object.freeze(ts.map(t => {
    if (!t.id || ids.has(t.id)) throw new Error(`Transformación repetida o vacía: ${t.id}`);
    if (!Number.isSafeInteger(t.version) || t.version < 1 || !Number.isFinite(t.coste) || t.coste < 0 ||
        !Number.isFinite(t.prioridad)) throw new Error(`Metadatos inválidos: ${t.id}`);
    ids.add(t.id);
    return Object.freeze({ ...t, usos: Object.freeze([...t.usos]) });
  }));
}

/** Interna: la búsqueda inspecciona la entrada y controla cada avance del iterador.
 * Se visita una posición a la vez; nunca se construye todo el árbol de búsqueda. */
export function* generarCandidatos(e: Expresion, c: ContextoSimbolico, p: PresupuestoSimbolico,
  registro: readonly Transformacion[], continuar: () => boolean): Generator<Propuesta> {
  const prioridad = (t: Transformacion) => 4 * t.prioridad + t.coste - 2 * Number(t.usos.includes(c.uso));
  const agenda = [...registro].sort((a, b) => prioridad(a) - prioridad(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const t of agenda) for (const ruta of posiciones(e)) {
    if (!continuar()) return;
    const local = enRuta(e, ruta)!;
    if (!t.coincide(local)) continue;
    const nuevo = inferir(local, t.ley, c, p);
    if (!nuevo || iguales(nuevo, local)) continue;
    yield { transformacion: t.id, ley: t.ley, ruta, resultado: reemplazar(e, ruta, nuevo),
      // Replacing a radical by a product can flatten/reorder its parent. Keep
      // the local witness: the same route need not point at the new subtree.
      ...(LEYES_ELEMENTALES.includes(t.ley) || t.ley === "raiz-cuadrado" ? { subresultado: nuevo } : {}) };
  }
}
