import type { Aviso, Paso } from "../../desarrollo/contratos";
import { NOMBRES_EJE, type Eje } from "../contratos";
import { EJES_DE } from "../mallas";
import { propuestas } from "./reconocer";
import type { Expresion } from "./expresion";
import { agrupar, cifra, combinacionLatex, igualA, numero, opuesto, seAnula, signoIgual, ternaLatex, ternaMedida, type Numero } from "./numero";
import { direccionSimple, esNuloV, productoEscalar, rectaLatex, terna, type Terna } from "./vector";

/** Una superficie como `F = 0`; `eje` y `f`, si está despejada. */
export interface Superficie { readonly F: Expresion; readonly eje: Eje | null; readonly f: Expresion }
export interface PlanoTangente {
  readonly en: Terna; readonly normal: Terna;
  /** La ecuación entera del plano y la recta normal con su parámetro `t`. */
  readonly plano: string; readonly recta: string;
}

/** El punto con su coordenada `libre` exacta, si la que ha dado la búsqueda numérica se reconoce y anula `F`. */
export function precisar({ F, eje, f }: Superficie, p: Terna, libre: Eje | null): Terna {
  if (libre === null) return p;
  const con = (v: Numero): Terna => terna((i) => i === libre ? v : p[i]);
  if (eje === libre) return con(f.en(p));
  const exacta = propuestas(p[libre].n).map((x) => numero(0, x)).find((v) => { const r = F.en(con(v)); return r.x !== null && r.x.length === 0; });
  return exacta ? con(exacta) : p;
}

/** `breve`: las parciales ya se han escrito para otro punto de la misma superficie. */
export function estudiarTangente(s: Superficie, en: Terna, breve = false): { plano: PlanoTangente | null; aviso?: Aviso; pasos: Paso[] } {
  const { F, eje, f } = s, grad = [0, 1, 2].map((i) => F.derivar(i)), pasos: Paso[] = [];
  if (!grad.every((g): g is Expresion => g !== null)) return { plano: null, aviso: "sinForma", pasos };
  const normal = terna((i) => grad[i].en(en));
  const P = ternaMedida(en);
  pasos.push({ apartado: "tangente", tex: `P${P.startsWith("\\approx") ? "" : "="}${P}` });
  if (normal.some((v) => !Number.isFinite(v.n))) return { plano: null, aviso: "sinTangente", pasos: [...pasos, { tex: "", aviso: "sinTangente" }] };

  if (eje !== null) {
    const [a, b] = EJES_DE[eje], [va, vb] = [NOMBRES_EJE[a], NOMBRES_EJE[b]], fa = f.derivar(a), fb = f.derivar(b), en2 = ternaLatex([en[a], en[b]]);
    const [pa, pb] = [opuesto(normal[a]), opuesto(normal[b])];
    if (!breve && fa?.tex && fb?.tex) pasos.push({ reglas: ["parciales"], tex: `f_{${va}}=${fa.tex},\\quad f_{${vb}}=${fb.tex}` });
    pasos.push({ tex: `f_{${va}}${en2}${igualA(pa)},\\quad f_{${vb}}${en2}${igualA(pb)}` });
    const sustituido = combinacionLatex([[en[eje], ""], [pa, desde(va, en[a])], [pb, desde(vb, en[b])]]) || "0";
    pasos.push({ reglas: ["planoTangente"], formulas: [`${NOMBRES_EJE[eje]}=f(P)+f_{${va}}(P)(${va}-${va}_{0})+f_{${vb}}(P)(${vb}-${vb}_{0})`], tex: `${NOMBRES_EJE[eje]}${signoIgual(en[eje], pa, pb)}${sustituido}` });
  } else {
    if (!breve && F.tex) pasos.push({ tex: `F=${F.tex}` });
    if (!breve && grad.every((g) => g.tex !== null)) pasos.push({ reglas: ["parciales"], tex: `\\nabla F=\\left(${grad.map((g) => g.tex).join(",\\;")}\\right)` });
    const N = ternaMedida(normal);
    pasos.push({ reglas: ["vectorNormal"], tex: `\\nabla F(P)${N.startsWith("\\approx") ? "" : "="}${N}` });
    if (esNuloV(normal)) return { plano: null, aviso: "sinTangente", pasos: [...pasos, { tex: "\\nabla F(P)=\\vec{0}", aviso: "sinTangente" }] };
    pasos.push({
      reglas: ["planoTangente"], formulas: ["\\nabla F(P)\\cdot(X-P)=0"],
      tex: `${combinacionLatex(NOMBRES_EJE.map((v, i) => [normal[i], desde(v, en[i])] as const))}${signoIgual(...normal, ...en)}0`,
    });
  }
  const n = direccionSimple(normal), plano = planoLatex(eje === null ? n : normal, en, eje), recta = rectaLatex(en, n);
  if (pasos[pasos.length - 1].tex !== plano) pasos.push({ reglas: ["simplificar"], tex: plano });
  pasos.push({ reglas: ["rectaNormal"], formulas: ["X=P+t\\,\\vec{n}"], tex: recta });
  return { plano: { en, normal: n, plano, recta }, pasos };
}
const desde = (v: string, h: Numero): string => seAnula(h) ? v : agrupar(`${v}${h.n < 0 ? "+" : "-"}${cifra(h.n < 0 ? opuesto(h) : h)}`);

/** `2x+4y-z=5`, o `z=2x+4y-5` si la superficie estaba despejada. */
export function planoLatex(n: Terna, p: Terna, eje: Eje | null = null): string {
  const d = productoEscalar(n, p);
  if (eje === null) return `${combinacionLatex(NOMBRES_EJE.map((v, i) => [n[i], v] as const))}${signoIgual(...n, d)}${cifra(d)}`;
  const otros = EJES_DE[eje].map((i) => [opuesto(n[i]), NOMBRES_EJE[i]] as const), suma = combinacionLatex([...otros, [d, ""]]);
  return `${NOMBRES_EJE[eje]}${signoIgual(d, ...otros.map(([k]) => k))}${suma || "0"}`;
}
