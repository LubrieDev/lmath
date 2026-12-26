// Trazador explícito adaptativo: densidad ligada a píxeles, refinado por salto en pantalla,
// detección de polos/asíntotas y recorte de extremos, con refuerzos locales para extremos
// estrechos, candidatos de dominio y cruces continuos.
//
//     FuncionReal + Viewport + Tolerancia   →   Rama[]
//
// Las asíntotas se detectan y se devuelven como hechos geométricos; dibujarlas es del render.

import type {
  TrazadorExplicito,
  ResultadoTrazadoExplicito,
  FuncionReal,
  Viewport,
  Tolerancia,
  Rama,
} from "../../contracts";
import { analizarFrecuencia, envolvente } from "./envolventeAltaFrecuencia";
import { crearViewport } from "../../scene/viewport-utils";
import { buscarExtremoMuestreado, type AnclaExtremo } from "./extremosMuestreados";
import { sinRedondeoEnHuecos } from "./huecos";

// PRESUPUESTO DE REFINADO, en vértices por COLUMNA DE PÍXEL.
//
// `PROF_MAX` acota la profundidad por intervalo pero no la geometría total: con una oscilación
// irresoluble y NO ACOTADA el refinado se dispara en todos los intervalos a la vez. `tan(e^x)` en
// la vista por defecto producía decenas de millones de vértices y más de 1 GB de heap, y como el
// bloque se re-renderiza al abrir la nota, la congelación sobrevivía a reiniciar Obsidian. El
// régimen de alta frecuencia no lo cubre: una función ilimitada no tiene banda que dibujar.
//
// La cota es por PÍXEL porque es la resolución la que dice cuánta geometría tiene sentido (un
// móvil se protege solo). Se calibró con holgura sobre el caso legítimo más caro del repertorio
// (`tan(x²)` a semiY=300), así que ninguna curva normal la alcanza. Al agotarse el trazado no se
// corta: deja de SUBDIVIDIR y sigue con el muestreo base, ya acotado por MUESTRAS.
const VERTICES_POR_COLUMNA_MAX = 2048;

// Cuando la vista se parte en tramos, cada uno recibe la parte de las muestras que le toca por su
// ancho. Sin repartir, cien tiras de dos píxeles gastaban cien veces las muestras de una vista entera.
const MUESTRAS_MIN_TRAMO = 32;

export class TrazadorExplicitoAdaptativo implements TrazadorExplicito {
  /**
   * Trazado de y=f(x). Antes de muestrear se buscan tramos donde la curva oscila más rápido que
   * un píxel (`analizarFrecuencia`): ahí ningún muestreo la resuelve y se dibujaría un
   * subconjunto arbitrario, distinto en cada pasada (parpadeo). Esos tramos se representan como
   * ENVOLVENTE estable y el resto se traza con el sampler adaptativo, tramo a tramo. Sin tramos
   * densos se llama a `trazarIntervalo` con el viewport tal cual.
   */
  trazar(
    f: FuncionReal,
    objetoId: string,
    viewport: Viewport,
    tolerancia: Tolerancia
  ): ResultadoTrazadoExplicito {
    const analisis = analizarFrecuencia(f, viewport);
    if (!analisis.hayRegimen) return this.trazarIntervalo(f, objetoId, viewport, tolerancia);

    const Hmundo = viewport.domY[1] - viewport.domY[0];
    const yTop = viewport.domY[1] + Hmundo;
    const yBot = viewport.domY[0] - Hmundo;
    const ramas: Rama[] = [];
    const asintotas: import("../../contracts").Asintota[] = [];

    // Tramos resolubles: el sampler de siempre, sobre un sub-viewport. El ancho en píxeles
    // se escala con el tramo para que la densidad de muestreo y el umbral de "subpíxel"
    // sigan significando lo mismo (ambos se derivan de domX/anchoPx).
    const anchoTotal = viewport.domX[1] - viewport.domX[0];
    for (const tr of analisis.resolubles) {
      if (!(tr.b > tr.a)) continue;
      const anchoPx = Math.max(1, (viewport.anchoPx * (tr.b - tr.a)) / anchoTotal);
      const sub = crearViewport([tr.a, tr.b], viewport.domY, anchoPx, viewport.altoPx, viewport.dpr);
      const r = this.trazarIntervalo(f, objetoId, sub, tolerancia, (tr.b - tr.a) / anchoTotal);
      for (const rama of r.ramas) ramas.push(rama);
      for (const a of r.asintotas) asintotas.push(a);
    }
    // Tramos densos: envolvente (mín/máx por columna de píxel), estable entre pasadas.
    for (const tr of analisis.densos) {
      const banda = envolvente(f, viewport, tr, objetoId, yBot, yTop);
      if (banda) ramas.push(banda);
    }
    return { ramas, asintotas };
  }

  private trazarIntervalo(
    f: FuncionReal,
    objetoId: string,
    viewport: Viewport,
    tolerancia: Tolerancia,
    parteDeLaVista = 1
  ): ResultadoTrazadoExplicito {
    // ── Adaptación de E/S a los contratos del motor ──────────────────────────
    const domX = viewport.domX;
    const evalX = sinRedondeoEnHuecos(f, domX, viewport.anchoPx);
    const domY = viewport.domY;
    const H = viewport.altoPx; // alto del lienzo en px (mide el salto en pantalla)
    // Gesto en curso = menos muestras y refinado; pasada final = máxima calidad.
    const interactivo = tolerancia.pasada === "interactiva";

    // ── Núcleo adaptativo ─────────────────────────────────────────────────
    // Densidad ligada a píxeles: muestras-por-ancho acotadas, así la densidad por
    // píxel se mantiene a cualquier zoom.
    const repartir = (minimo: number, maximo: number, porUnidad: number): number => {
      const enLaVista = Math.min(maximo, Math.max(minimo, Math.floor(((domX[1] - domX[0]) / parteDeLaVista) * porUnidad)));
      return Math.max(MUESTRAS_MIN_TRAMO, Math.ceil(enLaVista * parteDeLaVista));
    };
    const MUESTRAS = interactivo
      ? repartir(1000, 2000, 20)
      : repartir(2000, 8000, 50);
    const dx = (domX[1] - domX[0]) / MUESTRAS;
    const SALTO_PX_MAX = 8; // salto en Y (px) a partir del cual se refina
    const PROF_MAX = interactivo ? 12 : 18;

    // Recorte de valores extremos al equivalente en MUNDO de clip ±3 (un alto de
    // vista más allá del borde): geometría sana lejos del eje sin recortar luego.
    const Hmundo = domY[1] - domY[0];
    const yTop = domY[1] + Hmundo;
    const yBot = domY[0] - Hmundo;
    // Ancho de UN píxel en mundo: umbral del corte defensivo de discontinuidades
    // (ver el else final de `tramo`).
    const pxMundo = (domX[1] - domX[0]) / Math.max(1, viewport.anchoPx);
    const syPx = (y: number): number =>
      H - ((y - domY[0]) / (domY[1] - domY[0])) * H;

    // Cota dura de geometría POR COLUMNA DE PÍXEL (ver VERTICES_POR_COLUMNA_MAX), no una bolsa
    // global: gastada en el orden del barrido, una zona densa a la izquierda se comía la cuota de
    // la derecha y el punto de agotamiento dependía de las muestras de la pasada, así que la
    // interactiva y la final truncaban tramos distintos (parpadeo al soltar). Por columna, la
    // densidad de una zona no roba geometría a otra y las dos pasadas convergen.
    const Wpx = Math.max(1, Math.round(viewport.anchoPx));
    const columnaDe = (x: number): number => {
      const c = Math.floor(((x - domX[0]) / (domX[1] - domX[0])) * Wpx);
      return c < 0 ? 0 : c >= Wpx ? Wpx - 1 : c;
    };
    const verticesEnColumna = new Int32Array(Wpx);

    const polilineas: number[][] = [];
    const asintotas: number[] = []; // detectadas para el refinado; no se exponen aún
    const polosConocidos: number[] = [];
    let segmento: number[] = [];

    const flush = () => {
      // Sin anchura es un valor aislado que cayó en un nodo, como x^x en x = −3 al borde de la vista.
      if (segmento.length >= 4 && segmento[segmento.length - 2] > segmento[0]) polilineas.push(segmento);
      segmento = [];
    };
    // Emite un punto. Los valores FINITOS se emiten REALES (sin recortar a la
    // vista): así el crosshair y el carril leen la y verdadera de la curva aunque
    // quede fuera de pantalla (el recorte visual lo hace el renderer). Un valor
    // no finito (polo) trepa al borde según el signo.
    const emit = (x: number, y: number) => {
      verticesEnColumna[columnaDe(x)]++;
      segmento.push(x, Number.isFinite(y) ? y : y > 0 ? yTop : yBot);
    };
    // Fuerza el punto al borde según hacia dónde dispara la rama (signo de y).
    const emitPolo = (x: number, y: number) => {
      verticesEnColumna[columnaDe(x)]++;
      segmento.push(x, y >= 0 ? yTop : yBot);
    };
    const registrarAsintota = (x: number) => {
      let conocido: number | undefined;
      for (const q of polosConocidos)
        if (Math.abs(q-x) <= dx && (conocido === undefined || Math.abs(q-x) < Math.abs(conocido-x))) conocido = q;
      if (conocido !== undefined) {
        x = conocido;
        if (asintotas.includes(x)) return;
      }
      asintotas.push(x);
    };

    // Distingue overflow numérico (x^1000 → Infinity sin ser polo) de divergencia
    // real: escanea desde el extremo infinito hacia el borde; si reaparece finito
    // es polo, si no, overflow.
    const esOverflowPersistente = (xInf: number, xFin: number): boolean => {
      const dir = Math.sign(xInf - xFin) || 1;
      const borde = dir > 0 ? domX[1] : domX[0];
      const PASOS = 16;
      const paso = (borde - xInf) / PASOS;
      if (Math.abs(paso) < 1e-12) return false;
      let hayOverflow = false;
      for (let k = 1; k <= PASOS; k++) {
        const y = evalX(xInf + k * paso);
        if (Number.isFinite(y)) return false;
        if (y === Infinity || y === -Infinity) hayOverflow = true;
      }
      // Un lado enteramente NaN está fuera del dominio, no tiene overflow.
      // Conservar los infinitos permite reconocer overflow también cuando una
      // restricción de dominio termina el tramo antes del borde de la vista.
      return hayOverflow;
    };

    // Asíntotas de la MISMA rama (ambos lados → +∞ o ambos → -∞: 1/x², ln|tan x|…)
    // por su firma topológica robusta (|f| tiene un máximo local que DIVERGE),
    // estable al zoom.
    const detectarAsintotasMismaRama = (): number[] => {
      const out: number[] = [];
      const N = Math.min(4000, Math.max(500, Math.ceil((domX[1] - domX[0]) * 30)));
      const paso = (domX[1] - domX[0]) / N;
      const magLado = (xPolo: number, d: number): number => {
        const a = evalX(xPolo - d),
          b = evalX(xPolo + d);
        const af = Number.isFinite(a) ? Math.abs(a) : -Infinity;
        const bf = Number.isFinite(b) ? Math.abs(b) : -Infinity;
        return Math.max(af, bf);
      };
      const registrar = (xIzq: number, xDer: number) => {
        let lo = xIzq,
          hi = xDer;
        for (let k = 0; k < 60; k++) {
          const m1 = lo + (hi - lo) / 3;
          const m2 = hi - (hi - lo) / 3;
          if (Math.abs(evalX(m1)) < Math.abs(evalX(m2))) lo = m1;
          else hi = m2;
        }
        const xPolo = (lo + hi) / 2;
        const m1 = magLado(xPolo, 1e-3);
        const m2 = magLado(xPolo, 1e-7);
        const m3 = magLado(xPolo, 1e-11);
        // Divergencia REAL (polo) vs PICO suave enorme: ambos hacen crecer |f| al acercarse
        // (m3>m2>m1), pero un polo ACELERA sin cota (1/x²: m3−m2 ≫ m2−m1) mientras que un
        // máximo suave DESACELERA hacia un valor finito (parábola: m3−m2 ≪ m2−m1). Sin exigir
        // que acelere, una oscilación de amplitud exponencial (e^x·(cos x−sin x)) marcaba cada
        // pico x=kπ —donde f'' vale ~e^{kπ}— como asíntota fantasma. La aceleración distingue
        // la singularidad no acotada del pico alto pero finito.
        const diverge = Number.isFinite(m3) && Number.isFinite(m2) && Number.isFinite(m1) &&
          m3 > m2 + 2 && m2 > m1 + 2 && (m3 - m2) >= (m2 - m1);
        if (diverge && !out.some((q) => Math.abs(q - xPolo) < paso)) out.push(xPolo);
      };
      let xA = domX[0],
        yA = evalX(xA);
      let xB = xA + paso,
        yB = evalX(xB);
      for (let i = 2; i <= N; i++) {
        const xC = domX[0] + i * paso;
        const yC = evalX(xC);
        if (
          (yB === Infinity || yB === -Infinity) &&
          Number.isFinite(yA) &&
          Number.isFinite(yC) &&
          Math.sign(yA) === Math.sign(yC)
        ) {
          registrar(xA, xC);
        } else if (Number.isFinite(yA) && Number.isFinite(yB) && Number.isFinite(yC)) {
          const aB = Math.abs(yB);
          // Máximo local ESTRICTO por ambos lados: hacia un polo real las vecinas son
          // estrictamente menores; con `<=`/`>=` una MESETA de función escalón empataba en cada
          // terna y disparaba la búsqueda ternaria de `registrar` cientos de veces por frame.
          const maxLocal =
            Math.abs(yA) < aB &&
            aB > Math.abs(yC) &&
            aB > 1.5 &&
            Math.sign(yA) === Math.sign(yB) &&
            Math.sign(yB) === Math.sign(yC);
          if (maxLocal) registrar(xA, xC);
        }
        xA = xB;
        yA = yB;
        xB = xC;
        yB = yC;
      }
      return out;
    };
    const asintotasMismaRama = detectarAsintotasMismaRama();
    for (const x of f.puntosDeInteres?.slice(0,128) ?? []) {
      if (!Number.isFinite(x) || x < domX[0] || x > domX[1]) continue;
      const y = evalX(x);
      const tieneVecinoFinito = (y === Infinity || y === -Infinity) &&
        (Number.isFinite(evalX(x-dx)) || Number.isFinite(evalX(x+dx)));
      if (tieneVecinoFinito && !esOverflowPersistente(x, x-dx)) {
        polosConocidos.push(x);
        if (!asintotasMismaRama.includes(x)) asintotasMismaRama.push(x);
      }
    }

    // ¿El tramo NO RESUELTO (xa,xb) esconde un salto FINITO entre dos mesetas (una
    // función escalón: floor, ceil)? Sondea puntos interiores: en un salto todos caen
    // sobre el nivel de UN extremo o del OTRO (la función es localmente constante a
    // ambos lados de la discontinuidad); en una pendiente continua sin resolver (la ∛
    // que comprime un polo de tan en zoom-out) toman valores intermedios o mayores
    // (divergen hacia el polo) y se responde false para CONECTAR como siempre. Solo
    // se llama con el refinado agotado.
    const esSaltoFinito = (xa: number, ya: number, xb: number, yb: number): boolean => {
      const tol = 0.05 * Math.abs(yb - ya);
      const N = 8;
      for (let k = 1; k < N; k++) {
        const v = evalX(xa + (k / N) * (xb - xa));
        if (!Number.isFinite(v)) return false;
        if (Math.abs(v - ya) > tol && Math.abs(v - yb) > tol) return false;
      }
      // Una transición como atan(K*x) también parece dos mesetas a escala gruesa.
      // Exigir que no se puedan alcanzar DOS niveles interiores evita confundirla
      // con un salto. sign(x) puede tomar cero en un punto aislado: eso no basta.
      for (const fraccion of [0.25, 0.75]) {
        const objetivo = ya + fraccion * (yb - ya);
        let lo = xa, hi = xb, alcanzado = false;
        for (let k = 0; k < 48; k++) {
          const x = (lo + hi) / 2;
          if (x === lo || x === hi) break;
          const v = evalX(x);
          if (!Number.isFinite(v)) break;
          if (Math.abs(v - objetivo) <= tol) { alcanzado = true; break; }
          if ((v < objetivo) === (ya < yb)) lo = x;
          else hi = x;
        }
        if (!alcanzado) return true;
      }
      return false;
    };

    // ¿El tramo con el refinado AGOTADO que barre toda la banda (cruza de +∞-visible a
    // −∞-visible) es un CRUCE CONTINUO empinado, no un polo? Una función suave que oscila
    // con amplitud enorme (e^x·(cos x−sin x) en x grande) cruza el cero con una pendiente
    // gigantesca: entre dos muestras subpíxel el refinado se agota SIN que sea una asíntota.
    // Prueba de linealidad: sobre un intervalo subpíxel una función CONTINUA es casi lineal
    // (su valor medio ≈ el promedio de los extremos), mientras que un polo real diverge
    // hacia dentro (|f(medio)| ≫ los extremos, o no finito). Así se CONECTA la línea casi
    // vertical (como Desmos) en vez de romperla y dibujar una asíntota punteada fantasma.
    const esCruceContinuo = (xa: number, ya: number, xb: number, yb: number): boolean => {
      const ym = evalX((xa + xb) / 2);
      if (!Number.isFinite(ym)) return false; // polo exacto en el medio → NO continuo
      const yLin = (ya + yb) / 2; // predicción lineal (interpolación de los extremos)
      const escala = Math.max(Math.abs(ya), Math.abs(yb), 1);
      return Math.abs(ym - yLin) <= 1e-2 * escala;
    };

    // Procesa el intervalo (xa, xb]. NO emite (xa,ya): lo asume ya emitido.
    // Subdivide donde la pendiente en píxeles es grande y CORTA al localizar polo.
    const tramo = (xa: number, ya: number, xb: number, yb: number, prof: number) => {
      const finA = Number.isFinite(ya),
        finB = Number.isFinite(yb);
      const pyA = finA ? syPx(ya) : ya > 0 ? -1e7 : 1e7;
      const pyB = finB ? syPx(yb) : yb > 0 ? -1e7 : 1e7;
      const saltoPx = Math.abs(pyB - pyA);

      const fueraMismoLado =
        (ya > domY[1] && yb > domY[1]) || (ya < domY[0] && yb < domY[0]);
      const poloEnTramo = asintotasMismaRama.some(
        (q) => q > Math.min(xa, xb) && q < Math.max(xa, xb)
      );
      const cambioSigno = finA && finB && ya * yb < 0;

      // Refinado AGOTADO: por profundidad (el freno de siempre) o por PRESUPUESTO (la cota de
      // geometría por píxel). Se unifican en una sola bandera porque `esCruceContinuo` —más
      // abajo— también pregunta "¿ya no se puede subdividir más?": si mirase solo `prof`, con el
      // presupuesto agotado dejaría de reconocer los cruces continuos y los partiría en dos ramas
      // con una asíntota fantasma en medio.
      const agotado =
        prof >= PROF_MAX ||
        verticesEnColumna[columnaDe((xa + xb) / 2)] >= VERTICES_POR_COLUMNA_MAX;
      const refinar =
        !agotado &&
        (poloEnTramo || cambioSigno || (saltoPx > SALTO_PX_MAX && !fueraMismoLado));
      if (refinar) {
        const xm = (xa + xb) / 2;
        const ym = evalX(xm);
        tramo(xa, ya, xm, ym, prof + 1);
        tramo(xm, ym, xb, yb, prof + 1);
        return;
      }

      const cruza =
        (ya > domY[1] && yb < domY[0]) || (ya < domY[0] && yb > domY[1]);
      // Cruce continuo empinado (no polo): función suave que barre toda la banda entre dos
      // muestras subpíxel (el refinado se agotó porque su amplitud crece exponencialmente,
      // p. ej. e^x(cos x−sin x) en x grande). Se CONECTA la línea casi vertical, como Desmos,
      // en vez de romperla y registrar una asíntota fantasma. `cruza` sólo llega aquí con el
      // refinado agotado (antes, `cambioSigno` lo habría subdividido). AMBOS extremos deben
      // ser FINITOS: un cruce continuo los tiene (enormes pero finitos); si uno es ±∞ es un
      // polo real (1/x en 0) y lo resuelve la lógica de siempre más abajo.
      if (cruza && agotado && finA && finB && esCruceContinuo(xa, ya, xb, yb)) {
        emit(xb, yb);
        return;
      }
      const algunNoFinito = !finA || !finB;
      const poloMismoLado = poloEnTramo && finA && finB && !cruza && ya * yb > 0;
      if (cruza || algunNoFinito || poloMismoLado) {
        let esPolo = cruza || poloMismoLado;
        // Punto del BORDE del dominio localizado por bisección. Se emite abajo (si no es polo)
        // para cerrar la curva contra el borde: donde llega con TANGENTE VERTICAL el refinado
        // normal se queda lejísimos en y (en ⁴√(1−x⁴), y ≈ (4ε)^(1/4) tras PROF_MAX bisecciones,
        // decenas de píxeles con zoom) y quedaba un hueco. Estas bisecciones llevan ε al épsilon
        // de la máquina.
        let xBorde = NaN, yBorde = NaN;
        let xInfinito = NaN;
        if (!esPolo && finA !== finB) {
          const xf = finA ? xa : xb;
          const yf = finA ? ya : yb;
          const xn = finA ? xb : xa;
          let lo = xf,
            hi = xn,
            magCerca = Math.abs(yf),
            yCerca = yf;
          const yn = finA ? yb : ya;
          if (yn === Infinity || yn === -Infinity) xInfinito = xn;
          // Si el muestreo cruza cero sin caer exactamente en él, sondearlo evita
          // perder polos muy lentos: 0.01*x^(-0.0218) solo llega a y=7 cerca de
          // x=3e-131, muchísimo más allá del alcance de cuarenta bisecciones.
          if (Math.min(xf, xn) < 0 && Math.max(xf, xn) > 0) {
            const y0 = evalX(0);
            if (y0 === Infinity || y0 === -Infinity) {
              hi = 0;
              xInfinito = 0;
            }
          }
          for (let k = 0; k < 40; k++) {
            const mid = (lo + hi) / 2;
            const ym = evalX(mid);
            if (Number.isFinite(ym)) {
              lo = mid;
              magCerca = Math.abs(ym);
              yCerca = ym;
            } else {
              hi = mid;
              if (ym === Infinity || ym === -Infinity) xInfinito = mid;
            }
          }
          xBorde = lo;
          yBorde = yCerca;
          esPolo = Number.isFinite(xInfinito) || !Number.isFinite(magCerca) || magCerca > Math.abs(yf) + 1;
        }
        if (esPolo && !cruza && finA !== finB) {
          const yInf = finA ? yb : ya;
          if (Number.isFinite(xInfinito) || yInf === Infinity || yInf === -Infinity) {
            const xInf = Number.isFinite(xInfinito) ? xInfinito : finA ? xb : xa;
            const xFin = finA ? xa : xb;
            if (esOverflowPersistente(xInf, xFin)) esPolo = false;
          }
        }
        // Un numerador ya desbordado puede dar -Infinity/Infinity a ambos lados
        // de un denominador sin que exista ningún valor representable. No
        // inventar una asíntota para una gráfica enteramente desbordada.
        if (esPolo && !finA && !finB && esOverflowPersistente(xa, xb) && esOverflowPersistente(xb, xa))
          esPolo = false;
        if (esPolo) {
          if (finA) {
            emit(xa, ya);
            emitPolo(xa, ya);
          }
          if (!poloMismoLado) registrarAsintota((xa + xb) / 2);
          flush();
          if (finB) {
            emitPolo(xb, yb);
            emit(xb, yb);
          }
        } else {
          // El punto del borde se emite PEGADO al extremo finito y dentro del MISMO
          // segmento, para que la polilínea llegue hasta el borde del dominio en vez de
          // cortarse antes (ver `xBorde`). Sin él, √x, ⁴√(1−x⁴) y compañía dejaban un hueco
          // en el arranque/cierre de la rama, tanto mayor cuanto más vertical la tangente.
          if (finA) {
            emit(xa, ya);
            if (Number.isFinite(yBorde)) emit(xBorde, yBorde);
          }
          flush();
          if (finB) {
            if (Number.isFinite(yBorde)) emit(xBorde, yBorde);
            emit(xb, yb);
          }
        }
      } else {
        // Corte DEFENSIVO de discontinuidad no resuelta: un salto de más de una vista de alto en
        // un intervalo SUBPÍXEL que ATRAVIESA la banda visible es un polo enmascarado (un cero
        // pegado al polo —tan(y)=5 a 0.197 de π/2— lo esconde del escaneo en zoom out): conectar
        // pintaría, al GIRAR la geometría (x=g(y)), una línea que cruza todo el lienzo. Las colas
        // del MISMO lado fuera de vista (vecinas de un polo como 1/x) se conectan; cortar es
        // visualmente seguro porque un trazo real así de vertical mediría <1px.
        const tocaVista = Math.min(ya, yb) < domY[1] && Math.max(ya, yb) > domY[0];
        // Un intervalo SUBPÍXEL no se resuelve más fino, así que el corte no exige haber agotado
        // el refinado: este solo se dispara con `saltoPx > SALTO_PX_MAX`, y al alejar el zoom un
        // escalón de floor/ceil por debajo de ese umbral se conectaba en barras verticales.
        const subpixel = finA && finB && xb - xa < pxMundo;
        // Salto FINITO de una función escalón (floor, ceil): si los sondeos interiores confirman
        // DOS MESETAS (esSaltoFinito), conectar pintaría un peldaño vertical que la función no
        // tiene. Basta con que el salto sea VISIBLE: los tramos planos ni llaman a esSaltoFinito y
        // el sondeo sigue siendo el discriminador real (una pendiente continua empinada no lo
        // pasa). No se ata a SALTO_PX_MAX, o el corte moriría al encoger el escalón. Las colas del
        // MISMO lado fuera de vista (fueraMismoLado) se exceptúan.
        const SALTO_PX_CORTE = 1;
        if (subpixel &&
            ((tocaVista && Math.abs(yb - ya) > Hmundo && !esCruceContinuo(xa, ya, xb, yb)) ||
             (saltoPx > SALTO_PX_CORTE && !fueraMismoLado && esSaltoFinito(xa, ya, xb, yb))))
          flush();
        emit(xb, yb);
      }
    };

    // Candidatos de dominio, evaluados por el oráculo original. Los extremos
    // numéricos se buscan con una sola muestra de adelanto durante el barrido;
    // no hacen falta otro recorrido de la rejilla ni un buffer de evaluaciones.
    const anclas: AnclaExtremo[] = [];
    const busquedasEnColumna = new Uint8Array(Wpx);
    const mejoraMinPx = Math.max(0.05, tolerancia.desviacionMaxPx);
    const escalaY = H / Hmundo;
    for (const x of f.puntosDeInteres?.slice(0,128) ?? []) {
      if (!Number.isFinite(x) || x <= domX[0] || x >= domX[1]) continue;
      const y = evalX(x);
      // NaN también es información: separa dominios. Un infinito localiza el
      // polo; la lógica de tramo distingue esos casos del overflow persistente.
      anclas.push({ x, y });
    }
    anclas.sort((a,b) => a.x-b.x);

    // Muestreo uniforme grueso + anclas locales + refinamiento adaptativo.
    let x0 = domX[0];
    let y0 = evalX(x0);
    let anteriorUniforme = y0, siguienteUniforme = evalX(domX[0]+dx);
    const pendientes: AnclaExtremo[] = [];
    let siguienteAncla = 0;
    if (Number.isFinite(y0)) emit(x0, y0);
    for (let i = 1; i <= MUESTRAS; i++) {
      const x1 = domX[0] + i * dx;
      const y1 = siguienteUniforme;
      const y2 = i < MUESTRAS ? evalX(domX[0]+(i+1)*dx) : NaN;
      if ((y1<anteriorUniforme && y1<y2) || (y1>anteriorUniforme && y1>y2)) {
        const columna=columnaDe(x1);
        if (busquedasEnColumna[columna]<2 && !asintotasMismaRama.some(q=>Math.abs(q-x1)<=dx)) {
          busquedasEnColumna[columna]++;
          const ancla=buscarExtremoMuestreado(evalX,x1,dx,anteriorUniforme,y1,y2,domY,escalaY,mejoraMinPx);
          if (ancla) { pendientes.push(ancla); pendientes.sort((a,b)=>a.x-b.x); }
        }
      }
      for (;;) {
        const dominio=anclas[siguienteAncla], extremo=pendientes[0];
        const usarDominio=dominio && (!extremo || dominio.x<=extremo.x);
        const ancla=usarDominio ? dominio : extremo;
        if (!ancla || ancla.x>=x1) break;
        if (usarDominio) siguienteAncla++;
        else pendientes.shift();
        if (ancla.x <= x0) continue;
        tramo(x0, y0, ancla.x, ancla.y, 0);
        x0 = ancla.x; y0 = ancla.y;
      }
      tramo(x0, y0, x1, y1, 0);
      x0 = x1;
      y0 = y1;
      anteriorUniforme=y1; siguienteUniforme=y2;
    }
    flush();

    // Asíntotas de la misma rama (1/x², ln|tan x|…): al registro, para que `asintotas` las tenga TODAS.
    for (const xp of asintotasMismaRama) registrarAsintota(xp);

    // ── Envoltura de salida: polilíneas (mundo) → Rama[] del contrato ────────
    // Una explícita no produce lazos cerrados ni geometría certificada: cada rama
    // continua es `best-effort`. El parámetro intrínseco es x (alineado 1:1).
    const ramas: Rama[] = [];
    for (const poli of polilineas) {
      const puntos = Float64Array.from(poli);
      const parametro = new Float64Array(puntos.length / 2);
      for (let k = 0; k < parametro.length; k++) parametro[k] = puntos[k * 2];
      ramas.push({ puntos, cerrada: false, calidad: "best-effort", objetoId, parametro });
    }

    // Asíntotas verticales detectadas (x de mundo) → tipo del contrato.
    const asintotasOut = asintotas.map(
      (x): import("../../contracts").Asintota => ({ tipo: "vertical", valor: x })
    );
    return { ramas, asintotas: asintotasOut };
  }
}
