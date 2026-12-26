import type { MarkdownRenderChild } from "obsidian";
import { numeroATexto } from "../../engine/analysis/formatoNumero";
import { paletaPlano } from "../../engine/rendering/paleta";
import { asasDe, ejesLibres, enPlano, enRecta, mismaAsa, moverAsa, type Asa } from "../../espacio/arrastre";
import type { Camara3D } from "../../espacio/camara";
import { aMundo, aNormal, encajar, pasoBonito } from "../../espacio/composicion";
import { NOMBRES_EJE, type Caja, type Eje, type Escena3D, type Vec3 } from "../../espacio/contratos";
import { escalar, norma, punto, restar, sumar } from "../../espacio/vectores";
import { t } from "../../i18n";

type Sitio = readonly [number, number];
/** Cómo se lleva lo agarrado: en el plano que mira a la cámara, por un eje, por la normal de un plano o por la superficie. */
type Modo = "frente" | "normal" | "superficie" | Eje;
interface Agarre { readonly id: number; readonly asa: Asa; readonly modo: Modo; readonly desfase: Sitio }

const LARGO_FLECHA = 54, INICIO_FLECHA = 13;
/** Con límites escritos la caja no crece: fuera de ella el punto no se vería. */
const AIRE = 0.1;

export interface Asas {
  /** Las lee otra vez del texto: tras moverlas, cambiar un deslizador o recomponer la escena. */
  readonly rehacer: () => void;
  readonly pulsar: (e: PointerEvent, p: { x: number; y: number }) => boolean;
  readonly mover: (e: PointerEvent, p: { x: number; y: number }) => boolean;
  readonly soltar: (e: PointerEvent) => boolean;
  readonly rozar: (p: { x: number; y: number } | null) => void;
  readonly elegir: (asa: Asa | null) => void;
  readonly todas: () => readonly Asa[];
  readonly ocupada: () => boolean;
  /** Lo que se está tocando y cómo se lee. */
  readonly lectura: () => { en: Vec3; texto: string } | null;
  /** Lo que mide un píxel a la altura de un punto, en cada eje. */
  readonly porPixel: (en: Vec3) => Vec3;
  readonly pintar: (ctx: CanvasRenderingContext2D) => void;
}

export function montarAsas({ wrap, canvas, limpieza, camara, tactil, leer, tocar, alMover, alSoltar, programar }: {
  readonly wrap: HTMLElement; readonly canvas: HTMLElement; readonly limpieza: MarkdownRenderChild; readonly camara: Camara3D; readonly tactil: boolean;
  readonly leer: () => { texto: string; escena: Escena3D; caja: Caja; fija: boolean; poner: (s: string) => string };
  /** El punto de la superficie que hay en un píxel. */
  readonly tocar: (x: number, y: number) => Vec3 | null;
  readonly alMover: (texto: string) => void; readonly alSoltar: () => void; readonly programar: () => void;
}): Asas {
  const capa = wrap.createDiv({ cls: "lmath-asas" });
  let asas: readonly Asa[] = [], botones: HTMLElement[] = [], elegida: Asa | null = null, sobre: { asa: Asa; modo: Modo } | null = null, agarre: Agarre | null = null, cerca = tactil;

  const encaje = () => encajar(leer().caja);
  const enPantalla = (en: Vec3): Sitio | null => camara.proyectar(aNormal(encaje(), en));
  /** Lo que mide un píxel a la altura de un punto, en el espacio normalizado. */
  const pixelEn = (n: Vec3): number => {
    const a = camara.proyectar(n), b = camara.proyectar(sumar(n, escalar(camara.derecha, 0.01)));
    return a && b ? 0.01 / Math.hypot(b[0] - a[0], b[1] - a[1]) : 0.01;
  };
  const porPixel = (en: Vec3): Vec3 => { const e = encaje(), px = pixelEn(aNormal(e, en)); return [px / e.escala[0], px / e.escala[1], px / e.escala[2]]; };
  const haciaNormal = (d: Vec3): Vec3 => { const { escala } = encaje(); return [d[0] * escala[0], d[1] * escala[1], d[2] * escala[2]]; };

  const flechaDe = (asa: Asa, d: Vec3): { a: Sitio; b: Sitio } | null => {
    const n = aNormal(encaje(), asa.en), largo = norma(d), k = pixelEn(n) / largo, a = camara.proyectar(sumar(n, escalar(d, INICIO_FLECHA * k))), b = camara.proyectar(sumar(n, escalar(d, LARGO_FLECHA * k)));
    return a && b && Math.hypot(b[0] - a[0], b[1] - a[1]) > 12 ? { a, b } : null;
  };
  const unidad = (e: Eje): Vec3 => [e === 0 ? 1 : 0, e === 1 ? 1 : 0, e === 2 ? 1 : 0];
  const flechas = (asa: Asa): { modo: Modo; a: Sitio; b: Sitio }[] => {
    if (asa.clase === "contacto") return [];
    const una = (modo: Modo, d: Vec3) => { const f = flechaDe(asa, d); return f ? [{ modo, ...f }] : []; };
    return asa.clase === "plano" ? [...una("normal", haciaNormal(asa.normal)), ...una("normal", escalar(haciaNormal(asa.normal), -1))] : ejesLibres(asa).flatMap((e) => una(e, unidad(e)));
  };
  const buscar = (x: number, y: number): { asa: Asa; modo: Modo } | null => {
    let mejor: { asa: Asa; modo: Modo } | null = null, menor = tactil ? 24 : 12;
    for (const asa of asas) {
      const s = enPantalla(asa.en), d = s ? Math.hypot(s[0] - x, s[1] - y) : Infinity;
      if (d < menor) { menor = d; mejor = { asa, modo: asa.clase === "plano" ? "normal" : asa.clase === "contacto" ? "superficie" : "frente" }; }
    }
    if (!elegida || mejor && menor < INICIO_FLECHA) return mejor;
    let ancho = tactil ? 18 : 8;
    for (const { modo, a, b } of flechas(elegida)) {
      const dx = b[0] - a[0], dy = b[1] - a[1], k = Math.max(0, Math.min(1.1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy))), d = Math.hypot(a[0] + k * dx - x, a[1] + k * dy - y);
      if (d < ancho) { ancho = d; mejor = { asa: elegida, modo }; }
    }
    return mejor;
  };

  /** El eje que se queda quieto al arrastrar: el que más mira a la cámara. */
  const ejeQuieto = (): Eje => { const f = camara.adelante.map(Math.abs); return f.indexOf(Math.max(...f)) as Eje; };
  const destinoDe = ({ asa, modo, desfase }: Agarre, x: number, y: number): Vec3 | null => {
    const px = x - desfase[0], py = y - desfase[1];
    if (modo === "superficie") return tocar(px, py);
    const e = encaje(), n = aNormal(e, asa.en), { origen, dir } = camara.rayo(px, py);
    const q = modo === "frente" ? enPlano(n, ejeQuieto(), origen, dir) : enRecta(n, modo === "normal" && asa.clase === "plano" ? haciaNormal(asa.normal) : unidad(modo as Eje), origen, dir);
    return q && aMundo(e, q);
  };
  const dentro = (en: Vec3, asa: Asa): Vec3 | null => {
    const { caja, fija } = leer(), aire = fija || asa.clase !== "punto" ? 1e-9 : AIRE;
    if (asa.clase === "plano") {
      const { normal: n } = asa, borde = (lado: 0 | 1): number => n.reduce((r, v, e) => r + v * caja[e][v > 0 ? lado : 1 - lado], 0);
      // Un plano inclinado que solo roza una esquina no se vería ni se podría volver a agarrar.
      const margen = n.filter((v) => v !== 0).length > 1 ? 0.03 * (borde(1) - borde(0)) : 0, k = punto(n, en);
      return sumar(en, escalar(n, (Math.max(borde(0) + margen, Math.min(borde(1) - margen, k)) - k) / punto(n, n)));
    }
    return en.map((v, e) => { const m = aire * (caja[e][1] - caja[e][0]); return Math.max(caja[e][0] - m, Math.min(caja[e][1] + m, v)); }) as unknown as Vec3;
  };
  const llevar = (asa: Asa, destino: Vec3, px: Vec3, por: Eje | null = null): void => {
    const en = dentro(destino, asa), { texto } = leer(), nuevo = en ? moverAsa(texto, asa, en, px, por) : texto;
    if (nuevo === texto) return;
    alMover(nuevo);
    rehacer();
  };

  const PASOS = 50;
  const conTecla = (e: KeyboardEvent, asa: Asa): void => {
    if (e.key === "Escape") { canvas.focus({ preventScroll: true }); e.preventDefault(); return; }
    const { caja } = leer(), fino = e.shiftKey ? 0.1 : 1, paso = (largo: number): number => pasoBonito(largo, PASOS) * fino;
    const sentido = { ArrowRight: 1, ArrowUp: 1, PageUp: 1, ArrowLeft: -1, ArrowDown: -1, PageDown: -1 }[e.key];
    if (!sentido) return;
    e.preventDefault();
    e.stopPropagation();
    if (asa.clase === "plano") {
      const s = paso(Math.max(...asa.normal.map((n, i) => Math.abs(n) * (caja[i][1] - caja[i][0])))), v = (Math.round(asa.hueco.n / s) + sentido) * s;
      llevar(asa, sumar(asa.en, escalar(asa.normal, (v - asa.hueco.n) / punto(asa.normal, asa.normal))), asa.normal.map((n) => s / 100 / Math.max(Math.abs(n), 1e-9)) as unknown as Vec3);
      return;
    }
    const eje: Eje = e.key.startsWith("Page") ? 2 : e.key === "ArrowUp" || e.key === "ArrowDown" ? 1 : 0;
    if (!asa.huecos[eje]) return;
    const s = paso(caja[eje][1] - caja[eje][0]), en: [number, number, number] = [...asa.en];
    en[eje] = (Math.round(en[eje] / s) + sentido) * s;
    llevar(asa, en, [s / 100, s / 100, s / 100], eje);
  };

  const cifra = (v: number): string => { const s = numeroATexto(v, "evaluado"); return (Math.abs(Number(s) - v) > 1e-9 * (1 + Math.abs(v)) ? "≈ " : "") + s.replace("-", "−"); };
  const rotulo = (asa: Asa): string => {
    if (asa.clase !== "plano") return `${asa.nombre && !/[\\{}]/.test(asa.nombre) ? `${asa.nombre} ` : ""}(${asa.en.map(cifra).join(", ")})`;
    return asa.ecuacion.includes("\\") ? cifra(asa.hueco.n) : asa.ecuacion.replace(/-/g, "−");
  };
  function rehacer(): void {
    const { texto, escena, caja, poner } = leer(), nuevas = asasDe(texto, escena, caja, poner), de = (a: Asa | null): Asa | null => a && (nuevas.find((b) => mismaAsa(a, b)) ?? null);
    const iguales = nuevas.length === asas.length && nuevas.every((a, i) => mismaAsa(a, asas[i]));
    elegida = de(elegida);
    if (sobre) { const asa = de(sobre.asa); sobre = asa && { asa, modo: sobre.modo }; }
    asas = nuevas;
    if (!iguales) {
      capa.empty();
      botones = asas.map((_, i) => {
        const b = capa.createDiv({ cls: "lmath-asa", attr: { role: "button", tabindex: "0" } });
        b.addEventListener("focus", () => { elegida = asas[i]; cerca = true; programar(); });
        b.addEventListener("blur", () => { if (elegida && mismaAsa(elegida, asas[i])) elegida = null; cerca = tactil; programar(); });
        b.addEventListener("keydown", (e) => conTecla(e, asas[i]));
        return b;
      });
    }
    botones.forEach((b, i) => b.setAttr("aria-label", t().espacio.mover(rotulo(asas[i]))));
    programar();
  }
  const resaltar = (nuevo: { asa: Asa; modo: Modo } | null): void => {
    if (nuevo?.modo === sobre?.modo && (nuevo && sobre ? mismaAsa(nuevo.asa, sobre.asa) : nuevo === sobre)) return;
    sobre = nuevo;
    canvas.toggleClass("lmath-sobre-punto", nuevo !== null);
    programar();
  };
  const alAcercarse = (si: boolean) => () => { if (tactil || cerca === si) return; cerca = si; programar(); };
  wrap.addEventListener("pointerenter", alAcercarse(true));
  wrap.addEventListener("pointerleave", alAcercarse(false));
  limpieza.register(() => { agarre = null; });

  /** Mientras se arrastra un plano, su asa sigue en la recta por la que se lleva y no salta de arista. */
  const sitioDe = (asa: Asa): Vec3 => agarre?.asa.clase === "plano" && asa.clase === "plano" && mismaAsa(asa, agarre.asa)
    ? sumar(agarre.asa.en, escalar(asa.normal, punto(asa.normal, restar(asa.en, agarre.asa.en)) / punto(asa.normal, asa.normal))) : asa.en;
  const activaAhora = (): Asa | null => agarre ? asas.find((a) => mismaAsa(a, agarre!.asa)) ?? null : elegida;
  return {
    lectura: () => { const a = agarre ? activaAhora() : sobre?.asa ?? elegida; return a && { en: sitioDe(a), texto: rotulo(a) }; },
    rehacer, porPixel, todas: () => asas, ocupada: () => agarre !== null,
    elegir: (asa) => { elegida = asa; programar(); },
    pulsar: (e, { x, y }) => {
      if (agarre) return true;
      const de = e.button === 0 ? buscar(x, y) : null, s = de && enPantalla(de.asa.en);
      if (!de || !s) { if (elegida) { elegida = null; programar(); } return false; }
      elegida = de.asa;
      agarre = { id: e.pointerId, asa: de.asa, modo: de.modo, desfase: [x - s[0], y - s[1]] };
      resaltar(de);
      programar();
      return true;
    },
    mover: (e, { x, y }) => {
      if (!agarre) return false;
      if (e.pointerId !== agarre.id) return true;
      const destino = destinoDe(agarre, x, y), asa = asas.find((a) => mismaAsa(a, agarre!.asa));
      if (destino && asa) llevar(asa, typeof agarre.modo !== "number" ? destino : asa.en.map((v, i) => i === agarre!.modo ? destino[i] : v) as unknown as Vec3, porPixel(asa.en));
      return true;
    },
    soltar: (e) => {
      if (!agarre) return false;
      if (e.pointerId !== agarre.id) return true;
      agarre = null;
      if (tactil) resaltar(null);
      alSoltar();
      return true;
    },
    rozar: (p) => resaltar(p && buscar(p.x, p.y)),
    pintar: (ctx) => {
      const pal = paletaPlano(), estilo = canvas.win.getComputedStyle(canvas), acento = estilo.getPropertyValue("--lmath-acento").trim() || pal.textoCrosshair;
      const flecha = (a: Sitio, b: Sitio, color: string, grueso: number): void => {
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l;
        const trazar = (): void => {
          ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
          ctx.moveTo(b[0] - 6 * ux - 4 * uy, b[1] - 6 * uy + 4 * ux); ctx.lineTo(b[0], b[1]); ctx.lineTo(b[0] - 6 * ux + 4 * uy, b[1] - 6 * uy - 4 * ux);
          ctx.stroke();
        };
        ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.setLineDash([]);
        ctx.strokeStyle = pal.halo; ctx.lineWidth = grueso + 3; trazar();
        ctx.strokeStyle = color; ctx.lineWidth = grueso; trazar();
      };
      const activa = activaAhora();
      for (const leida of asas) {
        const asa = { ...leida, en: sitioDe(leida) }, s = enPantalla(asa.en), suya = activa !== null && mismaAsa(asa, activa), tocada = sobre !== null && mismaAsa(asa, sobre.asa);
        if (!s || !(suya || tocada || cerca && asa.clase === "plano")) continue;
        const modo = agarre?.modo ?? (tocada ? sobre!.modo : null), visibles = suya || tocada && asa.clase === "plano" ? flechas(asa).filter((f) => !agarre || agarre.modo === f.modo) : [];
        for (const f of visibles) {
          const viva = modo === f.modo && f.modo !== "frente";
          flecha(f.a, f.b, viva ? acento : pal.textoCrosshair, 1.75);
          if (typeof f.modo !== "number") continue;
          const l = Math.hypot(f.b[0] - s[0], f.b[1] - s[1]);
          ctx.font = `600 11.5px ${pal.fuente}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.lineWidth = 3; ctx.strokeStyle = pal.halo; ctx.fillStyle = viva ? acento : pal.textoCrosshair;
          const x = f.b[0] + 11 * (f.b[0] - s[0]) / l, y = f.b[1] + 11 * (f.b[1] - s[1]) / l;
          ctx.strokeText(NOMBRES_EJE[f.modo], x, y); ctx.fillText(NOMBRES_EJE[f.modo], x, y);
        }
        ctx.beginPath(); ctx.arc(s[0], s[1], asa.clase === "plano" ? 5 : 8.5, 0, 2 * Math.PI);
        if (asa.clase === "plano") { ctx.fillStyle = suya || tocada ? acento : pal.textoCrosshair; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = pal.halo; ctx.stroke(); }
        else { ctx.lineWidth = 4; ctx.strokeStyle = pal.halo; ctx.stroke(); ctx.lineWidth = 2; ctx.strokeStyle = acento; ctx.stroke(); }
      }
    },
  };
}
