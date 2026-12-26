import { compilar3D, variablesDe, type Funcion3 } from "./compilar";
import { LIBRE, POLAR, sinPhi } from "./condiciones";
import type { Componentes, Coordenadas, Eje, Rango } from "./contratos";
import { escribir, leerPrograma, transformar, type Programa } from "./programa";

const VUELTA: Rango = [0, 2 * Math.PI];
const R = "sqrt(x^2+y^2)", RHO = "sqrt(x^2+y^2+z^2)";
/** `atan2` salta en el semieje negativo; así el ángulo va de 0 a 2π, como en el convenio del libro. */
const CARTESIANAS: Readonly<Record<string, string>> = { r: R, theta: "(pi-atan2(y,-x))", rho: RHO, [POLAR]: `acos(z/${RHO})` };
/** El seno y el coseno de un ángulo se escriben sin él: son razones de las coordenadas. */
const RAZONES: Readonly<Record<string, string>> = {
  "cos theta": `(x/${R})`, "sin theta": `(y/${R})`, "tan theta": "(y/x)", [`cos ${POLAR}`]: `(z/${RHO})`, [`sin ${POLAR}`]: `(${R}/${RHO})`, [`tan ${POLAR}`]: `(${R}/z)`,
};

export function aCartesianas(texto: string): string | null {
  const p = leerPrograma(texto);
  if (!p) return null;
  const poner = (s: string): Programa | null => leerPrograma(s);
  return escribir(transformar(p, (q) => {
    if (q.clase === "nombre") return CARTESIANAS[q.nombre] ? poner(CARTESIANAS[q.nombre]) : null;
    const [a] = q.clase === "funcion" ? q.argumentos : [];
    return q.clase === "funcion" && a?.clase === "nombre" && RAZONES[`${q.nombre} ${a.nombre}`] ? poner(RAZONES[`${q.nombre} ${a.nombre}`]) : null;
  }));
}

const ANGULARES = ["r", "theta", "rho", POLAR];
const PERMITIDAS = { cilindricas: ["r", "theta", "x", "y", "z"], esfericas: ["rho", "theta", POLAR, "x", "y", "z"] } as const;

/** El sistema en que está escrita, o `null` si es cartesiana o mezcla los dos. */
export function sistemaDe(lados: readonly string[]): Coordenadas["sistema"] | null {
  const libres = new Set(lados.flatMap((l) => [...variablesDe(sinPhi(l)) ?? ["?"]]));
  const cartesiana = ["x", "y", "z"].some((v) => libres.has(v)), conPolar = libres.has(POLAR) && (libres.has("rho") || !cartesiana && !libres.has("r"));
  if (!ANGULARES.some((v) => libres.has(v) && (v !== POLAR || conPolar))) return null;
  const sistema = libres.has("rho") || conPolar ? "esfericas" : "cilindricas";
  return [...libres].every((v) => v === POLAR && !conPolar || (PERMITIDAS[sistema] as readonly string[]).includes(v)) ? sistema : null;
}

export type FormaCurvilinea =
  | { readonly tipo: "superficie"; readonly eje: Eje; readonly expr: string; readonly condicion?: string }
  | { readonly tipo: "implicita"; readonly expr: string; readonly condicion?: string }
  | { readonly tipo: "parametrica"; readonly componentes: Componentes; readonly parametros: readonly [string, string]; readonly rangos: readonly [Rango, Rango] }
  | { readonly tipo: "eje" };

/** ¿Pasa dos veces por cada punto, con el radio cambiado de signo? */
const repetida = (f: Funcion3): boolean => [0.3, 1.1, 1.9, 2.7].every((a) => [-0.7, 0.4, 1.3].every((b) => {
  const v = f(a, b, 0), w = f(a + Math.PI, b, 0);
  return Number.isFinite(v) && Math.abs(v + w) < 1e-9 * (1 + Math.abs(v));
}));

/** Cómo dibujar `izquierda = derecha`; `tramos` son los que se escribieron entre llaves. */
export function formaCurvilinea({ sistema, lados }: Coordenadas, tramos: ReadonlyMap<string, Rango>): FormaCurvilinea | null {
  const [a, b] = lados, despejes = [[a, b], [b, a]] as const;
  const despejada = (v: string): { expr: string; libres: ReadonlySet<string> } | null => {
    for (const [lado, otro] of despejes) {
      const libres = variablesDe(otro);
      if (lado === v && libres && !libres.has(v)) return { expr: otro, libres };
    }
    return null;
  };
  const solo = (l: ReadonlySet<string>, ...v: string[]): boolean => [...l].every((x) => v.includes(x));
  const rango = (v: string, propio: Rango): Rango => { const t = tramos.get(v) ?? LIBRE; return [Math.max(t[0], propio[0]), Math.min(t[1], propio[1])]; };
  /** Un ángulo con un solo extremo escrito da una vuelta desde él. */
  const angulo = (): Rango => {
    const [desde, hasta] = tramos.get("theta") ?? VUELTA, da = Number.isFinite(desde) ? desde : hasta > 0 ? 0 : hasta - 2 * Math.PI;
    return [da, Number.isFinite(hasta) ? hasta : da + 2 * Math.PI];
  };
  const giro = (expr: string, otra: string): Rango => {
    const f = compilar3D(expr, ["theta", otra]);
    return !tramos.has("theta") && f && repetida(f) ? [0, Math.PI] : angulo();
  };

  const theta = despejada("theta");
  if (theta && theta.libres.size === 0)
    return { tipo: "implicita", expr: `sin(${theta.expr})*x-cos(${theta.expr})*y`, condicion: `cos(${theta.expr})*x+sin(${theta.expr})*y` };
  if (sistema === "cilindricas") {
    const r = despejada("r"), z = despejada("z");
    if (r && solo(r.libres, "theta", "z")) {
      if (compilar3D(r.expr, ["theta"])?.(0, 0, 0) === 0 && r.libres.size === 0) return { tipo: "eje" };
      return { tipo: "parametrica", componentes: [`(${r.expr})*cos(theta)`, `(${r.expr})*sin(theta)`, "z"], parametros: ["theta", "z"], rangos: [giro(r.expr, "z"), rango("z", LIBRE)] };
    }
    if (z) { const expr = aCartesianas(z.expr); return expr === null ? null : { tipo: "superficie", eje: 2, expr }; }
    if (theta && solo(theta.libres, "r", "z"))
      return { tipo: "parametrica", componentes: [`r*cos(${theta.expr})`, `r*sin(${theta.expr})`, "z"], parametros: ["r", "z"], rangos: [rango("r", [0, Infinity]), rango("z", LIBRE)] };
  } else {
    const rho = despejada("rho"), polar = despejada(POLAR);
    if (rho && solo(rho.libres, "theta", POLAR)) return {
      tipo: "parametrica", componentes: [`(${rho.expr})*sin(${POLAR})*cos(theta)`, `(${rho.expr})*sin(${POLAR})*sin(theta)`, `(${rho.expr})*cos(${POLAR})`],
      parametros: ["theta", POLAR], rangos: [angulo(), rango(POLAR, [0, Math.PI])],
    };
    if (polar && polar.libres.size === 0) {
      const v = compilar3D(polar.expr, ["x"])?.(0, 0, 0) ?? NaN;
      if (!(v >= 0 && v <= Math.PI + 1e-12)) return null;
      if (Math.abs(v - Math.PI / 2) < 1e-12) return { tipo: "superficie", eje: 2, expr: "0" };
      return v < 1e-12 || Math.PI - v < 1e-12 ? { tipo: "eje" } : { tipo: "superficie", eje: 2, expr: `cos(${polar.expr})/sin(${polar.expr})*${R}` };
    }
    if (polar && solo(polar.libres, "theta", "rho")) return {
      tipo: "parametrica", componentes: [`rho*sin(${polar.expr})*cos(theta)`, `rho*sin(${polar.expr})*sin(theta)`, `rho*cos(${polar.expr})`],
      parametros: ["rho", "theta"], rangos: [rango("rho", [0, Infinity]), angulo()],
    };
  }
  const expr = aCartesianas(`(${a})-(${b})`);
  return expr === null ? null : { tipo: "implicita", expr };
}
