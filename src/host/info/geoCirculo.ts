import { medirArco } from "../../geometria/circulos";
import type { AnguloFigura, ArcoFigura, CirculoFigura, Figura, RectaFigura } from "../../geometria/contratos";
import type { Desarrollo } from "../../geometria/desarrollo";
import { arcoLatex, desarrolloArco, desarrolloInscrito, desarrolloTangencia, tangenciasDe } from "../../geometria/desarrolloCirculo";
import { conPiLatex, gradosLatex, medidaLatex } from "../../geometria/medidaLatex";
import { distancia, distancia2 } from "../../geometria/medidas";
import type { ColoresGeo } from "../../geometria/renderGeo";
import { entero, entre, menos, por, raiz, type Valor } from "../../geometria/surdo";
import { t } from "../../i18n";
import type { Fila, Seccion } from "./secciones";

const grados = (v: Valor): string => `${v.x ? "" : "\\approx "}${gradosLatex(v.n)}`;
const sobre = (nombres: readonly string[]): string => `\\overline{${nombres.join("")}}`;

export function seccionCorona(c: CirculoFigura, menor: Valor, color: string): Seccion {
  const T = t().geo, cuadrado = (v: Valor): Valor => por(v, v);
  return {
    prosa: `${T.circulo.corona} · ${c.centro}`, color,
    filas: [
      { tex: "R", valor: medidaLatex(c.radio) }, { tex: "r", valor: medidaLatex(menor) },
      { rotulo: T.area, tex: "\\pi(R^2-r^2)", valor: medidaLatex(menos(cuadrado(c.radio), cuadrado(menor)), true) },
    ],
  };
}

function deArco(a: ArcoFigura, color: string): Seccion {
  const T = t().geo, E = t().espacio.nombres, m = medirArco(a), nombres = a.nombres?.join("") ?? "";
  return {
    ...(a.clase === "arco" && nombres ? { titulo: arcoLatex(nombres) } : { prosa: [T.circulo[a.clase], nombres].filter(Boolean).join(" · ") }), color,
    filas: [
      { rotulo: T.clasesAngulo.central[0], valor: grados(a.grados) },
      { rotulo: a.clase === "arco" ? E.longitud : T.circulo.arco, valor: medidaLatex(m.longitud, true) },
      ...(m.area ? [{ rotulo: T.perimetro, valor: conPiLatex(m.perimetro) }, { rotulo: T.area, valor: conPiLatex(m.area) }] : []),
      ...(a.clase === "sector" ? [] : [{ rotulo: T.circulo.cuerda, valor: medidaLatex(m.cuerda) }]),
    ],
  };
}

function deCuerda(r: RectaFigura, c: CirculoFigura, color: string | null): Seccion {
  const T = t().geo, largo2 = distancia2(r.a, r.b), nombre = r.clase === "diametro" ? T.diametro : T.circulo.cuerda;
  return {
    ...(r.extremos ? { titulo: sobre(r.extremos) } : { prosa: nombre }), color,
    filas: [
      ...(r.extremos ? [{ rotulo: t().espacio.nombres.tipo, prosa: nombre }] : []),
      { rotulo: t().espacio.nombres.longitud, valor: medidaLatex(distancia(r.a, r.b)) },
      ...(r.clase === "cuerda" ? [{ rotulo: T.circulo.alCentro, valor: medidaLatex(raiz(menos(por(c.radio, c.radio), entre(largo2, entero(4))))) }] : []),
    ],
  };
}

/** Las filas que un ángulo gana por estar en una circunferencia. */
export const filasAbarcadas = ({ abarca }: AnguloFigura): Fila[] => !abarca ? [] : [
  { rotulo: t().espacio.nombres.tipo, prosa: abarca.clase === "central" ? t().geo.clasesAngulo.central[0] : t().geo.circulo.inscrito },
  { rotulo: t().geo.circulo.abarcado, valor: grados(abarca.arco) },
];

export function seccionesCirculo(f: Figura, colores: ColoresGeo, color: (i: number) => string, reglas: Record<Desarrollo["regla"], string>): Seccion[] {
  const T = t().geo, deEstilo = (r: RectaFigura): string | null => r.estilo?.color !== undefined ? color(r.estilo.color) : null;
  const tangencias = tangenciasDe(f);
  const pasos = (nombre: string, lista: readonly Desarrollo[]): Seccion[] => lista.length === 0 ? [] : [{
    prosa: `${T.desarrollo} · ${nombre}`, color: null, plegable: true, filas: lista.map(({ regla, tex }) => ({ rotulo: reglas[regla], valor: tex, apilada: true })),
  }];
  const deArcos = f.arcos.map((a) => ({ a, tramo: a.nombres?.join("") ?? gradosTexto(a) }));
  return [
    ...f.arcos.map((a, i) => deArco(a, color(colores.arcos[i]))),
    ...f.rectas.flatMap((r) => r.circulo && (r.clase === "cuerda" || r.clase === "diametro") ? [deCuerda(r, r.circulo, deEstilo(r))] : []),
    ...tangencias.map((s): Seccion => ({
      ...(s.toques.length === 2 ? { titulo: s.toques.map((q) => sobre([s.por, q])).join("\\cong ") } : { prosa: `${T.circulo.tangentes} · ${s.por}` }), color: null,
      filas: [
        ...(s.toques.length === 2 ? [{ rotulo: t().espacio.nombres.tipo, prosa: T.circulo.tangentes }] : []),
        { rotulo: t().espacio.nombres.longitud, valor: medidaLatex(s.longitud) }, { rotulo: T.circulo.potencia, valor: medidaLatex(s.cuadrado) },
      ],
    })),
    ...deArcos.flatMap(({ a, tramo }) => pasos(`${T.circulo[a.clase]} ${tramo}`, desarrolloArco(a))),
    ...tangencias.flatMap((s) => pasos(`${T.circulo.tangentes} ${s.por}`, desarrolloTangencia(s, f))),
    ...f.angulos.flatMap((a) => pasos(`∠${a.nombres.join("")}`, desarrolloInscrito(a))),
  ];
}
const gradosTexto = (a: ArcoFigura): string => `${Number(a.grados.n.toFixed(2))}°`;
