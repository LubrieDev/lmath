// Resolver un sistema de dos ecuaciones (PURO)
//
// Dadas dos ecuaciones escritas, dónde se cortan sus curvas. **Sin mirar el plano**: la respuesta
// depende solo de las ecuaciones, así que es la misma con cualquier zoom y con cualquier paneo.
//
// Ese «sin mirar el plano» es todo el motivo de este módulo. Cruzar las polilíneas YA TRAZADAS
// (`engine/analysis/interseccionesRamas.ts`), recortadas a la vista, tiene dos consecuencias:
//
//   • el VALOR depende del trazado —la solución (0,0) de `y=x` ∩ `y=x²` se leía (8.4e-6, 8.4e-6)
//     después de mover el plano, porque el vértice de la polilínea caía donde caía—;
//   • y CUÁLES aparecen depende de la ventana: una solución fuera de la vista no existe.
//
// Aquí no hay ni una cosa ni la otra. La solución de ese sistema es x=0 y x=A, exactas, para
// siempre.
//
// ── El procedimiento, en cuatro pasos ─────────────────────────────────────────────────────
//  1. **Leer** las dos ecuaciones como polinomios exactos (`extraer.ts`). Si alguna no lo es, este
//     camino se declara incompetente y devuelve `noResoluble`: no aproxima a escondidas.
//  2. **Eliminar** una variable —sustituyendo si una curva es explícita, con la resultante si no—
//     hasta dejar una sola ecuación en x.
//  3. **Resolver** esa ecuación con Sturm, que encuentra todas sus raíces reales y ninguna de
//     más.
//  4. **Verificar** cada candidato. Este paso NO es una precaución rutinaria: la eliminación
//     produce de verdad candidatos falsos —la resultante trabaja sobre los complejos, y limpiar
//     denominadores inventa soluciones donde la curva no existe—, y sin este filtro el panel
//     enseñaría puntos donde no se cruza nada.
//
// ── Pasada simbólica y respaldo numérico de `resolverBloque` ───────────────────────────────
// Primero se intentan todas las rutas simbólicas de las parejas/ramas: exacto
// directo, sustitución afín propia verificada y ramas sin muestreo. Solo después
// se permite el respaldo histórico: numérico directo, ramas con respaldo y
// numérico simétrico. La lista siguiente describe esos proveedores existentes:
//
// En la pasada simbólica: exacto directo para el fragmento polinómico admitido,
// sustitución afín con preimágenes certificadas y coordenadas racionales, y ramas
// del despejador con resolución exacta de sus parejas. Despejar una cónica no debe
// degradar una solución que ya conserva su forma cuadrática.
//
// Solo al quedar parejas sin cubrir: numérico directo, ramas con respaldo y
// numérico simétrico. Estas búsquedas son heurísticas incluso dentro del intervalo
// declarado. Los candidatos exactos parciales se conservan al combinar el respaldo;
// ni un resultado vacío por muestreo ni una interrupción prueban ausencia global.

import { parse } from "mathjs";

import {
  type Racional, aNumero, esCero, rac,
} from "./racional";
import {
  type Polinomio, esNulo, evaluarNum as evaluarNumPol, grado, mcdPol, normalizar,
} from "./polinomio";
import {
  type Polinomio2, compartenComponente, esNulo2, evaluarNum2, gradoY, intercambiar, normalizar2, resultanteY,
  sinComponentesDe, sustituirX, sustituirY,
} from "./polinomio2";
import { ecuacionAPolinomio } from "./extraer";
import { resolverNumerico } from "./numerico";
import { desplegarRama, ramasDe, type RamaEcuacion } from "./ramas";
import {
  type ValorExacto, aNumeroE, exacto as exactoDe, racionalDe, igualesE,
} from "./simbolico/valorExacto";
import { raicesConForma } from "./simbolico/raicesSimbolicas";
import { evaluarExacto } from "./simbolico/polinomioExacto";
import {
  dentro, separarRestriccion, type RestriccionDominio,
} from "../engine/parsing/restriccionDominio";
import { verticalesDe } from "../expresiones/verticales";
import { evaluadorDe } from "../solver/despeje/verificacion";
import { normalizarEntrada } from "../algebra/parser";
import { insertarProductoImplicito } from "../engine/parsing/productoImplicito";
import { tieneDobleSigno, expandirDobleSigno } from "../engine/parsing/dobleSigno";
import type { Nodo } from "../algebra/formato";
import {resolverLinealTexto,resolverParejaAfinTexto,resolverParejaAfinAlgebraicaTexto,proyectarPuntoAlgebraico,mismosPuntosAlgebraicos,ejecutarConRecursos,type PuntoAlgebraicoReal} from "../CAS/api";
import {prepararCondicionSistema} from "./verificarSistema";
import { plazoSeguridad } from "../CAS/api";

/** Una solución del sistema: el punto, y su forma exacta cuando la tiene. */
export interface Solucion {
  readonly x: number;
  readonly y: number;
  /**
   * El valor exacto de cada coordenada, o `null` cuando el motor no sabe escribirlo.
   *
   * Es un `ValorExacto` y no un `Racional`: cubre `0` y `3/2`, pero también `(7 − √13)/2` y
   * `√2/2`. `null` significa «no hay forma cerrada al alcance», no «es feo», y quien llama
   * enseña el decimal solo entonces.
   */
  readonly exactoX: ValorExacto | null;
  readonly exactoY: ValorExacto | null;
  /** Exact common algebraic generator; x/y remain plotting projections only. */
  readonly algebraico?:PuntoAlgebraicoReal;
  /**
   * Las coordenadas de `algebraico` YA ESCRITAS (LaTeX y texto). Las pone el worker del host al
   * devolver un panel: el generador algebraico no cruza entre hilos, su presentación sí. Quien
   * pinta un punto usa esto si está, y si no, `algebraico`.
   */
  readonly presentacionAlgebraica?: PresentacionPuntoAlgebraico;
}

/** Un punto algebraico ya presentado (ver `Solucion.presentacionAlgebraica`). */
export interface PresentacionPuntoAlgebraico {
  readonly latex: readonly [string, string];
  readonly texto: readonly [string, string];
}

export type ResultadoSistema =
  /** Las soluciones, todas, ordenadas por x y luego por y. */
  | { readonly tipo: "puntos"; readonly puntos: readonly Solucion[] }
  /** Las dos curvas coinciden en un tramo: las soluciones no son una lista, son una curva. */
  | { readonly tipo: "solape" }
  /** Este camino no sabe resolverlo (no es polinómico, o el grado se dispara). Quien llama debe
   *  ir por el camino numérico. NO significa «sin solución». */
  | { readonly tipo: "noResoluble" };

/** Tolerancia RELATIVA con la que se acepta que un candidato satisface una ecuación. Relativa
 *  porque el residuo de un polinomio escala con sus coeficientes: un umbral fijo rechazaría
 *  soluciones buenas de curvas grandes y aceptaría basura de curvas pequeñas. */
const TOL_REL = 1e-9;

/** Derivada parcial respecto de x. */
function dX(p: Polinomio2): Polinomio2 {
  return normalizar2(p.map((c) => {
    const out: Racional[] = [];
    for (let i = 1; i < c.length; i++) out.push({ n: c[i].n * BigInt(i), d: c[i].d });
    return normalizar(out);
  }));
}

/** Derivada parcial respecto de y. */
function dY(p: Polinomio2): Polinomio2 {
  const P = normalizar2(p);
  const out: Polinomio[] = [];
  for (let j = 1; j < P.length; j++)
    out.push(normalizar(P[j].map((c) => ({ n: c.n * BigInt(j), d: c.d }))));
  return normalizar2(out);
}

/**
 * Pule un punto con Newton en dos variables sobre el sistema exacto.
 *
 * Hace falta porque una raíz IRRACIONAL solo se conoce como un intervalo, y la `y` que sale de
 * sustituir su extremo arrastra el error de esa sustitución. Newton, partiendo de un punto que ya
 * está cerquísima, lo lleva al límite de lo que un `double` puede representar en dos o tres
 * pasos. Si el jacobiano es singular (curvas tangentes) se devuelve el punto de partida sin
 * tocarlo: ahí Newton no converge, y el punto de partida ya es bueno.
 */
function pulirNewton(
  p: Polinomio2, q: Polinomio2, x0: number, y0: number
): { x: number; y: number } {
  const px = dX(p), py = dY(p), qx = dX(q), qy = dY(q);
  let x = x0, y = y0;
  for (let i = 0; i < 12; i++) {
    const fp = evaluarNum2(p, x, y), fq = evaluarNum2(q, x, y);
    if (!Number.isFinite(fp) || !Number.isFinite(fq)) return { x: x0, y: y0 };
    if (fp === 0 && fq === 0) break;
    const a = evaluarNum2(px, x, y), b = evaluarNum2(py, x, y);
    const c = evaluarNum2(qx, x, y), d = evaluarNum2(qy, x, y);
    const det = a * d - b * c;
    if (!Number.isFinite(det) || det === 0) break;
    const nx = x - (fp * d - fq * b) / det;
    const ny = y - (a * fq - c * fp) / det;
    if (!Number.isFinite(nx) || !Number.isFinite(ny)) break;
    if (nx === x && ny === y) break;
    x = nx; y = ny;
  }
  // Newton puede alejarse si el punto de partida no era tan bueno: se acepta solo si mejora.
  const antes = Math.abs(evaluarNum2(p, x0, y0)) + Math.abs(evaluarNum2(q, x0, y0));
  const ahora = Math.abs(evaluarNum2(p, x, y)) + Math.abs(evaluarNum2(q, x, y));
  return ahora <= antes ? { x, y } : { x: x0, y: y0 };
}

/** Escala de magnitud de un polinomio en un punto, para volver relativa la tolerancia. */
function escala(p: Polinomio2, x: number, y: number): number {
  let s = 1;
  for (const c of p) for (const k of c) s = Math.max(s, Math.abs(aNumero(k)));
  const m = Math.max(1, Math.abs(x), Math.abs(y));
  return s * m ** Math.max(1, gradoY(p) + 1);
}

/** ¿El punto satisface de verdad las dos ecuaciones y está donde las curvas existen? */
function verificar(
  p: Polinomio2, q: Polinomio2, denP: Polinomio2, denQ: Polinomio2, x: number, y: number
): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  const rp = Math.abs(evaluarNum2(p, x, y)), rq = Math.abs(evaluarNum2(q, x, y));
  if (!(rp <= TOL_REL * escala(p, x, y)) || !(rq <= TOL_REL * escala(q, x, y))) return false;
  // Los denominadores que se limpiaron al construir la ecuación: si se anulan aquí, la curva no
  // existe en este punto y la «solución» la inventó la limpieza (`1/x = 1/x` en el origen).
  for (const d of [denP, denQ]) {
    if (esNulo2(d)) return false;
    const v = Math.abs(evaluarNum2(d, x, y));
    if (v <= 1e-12 * escala(d, x, y)) return false;
  }
  return true;
}

/** Una ordenada candidata, con su forma cerrada cuando la hay. */
interface Ordenada {
  readonly y: number;
  readonly exacta: ValorExacto | null;
}

/**
 * Las `y` que corresponden a una `x` candidata.
 *
 * Con la x RACIONAL se sustituye exactamente en las dos ecuaciones y se toma el máximo común
 * divisor de los dos polinomios en y: sus raíces son, por definición, las y comunes. Es la
 * respuesta con demostración, y de ahí salen las coordenadas exactas del panel —incluidas las
 * irracionales de grado 2, porque las raíces de ese mcd se leen con `raicesConForma`—.
 *
 * Con la x IRRACIONAL no hay sustitución exacta. Sustituir un racional vecino pierde soluciones:
 * si la ecuación se anula entera en esa abscisa (`y(x² − 2)` en √2) deja un resto minúsculo cuyas
 * raíces no son las suyas, y una raíz doble puede dejar de ser real. En su lugar se elimina la x:
 * toda ordenada de una solución es raíz de la otra resultante, y ahí conserva su forma exacta.
 */
function ordenadasDe(
  p: Polinomio2, q: Polinomio2, xRacional: Racional | null,
  explicita: Polinomio | null, xValor: number, todas: () => readonly Ordenada[]
): Ordenada[] {
  if (xRacional === null) {
    if (explicita !== null) return [{ y: evaluarNumPol(explicita, xValor), exacta: null }];
    return todas().filter(({ y }) => [p, q].every((r) => Math.abs(evaluarNum2(r, xValor, y)) <= TOL_REL * escala(r, xValor, y)));
  }
  const py = sustituirX(p, xRacional), qy = sustituirX(q, xRacional);
  // Las dos ecuaciones se anulan enteras en esta abscisa: toda la vertical es solución. Es un
  // solape, no una lista de puntos, y quien llama ya lo trata como tal.
  if (esNulo(py) && esNulo(qy)) return [];
  // Una de las dos no depende de y en esta abscisa: si es idénticamente nula, manda la otra.
  if (esNulo(py)) return ordenadasDeRaices(qy);
  if (esNulo(qy)) return ordenadasDeRaices(py);
  const g = mcdPol(py, qy);
  return grado(g) < 1 ? [] : ordenadasDeRaices(g);
}

const ordenadasDeRaices = (pol: Polinomio): Ordenada[] =>
  raicesConForma(pol).map((r) => ({ y: r.raiz.valor, exacta: r.exacto }));

/**
 * La ordenada EXACTA de una solución cuya abscisa es irracional.
 *
 * Cuando el sistema tiene una curva explícita `y = f(x)` con f de coeficientes racionales, toda
 * solución cumple `y = f(x)`, así que basta con evaluar f en la abscisa exacta dentro de su
 * cuerpo cuadrático. Es lo que convierte `x = (7−√13)/2` en `y = (7−√13)/2` en vez de dejar la
 * ordenada en decimal por el camino del emparejado numérico.
 *
 * El resultado se contrasta con la ordenada que ya se tenía: si no coinciden, la relación
 * explícita no era la que corresponde a este candidato y no se afirma nada.
 */
function ordenadaExacta(
  explicita: Polinomio | null, xExacta: ValorExacto | null, yNumerica: number
): ValorExacto | null {
  if (explicita === null) return null;
  // Una relación CONSTANTE (`y = 0`, `y = 3/2`) fija la ordenada sin mirar la abscisa, así que
  // vale aunque la abscisa no se sepa escribir: en `x³ = 2` ∩ `y = 0` la x es ∛2 —fuera de
  // alcance— y la y es cero, exactamente cero, y tirarlo por lo que pasa con la otra coordenada
  // sería perder información que sí se tiene.
  if (xExacta === null && grado(explicita) > 0) return null;
  const valor = evaluarExacto(explicita, xExacta ?? exactoDe(rac(0n)));
  if (valor === null) return null;
  const escala = Math.max(1, Math.abs(yNumerica));
  return Math.abs(aNumeroE(valor) - yNumerica) <= 1e-6 * escala ? valor : null;
}

/** ¿Cuántas coordenadas de esta solución se saben escribir exactamente? Decide cuál de dos
 *  duplicados se conserva. */
const riqueza = (s: Solucion): number => s.algebraico?3:(s.exactoX ? 1 : 0) + (s.exactoY ? 1 : 0);

/**
 * Ordena y quita repetidos.
 *
 * Las coordenadas exactas se comparan por igualdad exacta; solo las aproximadas
 * emplean la tolerancia histórica para reconocer un candidato contado dos veces (una tangencia que
 * la eliminación devuelve por duplicado, o un punto que dos ramas comparten). De las dos se
 * conserva la que traiga MÁS forma exacta: el mismo punto puede llegar por un camino que sabe
 * escribirlo y por otro que solo tiene su decimal, y quedarse con el segundo tiraría información
 * que ya se tenía.
 */
function ordenarYUnificar(puntos: Solucion[]): Solucion[] {
  const orden = [...puntos].sort((a, b) => a.x - b.x || a.y - b.y);
  const out: Solucion[] = [];
  for (const s of orden) {
    const iguales = out.findIndex((o) => {
      // Distinct proved coordinates cannot be merged by floating proximity.
      if(o.algebraico&&s.algebraico)return mismosPuntosAlgebraicos(o.algebraico,s.algebraico);
      // Only ONE copy is algebraic: the other came from a path that lacks that form (the
      // numerical fallback of the same pair, or another branch meeting at the point). It is
      // the same point when its exact/approximate coordinates agree as usual; `riqueza`
      // then keeps the algebraic copy. Refusing the merge listed the point twice.
      if(o.exactoX&&s.exactoX&&!igualesE(o.exactoX,s.exactoX))return false;
      if(o.exactoY&&s.exactoY&&!igualesE(o.exactoY,s.exactoY))return false;
      if(o.exactoX&&s.exactoX&&o.exactoY&&s.exactoY)return true;
      const escalaXY = Math.max(1, Math.abs(o.x), Math.abs(o.y));
      return Math.abs(o.x - s.x) <= 1e-9 * escalaXY && Math.abs(o.y - s.y) <= 1e-9 * escalaXY;
    });
    if (iguales < 0) out.push(s);
    else if (riqueza(s) > riqueza(out[iguales])) out[iguales] = s;
  }
  return out;
}

/**
 * Resuelve el sistema formado por dos ecuaciones escritas.
 *
 * Devuelve `noResoluble` cuando no es polinómico, que NO es lo mismo que «sin solución»: es este
 * camino declarando que no le toca. Quien llama debe entonces probar el camino numérico.
 */
export function resolverSistema(ecuacionA: string, ecuacionB: string): ResultadoSistema {
  const lineal=resolverLinealTexto(ecuacionA,ecuacionB);
  if(lineal.estado==="verificada") {
    const r=lineal.resultado;
    if(r.tipo==="incompatible")return {tipo:"puntos",puntos:[]};
    if(r.tipo==="familia")return {tipo:"solape"};
    const [X,Y]=r.particular,x=aNumero(X),y=aNumero(Y);
    if(!Number.isFinite(x)||!Number.isFinite(y)||(X.n!==0n&&x===0)||(Y.n!==0n&&y===0))return {tipo:"noResoluble"};
    return {tipo:"puntos",puntos:[{x,y,exactoX:exactoDe(X),exactoY:exactoDe(Y)}]};
  }
  const A = ecuacionAPolinomio(ecuacionA);
  const B = ecuacionAPolinomio(ecuacionB);
  if (!A || !B) return { tipo: "noResoluble" };

  const p = sinComponentesDe(A.p, A.denominador), q = sinComponentesDe(B.p, B.denominador);
  if (compartenComponente(p, q)) return { tipo: "solape" };

  // ── Eliminación ─────────────────────────────────────────────────────────────────────────
  // Si una de las dos es EXPLÍCITA en y (grado 1 en y y con coeficiente constante), sustituirla
  // en la otra es más barato y más limpio que la resultante: los coeficientes no crecen. La
  // resultante queda para cuando no hay nada que despejar (dos implícitas).
  const explicita = despejarY(p) ?? despejarY(q);
  const otra = despejarY(p) !== null ? q : p;
  const enX: Polinomio = explicita !== null
    ? sustituirY(otra, explicita)
    : resultanteY(p, q);

  if (esNulo(enX)) return { tipo: "solape" };

  const puntos: Solucion[] = [];
  let deLaOtra: Ordenada[] | null = null;
  const todas = (): readonly Ordenada[] => deLaOtra ??= ordenadasDeRaices(resultanteY(intercambiar(p), intercambiar(q)));
  for (const { raiz: r, exacto: xExacta } of raicesConForma(enX)) {
    const xRacional = xExacta === null ? null : racionalDe(xExacta);
    for (const cand of ordenadasDe(p, q, xRacional, explicita, r.valor, todas)) {
      const pulido = explicita === null || (xRacional !== null && cand.exacta !== null)
        ? { x: r.valor, y: cand.y }            // ya es exacto: pulir solo lo estropearía
        : pulirNewton(p, q, r.valor, cand.y);
      if (!verificar(p, q, A.denominador, B.denominador, pulido.x, pulido.y)) continue;
      puntos.push({
        x: pulido.x,
        y: pulido.y,
        exactoX: xExacta,
        // Con la abscisa irracional el emparejado numérico no da forma cerrada; la relación
        // explícita `y = f(x)`, evaluada en el cuerpo de la abscisa, sí.
        exactoY: cand.exacta ?? ordenadaExacta(explicita, xExacta, pulido.y),
      });
    }
  }

  return { tipo: "puntos", puntos: ordenarYUnificar(puntos) };
}

// ─────────────────────────────────────────────
// Tercer escalón: resolver por las RAMAS del despejador
// ─────────────────────────────────────────────

/** Tolerancia RELATIVA con la que un candidato tiene que satisfacer la ecuación ORIGINAL. Es
 *  el filtro que no depende del despeje: acepta de sobra lo que sale del camino numérico
 *  (residuos del orden de 1e-16) y rechaza por varios órdenes de magnitud una raíz extraña de
 *  una elevación al cuadrado (residuo 4.6 en el caso que motivó esto). */
const TOL_ORIGINAL = 1e-6;

/** Holgura con la que se acepta `R ≥ 0` en una guarda. Relativa al punto: una solución que cae
 *  JUSTO en el borde del dominio (la guarda vale 0) es una solución legítima, y el `0` que sale
 *  de un cálculo en coma flotante puede ser 1e-17 por el lado de fuera. */
const TOL_GUARDA = 1e-9;

/** Lo que devuelve el escalón de ramas. `null` (fuera de este tipo) = no le toca. */
type ResultadoRamas =
  | {
      readonly tipo: "puntos";
      readonly puntos: readonly Solucion[];
      readonly aproximado: boolean;
      /** Alguna rama quedó sin resolver: la lista puede no ser toda. */
      readonly parcial: boolean;
      /** Variables barridas por el camino numérico dentro de este escalón. */
      readonly exploradas: readonly ("x" | "y")[];
    }
  | { readonly tipo: "solape" };

/**
 * Evaluador de `lhs − rhs` de la ecuación tal como se ESCRIBIÓ.
 *
 * La verificación final se hace contra esto y no contra las ramas, y esa distinción es el
 * seguro de todo el escalón: las ramas salen de un despeje que eleva al cuadrado, y un
 * candidato que satisface la rama puede no satisfacer el sistema. Las guardas son la defensa
 * de diseño; esto es la red que se pone debajo por si alguna estrategia del despejador emitiera
 * una guarda incompleta.
 */
function verificadorDe(ecuacion: string): ((x: number, y: number) => number) | null {
  const norm = (s: string): string => insertarProductoImplicito(normalizarEntrada(s.trim()));
  const partes = ecuacion.split("=");
  if (partes.length > 2) return null;
  try {
    // Sin `=`: expresión suelta, que en _graph significa `y = expr` (misma convención que
    // `ecuacionAPolinomio`).
    const D = partes.length === 2
      ? parse(`(${norm(partes[0])}) - (${norm(partes[1])})`)
      : parse(`y - (${norm(partes[0])})`);
    return evaluadorDe(D as unknown as Nodo);
  } catch {
    return null;
  }
}

/** ¿El candidato satisface de verdad la ecuación original? */
function satisface(D: (x: number, y: number) => number, s: Solucion): boolean {
  const d = D(s.x, s.y);
  return Number.isFinite(d) && Math.abs(d) <= TOL_ORIGINAL * (1 + s.x * s.x + s.y * s.y);
}

/** Las guardas de una pareja de ramas, compiladas; `null` si alguna no se deja leer (entonces
 *  la pareja se descarta entera: sin poder comprobar la condición, sus candidatos no se pueden
 *  afirmar). */
function compilarGuardas(
  guardas: readonly string[]
): Array<(x: number, y: number) => number> | null {
  const out: Array<(x: number, y: number) => number> = [];
  for (const g of new Set(guardas)) {
    let f: ((x: number, y: number) => number) | null;
    try { f = evaluadorDe(parse(g) as unknown as Nodo); }
    catch { return null; }
    if (!f) return null;
    out.push(f);
  }
  return out;
}

/** ¿El punto cae donde las dos ramas existen? */
function dentroDeGuardas(
  guardas: ReadonlyArray<(x: number, y: number) => number>, s: Solucion
): boolean {
  for (const g of guardas) {
    const v = g(s.x, s.y);
    if (!Number.isFinite(v)) return false;
    if (v < -TOL_GUARDA * Math.max(1, Math.abs(s.x), Math.abs(s.y))) return false;
  }
  return true;
}

/**
 * Resuelve el sistema cruzando las RAMAS que produce el despejador.
 *
 * Cada ecuación se convierte en las N ecuaciones que de verdad representa (`ramas.ts`) y se
 * cruzan todas las parejas, cada una por el camino exacto y, si no, por el numérico. De cada
 * candidato se exige lo mismo que a cualquier otro: caer donde las guardas de sus dos ramas se
 * cumplen, y satisfacer las ecuaciones ORIGINALES.
 *
 * Devuelve `null` cuando no hay nada que aportar (alguna ecuación no da ramas, o ninguna pareja
 * se deja resolver), y entonces el sistema sigue siendo `noResoluble` como antes. Este escalón
 * no puede quitar respuestas: solo se llega hasta aquí cuando no había ninguna.
 *
 * El coste está acotado por construcción: ≤4 ramas por ecuación (dos ejes de signo, ver
 * `dobleSigno.ts`), así que ≤16 parejas, y solo se pagan cuando hoy se contestaba «no se puede».
 */
function resolverPorRamas(ecuacionA: string, ecuacionB: string,soloSimbolico=false): ResultadoRamas | null {
  // Sin `y` de verdad (`x = 0·y² + 1`) no hay rama que despejar: la ecuación ya es la recta vertical.
  const deUna = (e: string): readonly RamaEcuacion[] | undefined => {
    const pol = ecuacionAPolinomio(e);
    return pol && !esNulo2(pol.p) && gradoY(pol.p) === 0 && gradoY(pol.denominador) <= 0 ? [{ ecuacion: e, guardas: [] }] : ramasDe(e)?.flatMap(desplegarRama);
  };
  const propiasA = deUna(ecuacionA), propiasB = deUna(ecuacionB);
  if (!propiasA || !propiasB) return null;
  const rectasA = verticalesDe(ecuacionA), rectasB = verticalesDe(ecuacionB);
  const con = (ramas: readonly RamaEcuacion[], rectas: readonly string[] | null): readonly RamaEcuacion[] => [...ramas, ...(rectas ?? []).map((c) => ({ ecuacion: `x=${c}`, guardas: [] }))];
  const ramasA = con(propiasA, rectasA), ramasB = con(propiasB, rectasB);
  const verifA = verificadorDe(ecuacionA);
  const verifB = verificadorDe(ecuacionB);
  // Sin poder contrastar contra el original no se entrega nada: la red de seguridad no es
  // opcional (ver `verificadorDe`).
  if (!verifA || !verifB) return null;

  const puntos: Solucion[] = [];
  const exploradas = new Set<"x" | "y">();
  let algunaResuelta = false;
  let aproximado = false;
  let parcial = rectasA === null || rectasB === null;

  for (const ra of ramasA) {
    for (const rb of ramasB) {
      const guardas = compilarGuardas([...ra.guardas, ...rb.guardas]);
      // Una guarda ilegible deja esta rama SIN COMPROBAR, así que sus candidatos no se pueden
      // afirmar; pero las demás ramas sí se enumeran, y lo que sale es una lista parcial.
      if (guardas === null) { parcial = true; continue; }

      const candidatos = resolverPareja(ra, rb,soloSimbolico);
      // Dos ramas que coinciden en un tramo son un solape del sistema: las soluciones no son
      // una lista. Se propaga tal cual, igual que en el camino directo.
      // Las desplegadas son trozos de una curva mayor: que las curvas coincidan no dice que lo
      // hagan los trozos.
      if (candidatos === "solape" && (ra.desplegada || rb.desplegada)) {
        const comunes = coincidencia(ra, rb, guardas, [verifA, verifB]);
        if (comunes === "solape") return { tipo: "solape" };
        if (comunes === null) { parcial = true; continue; }
        algunaResuelta = true;
        puntos.push(...comunes);
        continue;
      }
      if (candidatos === "solape") return { tipo: "solape" };
      if (candidatos === null) { parcial = true; continue; }

      algunaResuelta = true;
      if (candidatos.aproximado) aproximado = true;
      if (candidatos.variable) exploradas.add(candidatos.variable);
      for (const s of candidatos.puntos)
        if (dentroDeGuardas(guardas, s) && satisface(verifA, s) && satisface(verifB, s))
          puntos.push(s);
    }
  }

  if (!algunaResuelta) return null;
  return {
    tipo: "puntos", puntos: ordenarYUnificar(puntos), aproximado, parcial,
    exploradas: [...exploradas],
  };
}

const PASO_COINCIDENCIA = 0.13;

/**
 * Dos ramas desplegadas sobre la misma curva. Si sus condiciones se cumplen con holgura en algún
 * punto, coinciden en un tramo; si no, solo pueden tocarse donde alguna condición se anula.
 */
function coincidencia(
  ra: RamaEcuacion, rb: RamaEcuacion, guardas: ReadonlyArray<(x: number, y: number) => number>,
  originales: ReadonlyArray<(x: number, y: number) => number>
): Solucion[] | "solape" | null {
  const f = compilarGuardas([(ra.desplegada ?? rb.desplegada)!]);
  if (!f) return null;
  for (let x = -100; x <= 100; x += PASO_COINCIDENCIA) {
    const s = { x, y: f[0](x, 0), exactoX: null, exactoY: null };
    if (Number.isFinite(s.y) && guardas.every((g) => g(s.x, s.y) > 1e-6) && originales.every((D) => satisface(D, s))) return "solape";
  }
  const puntos: Solucion[] = [];
  for (const g of new Set([...ra.guardas, ...rb.guardas])) {
    const r = resolverSistema(ra.ecuacion, `${g} = 0`);
    if (r.tipo !== "puntos") return null;
    puntos.push(...r.puntos.filter((s) => dentroDeGuardas(guardas, s) && originales.every((D) => satisface(D, s))));
  }
  return puntos;
}

/**
 * Una pareja de ramas, por el camino exacto y si no por el numérico. MISMO orden que arriba y
 * por el mismo motivo: la rama `y = (3−x)²` de `x + √|y| = 3` es polinómica, y resolverla exacta
 * da la lista completa sobre ℝ en vez de la lista de un intervalo.
 */
function resolverPareja(
  ra: RamaEcuacion, rb: RamaEcuacion,soloSimbolico=false
): {
  puntos: readonly Solucion[];
  aproximado: boolean;
  variable: "x" | "y" | null;
} | "solape" | null {
  const exacto = resolverSistema(ra.ecuacion, rb.ecuacion);
  if (exacto.tipo === "solape") return "solape";
  if (exacto.tipo === "puntos")
    return { puntos: exacto.puntos, aproximado: false, variable: null };
  if(soloSimbolico)return null;

  // Simétrico: dentro de una pareja de ramas el camino exacto ya ha tenido su oportunidad, así
  // que admitir las ramas tumbadas (las que salen de una ecuación escrita en x) solo suma.
  const num = resolverNumerico(ra.ecuacion, rb.ecuacion, { simetrico: true });
  if (num.tipo === "noResoluble") return null;
  // Aunque esta pareja no aporte ningún punto, la lista pasa a estar limitada al intervalo
  // explorado: es una afirmación sobre la ENUMERACIÓN, no sobre los puntos hallados.
  return {
    puntos: num.puntos.map((p) => ({ x: p.x, y: p.y, exactoX: null, exactoY: null })),
    aproximado: true,
    variable: num.variable,
  };
}

/**
 * El resultado de resolver un BLOQUE entero (que puede tener más de dos ecuaciones).
 *
 * Los dos indicadores son INDEPENDIENTES y responden a preguntas distintas:
 *
 *   • `aproximado` — la enumeración o la comprobación de pertenencia usa números
 *     de máquina. Un residuo pequeño no se presenta como una igualdad exacta.
 *   • `parcial` — alguna rama o condición original no se pudo comprobar.
 *
 * Las cuatro combinaciones son estados reales y el panel los dice distinto: exacta y completa
 * (sin coletilla), aproximada (con su intervalo), parcial (puede haber más), y `noResoluble`
 * (no se sabe nada). El caso peligroso es el que faltaba: una lista VACÍA y parcial no es «las
 * curvas no se cortan», es «no lo sé».
 */
export interface ResultadoBloque {
  readonly tipo: "puntos" | "solape" | "noResoluble";
  readonly puntos: readonly Solucion[];
  /**
   * Enumeración o comprobación numérica. Un barrido sigue siendo heurístico,
   * incluso dentro de su intervalo: puede omitir tangencias o raíces próximas.
   * Las coordenadas exactas se conservan aunque otra condición solo se compruebe
   * numéricamente; eso no convierte su pertenencia al sistema en una prueba.
   */
  readonly aproximado: boolean;
  /** Alguna rama o condición necesaria sigue sin comprobarse. */
  readonly parcial: boolean;
  /**
   * Las variables sobre las que barrió el camino numérico, para que el panel escriba el
   * intervalo de la que de verdad se recorrió. Vacío cuando no hubo barrido,
   * también si solamente fue numérica la comprobación de una condición adicional.
   */
  readonly exploradas: readonly ("x" | "y")[];
  /** Candidates from a finite seed awaiting original-condition proof. Never confirmed solutions. */
  readonly candidatos?:readonly Solucion[];
  /** Exact work interrupted, distinct from an unsupported symbolic family.
   * Any numerical fallback remains approximate and incomplete. */
  readonly interrupciones?:readonly ("presupuesto"|"cancelado"|"entrada-invalida")[];
}

/**
 * Resuelve un bloque de dos o más ecuaciones.
 *
 * Con más de dos, una solución debe pertenecer a TODAS las ecuaciones. Una pareja
 * con soluciones aisladas proporciona candidatos: cada condición restante los
 * filtra, incluyendo todas sus alternativas de signo y restricciones originales.
 * Los cruces geométricos por parejas no son soluciones del sistema completo.
 *
 * Todas las parejas intentan primero las rutas simbólicas (exacto directo,
 * preimágenes afines y ramas exactas); después se admite el respaldo numérico. Ese orden importa: el exacto encuentra raíces dobles y raíces pegadas que el numérico
 * no puede prometer, y además conserva la forma cerrada de las coordenadas, así que usarlo
 * siempre que se pueda no es una optimización, es más respuesta correcta.
 */
export function resolverBloque(ecuaciones: readonly string[]): ResultadoBloque {
  if(ecuaciones.length<=2)return resolverDos(ecuaciones);
  const nada:ResultadoBloque={tipo:"noResoluble",puntos:[],aproximado:false,parcial:true,exploradas:[]};
  let base:ResultadoBloque|undefined;
  // Prefer a globally enumerated finite pair over a numerical/partial one.
  // Any proved empty pair makes the conjunction impossible, even when another
  // equation is unsupported. Overlap of a pair proves nothing about the rest.
  const adoptar=(r:ResultadoBloque)=>{
    if(r.tipo!=="puntos")return false;
    const completa=!r.aproximado&&!r.parcial;
    if(completa&&r.puntos.length===0){base=r;return true;}
    if(!base||(completa&&(base.aproximado||base.parcial))||
      (r.aproximado===base.aproximado&&r.parcial===base.parcial&&r.puntos.length<base.puntos.length))base=r;
    return false;
  };
  // A numerical pair is not asked for a seed until all symbolic pairs have
  // had their opportunity. A complete finite seed already covers the full
  // conjunction, so unresolved pairs do not require independent scans.
  for(let i=0;i<ecuaciones.length;i++)for(let j=i+1;j<ecuaciones.length;j++){
    const r=resolverDos([ecuaciones[i],ecuaciones[j]],"simbolica");
    if(adoptar(r))return r;
  }
  if(!base||base.aproximado||base.parcial)for(let i=0;i<ecuaciones.length;i++)for(let j=i+1;j<ecuaciones.length;j++){
    const r=resolverDos([ecuaciones[i],ecuaciones[j]]);
    if(r.tipo!=="puntos")continue;
    const completa=!r.aproximado&&!r.parcial;
    if(completa&&r.puntos.length===0)return r;
    if(!base||(completa&&(base.aproximado||base.parcial))||
      (r.aproximado===base.aproximado&&r.parcial===base.parcial&&r.puntos.length<base.puntos.length))base=r;
  }
  if(!base){
    // This deliberately narrow overlap proof does not infer a common component
    // from pairwise overlaps of different reducible curves.
    if(ecuaciones.every(e=>e===ecuaciones[0])&&gruposDe(ecuaciones).every(g=>!g.restriccion)){
      const lineal=resolverLinealTexto(ecuaciones[0],ecuaciones[0]);
      if(lineal.estado==="verificada"&&lineal.resultado.tipo==="familia")
        return {tipo:"solape",puntos:[],aproximado:false,parcial:false,exploradas:[]};
    }
    return nada;
  }
  if(base.puntos.length===0)return base;
  const condiciones=gruposDe(ecuaciones).map(g=>({restriccion:g.restriccion,
    comprobar:g.ramas.map(rama=>prepararCondicionSistema(rama))}));
  let aproximado=base.aproximado,parcial=base.parcial;
  const interrupciones=new Set(base.interrupciones??[]);
  const puntos:Solucion[]=[],candidatos:Solucion[]=[];
  for(const p of base.puntos){
    let admitir=true,estimado=false,incierto=false;
    for(const g of condiciones){
      if(!enDominioSistema(p,g.restriccion)){admitir=false;break;}
      const rs=g.comprobar.map(f=>f(p));
      for(const r of rs)if(r.motivo&&r.motivo!=="no-soportado")interrupciones.add(r.motivo);
      if(rs.some(r=>r.estado==="si"&&r.exacta))continue;
      if(rs.some(r=>r.estado==="si")){estimado=true;continue;}
      if(rs.some(r=>r.estado==="incierto")){incierto=true;continue;}
      admitir=false;if(rs.some(r=>!r.exacta))estimado=true;break;
    }
    aproximado ||= estimado;parcial ||= incierto;
    if(admitir){if(incierto)candidatos.push(p);else puntos.push(p);}
  }
  return {tipo:"puntos",puntos,aproximado,parcial,exploradas:base.exploradas,...(candidatos.length?{candidatos}:{}),...(interrupciones.size?{interrupciones:[...interrupciones]}:{})};
}

/**
 * Results of the exact algebraic pair path, per written pair. The info panel re-solves the
 * block on EVERY final pass (each pan/zoom stop, each slider release), and this path costs its
 * whole 24-ms budget whenever it does not finish — which, measured, includes the plain cubic
 * `y=x^3, y=x+1`. A finished result is reused as is; a budget failure is retried a couple of
 * times (a cold first call may be what exhausted it) and then remembered, so a pair that does
 * not fit stops costing ~25-45 ms per pass. Bounded, insertion-ordered eviction.
 */
const CACHE_PAREJA_ALGEBRAICA = new Map<string, { resultado: ReturnType<typeof calcularParejaAlgebraica>; fallos: number }>();
const MAX_CACHE_PAREJA_ALGEBRAICA = 64;
const REINTENTOS_PAREJA_ALGEBRAICA = 2;

function parejaAlgebraica(a:string,b:string){
  const clave=`${a}\u0000${b}`;
  const previo=CACHE_PAREJA_ALGEBRAICA.get(clave);
  if(previo&&(!agotada(previo.resultado)||previo.fallos>=REINTENTOS_PAREJA_ALGEBRAICA))return previo.resultado;
  const resultado=calcularParejaAlgebraica(a,b);
  const fallos=agotada(resultado)?(previo?.fallos??0)+1:0;
  CACHE_PAREJA_ALGEBRAICA.delete(clave);
  CACHE_PAREJA_ALGEBRAICA.set(clave,{resultado,fallos});
  if(CACHE_PAREJA_ALGEBRAICA.size>MAX_CACHE_PAREJA_ALGEBRAICA)
    CACHE_PAREJA_ALGEBRAICA.delete(CACHE_PAREJA_ALGEBRAICA.keys().next().value as string);
  return resultado;
}

/** Did the run stop on a budget (time/operations), rather than reach a verdict? Only those
 *  are worth retrying; a finished answer, positive or not, is deterministic. */
function agotada(r:ReturnType<typeof calcularParejaAlgebraica>):boolean{
  if(r.estado!=="calculado")return r.estado==="presupuesto"||/presupuesto/.test(String((r as {motivo?:unknown}).motivo??""));
  return r.valor.estado==="presupuesto";
}

function calcularParejaAlgebraica(a:string,b:string){
 return ejecutarConRecursos({presupuesto:{milisegundos:plazoSeguridad(24),operaciones:40000,celdas:24000,bits:2048,grado:16}},recursos=>{
  const r=resolverParejaAfinAlgebraicaTexto(a,b,{recursos});if(r.estado!=="calculado")return r;
  const puntos:Solucion[]=[];
  for(const algebraico of r.valor.puntos){const q=proyectarPuntoAlgebraico(algebraico,{recursos});if(q.estado!=="calculado")return q;
   const {inferior:a,superior:b}=q.valor.encierro.parametro;
   const raiz=a.n*b.d===b.n*a.d?{polinomio:[{n:-a.n,d:a.d},rac(1n)],a:{n:a.n-a.d,d:a.d},b:a}:{...algebraico.raiz,a,b};
   const racional=(pol:Polinomio):Racional|null=>{
    if(pol.length<=1)return pol[0]??rac(0n);if(raiz.polinomio.length!==2)return null;
    let q=recursos.racional(0n);for(let i=pol.length-1;i>=0;i--)q=recursos.suma(recursos.producto(q,a),pol[i]);return q;
   };
   const X=racional(algebraico.coordenadas[0]),Y=racional(algebraico.coordenadas[1]);
   puntos.push({x:q.valor.x,y:q.valor.y,exactoX:X?exactoDe(X):null,exactoY:Y?exactoDe(Y):null,algebraico:{...algebraico,raiz}});}
  return {estado:"calculado" as const,puntos};
 });
}
/** Existing two-equation pipeline, including the alternatives of either curve. */
function resolverDos(ecuaciones: readonly string[],fase:"completa"|"simbolica"|"respaldo"="completa"): ResultadoBloque {
  if(fase==="completa"){
    const s=resolverDos(ecuaciones,"simbolica");
    if(s.tipo==="solape"||(s.tipo==="puntos"&&!s.parcial))return s;
    const n=resolverDos(ecuaciones,"respaldo");
    const interrupciones=[...new Set([...(s.interrupciones??[]),...(n.interrupciones??[])])];
    if(n.tipo==="puntos")return {...n,puntos:ordenarYUnificar([...s.puntos,...n.puntos]),
      parcial:n.parcial||interrupciones.length>0,...(interrupciones.length?{interrupciones}:{})};
    if(n.tipo==="noResoluble"&&s.puntos.length)return {...s,parcial:true};
    return {...n,...(interrupciones.length?{interrupciones,parcial:true}:{})};
  }
  const nada = {
    tipo: "noResoluble", puntos: [], aproximado: false, parcial: false, exploradas: [],
  } as const;
  const solape = {
    tipo: "solape", puntos: [], aproximado: false, parcial: false, exploradas: [],
  } as const;
  if (ecuaciones.length < 2) return nada;

  // La RESTRICCIÓN DE DOMINIO se separa antes de resolver y se aplica después. Las dos mitades
  // hacen falta: el motor no sabe leer `{0 ≤ x ≤ 2}` —no es parte de la ecuación, es un recorte
  // sobre ella—, y una solución fuera del recorte no es una solución del bloque, porque ahí la
  // curva ni siquiera se dibuja. Enumerar un cruce que el usuario no puede ver sería el error
  // simétrico del que se vino a corregir.
  //
  // El DOBLE SIGNO se expande AQUÍ, y no es cosmética: `y = ±⁴√(1−x⁴)` no es una ecuación sino
  // la FAMILIA de dos, y solo se cruzaba una. Contra `y = ∛x` hay un corte en cada rama —en
  // x ≈ 0,7507 y en x ≈ −0,7508, porque las dos curvas son impares— y el panel listaba uno
  // solo. Es la misma expansión que ya hacía el dibujo (`parsing/dobleSigno`, por donde pasa
  // `composicion.ts`), que es justamente por lo que el plano SÍ enseñaba las dos ramas y el
  // cuadro ⓘ nombraba un punto: las dos mitades del motor no estaban de acuerdo sobre cuántas
  // curvas hay escritas.
  //
  // Las ramas se quedan AGRUPADAS por la ecuación de la que salen, y el cruce es grupo contra
  // grupo: una rama NUNCA se cruza con su hermana. Donde las dos mitades se tocan —el radicando
  // a cero— no hay un corte entre curvas distintas, sino la misma curva cerrándose sobre sí
  // misma, y enumerarlo sería inventar soluciones. Es la misma razón por la que el dibujo las
  // une en un `ProveedorUnion` en vez de tratarlas como dos objetos.
  const grupos = gruposDe(ecuaciones);

  // Las parejas a cruzar, ya aplanadas: cada grupo contra cada OTRO grupo, y dentro de eso
  // cada rama contra cada rama. Se arman aparte para que el cuerpo de abajo —los cuatro
  // escalones— siga leyéndose a un solo nivel de sangrado en vez de al fondo de cuatro bucles.
  const parejas: Array<{
    a: string; b: string; recortes: ReadonlyArray<RestriccionDominio | null>;
  }> = [];
  for (let i = 0; i < grupos.length; i++)
    for (let j = i + 1; j < grupos.length; j++)
      for (const a of grupos[i].ramas)
        for (const b of grupos[j].ramas)
          parejas.push({ a, b, recortes: [grupos[i].restriccion, grupos[j].restriccion] });

  const todos: Solucion[] = [];
  const exploradas = new Set<"x" | "y">();
  let aproximado = false;
  let algunaResuelta = false;
  let parcial = false;
  const interrupciones:Array<"presupuesto"|"cancelado"|"entrada-invalida">=[];
  for (const { a, b, recortes } of parejas) {
      const admitir = (p: { x: number; y: number }) => recortes.every(r=>enDominioSistema(p,r));

      const exacto = resolverSistema(a, b);
      if (exacto.tipo === "solape") return solape;
      if(fase==="simbolica"&&!recortes.some(Boolean)&&exacto.tipo==="puntos"&&exacto.puntos.some(p=>!p.exactoX||!p.exactoY)){
        const q=parejaAlgebraica(a,b);if(q.estado==="calculado"&&q.valor.estado==="calculado"){
          algunaResuelta=true;todos.push(...q.valor.puntos);continue;
        }
        const estado=q.estado==="calculado"?q.valor.estado:q.estado;if(estado!=="no-soportado"&&estado!=="calculado")interrupciones.push(estado);
      }
      if (exacto.tipo === "puntos") {
        algunaResuelta = true;
        if(exacto.puntos.some(p=>!p.exactoX||!p.exactoY))aproximado=true;
        todos.push(...exacto.puntos.filter(admitir));
        continue;
      }
      if(fase==="simbolica"){
        const propio=resolverParejaAfinTexto(a,b);
        if(propio.estado==="calculado"){
          const puntos=propio.valor.puntos.map(q=>({x:aNumero(q.x),y:aNumero(q.y),exactoX:exactoDe(q.x),exactoY:exactoDe(q.y)}));
          if(puntos.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&(!p.exactoX.a.n||p.x!==0)&&(!p.exactoY.a.n||p.y!==0))){
            algunaResuelta=true;todos.push(...puntos.filter(admitir));continue;
          }
        }else if(propio.estado!=="no-soportado")interrupciones.push(propio.estado);
        if(!recortes.some(Boolean)){
          const q=parejaAlgebraica(a,b);
          if(q.estado==="calculado"&&q.valor.estado==="calculado"){algunaResuelta=true;todos.push(...q.valor.puntos);continue;}
          const estado=q.estado==="calculado"?q.valor.estado:q.estado;if(estado!=="no-soportado"&&estado!=="calculado")interrupciones.push(estado);
        }
        const ramas=resolverPorRamas(a,b,true);
        if(ramas?.tipo==="solape")return solape;
        if(ramas?.tipo==="puntos"){
          algunaResuelta=true;todos.push(...ramas.puntos.filter(admitir));
          if(!ramas.parcial)continue;
        }
        parcial=true;continue;
      }
      const numerico = resolverNumerico(a, b);
      if (numerico.tipo === "puntos") {
        algunaResuelta = true;
        aproximado = true;
        exploradas.add(numerico.variable);
        for (const p of numerico.puntos)
          if (admitir(p)) todos.push({ ...p, exactoX: null, exactoY: null });
        continue;
      }
      // Tercer escalón: las RAMAS del despejador. Aquí ya no hay nada que perder —los dos
      // caminos directos se han declarado incompetentes—, así que solo puede sumar.
      const porRamas = resolverPorRamas(a, b);
      if (porRamas === null) {
        // CUARTO escalón: el barrido numérico SIMÉTRICO sobre las ecuaciones originales, que
        // admite las curvas tumbadas (`x = g(y)`) y las mixtas. Va el último a propósito: sabe
        // resolver cosas que las ramas resuelven EXACTAS, y adelantarlo cambiaría respuestas
        // exactas por aproximadas. Aquí ya nadie ha podido, así que solo puede sumar.
        const tumbado = resolverNumerico(a, b, { simetrico: true });
        if (tumbado.tipo === "puntos") {
          algunaResuelta = true;
          aproximado = true;
          exploradas.add(tumbado.variable);
          for (const p of tumbado.puntos)
            if (admitir(p)) todos.push({ ...p, exactoX: null, exactoY: null });
          continue;
        }
        // Esta pareja no la sabe nadie. Si otra sí, la lista final será verdadera pero no
        // completa, y decirlo es la diferencia entre «no hay más» y «no sé si hay más».
        parcial = true;
        continue;
      }
      if (porRamas.tipo === "solape") return solape;
      algunaResuelta = true;
      if (porRamas.aproximado) aproximado = true;
      if (porRamas.parcial) parcial = true;
      for (const v of porRamas.exploradas) exploradas.add(v);
      todos.push(...porRamas.puntos.filter(admitir));
  }
  if (!algunaResuelta) return interrupciones.length?{...nada,parcial:true,interrupciones}:nada;
  return {
    tipo: "puntos", puntos: ordenarYUnificar(todos), aproximado, parcial,
    exploradas: [...exploradas],...(interrupciones.length?{interrupciones}:{})
  };
}

function gruposDe(ecuaciones:readonly string[]) {
  return ecuaciones.map(ec=>{
    const {expr,restriccion}=separarRestriccion(ec);
    let ramas=[expr];
    try {const norm=normalizarEntrada(expr);if(tieneDobleSigno(norm))ramas=expandirDobleSigno(norm);}
    catch {/* Preserve the existing unsupported-syntax route. */}
    return {ramas,restriccion};
  });
}

/** The tracer intentionally closes a strict bound for its last pixel. That
 * convention cannot admit an excluded endpoint into a simultaneous system. */
function enDominioSistema(p:{x:number;y:number},r:RestriccionDominio|null):boolean {
  if(!enDominio(p,[r]))return false;
  if(!r||(r.variable!=="x"&&r.variable!=="y"))return true;
  const posicion=r.piezas.findIndex(s=>s.trim()===r.variable),v=p[r.variable];
  const tokens=r.texto.slice(1,-1).split(/(\\leq?(?![a-zA-Z])|<=|≤|<|\\geq?(?![a-zA-Z])|>=|≥|>)/).filter((_s,i)=>i%2===1);
  for(let i=0;i<tokens.length;i++)if(tokens[i]==="<"||tokens[i]===">"){
    const inferior=(i<posicion)===(tokens[i]==="<");
    if(inferior?v<=r.min:v>=r.max)return false;
  }
  return true;
}

/**
 * ¿El punto cae dentro de todos los recortes que le apliquen?
 *
 * Solo se comprueban los que acotan `x` o `y`, que son las coordenadas que un punto del plano
 * tiene. Un recorte sobre `t` o `theta` pertenece a una curva paramétrica o polar, y esas no
 * llegan hasta aquí —no se dejan escribir como una ecuación en x e y—, así que no hay nada que
 * comprobar y tampoco nada que descartar en silencio.
 */
function enDominio(
  p: { x: number; y: number }, recortes: ReadonlyArray<RestriccionDominio | null>
): boolean {
  for (const r of recortes) {
    if (!r) continue;
    if (r.variable === "x" && !dentro(r, p.x)) return false;
    if (r.variable === "y" && !dentro(r, p.y)) return false;
  }
  return true;
}

/**
 * `f(x)` si el polinomio dice `y = f(x)`, o `null`.
 *
 * Solo cuenta cuando el coeficiente de y es una CONSTANTE: con `x·y = 1`, el grado en y también
 * es 1, pero despejar exigiría dividir por x y eso no es un polinomio (y además perdería la
 * rama x=0). Ahí manda la resultante, que no necesita despejar nada.
 */
function despejarY(p: Polinomio2): Polinomio | null {
  const P = normalizar2(p);
  if (gradoY(P) !== 1) return null;
  const coef = P[1];
  if (grado(coef) !== 0) return null;
  const k = coef[0];
  if (esCero(k)) return null;
  // y = −p₀(x)/k
  return normalizar(P[0].map((c) => ({ n: -c.n * k.d, d: c.d * k.n })).map((c) =>
    c.d < 0n ? { n: -c.n, d: -c.d } : c
  )).map((c) => rac(c.n, c.d));
}

