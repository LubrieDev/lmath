import type { Paso } from "../../desarrollo/contratos";
import type { Componentes, Objeto3D, OrigenPlano, Punto3D } from "../contratos";
import type { Dato } from "./contratos";
import { constante } from "./evaluar";
import { pasoModulo, type Estudio, type Plano } from "./medidas";
import { agrupar, cifra, conCoeficiente, medida, opuesto, seAnula, seEscribe, ternaLatex, ternaMedida, type Numero } from "./numero";
import { planoLatex } from "./tangente";
import { determinanteLatex, direccionSimple, escribible, modulo, productoCruz, productoEscalar, rectaLatex, restaV, terna, type Terna } from "./vector";

export const exacta = (c: Componentes): Terna => terna((i) => constante(c[i]));
const igualTerna = (p: Terna): string => `${escribible(p) ? "=" : ""}${ternaMedida(p)}`;
const nombreDe = (p: Punto3D, si: string): string => p.nombre ?? si;
const flecha = (a: string, b: string): string => `\\overrightarrow{${a}${b}}`;

const corrida = (v: string, h: Numero): string => seAnula(h) ? v : `${v}${h.n < 0 ? "+" : "-"}${cifra(h.n < 0 ? opuesto(h) : h)}`;
/** `\frac{x-1}{2}=\frac{y}{3},\ z=4`; `null` si va por un eje: ahí no hay nada que igualar. */
function simetricaLatex(p: Terna, d: Terna): string | null {
  const ejes = (["x", "y", "z"] as const).map((v, i) => ({ v, p: p[i], d: d[i] })), mueven = ejes.filter((e) => !seAnula(e.d));
  if (mueven.length < 2 || ![...p, ...d].every(seEscribe)) return null;
  const lados = mueven.map((e) => { const k = cifra(e.d), arriba = corrida(e.v, e.p); return k === "1" ? arriba : k === "-1" ? `-${arriba.length > 1 ? agrupar(arriba) : arriba}` : `\\frac{${arriba}}{${k}}`; });
  return [lados.join("="), ...ejes.filter((e) => seAnula(e.d)).map((e) => `${e.v}=${cifra(e.p)}`)].join(",\\;");
}

type Recta = Extract<Objeto3D, { tipo: "recta" }>;
export function estudiarRecta({ escrito, extremos, tramo }: Recta): Estudio {
  const p = exacta(escrito[0]), d = extremos ? restaV(exacta(extremos[1].escrito), exacta(extremos[0].escrito)) : exacta(escrito[1]);
  const parametricas = rectaLatex(p, d), simetrica = simetricaLatex(p, d), segmento = extremos !== null && Number.isFinite(tramo[1]) && tramo[0] === 0;
  const cierre = Number.isFinite(tramo[0]) || Number.isFinite(tramo[1])
    ? `,\\quad ${Number.isFinite(tramo[0]) && Number.isFinite(tramo[1]) ? `${tramo[0]}\\le t\\le ${tramo[1]}` : Number.isFinite(tramo[0]) ? `t\\ge ${tramo[0]}` : `t\\le ${tramo[1]}`}` : "";
  const datos: Dato[] = [
    { rotulo: "vectorDirector", valor: ternaMedida(d) }, { rotulo: "parametricas", valor: `${parametricas}${cierre}` },
    ...(simetrica ? [{ rotulo: "simetrica" as const, valor: simetrica }] : []), ...(segmento ? [{ rotulo: "longitud" as const, valor: medida(modulo(d)) }] : []),
  ];
  const [A, B] = extremos ? [nombreDe(extremos[0], "A"), nombreDe(extremos[1], "B")] : ["P", ""];
  const pasos: Paso[] = [
    extremos ? { apartado: "ecuacionRecta", reglas: ["vectorDirector"], tex: `\\vec{d}=${flecha(A, B)}=${ternaLatex(exacta(extremos[1].escrito))}-${ternaLatex(p)}${igualTerna(d)}` }
      : { apartado: "ecuacionRecta", tex: `P${igualTerna(p)},\\quad \\vec{d}${igualTerna(d)}` },
    { reglas: ["parametricas"], formulas: [`X=${A}+t\\,\\vec{d}`], tex: `${parametricas}${cierre}` },
    ...(simetrica ? [{ reglas: ["simetrica"] as const, tex: simetrica }] : []),
    ...(segmento ? [{ reglas: ["modulo"] as const, tex: pasoModulo(`\\left|${flecha(A, B)}\\right|`, d) }] : []),
  ];
  return { datos, pasos };
}

export function estudiarPlano(o: OrigenPlano): Estudio & { readonly plano: Plano } {
  const pasos: Paso[] = [];
  let punto: Terna, normal: Terna, rotulo = "P";
  if (o.clase === "normal") {
    punto = exacta(o.punto.escrito); normal = exacta(o.normal); rotulo = nombreDe(o.punto, "P");
    pasos.push({ apartado: "ecuacionPlano", tex: `${rotulo}${igualTerna(punto)},\\quad \\vec{n}${igualTerna(normal)}` });
  } else {
    let u: Terna, v: Terna, nu = "\\vec{u}", nv = "\\vec{v}";
    if (o.clase === "puntos") {
      const [a, b, c] = o.puntos.map((p) => exacta(p.escrito)), [A, B, C] = o.puntos.map((p, i) => nombreDe(p, "ABC"[i]));
      punto = a; u = restaV(b, a); v = restaV(c, a); nu = flecha(A, B); nv = flecha(A, C); rotulo = A;
    } else { punto = exacta(o.punto.escrito); [u, v] = [exacta(o.direcciones[0]), exacta(o.direcciones[1])]; }
    normal = productoCruz(u, v);
    pasos.push({ apartado: "ecuacionPlano", tex: `${nu}${igualTerna(u)},\\quad ${nv}${igualTerna(v)}` });
    pasos.push({ reglas: ["vectorNormal"], tex: `\\vec{n}=${nu}\\times ${nv}=${determinanteLatex(u, v)}${igualTerna(normal)}` });
  }
  const n = direccionSimple(normal), tex = planoLatex(n, punto);
  pasos.push({
    formulas: [`\\vec{n}\\cdot(X-${rotulo})=0`],
    tex: `${["x", "y", "z"].flatMap((v, i) => seAnula(normal[i]) ? [] : [conCoeficiente(normal[i], seAnula(punto[i]) ? v : agrupar(corrida(v, punto[i])))]).join("+").replace(/\+-/g, "-")}=0`,
  }, { reglas: ["simplificar"], tex });
  const plano: Plano = { tex, normal: n, independiente: productoEscalar(n, punto) };
  return { datos: [{ rotulo: "ecuacion", valor: tex }, { rotulo: "vectorNormal", valor: ternaMedida(n) }], pasos, plano };
}
