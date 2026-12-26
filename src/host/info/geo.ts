import type { Figura, LineaFigura, PoligonoFigura, Punto, RectaFigura, TransformacionFigura } from "../../geometria/contratos";
import { coordenadaLatex, gradosLatex, medidaLatex } from "../../geometria/medidaLatex";
import {
  anguloEn, clasificarPoligono, clasificarTriangulo, coeficientesRecta, distancia, suma,
} from "../../geometria/medidas";
import { desarrolloDe, type Regla } from "../../geometria/desarrollo";
import { areasCirculo, areasTriangulo } from "../../geometria/desarrolloAreas";
import { desarrolloPoligono } from "../../geometria/desarrolloPoligono";
import { areaPoligono, diagonalesRegular, gradosPoligono, ladosPoligono, regularDe } from "../../geometria/poligonos";
import { colorAngulo, letrasDeLados, type ColoresGeo } from "../../geometria/renderGeo";
import { entero, entre, esNulo, por, surdoLatex, type Valor } from "../../geometria/surdo";
import { decimalLatex } from "../../solver/valorExacto";
import { t } from "../../i18n";
import { afinDe } from "../../geometria/transformaciones";
import { seccionesAngulos, seccionesEcuaciones } from "./geoAngulos";
import { seccionCorona, seccionesCirculo } from "./geoCirculo";
import { seccionesRelaciones } from "./geoRelaciones";
import { simboloLinea } from "../analysis/latexGeo";
import { nombreFigura } from "../analysis/nombresGeo";
import type { Fila, Seccion } from "./secciones";
import type { Hoja, PasoEscrito } from "../ui/pizarra";

const sobre = (a: string, b: string): string => `\\overline{${a}${b}}`;
const igual = (v: Valor): string => medidaLatex(v).replace(/^\\approx /, "");
const esNotable = (c: RectaFigura["clase"]): c is LineaFigura => c !== undefined && c in t().geo.lineas;
const par = (p: Punto): string => `\\left(${coordenadaLatex(p.x)},\\ ${coordenadaLatex(p.y)}\\right)`;

function lineal(k: readonly [Valor, Valor, Valor]): string {
  const termino = (v: Valor, letra: string): string => {
    if (Math.abs(v.n) < 1e-12 || esNulo(v)) return "";
    const s = surdoLatex(v) ?? decimalLatex(v.n), uno = letra !== "" && /^-?1$/.test(s) ? s.replace("1", "") : s;
    const cuerpo = v.x && v.x.length > 1 && letra ? `\\left(${uno}\\right)` : uno;
    return `${cuerpo.startsWith("-") ? "" : "+"}${cuerpo}${letra}`;
  };
  return `${termino(k[0], "x")}${termino(k[1], "y")}${termino(k[2], "")}`.replace(/^\+/, "") || "0";
}

function ecuacion(a: Punto, b: Punto): string | null {
  const k = coeficientesRecta(a, b);
  return k && `${lineal(k)}=0`;
}

/** `(x, y) → (−y, x)`: adónde va un punto cualquiera. */
function reglaDe(t: TransformacionFigura): string | null {
  const m = afinDe(t);
  return m && `(x,\\ y)\\to\\left(${lineal([m.a, m.b, m.e])},\\ ${lineal([m.c, m.d, m.f])}\\right)`;
}

/** `completo`: también los desarrollos que solo caben en la hoja, como Herón o el área de cada círculo. */
export function seccionesGeo(f: Figura, colores: ColoresGeo, color: (i: number) => string, completo = false): Seccion[] {
  const T = t().geo, E = t().espacio.nombres, campos = t().herramientas.campos;
  const angulo = (rad: number): string => gradosLatex(rad * 180 / Math.PI);
  const letras = letrasDeLados(f), puntos = [...f.puntos.values()];
  const varios = f.poligonos.length > 1;
  const nombreDe = (base: string, opuesto: string | null, figura: readonly string[]): string =>
    [base, opuesto, varios ? figura.join("") : null].filter(Boolean).join(" · ");
  const circuloDeTriangulo = (n: readonly string[], clase: "inscrito" | "circunscrito"): boolean =>
    f.circulos.some((c) => c.notable?.clase === clase && c.notable.figura.join() === n.join());

  const deTriangulo = (p: PoligonoFigura, i: number): Seccion => {
    const n = p.nombres, clase = clasificarTriangulo(p.vertices), filas: Fila[] = [];
    const lados = p.resuelto?.lados ?? p.dado?.lados ?? [0, 1, 2].map((k) => distancia(p.vertices[(k + 1) % 3], p.vertices[(k + 2) % 3]));
    filas.push({ rotulo: E.tipo, prosa: nombreFigura(p) });
    lados.forEach((v, k) => {
      const s = sobre(n[(k + 1) % 3], n[(k + 2) % 3]);
      filas.push({ tex: letras ? `${letras[k]}=${s}` : s, valor: medidaLatex(v) });
    });
    if (clase) p.vertices.forEach((v, k) => filas.push({ tex: `\\angle ${n[k]}`, valor: angulo(anguloEn(v, p.vertices[(k + 1) % 3], p.vertices[(k + 2) % 3])) }));
    filas.push({ rotulo: T.perimetro, valor: medidaLatex(suma(lados)) }, { rotulo: T.area, valor: medidaLatex(areaPoligono(p)) });
    if (clase && circuloDeTriangulo(n, "inscrito")) filas.push({ rotulo: T.semiperimetro, valor: medidaLatex(entre(suma(lados), entero(2))) });
    for (const r of f.rectas) {
      if (r.desde?.figura.join() === n.join() && esNotable(r.clase) && (r.clase !== "apotema" && r.clase !== "radio" || r.rotulo))
        filas.push({ tex: simboloLinea(r.clase, r.desde.vertice), valor: medidaLatex(distancia(r.a, r.b)) });
    }
    return { titulo: `\\triangle ${n.join("")}`, color: color(colores.poligonos[i]), filas };
  };
  const dePoligono = (p: PoligonoFigura, i: number): Seccion => {
    if (p.vertices.length === 3) return deTriangulo(p, i);
    const clase = clasificarPoligono(p.vertices), lados = ladosPoligono(p), n = p.nombres, reg = regularDe(p), v = p.vertices;
    const filas: Fila[] = [{ rotulo: E.tipo, prosa: nombreFigura(p) }];
    if (reg) {
      const central = 360 / reg.n;
      filas.push(
        { rotulo: campos.lado, valor: `l=${igual(reg.lado)}` }, { rotulo: T.lineas.apotema[0], valor: `a_p=${igual(reg.apotema)}` }, { rotulo: E.radio, valor: `R=${igual(reg.radio)}` },
        { rotulo: T.clasesAngulo.interior[0], valor: gradosLatex(180 - central) }, { rotulo: T.clasesAngulo.exterior[0], valor: gradosLatex(central) },
        { rotulo: T.clasesAngulo.central[0], valor: gradosLatex(central) },
        { rotulo: T.lineas.diagonal[1], valor: `\\frac{n(n-3)}{2}=${reg.n * (reg.n - 3) / 2}` },
      );
      if (f.rectas.some((r) => r.clase === "diagonal" && r.desde?.figura === n))
        diagonalesRegular(reg).forEach((d, k, todas) => filas.push({ tex: todas.length > 1 ? `d_{${k + 1}}` : "d", valor: medidaLatex(d) }));
    } else {
      lados.forEach((l, k) => filas.push({ tex: sobre(n[k], n[(k + 1) % n.length]), valor: medidaLatex(l) }));
      if (clase !== "cruzado") gradosPoligono(p).forEach((g, k) => filas.push({ tex: `\\angle ${n[k]}`, valor: gradosLatex(g.n) }));
      if (n.length === 4) for (const k of [0, 1]) filas.push({ rotulo: T.lineas.diagonal[0], tex: sobre(n[k], n[k + 2]), valor: medidaLatex(distancia(v[k], v[k + 2])) });
    }
    const altura = f.rectas.find((r) => r.clase === "altura" && r.desde?.figura === n);
    if (altura) filas.push({ rotulo: T.lineas.altura[0], tex: "h", valor: medidaLatex(distancia(altura.a, altura.b)) });
    filas.push({ rotulo: T.perimetro, valor: medidaLatex(suma(lados)) });
    if (clase !== "cruzado") filas.push({ rotulo: T.area, valor: medidaLatex(areaPoligono(p)) });
    return { titulo: n.join(""), color: color(colores.poligonos[i]), filas };
  };
  const deRecta = (r: RectaFigura): Seccion => {
    const [a, b] = r.extremos ?? ["", ""], flecha = r.tipo === "recta" ? "\\overleftrightarrow" : "\\overrightarrow";
    const titulo = r.tipo === "segmento" ? sobre(a, b) : r.extremos ? `${flecha}{${a}${b}}` : r.nombre;
    const eq = ecuacion(r.a, r.b), filas: Fila[] = [];
    if (r.tipo === "segmento") filas.push({ rotulo: E.longitud, valor: medidaLatex(distancia(r.a, r.b)) });
    if (eq && r.tipo !== "segmento") filas.push({ rotulo: campos.ecuacion, valor: eq });
    return {
      ...(titulo ? { titulo: r.nombre && titulo !== r.nombre ? `${r.nombre}:\\ ${titulo}` : titulo } : r.clase === "tangente" ? { prosa: [T.circulo.tangente, puntos.find((p) => p.en === r.a)?.nombre].filter(Boolean).join(" · ") } : { prosa: r.clase === "mediatriz" || r.clase === "euler" ? T.lineas[r.clase][0] : r.pie ? T.perpendicular : T.paralela }),
      color: r.estilo?.color !== undefined ? color(r.estilo.color) : null, filas,
    };
  };
  const deTransformacion = (s: TransformacionFigura): Seccion => {
    const nombre = (v: readonly string[]): string => s.circulo ? `\\odot ${v[0]}` : v.length === 2 ? sobre(v[0], v[1]) : v.join("");
    const p = f.poligonos.findIndex((x) => x.fila === s.fila), c = f.circulos.findIndex((x) => x.fila === s.fila), k = s.razon && medidaLatex(s.razon.n < 0 ? por(entero(-1), s.razon) : s.razon);
    const eje = s.eje && ecuacion(s.eje.a, s.eje.b), regla = reglaDe(s), k2 = s.razon && medidaLatex(por(s.razon, s.razon)), veces = (v: string): string => v.replace(/^(\\approx )?/, "$1\\times ");
    return {
      titulo: `${nombre(s.objeto)}\\to ${nombre(s.imagen)}`, color: p >= 0 ? color(colores.poligonos[p]) : c >= 0 ? color(colores.circulos[c]) : null,
      filas: [
        { rotulo: E.tipo, prosa: T.transformaciones[s.clase] },
        ...(s.vector ? [{ rotulo: campos.vector, valor: par(s.vector) }] : []), ...(s.centro ? [{ rotulo: T.centros.centro, valor: par(s.centro) }] : []),
        ...(s.grados ? [{ rotulo: campos.angulo, valor: gradosLatex(s.grados.n) }] : []), ...(eje ? [{ rotulo: campos.eje, valor: eje }] : []),
        ...(s.razon ? [{ rotulo: T.razon, valor: medidaLatex(s.razon) }] : []),
        ...(regla ? [{ rotulo: T.regla, valor: regla, apilada: true }] : []),
        ...(k && s.objeto.length > 1 ? [{ rotulo: s.objeto.length > 2 ? T.perimetro : E.longitud, valor: veces(k) }] : k && s.circulo ? [{ rotulo: E.radio, valor: veces(k) }] : []),
        ...(k2 && (s.objeto.length > 2 || s.circulo) ? [{ rotulo: T.area, valor: veces(k2) }] : []),
        ...(s.objeto.length > 1 || s.circulo ? [{ rotulo: s.razon ? T.conserva.semejanza : T.conserva.isometria }] : []),
      ],
    };
  };
  const reglas: Record<Regla, string> = {
    ...T.reglas, interior: T.clasesAngulo.interior[0], central: T.clasesAngulo.central[0], lado: campos.lado, apotema: T.lineas.apotema[0],
    radio: E.radio, altura: T.lineas.altura[0], diagonal: T.lineas.diagonal[1], perimetro: T.perimetro, area: T.area, circunscrito: T.circulos.circunscrito, inscrito: T.circulos.inscrito,
    longitud: E.longitud, inscritoAngulo: T.circulo.inscrito,
    heron: t().procedimiento.heron, baseAltura: t().procedimiento.baseAltura,
  };
  const conAreas = (p: PoligonoFigura, d: ReturnType<typeof desarrolloDe>) => !completo ? d
    : [...d, ...areasTriangulo(p, f).filter((x) => x.regla !== "heron" || !d.some((y) => y.regla === "heron"))];
  const pasosDe = (p: PoligonoFigura) => p.vertices.length === 3 && !p.dado ? clasificarTriangulo(p.vertices) ? conAreas(p, desarrolloDe(p, f)) : [] : desarrolloPoligono(p, f);
  const desarrollo = (p: PoligonoFigura): Seccion => ({
    prosa: nombreDe(T.desarrollo, null, p.nombres), color: null, plegable: true,
    filas: pasosDe(p).map(({ regla, tex }) => ({ rotulo: reglas[regla], valor: tex, apilada: true })),
  });
  const deCirculos = !completo ? [] : f.circulos.filter((c) => !c.imagen).map((c): Seccion => ({
    prosa: `${T.desarrollo} · ${c.notable ? nombreDe(T.circulos[c.notable.clase], c.notable.opuesto, c.notable.figura) : `⊙${c.centro ?? ""}`}`, color: null, plegable: true,
    filas: areasCirculo(c).map(({ regla, tex }) => ({ rotulo: reglas[regla], valor: tex, apilada: true })),
  }));
  return [
    ...seccionesEcuaciones(f),
    ...seccionesRelaciones(f),
    ...f.poligonos.flatMap((p, i) => p.imagen ? [] : [dePoligono(p, i)]),
    ...f.transformaciones.map(deTransformacion),
    ...f.poligonos.filter((p) => !p.imagen).map(desarrollo).filter((s) => s.filas.length > 0),
    ...deCirculos,
    ...puntos.flatMap(({ nombre, en, notable: q }): Seccion[] => !q ? [] : [{
      prosa: nombreDe(T.centros[q.centro], q.opuesto, q.figura), color: null,
      filas: [{ tex: nombre, valor: par(en) }, { rotulo: T.propiedades[q.centro] }],
    }]),
    ...f.circulos.flatMap((c, i): Seccion[] => c.imagen ? [] : [c.interior ? seccionCorona(c, c.interior, color(colores.circulos[i])) : ({
      ...(c.notable ? { prosa: nombreDe(T.circulos[c.notable.clase], c.notable.opuesto, c.notable.figura) } : { titulo: `\\odot ${c.centro}` }), color: color(colores.circulos[i]),
      filas: [
        { rotulo: E.radio, valor: medidaLatex(c.radio) },
        { rotulo: T.diametro, valor: medidaLatex(por(entero(2), c.radio)) },
        { rotulo: E.longitud, valor: medidaLatex(por(entero(2), c.radio), true) },
        { rotulo: T.area, valor: medidaLatex(por(c.radio, c.radio), true) },
      ],
    })]),
    ...seccionesAngulos(f, (a) => color(colorAngulo(f, colores, a))),
    ...seccionesCirculo(f, colores, color, reglas),
    ...f.rectas.filter((r) => (!r.clase && !r.imagen) || r.clase === "mediatriz" || r.clase === "euler" || (r.clase === "tangente" && !r.cuadrado)).map(deRecta).filter((s) => s.filas.length > 0),
    ...(puntos.some((p) => !p.notable && !p.extremo) ? [{ prosa: T.puntos, color: null, filas: puntos.filter((p) => !p.notable && !p.extremo).map((p) => ({ tex: p.nombre, valor: par(p.en) })) }] : []),
  ];
}

/** Todos los desarrollos de la figura, uno detrás de otro, para leerlos en grande. */
export function hojaGeo(secciones: readonly Seccion[]): Hoja {
  const de = secciones.filter((s) => s.plegable && s.filas.length > 0), prefijo = `${t().geo.desarrollo} · `;
  return { clave: 0, titulo: "", pasos: de.flatMap((s) => s.filas.map(({ rotulo, tex, valor }, i): PasoEscrito => ({
    tex: valor ?? tex ?? "", ...(rotulo ? { textos: [rotulo] } : {}), ...(i === 0 && de.length > 1 && s.prosa?.startsWith(prefijo) ? { apartado: s.prosa.slice(prefijo.length) } : {}),
  }))) };
}
