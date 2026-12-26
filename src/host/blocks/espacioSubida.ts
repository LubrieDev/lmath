import { paletaPlano, type ColorRGBA } from "../../engine/rendering/paleta";
import { aMundo, aNormal, pasoBonito, type Encaje, type Pieza3D } from "../../espacio/composicion";
import type { Aspecto, Caja, Eje, Malla, Vec3 } from "../../espacio/contratos";
import { cono } from "../../espacio/mallas";
import { luzDe, matizar, tintaDeAltura } from "../../espacio/tintas";
import { escalar, norma, restar, unitario } from "../../espacio/vectores";
import type { LienzoGL, LineaGL, MallaGL, RecursoGL, SombraGL } from "../../espacio/webgl";
import { leerColorCalculado } from "../ui/paletaCSS";

const GROSOR = { thin: 1, normal: 1.6, thick: 2.6 } as const;
const EPS = 1.0005;
/** Un cuerpo se entiende si se ven también sus aristas de atrás. */
const ALFA_SOLIDA = 0.74;
const TRAMO_MINIMO = 4e-3;
/** Opacos: los tramos se solapan en cada unión y uno translúcido se vería punteado. */
const FILO_CLARO: ColorRGBA = [0.27, 0.29, 0.34, 1], FILO_OSCURO: ColorRGBA = [0.76, 0.78, 0.83, 1];
const LEJOS: Vec3 = [9, 9, 9], MENOS_LEJOS: Vec3 = [-9, -9, -9];

export interface Marca { readonly v: number; readonly n: number }
export interface Subida {
  readonly superficies: readonly MallaGL[];
  readonly solidos: readonly MallaGL[];
  readonly lineas: readonly LineaGL[];
  readonly suelo: readonly LineaGL[];
  readonly marcas: readonly (readonly Marca[])[];
  readonly sombra: SombraGL;
  readonly borrar: () => void;
}

export const leerColor = (texto: string, alfa = 1): ColorRGBA => {
  const c = leerColorCalculado(texto) ?? [0.5, 0.5, 0.5, 1];
  return [c[0], c[1], c[2], c[3] * alfa];
};

/** Cada tramo, normalizado y con su longitud acumulada: el rayado no debe estirarse con los ejes.
 *  Los diminutos se unen al siguiente: cada uno se pintaría como una bolita con su propio brillo. */
export function normalizarTramos(e: Encaje, tramos: Float32Array): Float32Array {
  const sale: number[] = [];
  let largo = 0, inicio: Vec3 | null = null;
  for (let i = 0; i < tramos.length; i += 7) {
    const a: Vec3 = inicio ?? aNormal(e, [tramos[i], tramos[i + 1], tramos[i + 2]]);
    const b = aNormal(e, [tramos[i + 3], tramos[i + 4], tramos[i + 5]]), d = norma(restar(b, a));
    const sigue = i + 7 < tramos.length && [0, 1, 2].every((k) => tramos[i + 7 + k] === tramos[i + 3 + k]);
    inicio = d < TRAMO_MINIMO && sigue ? a : null;
    if (d < TRAMO_MINIMO) continue;
    sale.push(...a, ...b, largo);
    largo += d;
  }
  return new Float32Array(sale);
}

const sinUnir = (e: Encaje, tramos: Float32Array, altura: number | null = null): Float32Array => {
  const sale = new Float32Array(tramos.length);
  for (let i = 0; i < tramos.length; i += 7) for (const k of [0, 3]) {
    const p = aNormal(e, [tramos[i + k], tramos[i + k + 1], tramos[i + k + 2]]);
    sale.set(altura === null ? p : [p[0], p[1], altura], i + k);
  }
  return sale;
};

export const marcasDe = (caja: Caja, e: Encaje, eje: Eje): Marca[] => {
  const [a, b] = caja[eje], paso = pasoBonito(b - a), marcas: Marca[] = [];
  for (let k = Math.ceil(a / paso - 1e-6); k * paso <= b + 1e-6 * paso; k++) {
    const v = Number((k * paso).toPrecision(12));
    marcas.push({ v, n: (v - e.centro[eje]) * e.escala[eje] });
  }
  return marcas;
};

/** Las mallas viajan en coordenadas del mundo; el cono nace ya normalizado para no deformarse. */
function aMundoMalla(encaje: Encaje, m: Malla): Malla {
  const posiciones = new Float32Array(m.posiciones.length), normales = new Float32Array(m.normales.length);
  for (let i = 0; i < posiciones.length; i += 3) {
    posiciones.set(aMundo(encaje, [m.posiciones[i], m.posiciones[i + 1], m.posiciones[i + 2]]), i);
    for (let e = 0; e < 3; e++) normales[i + e] = m.normales[i + e] * encaje.escala[e];
  }
  return { ...m, posiciones, normales };
}

/** El color de una curva sirve para un trazo fino; en una superficie entera hay que suavizarlo. */
const tonoDeSuperficie = (c: ColorRGBA, claro: boolean): ColorRGBA =>
  claro ? matizar(c, 0.5 * luzDe(c) + 0.44, 0.62) : matizar(c, 0.45 * luzDe(c) + 0.38, 0.88);

export function subirEscena(gl: LienzoGL, { piezas, caja, encaje, aspecto, claro, colorDe, marcados }: {
  readonly piezas: readonly Pieza3D[]; readonly caja: Caja; readonly encaje: Encaje; readonly aspecto: ReadonlySet<Aspecto>;
  readonly claro: boolean; readonly colorDe: (i: number) => ColorRGBA; readonly marcados: readonly Vec3[];
}): Subida {
  const recursos: RecursoGL[] = [], pal = paletaPlano();
  const guardar = (r: RecursoGL): RecursoGL => { recursos.push(r); return r; };
  const limite = escalar(encaje.mitad, EPS), menos = escalar(limite, -1), dentro = { min: menos, max: limite };
  const recortar = (r: Caja, holgura = 0): { min: Vec3; max: Vec3 } => {
    const a = aNormal(encaje, [r[0][0], r[1][0], r[2][0]]), b = aNormal(encaje, [r[0][1], r[1][1], r[2][1]]);
    return {
      min: [Math.max(a[0] - holgura, menos[0]), Math.max(a[1] - holgura, menos[1]), Math.max(a[2] - holgura, menos[2])],
      max: [Math.min(b[0] + holgura, limite[0]), Math.min(b[1] + holgura, limite[1]), Math.min(b[2] + holgura, limite[2])],
    };
  };
  const tramo = (a: Vec3, b: Vec3): RecursoGL => guardar(gl.subirTramos(new Float32Array([...a, ...b, 0])));
  const superficies: MallaGL[] = [], solidos: MallaGL[] = [], lineas: LineaGL[] = [], suelo: LineaGL[] = [];
  const cuantas = piezas.filter((p) => p.clase === "superficie" && !p.tenue).length, varias = piezas.length > 1;
  const alfa = cuantas > 1 ? 0.8 : varias ? 0.88 : 0.97, porAltura = aspecto.has("height");
  const alturaRelativa = (z: number): number => (z - caja[2][0]) / (caja[2][1] - caja[2][0]);

  for (const e of [0, 1, 2] as const) {
    const otros = ([0, 1, 2] as const).filter((x) => x !== e);
    if (otros.some((o) => caja[o][0] > 0 || caja[o][1] < 0)) continue;
    const cero = aNormal(encaje, [0, 0, 0]), a = [...cero], b = [...cero];
    a[e] = -encaje.mitad[e]; b[e] = encaje.mitad[e];
    lineas.push({ recurso: tramo([a[0], a[1], a[2]], [b[0], b[1], b[2]]), color: leerColor(pal.eje, 0.75), ...dentro, radio: 0.6 });
  }
  const tinta = leerColor(pal.textoCrosshair);
  for (const p of piezas) {
    const [r, g, b] = p.tinta && p.estilo?.color === undefined ? tinta : colorDe(p.estilo?.color ?? p.color), grosor = GROSOR[p.estilo?.grosor ?? "normal"];
    if (p.clase === "superficie") {
      const tono = tonoDeSuperficie([r, g, b, 1], claro), luz = luzDe(tono), mapa = porAltura && !p.tenue;
      const ejes: Vec3 = p.lineas === "uv" ? [0, 0, 0] : [p.lineas.includes(0) ? 1 : 0, p.lineas.includes(1) ? 1 : 0, p.lineas.includes(2) ? 1 : 0];
      superficies.push({
        recurso: guardar(gl.subirMalla(p.malla)), color: [tono[0], tono[1], tono[2], p.tenue ? 0.55 : p.solida ? Math.min(alfa, ALFA_SOLIDA) : alfa],
        bajo: matizar(tono, luz - 0.09, 1.08, varias ? 0 : 0.18), alto: matizar(tono, luz + (claro ? 0.07 : 0.09), 0.9, varias ? 0 : -0.35),
        ...recortar(p.recorte), ejes, uv: p.lineas === "uv", mapa, raya: aspecto.has("contours") ? 0 : claro ? 0.16 : 0.22,
      });
      const filo = matizar(tono, claro ? luz - 0.2 : luz + 0.1, claro ? 1.1 : 0.8);
      lineas.push({ recurso: guardar(gl.subirTramos(sinUnir(encaje, p.borde))), color: mapa ? (claro ? FILO_CLARO : FILO_OSCURO) : [filo[0], filo[1], filo[2], p.tenue ? 0.6 : 1], ...recortar(p.recorte, 1e-4), radio: 0.65 });
      for (const { z, tramos: datos } of p.niveles) {
        const u = alturaRelativa(z), deAltura = tintaDeAltura(u);
        if (aspecto.has("contours")) lineas.push({
          recurso: guardar(gl.subirTramos(sinUnir(encaje, datos))), ...recortar(p.recorte, 1e-4), radio: 0.5,
          color: mapa ? matizar(deAltura, 0.58 * luzDe(deAltura), 0.8) : [filo[0], filo[1], filo[2], 1],
        });
        if (aspecto.has("floor")) {
          const t = porAltura ? matizar(deAltura, claro ? Math.min(0.68, luzDe(deAltura)) : Math.max(0.6, luzDe(deAltura)), 1.1) : matizar(tono, claro ? 0.72 - 0.3 * u : 0.48 + 0.34 * u, 1.1);
          const { min, max } = recortar(p.recorte, 1e-4);
          suelo.push({ recurso: guardar(gl.subirTramos(sinUnir(encaje, datos, -encaje.mitad[2]))), min: [min[0], min[1], -9], max: [max[0], max[1], 9], radio: 0.6, color: t });
        }
      }
    } else if (p.clase === "curva") {
      const trazo = p.estilo?.trazo;
      lineas.push({
        recurso: guardar(gl.subirTramos(normalizarTramos(encaje, p.tramos))), color: [r, g, b, 1], ...recortar(p.recorte), radio: 1.25 * grosor, relieve: true,
        ...(trazo === "dashed" ? { periodo: 0.09, lleno: 0.6 } : trazo === "dotted" ? { periodo: 0.05, lleno: 0.25 } : {}),
      });
    } else if (p.clase === "punto") {
      const en = aNormal(encaje, p.en);
      lineas.push({ recurso: tramo(en, en), color: [r, g, b, 1], ...dentro, radio: 2.9 * grosor, relieve: true, asoma: p.tinta === true });
    } else {
      const a = aNormal(encaje, p.desde), punta = aNormal(encaje, p.hasta), d = restar(punta, a), largo = norma(d);
      if (largo === 0) continue;
      const cabeza = Math.min(0.14, 0.4 * largo), base = restar(punta, escalar(unitario(d), 0.92 * cabeza));
      lineas.push({ recurso: tramo(a, base), color: [r, g, b, 1], min: MENOS_LEJOS, max: LEJOS, radio: 1.2 * grosor, relieve: true });
      solidos.push({ recurso: guardar(gl.subirMalla(aMundoMalla(encaje, cono(punta, d, cabeza, 0.34 * cabeza)))), color: [r, g, b, 1], min: MENOS_LEJOS, max: LEJOS, ejes: [0, 0, 0], uv: false });
    }
  }
  for (const c of marcados) {
    const en = aNormal(encaje, c);
    lineas.push({ recurso: tramo(en, en), color: tinta, ...dentro, radio: 4, relieve: false });
  }
  const sombra = gl.subirSombra([...superficies, ...solidos], encaje);
  return {
    superficies, solidos, lineas, suelo, sombra, marcas: ([0, 1, 2] as const).map((e) => marcasDe(caja, encaje, e)),
    borrar: () => { recursos.forEach((r) => r.borrar()); sombra.borrar(); },
  };
}
