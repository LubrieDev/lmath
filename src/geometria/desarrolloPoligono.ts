import type { Figura, PoligonoFigura } from "./contratos";
import { agrupado, cifra, cuadrado, enLineas, igualA, type Desarrollo } from "./desarrollo";
import { gradosLatex, medidaLatex } from "./medidaLatex";
import { area, clasificarPoligono, distancia, suma } from "./medidas";
import { alturasDe, areaPoligono, clasificarCuadrilatero, gradosPoligono, ladosPoligono, regularDe, type Regular } from "./poligonos";
import { entero, entre, por, seguroIguales, type Valor } from "./surdo";

const VERTICES_MAXIMOS = 8;
const resultado = (nombre: string, formula: string, sustitucion: string, v: Valor): string =>
  enLineas(`${nombre}&=${formula}`, `&=${sustitucion}`, igualA(v));

function deRegular(r: Regular): Desarrollo[] {
  const { n, lado, radio, apotema } = r, medio = `\\frac{180^\\circ}{${n}}`, L = agrupado(lado), P = por(entero(n), lado), S = entre(por(P, apotema), entero(2));
  const giro = 360 / n, interior = 180 - giro, igual = (g: number): string => Math.abs(g - Number(g.toFixed(2))) < 1e-9 ? "=" : "\\approx ";
  const deLado = (f: "sin" | "tan"): string => `\\frac{l}{2\\,\\${f}\\frac{180^\\circ}{n}}`, conLado = (f: "sin" | "tan"): string => `\\frac{${L}}{2\\,\\${f}${medio}}`;
  const pasos: Record<"lado" | "radio" | "apotema", Desarrollo> = {
    lado: { regla: "lado", tex: r.dato === "radio"
      ? resultado("l", "2R\\,\\sin\\frac{180^\\circ}{n}", `2\\cdot ${agrupado(radio)}\\cdot\\sin${medio}`, lado)
      : resultado("l", "2a_p\\,\\tan\\frac{180^\\circ}{n}", `2\\cdot ${agrupado(apotema)}\\cdot\\tan${medio}`, lado) },
    radio: { regla: "radio", tex: r.dato === "apotema"
      ? resultado("R", "\\frac{a_p}{\\cos\\frac{180^\\circ}{n}}", `\\frac{${agrupado(apotema)}}{\\cos${medio}}`, radio)
      : resultado("R", deLado("sin"), conLado("sin"), radio) },
    apotema: { regla: "apotema", tex: r.dato === "radio"
      ? resultado("a_p", "R\\,\\cos\\frac{180^\\circ}{n}", `${agrupado(radio)}\\cdot\\cos${medio}`, apotema)
      : resultado("a_p", deLado("tan"), conLado("tan"), apotema) },
  };
  return [
    { regla: "central", tex: `\\alpha=\\frac{360^\\circ}{n}=\\frac{360^\\circ}{${n}}${igual(giro)}${gradosLatex(giro)}` },
    { regla: "interior", tex: enLineas("\\beta&=\\frac{(n-2)\\cdot 180^\\circ}{n}", `&=\\frac{${n - 2}\\cdot 180^\\circ}{${n}}${igual(interior)}${gradosLatex(interior)}`) },
    ...(["lado", "apotema", "radio"] as const).filter((k) => k !== r.dato).map((k) => pasos[k]),
    { regla: "perimetro", tex: `P=n\\cdot l=${n}\\cdot ${L}=${cifra(P)}` },
    { regla: "area", tex: resultado("S", "\\frac{P\\cdot a_p}{2}", `\\frac{${agrupado(P)}\\cdot ${agrupado(apotema)}}{2}`, S) },
  ];
}

/** Las reglas de un polígono de más de tres lados, o de uno regular. */
export function desarrolloPoligono(p: PoligonoFigura, f: Figura): readonly Desarrollo[] {
  const reg = regularDe(p), v = p.vertices, n = v.length, N = p.nombres;
  if (reg && n !== 4) return deRegular(reg);
  if (clasificarPoligono(v) === "cruzado") return [];
  const l = ladosPoligono(p), S = areaPoligono(p), nombre = (i: number, j = i + 1): string => `${N[i % n]}${N[j % n]}`;
  const sale: Desarrollo[] = n <= VERTICES_MAXIMOS
    ? [{ regla: "perimetro", tex: enLineas(`P&=${l.map((_, i) => nombre(i)).join("+")}`, `&=${l.map(cifra).join("+")}`, igualA(suma(l))) }] : [];
  if (n > 4) sale.push({ regla: "suma", tex: `(n-2)\\cdot 180^\\circ=${n - 2}\\cdot 180^\\circ=${(n - 2) * 180}^\\circ` });

  const tipo = n === 4 ? clasificarCuadrilatero(p) : null;
  const [h] = tipo ? alturasDe(p, null) : [], alto = h && distancia(v[h.desde], h.pie);
  if (tipo === "cuadrado") sale.push({ regla: "area", tex: `S=${nombre(0)}^2=${cuadrado(l[0])}=${cifra(S)}` });
  else if (tipo === "rectangulo") sale.push({ regla: "area", tex: enLineas(`S&=${nombre(0)}\\cdot ${nombre(1)}`, `&=${agrupado(l[0])}\\cdot ${agrupado(l[1])}`, igualA(S)) });
  else if (tipo === "rombo" || tipo === "cometa") {
    const D = distancia(v[0], v[2]), d = distancia(v[1], v[3]);
    sale.push({ regla: "diagonal", tex: enLineas(`${nombre(0, 2)}&${medidaIgual(D)}`, `${nombre(1, 3)}&${medidaIgual(d)}`) });
    sale.push({ regla: "area", tex: resultado("S", `\\frac{${nombre(0, 2)}\\cdot ${nombre(1, 3)}}{2}`, `\\frac{${agrupado(D)}\\cdot ${agrupado(d)}}{2}`, S) });
  } else if (tipo && alto) {
    const i = N.indexOf(N[v.indexOf(h.base[0])]), grado = gradosPoligono(p)[h.desde];
    const vecino = tipo === "paralelogramo" && (h.desde + 1) % 4 === i ? h.desde : (h.desde + 3) % 4, inclinado = l[vecino];
    if (tipo === "paralelogramo" && !seguroIguales(grado, entero(90))) sale.push({ regla: "altura", tex: enLineas(
      `h&=${nombre(vecino)}\\cdot\\sin ${N[i]}`, `&=${agrupado(inclinado)}\\cdot\\sin ${gradosLatex(gradosPoligono(p)[i].n)}`, igualA(alto)) });
    if (tipo === "paralelogramo") sale.push({ regla: "area", tex: enLineas(`S&=${nombre(i)}\\cdot h`, `&=${agrupado(l[i])}\\cdot ${agrupado(alto)}`, igualA(S)) });
    else {
      sale.push({ regla: "altura", tex: `h${medidaIgual(alto)}` });
      sale.push({ regla: "area", tex: resultado("S", `\\frac{${nombre(i)}+${nombre(i + 2)}}{2}\\cdot h`, `\\frac{${cifra(l[i])}+${cifra(l[(i + 2) % 4])}}{2}\\cdot ${agrupado(alto)}`, S) });
    }
  } else if (n <= VERTICES_MAXIMOS && n > 0) {
    // Triángulos con vértice común en el primero; en un polígono cóncavo alguno puede quedar fuera.
    const trozos = clasificarPoligono(v) === "convexo" ? v.slice(1, -1).map((_, i) => ({ nombre: `${N[0]}${N[i + 1]}${N[i + 2]}`, S: area([v[0], v[i + 1], v[i + 2]]) })) : [];
    if (trozos.length) sale.push({ regla: "area", tex: enLineas(
      ...trozos.map((q) => `S_{${q.nombre}}&${medidaIgual(q.S)}`), `S&=${trozos.map((q) => cifra(q.S)).join("+")}`, igualA(S)) });
    else sale.push({ regla: "area", tex: enLineas("S&=\\tfrac12\\left|\\textstyle\\sum(x_i\\,y_{i+1}-x_{i+1}\\,y_i)\\right|", igualA(S)) });
  }
  if ((tipo === "cuadrado" || tipo === "rectangulo") && f.rectas.some((r) => r.clase === "diagonal" && r.desde?.figura === N))
    sale.push({ regla: "pitagoras", tex: enLineas(`${nombre(0, 2)}&=\\sqrt{${nombre(0)}^2+${nombre(1)}^2}`, `&=\\sqrt{${cuadrado(l[0])}+${cuadrado(l[1])}}`, igualA(distancia(v[0], v[2]))) });
  return sale;
}
const medidaIgual = (v: Valor): string => { const s = medidaLatex(v); return s.startsWith("\\approx") ? s : `=${s}`; };
