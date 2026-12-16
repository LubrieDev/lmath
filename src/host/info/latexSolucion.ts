// Un punto solución en LaTeX. En texto plano `((7 - √13)/2, (7 - √13)/2)` obliga a contar
// paréntesis y la barra no distingue dividir de separar; como fracción no hay ambigüedad.
// Puro (punto → string) para probarlo sin Obsidian; lo pinta `info/plano.ts`.

import {expresionesPuntoAlgebraico,expresionExactaLatex,expresionExactaTexto} from "../../CAS/api";
import type { Solucion } from "../../CAS/api-legado";
import { aLatexE, aTextoE } from "../../CAS/api-legado";
import { formatearNumero } from "../../engine/rendering/overlay/Overlay";

/**
 * El decimal en LaTeX, con los dígitos de `formatearNumero`: cambia la composición, no la
 * precisión. La notación científica sale como potencia de diez: `1.7e-5` dentro de un par se lee
 * como si la `e` fuera el número e.
 */
export function decimalALatex(v: number): string {
  const s = formatearNumero(v);
  const m = /^(-?\d+(?:\.\d+)?)e([+-])(\d+)$/.exec(s);
  if (m === null) return s;
  const exponente = `${m[2] === "-" ? "-" : ""}${Number(m[3])}`;
  return `${m[1]}\\cdot 10^{${exponente}}`;
}

/** Una coordenada: su forma exacta cuando la hay, y el decimal solo cuando no la hay. */
const coordenadaALatex = (exacto: Solucion["exactoX"], valor: number): string =>
  exacto !== null ? aLatexE(exacto) : decimalALatex(valor);

/**
 * El par ordenado. Paréntesis escalables porque el contenido puede ser una fracción de dos pisos;
 * el `\ ` tras la coma evita que LaTeX pegue los dos elementos y vuelva la ambigüedad.
 */
export function solucionALatex(p: Solucion): string {
  if(p.presentacionAlgebraica)return `\\left(${p.presentacionAlgebraica.latex[0]},\\ ${p.presentacionAlgebraica.latex[1]}\\right)`;
  if(p.algebraico){const [x,y]=expresionesPuntoAlgebraico(p.algebraico).map(e=>expresionExactaLatex(e,{notacionLMath:true,multiplicacionImplicita:true}));return `\\left(${x},\\ ${y}\\right)`;}
  const x = coordenadaALatex(p.exactoX, p.x);
  const y = coordenadaALatex(p.exactoY, p.y);
  return `\\left(${x},\\ ${y}\\right)`;
}

/** El mismo punto en texto plano: lo que se enseña si el renderizado matemático no se completa. */
export function solucionATexto(p: Solucion): string {
  if(p.presentacionAlgebraica)return `(${p.presentacionAlgebraica.texto[0]}, ${p.presentacionAlgebraica.texto[1]})`;
  if(p.algebraico){const [x,y]=expresionesPuntoAlgebraico(p.algebraico).map(e=>expresionExactaTexto(e,{notacionLMath:true}));return `(${x}, ${y})`;}
  const x = p.exactoX !== null ? aTextoE(p.exactoX) : formatearNumero(p.x);
  const y = p.exactoY !== null ? aTextoE(p.exactoY) : formatearNumero(p.y);
  return `(${x}, ${y})`;
}

/**
 * El punto listo para cruzar entre hilos: sin el generador algebraico (estructura interna del
 * CAS), con sus coordenadas ya escritas.
 */
export function solucionTransportable(p: Solucion): Solucion {
  const { algebraico, ...resto } = p;
  if (!algebraico) return resto;
  const exprs = expresionesPuntoAlgebraico(algebraico);
  const latex = exprs.map(e => expresionExactaLatex(e, { notacionLMath: true, multiplicacionImplicita: true }));
  const texto = exprs.map(e => expresionExactaTexto(e, { notacionLMath: true }));
  return { ...resto, presentacionAlgebraica: { latex: [latex[0], latex[1]], texto: [texto[0], texto[1]] } };
}
