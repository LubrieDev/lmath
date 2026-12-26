import type { CirculoFigura, Figura, PoligonoFigura } from "./contratos";
import { cuadrado, desarrolloHeron, enLineas, factor, igualA, type Desarrollo } from "./desarrollo";
import { medidaLatex } from "./medidaLatex";
import { area, resta } from "./medidas";
import { medirTriangulo, siguientes } from "./notables";
import { entero, entre, menos, por, type Valor } from "./surdo";

const conPi = (v: Valor): string => { const s = medidaLatex(v, true); return s.startsWith("\\approx") ? `&${s}` : `&=${s}`; };

/** Lo que la hoja añade a un triángulo: sus lados por coordenadas, Herón y base por altura. */
export function areasTriangulo(p: PoligonoFigura, f: Figura): readonly Desarrollo[] {
  const V = p.nombres, m = V.map((n) => n.toLowerCase()), lados = p.resuelto?.lados ?? p.dado?.lados;
  const l = medirTriangulo([p.vertices[0], p.vertices[1], p.vertices[2]], lados).l, S = area(p.vertices), sale: Desarrollo[] = [];
  if (!lados) for (const k of [0, 1, 2]) {
    const [i, j] = siguientes(k), d = resta(p.vertices[j], p.vertices[i]);
    sale.push({ regla: "longitud", tex: enLineas(
      `${m[k]}&=\\sqrt{\\left(x_{${V[j]}}-x_{${V[i]}}\\right)^2+\\left(y_{${V[j]}}-y_{${V[i]}}\\right)^2}`,
      `&=\\sqrt{${cuadrado(d.x)}+${cuadrado(d.y)}}`, igualA(l[k])) });
  }
  const heron = desarrolloHeron(l, m);
  if (heron) sale.push(heron);
  for (const q of f.rectas) {
    const k = q.clase === "altura" && q.desde?.figura.join() === V.join() ? V.indexOf(q.desde.vertice ?? "") : -1;
    if (k < 0) continue;
    const h = entre(por(entero(2), S), l[k]), nombre = `h_{${m[k]}}`;
    sale.push({ regla: "baseAltura", tex: enLineas(`${nombre}${igualA(h)}`, `S&=\\frac{${m[k]}\\cdot ${nombre}}{2}=\\frac{${factor(l[k])}\\cdot ${factor(h)}}{2}`, igualA(S)) });
  }
  return sale;
}

export function areasCirculo({ radio, interior }: CirculoFigura): readonly Desarrollo[] {
  const r = factor(radio), r2 = por(radio, radio);
  if (interior) return [{ regla: "area", tex: enLineas("S&=\\pi\\left(R^2-r^2\\right)", `&=\\pi\\left(${cuadrado(radio)}-${cuadrado(interior)}\\right)`, conPi(menos(r2, por(interior, interior)))) }];
  return [
    { regla: "longitud", tex: enLineas("L&=2\\pi r", `&=2\\pi\\cdot ${r}`, conPi(por(entero(2), radio))) },
    { regla: "area", tex: enLineas("S&=\\pi r^2", `&=\\pi\\cdot ${cuadrado(radio)}`, conPi(r2)) },
  ];
}
