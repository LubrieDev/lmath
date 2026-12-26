import type { Paso } from "../../desarrollo/contratos";
import { NOMBRES_EJE, type Componentes } from "../contratos";
import { derivarP, poliLatex, restaP, sumaP, valorP, type Poli } from "./algebra";
import type { Dato } from "./contratos";
import { leerP } from "./dominios";
import { leerExpresion } from "./expresion";
import type { Estudio } from "./medidas";
import { entero } from "./numero";
import { primitivaP, simplificarP } from "./primitivas";

const ternaP = (a: readonly Poli[]): string => `\\left(${a.map(poliLatex).join(",\\;")}\\right)`;
const LETRAS = ["P", "Q", "R"];

/** `φ` con `∇φ = F`; `null` si no se encuentra o si deja de existir donde el campo sí existe. */
function potencialDe(F: readonly Poli[]): Poli | null {
  let phi: Poli = [];
  for (const [i, v] of NOMBRES_EJE.entries()) {
    const d = derivarP(phi, v), falta = d && simplificarP(restaP(F[i], d));
    if (!falta) return null;
    if (falta.length === 0) continue;
    const h = primitivaP(falta, v);
    if (!h) return null;
    phi = simplificarP(sumaP(phi, h.F));
  }
  if (!NOMBRES_EJE.every((v, i) => { const d = derivarP(phi, v); return d && simplificarP(restaP(F[i], d)).length === 0; })) return null;
  // Un remolino tiene rotacional nulo y un «potencial» que se rompe en un plano entero: no es conservativo.
  const K = [-1, 0, 1, 2];
  return K.every((x) => K.every((y) => K.every((z) => {
    const en = new Map([["x", entero(x)], ["y", entero(y)], ["z", entero(z)]]);
    return !F.every((p) => Number.isFinite(valorP(p, en).n)) || Number.isFinite(valorP(phi, en).n);
  }))) ? phi : null;
}

export function estudiarCampo(componentes: Componentes, nombre: string | null): Estudio {
  const F = nombre ? `\\vec{${nombre}}` : "\\vec{F}", p = componentes.map((c) => leerP(c, NOMBRES_EJE)), datos: Dato[] = [], pasos: Paso[] = [];
  if (!p.every((c): c is Poli => c !== null)) {
    const e = componentes.map((c) => leerExpresion(c)), d = e.map((c, i) => c?.derivar(i)?.tex ?? null);
    if (d.some((t) => t === null)) return { datos: [{ rotulo: "divergencia", aviso: "sinForma" }], pasos };
    const suma = d.filter((t) => t !== "0").map((t) => `\\left(${t}\\right)`).join("+") || "0";
    return { datos: [{ rotulo: "divergencia", valor: suma }], pasos: [{ apartado: "campo", reglas: ["divergencia"], formulas: [`\\nabla\\cdot${F}=P_{x}+Q_{y}+R_{z}`], tex: `\\nabla\\cdot${F}=${suma}` }] };
  }
  const d = p.map((c) => NOMBRES_EJE.map((v) => { const q = derivarP(c, v); return q && simplificarP(q); }));
  if (d.some((f) => f.some((q) => q === null))) return { datos: [{ rotulo: "divergencia", aviso: "sinForma" }], pasos };
  const J = d as Poli[][], div = simplificarP([J[0][0], J[1][1], J[2][2]].reduce(sumaP)), rot = [[2, 1], [0, 2], [1, 0]].map(([i, j]) => simplificarP(restaP(J[i][j], J[j][i]))), nulo = rot.every((c) => c.length === 0);
  pasos.push({ apartado: "campo", tex: LETRAS.map((l, i) => `${l}=${poliLatex(p[i])}`).join(",\\quad ") },
    { reglas: ["divergencia"], formulas: [`\\nabla\\cdot${F}=P_{x}+Q_{y}+R_{z}`], tex: `\\nabla\\cdot${F}=${[0, 1, 2].map((i) => { const t = poliLatex(J[i][i]); return i && /^-|[+-]/.test(t) ? `\\left(${t}\\right)` : t; }).join("+")}${J.filter((f, i) => f[i].length).length > 1 ? `=${poliLatex(div)}` : ""}`.replace(/=(?:0\+)+(?!0)/, "=").replace(/(?:\+0)+(?=$|=)/, "") },
    { reglas: ["rotacional"], formulas: [`\\nabla\\times${F}=\\begin{vmatrix}\\mathbf{i}&\\mathbf{j}&\\mathbf{k}\\\\ \\partial_{x}&\\partial_{y}&\\partial_{z}\\\\ P&Q&R\\end{vmatrix}`], tex: `\\nabla\\times${F}=${ternaP(rot)}` });
  datos.push({ rotulo: "divergencia", valor: poliLatex(div) }, { rotulo: "rotacional", valor: ternaP(rot) });
  if (!nulo) { pasos.push({ tex: `\\nabla\\times${F}\\neq\\vec{0}`, aviso: "noConservativo" }); return { datos, pasos }; }
  const phi = potencialDe(p);
  if (!phi) pasos.push({ tex: `\\nabla\\times${F}=\\vec{0}`, aviso: "sinPotencial" });
  else {
    datos.push({ rotulo: "potencial", valor: phi.length ? poliLatex(phi) : "0" });
    pasos.push({ tex: `\\nabla\\times${F}=\\vec{0}`, aviso: "conservativo" }, { reglas: ["potencial"], formulas: [`\\nabla\\varphi=${F}`], tex: `\\varphi=${poliLatex(phi)}+C` });
  }
  return { datos, pasos };
}
