import type {
  AnguloFigura, ArcoFigura, Aviso, CirculoFigura, CirculoNotable, Declaracion, ErrorGeo, Figura, LineaFigura, MitadFigura, PoligonoFigura, Punto, PuntoFigura, RectaFigura,
  ComparacionFigura, EcuacionFigura, TalesFigura, TransformacionFigura, TransportadorFigura,
  RefCurva, RefRecta, Vertices,
} from "./contratos";
import { despejarTriangulos } from "./algebraTriangulos";
import { medidasLibres } from "./arrastreMedidas";
import { colocarMedidos, girar, GIRO_MAXIMO, gradosEntre, haciaIzquierda, opuestoA } from "./angulos";
import { escritoLatex, leerGrados, medidaAngulo } from "./grados";
import { evaluar, leerLineal, letrasDe, plantear, resolverSistema, sumarLineal, type Igualdad, type Lineal } from "./incognitas";
import { absoluto, entero, entre, esNulo, mas, menos, por, type Valor } from "./surdo";
import { clasificarTriangulo, distancia } from "./medidas";
import { anguloEnCirculo, barrido, corteCirculos, corteRecta, estaEn, MEDIA_VUELTA, puntoEnVuelta, toquesDesde, tramoEntre, vuelta } from "./circulos";
import { comparada, comparar, hueco } from "./comparacion";
import { estrena } from "./lectura";
import { centroDe, circuloDe, fraccionPie, medirTriangulo, siguientes, type Triangulo } from "./notables";
import { gradosLatex } from "./medidaLatex";
import {
  alturasDe, circuloPoligono, combinar, cruceDiagonales, diagonalesPerpendiculares, elegirFigura, gradosPoligono, regularDe,
} from "./poligonos";
import { LADOS_MAXIMOS, resolverCuadrilatero, resolverRegular } from "./resolverPoligono";
import { resolverTriangulo } from "./resolverTriangulo";
import { afinDe, aplicar, objetoDe, type Movimiento } from "./transformaciones";

const LETRAS = ["\\alpha", "\\beta", "\\gamma", "\\delta", "\\varepsilon", "\\theta", "\\varphi", "\\omega"];
const EPS = 1e-12;

export interface Lector {
  /** El valor de una expresión con los parámetros puestos, o `null` si no es un número. */
  readonly valorDe: (texto: string) => Valor | null;
  readonly usaParametros: (texto: string) => boolean;
  /** Coordenadas nuevas de un punto o, en una circunferencia, sus grados. */
  readonly movidos: ReadonlyMap<string, readonly Valor[]>;
  /** Cambia al otro triángulo cuando los datos valen para dos. */
  readonly otroTriangulo?: boolean;
}

const cruz = (ax: Valor, ay: Valor, bx: Valor, by: Valor): Valor => menos(por(ax, by), por(ay, bx));
const sumar = (a: Punto, dx: Valor, dy: Valor): Punto => ({ x: mas(a.x, dx), y: mas(a.y, dy) });

/** Paralelas demostradas o, sin forma exacta, indistinguibles en coma flotante. */
const nulo = (v: Valor, escala: number): boolean => v.x ? esNulo(v) : Math.abs(v.n) <= EPS * escala;

/** De lo escrito a la figura. Cada objeto espera a que existan los puntos y rectas de los que depende. */
/** `todas` son las líneas del bloque cuando `declaraciones` es solo un paso de su construcción. */
export function construir(escritas: readonly Declaracion[], lector: Lector, lineas = escritas): Figura {
  const despejados = despejarTriangulos(lineas, lector), hallada = (d: Declaracion): Declaracion => despejados.cambio.get(d) ?? d;
  const rotulos = new Map([...despejados.rotulos].map(([d, r]) => [hallada(d), r]));
  const declaraciones = escritas.map(hallada), todas = lineas.map(hallada);
  const movible = (d: Declaracion): boolean => escritas.includes(d) && medidasLibres(d, lector);
  const puntos = new Map<string, PuntoFigura>(), nombradas = new Map<string, { a: Punto; b: Punto }>(), sinCorte: string[] = [];
  const rectas: { i: number; r: RectaFigura }[] = [], poligonos: PoligonoFigura[] = [], circulos: CirculoFigura[] = [];
  const angulos: AnguloFigura[] = [], mitades: MitadFigura[] = [], transformaciones: TransformacionFigura[] = [], comparaciones: ComparacionFigura[] = [], tales: TalesFigura[] = [], arcos: ArcoFigura[] = [], transportadores: TransportadorFigura[] = [], sinToque: string[] = [], fuera = new Set<string>(), avisos = new Set<Aviso>();
  let error: ErrorGeo | null = null;
  const ecuaciones: EcuacionFigura[] = despejados.ecuaciones.filter((e) => declaraciones.some((d) => d.fila === e.fila));
  const fallar = (e: ErrorGeo): true => { error ??= e; return true; };
  if (despejados.sinSolucion) fallar({ tipo: "sinSolucion", linea: despejados.sinSolucion.escrita });
  const en = (n: string): Punto | null => puntos.get(n)?.en ?? null;
  const recta = (r: RefRecta): { a: Punto; b: Punto } | null => {
    if ("nombre" in r) return nombradas.get(r.nombre) ?? null;
    const a = en(r.puntos[0]), b = en(r.puntos[1]);
    return a && b && { a, b };
  };
  const declarados = new Set(declaraciones.flatMap((d) => conVertices(d) ? d.vertices : [...estrena(d), ...("nombre" in d && d.nombre ? [d.nombre] : []), ...(d.tipo === "cuerda" && d.diametro && d.de ? d.de : [])]));
  const definidos = new Set(declaraciones.flatMap((d) => conVertices(d) && !(d.tipo === "cuadrilatero" && !d.datos.length) ? d.vertices : estrena(d)));
  const cerradas = new Map(declaraciones.flatMap((d): [Declaracion, Vertices][] => {
    if (d.tipo === "poligono" || conVertices(d)) return [[d, d.vertices]];
    const n = d.tipo === "regular" ? lector.valorDe(d.lados!)?.n ?? 0 : 0;
    if (!Number.isInteger(n) || n < 3 || n > LADOS_MAXIMOS) return [];
    const letras = letrasLibres(n, declarados);
    letras.forEach((l) => declarados.add(l));
    return [[d, letras]];
  }));
  const figuras = [...cerradas.values()];
  const imagenes = declaraciones.flatMap((d) => d.tipo === "transformacion" && d.imagen.length > 2 ? [d.imagen] : d.tipo === "comparar" && d.crea ? [d.figuras[1]] : []);
  const medir = (p: PoligonoFigura): Triangulo => medirTriangulo([p.vertices[0], p.vertices[1], p.vertices[2]], p.resuelto?.lados ?? p.dado?.lados);
  const partir = (de: readonly [string, string], a: Punto, b: Punto, punto: string | null): Punto => {
    const previa = mitades.findIndex((m) => m.de.every((n) => de.includes(n)));
    if (previa < 0) mitades.push({ de, a, b, en: combinar(a, b, entre(entero(1), entero(2))), punto });
    else if (punto && !mitades[previa].punto) mitades[previa] = { ...mitades[previa], punto };
    return mitades[previa < 0 ? mitades.length - 1 : previa].en;
  };
  for (const d of declaraciones)
    if ((d.tipo === "circulo" || d.tipo === "corona") && !declarados.has(d.centro))
      puntos.set(d.centro, { nombre: d.centro, en: { x: entero(0), y: entero(0) }, dado: true, movible: false });

  const ORIGEN = "O";
  if (!declarados.has(ORIGEN) && !puntos.has(ORIGEN) && declaraciones.some((d) => d.tipo === "transformacion" && "centro" in d.con && d.con.centro === ORIGEN))
    puntos.set(ORIGEN, { nombre: ORIGEN, en: { x: entero(0), y: entero(0) }, dado: true, movible: false });

  const usadas = new Set(declaraciones.flatMap((d) => d.tipo === "medidos" ? d.nombres.flatMap((n) => n ?? []) : d.tipo === "angulo" && d.nombre ? [d.nombre] : []));
  const libres = LETRAS.filter((l) => !usadas.has(l));
  const letras = new Map<Declaracion, string>();
  let k = 0;
  for (const d of declaraciones) if (d.tipo === "angulo") letras.set(d, d.nombre ?? libres[k] ?? `\\alpha_{${k - libres.length + 1}}`), k += d.nombre ? 0 : 1;

  const nombreCentro = (clase: CirculoNotable, opuesto: string | null, figura: Vertices): string | null => {
    const propio = ({ circunscrito: "circuncentro", inscrito: "incentro", exinscrito: "exincentro", nuevePuntos: null } as const)[clase];
    const c = declaraciones.find((c) => c.tipo === "centro" && (c.centro === propio || (c.centro === "centro" && opuesto === null && propio)) && c.opuesto === opuesto && elegirFigura(c, figuras, imagenes) === figura);
    return c && "nombre" in c ? c.nombre : null;
  };
  const ponerPie = (nombre: string | null, pie: Punto): void => {
    if (!nombre) return;
    if (definidos.has(nombre)) comprobar.push({ nombre, en: pie });
    else if (puntos.has(nombre)) fallar({ tipo: "repetido", nombre });
    else puntos.set(nombre, { nombre, en: pie, dado: false, movible: false });
  };

  const conDatos = (d: Declaracion): d is ConVertices => (d.tipo === "triangulo" || d.tipo === "cuadrilatero") && d.datos.length > 0;
  /** Una figura dada por sus medidas se coloca junto a la que se compara con ella: `null` si esa aún no está. */
  const correr = (d: ConVertices, v: readonly Punto[]): readonly Punto[] | null => {
    const i = todas.indexOf(d);
    for (const c of todas) {
      if (c.tipo !== "comparar" || c.crea) continue;
      const propia = c.figuras.find((f) => f.every((n) => d.vertices.includes(n)));
      const fijas = !propia ? [] : c.figuras.filter((f) => !f.some((n) => d.vertices.includes(n)) &&
        f.every((n) => todas.some((q, j) => (q.tipo === "punto" && q.nombre === n) || (j < i && conDatos(q) && q.vertices.includes(n)))));
      if (!fijas.length) continue;
      const ps = puntosDe(fijas.flat());
      if (!ps) return null;
      const dx = hueco([...ps.map((p) => p.en), ...poligonos.flatMap((p) => p.vertices)], v);
      return v.map((p) => sumar(p, dx, entero(0)));
    }
    return v;
  };

  const pedidos = declaraciones.filter((d) => d.tipo === "circulo" || d.tipo === "circuloNotable");
  let porLlegar = pedidos.length;
  const ponerCirculo = (c: CirculoFigura): true => { circulos.push(c); porLlegar--; return true; };
  /** La nombrada por su centro, la única o la única que pasa por esos puntos; `null` si aún no se sabe. */
  const circuloPara = (centro: string | null, pasan: readonly Punto[]): CirculoFigura | null => {
    const hechos = circulos.filter((c) => !c.interior && (centro === null ? !c.imagen : c.centro === centro));
    if (centro !== null && hechos.length === 1 && pedidos.filter((d) => d.tipo === "circulo" && d.centro === centro).length <= 1) return hechos[0];
    if (porLlegar > 0) return null;
    if (hechos.length <= 1) return hechos[0] ?? null;
    const suyos = pasan.length ? hechos.filter((c) => pasan.every((p) => estaEn(c, p))) : [];
    return suyos.length === 1 ? suyos[0] : null;
  };
  /** Los puntos ya resueltos, o `null` si falta alguno. */
  const puntosDe = (nombres: readonly string[]): PuntoFigura[] | null => {
    const ps = nombres.map((n) => puntos.get(n));
    return ps.every((p): p is PuntoFigura => p !== undefined) ? ps : null;
  };
  const todosEn = (c: CirculoFigura, ps: readonly PuntoFigura[]): boolean => {
    const lejos = ps.filter((p) => !estaEn(c, p.en));
    lejos.forEach((p) => fuera.add(p.nombre));
    return lejos.length === 0;
  };

  /** `false` si aún falta algo de lo que depende. */
  const resolver = (d: Declaracion, i: number): boolean => {
    const { estilo, escrita } = d;
    const ponerRecta = (r: Omit<RectaFigura, "estilo" | "escrita">): true => {
      rectas.push({ i, r: { ...r, estilo, escrita } });
      if (r.nombre) nombradas.set(r.nombre, { a: r.a, b: r.b });
      return true;
    };
    const ponerRadio = (hasta: string | null, centro: string | null): boolean => {
      const p = hasta === null ? null : puntos.get(hasta), c = hasta !== null && !p ? null : circuloPara(centro, p ? [p.en] : []);
      if (!c) return false;
      return (p && !todosEn(c, [p])) || ponerRecta({
        tipo: "segmento", nombre: null, extremos: hasta && c.centro ? [c.centro, hasta] : null, a: c.en, b: p?.en ?? puntoEnVuelta(c, entero(135)),
        construida: true, pie: null, clase: "radio", rotulo: "r", circulo: c, fila: d.fila,
      });
    };
    const ponerLado = (vertice: string, hasta: string): void => {
      ponerRecta({ tipo: "segmento", nombre: null, extremos: [vertice, hasta], a: en(vertice)!, b: en(hasta)!, construida: false, pie: null, clase: "ladoAngulo", fila: d.fila });
    };
    const medidaDe = (de: readonly string[]): Valor | null => angulos.find((a) => (a.giro || a.derivado) && a.nombres[1] === de[1] && de.every((n) => a.nombres.includes(n)))?.grados ?? null;
    const ponerMediatriz = (a: Punto, b: Punto, de: readonly [string, string], nombre: string | null): true => {
      const m = partir(de, a, b, null), dx = menos(b.x, a.x), dy = menos(b.y, a.y), c = sumar(m, menos(entero(0), dy), dx);
      const hay = dx.n !== 0 || dy.n !== 0;
      return !hay || ponerRecta({ tipo: "recta", nombre, extremos: null, a: m, b: c, construida: true, pie: { en: m, hacia: [c, b] }, clase: "mediatriz" });
    };
    const ponerLineas = (d: Declaracion & { readonly tipo: "lineas" }, t: Triangulo, n: Vertices, unico: number | null): true => {
      const comun = { nombre: null, extremos: null, construida: true, pie: null, clase: d.linea };
      if (d.linea === "euler") {
        const g = centroDe(t, "baricentro"), h = centroDe(t, "ortocentro"), largo = Math.hypot(h.x.n - g.x.n, h.y.n - g.y.n);
        if (largo <= 1e-9 * Math.sqrt(t.l2[0].n)) avisos.add("euler");
        else ponerRecta({ ...comun, tipo: "recta", a: g, b: h });
        return true;
      }
      for (const k of unico === null ? [0, 1, 2] : [unico]) {
        const [i, j] = siguientes(k), lado: readonly [string, string] = [n[i], n[j]], [v, p, q] = [t.v[k], t.v[i], t.v[j]];
        if (d.linea === "mediatriz") { ponerMediatriz(p, q, lado, null); continue; }
        if (d.linea === "paralelaMedia") {
          ponerRecta({ ...comun, tipo: "segmento", a: partir([n[k], n[i]], v, p, null), b: partir([n[k], n[j]], v, q, null) });
          continue;
        }
        const f = fraccionPie(t, d.linea as "altura" | "mediana" | "bisectriz", k);
        const pie = d.linea === "mediana" ? partir(lado, p, q, d.nombre) : nulo(f, 1) ? p : nulo(menos(f, entero(1)), 1) ? q : combinar(p, q, f);
        ponerRecta({
          ...comun, tipo: "segmento", a: v, b: pie, parte: d.linea === "bisectriz" ? [p, q] : undefined,
          pie: d.linea === "altura" ? { en: pie, hacia: [v, f.n > 0.5 ? p : q] } : null, desde: { figura: n, vertice: n[k] },
        });
        if (d.linea === "altura") {
          const prolongar = (a: Punto, b: Punto): void => { ponerRecta({ ...comun, tipo: "segmento", a, b, clase: "prolongacion" }); };
          if (pie !== p && pie !== q && (f.n < 0 || f.n > 1)) prolongar(f.n < 0 ? p : q, pie);
          if (declaraciones.some((c) => c.tipo === "centro" && c.centro === "ortocentro" && elegirFigura(c, figuras, imagenes) === n)) {
            const h = centroDe(t, "ortocentro"), dx = pie.x.n - v.x.n, dy = pie.y.n - v.y.n;
            const s = ((h.x.n - v.x.n) * dx + (h.y.n - v.y.n) * dy) / (dx * dx + dy * dy);
            if (s < -1e-9 || s > 1 + 1e-9) prolongar(s < 0 ? v : pie, h);
          }
        }
        ponerPie(d.nombre, pie);
      }
      return true;
    };
    const ponerDePoligono = (d: Declaracion & { readonly tipo: "centro" | "circuloNotable" | "lineas" | "angulos" }, p: PoligonoFigura, k: number | null): true => {
      const v = p.vertices, n = v.length, reg = regularDe(p), nombres = p.nombres;
      const comun = { nombre: null, extremos: null, construida: true, pie: null } as const;
      const omitir = (aviso: Aviso): true => {
        avisos.add(aviso);
        if ("nombre" in d && d.nombre && !puntos.has(d.nombre)) sinPunto.add(d.nombre);
        return true;
      };
      const todos = v.map((_, i) => i);
      if (d.tipo === "centro") {
        const c = d.centro === "centro" ? reg && { en: reg.centro } : circuloPoligono(p, d.centro === "circuncentro" ? "circunscrito" : "inscrito");
        if (!c) return omitir(d.centro === "centro" ? "sinRegular" : d.centro === "circuncentro" ? "sinCircunscrito" : "sinInscrito");
        puntos.set(d.nombre, { nombre: d.nombre, en: c.en, dado: false, movible: false, notable: { centro: d.centro, opuesto: null, figura: nombres } });
        return true;
      }
      if (d.tipo === "circuloNotable") {
        const clase = d.clase as "circunscrito" | "inscrito", c = circuloPoligono(p, clase);
        if (!c) porLlegar--;
        if (!c) return omitir(clase === "circunscrito" ? "sinCircunscrito" : "sinInscrito");
        return ponerCirculo({ ...c, centro: nombreCentro(clase, null, nombres), estilo, fila: d.fila, notable: { clase, opuesto: null, figura: nombres } });
      }
      if (d.tipo === "angulos") {
        if (d.clase === "central") {
          if (!reg) return omitir("sinRegular");
          const nombre = nombreCentro("circunscrito", null, nombres) ?? "\\cdot", cuales = d.una ? [0] : todos;
          for (const i of d.una ? [0, 1] : todos) ponerRecta({ ...comun, tipo: "segmento", a: reg.centro, b: v[i], clase: "radio" });
          for (const i of cuales) angulos.push({
            letra: gradosLatex(360 / n), nombres: [nombres[i], nombre, nombres[(i + 1) % n]], vertice: reg.centro, lados: [v[i], v[(i + 1) % n]], estilo, clase: d.clase,
          });
          return true;
        }
        const grados = gradosPoligono(p), menor = Math.min(...todos.map((i) => distancia(v[i], v[(i + 1) % n]).n));
        for (const i of todos) {
          const ant = v[(i + n - 1) % n], sig = v[(i + 1) % n], g = grados[i].n, comunAngulo = { vertice: v[i], estilo, clase: d.clase };
          if (d.clase === "interior") {
            angulos.push({ ...comunAngulo, letra: gradosLatex(g), nombres: [nombres[(i + n - 1) % n], nombres[i], nombres[(i + 1) % n]], lados: [ant, sig], ...(g > 180 ? { mayor: true } : {}) });
          } else if (g < 180) {
            const fin = combinar(ant, v[i], { n: 1 + 0.4 * menor / distancia(ant, v[i]).n, x: null });
            ponerRecta({ ...comun, tipo: "segmento", a: v[i], b: fin, clase: "prolongacion" });
            angulos.push({ ...comunAngulo, letra: gradosLatex(180 - g), nombres: [nombres[i], nombres[i], nombres[(i + 1) % n]], lados: [fin, sig] });
          }
        }
        return true;
      }
      const desde = (i: number): { figura: Vertices; vertice: string } => ({ figura: nombres, vertice: nombres[i] });
      switch (d.linea) {
        case "apotema": case "radio": {
          if (!reg) return omitir("sinRegular");
          const cuales = k !== null ? [k] : !d.una ? todos : [d.linea === "radio" ? 1 : 0];
          for (const i of cuales) {
            const rotulo = i === cuales[0] ? { rotulo: d.linea === "radio" ? "R" : "a_p" } : {}, b = d.linea === "radio" ? v[i] : combinar(v[i], v[(i + 1) % n], entre(entero(1), entero(2)));
            ponerRecta({ ...comun, ...rotulo, tipo: "segmento", a: reg.centro, b, clase: d.linea, desde: desde(i), pie: d.linea === "apotema" ? { en: b, hacia: [reg.centro, v[(i + 1) % n]] } : null });
            if (d.linea === "apotema") ponerPie(d.nombre, b);
          }
          return true;
        }
        case "diagonal": {
          const cruce = n === 4 && diagonalesPerpendiculares(p) ? cruceDiagonales(v) : null;
          for (const i of k !== null ? [k] : todos) for (const j of todos) {
            if ((k === null && j < i) || [0, 1, n - 1].includes((j - i + n) % n)) continue;
            ponerRecta({ ...comun, tipo: "segmento", a: v[i], b: v[j], clase: "diagonal", desde: desde(i), pie: cruce && i === 0 ? { en: cruce, hacia: [v[2], v[3]] } : null });
          }
          return true;
        }
        case "altura": {
          const alturas = alturasDe(p, k);
          if (!alturas.length) return omitir("sinAltura");
          for (const { desde: i, base: [a, b], pie, fraccion } of d.una || k !== null ? alturas.slice(0, 1) : alturas) {
            const fuera = fraccion < -1e-9 ? a : fraccion > 1 + 1e-9 ? b : null;
            ponerRecta({ ...comun, tipo: "segmento", a: v[i], b: pie, clase: "altura", rotulo: "h", desde: desde(i), pie: { en: pie, hacia: [v[i], fuera ?? (fraccion > 0.5 ? a : b)] } });
            if (fuera) ponerRecta({ ...comun, tipo: "segmento", a: fuera, b: pie, clase: "prolongacion" });
            ponerPie(d.nombre, pie);
          }
          return true;
        }
        default:
          for (const i of k !== null ? [k] : todos) ponerMediatriz(v[i], v[(i + 1) % n], [nombres[i], nombres[(i + 1) % n]], null);
          return true;
      }
    };
    switch (d.tipo) {
      case "punto": {
        const movido = lector.movidos.get(d.nombre), par = movido?.length === 2 ? movido : d.coordenadas.map(lector.valorDe);
        if (!par[0] || !par[1]) return fallar({ tipo: "ilegible", linea: escrita });
        const movible = !d.coordenadas.some(lector.usaParametros);
        puntos.set(d.nombre, { nombre: d.nombre, en: { x: par[0], y: par[1] }, dado: true, movible });
        return true;
      }
      case "medio": {
        const a = en(d.de[0]), b = en(d.de[1]);
        if (!a || !b) return false;
        puntos.set(d.nombre, { nombre: d.nombre, en: partir(d.de, a, b, d.nombre), dado: false, movible: false });
        return true;
      }
      case "interseccion": {
        const r = recta(d.de[0]), s = recta(d.de[1]);
        if (!r || !s) return false;
        const [rx, ry, sx, sy] = [menos(r.b.x, r.a.x), menos(r.b.y, r.a.y), menos(s.b.x, s.a.x), menos(s.b.y, s.a.y)];
        const det = cruz(rx, ry, sx, sy);
        if (nulo(det, Math.hypot(rx.n, ry.n) * Math.hypot(sx.n, sy.n))) { sinCorte.push(d.nombre); return true; }
        const t = entre(cruz(menos(s.a.x, r.a.x), menos(s.a.y, r.a.y), sx, sy), det);
        puntos.set(d.nombre, { nombre: d.nombre, en: combinar(r.a, r.b, t), dado: false, movible: false });
        return true;
      }
      case "segmento": case "recta": case "semirrecta": {
        const a = en(d.de[0]), b = en(d.de[1]);
        return !!a && !!b && ponerRecta({ tipo: d.tipo, nombre: d.nombre, extremos: d.de, a, b, construida: false, pie: null });
      }
      case "paralela": case "perpendicular": {
        const a = en(d.por), r = recta(d.a);
        if (!a || !r) return false;
        const dx = menos(r.b.x, r.a.x), dy = menos(r.b.y, r.a.y);
        const comun = { tipo: "recta", nombre: d.nombre, extremos: null, a, construida: true } as const;
        if (d.tipo === "paralela") return ponerRecta({ ...comun, b: sumar(a, dx, dy), pie: null });
        const b = sumar(a, menos(entero(0), dy), dx), d2 = mas(por(dx, dx), por(dy, dy));
        const t = entre(mas(por(menos(a.x, r.a.x), dx), por(menos(a.y, r.a.y), dy)), d2), pie = combinar(r.a, r.b, t);
        const hacia: Punto = Math.hypot(a.x.n - pie.x.n, a.y.n - pie.y.n) > EPS * Math.sqrt(d2.n) ? a : b;
        return ponerRecta({ ...comun, b, pie: d2.n > 0 ? { en: pie, hacia: [hacia, sumar(pie, dx, dy)] } : null });
      }
      case "poligono": {
        const v = d.vertices.map(en);
        if (!v.every((p): p is Punto => p !== null)) return false;
        poligonos.push({ nombres: d.vertices, vertices: v, estilo, fila: d.fila });
        return true;
      }
      case "circulo": {
        const o = en(d.centro);
        if (!o) return false;
        let radio: Valor | null;
        if ("por" in d.medida) { const p = en(d.medida.por); if (!p) return false; radio = distancia(o, p); }
        else if ("radio" in d.medida) radio = lector.valorDe(d.medida.radio);
        else { const v = lector.valorDe(d.medida.diametro); radio = v && entre(v, entero(2)); }
        if (!radio || radio.n < 0 || (radio.n === 0 && !("por" in d.medida))) return fallar({ tipo: "radio", linea: escrita });
        return ponerCirculo({ centro: d.centro, en: o, radio, estilo, fila: d.fila });
      }
      case "corona": {
        const o = en(d.centro), radios = d.radios.map(lector.valorDe);
        if (!o) return false;
        const [menor, mayor] = radios[0] && radios[1] && radios[0].n > radios[1].n ? [radios[1], radios[0]] : radios;
        if (!menor || !mayor || !(menor.n > 0) || menor.n === mayor.n) return fallar({ tipo: "radio", linea: escrita });
        circulos.push({ centro: d.centro, en: o, radio: mayor, interior: menor, estilo, fila: d.fila });
        return true;
      }
      case "enCirculo": {
        const c = circuloPara(d.circulo, []), grados = lector.movidos.get(d.nombre)?.[0] ?? leerGrados(d.grados, lector);
        if (!grados) return fallar({ tipo: "ilegible", linea: escrita });
        if (!c) return false;
        puntos.set(d.nombre, { nombre: d.nombre, en: puntoEnVuelta(c, grados), dado: true, movible: !lector.usaParametros(d.grados), circulo: c, vuelta: vuelta(grados) });
        return true;
      }
      case "arco": {
        const ponerArco = (c: CirculoFigura, a: Punto, b: Punto, grados: Valor, nombres: Vertices | null): true => {
          arcos.push({ clase: d.clase, circulo: c, en: c.en, radio: c.radio, a, b, grados, nombres, estilo, fila: d.fila });
          if (d.clase === "sector") angulos.push({
            letra: gradosLatex(grados.n), nombres: [nombres?.[0] ?? `/${i}`, c.centro ?? `/${i}`, nombres?.[nombres.length - 1] ?? "/"], vertice: c.en, lados: [b, a], estilo, clase: "central", grados,
            ...(grados.n > 180 + 1e-9 ? { mayor: true } : {}),
          });
          return true;
        };
        if ("grados" in d.entre) {
          const c = circuloPara(d.circulo, []), [desde, hasta] = d.entre.grados.map((g) => leerGrados(g, lector));
          if (!desde || !hasta) return fallar({ tipo: "ilegible", linea: escrita });
          if (!c) return false;
          const grados = vuelta(menos(hasta, desde));
          return grados.n === 0 ? fallar({ tipo: "ilegible", linea: escrita }) : ponerArco(c, puntoEnVuelta(c, desde), puntoEnVuelta(c, hasta), grados, null);
        }
        const { puntos: escritos } = d.entre, medio = escritos.length === 3 ? escritos[1] : null;
        const porCentro = medio !== null && pedidos.some((q) => q.tipo === "circulo" && q.centro === medio) ? medio : null;
        const nombres = porCentro ? [escritos[0], escritos[2]] : escritos, ps = puntosDe(nombres), c = ps && circuloPara(d.circulo ?? porCentro, ps.map((p) => p.en));
        if (!c) return false;
        if (!todosEn(c, ps)) return true;
        const { a, b, grados } = tramoEntre(c, ps[0], ps[ps.length - 1], ps.length === 3 ? ps[1] : null);
        return ponerArco(c, a.en, b.en, grados, nombres);
      }
      case "radioCirculo": return ponerRadio(d.hasta, d.circulo);
      case "cuerda": {
        const nuevos = d.diametro && d.de ? d.de.filter((n) => !definidos.has(n)) : [], dados = puntosDe((d.de ?? []).filter((n) => !nuevos.includes(n)));
        const c = dados && circuloPara(d.circulo, dados.map((p) => p.en));
        if (!c) return false;
        if (!todosEn(c, dados)) { nuevos.forEach((n) => sinPunto.add(n)); return true; }
        const comun = { tipo: "segmento", nombre: null, construida: false, pie: null, circulo: c, fila: d.fila } as const;
        const opuesto = (p: Punto): Punto => ({ x: menos(por(entero(2), c.en.x), p.x), y: menos(por(entero(2), c.en.y), p.y) });
        const izquierda = puntoEnVuelta(c, MEDIA_VUELTA);
        if (!d.de) return ponerRecta({ ...comun, extremos: null, a: izquierda, b: opuesto(izquierda), clase: "diametro", rotulo: "d" });
        for (const [k, n] of d.de.entries()) if (nuevos.includes(n)) {
          const otro = puntos.get(d.de[1 - k]), giro = otro ? otro.vuelta && vuelta(mas(otro.vuelta, MEDIA_VUELTA)) : MEDIA_VUELTA;
          puntos.set(n, { nombre: n, en: otro ? opuesto(otro.en) : izquierda, dado: false, movible: false, circulo: c, ...(giro ? { vuelta: giro } : {}) });
        }
        const [a, b] = d.de.map((n) => puntos.get(n)!);
        return ponerRecta({ ...comun, extremos: d.de, a: a.en, b: b.en, clase: Math.abs(barrido(c, a, b).n - 180) < 1e-7 ? "diametro" : "cuerda" });
      }
      case "tangente": {
        const p = en(d.por), c = p && circuloPara(d.circulo, [p]);
        if (!c) return false;
        const { toques, cuadrado } = toquesDesde(c, p), sobre = toques.length === 1;
        if (!toques.length) avisos.add("sinTangente");
        d.toques.forEach((nombre, k) => {
          if (sobre || !toques[k]) sinPunto.add(nombre);
          else puntos.set(nombre, { nombre, en: toques[k], dado: false, movible: false, circulo: c });
        });
        toques.forEach((q, k) => {
          const comun = { nombre: k ? null : d.nombre, construida: false, clase: "tangente", circulo: c, fila: d.fila } as const;
          ponerRecta({ tipo: "segmento", nombre: null, extremos: null, a: c.en, b: q, construida: true, pie: null, clase: "auxiliar" });
          if (sobre) {
            const b = sumar(p, menos(c.en.y, p.y), menos(p.x, c.en.x));
            ponerRecta({ ...comun, tipo: "recta", extremos: null, a: p, b, pie: { en: p, hacia: [c.en, b] } });
          } else ponerRecta({ ...comun, tipo: "segmento", extremos: d.toques[k] ? [d.por, d.toques[k]] : null, a: p, b: q, pie: { en: q, hacia: [c.en, p] }, cuadrado });
        });
        return true;
      }
      case "corte": {
        const [q, r] = d.de.map((x) => "circulo" in x ? circuloPara(x.circulo, []) : recta(x));
        if (!q || !r) return false;
        const linea = "a" in q ? q : "a" in r ? r : null, c = "a" in q ? r as CirculoFigura : q;
        const cortes = linea ? corteRecta(c, linea.a, linea.b) : corteCirculos(c, r as CirculoFigura);
        const lejos = (p: Punto, o: Punto): boolean => Math.hypot(p.x.n - o.x.n, p.y.n - o.y.n) > 1e-7 * c.radio.n;
        // Con un solo nombre se busca el corte que falta: el otro suele ser ya un punto de la recta.
        const nuevos = linea && d.puntos.length === 1 ? cortes.filter((p) => lejos(p, linea.a) && lejos(p, linea.b)) : [], elegidos = nuevos.length ? nuevos : cortes;
        d.puntos.forEach((nombre, k) => {
          if (elegidos[k]) puntos.set(nombre, { nombre, en: elegidos[k], dado: false, movible: false, circulo: c });
          else if (elegidos.length) sinPunto.add(nombre);
          else sinToque.push(nombre);
        });
        return true;
      }
      case "angulo": {
        const [a, v, b] = d.vertices.map(en);
        if (!a || !v || !b) return false;
        angulos.push({ letra: letras.get(d)!, nombres: d.vertices, vertice: v, lados: [a, b], estilo });
        return true;
      }
      case "medidos": {
        const ilegible = (): true => fallar({ tipo: "ilegible", linea: escrita }), leer = (t: string): Valor | null => leerGrados(t, lector);
        const es = d.medidas.map((m) => leerLineal(m, lector, leer));
        if (!es.every((e): e is Lineal => e !== null)) return ilegible();
        const tex = d.medidas.map(escritoLatex), igualdades: Igualdad[] = [], algebra = d.medidas.some((m) => letrasDe(m, lector).length > 0);
        if (d.opuestos) igualdades.push({ izq: es[0], der: es[1], tex: [tex[0], tex[1]] });
        if (d.suma !== null) {
          const total = leer(d.suma);
          if (!total) return ilegible();
          igualdades.push({ izq: sumarLineal(d.opuestos ? es.slice(0, 1) : es), der: { c: total, k: new Map() }, tex: [(d.opuestos ? tex.slice(0, 1) : tex).join("+"), escritoLatex(d.suma)] });
        }
        if (algebra && !igualdades.length) return fallar({ tipo: "sinTotal", linea: escrita });
        const sol = resolverSistema(igualdades), grados = sol && es.map((e) => evaluar(e, sol));
        const solo = d.angulos.length === 1, tope = d.opuestos ? 180 : solo ? GIRO_MAXIMO : 360;
        if (!grados?.every((g): g is Valor => g !== null && g.n !== 0 && Math.abs(g.n) <= tope + 1e-9 && (g.n > 0 || (solo && !algebra)))) return fallar({ tipo: "sinSolucion", linea: escrita });
        const sitios = colocarMedidos(d, grados, en, [...puntos.values()].map((p) => p.en));
        if (sitios === "espera") return false;
        if (sitios === "dado") return fallar({ tipo: "anguloDado", linea: escrita });
        for (const [nombre, p] of sitios) puntos.set(nombre, { nombre, en: p, dado: false, movible: false, extremo: true });
        if (algebra) ecuaciones.push(plantear(d.fila, igualdades, sol!, new Set(igualdades)));
        d.angulos.forEach(([a, v, b], q) => {
          const g = grados[q], conDeslizador = !algebra && lector.usaParametros(d.medidas[q]), lados: [Punto, Punto] = [en(a)!, en(b)!], abs = absoluto(g), resto = entero(360 * Math.floor(abs.n / 360));
          [a, b].forEach((n) => ponerLado(v, n));
          angulos.push({
            letra: d.nombres[q] ?? "", nombres: [a, v, b], vertice: en(v)!, lados, estilo, giro: g, flecha: solo && !algebra, escrito: conDeslizador ? medidaAngulo(g) : tex[q],
            grados: abs.n <= 360 ? abs : menos(abs, resto).n === 0 ? entero(360) : menos(abs, resto), mayor: abs.n > 180,
          });
        });
        return true;
      }
      case "derivado": {
        const [na, nv, nb] = d.de, a = en(na), v = en(nv), b = en(nb);
        if (!a || !v || !b) return false;
        const suyo = medidaDe(d.de), g = suyo ?? gradosEntre(v, a, b), aIzquierda = suyo?.n === undefined || suyo.n <= 180 ? haciaIzquierda(v, a, b) : !haciaIzquierda(v, a, b);
        const poner = (nombre: string, p: Punto): void => { puntos.set(nombre, { nombre, en: p, dado: false, movible: false, extremo: true }); ponerLado(nv, nombre); };
        const anotar = (nombres: readonly [string, string, string], grados: Valor): true => {
          angulos.push({ letra: "", nombres, vertice: v, lados: [en(nombres[0])!, en(nombres[2])!], estilo, grados, mayor: grados.n > 180, derivado: { clase: d.clase, de: g, fila: d.fila } });
          return true;
        };
        if (d.clase === "conjugado") return g.n >= 360 || anotar([nb, nv, na], menos(entero(360), g));
        if (d.clase === "opuesto") { poner(d.puntos[0], opuestoA(a, v)); poner(d.puntos[1], opuestoA(b, v)); return anotar([d.puntos[0], nv, d.puntos[1]], g); }
        const total = d.clase === "complemento" ? 90 : 180;
        if (g.n >= total - 1e-9) { avisos.add(total === 90 ? "sinComplemento" : "sinSuplemento"); d.puntos.forEach((n) => sinPunto.add(n)); return true; }
        poner(d.puntos[0], total === 180 ? opuestoA(a, v) : girar(a, v, entero(aIzquierda ? 90 : -90)));
        return anotar([nb, nv, d.puntos[0]], menos(entero(total), g));
      }
      case "transportador": {
        const [a, v, b] = d.de.map(en);
        if (!a || !v || !b) return false;
        const suyo = medidaDe(d.de), mayor = suyo !== null && suyo.n > 180;
        transportadores.push({ en: v, desde: a, horario: haciaIzquierda(v, a, b) === mayor, entero: mayor });
        return true;
      }
      case "triangulo": {
        const lados: (Valor | null)[] = [null, null, null], grados: (Valor | null)[] = [null, null, null];
        for (const dato of d.datos) {
          const v = dato.clase === "lado" ? lector.valorDe(dato.texto) : leerGrados(dato.texto, lector);
          if (!v) return fallar({ tipo: "ilegible", linea: escrita });
          (dato.clase === "lado" ? lados : grados)[dato.k] = v;
        }
        const r = resolverTriangulo(d.vertices, lados, grados, d.segunda !== (lector.otroTriangulo ?? false));
        if (!r.ok) return fallar({ tipo: "triangulo", motivo: r.motivo, detalle: r.detalle });
        const v = correr(d, r.vertices);
        if (!v) return false;
        if (r.resuelto.dos) avisos.add("dos");
        d.vertices.forEach((nombre, k) => puntos.set(nombre, { nombre, en: v[k], dado: true, movible: movible(d) }));
        poligonos.push({ nombres: d.vertices, vertices: v, estilo, resuelto: r.resuelto, fila: d.fila, ...(rotulos.has(d) ? { rotulos: rotulos.get(d) } : {}) });
        return true;
      }
      case "regular": {
        const nombres = cerradas.get(d), n = d.vertices?.length ?? lector.valorDe(d.lados!)?.n, dato = lector.valorDe(d.dato.texto);
        if (n === undefined || !dato) return fallar({ tipo: "ilegible", linea: escrita });
        const r = resolverRegular(n, d.dato.clase, dato);
        if (!r.ok || !nombres) return fallar({ tipo: "poligono", motivo: r.ok ? "lados" : r.motivo, detalle: r.ok ? String(n) : r.detalle });
        nombres.forEach((nombre, k) => puntos.set(nombre, { nombre, en: r.vertices[k], dado: true, movible: movible(d) }));
        poligonos.push({ nombres, vertices: r.vertices, estilo, dado: r.dado, fila: d.fila, ...(d.vertices ? {} : { automatico: true }) });
        return true;
      }
      case "cuadrilatero": {
        if (d.datos.length) {
          const datos = d.datos.map((x) => ({ ...x, v: x.clase === "angulo" ? leerGrados(x.texto, lector) : lector.valorDe(x.texto) }));
          if (!datos.every((x): x is typeof x & { v: Valor } => x.v !== null)) return fallar({ tipo: "ilegible", linea: escrita });
          const r = resolverCuadrilatero(d.clase, datos);
          if (!r.ok) return fallar({ tipo: "poligono", motivo: r.motivo, detalle: r.detalle, clase: d.clase });
          const v = correr(d as ConVertices, r.vertices);
          if (!v) return false;
          d.vertices.forEach((nombre, k) => puntos.set(nombre, { nombre, en: v[k], dado: true, movible: movible(d) }));
          poligonos.push({ nombres: d.vertices, vertices: v, estilo, dado: r.dado, fila: d.fila });
          return true;
        }
        const nuevos = [0, 1, 2, 3].filter((k) => !definidos.has(d.vertices[k])), v = d.vertices.map(en);
        if ([0, 1, 2, 3].some((k) => !v[k] && !nuevos.includes(k))) return false;
        if (nuevos.length === 1 && d.clase === "paralelogramo") {
          const [k] = nuevos, [ant, sig, op] = [v[(k + 3) % 4]!, v[(k + 1) % 4]!, v[(k + 2) % 4]!];
          v[k] = { x: menos(mas(ant.x, sig.x), op.x), y: menos(mas(ant.y, sig.y), op.y) };
        } else if (nuevos.length === 2 && d.clase === "cuadrado" && (nuevos[1] - nuevos[0]) % 2 === 1) {
          const i = [0, 1, 2, 3].find((k) => v[k] && v[(k + 1) % 4])!, a = v[i]!, b = v[(i + 1) % 4]!;
          const dx = menos(b.x, a.x), dy = menos(b.y, a.y), cero = entero(0);
          v[(i + 2) % 4] = sumar(b, menos(cero, dy), dx);
          v[(i + 3) % 4] = sumar(a, menos(cero, dy), dx);
        } else if (nuevos.length) return fallar({ tipo: "poligono", motivo: "datos", detalle: "", clase: d.clase });
        for (const k of nuevos) puntos.set(d.vertices[k], { nombre: d.vertices[k], en: v[k]!, dado: false, movible: false });
        poligonos.push({ nombres: d.vertices, vertices: v as Punto[], estilo, fila: d.fila });
        return true;
      }
      case "transformacion": {
        const { con } = d, objeto = objetoDe(d), ps = puntosDe(objeto), original = "circulo" in d.objeto ? circuloPara(d.objeto.circulo, []) : null;
        if (!ps || ("circulo" in d.objeto && !original)) return false;
        const escrito = original ? undefined : [...figuras, ...imagenes].find((n) => n.length === objeto.length && n.every((x) => objeto.includes(x)));
        const poligono = escrito && poligonos.find((p) => p.nombres === escrito);
        if (escrito && !poligono) return false;
        const vacio: Movimiento = { clase: con.clase, centro: null, eje: null, vector: null, grados: null, razon: null };
        let m: Movimiento;
        if (con.clase === "traslacion") {
          if ("par" in con.vector) {
            const [x, y] = con.vector.par.map(lector.valorDe);
            m = { ...vacio, vector: x && y && { x, y } };
          } else {
            const [a, b] = con.vector.puntos.map(en);
            if (!a || !b) return false;
            m = { ...vacio, vector: { x: menos(b.x, a.x), y: menos(b.y, a.y) } };
          }
        } else if (con.clase === "axial") {
          const o = { x: entero(0), y: entero(0) }, eje = "coordenado" in con.eje ? { a: o, b: con.eje.coordenado === "x" ? { x: entero(1), y: entero(0) } : { x: entero(0), y: entero(1) } } : recta(con.eje);
          if (!eje) return false;
          m = { ...vacio, eje };
        } else {
          const centro = en(con.centro);
          if (!centro) return false;
          m = { ...vacio, centro, grados: con.clase === "giro" ? leerGrados(con.grados, lector) : null, razon: con.clase === "homotecia" ? lector.valorDe(con.razon) : null };
        }
        const afin = m.razon?.n === 0 ? null : afinDe(m);
        if (!afin) return fallar({ tipo: "ilegible", linea: escrita });
        const nuevos = ps.map((p) => aplicar(afin, p.en));
        d.imagen.forEach((nombre, k) => puntos.set(nombre, { nombre, en: nuevos[k], dado: false, movible: false, imagenDe: objeto[k] }));
        transformaciones.push({ ...m, fila: d.fila, estilo, objeto, imagen: d.imagen, circulo: original !== null, pares: ps.map((p, k) => [p.en, nuevos[k]] as const) });
        if (original) circulos.push({ centro: d.imagen[0], en: nuevos[0], radio: m.razon ? por(original.radio, m.razon.n < 0 ? menos(entero(0), m.razon) : m.razon) : original.radio, estilo, fila: d.fila, imagen: true });
        else if (nuevos.length === 2) ponerRecta({ tipo: "segmento", nombre: null, extremos: [d.imagen[0], d.imagen[1]], a: nuevos[0], b: nuevos[1], construida: false, pie: null, fila: d.fila, imagen: true });
        else if (nuevos.length > 2) {
          const igual = poligono?.dado && !m.razon && poligono.nombres.every((n, k) => n === objeto[k]) ? { dado: { ...poligono.dado, escritos: [] } } : {};
          poligonos.push({ nombres: d.imagen, vertices: nuevos, estilo, fila: d.fila, imagen: true, ...igual });
        }
        return true;
      }
      case "comparar": {
        const [na, nb] = d.figuras, pa = puntosDe(na);
        // Los lados exactos los sabe la figura, no sus puntos: hay que esperarla.
        const falta = (n: Vertices): boolean => figuras.some((f) => f.length === n.length && f.every((x) => n.includes(x)) && !poligonos.some((p) => p.nombres === f));
        if (!pa || falta(na)) return false;
        const a = comparada(na, pa.map((p) => p.en), poligonos, declaraciones);
        let b = d.crea ? null : puntosDe(nb)?.map((p) => p.en) ?? null, nuevos: readonly Valor[] | null = null;
        if (d.crea) {
          let k = "razon" in d.crea ? lector.valorDe(d.crea.razon) : null;
          if ("lado" in d.crea) {
            const mide = lector.valorDe(d.crea.mide), [i, j] = d.crea.lado.map((n) => nb.indexOf(n)), n = na.length;
            const suyo = (i + 1) % n === j ? a.lados[i] : (j + 1) % n === i ? a.lados[j] : distancia(a.vertices[i], a.vertices[j]);
            k = mide && suyo.n > 0 ? entre(mide, suyo) : null;
          }
          if (!k || !(k.n > 0)) return fallar({ tipo: "ilegible", linea: escrita });
          const razon = k, crecida = a.vertices.map((p) => ({ x: por(razon, p.x), y: por(razon, p.y) })), abajo = (v: readonly Punto[]): Valor => v.reduce((m, p) => p.y.n < m.n ? p.y : m, v[0].y);
          const dx = hueco([...a.vertices, ...poligonos.flatMap((p) => p.vertices)], crecida), dy = menos(abajo(a.vertices), abajo(crecida));
          b = crecida.map((p) => sumar(p, dx, dy));
          nuevos = a.lados.map((l) => por(razon, l));
          nb.forEach((nombre, i) => puntos.set(nombre, { nombre, en: b![i], dado: false, movible: false, imagenDe: na[i] }));
          poligonos.push({ nombres: nb, vertices: b, estilo, fila: d.fila, imagen: true });
        }
        if (!b) return false;
        const comun = { fila: d.fila, estilo, construida: d.crea !== null };
        if (d.crea) {
          comparaciones.push({ ...comparar(a, { ...comparada(nb, b, poligonos, declaraciones), lados: nuevos! }, d.pide), ...comun });
          return true;
        }
        const otras = d.figuras.slice(1).map((n) => ({ n, ps: puntosDe(n) }));
        if (otras.some(({ n, ps }) => !ps || falta(n))) return false;
        const grupos = [a];
        for (const { n, ps } of otras) {
          const suya = comparada(n, ps!.map((p) => p.en), poligonos, declaraciones), con = grupos.map((g) => comparar(g, suya, d.pide, d.criterio));
          const cumple = con.find((c) => c.relacion === d.pide || (c.relacion && d.pide === "semejantes"));
          if (!cumple) grupos.push(suya);
          comparaciones.push({ ...(cumple ?? con[0]), ...comun });
        }
        return true;
      }
      case "tales": {
        const nombres = elegirFigura(d, figuras, imagenes), k = lector.valorDe(d.razon);
        if (typeof nombres === "string") return fallar({ tipo: nombres, linea: escrita });
        if (!k || k.n === 0 || k.n === 1) return fallar({ tipo: "ilegible", linea: escrita });
        const orden = d.figura ?? nombres, p = poligonos.find((q) => q.nombres === nombres), v = orden.map(en);
        if (!p || !v[0] || !v[1] || !v[2]) return false;
        const [a, b, c] = v as Punto[], l = comparada(orden, [a, b, c], poligonos, declaraciones).lados, comun = { nombre: null, extremos: null, construida: true, pie: null } as const;
        const cortes = [b, c].map((q) => combinar(a, q, k)) as [Punto, Punto];
        d.nombres.forEach((nombre, i) => puntos.set(nombre, { nombre, en: cortes[i], dado: false, movible: false }));
        ponerRecta({ tipo: "segmento", nombre: null, extremos: d.nombres, a: cortes[0], b: cortes[1], construida: false, pie: null, clase: "tales", desde: { figura: orden, vertice: orden[0] }, fila: d.fila });
        if (k.n < 0 || k.n > 1) [b, c].forEach((q, i) => ponerRecta({ ...comun, tipo: "segmento", a: k.n < 0 ? a : q, b: cortes[i], clase: "prolongacion" }));
        tales.push({ fila: d.fila, figura: orden, nombres: d.nombres, razon: k, lados: [l[0], l[2], l[1]] });
        return true;
      }
      case "division": {
        const a = en(d.de[0]), b = en(d.de[1]), [m, n] = d.partes.map(lector.valorDe);
        if (!m || !n || m.n + n.n === 0) return fallar({ tipo: "ilegible", linea: escrita });
        if (!a || !b) return false;
        puntos.set(d.nombre, { nombre: d.nombre, en: combinar(a, b, entre(m, mas(m, n))), dado: false, movible: false });
        return true;
      }
      case "mediatriz": {
        const a = en(d.de[0]), b = en(d.de[1]);
        return !!a && !!b && ponerMediatriz(a, b, d.de, d.nombre);
      }
      case "centro": case "circuloNotable": case "lineas": case "angulos": {
        if (d.tipo === "lineas" && d.linea === "radio" && !figuras.length && pedidos.length) return ponerRadio(null, null);
        const nombres = elegirFigura(d, figuras, imagenes);
        if (typeof nombres === "string") return fallar({ tipo: nombres, linea: escrita });
        const vertice = d.tipo === "lineas" ? d.desde : d.tipo === "angulos" ? null : d.opuesto, k = vertice === null ? null : nombres.indexOf(vertice);
        if (k === -1) return fallar({ tipo: "desconocido", nombre: vertice!, linea: escrita });
        const p = poligonos.find((q) => q.nombres === nombres);
        if (!p) return false;
        if (d.tipo === "lineas" && d.linea === "radio" && pedidos.length === 1 && !regularDe(p)) return ponerRadio(null, null);
        if (nombres.length > 3 || d.tipo === "angulos" || (d.tipo === "centro" && d.centro === "centro") || (d.tipo === "lineas" && DE_POLIGONO.has(d.linea))) return ponerDePoligono(d, p, k);
        const t = medir(p);
        const plano = clasificarTriangulo(t.v) === null;
        if (plano && !(d.tipo === "centro" && d.centro === "baricentro") && !(d.tipo === "lineas" && ["mediana", "paralelaMedia", "mediatriz"].includes(d.linea))) {
          avisos.add("alineados");
          if (d.tipo === "circuloNotable") porLlegar--;
          if ("nombre" in d && d.nombre && !puntos.has(d.nombre)) sinPunto.add(d.nombre);
          return true;
        }
        if (d.tipo === "centro") {
          puntos.set(d.nombre, {
            nombre: d.nombre, en: centroDe(t, d.centro as Exclude<typeof d.centro, "centro">, k), dado: false, movible: false,
            notable: { centro: d.centro, opuesto: d.opuesto, figura: nombres },
          });
          return true;
        }
        if (d.tipo === "circuloNotable") {
          return ponerCirculo({
            ...circuloDe(t, d.clase, k), centro: nombreCentro(d.clase, d.opuesto, nombres), estilo, fila: d.fila,
            notable: { clase: d.clase, opuesto: d.opuesto, figura: nombres },
          });
        }
        return ponerLineas(d, t, nombres, k ?? (d.una ? 2 : null));
      }
    }
  };
  const sinPunto = new Set<string>(), comprobar: { nombre: string; en: Punto }[] = [];
  let pendientes = declaraciones.map((d, i) => ({ d, i }));
  for (let previo = Infinity; pendientes.length > 0 && pendientes.length < previo && !error;) {
    previo = pendientes.length;
    pendientes = pendientes.filter(({ d, i }) => !resolver(d, i));
  }
  // Lo que depende de un corte que no existe se omite sin error: el corte ya se avisa.
  const huerfanos = new Set([...sinCorte, ...sinToque, ...sinPunto]);
  for (let previo = -1; previo !== huerfanos.size;) {
    previo = huerfanos.size;
    for (const { d } of pendientes) if (referencias(d).some((r) => huerfanos.has(r))) for (const n of estrena(d)) huerfanos.add(n);
  }
  for (const { d } of pendientes) {
    const refs = referencias(d);
    if (refs.some((r) => huerfanos.has(r))) continue;
    const falta = refs.find((r) => !puntos.has(r) && !nombradas.has(r));
    if (falta) fallar({ tipo: "desconocido", nombre: falta, linea: d.escrita });
    else if ((DE_CIRCULO.has(d.tipo) || (d.tipo === "lineas" && d.linea === "radio") || (d.tipo === "transformacion" && "circulo" in d.objeto)) && !avisos.size) fallar({ tipo: pedidos.length ? "cualCirculo" : "sinCirculo", linea: d.escrita });
  }
  for (const { nombre, en: pie } of comprobar) {
    const p = en(nombre);
    if (p && Math.hypot(p.x.n - pie.x.n, p.y.n - pie.y.n) > 1e-9 * (1 + Math.abs(pie.x.n) + Math.abs(pie.y.n))) fallar({ tipo: "repetido", nombre });
  }
  const conArco = (a: AnguloFigura): AnguloFigura => {
    const abarca = a.clase || a.giro || a.derivado ? undefined : anguloEnCirculo(a, circulos, puntos);
    return abarca ? { ...a, abarca, grados: abarca.clase === "central" ? abarca.arco : entre(abarca.arco, entero(2)) } : a;
  };
  rectas.sort((p, q) => p.i - q.i);
  const trazados = new Set<string>(), tramo = (a: string, b: string): string => [a, b].sort().join("/");
  for (const p of poligonos) p.nombres.forEach((n, i) => trazados.add(tramo(n, p.nombres[(i + 1) % p.nombres.length])));
  for (const { r } of rectas) if (r.extremos && r.clase !== "ladoAngulo") trazados.add(tramo(...r.extremos));
  const visibles = rectas.filter(({ r }) => {
    if (r.clase !== "ladoAngulo") return true;
    const k = tramo(...r.extremos!);
    return !trazados.has(k) && !!trazados.add(k);
  });
  return { puntos, ecuaciones, transportadores, rectas: visibles.map(({ r }) => r), poligonos, circulos, angulos: angulos.map(conArco), arcos, sinCorte, sinToque, fuera: [...fuera], mitades, transformaciones, comparaciones, tales, avisos, error };
}

const DE_POLIGONO: ReadonlySet<LineaFigura> = new Set(["apotema", "radio", "diagonal"]);

const DE_CIRCULO: ReadonlySet<Declaracion["tipo"]> = new Set<Declaracion["tipo"]>(["enCirculo", "arco", "radioCirculo", "cuerda", "tangente", "corte"]);

type ConVertices = Declaracion & { readonly tipo: "triangulo" | "cuadrilatero" | "regular"; readonly vertices: Vertices };
/** Figuras que crean sus propios vértices. */
const conVertices = (d: Declaracion): d is ConVertices =>
  d.tipo === "triangulo" || d.tipo === "cuadrilatero" || (d.tipo === "regular" && d.vertices !== null);

function letrasLibres(n: number, ocupadas: ReadonlySet<string>): string[] {
  const letras: string[] = [];
  for (let k = 0; letras.length < n; k++) {
    const l = String.fromCharCode(65 + k % 26) + (k < 26 ? "" : `_${Math.floor(k / 26)}`);
    if (!ocupadas.has(l)) letras.push(l);
  }
  return letras;
}

export function referencias(d: Declaracion): string[] {
  const deRecta = (r: RefCurva): readonly string[] => "circulo" in r ? [r.circulo] : "nombre" in r ? [r.nombre] : r.puntos;
  const suCirculo = "circulo" in d && d.circulo ? [d.circulo] : [];
  switch (d.tipo) {
    case "punto": return [];
    case "medio": case "segmento": case "recta": case "semirrecta": return [...d.de];
    case "interseccion": return d.de.flatMap(deRecta);
    case "paralela": case "perpendicular": return [d.por, ...deRecta(d.a)];
    case "poligono": case "angulo": return [...d.vertices];
    case "medidos": return d.angulos.flat().filter((n) => !d.nuevos.includes(n));
    case "derivado": case "transportador": return [...d.de];
    case "enCirculo": return suCirculo;
    case "arco": return [...suCirculo, ...("puntos" in d.entre ? d.entre.puntos : [])];
    case "radioCirculo": return [...suCirculo, ...(d.hasta ? [d.hasta] : [])];
    case "cuerda": return [...suCirculo, ...(d.diametro || !d.de ? [] : d.de)];
    case "tangente": return [...suCirculo, d.por];
    case "corte": return d.de.flatMap(deRecta);
    case "corona": return [d.centro];
    case "triangulo": case "regular": return [];
    case "cuadrilatero": return d.datos.length ? [] : [...d.vertices];
    case "mediatriz": return [...d.de];
    case "transformacion": {
      const { con } = d;
      return [...objetoDe(d), ...("centro" in con ? [con.centro] : "eje" in con ? "coordenado" in con.eje ? [] : deRecta(con.eje) : "puntos" in con.vector ? con.vector.puntos : [])];
    }
    case "centro": case "circuloNotable": case "lineas": case "angulos": return [];
    case "comparar": return d.crea ? [...d.figuras[0]] : d.figuras.flat();
    case "tales": return [];
    case "division": return [...d.de];
    case "circulo": return "por" in d.medida ? [d.centro, d.medida.por] : [d.centro];
  }
}

