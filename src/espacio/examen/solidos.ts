import type { Paso, ReglaEspacio } from "../../desarrollo/contratos";
import type { Cuerpo3D, Punto3D, Regular } from "../contratos";
import { aristasDe, poliedroDe } from "../solidos";
import { estudiarBarrido } from "./integrales";
import type { Dato, RotuloExamen } from "./contratos";
import { constante } from "./evaluar";
import { pasoModulo, type Estudio } from "./medidas";
import {
  absoluto, agrupar, cifra, conCoeficiente, deFraccion, entero, entre, igualA, mas, medida, menos, numero, PI, por, raiz, signoIgual, sumarTodos, ternaLatex, ternaMedida, type Numero,
} from "./numero";
import { exacta } from "./rectas";
import { deEnteros, desplazada, modulo, productoCruz, productoEscalar, restaV, terna, type Terna } from "./vector";

const pi = numero(Math.PI, PI), fr = (n: number, d: number): Numero => numero(n / d, deFraccion({ n: BigInt(n), d: BigInt(d) }));
const cuadrado = (v: Numero): Numero => por(v, v);
/** Un factor dentro de un producto escrito, y como base de una potencia. */
const fac = (v: Numero): string => { const s = cifra(v); return /^\\frac\{[^{}+-]*\}\{[^{}]*\}$/.test(s) ? s : agrupar(s); };
const pot = (v: Numero, k: number): string => { const s = cifra(v); return `${/^\d+$/.test(s) ? s : `\\left(${s}\\right)`}^{${k}}`; };

interface Hoja { readonly datos: Dato[]; readonly pasos: Paso[] }
/** Apunta una medida en el cuadro y su cuenta en el procedimiento. */
function apuntar(h: Hoja, rotulo: RotuloExamen & ReglaEspacio, letra: string, formula: string, sustituido: string, v: Numero): void {
  h.datos.push({ rotulo, valor: medida(v) });
  h.pasos.push({ reglas: [rotulo], formulas: [`${letra}=${formula}`], tex: `${letra}=${sustituido}${sustituido === cifra(v) ? "" : igualA(v)}` });
}
const nombre = (p: Punto3D, si: string): string => p.nombre ?? si;

function redondo(c: Extract<Cuerpo3D, { clase: "cilindro" | "cono" | "tronco" }>): Hoja {
  const h: Hoja = { datos: [], pasos: [] }, [R, r] = c.radios.map(constante), eje = restaV(exacta(c.hasta.escrito), exacta(c.desde.escrito)), alto = c.alto !== null ? constante(c.alto) : modulo(eje);
  h.datos.push(c.clase === "tronco" ? { rotulo: "radios", valor: `${cifra(R)},\\;${cifra(r)}` } : { rotulo: "radio", valor: medida(R) }, { rotulo: "altura", valor: medida(alto) });
  h.pasos.push({ apartado: "solido", tex: `${c.clase === "tronco" ? `R=${cifra(R)},\\quad r=${cifra(r)}` : `r=${cifra(R)}`}${c.alto !== null ? `,\\quad h=${cifra(alto)}` : ""}` });
  if (c.alto === null) h.pasos.push({ reglas: ["altura"], tex: pasoModulo(`h=\\left|\\overrightarrow{${nombre(c.desde, "A")}${nombre(c.hasta, "B")}}\\right|`, eje) });
  const H = fac(alto);
  if (c.clase === "cilindro") {
    const base = por(pi, cuadrado(R)), lateral = por(por(entero(2), pi), por(R, alto));
    apuntar(h, "areaBase", "B", "\\pi r^{2}", `\\pi\\cdot ${pot(R, 2)}`, base);
    apuntar(h, "areaLateral", "L", "2\\pi rh", `2\\pi\\cdot ${fac(R)}\\cdot ${H}`, lateral);
    apuntar(h, "areaTotal", "S", "L+2B", `${cifra(lateral)}+2\\cdot ${cifra(base)}`, mas(lateral, por(entero(2), base)));
    apuntar(h, "volumen", "V", "\\pi r^{2}h", `\\pi\\cdot ${pot(R, 2)}\\cdot ${H}`, por(base, alto));
    return h;
  }
  if (c.clase === "cono") {
    const g = raiz(mas(cuadrado(R), cuadrado(alto))), base = por(pi, cuadrado(R)), lateral = por(pi, por(R, g));
    apuntar(h, "generatriz", "g", "\\sqrt{r^{2}+h^{2}}", `\\sqrt{${pot(R, 2)}+${pot(alto, 2)}}`, g);
    apuntar(h, "areaBase", "B", "\\pi r^{2}", `\\pi\\cdot ${pot(R, 2)}`, base);
    apuntar(h, "areaLateral", "L", "\\pi rg", `\\pi\\cdot ${fac(R)}\\cdot ${fac(g)}`, lateral);
    apuntar(h, "areaTotal", "S", "L+B", `${cifra(lateral)}+${cifra(base)}`, mas(lateral, base));
    apuntar(h, "volumen", "V", "\\frac{1}{3}\\pi r^{2}h", `\\frac{1}{3}\\pi\\cdot ${pot(R, 2)}\\cdot ${H}`, por(fr(1, 3), por(base, alto)));
    return h;
  }
  const g = raiz(mas(cuadrado(alto), cuadrado(menos(R, r)))), lateral = por(pi, por(mas(R, r), g)), bases = por(pi, mas(cuadrado(R), cuadrado(r)));
  apuntar(h, "generatriz", "g", "\\sqrt{h^{2}+(R-r)^{2}}", `\\sqrt{${pot(alto, 2)}+\\left(${cifra(R)}-${cifra(r)}\\right)^{2}}`, g);
  apuntar(h, "areaLateral", "L", "\\pi(R+r)g", `\\pi\\left(${cifra(R)}+${cifra(r)}\\right)\\cdot ${fac(g)}`, lateral);
  apuntar(h, "areaTotal", "S", "L+\\pi R^{2}+\\pi r^{2}", `${cifra(lateral)}+${cifra(bases)}`, mas(lateral, bases));
  apuntar(h, "volumen", "V", "\\frac{\\pi h}{3}\\left(R^{2}+Rr+r^{2}\\right)", `\\frac{\\pi\\cdot ${H}}{3}\\left(${pot(R, 2)}+${fac(R)}\\cdot ${fac(r)}+${pot(r, 2)}\\right)`,
    por(entre(por(pi, alto), entero(3)), sumarTodos([cuadrado(R), por(R, r), cuadrado(r)])));
  return h;
}

const dobleArea = (ps: readonly Terna[]): Terna => ps.slice(1, -1).reduce<Terna>((s, p, i) => {
  const c = productoCruz(restaV(p, ps[0]), restaV(ps[i + 2], ps[0]));
  return terna((e) => mas(s[e], c[e]));
}, deEnteros(0, 0, 0));
const areaDe = (ps: readonly Terna[]): Numero => entre(modulo(dobleArea(ps)), entero(2));

function contar(h: Hoja, c: Cuerpo3D): void {
  const p = poliedroDe(c);
  if (!p) return;
  const [C, A, V] = [p.caras.length, aristasDe(p).length, p.vertices.length];
  h.datos.push({ rotulo: "caras", valor: String(C) }, { rotulo: "aristas", valor: String(A) }, { rotulo: "vertices", valor: String(V) });
  h.pasos.push({ reglas: ["euler"], tex: `${C}+${V}-${A}=2` });
}

function poliedro(c: Extract<Cuerpo3D, { clase: "prisma" | "piramide" | "troncoPiramide" }>): Hoja {
  const h: Hoja = { datos: [], pasos: [] }, base = c.base.map((p) => exacta(p.escrito)), n = dobleArea(base), B = areaDe(base), letras = c.base.map((p, i) => nombre(p, "ABCDEFGH"[i] ?? "A"));
  const arriba = c.clase === "piramide" ? [exacta(c.cima.escrito)] : c.tapa.map((p) => exacta(p.escrito)), punta = nombre(c.clase === "piramide" ? c.cima : c.tapa[0], c.clase === "piramide" ? "V" : "A'");
  const caja = c.clase === "prisma" && c.base[1].nombre === null, alto = c.clase !== "troncoPiramide" && c.alto !== null ? constante(c.alto) : entre(absoluto(productoEscalar(n, restaV(arriba[0], base[0]))), modulo(n));
  if (c.base.length === 3) h.pasos.push({ apartado: "solido", reglas: ["areaBase"], formulas: [`B=\\frac{1}{2}\\left|\\overrightarrow{${letras[0]}${letras[1]}}\\times\\overrightarrow{${letras[0]}${letras[2]}}\\right|`],
    tex: `B=\\frac{1}{2}\\left|${ternaLatex(restaV(base[1], base[0]))}\\times ${ternaLatex(restaV(base[2], base[0]))}\\right|=\\frac{1}{2}\\left|${ternaLatex(n)}\\right|${igualA(B)}` });
  else h.pasos.push({ apartado: "solido", reglas: ["areaBase"], ...(caja ? { tex: `B=${fac(modulo(restaV(base[1], base[0])))}\\cdot ${fac(modulo(restaV(base[3], base[0])))}${igualA(B)}` }
    : { formulas: [`B=\\frac{1}{2}\\left|\\textstyle\\sum P_{i}\\times P_{i+1}\\right|`], tex: `B=\\frac{1}{2}\\left|${ternaLatex(n)}\\right|${igualA(B)}` }) });
  if (caja) h.datos.push({ rotulo: "aristas", valor: [restaV(base[1], base[0]), restaV(base[3], base[0]), restaV(arriba[0], base[0])].map((v) => cifra(modulo(v))).join(",\\;") });
  h.datos.push({ rotulo: "areaBase", valor: medida(B) });
  if (c.clase !== "troncoPiramide" && c.alto !== null) { if (!caja) h.datos.push({ rotulo: "altura", valor: medida(alto) }); h.pasos.push({ reglas: ["altura"], tex: `h=${cifra(alto)}` }); }
  else apuntar(h, "altura", "h", `\\frac{\\left|\\vec{n}\\cdot\\overrightarrow{${letras[0]}${punta}}\\right|}{\\left|\\vec{n}\\right|}`,
    `\\frac{\\left|${ternaLatex(n)}\\cdot ${ternaLatex(restaV(arriba[0], base[0]))}\\right|}{${cifra(modulo(n))}}`, alto);
  const lados = base.map((p, i) => { const j = (i + 1) % base.length; return areaDe(arriba.length === 1 ? [p, base[j], arriba[0]] : [p, base[j], arriba[j], arriba[i]]); }), L = sumarTodos(lados);
  apuntar(h, "areaLateral", "L", "\\textstyle\\sum L_{i}", lados.map(cifra).join("+"), L);
  const menor = arriba.length > 1 ? areaDe(arriba) : null;
  if (c.clase === "troncoPiramide") apuntar(h, "areaBaseMenor", "b", "\\textstyle\\frac{1}{2}\\left|\\vec{n}'\\right|", cifra(menor!), menor!);
  if (c.clase === "piramide") apuntar(h, "areaTotal", "S", "L+B", `${cifra(L)}+${cifra(B)}`, mas(L, B));
  else if (c.clase === "prisma") apuntar(h, "areaTotal", "S", "L+2B", `${cifra(L)}+2\\cdot ${fac(B)}`, mas(L, por(entero(2), B)));
  else apuntar(h, "areaTotal", "S", "L+B+b", `${cifra(L)}+${cifra(B)}+${cifra(menor!)}`, sumarTodos([L, B, menor!]));
  if (c.clase === "prisma") apuntar(h, "volumen", "V", "Bh", `${fac(B)}\\cdot ${fac(alto)}`, por(B, alto));
  else if (c.clase === "piramide") apuntar(h, "volumen", "V", "\\frac{1}{3}Bh", `\\frac{1}{3}\\cdot ${fac(B)}\\cdot ${fac(alto)}`, entre(por(B, alto), entero(3)));
  else {
    const k = menos(entero(1), constante(c.corte)), media = por(B, k);
    apuntar(h, "volumen", "V", "\\frac{h}{3}\\left(B+b+\\sqrt{Bb}\\right)", `\\frac{${cifra(alto)}}{3}\\left(${cifra(B)}+${cifra(menor!)}+${cifra(media)}\\right)`, por(entre(alto, entero(3)), sumarTodos([B, menor!, media])));
  }
  if (!caja) contar(h, c);
  return h;
}

const raizDe = (r: number, n: number, d: number): Numero => por(fr(n, d), raiz(entero(r)));
const RAIZ_DODECAEDRO = "\\sqrt{25+10\\sqrt{5}}";
/** Lo que hay delante de `a²` y de `a³`, y cómo se escribe. */
const FORMULAS: Readonly<Record<Regular, { readonly area: Numero; readonly areaTex: string; readonly volumen: Numero; readonly volumenTex: string }>> = {
  tetraedro: { area: raizDe(3, 1, 1), areaTex: "\\sqrt{3}\\,", volumen: raizDe(2, 1, 12), volumenTex: "\\frac{\\sqrt{2}}{12}" },
  cubo: { area: entero(6), areaTex: "6", volumen: entero(1), volumenTex: "" },
  octaedro: { area: raizDe(3, 2, 1), areaTex: "2\\sqrt{3}\\,", volumen: raizDe(2, 1, 3), volumenTex: "\\frac{\\sqrt{2}}{3}" },
  dodecaedro: { area: numero(3 * Math.sqrt(25 + 10 * Math.sqrt(5))), areaTex: `3${RAIZ_DODECAEDRO}\\,`, volumen: mas(fr(15, 4), raizDe(5, 7, 4)), volumenTex: "\\frac{15+7\\sqrt{5}}{4}" },
  icosaedro: { area: raizDe(3, 5, 1), areaTex: "5\\sqrt{3}\\,", volumen: mas(fr(5, 4), raizDe(5, 5, 12)), volumenTex: "\\frac{5(3+\\sqrt{5})}{12}" },
};
function regular(c: Extract<Cuerpo3D, { clase: "regular" }>): Hoja {
  const a = constante(c.arista), f = FORMULAS[c.figura], S = por(f.area, cuadrado(a)), V = por(f.volumen, por(a, cuadrado(a))), h: Hoja = { datos: [{ rotulo: "arista", valor: medida(a) }], pasos: [{ apartado: "solido", tex: `a=${cifra(a)}` }] };
  apuntar(h, "areaTotal", "S", `${f.areaTex}a^{2}`, `${f.areaTex}\\cdot ${pot(a, 2)}`.replace("\\,\\cdot", "\\cdot"), S);
  if (c.figura === "dodecaedro") {
    const valor = `${conCoeficiente(por(entero(3), cuadrado(a)), RAIZ_DODECAEDRO)}\\approx ${cifra(numero(S.n))}`;
    h.datos[h.datos.length - 1] = { rotulo: "areaTotal", valor };
    h.pasos[h.pasos.length - 1] = { ...h.pasos[h.pasos.length - 1], tex: `S=3${RAIZ_DODECAEDRO}\\cdot ${pot(a, 2)}=${valor}` };
  }
  apuntar(h, "volumen", "V", `${f.volumenTex}a^{3}`, `${f.volumenTex ? `${f.volumenTex}\\cdot ` : ""}${pot(a, 3)}`, V);
  contar(h, c);
  return h;
}

function esfera(c: Extract<Cuerpo3D, { clase: "esfera" }>): Hoja {
  const O = exacta(c.centro.escrito), radio = c.por ? restaV(exacta(c.por.escrito), O) : null, r = radio ? modulo(radio) : constante(c.radio!), h: Hoja = { datos: [], pasos: [] };
  const ecuacion = `${O.map((v, i) => `${desplazada("xyz"[i], v)}^{2}`).join("+")}${signoIgual(cuadrado(r), ...O)}${cifra(cuadrado(r))}`;
  h.datos.push({ rotulo: "ecuacion", valor: ecuacion }, { rotulo: "centro", valor: ternaMedida(O) }, { rotulo: "radio", valor: medida(r) });
  h.pasos.push(radio ? { apartado: "solido", reglas: ["radio"], tex: pasoModulo(`r=\\left|\\overrightarrow{${nombre(c.centro, "O")}${nombre(c.por!, "A")}}\\right|`, radio) } : { apartado: "solido", tex: `r=${cifra(r)}` });
  apuntar(h, "areaTotal", "S", "4\\pi r^{2}", `4\\pi\\cdot ${pot(r, 2)}`, por(por(entero(4), pi), cuadrado(r)));
  apuntar(h, "volumen", "V", "\\frac{4}{3}\\pi r^{3}", `\\frac{4}{3}\\pi\\cdot ${pot(r, 3)}`, por(por(fr(4, 3), pi), por(r, cuadrado(r))));
  return h;
}

export function estudiarCuerpo(c: Cuerpo3D): Estudio {
  switch (c.clase) {
    case "esfera": return esfera(c);
    case "cilindro": case "cono": case "tronco": return redondo(c);
    case "regular": return regular(c);
    case "barrido": return estudiarBarrido(c);
    default: return poliedro(c);
  }
}
