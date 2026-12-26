import type { PoligonoFigura } from "../../geometria/contratos";
import { clasificarPoligono, clasificarTriangulo } from "../../geometria/medidas";
import { clasificarCuadrilatero, regularDe } from "../../geometria/poligonos";
import { t } from "../../i18n";

/** Qué figura es, como la llama un libro: `Rombo`, `Hexágono · Regular`, `Isósceles · Rectángulo`. */
export function nombreFigura(p: PoligonoFigura): string {
  const T = t().geo, n = p.vertices.length;
  if (n === 3) {
    const clase = clasificarTriangulo(p.vertices);
    return clase ? `${T.lados[clase.lados]} · ${T.angulos[clase.angulos]}` : T.alineados;
  }
  const forma = clasificarPoligono(p.vertices), nombre = n in T.poligonos ? T.poligonos[n as keyof typeof T.poligonos] : T.poligono(n);
  if (n === 4) {
    const tipo = clasificarCuadrilatero(p);
    return !tipo ? `${T.cuadrilateros.cualquiera} · ${T.formas.cruzado}` : forma === "concavo" ? `${T.cuadrilateros[tipo]} · ${T.formas.concavo}` : T.cuadrilateros[tipo];
  }
  return `${nombre} · ${regularDe(p) ? T.regular : T.formas[forma]}`;
}
