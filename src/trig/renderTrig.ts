// Renderizador propio del círculo (Canvas 2D)
//
// `_trig` NO pasa por `ProveedorGeometria` ni por la `Escena`. Ese contrato existe para
// desacoplar ESTRATEGIAS DE TRAZADO de curvas —muestreo adaptativo, continuación, marching
// squares— y aquí no hay ninguna: una circunferencia es un `arc()` del canvas, y forzarla a
// entrar como polilínea muestreada la dibujaría PEOR de lo que la dibuja el navegador. Lo que sí
// se comparte con el resto del plugin es el lienzo, la paleta y el host.
//
// El encuadre es FIJO: el círculo unidad siempre centrado y siempre entero. No hay cámara, ni
// zoom, ni paneo, así que tampoco hay viewport que mantener sincronizado — solo un centro y un
// radio en píxeles, recalculados cuando cambia la caja.
//
// ── LAS DOS REJILLAS ──────────────────────────────────────────────────────────────────────────
//
// El fondo lleva rejilla cartesiana 1:1 Y radios en los 16 ángulos clásicos, y no es indecisión: cada una mide una
// cosa que la otra no sabe medir.
//
//   • La CARTESIANA mide longitudes verticales y horizontales, que es lo que son el seno y el
//     coseno. «Este cateto mide medio» se COMPRUEBA con una celda; sin ella hay que creerse
//     el número del panel.
//   • Los RADIOS miden el ángulo, y caen exactamente sobre los notables, así que cada rótulo
//     del borde tiene una línea que lo ancla a su punto de la circunferencia.
//
// Lo que NO hay son anillos concéntricos, que es lo que completaría una rejilla polar de libro.
// Dos motivos: aquí el dibujo entero es r = 1 —los anillos habría que inventarlos a 0,25, no
// salen de la figura—, y sobre todo compiten con la protagonista: rodeada de círculos, la
// circunferencia unidad pasa a ser uno de los aros en vez de EL círculo.

import { colorCurva, paletaPlano } from "../engine/rendering/paleta";
import type { Etiqueta, Obstaculos, Px } from "../geometria/etiquetas";
import type { UnidadTrig } from "./bloqueTrig";
import type { ModeloTrig } from "./modeloTrig";
import { DOS_PI, aGrados } from "./modeloTrig";
import { radianesExactoTexto, type RazonesExactas } from "./exactosTrig";

/** Centro y radio en píxeles CSS. Todo el dibujo se deriva de estos tres números. */
export interface EncuadreTrig {
  readonly cx: number;
  readonly cy: number;
  /** Radio de la circunferencia unidad, en píxeles. */
  readonly R: number;
}

/**
 * Fracción del semilado más corto que ocupa el radio. El resto es margen, y no es decorativo: ahí
 * viven los rótulos de los notables (dos líneas: grados y radianes) y ahí asoma el de las
 * coordenadas de P. Con el círculo pegado al lienzo, ese texto quedaría fuera.
 */
const FRACCION_RADIO = 0.7;

/** Paso entre radios: los ángulos para los que el bloque tiene valor exacto. */
const PASO_RADIO_GRADOS = 15;

// Umbrales de rotulación del borde. Un rótulo que no cabe no es información de menos: es una
// mancha encima del dibujo, así que cada nivel tiene el radio mínimo a partir del cual aporta.
/** Por debajo de esto no se rotula ningún notable: solo quedan los radios y sus marcas. */
const RADIO_PARA_ROTULOS = 64;
/** A partir de aquí se rotulan los 16 clásicos (múltiplos de 30° y 45°); por debajo, los 4 ejes. */
const RADIO_PARA_LOS_DIECISEIS = 84;
/** Y a partir de aquí cada rótulo lleva sus DOS unidades, una debajo de la otra. */
const RADIO_PARA_DOBLE_UNIDAD = 125;
const CELDA = 0.5;
/** Distancia de la circunferencia al centro de cada rótulo del borde. */
const SEPARACION_ROTULO = 16;

export function encuadreTrig(anchoPx: number, altoPx: number): EncuadreTrig {
  return {
    cx: anchoPx / 2,
    cy: altoPx / 2,
    // El menor de los dos semilados: así el círculo entra entero sea cual sea la forma de la
    // caja, y sigue siendo REDONDO (mismo factor en los dos ejes, sin aspecto que corregir).
    R: Math.max(8, (Math.min(anchoPx, altoPx) / 2) * FRACCION_RADIO),
  };
}

/** La circunferencia es la curva del bloque: lleva el color de la primera curva de los demás. */
const colorCurva0 = (alfa = 1): string => {
  const [r, g, b, a] = colorCurva(0);
  return `rgba(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}, ${a * alfa})`;
};
const colorSector = (): string => colorCurva0();

/** Mundo → pantalla. La Y se invierte: en el plano crece hacia arriba, en el lienzo hacia abajo. */
const px = (e: EncuadreTrig, x: number): number => e.cx + x * e.R;
const py = (e: EncuadreTrig, y: number): number => e.cy - y * e.R;

/**
 * Las razones que se pueden DIBUJAR sobre la figura, cada una como el segmento que es.
 *
 * Se encienden por SEPARADO y pueden estar las tres a la vez. Que seno y coseno puedan verse
 * juntos no es un detalle: juntos SON el triángulo rectángulo inscrito, que es la figura que
 * explica de dónde salen las dos razones, y ninguna de las dos por su cuenta la enseña.
 */
export type ComponenteTrig = "seno" | "coseno" | "tangente";

/** Las tres, en el orden en que se ofrecen en el selector. */
export const COMPONENTES: readonly ComponenteTrig[] = ["seno", "coseno", "tangente"];

/**
 * Tono de cada componente, de la paleta VIVA. Lo consulta también el host para las muestras de
 * color del selector: la casilla tiene que enseñar exactamente el color con el que va a aparecer
 * el trazo, y eso solo se cumple si sale del mismo sitio.
 */
export function colorComponente(c: ComponenteTrig): string {
  const p = paletaPlano();
  return c === "seno" ? p.trigSeno : c === "coseno" ? p.trigCoseno : p.trigTangente;
}

/** Centro y tamaño, en píxeles. */
export interface Caja extends Px { readonly ancho: number; readonly alto: number }

interface OpcionesDibujo {
  /** Índice del ángulo ACTIVO: el que gobierna el arco, las componentes y el panel ⓘ. */
  readonly activo: number;
  /** Componentes encendidas. Vacío es el estado en que abre el bloque: la figura sola. */
  readonly componentes: ReadonlySet<ComponenteTrig>;
  /** Color por ángulo (rol de la paleta), para cuando hay varios en el bloque. */
  readonly colorDe: (indice: number) => string;
  /** Cajas de las etiquetas ya colocadas: el rótulo del borde que caería debajo de una no se pinta. */
  readonly ocupado: readonly Caja[];
  /**
   * Unidad con la que se ROTULA el borde. Es presentación pura: no toca ni el modelo ni la lectura
   * de la fuente —la entrada son radianes siempre—, solo cómo se escribe. Con sitio para la doble
   * unidad, el borde enseña grados y π a la vez y esta no interviene.
   */
  readonly unidad: UnidadTrig;
}

/** El ángulo escrito en la unidad de presentación activa. */
export function textoAngulo(m: ModeloTrig, unidad: UnidadTrig): string {
  if (unidad === "degrees") return textoGrados(m);
  if (unidad === "gradians") return `${textoGradianes(aGrados(m.radianes))} gon`;
  // En radianes, un notable se escribe como fracción de π —que es su forma útil— y lo demás en
  // decimal: "0.6109 rad" dice más que una fracción inventada.
  const exacto = radianesExactoTexto(m.radianes);
  return exacto !== null ? `${exacto} rad` : `${m.radianes.toFixed(4)} rad`;
}

/**
 * Grados → gradianes (400 por vuelta en vez de 360).
 *
 * A diferencia de los otros dos, aquí NO hay forma exacta que rescatar ni la hace falta: los
 * gradianes existen justamente para que el ángulo recto sea 100, así que los múltiplos de 45° caen
 * redondos (50, 100, 150…) y los de 30° no (33,33). Se escriben con dos decimales como mucho y sin
 * ceros de relleno, que es lo que hace legible una columna donde conviven 100 y 33,33.
 */
function textoGradianes(grados: number): string {
  const g = (grados * 10) / 9;
  if (Math.abs(g - Math.round(g)) < 1e-9) return String(Math.round(g));
  return g.toFixed(2).replace(/\.?0+$/, "");
}

/**
 * Pinta el bloque entero. Los ángulos comparten el mismo dibujo —radio y punto, cada uno en su
 * color—; lo que distingue al ACTIVO es que se pinta el último (queda por encima cuando dos se
 * cruzan) y que es el que gobierna las componentes y el panel ⓘ.
 *
 * El sector del ángulo también es solo del activo: varios superpuestos junto al origen no se leen.
 */
export function dibujarTrig(
  ctx: CanvasRenderingContext2D,
  e: EncuadreTrig,
  modelos: readonly ModeloTrig[],
  anchoPx: number,
  altoPx: number,
  opciones: OpcionesDibujo
): void {
  const { activo } = opciones;
  ctx.clearRect(0, 0, anchoPx, altoPx);

  dibujarRejilla(ctx, e, anchoPx, altoPx);
  dibujarRadios(ctx, e);
  dibujarEjes(ctx, e, anchoPx, altoPx);
  dibujarCircunferencia(ctx, e);

  const m = modelos[activo];
  // El rótulo del borde que coincide con el ángulo activo se calla: ese hueco lo necesitan las
  // coordenadas de P, y dos etiquetas para el mismo punto no informan el doble, se estorban.
  // Con la tangente encendida y el coseno negativo, la secante sale por el lado opuesto.
  const cruce = m && opciones.componentes.has("tangente") && m.punto.x < 0
    ? [{ x: e.cx - (e.R + SEPARACION_ROTULO) * m.punto.x, y: e.cy + (e.R + SEPARACION_ROTULO) * m.punto.y, ancho: 0, alto: 0 }] : [];
  dibujarNotables(ctx, e, opciones.unidad, m ? m.radianes : null, [...opciones.ocupado, ...cruce]);
  if (m) dibujarSector(ctx, e, m);

  modelos.forEach((mi, i) => {
    if (i !== activo) dibujarAngulo(ctx, e, mi, opciones.colorDe(i), false);
  });
  if (m) {
    // Las componentes van DEBAJO del radio y del punto: son proyecciones suyas, y si se pintaran
    // encima taparían justo el elemento que están proyectando.
    dibujarComponentes(ctx, e, m, opciones.componentes);
    dibujarAngulo(ctx, e, m, paletaPlano().trigRadio, true);
  }
}

/**
 * Las tres componentes del ángulo activo, cada una como el segmento que es:
 *
 *   • SENO: el cateto vertical, del pie de P hasta P. Su longitud ES |sin θ|.
 *   • COSENO: el cateto horizontal, del origen al pie de la vertical. Su longitud ES |cos θ|.
 *   • TANGENTE: sobre la recta x=1 —tangente a la circunferencia en (1,0)—, de (1,0) a (1, tan θ).
 *     De ahí le viene el nombre a la razón, y por eso se dibuja sobre esa recta y no en otro sitio.
 *
 * **Las tres se dibujan SIEMPRE.** El selector no las hace aparecer: las asciende de punteadas a
 * sólidas. La diferencia importa —una componente apagada que no existiera obligaría a encenderla
 * para descubrir siquiera dónde vive, y las tres punteadas de fondo enseñan de un vistazo que el
 * seno es vertical, el coseno horizontal y la tangente vive fuera del círculo, que es la mitad de
 * lo que hay que aprender aquí—. Punteadas y tenues: presentes, no protagonistas.
 *
 * Cada una en su tono también apagada: el color es lo que empareja el trazo con su fila del panel,
 * y si el punteado fuese gris habría que encender para saber cuál es cuál.
 *
 * Encendida, la componente añade su CONSTRUCCIÓN —la guía al eje del seno, y en la tangente la
 * recta auxiliar x=1 y el punto S—. Eso es lo que se pide al pulsar: no un color más fuerte, sino
 * de dónde sale el número.
 *
 * La excepción es la PROLONGACIÓN de la tangente, que se dibuja también de fondo: seno y coseno
 * tocan a P, así que se explican solos, pero la tangente vive fuera del círculo y sin esa unión
 * es una barra de color flotando.
 *
 * En 90° y 270° la tangente no existe, y el dibujo lo EXPLICA en vez de callarse: se traza la
 * prolongación del lado terminal saliéndose del plano, que es lo que hace cuando no llega a cortar
 * a x=1 nunca. Ver la rama correspondiente.
 */
function dibujarComponentes(
  ctx: CanvasRenderingContext2D,
  e: EncuadreTrig,
  m: ModeloTrig,
  encendidas: ReadonlySet<ComponenteTrig>
): void {
  const p = paletaPlano();
  const X = px(e, m.punto.x), Y = py(e, m.punto.y);

  /** Prepara el trazo de una componente según esté encendida o de fondo. */
  const pluma = (color: string, encendida: boolean): void => {
    ctx.strokeStyle = color;
    ctx.setLineDash(encendida ? [] : [3, 3]);
    ctx.lineWidth = encendida ? 3 : 1.5;
    ctx.globalAlpha = encendida ? 1 : 0.5;
  };

  // La tangente primero: es la construcción más grande y la que más lejos llega, así que el resto
  // se dibuja encima y no al revés.
  const tan = m.razones.tan;
  if (tan !== null) {
    const encendida = encendidas.has("tangente");
    const xT = px(e, 1);
    // Cerca del polo la tangente se dispara a millones y Canvas deja de dibujar con sentido: se
    // acota a un margen amplio fuera del lienzo, que visualmente es "sigue hacia allá". Punteada
    // y de fondo eso se lee bien: al acercarse a 90° el trazo verde se dispara fuera del plano,
    // que es exactamente lo que hace la tangente.
    const yT = Math.max(-1e5, Math.min(1e5, py(e, tan)));
    ctx.save();

    if (encendida) {
      // La recta x=1 sobre la que se apoya. Punteada y tenue: es andamio, no contenido, y por eso
      // es lo único de la tangente que aparece SOLO al encenderla.
      ctx.setLineDash([2, 4]);
      ctx.strokeStyle = p.trigNotable;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(xT, 0); ctx.lineTo(xT, 1e4);
      ctx.stroke();
    }

    // PROLONGACIÓN del lado terminal hasta S = (1, tan θ), en los DOS estados. Es la pieza que
    // convierte el segmento vertical en una construcción: sin ella, la tangente es una barra de
    // color flotando fuera del círculo, sin relación visible con el ángulo que la produce. El
    // seno y el coseno no la necesitan porque tocan a P; la tangente vive lejos y hay que unirla.
    // Encendida va sólida y con el grosor del radio —es la hipotenusa del triángulo grande, el
    // que tiene la tangente por cateto—; de fondo, punteada como el resto de su componente.
    //
    // Dónde empieza depende del signo del coseno, y no por capricho: la tangente se construye
    // sobre la RECTA del lado terminal, no sobre su rayo. Con cos θ > 0, S cae del lado de P y la
    // prolongación arranca EN P, fuera de la circunferencia, sin repisar el radio. Con cos θ < 0,
    // S está en el rayo opuesto —la recta corta x=1 por el otro lado—, así que se traza desde el
    // origen, que también evita el solape y enseña que lo prolongado es la recta entera.
    const haciaP = m.punto.x > 0;
    pluma(p.trigTangente, encendida);
    if (encendida) ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(haciaP ? X : e.cx, haciaP ? Y : e.cy);
    ctx.lineTo(xT, yT);
    ctx.stroke();

    // El segmento que MIDE la tangente: de T(1,0) a S(1, tan θ).
    pluma(p.trigTangente, encendida);
    ctx.beginPath();
    ctx.moveTo(xT, e.cy); ctx.lineTo(xT, yT);
    ctx.stroke();

    if (encendida) {
      // S, donde se encuentran los dos. El punto es lo que remata la unión: deja claro que el
      // segmento vertical y la prolongación acaban en el MISMO sitio y no se cruzan de paso.
      ctx.beginPath();
      ctx.arc(xT, yT, 3.5, 0, DOS_PI);
      ctx.fillStyle = p.trigTangente;
      ctx.fill();
    }
    ctx.restore();
  } else {
    // 90° y 270° (y sus coterminales): la tangente NO existe, y el dibujo lo explica en vez de
    // callarse. Ahí el lado terminal es el eje Y, que es PARALELO a la recta x=1: la prolongación
    // no la corta nunca, así que se traza saliéndose del plano. Eso es exactamente lo que
    // significa «indefinida» — no que falte un valor, sino que el punto S se ha ido al infinito.
    //
    // Y evita el parpadeo: en 89° la vertical se sale por arriba, en 90° esto, en 91° se sale por
    // abajo. Sin esta rama, el trazo verde desaparecía justo en el ángulo más alto que había
    // alcanzado, que se lee como un fallo y no como una discontinuidad.
    //
    // No se dibuja ni el segmento sobre x=1 (sería infinito) ni el punto S (no hay dónde
    // ponerlo): solo el rayo. El resto de la construcción no existe en este ángulo.
    const LEJOS = 1e4;
    ctx.save();
    pluma(p.trigTangente, encendidas.has("tangente"));
    if (encendidas.has("tangente")) ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(X, Y);
    ctx.lineTo(X + m.punto.x * LEJOS, Y - m.punto.y * LEJOS);
    ctx.stroke();
    ctx.restore();
  }

  // COSENO. Sin guía de P al eje X: esa vertical ES el segmento del seno, que se dibuja
  // siempre. Repetirla punteada encima solo ensuciaría el trazo del seno.
  ctx.save();
  pluma(p.trigCoseno, encendidas.has("coseno"));
  ctx.beginPath();
  ctx.moveTo(e.cx, e.cy);
  ctx.lineTo(X, e.cy);
  ctx.stroke();
  ctx.restore();

  // SENO.
  const senoEncendido = encendidas.has("seno");
  ctx.save();
  pluma(p.trigSeno, senoEncendido);
  ctx.beginPath();
  ctx.moveTo(X, e.cy);
  ctx.lineTo(X, Y);
  ctx.stroke();
  if (senoEncendido) {
    // Guía de P al eje Y: la horizontal a la altura de P, que no coincide con ningún otro trazo
    // —el coseno vive sobre el eje X, no a esa altura—.
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.moveTo(X, Y); ctx.lineTo(e.cx, Y);
    ctx.stroke();
  }
  ctx.restore();
}

const radioSector = (e: EncuadreTrig): number => Math.max(14, e.R * 0.2);
const PASO_VUELTA_PX = 4;

/** El giro desde el lado inicial. Con más de una vuelta se abre en espiral, para que se cuenten. */
function dibujarSector(ctx: CanvasRenderingContext2D, e: EncuadreTrig, m: ModeloTrig): void {
  const giro = m.radianes, r0 = radioSector(e), color = colorSector();
  if (Math.abs(giro) < 1e-9) return;
  const tramos = Math.max(2, Math.ceil(Math.abs(giro) / 0.08));
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.75;
  if (Math.abs(giro) <= DOS_PI) {
    ctx.globalAlpha = 0.16;
    ctx.beginPath();
    ctx.moveTo(e.cx, e.cy);
    ctx.arc(e.cx, e.cy, r0, 0, -giro, giro > 0);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.beginPath();
  for (let i = 0; i <= tramos; i++) {
    const a = (giro * i) / tramos, d = r0 + (Math.abs(giro) > DOS_PI ? PASO_VUELTA_PX * Math.abs(a) / DOS_PI : 0);
    const x = e.cx + d * Math.cos(a), y = e.cy - d * Math.sin(a);
    if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
  }
  ctx.stroke();
  ctx.restore();
}

export interface EtiquetaTrig extends Etiqueta { readonly tex: string; readonly tinta: string }

const NOMBRE_RAZON: Record<ComponenteTrig, string> = { seno: "\\sin", coseno: "\\cos", tangente: "\\tan" };
/** Lo que ocupa un valor exacto compuesto: una fracción mide lo que su parte más larga. */
const medidaExacta = (txt: string): number => Math.max(...txt.split("/").map((parte) => parte.length)) * 7;

/** Las letras y fórmulas que van sobre la figura; las coloca el host para que no se pisen. */
export function etiquetasTrig(
  e: EncuadreTrig, modelos: readonly ModeloTrig[],
  o: { readonly activo: number; readonly nombres: readonly string[]; readonly exactas: RazonesExactas | null; readonly componentes: ReadonlySet<ComponenteTrig>; readonly colorDe: (i: number) => string; readonly altoPx: number },
): { readonly etiquetas: readonly EtiquetaTrig[]; readonly obstaculos: Obstaculos } {
  const m = modelos[o.activo], etiquetas: EtiquetaTrig[] = [], origen: Px = { x: e.cx, y: e.cy };
  const enBorde = (q: ModeloTrig): Px => ({ x: px(e, q.punto.x), y: py(e, q.punto.y) });
  const alrededor = (q: ModeloTrig, ancho: number, alto: number): Px[] => [0, 22, -22, 45, -45, 70, -70].map((g) => {
    const a = q.radianes + (g * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), d = 9 + Math.abs(c) * ancho / 2 + Math.abs(s) * alto / 2;
    return { x: px(e, q.punto.x) + d * c, y: py(e, q.punto.y) - d * s };
  });
  const P = enBorde(m), pie: Px = { x: P.x, y: e.cy }, nombre = o.nombres[o.activo];
  const tramos: Array<readonly [Px, Px]> = [[origen, P], [origen, pie], [pie, P]];

  if (o.exactas && e.R >= RADIO_PARA_ROTULOS) {
    const { cos, sin } = o.exactas, ancho = 22 + medidaExacta(cos.txt) + medidaExacta(sin.txt), alto = /\//.test(cos.txt + sin.txt) ? 28 : 18;
    etiquetas.push({ id: "P", tex: `\\left(${cos.tex},\\,${sin.tex}\\right)`, tinta: paletaPlano().trigRadio, ancho, alto, candidatos: alrededor(m, ancho, alto) });
  }
  const r = radioSector(e) + 12 + (Math.abs(m.radianes) > DOS_PI ? (PASO_VUELTA_PX * Math.abs(m.radianes)) / DOS_PI : 0);
  if (Math.abs(m.radianes) > 0.2) {
    const candidatos = [0.5, 0.35, 0.65, 0.2, 0.8].map((k) => {
      const a = Math.min(DOS_PI, Math.abs(m.radianes)) * Math.sign(m.radianes) * k;
      return { x: e.cx + r * Math.cos(a), y: e.cy - r * Math.sin(a) };
    });
    etiquetas.push({ id: "angulo", tex: nombre, tinta: colorSector(), ancho: 10, alto: 14, candidatos });
  }
  if (e.R >= RADIO_PARA_ROTULOS) for (const c of COMPONENTES) {
    if (!o.componentes.has(c)) continue;
    const tex = `${NOMBRE_RAZON[c]} ${nombre}`, tinta = colorComponente(c), ancho = 32, alto = 14;
    if (c === "coseno") {
      if (Math.abs(P.x - e.cx) < 12) continue;
      const x = (P.x + e.cx) / 2, abajo = P.y <= e.cy ? 1 : -1;
      etiquetas.push({ id: c, tex, tinta, ancho, alto, candidatos: [abajo, -abajo].map((s) => ({ x, y: e.cy + s * 12 })) });
    } else if (c === "seno") {
      if (Math.abs(P.y - e.cy) < 12) continue;
      const y = (P.y + e.cy) / 2, fuera = P.x >= e.cx ? 1 : -1;
      const borde = e.cx + fuera * (Math.sqrt(Math.max(0, e.R ** 2 - (y - e.cy) ** 2)) + 26);
      etiquetas.push({ id: c, tex, tinta, ancho, alto, candidatos: [P.x + fuera * 22, borde, P.x - fuera * 22].map((x) => ({ x, y })) });
    } else if (m.razones.tan !== null) {
      const x = px(e, 1), punta = Math.max(12, Math.min(o.altoPx - 12, py(e, m.razones.tan)));
      if (Math.abs(punta - e.cy) < 12) continue;
      tramos.push([{ x, y: e.cy }, { x, y: punta }]);
      etiquetas.push({ id: c, tex, tinta, ancho, alto, candidatos: [0.5, 0.7, 0.3, 0.9].map((k) => ({ x: x + 22, y: e.cy + (punta - e.cy) * k })) });
    }
  }
  if (modelos.length > 1) modelos.forEach((q, i) => {
    if (i !== o.activo) etiquetas.push({ id: `n${i}`, tex: o.nombres[i], tinta: o.colorDe(i), ancho: 12, alto: 14, candidatos: alrededor(q, 12, 14) });
  });
  return {
    etiquetas,
    obstaculos: { tramos, circulos: [{ c: origen, r: e.R }], puntos: modelos.map(enBorde) },
  };
}

/**
 * Rejilla cartesiana 1:1, SIN números. Es la que da la escala de un vistazo —se ve que el radio
 * mide uno— y, sobre todo, la que permite MEDIR el seno y el coseno: sus segmentos son vertical y
 * horizontal, así que se cuentan en celdas. Los rótulos numéricos se omiten a propósito: los
 * números que este bloque quiere que leas son el ángulo y sus razones, y una retícula numerada
 * competiría con ellos por la atención en un plano tan pequeño.
 *
 * La celda se mide en UNIDADES DE MUNDO, no en píxeles, para que siga siendo 1:1 y las líneas
 * caigan siempre sobre fracciones redondas del radio.
 */
function dibujarRejilla(
  ctx: CanvasRenderingContext2D, e: EncuadreTrig, anchoPx: number, altoPx: number
): void {
  const celda = e.R * CELDA;
  ctx.save();
  ctx.strokeStyle = paletaPlano().rejilla;
  ctx.lineWidth = 1;
  ctx.beginPath();
  // Se cuenta desde el CENTRO hacia fuera (no desde el borde del lienzo): así la retícula está
  // anclada al origen y una línea cae exactamente sobre cada eje, sea cual sea el tamaño de la
  // caja. El medio píxel es para que una línea de 1px no salga difuminada entre dos columnas.
  const nx = Math.ceil(anchoPx / 2 / celda);
  for (let i = -nx; i <= nx; i++) {
    const x = Math.round(e.cx + i * celda) + 0.5;
    ctx.moveTo(x, 0); ctx.lineTo(x, altoPx);
  }
  const ny = Math.ceil(altoPx / 2 / celda);
  for (let j = -ny; j <= ny; j++) {
    const y = Math.round(e.cy + j * celda) + 0.5;
    ctx.moveTo(0, y); ctx.lineTo(anchoPx, y);
  }
  ctx.stroke();
  ctx.restore();
}

/**
 * Un radio punteado por ángulo clásico, del origen a la circunferencia, con su marca sobre ella.
 *
 * Se paran EN la circunferencia y no siguen hasta el borde del lienzo por dos motivos: fuera del
 * círculo está el margen donde viven los rótulos, y un radio que llega hasta el punto y ahí se
 * acaba dice «este ángulo es uno de los notables» mucho más claro que una línea infinita.
 *
 * Punteados, y del mismo gris que la rejilla: los dos son fondo. Si compitieran con el trazo del
 * ángulo, la figura pasaría a ser la rejilla. Los múltiplos de 90° se saltan porque ahí ya está
 * el eje, y superponerle una línea punteada solo lo emborrona.
 */
function dibujarRadios(ctx: CanvasRenderingContext2D, e: EncuadreTrig): void {
  const p = paletaPlano();
  ctx.save();
  ctx.strokeStyle = p.rejilla;
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 4]);
  ctx.beginPath();
  for (let g = 0; g < 360; g += PASO_RADIO_GRADOS) {
    if (g % 90 === 0 || !esClasico(g)) continue;
    const a = (g * Math.PI) / 180;
    ctx.moveTo(e.cx, e.cy);
    ctx.lineTo(e.cx + e.R * Math.cos(a), e.cy - e.R * Math.sin(a));
  }
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = colorCurva0();
  for (let g = 0; g < 360; g += PASO_RADIO_GRADOS) {
    if (!esClasico(g)) continue;
    const a = (g * Math.PI) / 180;
    ctx.beginPath();
    ctx.arc(e.cx + e.R * Math.cos(a), e.cy - e.R * Math.sin(a), 2, 0, DOS_PI);
    ctx.fill();
  }
  ctx.restore();
}

/** Los 16 ángulos con nombre propio: múltiplos de 30° y de 45°. */
const esClasico = (grados: number): boolean => grados % 30 === 0 || grados % 45 === 0;

/**
 * Los notables rotulados por fuera de la circunferencia. Con sitio, en las DOS unidades: leer
 * `120°` sobre `2π/3` da gratis la correspondencia, que es media lección del círculo unidad.
 *
 * Por escalones, porque el texto no se encoge con el plano: los 16 en doble unidad, los 16 en la
 * unidad elegida, los 4 de los ejes, o ninguno. Un rótulo que no cabe no informa: mancha.
 */
function dibujarNotables(
  ctx: CanvasRenderingContext2D,
  e: EncuadreTrig,
  unidad: UnidadTrig,
  anguloActivo: number | null,
  ocupado: readonly Caja[]
): void {
  if (e.R < RADIO_PARA_ROTULOS) return;
  const dieciseis = e.R >= RADIO_PARA_LOS_DIECISEIS;
  const doble = e.R >= RADIO_PARA_DOBLE_UNIDAD;
  // El activo se compara por su COTERMINAL: con θ = 750° el punto está en 30°, así que el rótulo
  // que estorba es el de 30°, no el de un ángulo que no está en el dibujo.
  const activoGrados = anguloActivo === null ? null
    : ((aGrados(anguloActivo) % 360) + 360) % 360;

  ctx.save();
  ctx.fillStyle = paletaPlano().etiqueta;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let g = 0; g < 360; g += PASO_RADIO_GRADOS) {
    if (!(dieciseis ? esClasico(g) : g % 90 === 0)) continue;
    // La diferencia se mide DANDO LA VUELTA (359,8° está a 0,2° de 0°, no a 359,8°): sin eso, un
    // arrastre que se pasa un pelo del cero recupera el rótulo de 0° justo encima del punto.
    if (activoGrados !== null && Math.min(
      Math.abs(g - activoGrados), 360 - Math.abs(g - activoGrados)
    ) < 0.5) continue;
    const a = (g * Math.PI) / 180;
    // Sobre un eje, el rótulo se aparta de la recta que si no lo tacharía.
    const x = e.cx + (e.R + SEPARACION_ROTULO) * Math.cos(a) + (g % 180 === 90 ? (doble ? 16 : 14) : 0);
    const y = e.cy - (e.R + SEPARACION_ROTULO) * Math.sin(a) - (g % 180 === 0 ? (doble ? 14 : 9) : 0);
    if (ocupado.some((c) => Math.abs(c.x - x) < c.ancho / 2 + 15 && Math.abs(c.y - y) < c.alto / 2 + (doble ? 12 : 7))) continue;
    const rad = radianesExactoTexto(a) ?? "";
    if (doble) {
      // Las dos escrituras clásicas, una debajo de otra. El gradián NO entra aquí aunque sea la
      // unidad activa: `33.33` bajo `30°` no enseña ninguna correspondencia que valga la pena
      // memorizar, que es justo lo que esta línea doble existe para dar.
      ctx.font = `10px ${paletaPlano().fuenteTrig}`;
      ctx.fillText(`${g}°`, x, y - 6);
      ctx.font = `9px ${paletaPlano().fuenteTrig}`;
      ctx.fillText(rad, x, y + 6);
    } else {
      ctx.font = `10px ${paletaPlano().fuenteTrig}`;
      const uno = unidad === "degrees" ? `${g}°`
        : unidad === "gradians" ? textoGradianes(g) : rad;
      ctx.fillText(uno, x, y);
    }
  }
  ctx.restore();
}

/**
 * Los dos ejes, sin números ni marcas de ±1: la escala ya la da la rejilla, y los cortes del
 * círculo con los ejes caen sobre líneas de la retícula.
 */
function dibujarEjes(
  ctx: CanvasRenderingContext2D, e: EncuadreTrig, anchoPx: number, altoPx: number
): void {
  ctx.save();
  ctx.strokeStyle = paletaPlano().eje;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, e.cy); ctx.lineTo(anchoPx, e.cy);
  ctx.moveTo(e.cx, 0); ctx.lineTo(e.cx, altoPx);
  ctx.stroke();
  ctx.restore();
}

function dibujarCircunferencia(ctx: CanvasRenderingContext2D, e: EncuadreTrig): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(e.cx, e.cy, e.R, 0, DOS_PI);
  ctx.fillStyle = colorCurva0(0.05);
  ctx.fill();
  ctx.strokeStyle = colorCurva0();
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

/**
 * Un ángulo: el lado terminal desde el origen y su punto sobre la circunferencia. El activo se
 * dibuja con algo más de peso y con halo —para que se distinga de los demás cuando se cruzan—,
 * pero es la misma figura: aquí no hay un ángulo "explicado" y otros de adorno.
 */
function dibujarAngulo(
  ctx: CanvasRenderingContext2D,
  e: EncuadreTrig,
  m: ModeloTrig,
  color: string,
  activo: boolean
): void {
  const X = px(e, m.punto.x), Y = py(e, m.punto.y);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = activo ? 2 : 1.5;
  if (!activo) ctx.globalAlpha = 0.75;
  ctx.beginPath();
  ctx.moveTo(e.cx, e.cy);
  ctx.lineTo(X, Y);
  ctx.stroke();
  ctx.globalAlpha = 1;

  if (activo) {
    ctx.beginPath();
    ctx.arc(X, Y, 8, 0, DOS_PI);
    ctx.fillStyle = paletaPlano().halo;
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(X, Y, activo ? 4.5 : 3.5, 0, DOS_PI);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

/**
 * Un ángulo escrito en GRADOS. Única forma de escribirlo en todo el bloque: la lectura del panel,
 * el punto P y las filas del panel ⓘ pasan todas por aquí.
 *
 * Que sea una sola función no es aseo, es la regla de no tener DOS VERDADES para el mismo número.
 * Cuando el ⓘ redondeaba por su cuenta a dos decimales, un mismo ángulo se leía `114.6°` en el
 * panel y `114.59°` en el ⓘ, a la vez y a un centímetro de distancia; quien lo viera tenía que
 * decidir cuál de los dos era el ángulo. Es el mismo defecto que ya se corrigió entre el plano y
 * el ⓘ con las vueltas de la animación (ver `pasoAnimacion`).
 *
 * Sin decimales cuando el ángulo es entero en grados —que es el caso de todo lo escrito con `°`—
 * y con UNO cuando no, para que un ángulo en radianes no salga como un número redondo que no es.
 * Uno y no dos porque este número se repinta en cada marco del arrastre: cada decimal de más es
 * una cifra más bailando en el sitio más visible del bloque, y la precisión que alguien pueda
 * necesitar de verdad ya está en la fila de radianes del ⓘ.
 */
export function textoGradosDe(radianes: number): string {
  const g = aGrados(radianes);
  return Math.abs(g - Math.round(g)) < 1e-9 ? `${Math.round(g)}°` : `${g.toFixed(1)}°`;
}

/** El ángulo de un modelo en grados. Atajo de `textoGradosDe` para quien ya tiene el modelo. */
function textoGrados(m: ModeloTrig): string {
  return textoGradosDe(m.radianes);
}
