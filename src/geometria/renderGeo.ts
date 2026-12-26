import type { Viewport } from "../engine/contracts";
import { colorCurva, paletaPlano, type ColorRGBA } from "../engine/rendering/paleta";
import { aPantallaX, aPantallaY } from "../engine/scene/viewport-utils";
import { aberturaDe, nivelesDe } from "./angulos";
import type { AnguloFigura, ArcoFigura, Figura, Punto, PuntoFigura, RectaFigura, TransportadorFigura } from "./contratos";
import type { Etiqueta, Obstaculos, Px } from "./etiquetas";
import { medidaAngulo } from "./grados";
import { esEscuadra, type Marcas } from "./marcas";
import { areaConSigno } from "./medidas";
import { decimalLatex } from "../solver/valorExacto";
import { coordenadaLatex, gradosLatex } from "./medidaLatex";
import { surdoLatex } from "./surdo";
import { guiasDe } from "./transformaciones";

const css = ([r, g, b, a]: ColorRGBA, alfa = 1): string => `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${a * alfa})`;
const GROSOR = { thin: 1.2, normal: 2, thick: 3.2 } as const;
const TRAZO = { solid: [], dashed: [7, 5], dotted: [1.5, 5] } as const;
const LIMITE_PX = 1e6;
/** Parte del lado que ocupa el radio del transportador. */
const TRANSPORTADOR = 0.72;
const acotar = (v: number): number => Math.max(-LIMITE_PX, Math.min(LIMITE_PX, v));

export const aPx = (vp: Viewport, p: Punto): Px => ({ x: acotar(aPantallaX(vp, p.x.n)), y: acotar(aPantallaY(vp, p.y.n)) });

const unitario = (a: Px, b: Px): Px & { readonly largo: number } => {
  const x = b.x - a.x, y = b.y - a.y, largo = Math.hypot(x, y);
  return largo < 1e-6 ? { x: 0, y: 0, largo: 0 } : { x: x / largo, y: y / largo, largo };
};
const mover = (p: Px, u: Px, d: number): Px => ({ x: p.x + u.x * d, y: p.y + u.y * d });

/** El trozo visible de una recta o semirrecta, con el margen justo para que no se vea dónde acaba. */
export function extremosPx(vp: Viewport, r: Pick<RectaFigura, "tipo" | "a" | "b">): readonly [Px, Px] {
  const a = aPx(vp, r.a), b = aPx(vp, r.b);
  if (r.tipo === "segmento") return [a, b];
  const u = unitario(a, b), alcance = Math.hypot(a.x - vp.anchoPx / 2, a.y - vp.altoPx / 2) + vp.anchoPx + vp.altoPx;
  return [r.tipo === "recta" ? mover(a, u, -alcance) : a, mover(a, u, alcance)];
}

/** Color de cada figura cerrada, por orden de aparición; lo demás va en tinta. */
export interface ColoresGeo { readonly poligonos: readonly number[]; readonly circulos: readonly number[]; readonly arcos: readonly number[] }
export function coloresDe(f: Figura): ColoresGeo {
  let k = 0;
  const siguiente = (propio: number | undefined): number => propio ?? k++;
  return { poligonos: f.poligonos.map((p) => siguiente(p.estilo?.color)), circulos: f.circulos.map((c) => siguiente(c.estilo?.color)), arcos: f.arcos.map((a) => siguiente(a.estilo?.color)) };
}

export const colorAngulo = (f: Figura, colores: ColoresGeo, a: AnguloFigura): number => {
  const suyo = f.arcos.findIndex((x) => x.a === a.lados[1] && x.b === a.lados[0]);
  return a.estilo?.color ?? (suyo < 0 ? 1 : colores.arcos[suyo]);
};
/** Un punto dado va en claro y uno construido en naranja; el de una imagen, del color de su figura. */
const tintaDePunto = (f: Figura, colores: ColoresGeo, p: PuntoFigura): string => {
  if (p.dado) return paletaPlano().trigRadio;
  const i = p.imagenDe === undefined ? -1 : f.poligonos.findIndex((x) => x.imagen && x.nombres.includes(p.nombre));
  const j = p.imagenDe === undefined ? -1 : f.circulos.findIndex((x) => x.imagen && x.centro === p.nombre);
  return i >= 0 ? css(colorCurva(colores.poligonos[i])) : j >= 0 ? css(colorCurva(colores.circulos[j])) : paletaPlano().puntoNotable;
};
const sigueEnSuSitio = (f: Figura, vp: Viewport, p: PuntoFigura): boolean => {
  const original = p.imagenDe === undefined ? undefined : f.puntos.get(p.imagenDe)?.en;
  return original !== undefined && Math.hypot(aPx(vp, original).x - aPx(vp, p.en).x, aPx(vp, original).y - aPx(vp, p.en).y) < 0.5;
};
const escala = (vp: Viewport, largo: number): number => acotar(largo / (vp.domX[1] - vp.domX[0]) * vp.anchoPx);
/** Giro de cada extremo del arco en la pantalla, donde el eje vertical apunta hacia abajo. */
const girosDe = (vp: Viewport, a: ArcoFigura): readonly [number, number] => {
  const o = aPx(vp, a.en), p = aPx(vp, a.a), desde = Math.atan2(p.y - o.y, p.x - o.x);
  return [desde, desde - a.grados.n * Math.PI / 180];
};

const dibujada = (f: Figura, eje: { readonly a: Punto; readonly b: Punto }): boolean =>
  f.rectas.some((r) => r.tipo === "recta" && ((r.a === eje.a && r.b === eje.b) || (r.a === eje.b && r.b === eje.a)));

/** Un polígono con más vértices no lleva letras: las pone el bloque y no caben. */
const LETRAS_MAXIMAS = 12;
const RECTO_PX = 11, ARCO_PX = 20, ANGULO_PX = 25, NIVEL_PX = 30;

/** El arco de un ángulo suelto en la pantalla: cada uno a su altura, y en espiral si da más de una vuelta. */
function arcoDe(a: AnguloFigura, nivel: number, px: (p: Punto) => Px): { readonly o: Px; readonly r: number; readonly giro: number; readonly en: (t: number, mas?: number) => Px } | null {
  const o = px(a.vertice), largo = Math.min(...a.lados.map((l) => unitario(o, px(l)).largo));
  if (!largo) return null;
  const { desde, giro } = aberturaDe(a), r = Math.min(ANGULO_PX + NIVEL_PX * nivel, (nivel || a.giro ? 0.7 : 0.4) * largo), crece = Math.abs(giro) > 360 ? 8 * Math.abs(giro) / 360 : 0;
  return { o, r: r + crece, giro, en: (t, mas = 0) => { const g = -(desde + giro * t) * Math.PI / 180, d = r + crece * t + mas; return { x: o.x + d * Math.cos(g), y: o.y + d * Math.sin(g) }; } };
}
const arcoEnTramos = (s: NonNullable<ReturnType<typeof arcoDe>>, paso = 4): Px[] => {
  const n = Math.max(2, Math.ceil(Math.abs(s.giro) / paso));
  return Array.from({ length: n + 1 }, (_, i) => s.en(i / n));
};
const conCuadradito = (a: AnguloFigura, marcas: Marcas): boolean => esEscuadra(a) && marcas.rectos.some((r) => r.en === a.vertice && r.hacia.every((h) => a.lados.includes(h)));
/** Lo que se lee junto al arco: su letra, su medida o las dos. */
export const rotuloAngulo = (a: AnguloFigura): string =>
  [a.letra, a.escrito ?? (a.derivado && a.grados ? medidaAngulo(a.grados) : "")].filter(Boolean).join("=");

export function dibujarFigura(
  ctx: CanvasRenderingContext2D, vp: Viewport, f: Figura, marcas: Marcas, activo: string | null,
): void {
  const pal = paletaPlano(), colores = coloresDe(f), px = (p: Punto): Px => aPx(vp, p);
  const trazar = (pts: readonly Px[], cerrar = false): void => {
    ctx.beginPath();
    pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    if (cerrar) ctx.closePath();
  };
  const pluma = (color: string, ancho: number, trazo?: keyof typeof TRAZO): void => {
    ctx.strokeStyle = color; ctx.lineWidth = ancho; ctx.setLineDash([...TRAZO[trazo ?? "solid"]]);
  };
  ctx.save();
  ctx.lineCap = "round"; ctx.lineJoin = "round";

  f.circulos.forEach((c, i) => {
    const o = px(c.en), r = escala(vp, c.radio.n), color = colorCurva(colores.circulos[i]);
    ctx.beginPath(); ctx.arc(o.x, o.y, r, 0, 2 * Math.PI);
    if (c.interior) { const menor = escala(vp, c.interior.n); ctx.moveTo(o.x + menor, o.y); ctx.arc(o.x, o.y, menor, 0, 2 * Math.PI, true); }
    if (!c.notable) { ctx.fillStyle = css(color, c.interior ? 0.16 : 0.07); ctx.fill("evenodd"); }
    pluma(css(color), c.estilo?.grosor ? GROSOR[c.estilo.grosor] : c.notable ? 1.5 : 2, c.estilo?.trazo); ctx.stroke();
  });
  f.poligonos.forEach((p, i) => {
    trazar(p.vertices.map(px), true);
    ctx.fillStyle = css(colorCurva(colores.poligonos[i]), 0.1); ctx.fill("evenodd");
  });
  const contorno = (a: ArcoFigura): void => {
    const o = px(a.en), [desde, hasta] = girosDe(vp, a);
    ctx.beginPath();
    if (a.clase === "sector") ctx.moveTo(o.x, o.y);
    ctx.arc(o.x, o.y, escala(vp, a.radio.n), desde, hasta, true);
    if (a.clase !== "arco") ctx.closePath();
  };
  f.arcos.forEach((a, i) => {
    const color = colorCurva(colores.arcos[i]);
    contorno(a);
    if (a.clase !== "arco") { ctx.fillStyle = css(color, 0.2); ctx.fill(); }
    pluma(css(color), GROSOR[a.estilo?.grosor ?? (a.clase === "arco" ? "thick" : "normal")], a.estilo?.trazo); ctx.stroke();
  });
  const punta = (q: Px, u: Px): void => {
    const atras = mover(q, u, -7), n = { x: -u.y, y: u.x };
    ctx.setLineDash([]);
    trazar([mover(atras, n, -4), q, mover(atras, n, 4)]); ctx.stroke();
  };
  for (const t of f.transformaciones) {
    const { tramos, arco } = guiasDe(t);
    if (t.eje && !dibujada(f, t.eje)) { trazar(extremosPx(vp, { tipo: "recta", ...t.eje })); pluma(pal.etiqueta, 1.4); ctx.setLineDash([12, 4, 2, 4]); ctx.stroke(); }
    for (const { a, b, flecha } of tramos) {
      const p = px(a), q = px(b), u = unitario(p, q);
      trazar([p, q]); pluma(pal.etiqueta, 1.1, "dashed"); ctx.stroke();
      if (flecha && u.largo > 16) punta(mover(p, u, u.largo - 5), u);
    }
    if (!arco) continue;
    const o = px(arco.en), p = px(arco.desde), r = Math.hypot(p.x - o.x, p.y - o.y), desde = Math.atan2(p.y - o.y, p.x - o.x), giro = -arco.grados * Math.PI / 180;
    const vueltas = Math.max(-2 * Math.PI, Math.min(2 * Math.PI, giro)), hasta = desde + vueltas, recorte = Math.min(6 / Math.max(r, 1), Math.abs(vueltas) / 3) * Math.sign(vueltas);
    ctx.beginPath(); ctx.arc(o.x, o.y, r, desde, hasta - recorte, vueltas < 0);
    pluma(pal.etiqueta, 1.1, "dashed"); ctx.stroke();
    if (Math.abs(vueltas) * r > 20) {
      const fin = hasta - recorte, s = Math.sign(vueltas);
      punta({ x: o.x + r * Math.cos(fin), y: o.y + r * Math.sin(fin) }, { x: -Math.sin(fin) * s, y: Math.cos(fin) * s });
    }
  }
  for (const t of f.transportadores) {
    const { r, en } = reglaDe(t, px), tope = t.entero ? 360 : 180;
    ctx.beginPath();
    for (let g = 0; g <= tope; g += 3) { const p = en(g, r); if (g) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); }
    if (!t.entero) ctx.closePath();
    ctx.fillStyle = pal.guiaCrosshair; ctx.globalAlpha = 0.35; ctx.fill(); ctx.globalAlpha = 1;
    pluma(pal.etiqueta, 1); ctx.stroke();
    ctx.beginPath();
    for (let g = 0; g < tope + (t.entero ? 0 : 1); g += r > 90 ? 5 : 10) {
      const p = en(g, r), q = en(g, r - (g % 30 === 0 ? 9 : g % 10 === 0 ? 6 : 3));
      ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y);
    }
    ctx.stroke();
    ctx.fillStyle = pal.etiqueta; ctx.font = `10px ${pal.fuente}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (const { g, p } of cifrasDe(t, f, px)) ctx.fillText(String(g), p.x, p.y);
  }
  for (const r of f.rectas) {
    const color = r.estilo?.color !== undefined ? css(colorCurva(r.estilo.color)) : r.construida ? pal.etiqueta : pal.trigCircunferencia;
    trazar(extremosPx(vp, r));
    pluma(color, r.estilo?.grosor ? GROSOR[r.estilo.grosor] : r.construida ? 1.3 : r.tipo === "segmento" ? 2 : 1.5,
      r.clase === "prolongacion" ? "dotted" : r.estilo?.trazo ?? (r.construida && r.clase !== "apotema" && r.clase !== "radio" ? "dashed" : "solid"));
    ctx.stroke();
  }
  f.poligonos.forEach((p, i) => {
    trazar(p.vertices.map(px), true);
    pluma(css(colorCurva(colores.poligonos[i])), GROSOR[p.estilo?.grosor ?? "normal"], p.estilo?.trazo); ctx.stroke();
  });

  const tinta = pal.trigRadio;
  const sector = (en: Punto, hacia: readonly [Punto, Punto], radio: number, mayor = false): { o: Px; r: number; a0: number; a1: number } | null => {
    const o = px(en), u = unitario(o, px(hacia[0])), v = unitario(o, px(hacia[1]));
    if (!u.largo || !v.largo) return null;
    let a0 = Math.atan2(u.y, u.x), giro = Math.atan2(v.y, v.x) - a0;
    giro = Math.atan2(Math.sin(giro), Math.cos(giro));
    if (Math.abs(giro) > Math.PI - 1e-6) giro = Math.PI;
    if (giro < 0) { a0 += giro; giro = -giro; }
    if (mayor) { a0 += giro; giro = 2 * Math.PI - giro; }
    return { o, r: Math.min(radio, 0.4 * u.largo, 0.4 * v.largo), a0, a1: a0 + giro };
  };
  const niveles = nivelesDe(f.angulos);
  for (const a of f.angulos) {
    if (conCuadradito(a, marcas)) continue;
    if (!a.clase) {
      const s = arcoDe(a, niveles.get(a) ?? 0, px), color = colorCurva(colorAngulo(f, colores, a));
      if (!s) continue;
      const tramo = arcoEnTramos(s);
      if (Math.abs(s.giro) <= 360) { trazar([s.o, ...tramo], true); ctx.fillStyle = css(color, a.derivado ? 0.1 : 0.18); ctx.fill(); }
      trazar(tramo); pluma(css(color), 1.6, a.estilo?.trazo); ctx.stroke();
      if (a.flecha && Math.abs(s.giro) * s.r * Math.PI / 180 > 14) { const fin = s.en(1), atras = s.en(1 - Math.min(0.3, 7 / (Math.abs(s.giro) * s.r * Math.PI / 180))); punta(fin, unitario(atras, fin)); }
      continue;
    }
    const s = sector(a.vertice, a.lados, a.clase ? ARCO_PX : ANGULO_PX, a.mayor);
    if (!s) continue;
    const color = colorCurva(colorAngulo(f, colores, a));
    ctx.beginPath(); ctx.moveTo(s.o.x, s.o.y); ctx.arc(s.o.x, s.o.y, s.r, s.a0, s.a1); ctx.closePath();
    ctx.fillStyle = css(color, 0.18); ctx.fill();
    ctx.beginPath(); ctx.arc(s.o.x, s.o.y, s.r, s.a0, s.a1);
    pluma(css(color), 1.6, a.estilo?.trazo); ctx.stroke();
  }
  pluma(tinta, 1.3);
  for (const m of marcas.arcos) for (let k = 0; k < m.n; k++) {
    const s = sector(m.en, m.hacia, ARCO_PX);
    if (!s || s.r <= 3.5 * k) continue;
    ctx.beginPath(); ctx.arc(s.o.x, s.o.y, s.r - 3.5 * k, s.a0, s.a1); ctx.stroke();
    if (!m.raya || k > 0) continue;
    const medio = (s.a0 + s.a1) / 2, u = { x: Math.cos(medio), y: Math.sin(medio) }, fondo = s.r - 3.5 * (m.n - 1);
    trazar([mover(s.o, u, fondo - 3.5), mover(s.o, u, s.r + 3.5)]); ctx.stroke();
  }
  for (const m of marcas.rectos) {
    const o = px(m.en), u = unitario(o, px(m.hacia[0])), v = unitario(o, px(m.hacia[1]));
    const l = Math.min(RECTO_PX, ...[u.largo, v.largo].filter((x) => x > 1).map((x) => 0.35 * x));
    trazar([mover(o, u, l), mover(mover(o, u, l), v, l), mover(o, v, l)]);
    ctx.stroke();
  }
  for (const m of marcas.iguales) {
    const a = px(m.a), b = px(m.b), u = unitario(a, b);
    if (u.largo < 14 + 4 * m.n) continue;
    const c = mover(a, u, u.largo / 2), n = { x: -u.y, y: u.x };
    for (let k = 0; k < m.n; k++) {
      const q = mover(c, u, 4 * (k - (m.n - 1) / 2));
      trazar([mover(q, n, -5), mover(q, n, 5)]); ctx.stroke();
    }
  }
  for (const m of marcas.paralelos) {
    const a = px(m.a), b = px(m.b), u = unitario(a, b);
    if (u.largo < 24 + 5 * m.n) continue;
    const libre = (s: number): boolean => { const q = mover(a, u, u.largo * s); return marcas.rectos.every((r) => { const o = px(r.en); return Math.hypot(o.x - q.x, o.y - q.y) > RECTO_PX + 6 + 3 * m.n; }); };
    const sitios = m.aparte ? [0.34, 0.66, 0.25, 0.75] : [0.5, 0.34, 0.66], c = mover(a, u, u.largo * (sitios.find(libre) ?? sitios[0])), n = { x: -u.y, y: u.x };
    for (let k = 0; k < m.n; k++) {
      const q = mover(c, u, 5 * (k - (m.n - 1) / 2) + 3), atras = mover(q, u, -6);
      trazar([mover(atras, n, -4.5), q, mover(atras, n, 4.5)]); ctx.stroke();
    }
  }
  ctx.setLineDash([]);
  for (const p of f.puntos.values()) {
    if (p.extremo || sigueEnSuSitio(f, vp, p)) continue;
    const o = px(p.en), r = p.dado ? 3.6 : 3;
    if (p.nombre === activo) {
      ctx.beginPath(); ctx.arc(o.x, o.y, 10, 0, 2 * Math.PI);
      ctx.fillStyle = pal.guiaCrosshair; ctx.fill();
    }
    ctx.beginPath(); ctx.arc(o.x, o.y, r, 0, 2 * Math.PI);
    ctx.fillStyle = tintaDePunto(f, colores, p); ctx.fill();
  }
  ctx.restore();
}

/** Radio y graduación del transportador, que nunca llega al extremo del lado. */
function reglaDe(t: TransportadorFigura, px: (p: Punto) => Px): { readonly o: Px; readonly r: number; readonly en: (g: number, d: number) => Px } {
  const o = px(t.en), p = px(t.desde), a0 = Math.atan2(p.y - o.y, p.x - o.x), s = t.horario ? 1 : -1;
  return { o, r: Math.min(130, TRANSPORTADOR * Math.hypot(p.x - o.x, p.y - o.y)), en: (g, d) => ({ x: o.x + d * Math.cos(a0 + s * g * Math.PI / 180), y: o.y + d * Math.sin(a0 + s * g * Math.PI / 180) }) };
}

/** Los números de la regla, corridos lo justo cuando un lado pasa por encima. */
function cifrasDe(t: TransportadorFigura, f: Figura, px: (p: Punto) => Px): { readonly g: number; readonly p: Px }[] {
  const { o, r, en } = reglaDe(t, px), tope = t.entero ? 330 : 180;
  if (r <= 50) return [];
  const lados = f.rectas.filter((q) => q.clase === "ladoAngulo" && q.a === t.en).map((q) => unitario(o, px(q.b)));
  const cerca = (p: Px): boolean => lados.some((u) => (p.x - o.x) * u.x + (p.y - o.y) * u.y > 0 && Math.abs((p.x - o.x) * u.y - (p.y - o.y) * u.x) < 10);
  const aparte = 13 * 180 / Math.PI / (r - 18);
  return Array.from({ length: tope / 30 + 1 }, (_, i) => i * 30).map((g) => {
    const giros = !t.entero && g === 0 ? [aparte] : !t.entero && g === 180 ? [-aparte] : [0, aparte, -aparte];
    return { g, p: giros.map((d) => en(g + d, r - 18)).find((p) => !cerca(p)) ?? en(g + giros[giros.length - 1], r - 18) };
  });
}

/** Lo que ocupa una fórmula corta, en píxeles: sus letras visibles, con los subíndices más estrechos. */
function medidaDe(tex: string): { ancho: number; alto: number } {
  const fraccion = /\\frac\{([^{}]*)\}\{([^{}]*)\}/.exec(tex);
  if (fraccion) {
    const [arriba, abajo, resto] = [fraccion[1], fraccion[2], tex.replace(fraccion[0], "")].map(medidaDe);
    return { ancho: 0.75 * Math.max(arriba.ancho, abajo.ancho) + 4 + resto.ancho, alto: 26 };
  }
  tex = tex.replace(/\\(?:left|right|,|;)|\\text\{([^{}]*)\}/g, "$1");
  const [base, sub = ""] = tex.replace(/\^\\circ/g, "'").replace(/\\[a-zA-Z]+/g, "x").replace(/[{}\s]/g, "").split("_");
  return { ancho: 10 * base.replace(/'/g, "").length + 4 * (base.split("'").length - 1) + 7 * sub.length, alto: sub ? 17 : 14 };
}

export interface EtiquetaGeo extends Etiqueta { readonly tex: string; readonly tinta: string }

const vueltas = (desde: number): number[] => [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6, 7, -7, 8].map((k) => desde + k * Math.PI / 8);

/** Los lados de un triángulo llevan la minúscula del vértice opuesto, si solo hay uno y no se confunden con otra letra. */
export function letrasDeLados(f: Figura): readonly string[] | null {
  const triangulos = f.poligonos.filter((p) => p.vertices.length === 3 && !p.imagen);
  if (triangulos.length !== 1 || triangulos[0].rotulos || f.comparaciones.some((c) => c.relacion !== "congruentes" || c.pide === "semejantes")) return null;
  const letras = triangulos[0].nombres.map((n) => n.toLowerCase());
  const ocupadas = new Set(f.rectas.map((r) => r.nombre));
  return letras.some((l) => ocupadas.has(l)) ? null : letras;
}

/** Qué hay que rotular, con los sitios posibles de cada etiqueta, y lo que no deben pisar. */
export function etiquetasDe(
  f: Figura, vp: Viewport, marcas: Marcas, conEjes = false,
): { readonly etiquetas: readonly EtiquetaGeo[]; readonly obstaculos: Obstaculos } {
  const pal = paletaPlano(), colores = coloresDe(f), px = (p: Punto): Px => aPx(vp, p);
  const etiquetas: EtiquetaGeo[] = [], tramos: (readonly [Px, Px])[] = [];
  const visible = (p: Px): boolean => p.x > -20 && p.y > -20 && p.x < vp.anchoPx + 20 && p.y < vp.altoPx + 20;
  for (const p of f.poligonos) p.vertices.forEach((v, i) => tramos.push([px(v), px(p.vertices[(i + 1) % p.vertices.length])]));
  for (const r of f.rectas) tramos.push(extremosPx(vp, r));
  for (const m of marcas.rectos) {
    const o = px(m.en), u = unitario(o, px(m.hacia[0])), v = unitario(o, px(m.hacia[1])), esquina = mover(mover(o, u, RECTO_PX), v, RECTO_PX);
    tramos.push([mover(o, u, RECTO_PX), esquina], [mover(o, v, RECTO_PX), esquina]);
  }
  for (const t of f.transformaciones) {
    const { tramos: guias, arco } = guiasDe(t);
    tramos.push(...guias.map(({ a, b }) => [px(a), px(b)] as const), ...(t.eje ? [extremosPx(vp, { tipo: "recta", ...t.eje })] : []));
    if (!arco) continue;
    const o = px(arco.en), p = px(arco.desde), r = Math.hypot(p.x - o.x, p.y - o.y), desde = Math.atan2(p.y - o.y, p.x - o.x), giro = -arco.grados * Math.PI / 180;
    const pasos = Math.max(2, Math.ceil(Math.min(Math.abs(giro), 2 * Math.PI) / 0.3)), en = (s: number): Px => ({ x: o.x + r * Math.cos(desde + giro * s), y: o.y + r * Math.sin(desde + giro * s) });
    for (let k = 0; k < pasos; k++) tramos.push([en(k / pasos), en((k + 1) / pasos)]);
    const tex = gradosLatex(arco.grados), m = medidaDe(tex);
    const candidatos = [14, 20, -16].flatMap((d) => [0.5, 0.42, 0.58, 0.34, 0.66].map((s) => mover(en(s), unitario(o, en(s)), d + Math.sign(d) * (m.ancho - 10) / 4)));
    if (r > 24 && candidatos.some(visible)) etiquetas.push({ id: `g:${t.fila}`, tex, tinta: pal.etiqueta, ...m, candidatos });
  }
  if (conEjes) {
    const { x, y } = { x: aPantallaX(vp, 0), y: aPantallaY(vp, 0) };
    tramos.push([{ x, y: 0 }, { x, y: vp.altoPx }], [{ x: 0, y }, { x: vp.anchoPx, y }]);
  }
  const circulos = f.circulos.flatMap((c) => [c.radio, ...(c.interior ? [c.interior] : [])].map((r) => ({ c: px(c.en), r: escala(vp, r.n) })))
    .concat(f.transportadores.map((t) => { const { o, r } = reglaDe(t, px); return { c: o, r }; }));
  for (const a of f.arcos) if (a.clase !== "arco") tramos.push(...a.clase === "sector" ? [[px(a.en), px(a.a)], [px(a.en), px(a.b)]] as const : [[px(a.a), px(a.b)]] as const);

  const callados = new Set(f.poligonos.flatMap((p) => p.automatico && p.nombres.length > LETRAS_MAXIMAS ? p.nombres : []));
  for (const p of f.puntos.values()) {
    const o = px(p.en), m = medidaDe(p.nombre);
    if (!visible(o) || callados.has(p.nombre) || sigueEnSuSitio(f, vp, p)) continue;
    let sx = 0, sy = 0;
    for (const [a, b] of tramos) for (const [q, r] of [[a, b], [b, a]])
      if (Math.hypot(q.x - o.x, q.y - o.y) < 0.5) { const u = unitario(q, r); sx += u.x; sy += u.y; }
    if (p.circulo) { const u = unitario(o, px(p.circulo.en)); sx += u.x; sy += u.y; }
    // Hacia fuera de los lados que salen del punto; suelto, arriba a la derecha.
    const hueco = f.angulos.some((a) => a.mayor && a.vertice === p.en) ? -1 : 1;
    const fuera = Math.hypot(sx, sy) > 0.05 ? Math.atan2(-sy * hueco, -sx * hueco) : -Math.PI / 4;
    const candidatos = (hueco < 0 ? [24, 30] : [15, 22]).flatMap((d) => vueltas(fuera).map((a) =>
      ({ x: o.x + Math.cos(a) * (d + (m.ancho - 10) / 2), y: o.y + Math.sin(a) * d })));
    etiquetas.push({ id: `p:${p.nombre}`, tex: p.nombre, tinta: p.extremo ? pal.trigCircunferencia : tintaDePunto(f, colores, p), ...m, candidatos });
  }
  const niveles = nivelesDe(f.angulos);
  for (const a of f.angulos) {
    if (a.clase) continue;
    const s = arcoDe(a, niveles.get(a) ?? 0, px), tex = rotuloAngulo(a);
    if (!s || !visible(s.o)) continue;
    const cuadrado = conCuadradito(a, marcas), arco = arcoEnTramos(s, 15);
    if (!cuadrado) arco.slice(1).forEach((p, i) => tramos.push([arco[i], p]));
    if (!tex) continue;
    const m = medidaDe(tex), giros = Math.abs(s.giro) > 360 ? [0.5, 0.4, 0.3, 0.2] : [0.5, 0.42, 0.58, 0.34, 0.66, 0.24, 0.76];
    const candidatos = [12, 19, 28, 40, 56, 76, 100, 128].flatMap((d) => giros.map((t) => {
      const u = unitario(s.o, s.en(t)), lejos = s.r + d - (cuadrado ? 5 : 0) + Math.abs(u.x) * (m.ancho - 10) / 2 + Math.abs(u.y) * (m.alto - 14) / 2;
      return mover(s.o, u, lejos);
    }));
    etiquetas.push({ id: `a:${a.nombres.join(" ")}:${tex}`, tex, tinta: css(colorCurva(colorAngulo(f, colores, a))), ...m, candidatos });
  }
  for (const a of f.angulos) {
    if (!a.clase) continue;
    const o = px(a.vertice), u = unitario(o, px(a.lados[0])), v = unitario(o, px(a.lados[1]));
    if (!visible(o) || !u.largo || !v.largo) continue;
    if (marcas.rectos.some((r) => r.en === a.vertice && r.hacia.every((h) => a.lados.includes(h)))) continue;
    const s = { x: u.x + v.x, y: u.y + v.y }, plano = Math.hypot(s.x, s.y) < 1e-3;
    const medio = plano ? Math.atan2(u.x, -u.y) : Math.atan2(s.y, s.x) + (a.mayor ? Math.PI : 0);
    const medida = Math.acos(Math.max(-1, Math.min(1, u.x * v.x + u.y * v.y))), abertura = (a.mayor ? 2 * Math.PI - medida : medida) / 2;
    const giros = [0, 0.14, -0.14, 0.3, -0.3, 0.46, -0.46, 0.64, -0.64].filter((g) => Math.abs(g) < 0.2 || Math.abs(g) < abertura * 0.75);
    const candidatos = [34, 40, 47, 56].flatMap((d) => giros.map((g) => ({ x: o.x + Math.cos(medio + g) * d, y: o.y + Math.sin(medio + g) * d })));
    etiquetas.push({ id: `a:${a.nombres.join(" ")}`, tex: a.letra, tinta: css(colorCurva(colorAngulo(f, colores, a))), ...medidaDe(a.letra), candidatos });
  }
  f.arcos.forEach((a, i) => {
    if (a.clase !== "arco") return;
    const o = px(a.en), [desde, hasta] = girosDe(vp, a), tex = gradosLatex(a.grados.n), m = medidaDe(tex), medio = (desde + hasta) / 2, R = escala(vp, a.radio.n);
    const candidatos = [13, 18, -15].flatMap((d) => [0, 0.12, -0.12, 0.24, -0.24].map((s) => {
      const g = medio + s * (hasta - desde), lejos = R + Math.sign(d) * Math.abs(Math.cos(g)) * (m.ancho - 10) / 2 + d;
      return { x: o.x + Math.cos(g) * lejos, y: o.y + Math.sin(g) * lejos };
    }));
    if (candidatos.some(visible)) etiquetas.push({ id: `o:${a.fila}`, tex, tinta: css(colorCurva(colores.arcos[i])), ...m, candidatos });
  });
  const letras = letrasDeLados(f);
  if (letras) {
    const i = f.poligonos.findIndex((p) => p.vertices.length === 3 && !p.imagen), t = f.poligonos[i], horario = areaConSigno(t.vertices).n < 0;
    letras.forEach((l, k) => {
      const a = px(t.vertices[(k + 1) % 3]), b = px(t.vertices[(k + 2) % 3]), u = unitario(a, b), c = mover(a, u, u.largo / 2);
      if (u.largo < 26 || !visible(c)) return;
      const n = horario ? { x: u.y, y: -u.x } : { x: -u.y, y: u.x };
      const candidatos = [14, 19].flatMap((d) => [0, 0.14, -0.14, 0.26, -0.26].map((s) => mover(mover(c, u, s * u.largo), n, d)))
        .concat([0, 0.2, -0.2].map((s) => mover(mover(c, u, s * u.largo), n, -14)));
      etiquetas.push({ id: `l:${l}`, tex: l, tinta: css(colorCurva(colores.poligonos[i])), ...medidaDe(l), candidatos });
    });
  }
  const medidos = new Set<string>();
  f.poligonos.forEach((p, i) => {
    if (!p.rotulos) return;
    const tinta = css(colorCurva(colores.poligonos[i])), s = areaConSigno(p.vertices).n < 0 ? -1 : 1, v = p.vertices.map(px), n = p.nombres;
    [0, 1, 2].forEach((k) => medidos.add([n[k], n[(k + 1) % 3]].sort().join("|")));
    for (const { clase, k, tex } of p.rotulos) {
      const m = medidaDe(tex), a = v[(k + 1) % 3], b = v[(k + 2) % 3], u = unitario(a, b);
      if (clase === "lado") {
        if (u.largo < 26) continue;
        const w = { x: -u.y * s, y: u.x * s }, d = 14 + Math.abs(w.x) * (m.ancho - 10) / 2 + Math.abs(w.y) * (m.alto - 14) / 2;
        etiquetas.push({ id: `d:${n[k]}:l:${tex}`, tex, tinta, ...m, candidatos: [d, d + 5, d + 12].flatMap((x) => [0, 0.14, -0.14, 0.26, -0.26].map((q) => mover(mover(a, u, (0.5 + q) * u.largo), w, x))) });
      } else if (!marcas.rectos.some((q) => q.en === p.vertices[k])) {
        const p1 = unitario(v[k], a), p2 = unitario(v[k], b), medio = Math.atan2(p1.y + p2.y, p1.x + p2.x);
        etiquetas.push({ id: `d:${n[k]}:a:${tex}`, tex, tinta: pal.etiqueta, ...m, candidatos: [32, 39, 47, 56].flatMap((x) => [0, 0.15, -0.15, 0.3, -0.3].map((g) => mover(v[k], { x: Math.cos(medio + g), y: Math.sin(medio + g) }, x + Math.abs(Math.cos(medio + g)) * (m.ancho - 14) / 2))) });
      }
    }
  });
  for (const c of f.comparaciones) if (c.relacion !== "congruentes" || c.pide === "semejantes") for (const [nombres, v, lados] of [[c.a, c.va, c.ladosA], [c.b, c.vb, c.ladosB]] as const) {
    const n = nombres.length, i = f.poligonos.findIndex((p) => p.nombres.length === n && p.nombres.every((x) => nombres.includes(x))), horario = areaConSigno(v).n < 0;
    lados.forEach((lado, k) => {
      const clave = [nombres[k], nombres[(k + 1) % n]].sort().join("|"), a = px(v[k]), b = px(v[(k + 1) % n]), u = unitario(a, b), c = mover(a, u, u.largo / 2);
      if (medidos.has(clave) || u.largo < 26 || !visible(c)) return;
      medidos.add(clave);
      const exacto = surdoLatex(lado), tex = exacto && medidaDe(exacto).ancho <= 40 ? exacto : decimalLatex(Number(lado.n.toPrecision(4))), m = medidaDe(tex);
      const w = horario ? { x: u.y, y: -u.x } : { x: -u.y, y: u.x }, d = 14 + Math.abs(w.x) * (m.ancho - 10) / 2;
      const candidatos = [d, d + 5, d + 12].flatMap((s) => [0, 0.14, -0.14, 0.26, -0.26].map((q) => mover(mover(c, u, q * u.largo), w, s)));
      etiquetas.push({ id: `s:${clave}`, tex, tinta: i < 0 ? pal.etiqueta : css(colorCurva(colores.poligonos[i])), ...m, candidatos });
    });
  }
  f.poligonos.forEach((p, i) => {
    if (letras || !p.dado || medidos.has([p.nombres[0], p.nombres[1]].sort().join("|"))) return;
    for (const k of p.dado.escritos) {
      const a = px(p.vertices[k]), b = px(p.vertices[(k + 1) % p.vertices.length]), u = unitario(a, b), c = mover(a, u, u.largo / 2);
      if (u.largo < 26 || !visible(c)) continue;
      const lado = p.dado.lados[k], tex = coordenadaLatex(lado), n = { x: -u.y, y: u.x }, m = medidaDe(tex), d = 14 + Math.abs(n.x) * (m.ancho - 10) / 2;
      const candidatos = [d, d + 5, d + 14].flatMap((s) => [0, 0.14, -0.14, 0.26, -0.26].map((q) => mover(mover(c, u, q * u.largo), n, s)));
      etiquetas.push({ id: `m:${p.nombres[k]}:${tex}`, tex, tinta: css(colorCurva(colores.poligonos[i])), ...m, candidatos });
    }
  });
  for (const r of f.rectas) {
    const texto = r.nombre ?? r.rotulo;
    if (!texto) continue;
    const [a, b] = r.tipo === "segmento" ? extremosPx(vp, r) : recortar(extremosPx(vp, r), vp), u = unitario(a, b);
    if (u.largo < 20) continue;
    const n = u.x > 0 ? { x: u.y, y: -u.x } : { x: -u.y, y: u.x };
    const sitios = r.tipo === "segmento" ? [0.5, 0.4, 0.6, 0.3, 0.7] : [0.9, 0.1, 0.8, 0.2, 0.7, 0.3];
    const candidatos = sitios.flatMap((s) => [13, -13].map((d) => mover(mover(a, u, s * u.largo), n, d)));
    etiquetas.push({ id: `r:${texto}`, tex: texto, tinta: r.estilo?.color !== undefined ? css(colorCurva(r.estilo.color)) : pal.etiqueta, ...medidaDe(texto), candidatos });
  }
  return { etiquetas, obstaculos: { tramos, circulos, puntos: [...f.puntos.values()].map((p) => px(p.en)).concat(f.transportadores.flatMap((t) => cifrasDe(t, f, px).map((c) => c.p))).filter(visible) } };
}

function recortar([a, b]: readonly [Px, Px], vp: Viewport): readonly [Px, Px] {
  const dx = b.x - a.x, dy = b.y - a.y;
  let t0 = 0, t1 = 1;
  for (const [p, q] of [[-dx, a.x], [dx, vp.anchoPx - a.x], [-dy, a.y], [dy, vp.altoPx - a.y]]) {
    if (p < 0) t0 = Math.max(t0, q / p); else if (p > 0) t1 = Math.min(t1, q / p); else if (q < 0) return [a, a];
  }
  return t0 < t1 ? [{ x: a.x + t0 * dx, y: a.y + t0 * dy }, { x: a.x + t1 * dx, y: a.y + t1 * dy }] : [a, a];
}

export interface Encuadre { readonly x: number; readonly y: number; readonly semiY: number }

/** La vista que enseña la figura entera, con sitio para las etiquetas y los botones. */
export function encuadreDe(f: Figura, ancho: number, alto: number, bordes: { readonly derecho: number; readonly inferior: number }): Encuadre | null {
  const xs: number[] = [], ys: number[] = [];
  for (const { en } of f.puntos.values()) { xs.push(en.x.n); ys.push(en.y.n); }
  for (const r of f.rectas) if (r.tipo === "segmento") { xs.push(r.a.x.n, r.b.x.n); ys.push(r.a.y.n, r.b.y.n); }
  for (const c of f.circulos) { xs.push(c.en.x.n - c.radio.n, c.en.x.n + c.radio.n); ys.push(c.en.y.n - c.radio.n, c.en.y.n + c.radio.n); }
  for (const t of f.transportadores) {
    const dx = t.desde.x.n - t.en.x.n, dy = t.desde.y.n - t.en.y.n;
    for (let g = 0; g <= (t.entero ? 360 : 180); g += 30) {
      const a = (t.horario ? -g : g) * Math.PI / 180, k = TRANSPORTADOR;
      xs.push(t.en.x.n + k * (dx * Math.cos(a) - dy * Math.sin(a))); ys.push(t.en.y.n + k * (dx * Math.sin(a) + dy * Math.cos(a)));
    }
  }
  if (!xs.length) return null;
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  if (![x0, x1, y0, y1].every(Number.isFinite)) return null;
  const niveles = nivelesDe(f.angulos), salientes = f.angulos.filter((a) => !a.clase && (a.mayor || niveles.get(a))).map((a) => ANGULO_PX + NIVEL_PX * niveles.get(a)! + Math.min(24, Math.abs(a.giro?.n ?? 0) / 45) + 22);
  const abierta = f.rectas.some((r) => r.tipo !== "segmento") ? 1.35 : 1, margen = Math.max(34, ...salientes);
  const utilX = Math.max(60, ancho - margen - bordes.derecho), utilY = Math.max(60, alto - margen - bordes.inferior);
  const porPixel = Math.max((x1 - x0) * abierta / utilX, (y1 - y0) * abierta / utilY) || 4 / utilY;
  return { x: (x0 + x1) / 2 + porPixel * (bordes.derecho - margen) / 2, y: (y0 + y1) / 2 - porPixel * (bordes.inferior - margen) / 2, semiY: porPixel * alto / 2 };
}
