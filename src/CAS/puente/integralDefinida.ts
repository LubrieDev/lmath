// Puente de notación de integrales definidas: lectura compartida y diagnóstico.
// Mantiene la compatibilidad textual; el núcleo matemático no depende de ella.
// Los dos límites siguen siendo obligatorios.
import { normalizarEntrada, contieneYLibre } from "../../algebra/parser";
import { esDeclaracion } from "../../engine/parsing/formaDeclaracion";
import { insertarProductoImplicito } from "../../engine/parsing/productoImplicito";

/** Descomposición de una integral definida escrita por el usuario. Las piezas son texto
 *  CRUDO (tal como se escribió), no normalizado: cada consumidor aplica su propia ruta. */
export interface Integral {
  /** Integrando f para el CÓMPUTO (grafica/integra/área): la variable de integración se
   *  renombra a `x` porque `integrar`/`derivar` y el motor trabajan SIEMPRE en `x` (ver
   *  `integrandoEnX`). Así `\int_0^1 t^2\,dt` computa como `∫x²dx`, no con `t` libre. */
  integrando: string;
  /** Integrando tal como se ESCRIBIÓ (variable original), solo para el panel operador. */
  integrandoDisplay: string;
  /** Límite inferior, tal como se escribió (`a`, `0`, `\pi`, `-1`). Puede ser simbólico. */
  a: string;
  /** Límite superior, tal como se escribió. */
  b: string;
  /** Variable de integración leída del diferencial `dx`/`dt` (por defecto `x`). */
  variable: string;
}

/**
 * Renombra la variable de integración a `x` en el integrando (texto crudo). El bloque grafica
 * el integrando sobre el eje horizontal, e `integrar`/`derivar` trabajan SIEMPRE en `x` (su
 * `VAR`), así que la variable de integración —sea `t`, `u`, `y`…— ES esa `x` con otro nombre.
 * Sin este renombrado, `\int_0^1 t^2\,dt` (= 1/3) se compilaba con `t` libre → NaN en todo el
 * intervalo → el bloque lo daba por "Fuera de dominio". El nombre es una LETRA suelta (la que
 * capta el diferencial `d<letra>`); `\bvar\b` no toca la misma letra dentro de un comando
 * (`\tan t` → `\tan x`, la `t` de `\tan` queda intacta) porque ahí no hay frontera de palabra.
 */
function integrandoEnX(integrando: string, variable: string): string {
  if (variable === "x" || !/^[a-zA-Z]$/.test(variable)) return integrando;
  return integrando.replace(new RegExp(`\\b${variable}\\b`, "g"), "x");
}

/**
 * Lee el grupo que sigue a `_` o `^`: un `{…}` con llaves balanceadas, un comando
 * `\pi`, un número completo (aunque no vaya entre llaves — más indulgente que LaTeX, que
 * en `^10` tomaría solo el `1`; aquí el intento del usuario es `10`) o un solo carácter.
 * Devuelve el texto (sin las llaves) y el índice tras el grupo, o null si la llave no cierra.
 */
function leerGrupo(s: string, i: number): { texto: string; fin: number } | null {
  while (i < s.length && /\s/.test(s[i])) i++;
  if (i >= s.length) return null;

  if (s[i] === "{") {
    let prof = 0;
    for (let j = i; j < s.length; j++) {
      if (s[j] === "{") prof++;
      else if (s[j] === "}" && --prof === 0) return { texto: s.slice(i + 1, j), fin: j + 1 };
    }
    return null; // llave sin cerrar
  }
  if (s[i] === "\\") {
    const m = /^\\[a-zA-Z]+/.exec(s.slice(i)); // comando (\pi, \tau…)
    if (m) return { texto: m[0], fin: i + m[0].length };
    return { texto: s.slice(i, i + 2), fin: i + 2 }; // \<símbolo> suelto (raro)
  }
  const num = /^-?\d+(?:\.\d+)?/.exec(s.slice(i)); // número completo, con signo
  if (num) return { texto: num[0], fin: i + num[0].length };
  return { texto: s[i], fin: i + 1 }; // token de un carácter (a, b, x…)
}

/** El diferencial `dx`/`\mathrm{d}x` (con sus espacios finos delante) al final de una línea. */
const FIN_DIFERENCIAL =
  /(?:\\[,;! ]|\\quad|\\qquad|\s)*(?:\\mathrm\s*\{\s*d\s*\}|\\mathrm\s+d|d)\s*([a-zA-Z])\s*(?=[ \t]*(?:\r?\n|$))/;

/**
 * Quita del final las líneas con forma de declaración (`a=…`, `c=64`). Solo las del FINAL y
 * solo con forma: un integrando que contenga `=` es una ecuación y eso lo decide
 * `esIntegrandoValido` por su cuenta.
 */
function cortarDeclaracionesFinales(resto: string): string {
  const lineas = resto.split(/\r?\n/);
  while (lineas.length > 0 && esDeclaracion(lineas[lineas.length - 1].trim())) lineas.pop();
  return lineas.join("\n").trim();
}

/**
 * Parsea la forma LaTeX `\int_{a}^{b} f\,dx`. Tolerancias deliberadas:
 *   • el desliz `\in_`/`\in^` (∈, "pertenece a") por `\int` — inequívoco aquí, donde el
 *     bloque ENTERO es una integral y `\in` va seguido de un límite;
 *   • `\displaystyle` y `\limits` decorativos;
 *   • límites en cualquier orden (`_a^b` o `^b_a`);
 *   • diferencial ausente (`\int_0^2 x^2` sin `dx`) → variable por defecto `x`.
 * Devuelve null si no hay `\int` o si falta algún límite (una integral INDEFINIDA no es
 * una integral definida: este bloque necesita los dos extremos).
 */
function parsearLatex(entrada: string): Integral | null {
  // Normaliza el desliz `\in` (seguido de límite) a `\int`. El `\in` que vive DENTRO de un
  // `\int` va seguido de `t`, no de `_`/`^`, así que el lookahead no lo toca (no hay doble
  // conversión). Quita también `\displaystyle`, mero decorado del render.
  let s = entrada.replace(/\\in(?=\s*[_^])/g, "\\int").replace(/\\displaystyle/g, " ");

  const idx = s.search(/\\int/);
  if (idx < 0) return null;
  let i = idx + "\\int".length;

  const lim = /^\\limits/.exec(s.slice(i)); // \int\limits_a^b
  if (lim) i += lim[0].length;

  // Dos límites, en cualquier orden.
  let a: string | null = null, b: string | null = null;
  for (let k = 0; k < 2; k++) {
    while (i < s.length && /\s/.test(s[i])) i++;
    const marca = s[i];
    if (marca !== "_" && marca !== "^") break;
    const g = leerGrupo(s, i + 1);
    if (!g) return null;
    if (marca === "_") a = g.texto; else b = g.texto;
    i = g.fin;
  }
  if (a === null || b === null) return null;

  // Resto = integrando + diferencial. Se recorta el diferencial: espacios finos
  // (`\,` `\;` `\!` `\ ` `\quad`) opcionales + `d`/`\mathrm{d}` + la variable.
  //
  // El corte es donde el diferencial acaba una LÍNEA, no solo al final del source: el
  // diferencial TERMINA la integral, y lo que venga después —las líneas `a=…`/`b=…` que
  // esta misma nota declara debajo— no es integrando. Anclado a `$` (como estaba) se comía
  // esas líneas, el integrando salía con un `=`, `esIntegrandoValido` lo rechazaba y el
  // bloque entero se velaba con «integrando no válido».
  let resto = s.slice(i).trim();
  const dif = FIN_DIFERENCIAL.exec(resto);
  let variable = "x";
  if (dif) { variable = dif[1]; resto = resto.slice(0, dif.index).trim(); }
  else {
    // Sin diferencial que corte, se apartan las líneas FINALES con forma de declaración:
    // `\int_{a}^{b} f` seguido de `a=\sqrt{3/4}` son dos cosas, no un integrando con `=`.
    resto = cortarDeclaracionesFinales(resto);
  }
  if (resto === "") return null;

  return { integrando: integrandoEnX(resto, variable), integrandoDisplay: resto, a, b, variable };
}

/** Integrando de una línea `f(x)=expr`, `y=expr`/`expr=y` o una expresión suelta. Null si
 *  no es una forma explícita reconocible. Espejo reducido de `derivar.extraerFuncion`. */
function integrandoDeLinea(l: string): string | null {
  const partes = l.split("=");
  if (partes.length === 1) return partes[0].trim() || null;
  if (partes.length === 2) {
    const izq = partes[0].trim(), der = partes[1].trim();
    if (normalizarEntrada(izq) === "y") return der || null;
    if (normalizarEntrada(der) === "y") return izq || null;
    if (/^f\s*\(/i.test(izq)) return der || null; // f(x)=expr
  }
  return null;
}

/**
 * Parsea la forma por LÍNEAS (comodidad secundaria): las líneas `a=…` y `b=…` fijan los
 * límites; la primera línea restante es el integrando. Null si falta algún límite o el
 * integrando no es explícito.
 */
function parsearLineas(entrada: string): Integral | null {
  const lineas = entrada.split(/\r?\n/).map((l) => l.trim()).filter((l) => l !== "");
  let a: string | null = null, b: string | null = null;
  const otras: string[] = [];
  for (const l of lineas) {
    const ma = /^a\s*=\s*(.+)$/i.exec(l);
    const mb = /^b\s*=\s*(.+)$/i.exec(l);
    if (ma) a = ma[1].trim();
    else if (mb) b = mb[1].trim();
    else otras.push(l);
  }
  if (a === null || b === null || otras.length === 0) return null;
  const f = integrandoDeLinea(otras[0]);
  return f ? { integrando: f, integrandoDisplay: f, a, b, variable: "x" } : null;
}

/**
 * Blindaje contra caracteres invisibles del copiar-pegar: los de ANCHO CERO (ZWSP U+200B,
 * ZWNJ U+200C, ZWJ U+200D, BOM U+FEFF) se ELIMINAN; los espacios EXÓTICOS (no-rompible
 * U+00A0, espacios Unicode U+2000–200A, U+202F, U+205F, ideográfico U+3000) se normalizan a
 * un espacio normal. Sin esto, un `\, dx` pegado desde otra app podía traer un espacio que
 * `\s` no reconoce (no casa U+200B) o un carácter fantasma que rompía el `dx` o los límites,
 * de modo que `\int_0^2 x^2` (a mano) funcionaba pero `\int_{0}^{2} x^2 \, dx` (pegado) no.
 */
function normalizarInvisibles(texto: string): string {
  return texto
    // eslint-disable-next-line no-misleading-character-class -- Intentionally removes Unicode zero-width characters from pasted LaTeX.
    .replace(/[\u200B\u200C\u200D\uFEFF]/gu, "")
    .replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, " ");
}

/**
 * ¿La entrada se va a leer como NOTACIÓN LaTeX (`\int_{a}^{b}…`, incluido el desliz `\in_`) y
 * no como la forma por líneas (`a=…` / `b=…` / integrando)? Es el MISMO criterio con el que
 * `extraerIntegral` elige parser, y lo comparten el host para no tomar una decisión que
 * luego el parser desmienta.
 *
 * Un `\infty` suelto NO cuenta: es la flecha del infinito de siempre, no un operador
 * `\in` seguido de límite, y una línea `b=\infty` de la forma por líneas sigue siendo
 * la declaración de un límite.
 */
export function notacionLatex(source: string): boolean {
  const s = normalizarInvisibles(source);
  return /\\int/.test(s) || /\\in\s*(?=[_^])/.test(s);
}

/**
 * Nombres que el bloque _integral RESERVA para sí —no puede ofrecerlos como parámetros con
 * deslizador—, que es la pregunta que decide si una línea `a = …` es una declaración o un dato
 * del propio bloque:
 *
 *   • `x`, `y` (coordenadas) y la variable del diferencial (`\int f\,dt` reserva `t`);
 *   • `a` y `b` SOLO en la forma por líneas, donde esas líneas SON los límites que lee
 *     `parsearLineas`. En notación LaTeX los límites van dentro de `\int_{a}^{b}`: ahí una
 *     línea `a=\sqrt{3/4}` es una DECLARACIÓN que hay que sustituir, y reservarla la dejaba
 *     fuera del parámetro, pegada al integrando e incomputable — el bloque ni siquiera
 *     reconocía la integral.
 */
export function nombresReservadosIntegral(source: string): ReadonlySet<string> {
  const variable = extraerIntegral(source)?.variable ?? "x";
  const nombres = new Set(["x", "y", variable]);
  if (!notacionLatex(source)) { nombres.add("a"); nombres.add("b"); }
  return nombres;
}

/**
 * Descompone el bloque en su integral definida, o null si no se reconoce (sin `\int` ni
 * límites, integrando vacío…). LaTeX primero (la vía principal); si no, la forma por líneas.
 */
function leerIntegralSinValidar(source: string): Integral | null {
  const s = normalizarInvisibles(source).trim();
  if (s === "") return null;
  return notacionLatex(s) ? parsearLatex(s) : parsearLineas(s);
}

export function extraerIntegral(source: string): Integral | null {
  const it = leerIntegralSinValidar(source);
  return it && esIntegrandoValido(it.integrando) ? it : null;
}

/** Diagnóstico del adaptador de entrada: un operador incompleto, incluidos
 * límites ausentes, no demuestra que su integrando sea una ecuación inválida.
 * Comparte exactamente la lectura del bloque; no admite primitivas sin límites. */
export function integralConIntegrandoInvalido(source: string): boolean {
  const it = leerIntegralSinValidar(source);
  return it !== null && !esIntegrandoValido(it.integrando);
}

/**
 * ¿El integrando es una FUNCIÓN de la variable de integración? Un integrando con `=` o con
 * `y` libre es una ECUACIÓN (una curva implícita: `\int_0^1 (x²+y²−1)³=x²y³\,dx`), y de una
 * curva no se integra nada. Sin esta guarda se compilaba como f(x), evaluaba NaN en todo el
 * intervalo y el bloque lo reportaba como "Fuera de dominio" —una etiqueta del Nivel 2 (el
 * NÚMERO no existe) para un fallo del Nivel 1 (no hay función)—, con un LaTeX que ni siquiera
 * se podía tipografiar. Mismo principio que `derivar.esFuncionDeX`: la estructura del bloque
 * se clasifica ANTES de que nada llegue al parser algebraico.
 */
function esIntegrandoValido(integrando: string): boolean {
  if (integrando.includes("=")) return false;
  const norm = insertarProductoImplicito(normalizarEntrada(integrando));
  return norm !== "" && !contieneYLibre(norm);
}
