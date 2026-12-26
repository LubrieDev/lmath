import type { ReglaEdo, VistaEdo } from "../../diferenciales/contratos";
import type { Corrida, Escena } from "../../diferenciales/escena";
import { datosTex } from "../../diferenciales/hallar";
import { type Edo, type NombreMetodo, inicial, simboloDe } from "../../diferenciales/lectura";
import { t } from "../../i18n";
import type { PasoEscrito } from "../ui/pizarra";
import { decimalALatex } from "./latexSolucion";
import type { Fila, Seccion } from "./secciones";

const FILAS_TABLA = 24;
const REGLA: Readonly<Record<NombreMetodo, string>> = {
  euler: "w_{n+1}=w_n+h\\,f\\left(x_n,w_n\\right)",
  backward: "w_{n+1}=w_n+h\\,f\\left(x_{n+1},w_{n+1}\\right)",
  heun: "\\begin{gathered}\\bar w_{n+1}=w_n+h\\,f\\left(x_n,w_n\\right)\\\\ w_{n+1}=w_n+\\tfrac{h}{2}\\left(f\\left(x_n,w_n\\right)+f\\left(x_{n+1},\\bar w_{n+1}\\right)\\right)\\end{gathered}",
  trapezoid: "w_{n+1}=w_n+\\tfrac{h}{2}\\left(f\\left(x_n,w_n\\right)+f\\left(x_{n+1},w_{n+1}\\right)\\right)",
  rk4: "\\begin{gathered}k_1=h\\,f\\left(x_n,w_n\\right),\\quad k_2=h\\,f\\left(x_n+\\tfrac{h}{2},w_n+\\tfrac{k_1}{2}\\right)\\\\ k_3=h\\,f\\left(x_n+\\tfrac{h}{2},w_n+\\tfrac{k_2}{2}\\right),\\quad k_4=h\\,f\\left(x_n+h,w_n+k_3\\right)\\\\ w_{n+1}=w_n+\\tfrac{1}{6}\\left(k_1+2k_2+2k_3+k_4\\right)\\end{gathered}",
};
const cifras = (v: number): string => decimalALatex(Number(v.toPrecision(7)));
const errorTex = (v: number): string => v === 0 ? "0" : decimalALatex(Number(v.toPrecision(2)));
function tabla(d: Edo, c: Corrida): string {
  const n = d.funciones.length, cabeza = ["n", `${d.libre}_n`, ...(n > 1 ? d.funciones.map((f) => `${f}_n`) : ["w_n", `\\left|${d.funciones[0]}\\left(${d.libre}_n\\right)-w_n\\right|`])];
  const fila = (i: number): string => { const p = c.puntos[i], b = c.buenos[i]; return [String(i), cifras(p.x), ...(n > 1 ? p.u.map(cifras) : [cifras(p.u[0]), b ? errorTex(Math.abs(b.u[0] - p.u[0])) : "-"])].join("&"); };
  const todas = c.puntos.map((_, i) => i), vistas = todas.length <= FILAS_TABLA ? todas : [...todas.slice(0, FILAS_TABLA - 2), todas.length - 1];
  return `\\begin{array}{${"r".repeat(cabeza.length)}}${cabeza.join("&")}\\\\ \\hline ${vistas.map((i, k) => `${k && i - vistas[k - 1] > 1 ? `\\vdots${"&".repeat(cabeza.length - 1)}\\\\` : ""}${fila(i)}`).join("\\\\")}\\end{array}`;
}
const NUEVO_APARTADO: ReadonlySet<ReglaEdo> = new Set(["condiciones"]);
export function pasosEdo(e: Escena, v: VistaEdo | null): PasoEscrito[] {
  const T = t().edo;
  return [
    ...(v?.pasos ?? []).map((p, i): PasoEscrito => ({ ...(i && NUEVO_APARTADO.has(p.regla) ? { apartado: T.particular } : {}), tex: p.tex, textos: [T.reglas[p.regla]] })),
    ...e.corridas.flatMap((c): PasoEscrito[] => [{ apartado: T.metodos[c.metodo.nombre], tex: REGLA[c.metodo.nombre], ...(c.tope !== null ? { textos: [T.tope(String(Number(c.tope.toPrecision(4))))] } : {}) }, { tex: tabla(e.d, c) }]),
  ];
}

export function seccionesEdo(e: Escena, v: VistaEdo | null, pendiente: string | null, color: { readonly grupo: (i: number) => string; readonly metodo: (i: number) => string }): Seccion[] {
  const T = t().edo, { d } = e;
  const general: Fila[] = !v ? [{ prosa: pendiente ?? T.sinHallar }] : [
    { rotulo: T.tipo, prosa: T.tipos[v.tipo] },
    ...v.general.map((valor, i): Fila => ({ ...(i ? {} : { rotulo: T.general }), valor, apilada: true })),
    ...v.singulares.map((valor, i): Fila => ({ rotulo: i ? "" : T.singulares, valor })),
    ...(v.noNulo ? [{ rotulo: T.salvo, valor: `${v.noNulo}\\neq 0` }] : []),
    ...(v.valoresPropios.length ? [{ rotulo: T.valoresPropios, valor: v.valoresPropios.join(",\\quad ") }] : []),
    ...v.notas.filter((q) => q !== "implicita").map((q): Fila => ({ rotulo: "", prosa: T.notas[q] })),
  ];
  const particulares = d.grupos.map((g, i): Seccion => {
    const p = v?.particulares[i];
    return { prosa: d.grupos.length > 1 ? `${T.particular} ${i + 1}` : T.particular, color: color.grupo(i), filas: [
      { valor: datosTex(d, g), apilada: true },
      ...(p?.tex ? [{ valor: p.tex, apilada: true }] : []),
      ...(p?.nota && p.nota !== "implicita" ? [{ rotulo: "", prosa: T.notas[p.nota] }] : []),
      ...(p?.pendiente != null && inicial(g) === null ? [{ valor: `${simboloDe(d, 1)}\\left(${cifras(g.datos[0].x)}\\right)\\approx ${cifras(p.pendiente)}` }] : []),
    ] };
  });
  const equilibrios: Seccion[] = v?.equilibrios.length ? [{ prosa: T.equilibrios, color: null, filas: v.equilibrios.map((q) => ({ tex: q.tex, prosa: T.clases[q.clase] })) }] : [];
  const metodos = e.corridas.map((c, i): Seccion => {
    const ultimo = c.puntos.length - 1, p = c.puntos[ultimo], b = c.buenos[ultimo];
    return { prosa: T.metodos[c.metodo.nombre], color: color.metodo(i), filas: [
      { valor: `h=${cifras(c.metodo.h)},\\quad n=${c.metodo.n}` },
      ...p.u.slice(0, d.funciones.length).map((u, k): Fila => ({ rotulo: k ? "" : T.calculado, valor: `${d.funciones[k]}\\left(${cifras(p.x)}\\right)\\approx ${cifras(u)}` })),
      ...(b ? [{ rotulo: T.error, valor: errorTex(Math.max(...p.u.slice(0, d.funciones.length).map((u, k) => Math.abs(u - b.u[k])))) }] : []),
      ...(ultimo < c.metodo.n ? [{ rotulo: "", prosa: T.corta }] : []),
      ...(c.tope !== null ? [{ rotulo: "", prosa: T.tope(String(Number(c.tope.toPrecision(4)))) }] : []),
    ] };
  });
  return [{ color: null, filas: general }, ...particulares, ...metodos, ...equilibrios, ...(d.metodos.length && !e.corridas.length ? [{ color: null, filas: [{ prosa: T.faltaCondicion }] }] : [])];
}
