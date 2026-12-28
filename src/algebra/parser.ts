import { FUNCIONES_TRIG } from "./constantes";
import { esNombreFuncion, partirEnAtomos } from "../engine/parsing/productoImplicito";
import { CacheAcotada } from "./cacheAcotada";
import { noTras } from "./patronAislado";

// ─────────────────────────────────────────────
// Utilidades de texto / parsing
// ─────────────────────────────────────────────

/** Devuelve el índice del ')' que cierra el '(' en `inicio`. -1 si no se encuentra. */
function encontrarParentesisCierre(texto: string, inicio: number): number {
  let profundidad = 0;
  for (let i = inicio; i < texto.length; i++) {
    if (texto[i] === "(") profundidad++;
    else if (texto[i] === ")") {
      profundidad--;
      if (profundidad === 0) return i;
    }
  }
  return -1;
}

/**
 * Forma interna ÚNICA del logaritmo: `log(u, base)`, con la base SIEMPRE escrita. Convierte
 * `nombre(u)` en `log(u, base)`. Tres motivos para que haya UNA sola forma:
 *
 *  1. **El valor.** Un logaritmo sin base escrita es DECIMAL en la notación que se enseña y la
 *     que traen las calculadoras; que `log` sea el natural es un convenio de lenguajes de
 *     programación, y mathjs lo hereda. Sin traducir, `log(100)` valía 4,605 en vez de 2: un
 *     error de VALOR, no de tipografía, que dibujaba otra curva sin avisar.
 *  2. **El viaje de vuelta.** Las cadenas del proyecto vuelven a pasar por aquí —`bloqueALatex`
 *     re-normaliza lo que le dan Simplificar, Despejar e Integrar— y un `log` de un solo
 *     argumento cambiaría de significado en la segunda pasada.
 *  3. **La forma EXACTA en el panel.** mathjs PLIEGA `log10(2)` a `0.3010299956639812`, pero no
 *     toca `log(2, 10)`. Con la base escrita el panel muestra `\log_{10} 2` en vez del decimal
 *     —igual que `\sqrt{2}` o `\ln 2`—, y `log(2)+1` deja de salir como `423026/325147`, que es
 *     lo que produce racionalizar un irracional ya decimalizado.
 *
 * NO se tocan los que ya llevan base (`log(u, b)`). Se recorre de DERECHA a IZQUIERDA: cada
 * reescritura alarga la cadena, y así los índices pendientes —todos a la izquierda— siguen
 * siendo válidos.
 */
function logConBaseExplicita(expr: string, nombre: string, base: string): string {
  // Lookbehind y no un grupo que CONSUMA el carácter previo: con un grupo, el `log` interno
  // de `log(log(2))` se perdía —el separador que necesitaba ya lo había comido la coincidencia
  // anterior—. Se excluyen letras y `_` (para no partir un identificador que acabe en el
  // nombre), pero NO los dígitos: un identificador no empieza por dígito, así que el `log` de
  // `2log(3)` es un producto implícito y sí hay que traducirlo.
  const encontrados: Array<{ ini: number; abre: number }> = [];
  const re = noTras(/[A-Za-z_]/, new RegExp(`${nombre}\\s*\\(`, "g"));
  let m: RegExpExecArray | null;
  while ((m = re.exec(expr)) !== null)
    encontrados.push({ ini: m.index, abre: m.index + m[0].length - 1 });

  let out = expr;
  for (let k = encontrados.length - 1; k >= 0; k--) {
    const { ini, abre } = encontrados[k];
    const cierra = encontrarParentesisCierre(out, abre);
    if (cierra === -1) continue;
    // ¿Lleva base? Una coma al nivel superior de ESTE paréntesis: `log(8,2)` se respeta.
    let prof = 0, conBase = false;
    for (let i = abre; i < cierra; i++) {
      if (out[i] === "(") prof++;
      else if (out[i] === ")") prof--;
      else if (out[i] === "," && prof === 1) { conBase = true; break; }
    }
    if (conBase) continue;
    out = `${out.slice(0, cierra)}, ${base}${out.slice(cierra)}`;
    out = `${out.slice(0, ini)}log${out.slice(ini + nombre.length)}`;
  }
  return out;
}

/** Como encontrarParentesisCierre pero para llaves `{` `}`. -1 si no cierra. */
function encontrarLlaveCierre(texto: string, inicio: number): number {
  let profundidad = 0;
  for (let i = inicio; i < texto.length; i++) {
    if (texto[i] === "{") profundidad++;
    else if (texto[i] === "}") {
      profundidad--;
      if (profundidad === 0) return i;
    }
  }
  return -1;
}

/** Lee la base y el argumento completos, incluidos grupos anidados y átomos sin paréntesis. */
function convertirLogaritmosConBase(expr: string): string {
  return convertir(expr);
  function convertir(s: string): string {
    const re = /\\log_/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(s)) !== null) {
      const leer = (inicio: number): { cuerpo: string; fin: number } | null => {
        let i = inicio;
        while (/\s/.test(s[i] ?? "") && i < s.length) i++;
        if (s[i] === "{" || s[i] === "(") {
          const fin = s[i] === "{" ? encontrarLlaveCierre(s, i) : encontrarParentesisCierre(s, i);
          return fin < 0 ? null : { cuerpo: s.slice(i + 1, fin), fin: fin + 1 };
        }
        const atomo = /^(?:\\(?:pi|theta|tau|phi)\b|[a-zA-Z]|\d+(?:\.\d+)?)/.exec(s.slice(i));
        return atomo ? { cuerpo: atomo[0], fin: i + atomo[0].length } : null;
      };
      const base = leer(re.lastIndex);
      if (!base) continue;
      const arg = leer(base.fin);
      if (!arg) continue;
      const reemplazo = `log(${convertir(arg.cuerpo)},${convertir(base.cuerpo)})`;
      s = s.slice(0, m.index) + reemplazo + s.slice(arg.fin);
      re.lastIndex = m.index + reemplazo.length;
    }
    return s;
  }
}

/**
 * Convierte `\frac{NUM}{DEN}` a `(NUM)/(DEN)` respetando llaves balanceadas y
 * fracciones/exponentes anidados. La versión anterior usaba una regex plana
 * `\\frac\{([^}]+)\}\{([^}]+)\}` que cortaba el numerador en la primera `}`
 * interna (p.ej. la del exponente en `\frac{x^{2}-1}{x-1}`), dejaba `\frac` sin
 * convertir y mathjs fallaba con "Unexpected operator {".
 *
 * Produce paréntesis SIMPLES `(NUM)/(DEN)` (no `((NUM)/(DEN))`) a propósito: la
 * regex de exponentes-fraccionarios que corre justo después espera ese formato
 * para reconocer `x^{\frac{1}{2}}` → `x^{(1)/(2)}` como raíz.
 */
function convertirFracciones(expr: string): string {
  const comando = /\\(?:dfrac|tfrac|frac)(?![A-Za-z])/g;
  let m: RegExpExecArray | null;
  while ((m = comando.exec(expr)) !== null) {
    // An unbraced TeX argument is ONE token: \frac12 is 1/2,
    // and \frac123 is (1/2)*3. Balanced groups retain their entire contents.
    const argumento = (desde: number): { texto: string; fin: number } | null => {
      let i = desde;
      while (i < expr.length && /\s/.test(expr[i])) i++;
      if (expr[i] === "{") {
        const fin = encontrarLlaveCierre(expr, i);
        return fin < 0 ? null : { texto: expr.slice(i + 1, fin), fin: fin + 1 };
      }
      const simbolo = /^\\(?!(?:d|t)?frac|sqrt|left|right)[A-Za-z]+/.exec(expr.slice(i));
      if (simbolo) return { texto: simbolo[0], fin: i + simbolo[0].length };
      return /^[A-Za-z0-9]$/.test(expr[i] ?? "") ? { texto: expr[i], fin: i + 1 } : null;
    };
    const num = argumento(comando.lastIndex), den = num && argumento(num.fin);
    if (!num || !den) continue;
    const prefijo = expr.slice(0, m.index);
    const fraccion = `(${convertirFracciones(num.texto)})/(${convertirFracciones(den.texto)})`;
    // `6/\frac{2}{3}` divide entre la fracción entera, y `\frac{2}{3}^2` la eleva entera.
    const entera = /(?:[/÷]|\\div|\\sqrt(?:\s*\[[^\]]*\])?)\s*$/.test(prefijo) || /^\s*[\^!²³]/.test(expr.slice(den.fin));
    const reemplazo = /\^\s*$/.test(prefijo) ? `{${fraccion}}` : entera ? `(${fraccion})` : fraccion;
    // MathJS gives juxtaposed numeric factors denominator precedence. TeX's
    // remaining digit belongs outside the fraction: make that product explicit.
    const producto = /^\d/.test(expr.slice(den.fin)) ? "*" : "";
    expr = prefijo + reemplazo + producto + expr.slice(den.fin);
    comando.lastIndex = prefijo.length + reemplazo.length;
  }
  return expr;
}

/**
 * Si el argumento es un NÚMERO puro lo convierte a radianes añadiendo `*pi/180`;
 * en caso contrario lo devuelve sin cambios. "Número" incluye la FRACCIÓN de
 * literales (`\sin(\frac{45}{2})` llega como `(45)/(2)` = 22.5°): expresa el mismo
 * número que su decimal, que SÍ convertía — sin esta rama, `\sin(22.5)` era grados
 * pero `\sin(\frac{45}{2})` radianes. Un símbolo (pi, x) lo descarta.
 */
const CIFRAS = "(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:[eE][+-]?\\d+)?";
const NUMERO_CERRADO = `(?:[+-]?\\s*${CIFRAS}|[+-]?\\s*\\(\\s*[+-]?\\s*${CIFRAS}\\s*\\))`;
const COCIENTE_CERRADO = `${NUMERO_CERRADO}(?:\\s*/\\s*${NUMERO_CERRADO})?`;
const SOLO_NUMERO = `(?:${COCIENTE_CERRADO}|[+-]?\\s*\\(\\s*${COCIENTE_CERRADO}\\s*\\))`;
const ARGUMENTO_EN_GRADOS = new RegExp(`^${SOLO_NUMERO}$`);
const RADIANES_CALCULADOS = noTras(/[a-zA-Z]/, new RegExp(`(${FUNCIONES_TRIG.join("|")})\\((${SOLO_NUMERO})\\)`, "g"));
/** Para un texto ya calculado, que está en radianes y se volverá a leer: `sin(2)` pasaría a ser el seno de 2°. */
export const conservarRadianes = (calculado: string): string => calculado.replace(RADIANES_CALCULADOS, "$1($2*1)");
function argumentoTrigonometrico(arg: string): string {
  return ARGUMENTO_EN_GRADOS.test(arg.trim())
    ? arg.trim() + "*pi/180"
    : arg.trim();
}

const LLAMADA_SEPARADA = noTras(/[a-zA-Z]/, new RegExp(`(${FUNCIONES_TRIG.join("|")})\\s+\\(`, "g"));
/** Reescribe los argumentos numéricos de funciones trigonométricas a radianes. */
function normalizarTrigonometria(expr: string): string {
  let resultado = expr.replace(LLAMADA_SEPARADA, "$1(");

  for (const fn of FUNCIONES_TRIG) {
    let desde = 0;
    while (desde < resultado.length) {
      const idx = resultado.indexOf(fn + "(", desde);
      if (idx === -1) break;

      // Evita casar `sin(` DENTRO de `asin(`, `cos(` dentro de `acos(`, etc.: el
      // argumento de una inversa es un cociente, no grados, y no debe pasar a
      // radianes. Si hay una letra justo antes, no es una llamada trig directa.
      if (idx > 0 && /[a-zA-Z]/.test(resultado[idx - 1])) {
        desde = idx + fn.length + 1;
        continue;
      }

      const inicioArg = idx + fn.length;
      const finArg = encontrarParentesisCierre(resultado, inicioArg);
      if (finArg === -1) break; // paréntesis no balanceado; se detiene sin lanzar

      const arg = resultado.slice(inicioArg + 1, finArg);
      const argNorm = argumentoTrigonometrico(arg);
      resultado =
        resultado.slice(0, inicioArg + 1) + argNorm + resultado.slice(finArg);
      // Dentro puede haber otra llamada con su propio número: `sin(sin(30))`.
      desde = inicioArg + 1;
    }
  }

  return resultado;
}

/**
 * Convierte exponentes `^{...}` a `^(...)` respetando llaves balanceadas y
 * exponentes anidados (p.ej. `x^{3^{\pi}}` → `x^(3^(\pi))`). La versión anterior
 * usaba una regex plana `\^\{([^}]+)\}` que cortaba en la primera `}` y dejaba
 * llaves descuadradas (`x^(3^{pi)}`), que mathjs interpretaba como objeto.
 */
function convertirExponentes(expr: string): string {
  let out = "";
  for (let i = 0; i < expr.length; i++) {
    if (expr[i] === "^" && expr[i + 1] === "{") {
      let profundidad = 0;
      let j = i + 1;
      for (; j < expr.length; j++) {
        if (expr[j] === "{") profundidad++;
        else if (expr[j] === "}") {
          profundidad--;
          if (profundidad === 0) break;
        }
      }
      if (profundidad !== 0) { out += expr[i]; continue; } // sin cierre: se deja igual
      out += "^(" + convertirExponentes(expr.slice(i + 2, j)) + ")";
      i = j; // salta hasta la `}` de cierre
    } else {
      out += expr[i];
    }
  }
  return out;
}

/**
 * Convierte cada `\comando{ARG}` en `envolver(ARG)` respetando llaves
 * balanceadas, de modo que ARG pueda contener llaves anidadas (otro comando, un
 * exponente `^{…}`, una raíz, etc.). Sustituye a la regex plana
 * `\\comando\{([^{}]+)\}`, que cortaba ARG en la primera `}` interna y dejaba el
 * comando a medio convertir (mathjs fallaba con "Unexpected operator {" o
 * "Parenthesis ) expected"). Usado por `\ln{…}` y `\log{…}`.
 */
function reemplazarComandoLlaves(
  expr: string,
  comando: string,
  envolver: (arg: string) => string,
): string {
  const marca = `\\${comando}{`;
  let idx = expr.indexOf(marca);
  while (idx !== -1) {
    const inicioLlave = idx + marca.length - 1; // posición de la '{'
    const fin = encontrarLlaveCierre(expr, inicioLlave);
    if (fin === -1) break;                       // sin cierre: se deja igual
    const reemplazo = envolver(expr.slice(inicioLlave + 1, fin));
    expr = expr.slice(0, idx) + reemplazo + expr.slice(fin + 1);
    idx = expr.indexOf(marca, idx + reemplazo.length);
  }
  return expr;
}

/**
 * Como `reemplazarComandoLlaves`, pero para un nombre de FUNCIÓN, que trae dos problemas que
 * un `\comando` no tiene.
 *
 * **Puede venir sin barra.** `tan{x}` es notación informal, se escribe a mano y MathJS la
 * rechaza ("Unexpected operator {"), así que hay que aceptar las dos formas.
 *
 * **Y por eso hace falta mirar a la izquierda.** Sin barra que lo delimite, el `sin` de
 * `asin{…}` casaría y la inversa se quedaría sin su argumento. Se admite el principio de la
 * cadena, la barra del propio comando, o un carácter que no forme parte de un identificador.
 * Con barra no hace falta comprobar nada: la barra ya marca dónde empieza el nombre.
 *
 * Ojo con `h`: `sinh{x}` no casa con `sin{` (entre medias está la `h`), y lo mismo `cosh`,
 * `tanh`, `sech` y `coth`. La comprobación por la izquierda no las cubriría, pero es que no
 * hace falta —el `{` inmediato ya las descarta—.
 */
function reemplazarFuncionLlaves(
  expr: string,
  nombre: string,
  envolver: (arg: string) => string,
): string {
  const marca = `${nombre}{`;
  let desde = 0;
  for (;;) {
    const idx = expr.indexOf(marca, desde);
    if (idx === -1) return expr;
    const conBarra = idx > 0 && expr[idx - 1] === "\\";
    const inicio = conBarra ? idx - 1 : idx;
    const previo = inicio === 0 ? "" : expr[inicio - 1];
    if (!conBarra && previo !== "" && /[A-Za-z0-9\\]/.test(previo)) {
      desde = idx + nombre.length;   // es el final de otro identificador (`asin{`), no el nuestro
      continue;
    }
    const inicioLlave = idx + nombre.length;
    const fin = encontrarLlaveCierre(expr, inicioLlave);
    if (fin === -1) return expr;     // llave sin cerrar: se deja tal cual, como el resto del parser
    const reemplazo = envolver(expr.slice(inicioLlave + 1, fin));
    expr = expr.slice(0, inicio) + reemplazo + expr.slice(fin + 1);
    desde = inicio + reemplazo.length;
  }
}

// Envoltorios TIPOGRÁFICOS de LaTeX: no aportan matemática, solo cómo se ve el texto.
// `\operatorname{sech}`/`\mathrm{e}` se desenvuelven (su contenido SÍ es matemática: un
// nombre de función o una constante); `\text{…}` es prosa y se BORRA con su contenido.
// Sin esto, el barrido residual de comandos los degradaba a sopa de letras: `\mathrm{e}`
// → `m*a*t*h*r*m{e}` → símbolos libres → NaN en todo x (una gráfica vacía, en silencio).
const ENVOLTORIOS_DESENVUELVEN = ["operatorname", "mathrm", "mathbf", "mathit", "mathsf", "boldsymbol"];
const ENVOLTORIOS_BORRAN = ["text", "textrm", "textit", "mbox", "label"];

function quitarEnvoltoriosTipograficos(expr: string): string {
  for (const cmd of ENVOLTORIOS_DESENVUELVEN) expr = reemplazarComandoLlaves(expr, cmd, (a) => a);
  for (const cmd of ENVOLTORIOS_BORRAN) expr = reemplazarComandoLlaves(expr, cmd, () => "");
  return expr;
}

// Símbolos LaTeX/Unicode con equivalente DIRECTO en mathjs. Se resuelven antes del barrido
// residual de comandos (`\\cmd` → `cmd`), que de otro modo los convierte en identificadores
// que el producto implícito parte letra a letra (`\times` → `t*i*m*e*s`): la expresión
// evalúa NaN en todo x y el plano sale vacío SIN error. Los guiones tipográficos (−, –, —)
// son el caso más insidioso: se cuelan al copiar de Word/Wikipedia y parecen un menos.
const SIMBOLOS_DIRECTOS: ReadonlyArray<readonly [RegExp, string]> = [
  [/[−‒–—]/g, "-"],           // − – — (menos y guiones tipográficos)
  [/\\times|\\ast|\\star|\\bullet/g, "*"],
  [/\\div/g, "/"],
  [/\\infty/g, "Infinity"],                        // el Unicode ∞ ya se traduce aparte
  [/°|\\degree|\\deg/g, "*(pi/180)"],              // grados → radianes (30° = 30·π/180)
  [/\\lvert|\\rvert|\\vert|\\mid/g, "|"],          // valor absoluto en su forma con comando
  [/\\,|\\;|\\:|\\!|\\quad|\\qquad|\\ /g, " "],    // espaciados: no son matemática
  [/\\displaystyle|\\textstyle|\\limits|\\nolimits/g, ""], // directivas de composición
];

/**
 * Convierte `\sqrt[n]{ARG}` → `nthRoot(ARG,n)` y `\sqrt{ARG}` → `sqrt(ARG)`
 * respetando llaves balanceadas, de modo que el radicando ARG pueda contener
 * llaves anidadas (otra raíz, un `\log{…}` ya convertido, un exponente, etc.).
 * La versión anterior usaba regex planas `\{([^}]+)\}` que cortaban el radicando
 * en la primera `}` interna y producían paréntesis descuadrados (mathjs fallaba
 * con "Parenthesis ) expected"). Recursiva para raíces anidadas. Para índices
 * impares con radicando negativo nthRoot da la raíz real (∛-8 = -2).
 */
function convertirRaices(expr: string): string {
  let idx = expr.indexOf("\\sqrt");
  while (idx !== -1) {
    let i = idx + 5;                 // posición tras "\sqrt"
    let indice: string | null = null;
    if (expr[i] === "[") {           // índice n del radical: \sqrt[n]{…}
      const cierre = expr.indexOf("]", i);
      if (cierre === -1) break;
      indice = expr.slice(i + 1, cierre).trim();
      i = cierre + 1;
    }
    if (expr[i] !== "{") {           // \sqrt sin radicando en llaves: se omite
      idx = expr.indexOf("\\sqrt", i);
      continue;
    }
    const fin = encontrarLlaveCierre(expr, i);
    if (fin === -1) break;           // sin cierre: se deja igual
    const arg = convertirRaices(expr.slice(i + 1, fin)); // raíces anidadas
    const reemplazo =
      indice === null ? `sqrt(${arg})` : `nthRoot(${arg},${indice})`;
    expr = expr.slice(0, idx) + reemplazo + expr.slice(fin + 1);
    idx = expr.indexOf("\\sqrt", idx + reemplazo.length);
  }
  return expr;
}

/**
 * Convierte un PAR de delimitadores LaTeX a una llamada de función mathjs:
 * `\lfloor …\rfloor` → `floor(…)` y `\lceil …\rceil` → `ceil(…)`. Cada apertura
 * casa con SU cierre contando profundidad (los pares se anidan: ⌊x+⌊y⌋⌋), y el
 * interior se reprocesa con `convertirPisoTecho` para resolver pisos dentro de
 * techos y viceversa. Un delimitador sin pareja deja la expresión intacta (la
 * entrada ya era inválida; no se intenta adivinar).
 */
function convertirParDelimitado(
  expr: string,
  abre: string,
  cierra: string,
  fn: string,
): string {
  let idx = expr.indexOf(abre);
  while (idx !== -1) {
    let profundidad = 0;
    let j = idx;
    let fin = -1;
    while (j < expr.length) {
      if (expr.startsWith(abre, j)) { profundidad++; j += abre.length; continue; }
      if (expr.startsWith(cierra, j)) {
        profundidad--;
        if (profundidad === 0) { fin = j; break; }
        j += cierra.length;
        continue;
      }
      j++;
    }
    if (fin === -1) break; // sin cierre: se deja igual
    const arg = convertirPisoTecho(expr.slice(idx + abre.length, fin));
    const reemplazo = `${fn}(${arg})`;
    expr = expr.slice(0, idx) + reemplazo + expr.slice(fin + cierra.length);
    idx = expr.indexOf(abre, idx + reemplazo.length);
  }
  return expr;
}

/**
 * Piso y techo LaTeX → funciones mathjs (`floor`/`ceil`, que mathjs evalúa
 * nativas). Debe correr DESPUÉS de eliminar `\left`/`\right` (así
 * `\left\lfloor …\right\rfloor` ya llegó como `\lfloor …\rfloor`) y ANTES del
 * barrido de comandos residuales (que degradaría `\lfloor` a un identificador
 * `lfloor` sin sentido).
 */
function convertirPisoTecho(expr: string): string {
  expr = convertirParDelimitado(expr, "\\lfloor", "\\rfloor", "floor");
  expr = convertirParDelimitado(expr, "\\lceil", "\\rceil", "ceil");
  return expr;
}

/** Último carácter no-espacio de `s`, o "" si no hay ninguno. */
function ultimoNoEspacio(s: string): string {
  for (let i = s.length - 1; i >= 0; i--) if (s[i] !== " ") return s[i];
  return "";
}

const FUNCION_AL_FINAL = /(\\?)([A-Za-z]+)\s*(?:[_^]\s*(?:\{[^{}]*\}|\([^()]*\)|[A-Za-z0-9])\s*)*$/;

function terminaEnNombreDeFuncion(expr: string): boolean {
  const m = FUNCION_AL_FINAL.exec(expr);
  if (!m) return false;
  const nombre = m[1] ? m[2] : partirEnAtomos(m[2]).pop() ?? "";
  return nombre !== "gamma" && (nombre === "ln" || esNombreFuncion(nombre) || esNombreFuncion(nombre.replace(/^arc/, "a")));
}

/**
 * Convierte barras de valor absoluto `|…|` a `abs(…)`. Las barras son ambiguas
 * (la misma `|` abre y cierra), así que NO se usan regex: se recorre la cadena
 * llevando una pila de `abs(` abiertos. Una `|` CIERRA cuando hay uno abierto y
 * el carácter significativo previo termina un operando (letra, dígito, `)`, `]`,
 * `}`, `.`); en cualquier otro caso ABRE. Tras el nombre de una función abre siempre y
 * se envuelve como su argumento: `\ln|x|` → `\ln(abs(x))`. Esto resuelve casos con paréntesis,
 * fracciones internas e incluso anidados como `||x|-1|` → `abs(abs(x)-1)`.
 *
 * Debe ejecutarse DESPUÉS de eliminar `\left`/`\right` (así `\left|…\right|` ya
 * llegó como `|…|`) y ANTES de convertir fracciones (el cierre se apoya en la
 * `}` de `\frac{…}{…}`). Si las barras quedan desbalanceadas la entrada es
 * ambigua y se devuelve sin tocar para no corromperla.
 */
function convertirValorAbsoluto(expr: string): string {
  if (!expr.includes("|")) return expr;
  const totalBarras = (expr.match(/\|/g) || []).length;
  if (totalBarras % 2 !== 0) return expr;

  let out = "";
  const pila: string[] = [];
  for (let i = 0; i < expr.length; i++) {
    const c = expr[i];
    if (c !== "|") { out += c; continue; }
    if (terminaEnNombreDeFuncion(out)) { pila.push("))"); out += "(abs("; continue; }
    const prev = ultimoNoEspacio(out);
    const cierraOperando = prev !== "" && /[A-Za-z0-9.)\]}]/.test(prev);
    if (pila.length > 0 && cierraOperando) out += pila.pop();
    else { pila.push(")"); out += /[A-Za-z]$/.test(out) ? " abs(" : "abs("; }
  }
  return pila.length === 0 ? out : expr;
}

/**
 * Normaliza las seis trigonométricas inversas a los nombres internos que MathJS
 * (o los wrappers de FUNCIONES_INVERSAS_EXTRA) entienden:
 *   arcsin / sin⁻¹ / sin^{-1} → asin   (idem cos, tan, csc, sec, cot)
 * Cubre la forma `arc…`, el superíndice Unicode `⁻¹` y el `^{-1}`/`^-1` de LaTeX.
 * Debe correr ANTES de normalizarTrigonometria (radianes) y del barrido de
 * comandos LaTeX residuales, que convierte `\arcsin`→`arcsin`→`asin`.
 */
function normalizarFuncionesInversas(expr: string): string {
  const t = "sin|cos|tan|csc|sec|cot";
  expr = expr.replace(new RegExp(`(${t})\\s*⁻¹`, "g"), "a$1");
  // `-1` en cualquier grafía de exponente: `^{-1}`, `^-1`, `^(-1)` (esta última la produce
  // convertirSuperindices al pasar el `⁻¹` de `sin⁻¹` a ASCII antes de llegar aquí).
  expr = expr.replace(noTras(/[A-Za-z_]/, new RegExp(`(${t})\\s*\\^(?:\\{\\s*-\\s*1\\s*\\}|\\(\\s*-\\s*1\\s*\\)|-1(?![\\d.]))`, "g")), "a$1 ");
  expr = expr.replace(new RegExp(`\\barc(${t})\\b`, "g"), "a$1");
  // Argumento en llaves LaTeX: `\arctan{x}` ya quedó como `\atan{x}`; aquí su
  // `{…}` pasa a `(…)`. Las trig DIRECTAS tienen su propia regla más abajo, pero
  // las inversas no entran en ese patrón, así que sin esto MathJS veía `atan{x}`
  // y fallaba ("Unexpected operator {"). Usa llaves balanceadas para no cortar un
  // `\frac` interno; convertirFracciones lo resuelve después.
  for (const fn of ["asin", "acos", "atan", "acsc", "asec", "acot"]) {
    let desde = 0;
    let idx: number;
    while ((idx = expr.indexOf(fn + "{", desde)) !== -1) {
      const prev = idx > 0 ? expr[idx - 1] : "";
      if (/[A-Za-z0-9]/.test(prev)) { desde = idx + fn.length; continue; } // sufijo de otro id
      const inicioLlave = idx + fn.length;
      const fin = encontrarLlaveCierre(expr, inicioLlave);
      if (fin === -1) break; // sin cierre: se deja igual
      expr =
        expr.slice(0, inicioLlave) + "(" + expr.slice(inicioLlave + 1, fin) +
        ")" + expr.slice(fin + 1);
      desde = fin + 1;
    }
  }
  return expr;
}

// Nombres de función a los que aplica `func^n(arg)` → `(func(arg))^n`. Longest-first
// para casar `sinh` antes que `sin`, `cosh` antes que `cos`, etc.
const FUNCIONES_POTENCIA = [
  "asinh", "acosh", "atanh", "asech", "acsch", "acoth",
  "asin", "acos", "atan", "asec", "acsc", "acot",
  "sinh", "cosh", "tanh", "coth", "sech", "csch",
  "sin", "cos", "tan", "sec", "csc", "cot", "log", "ln", "exp",
];

/**
 * Intenta casar `\?func ^ exp (arg)` empezando en `expr[i]`. Devuelve las partes y el
 * índice tras el `)` del argumento, o null. El argumento DEBE ir agrupado en `(…)`
 * (las trig exigen agrupación clara), así se distingue `tan^n(x)` de `tan(x^n)`.
 */
function casarPotenciaFuncion(
  expr: string, i: number
): { func: string; exp: string; arg: string; fin: number } | null {
  const backslash = expr[i] === "\\";
  // Sin backslash: no empezar DENTRO de un identificador (evita casar el `tan` de `atan`).
  if (!backslash && i > 0 && /[A-Za-z0-9_]/.test(expr[i - 1])) return null;
  const j = backslash ? i + 1 : i;
  const func = FUNCIONES_POTENCIA.find(
    (n) => expr.startsWith(n, j) && !/[A-Za-z0-9_]/.test(expr[j + n.length] ?? "")
  );
  if (!func) return null;
  let k = j + func.length;
  while (expr[k] === " ") k++;
  if (expr[k] !== "^") return null;              // el `^` va ENTRE la función y el `(arg)`
  k++;
  while (expr[k] === " ") k++;
  // Exponente: `{…}` balanceado (se conserva; convertirExponentes lo pasa a `(…)`), o
  // un token suelto (número/símbolo, con signo opcional).
  let exp: string;
  if (expr[k] === "{") {
    const fin = encontrarLlaveCierre(expr, k);
    if (fin === -1) return null;
    exp = expr.slice(k, fin + 1);
    k = fin + 1;
  } else {
    const s = k;
    if (expr[k] === "+" || expr[k] === "-") k++;
    // `\sin^2x` es sin²(x): la letra que sigue a un exponente numérico ya es el argumento.
    k += (/^(?:\d+(?:\.\d+)?|[A-Za-z][A-Za-z0-9.]*)/.exec(expr.slice(k)) ?? [""])[0].length;
    if (k === s || /[+-]/.test(expr[k - 1])) return null;
    exp = expr.slice(s, k);
  }
  while (expr[k] === " ") k++;
  // Argumento AGRUPADO obligatorio (así se distingue `tan^n(x)` de `tan(x^n)`), en `(…)` o en
  // `{…}`: la agrupación con llaves es la que emite KaTeX/MathLive al escribir la potencia en el
  // editor (`\sin^{2}{\left(3\theta\right)}`). Sin la rama de llaves, el `{` frenaba el casado y
  // la expresión salía cruda (`sin^(2){(3*theta)}`) → basura que ni grafica ni pinta.
  if (expr[k] === "{") {
    const fin = encontrarLlaveCierre(expr, k);
    if (fin === -1) return null;
    return { func, exp, arg: expr.slice(k + 1, fin), fin: fin + 1 };
  }
  if (expr[k] === "(") {
    const fin = encontrarParentesisCierre(expr, k);
    if (fin === -1) return null;
    return { func, exp, arg: expr.slice(k + 1, fin), fin: fin + 1 };
  }
  // Argumento SIN agrupar: una LETRA suelta (`\sin^2 x`) o un comando griego (`\cos^2\theta`).
  // A diferencia de `tan^n(x)` vs `tan(x^n)`, aquí NO hay ambigüedad —el exponente ya quedó
  // fijado ANTES del argumento—, así que no se exige agrupación. La notación estándar
  // `\sin^2 x + \cos^2 x` (identidad pitagórica) dependía de esto: sin ella, el nombre quedaba
  // suelto (`sin^2 *x`) y `sin` se leía como variable libre. Una corrida `xy` es entera el
  // argumento, igual que en `\sin xy`.
  const griego = /^\\(theta|pi|tau|phi)\b/.exec(expr.slice(k));
  if (griego) return { func, exp, arg: griego[1], fin: k + griego[0].length };
  if (/[a-zA-Z]/.test(expr[k] ?? "") && !/[a-zA-Z0-9]/.test(expr[k + 1] ?? ""))
    return { func, exp, arg: expr[k], fin: k + 1 };
  const corrida = /^(?:\d+(?:\.\d+)?\s*)?[a-zA-Z]{2,3}(?![a-zA-Z0-9(])/.exec(expr.slice(k));
  if (corrida && /[\s}]/.test(expr[k - 1]) && !FUNCIONES_POTENCIA.some((f) => corrida[0].includes(f)) && !/pi|tau|phi/.test(corrida[0]))
    return { func, exp, arg: corrida[0], fin: k + corrida[0].length };
  // `\sin^2 2x`: un número pegado a esa misma letra, como en `\sin 2x`.
  const conNumero = /^(\d+(?:\.\d+)?)\s*(?:\\(theta|pi|tau|phi)\b|([a-zA-Z])(?![a-zA-Z0-9]))/.exec(expr.slice(k));
  if (conNumero && /[\s}]/.test(expr[k - 1])) return { func, exp, arg: `${conNumero[1]}*${conNumero[2] ?? conNumero[3]}`, fin: k + conNumero[0].length };
  // `\\sin^2 30`: solo el número.
  const suelto = /^\d+(?:\.\d+)?(?![\d.a-zA-Z\\({])/.exec(expr.slice(k));
  if (suelto && /[\s}]/.test(expr[k - 1])) return { func, exp, arg: suelto[0], fin: k + suelto[0].length };
  return null;
}

/**
 * Reescribe `func^n(arg)` (POTENCIA de una función) a `(func(arg))^n`, eliminando la
 * ambigüedad con `func(arg^n)` (función aplicada a una potencia):
 *   `\tan^{2}(x)` → `(tan(x))^{2}`  (AST: pow(tan(x), 2))
 *   `\tan(x^2)`   → intacto          (AST: tan(pow(x, 2)) — el `^` está DENTRO del `(…)`)
 * Debe correr DESPUÉS de normalizar las inversas (`\tan^{-1}` ya es `atan`, así el −1 no
 * se trata como potencia) y ANTES de convertirExponentes (que procesará el `^{n}` emitido).
 * El argumento se procesa recursivamente (potencias de función anidadas) y el backslash
 * de la función se descarta. Sin `(arg)` agrupado tras el exponente, no se reescribe.
 */
function convertirPotenciaFuncion(expr: string): string {
  let out = "";
  let i = 0;
  while (i < expr.length) {
    const m = casarPotenciaFuncion(expr, i);
    if (m) {
      const potencia = `(${m.func}(${convertirPotenciaFuncion(m.arg)}))^${m.exp}`;
      out += /^\s*\^/.test(expr.slice(m.fin)) ? `(${potencia})` : potencia;
      i = m.fin;
    } else {
      out += expr[i];
      i++;
    }
  }
  return out;
}

// Raíces Unicode → su índice: √ cuadrada (sqrt), ∛ cúbica y ∜ cuarta (nthRoot para
// obtener la raíz REAL con radicando negativo en índice impar y renderizar `\sqrt[n]{}`).
const RAICES_UNICODE: Record<string, number> = { "√": 2, "∛": 3, "∜": 4 };

/**
 * Raíces Unicode (`√`, `∛`, `∜`) → `sqrt(...)` / `nthRoot(...,n)`. Si sigue un paréntesis
 * (`√(x+1)`) el radicando ya está agrupado; SIN paréntesis, el radical cubre el FACTOR
 * siguiente y hay que ENVOLVERLO: un reemplazo textual `√`→`sqrt` deja `√x`→`sqrtx`, y el
 * producto implícito (que reconoce `sqrt` como átomo) lo parte en `sqrt*x` (raíz POR x, no
 * raíz DE x). El factor es un número (`√2`, `√2.5`), una corrida de letras —variable o
 * constante `√pi`— o ese factor con su potencia inmediata (`√x²`, `√x^{3}`), de modo que
 * el exponente quede DENTRO del radical (`sqrt(x^2)`=|x|, no `sqrt(x)^2`). Se ejecuta tras
 * `π→pi` (así `√π` ve la constante ya como letras) y antes de la conversión de
 * superíndices y del producto implícito (los paréntesis insertados los protegen).
 */
function convertirRaicesUnicode(expr: string): string {
  const grupo = (p: number, abre: string, cierra: string): number => {
    let nivel = 0;
    for (let j = p; j < expr.length; j++) {
      if (expr[j] === abre) nivel++;
      if (expr[j] === cierra && --nivel === 0) return j + 1;
    }
    return expr.length;
  };
  const factor = (desde: number): [string, number] => {
    let i = desde;
    while (i < expr.length && /\s/.test(expr[i])) i++;
    let signo = "";
    if (expr[i] === "-" || expr[i] === "+") { signo = expr[i++]; while (expr[i] === " ") i++; }
    const indice = RAICES_UNICODE[expr[i]];
    if (indice !== undefined) {
      const [arg, fin] = factor(i + 1);
      return [signo + (indice === 2 ? `sqrt(${arg})` : `nthRoot(${arg},${indice})`), fin];
    }
    const inicio = i;
    let cuerpo: string;
    if (expr[i] === "(") {
      i = grupo(i, "(", ")");
      cuerpo = "(" + convertirRaicesUnicode(expr.slice(inicio + 1, i - 1)) + ")";
    } else {
      const token = /^(?:\d+(?:\.\d+)?|[A-Za-z]+)/.exec(expr.slice(i));
      if (!token) return ["", i];
      i += token[0].length;
      cuerpo = token[0];
      if (esNombreFuncion(cuerpo) && expr[i] === "(") {
        const fin = grupo(i, "(", ")");
        cuerpo += "(" + convertirRaicesUnicode(expr.slice(i + 1, fin - 1)) + ")";
        i = fin;
      }
    }
    const expInicio = i;
    if (SUPERINDICES[expr[i]] !== undefined) {
      while (SUPERINDICES[expr[i]] !== undefined) i++;
    } else if (expr[i] === "^") {
      i++;
      if (expr[i] === "{") i = grupo(i, "{", "}");
      else if (expr[i] === "(") i = grupo(i, "(", ")");
      else { const e = /^[+-]?[A-Za-z0-9.]+/.exec(expr.slice(i)); if (e) i += e[0].length; }
    }
    return [signo + cuerpo + expr.slice(expInicio, i), i];
  };
  let out = "";
  for (let i = 0; i < expr.length;) {
    if (RAICES_UNICODE[expr[i]] === undefined) { out += expr[i++]; continue; }
    const [raiz, fin] = factor(i);
    out += raiz;
    i = Math.max(i + 1, fin);
  }
  return out;
}

// Superíndices Unicode → dígitos/signo ASCII para reconstruir el exponente `^(…)`.
const SUPERINDICES: Record<string, string> = {
  "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5",
  "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁻": "-", "⁺": "+",
};

/**
 * Superíndices Unicode → exponente ASCII: una corrida de `⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺` pasa a `^N`
 * (positivos, forma que ya usaban `²`→`^2` y `³`→`^3`) o `^(±N)` cuando lleva signo
 * (`x⁻¹`→`x^(-1)`, para que MathJS no tropiece con `^-1`). Cubre TODO el rango, no solo
 * ²/³: antes `x⁴`, `x⁵`, `x⁻¹`… quedaban sin convertir y MathJS fallaba. Corre antes de
 * las inversas trig, que consumen el `⁻¹` PEGADO a una trig (`sin⁻¹`) por su propia vía.
 */
function convertirSuperindices(expr: string): string {
  return expr.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+/g, (run) => {
    const ascii = [...run].map((c) => SUPERINDICES[c]).join("");
    return /^[0-9]+$/.test(ascii) ? `^${ascii}` : `^(${ascii})`;
  });
}

// Fracciones Unicode "vulgares" → su cociente entre paréntesis (`½`→`(1/2)`). Un número
// pegado delante las MULTIPLICA vía producto implícito (`3½`→`3*(1/2)`), no las mezcla.
const FRACCIONES_UNICODE: Record<string, string> = {
  "½": "(1/2)", "⅓": "(1/3)", "⅔": "(2/3)", "¼": "(1/4)", "¾": "(3/4)",
  "⅕": "(1/5)", "⅖": "(2/5)", "⅗": "(3/5)", "⅘": "(4/5)", "⅙": "(1/6)",
  "⅚": "(5/6)", "⅐": "(1/7)", "⅛": "(1/8)", "⅜": "(3/8)", "⅝": "(5/8)",
  "⅞": "(7/8)", "⅑": "(1/9)", "⅒": "(1/10)",
};

// ── Doble signo (± ∓) ────────────────────────────────────────────────────────
//
// `±` no es un valor: es una FAMILIA de dos expresiones (`y=±√(4−x²)` es la circunferencia
// entera, no media). Se representa con los centinelas unarios `pm(u)`/`mp(u)` —los mismos
// que ya emitía `solver/despejar.ts` para pintar `\pm` (algebra/latex.ts)—, ahora con las tres piezas que
// les faltaban para ser de verdad: se EVALÚAN (rama principal: pm(u)=+u, mp(u)=−u; ver
// algebra/constantes.ts) y el motor los EXPANDE en las dos ramas reales (motor/parsing/dobleSigno).
// Los signos de una misma expresión están CORRELACIONADOS (convención de LaTeX): en la
// rama +, todo `±` es + y todo `∓` es −; en la rama −, al revés. Por eso son dos ramas, no 2ⁿ.

/** ¿El carácter no-espacio anterior a `i` deja el `+`/`-` de `i` en posición UNARIA? */
function anteriorNoEspacio(expr: string, i: number): string {
  let j = i - 1;
  while (j >= 0 && expr[j] === " ") j--;
  return j >= 0 ? expr[j] : "";
}

/**
 * Fin del OPERANDO de un `±` que empieza en `desde`. El `±` de LaTeX tiene la precedencia
 * del `+`: afecta al término entero que le sigue (`±2x` = ±(2·x)), no solo al primer factor,
 * y termina en el siguiente `+`/`-` BINARIO de nivel 0 (`±x+1` = (±x)+1). Los paréntesis y
 * llaves se saltan como bloque, así que un `-` interior (`±√(4-x²)`) no corta.
 */
function finDeOperandoSigno(expr: string, desde: number): number {
  let i = desde;
  while (i < expr.length && expr[i] === " ") i++;
  const inicio = i;
  let prof = 0;
  for (; i < expr.length; i++) {
    const c = expr[i];
    if (c === "(" || c === "{" || c === "[") { prof++; continue; }
    if (c === ")" || c === "}" || c === "]") { if (prof === 0) break; prof--; continue; }
    if (prof > 0) continue;
    if (c === "," || c === "=" || c === "<" || c === ">") break;
    if ((c === "+" || c === "-") && i > inicio) {
      // Binario (corta el operando) solo si NO viene tras otro operador (`x^-1`, `2*-3`).
      const ant = anteriorNoEspacio(expr, i);
      if (!"+-*/^(,".includes(ant)) break;
    }
  }
  return i;
}

/** `\pm u` / `±u` → `pm(u)`, `\mp u` / `∓u` → `mp(u)`, con el operando delimitado por la
 *  precedencia del signo. Si el `±` sigue a un término (`1 \pm x`), se emite como SUMA del
 *  centinela (`1 + pm(x)`): es la forma que `algebra/latex.ts` vuelve a pintar como `1 \pm x`. */
function convertirDobleSigno(expr: string): string {
  const marca = /\\pm|\\mp|±|∓/;
  for (let m = marca.exec(expr); m; m = marca.exec(expr)) {
    const idx = m.index;
    const fn = m[0] === "\\pm" || m[0] === "±" ? "pm" : "mp";
    const fin = finDeOperandoSigno(expr, idx + m[0].length);
    const operando = expr.slice(idx + m[0].length, fin).trim() || "1"; // `±` suelto = ±1
    const ant = anteriorNoEspacio(expr, idx);
    const suma = ant !== "" && !"+-*/^(,=<>[{".includes(ant) ? "+" : "";
    expr = expr.slice(0, idx) + `${suma}${fn}(${operando})` + expr.slice(fin);
  }
  return expr;
}

/** Racionales literales: reducir ANTES de elegir raíz conserva signo y dominio.
 * Recorre grupos balanceados para admitir bases compuestas sin capturar productos. */
export function convertirPotenciasRacionales(expr: string, incluirParentesis = false): string {
  for (let i = expr.length - 1; i >= 0; i--) {
    if (expr[i] !== "^") continue;
    let abre = i + 1;
    while (/\s/.test(expr[abre] ?? "") && abre < expr.length) abre++;
    if (expr[abre] !== "{" && !(incluirParentesis && expr[abre] === "(")) continue;
    const fin = expr[abre] === "{" ? encontrarLlaveCierre(expr, abre) : encontrarParentesisCierre(expr, abre);
    if (fin < 0 || /^\s*\^/.test(expr.slice(fin + 1))) continue;
    const literal = (s: string): number | null => {
      s = s.trim();
      while (s[0] === "(" && encontrarParentesisCierre(s, 0) === s.length - 1) s = s.slice(1, -1).trim();
      return /^[+-]?\d+$/.test(s) && Number.isSafeInteger(Number(s)) ? Number(s) : null;
    };
    let contenido = expr.slice(abre + 1, fin).trim();
    while (contenido[0] === "(" && encontrarParentesisCierre(contenido, 0) === contenido.length - 1)
      contenido = contenido.slice(1, -1).trim();
    const partes = contenido.split("/");
    if (partes.length !== 2) continue;
    let m = literal(partes[0]), n = literal(partes[1]);
    if (m === null || n === null) continue;
    let inicio = i - 1;
    while (inicio >= 0 && /\s/.test(expr[inicio])) inicio--;
    if (expr[inicio] === ")") {
      let prof = 1;
      while (--inicio >= 0) {
        if (expr[inicio] === ")") prof++;
        if (expr[inicio] === "(" && --prof === 0) break;
      }
      if (inicio < 0) continue;
      const nombre = /[A-Za-z][A-Za-z0-9]*\s*$/.exec(expr.slice(0, inicio));
      if (nombre && esNombreFuncion(nombre[0].trim())) inicio = nombre.index;
    } else {
      const token = /(?:\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[A-Za-z_][A-Za-z_0-9]*)\s*$/.exec(expr.slice(0, i));
      if (!token) continue;
      inicio = token.index;
    }
    const base = expr.slice(inicio, i).trim();
    let reemplazo: string;
    if (n === 0) reemplazo = "NaN";
    else {
      if (n < 0) { m = -m; n = -n; }
      let a = Math.abs(m), b = n;
      while (b) { const resto = a % b; a = b; b = resto; }
      m /= a; n /= a;
      if (n === 1) reemplazo = `(${base})^(${m})`;
      else {
        const radicando = Math.abs(m) === 1 ? base : `${base}^${Math.abs(m)}`;
        const raiz = n === 2 ? `sqrt(${radicando})` : `nthRoot(${radicando},${n})`;
        reemplazo = m < 0 ? `(1/(${raiz}))` : raiz;
      }
    }
    // x(x+1)^r sigue siendo producto, no una nueva llamada xsqrt(...).
    const prefijo = expr.slice(0, inicio);
    const producto = /[A-Za-z0-9_).]$/.test(prefijo) ? "*" : "";
    expr = prefijo + producto + reemplazo + expr.slice(fin + 1);
    i = inicio;
  }
  return expr;
}

/** Reutiliza únicamente textos normalizados, con almacenamiento acotado. */
const entradasNormalizadas = new CacheAcotada<string>();

/** Convierte sintaxis LaTeX/Unicode a sintaxis que MathJS pueda evaluar. */
/**
 * `\cos\frac{x}{2}` es `cos(x/2)`: la fracción o la raíz que sigue a una función es su argumento entero,
 * y convertida a `(x)/(2)` el denominador quedaría fuera. Si es solo un número, las letras de detrás también
 * entran (`\sin\frac{\pi}{2}x`), igual que en `\sin 2x`.
 */
function agruparArgumentoCompuesto(expr: string): string {
  const funcion = /\\(?:(?:arc)?(?:sin|cos|tan|cot|sec|csc)h?|ln|log|exp)(?![A-Za-z])\s*(?:_\s*(?:\{[^{}]*\}|[A-Za-z0-9]))?\s*(?:\^\s*(?:\{[^{}]*\}|[A-Za-z0-9]))?\s*(?=\\(?:[dt]?frac|sqrt)(?![A-Za-z]))/g;
  const trasEspacios = (i: number): number => { while (/\s/.test(expr[i] ?? "")) i++; return i; };
  const token = (i: number): number => {
    i = trasEspacios(i);
    if (expr[i] === "{") return encontrarLlaveCierre(expr, i) + 1;
    return i + (/^\\[A-Za-z]+|^[A-Za-z0-9]/.exec(expr.slice(i))?.[0].length ?? -i);
  };
  let m: RegExpExecArray | null;
  while ((m = funcion.exec(expr)) !== null) {
    const desde = m.index + m[0].length, raiz = expr.startsWith("\\sqrt", desde);
    let fin = trasEspacios(desde + /^\\[a-z]+/.exec(expr.slice(desde))![0].length);
    if (raiz && expr[fin] === "[") fin = expr.indexOf("]", fin) + 1;
    fin = token(fin);
    if (fin > 0 && !raiz) fin = token(fin);
    if (fin <= 0) continue;
    if (!/[A-Za-z]/.test(expr.slice(desde, fin).replace(/\\(?:[dt]?frac|sqrt|pi)(?![A-Za-z])/g, "")))
      fin += /^(?:\s*(?:\\(?:theta|pi|tau|phi|alpha|beta|omega)(?![A-Za-z])|[A-Za-z](?![A-Za-z(])))*/.exec(expr.slice(fin))![0].length;
    expr = `${expr.slice(0, desde)}(${expr.slice(desde, fin)})${expr.slice(fin)}`;
    funcion.lastIndex = desde + 1;
  }
  return expr;
}

const LLAMADA_SUELTA = noTras(/[A-Za-z\\]/, /\\?((?:arc|a)?(?:sin|cos|tan|cot|sec|csc)h?|ln|log|exp)(?![A-Za-z0-9(])\s*(?:_\s*(?:\{[^{}]*\}|\d+|[A-Za-z]))?\s*(\^\s*(?:\{[^{}]*\}|[+-]?\d+(?:\.\d+)?|[A-Za-z]))?\s*(?=[-\dA-Za-zπθϑ\\])/g, "\\");
const GRIEGA_SUELTA = /^\s*(?:\\(?:theta|pi|tau|phi|alpha|beta|omega)(?![A-Za-z])|[πθϑ])/;
const NOMBRE_FUNCION = /(?:a|arc)?(?:sin|cos|tan|cot|sec|csc)h?|ln|log|exp|sqrt|cbrt|abs|sign|floor|ceil|pi|theta|tau|phi|lor|land/;

/**
 * `\sin 2xy`, `\cos \pi x`, `\sin^2 x^3`: lo que va detrás de la función sin paréntesis. Un número o π al
 * principio es coeficiente y no el argumento entero. Con la potencia ya puesta en el nombre, la de detrás es de la letra.
 */
function agruparArgumentoSuelto(expr: string): string {
  LLAMADA_SUELTA.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = LLAMADA_SUELTA.exec(expr)) !== null) {
    const desde = m.index + m[0].length, fin = finDelArgumentoSuelto(expr, desde, m[1], m[2] !== undefined);
    if (fin <= desde) continue;
    expr = `${expr.slice(0, desde)}(${expr.slice(desde, fin).trimEnd()})${expr.slice(fin)}`;
    LLAMADA_SUELTA.lastIndex = fin + 2;
  }
  return expr;
}

/** Dónde acaba el argumento, o `-1` si no hay nada que agrupar: `\sin x` y `\sin 30` ya se leen bien. */
function finDelArgumentoSuelto(expr: string, desde: number, funcion: string, conPotencia: boolean): number {
  const casa = (r: RegExp, i: number): string => r.exec(expr.slice(i))?.[0] ?? "";
  const potencia = (i: number): number => i + casa(/^\s*\^\s*(?:\{(?:[^{}]|\{[^{}]*\})*\}|\d+(?:\.\d+)?|[A-Za-z])/, i).length;
  let i = desde + casa(/^-\s*/, desde).length;
  const signo = i > desde, numero = casa(/^\d+(?:\.\d+)?/, i);
  i += numero.length;
  const pi = casa(/^\s*(?:\\pi(?![A-Za-z])|π)/, i);
  i += pi.length;
  if (numero || pi) {
    const espacio = casa(/^\s*(?:\\left\s*)?(?=\()/, i), abre = i + espacio.length;
    if (expr[abre] === "(" && (pi || !espacio && !/^l/.test(funcion))) return encontrarParentesisCierre(expr, abre) + 1;
  }
  let simbolos = 0, letras = 0, partida = false;
  for (;;) {
    const griega = casa(GRIEGA_SUELTA, i);
    if (griega) { i += griega.length; simbolos++; continue; }
    if (simbolos && !numero && !pi) break;
    const hueco = casa(/^\s*/, i), corrida = casa(/^[A-Za-z]+/, i + hueco.length);
    const nombre = NOMBRE_FUNCION.exec(corrida), hasta = i + hueco.length + corrida.length;
    let largo = nombre ? nombre.index : corrida.length;
    if (!nombre && corrida.endsWith("e") && casa(/^\s*\^/, hasta)) {
      if (!simbolos && corrida === "e") return potencia(hasta);
      largo--;
    }
    if (!largo || /\d/.test(expr[i + hueco.length + largo] ?? "")) break;
    i += hueco.length + largo;
    simbolos++;
    letras = Math.max(letras, largo);
    partida = largo < corrida.length;
    if (partida || casa(/^\s*\^/, i)) break;
  }
  if (conPotencia) return simbolos || pi ? potencia(i) : -1;
  return simbolos && (signo || numero || pi || partida || letras > 1) ? i : -1;
}

const RADIANES = String.raw`(?:\\[,;:! ]|~|\s)*\\(?:mathrm|text|textrm|operatorname)\s*\{\s*rad\s*\}`;
const NUMERO_EN_RADIANES = new RegExp(String.raw`(${CIFRAS}|\\[dt]?frac\s*\{\s*\d+\s*\}\s*\{\s*\d+\s*\})${RADIANES}`, "g");
const SOLO_RADIANES = new RegExp(RADIANES, "g");
/** `\sin 1` es un grado; multiplicado por 1, el número deja de ir suelto y queda en radianes. */
const leerRadianes = (tex: string): string => tex.includes("rad") ? tex.replace(NUMERO_EN_RADIANES, "($1*1)").replace(SOLO_RADIANES, "*1") : tex;
export const sinUnidadAngular = (tex: string): string => tex.replace(SOLO_RADIANES, "");

export function normalizarEntrada(raw: string): string {
  const anterior = entradasNormalizadas.obtener(raw);
  if (anterior !== undefined) return anterior;
  const normalizada = normalizarSinCache(raw);
  entradasNormalizadas.guardar(raw, normalizada);
  return normalizada;
}

/** TeX ignora el espacio entre un comando y su grupo: `\sqrt [3] {x}` es `\sqrt[3]{x}`. */
const juntarGrupos = (tex: string): string => tex.replace(/(\\[A-Za-z]+) +(?=[{[])/g, "$1").replace(/(\\sqrt\[[^[\]]*\]) +(?=\{)/g, "$1");

function normalizarSinCache(raw: string): string {
  if (/\b0[xob][0-9a-f]+\b/i.test(raw)) return "NaN";
  let expr = leerRadianes(juntarGrupos(raw.replace(/\s/g, " ")).replace(noTras(/[\d.]/, /(\d+)\.(?![\d.])/g), "$1"));
  // `arsinh` (ISO) y `arcsinh` son la misma función, que el motor llama `asinh`.
  expr = expr.replace(/\\arc?((?:sin|cos|tan|cot|sec|csc)h)(?![a-zA-Z])/g, "\\operatorname{a$1}").replace(noTras(/[a-zA-Z\\]/, /arc?((?:sin|cos|tan|cot|sec|csc)h)(?![a-zA-Z])/g), "a$1");

  // `x2^y` es `x·2^y`, aunque `x2` solo sea un símbolo: como nombre, `x2` no vale nada en ningún punto y el plano salía vacío.
  expr = expr.replace(noTras(/[A-Za-z0-9_\\]/, /([xyt])(?=\d+\s*\^\s*\{?\s*[xyt])/g), "$1*");
  // `\cos2x` es `\cos 2x`, y `\sqrt12` es `\sqrt{1}2`: TeX toma una sola cifra. Sin esto quedaba un nombre, `cos2x`.
  expr = expr.replace(/\\sqrt(\d)/g, "\\sqrt{$1}").replace(/\\(?:arc)?(?:sin|cos|tan|cot|sec|csc|sinh|cosh|tanh|coth|ln)(?=\d)/g, "$& ");
  expr = agruparArgumentoSuelto(agruparArgumentoCompuesto(expr));

  // — Unicode y operadores simbólicos —
  expr = expr.replace(/π/g, "pi");
  // θ Unicode → \theta: la polar compila contra la variable `theta` (parametrizacionMathjs);
  // sin esta traducción, `r=sin(3θ)` dejaba una `θ` libre → NaN en todo θ → plano vacío.
  expr = expr.replace(/[θϑ](?=([A-Za-z])?)/g, (_, letra?: string) => letra ? "\\theta " : "\\theta");
  // τ y φ son las otras dos constantes con nombre que mathjs conoce (`tau` = 2π, `phi` = razón
  // áurea). Sin esta línea quedaban como símbolos LIBRES: `τ` no valía 6,283 sino NaN, y el
  // plano salía vacío en silencio —el mismo fallo que ya tenían π y θ antes de traducirse—.
  expr = expr.replace(/τ/g, "tau");
  expr = expr.replace(/[φϕ]/g, "phi");
  expr = convertirRaicesUnicode(expr); // √x/∛x/∜x → sqrt/nthRoot(...) (envuelve el factor)
  expr = expr.replace(/[·×]/g, "*");
  expr = expr.replace(/÷/g, "/");
  // Fracciones vulgares (½, ⅓, ¼…) antes de los superíndices (no comparten glifos).
  expr = expr.replace(/[½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅐⅛⅜⅝⅞⅑⅒]/g, (c) => FRACCIONES_UNICODE[c]);
  // Superíndices Unicode → `^N` / `^(±N)`: cubre TODO el rango (`x⁴`, `x⁻¹`…). Las raíces ya
  // consumieron el superíndice PEGADO a su radicando.
  expr = convertirSuperindices(expr);
  expr = expr.replace(/∞/g, "Infinity");
  // Piso y techo Unicode → sus comandos LaTeX (convertirPisoTecho los resuelve
  // en bloque, con el mismo emparejamiento anidado que la forma \lfloor…\rfloor).
  expr = expr.replace(/⌊/g, "\\lfloor ").replace(/⌋/g, "\\rfloor ");
  expr = expr.replace(/⌈/g, "\\lceil ").replace(/⌉/g, "\\rceil ");

  // — Símbolos con equivalente directo (\times, \div, \infty, menos tipográfico…) y
  //   envoltorios tipográficos (\operatorname{sech}, \mathrm{e}, \text{…}) —
  //   Antes del barrido residual de comandos, que si no los degrada a sopa de letras.
  // `\infty` y los envoltorios se sustituyen por su contenido en estos dos pasos: pegados a una letra
  // se fundirían con ella (`x\infty` → `xInfinity`, `a\operatorname{sin}` → `asin`). Se separan antes;
  // el resto de comandos pegados lo resuelve la regla de más abajo, una vez quitados \left/\right.
  expr = expr.replace(/([A-Za-z])\\(?=(?:infty|operatorname|mathrm|mathbf|mathit|mathsf|boldsymbol)(?![a-zA-Z]))/g, "$1 \\");
  for (const [re, a] of SIMBOLOS_DIRECTOS) expr = expr.replace(re, a);
  expr = quitarEnvoltoriosTipograficos(expr);

  // Los corchetes/llaves ESCALABLES son agrupación, no la alternativa histórica [a/b].
  // Antes de ±, para que su operando agrupado se lea entero. Acepta también \bigl…\bigr.
  expr = expr.replace(/\\(?:left|[bB]ig(?:g)?l?)\s*(?:\[|\\\{)/g, "(")
    .replace(/\\(?:right|[bB]ig(?:g)?r?)\s*(?:\]|\\\})/g, ")")
    .replace(/\\[bB]ig(?:g)?[lr]?\b/g, "");

  // — Doble signo ± ∓ → centinelas pm(u)/mp(u) (dos ramas; ver convertirDobleSigno) —
  //   Aquí, con la expresión aún en LaTeX: los grupos `{}`/`()` siguen balanceados y el
  //   operando del signo (`\pm\frac{1}{2}`, `\pm\sqrt{4-x^2}`) se delimita entero.
  expr = convertirDobleSigno(expr);

  // — Delimitadores LaTeX —
  expr = expr.replace(/\\left/g, "");
  expr = expr.replace(/\\right/g, "");

  // Un comando LaTeX empieza siempre un token nuevo. Pegado a una letra, el paso que lo convierta
  // lo fundiría con ella: `a\sin(x)` saldría `asin(x)`, que es otra función (el arcoseno),
  // `x\ln(x)` dejaría un `xlogNat` que nada reconoce y `\pi\sin(x)` un `pisin(x)`. Tras una
  // cifra no hace falta (`2sin(x)` ya se lee como producto). Va después de resolver los
  // delimitadores: separar `x\left(t\right)` convertiría la componente `x(t)` en un producto.
  expr = expr.replace(/([A-Za-z])\\(?=[a-zA-Z])/g, "$1 \\");

  // — Piso y techo: \lfloor…\rfloor → floor(…), \lceil…\rceil → ceil(…) —
  //   (tras quitar \left/\right; antes del barrido residual de comandos)
  expr = convertirPisoTecho(expr);

  // — Valor absoluto |…| → abs(…) (tras quitar \left/\right, antes de \frac) —
  expr = convertirValorAbsoluto(expr);

  // — Trigonométricas inversas (arcsin / sin⁻¹ / sin^{-1} → asin, …) —
  expr = normalizarFuncionesInversas(expr);

  // — Potencia de función `func^n(arg)` → `(func(arg))^n` (tras las inversas, para no
  //   tomar el −1 como potencia; antes de convertirExponentes, que procesa el `^{n}`) —
  expr = convertirPotenciaFuncion(expr);

  // — Fracciones LaTeX (antes de otros reemplazos) —
  expr = expr.replace(
    /\(\s*\{\\frac\{([^}]+)\}\{([^}]+)\}\s*\}\s*\)/g,
    "(($1)/($2))"
  );
  expr = expr.replace(/\(\s*\{([^{}]+)\}\s*\)/g, "($1)");
  expr = convertirFracciones(expr);

  expr = convertirPotenciasRacionales(expr);

  // Exponente VACÍO `x^{}` (superíndice a medio escribir): KaTeX lo pinta como la
  // base sola, pero `convertirExponentes` lo dejaría en `x^()` y MathJS falla. Se borra
  // ANTES de convertir (así `e^{x^{}}` → `e^{x}` → `e^(x)`, no `e^(x^())`).
  expr = expr.replace(/\^\{\s*\}/g, "");

  // — Exponentes con llaves (incluye anidados como x^{3^{\pi}}) —
  expr = convertirExponentes(expr);

  // — Logaritmos y logaritmo natural —
  expr = convertirLogaritmosConBase(expr);
  // Llaves balanceadas: el argumento puede contener otro comando con llaves
  // (`\ln{\sqrt{…}}`); una regex `[^{}]+` se cortaría en la primera `}` interna.
  //
  // EL LOGARITMO NATURAL VIAJA CON NOMBRE PROPIO (`logNat`) hasta el final del pipeline.
  // mathjs llama `log` al natural, así que antes `ln(2)` y `log(2)` se normalizaban los dos
  // a `log(2)` y quedaban INDISTINGUIBLES: no era solo que el panel pintara `\ln 2` para
  // ambos, es que `log(100)` VALÍA 4,605 en vez de 2, y la curva dibujada era la del
  // logaritmo equivocado. Con el natural aparte, el `log` del usuario queda libre para
  // significar lo que significa fuera de un lenguaje de programación: base 10.
  expr = reemplazarComandoLlaves(expr, "ln", (a) => `logNat(${a})`);
  expr = reemplazarComandoLlaves(expr, "log", (a) => `log10(${a})`);
  expr = expr.replace(/\\ln\s*\(([^()]+)\)/g, "logNat($1)");
  // `ln` SIN backslash, como palabra completa para no tocar identificadores que contengan
  // esas letras. Va después de las reglas de `\ln`, que ya las han convertido.
  expr = expr.replace(/\bln\b/g, "logNat");

  // — Funciones trigonométricas con argumento LaTeX —
  const TRIG_PATRON = "sin|cos|tan|sec|csc|cot";
  expr = expr.replace(
    new RegExp(`\\\\(${TRIG_PATRON})\\s*\\{\\\\frac\\{([^}]+)\\}\\{([^}]+)\\}\\}`, "g"),
    "$1(($2)/($3))"
  );
  expr = expr.replace(
    new RegExp(`\\\\(${TRIG_PATRON})\\s*\\\\frac\\{([^}]+)\\}\\{([^}]+)\\}`, "g"),
    "$1(($2)/($3))"
  );
  // Argumento en llaves, CON o SIN barra (`\sin{x}`, y el informal `tan{x}` que MathJS no
  // acepta). Llaves BALANCEADAS, que es lo que la regex plana `\{([^{}]+)\}` no podía dar:
  // ese argumento suele traer llaves dentro —otra trigonométrica, una raíz, un exponente— y
  // ahí no casaba nada. `\cos{\tan{\sin{x}}}` y `\sin{\sqrt{x}}` no se dibujaban.
  //
  // Y no se arreglaba pasando la regla dos veces. `convertirRaices` corre DESPUÉS de este
  // punto, así que cuando llegamos aquí `\sin{\sqrt{x}}` sigue teniendo las llaves de la raíz
  // puestas y ninguna pasada plana las salva; hay que contar niveles. El logaritmo tuvo este
  // mismo problema y se resolvió igual (`reemplazarComandoLlaves`, `\ln{\sqrt{…}}`), pero la
  // familia trigonométrica se quedó fuera de aquel cambio.
  //
  // La lista incluye las HIPERBÓLICAS, que nunca estuvieron en esta regla: `\sinh{x}` salía
  // `sinh{x}` y no compilaba, igual que las otras. Van aquí y NO en `FUNCIONES_TRIG` porque
  // esa lista es la de la conversión a radianes, y el argumento de un seno hiperbólico no es
  // un ángulo: `\sinh{30}` es 30, no 30°. Ninguna se pisa con su versión sin `h` —lo que se
  // busca es `sin{` literal, y en `sinh{` entre el nombre y la llave está la `h`—.
  const FUNCIONES_LLAVES = [...TRIG_PATRON.split("|"), "sinh", "cosh", "tanh", "sech", "csch", "coth"];
  for (const fn of FUNCIONES_LLAVES)
    expr = reemplazarFuncionLlaves(expr, fn, (a) => `${fn}(${a})`);
  // Solo si tras el número NO viene un símbolo (`\cos 5t`, `\sin 3\theta`): ahí el número
  // es el COEFICIENTE del argumento, no el argumento entero — lo resuelve la regla general
  // de argumento sin agrupar (abajo), que toma la corrida completa (`cos(5t)`). Sin el
  // lookahead, esta regla arrancaba el número solo (`cos(5)*t`) y encima lo pasaba a grados.
  expr = expr.replace(
    new RegExp(`\\\\(${TRIG_PATRON})\\s+([+-]?${CIFRAS})(?![0-9.a-zA-Z\\\\])`, "g"),
    "$1($2)"
  );

  // — Función con argumento SIN agrupar (`\ln x`, `\cos x`, `\arctan x`, `\log_2 x`) —
  //   Notación estándar de las matemáticas escritas. Sin paréntesis ni llaves, el nombre
  //   quedaría como un identificador suelto y el producto implícito lo multiplicaría por su
  //   argumento (`\ln x` → `log*x`, NaN en todo x → plano vacío). El nombre puede llevar aún su backslash (`\log x`, que
  //   el barrido residual limpia después) o no (`atan x`: las inversas ya lo quitaron).
  //   Los nombres LARGOS van primero en la alternancia: si no, `sin` se comería `sinh`.
  expr = expr.replace(/\\log_([a-zA-Z0-9.]+)\s+([a-zA-Z][a-zA-Z0-9]*|\d+(\.\d+)?)/g, "log($2,$1)");
  const FUNCIONES_ARG_SUELTO =
    "asinh|acosh|atanh|asech|acsch|acoth|arcsin|arccos|arctan|arcsec|arccsc|arccot|" +
    "sinh|cosh|tanh|sech|csch|coth|asin|acos|atan|asec|acsc|acot|" +
    "logNat|sin|cos|tan|sec|csc|cot|log|ln|exp|abs|sqrt|cbrt";
  //   El argumento puede llevar COEFICIENTE numérico (`\cos 5t`, `\cos 2x`, `\sin 3\theta`,
  //   `\sin 2\pi x`): número seguido de una corrida de símbolos —letra SUELTA (no corrida
  //   `xy`, que seguiría siendo producto de número) o comando griego de la lista blanca
  //   (no cualquier `\cmd`: `\cdot` aún no se ha convertido y un nombre de función NO es
  //   parte del argumento)—. Sin esta alternativa, el número se capturaba solo y
  //   `normalizarTrigonometria` lo pasaba a grados: `\cos 5t` → `cos(5·π/180)·t`.
  const SIMBOLO_ARG = `(?:\\\\(?:theta|pi|tau|phi)\\b|[a-zA-Z](?![a-zA-Z0-9]))`;
  expr = expr.replace(
    new RegExp(
      `\\\\?\\b(${FUNCIONES_ARG_SUELTO})\\s+` +
        `(\\d+(?:\\.\\d+)?(?:\\s*${SIMBOLO_ARG})+|[a-zA-Z][a-zA-Z0-9]*|\\d+(?:\\.\\d+)?)`,
      "g"
    ),
    "$1($2)"
  );
  //   Función seguida DIRECTAMENTE de un comando griego, sin espacio ni paréntesis:
  //   `\sin\theta`, `\ln\pi`, `\sqrt\pi` y —caso clave— la polar `r=\sin\theta`. La regla
  //   anterior exige `\s+` y un argumento que empiece por letra/dígito; un `\theta` pegado no
  //   casa, así que el nombre quedaba suelto y el producto implícito lo multiplicaba por el
  //   símbolo (`sin*theta`, NaN → nada se dibuja). Se restringe a los griegos de la lista
  //   blanca (los mismos que reconoce el resto del pipeline como átomo).
  expr = expr.replace(
    new RegExp(`\\\\?\\b(${FUNCIONES_ARG_SUELTO})\\s*\\\\(theta|pi|tau|phi)\\b`, "g"),
    "$1($2)"
  );

  // — Miscelánea LaTeX —
  // Raíces \sqrt[n]{…} → nthRoot(…,n) y \sqrt{…} → sqrt(…), con llaves
  // balanceadas para que el radicando pueda contener `\log{…}`, otra raíz, un
  // exponente, etc. (ver convertirRaices). Se hace tras convertir ln/log/trig
  // para que esos comandos del radicando ya estén en sintaxis mathjs.
  expr = convertirRaices(expr);
  // Llaves tipográficas residuales: `{(a+b)}^{2}` y `x^{2}{y}^{2}`.
  // Tras consumir comandos/exponentes/raíces solo son agrupación algebraica.
  // No convertir restricciones, conjuntos ni grupos sin cerrar.
  {
    let anterior: string;
    do {
      anterior = expr;
      expr = expr.replace(/\{([^{}]*)\}/g, (grupo, cuerpo: string) =>
        /[=<>:,;]/.test(cuerpo) ? grupo : `(${cuerpo})`);
    } while (expr !== anterior);
  }
  expr = expr.replace(/\\cdot/g, "*");
  expr = expr.replace(/\\([a-zA-Z]+)/g, "$1"); // comandos LaTeX residuales

  // — Radianes para literales numéricos en trig —
  expr = normalizarTrigonometria(expr);

  // — Base del logaritmo, ya al final —
  // Aquí han desembocado TODAS las grafías: `log(u)` escrito a pelo, `\log{u}` (que ya salió
  // como `log10`), `\log(u)` y `\log u`, que llegan como `log(u)` por el barrido de comandos
  // residuales y por la regla de argumento sin agrupar. Traducir aquí, y no antes, es lo que
  // hace que las cuatro acaben significando lo mismo.
  // Los cuatro nombres convergen en la MISMA forma, `log(u, base)`. El natural va el último
  // para que su `log(u, e)` no lo vuelva a mirar la conversión del `log` sin base.
  expr = logConBaseExplicita(expr, "log", "10");
  expr = logConBaseExplicita(expr, "log10", "10");
  expr = logConBaseExplicita(expr, "log2", "2");
  expr = logConBaseExplicita(expr, "logNat", "e");

  // Los símbolos y directivas borrados dejan espacios sueltos en los bordes (`\displaystyle
  // y=x^2` → ` y=x^2`); un espacio inicial hacía que la ecuación NO se reconociera como
  // `y=…` y cayera a implícita. El interior sí se respeta (mathjs lo ignora).
  return expr.trim();
}

// ── Comandos LaTeX que el pipeline NO entiende ───────────────────────────────
//
// El barrido residual (`\\cmd` → `cmd`) es un COMODÍN: convierte cualquier comando
// desconocido en un identificador que el producto implícito parte letra a letra
// (`\alpha` → `a*l*p*h*a`). El resultado es una expresión sintácticamente válida, de
// símbolos libres, que evalúa NaN en todo x: el bloque no protesta, simplemente no
// dibuja nada —y en _derivate llega a DERIVAR esa basura y mostrar una derivada
// plausible y falsa—. Detectarlos permite al host mostrar la etiqueta formal ("Símbolo
// no soportado") en vez de un plano vacío en silencio.
//
// La lista blanca es de comandos que el pipeline SÍ resuelve (aquí, en dividirEcuaciones
// o en extraerIntegral). Es una lista blanca —no negra— a propósito: lo que no se
// reconoce debe DECIRSE, no adivinarse; un comando nuevo que se soporte se añade aquí.
const COMANDOS_SOPORTADOS = new Set([
  "frac", "dfrac", "tfrac", "sqrt", "left", "right", "cdot", "times", "div", "ast", "star",
  "big", "Big", "bigg", "Bigg", "bigl", "bigr", "Bigl", "Bigr", "biggl", "biggr", "Biggl", "Biggr",
  "bullet", "pm", "mp", "infty", "degree", "deg", "quad", "qquad", "displaystyle", "textstyle",
  "limits", "nolimits", "operatorname", "mathrm", "mathbf", "mathit", "mathsf", "boldsymbol",
  "text", "textrm", "textit", "mbox", "label",
  "lvert", "rvert", "vert", "mid", "lfloor", "rfloor", "lceil", "rceil",
  "sin", "cos", "tan", "sec", "csc", "cot", "sinh", "cosh", "tanh", "sech", "csch", "coth",
  "arcsin", "arccos", "arctan", "arcsec", "arccsc", "arccot",
  // `phi` va con las otras constantes con nombre: el pipeline lo resuelve (`\phi` → `phi`,
  // la razón áurea de mathjs) desde que se tradujeron τ y φ, pero se quedó fuera de esta
  // lista, así que un bloque escrito `\phi` se velaba como "Símbolo no soportado" mientras
  // el mismo símbolo en Unicode (`φ`) dibujaba sin problema. La lista es la que decide, y
  // decía que no de algo que sí.
  "ln", "log", "exp", "abs", "max", "min", "pi", "tau", "theta", "phi", "e",
  "begin", "end", "cases", "aligned", "array", "int", "to",
]);

// Comparadores escritos SIN comando: `≤`, `<`, `>`… Se vetan por la misma razón que `\le`, que
// ya estaba vetado por no figurar en la lista blanca: una comparación suelta es una REGIÓN y este
// plugin no las dibuja. Sin esto la misma frase se comportaba de dos maneras según cómo se
// teclease —`y \le x` se velaba y `y ≤ x` salía en blanco sin decir nada—, y el silencio es la
// peor de las dos. Dentro de `{…}` el comparador SÍ está soportado: la restricción de dominio se
// retira antes de llegar aquí (ver restriccionDominio.ts), así que un intervalo válido no pasa
// por este barrido.
//
// La flecha `->` de _vector queda fuera a propósito: ahí el `>` no compara nada, es la punta
// de `A->B`. Se neutraliza antes de buscar, igual que el `\\`. Y SOLO esa: `<-` no es sintaxis de
// ningún bloque (_vector lee `->`, `→` y `\to`), así que eximirla dejaría pasar `y<-x`, que es
// `y < -x` escrito sin espacios y por tanto una región como cualquier otra.
const COMPARADOR_SUELTO = /<=|>=|!=|==|≤|≥|≠|<|>/g;

// Símbolos matemáticos UNICODE que el pipeline no sabe traducir. Es el mismo punto ciego que
// tenían los comparadores y se arregla igual: `\nabla` ya se vetaba por no estar en la lista
// blanca, pero `∇` —la misma idea escrita con el teclado— se colaba, porque este barrido solo
// miraba comandos con barra invertida. El resultado no era un velo sino algo peor: la expresión
// seguía por el pipeline de lo evaluable y salía deformada. `∇f(x,y)` se tipografiaba
// `∇f * (x,y)`, con un producto que nadie escribió.
//
// La lista se midió, no se supuso: cada símbolo se probó en contexto binario, prefijo y sufijo, y
// aquí solo están los que fallan en TODOS. Por eso NO figuran `·`, `×`, `÷` ni `°`, que sí se
// traducen (`2·3` → `2*3`, `30°` → `30*(pi/180)`), ni `√`, `∞`, `±` ni las letras griegas.
//
// La flecha `→` queda fuera por lo mismo que `->`: es la de `A→B` en _vector, donde no compara
// ni transforma nada. Se neutraliza antes de buscar, igual que su gemela de dos caracteres.
const SIMBOLO_UNICODE_NO_SOPORTADO = /[∇∂∫∮∑∏∈∉⊂⊃∪∩∀∃∅⋅≈≡∝∠⊥∥′″↦…]/gu;

/**
 * Comandos LaTeX de `raw` que el pipeline no sabe traducir (sin repetir, con su `\`), más los
 * comparadores sueltos. Vacío = todo lo escrito es traducible. Lo usa el host para clasificar el
 * bloque.
 */
export function comandosNoSoportados(raw: string, contexto: "expresion" | "integral" = "expresion"): string[] {
  // El `\\` de LaTeX es un SALTO DE LÍNEA, no un comando: en `\begin{cases}y=x\\y=2\end…`
  // su segunda barra se leería como el comando `\y` (y velaría todo _system). Se neutraliza
  // antes de buscar comandos (dividirEcuaciones ya lo trató como separador).
  const vistos = new Set<string>();
  for (const m of raw.replace(/\\\\/g, " ").matchAll(/\\([a-zA-Z]+)/g))
    if (!COMANDOS_SOPORTADOS.has(m[1])) vistos.add(`\\${m[1]}`);
  // Las dos flechas de _vector (`->` y `→`) se neutralizan a la vez: son la misma idea escrita
  // de dos maneras, y eximir solo a una dejaría que la otra velara el bloque.
  const sinFlechas = raw.replace(/->|→/g, " ");
  for (const m of sinFlechas.matchAll(COMPARADOR_SUELTO)) vistos.add(m[0]);
  for (const m of sinFlechas.matchAll(SIMBOLO_UNICODE_NO_SOPORTADO)) vistos.add(m[0]);
  for (const m of raw.matchAll(/[αβγδεζηικλμνξορσςυχωΓΔΘΛΞΠΣΥΦΨΩ]/gu)) vistos.add(m[0]);
  if (contexto !== "integral" && /\\int\b/.test(raw)) vistos.add("\\int");
  if (/\\to\b/.test(raw)) vistos.add("\\to");
  for (const m of raw.matchAll(/\b0[xob][0-9a-f]+\b/gi)) vistos.add(m[0]);
  // Las funciones matriciales/complejas no pertenecen al contrato escalar real.
  for (const m of raw.matchAll(/\b(re|im|conj|arg|norm|mean|sum|prod|det|inv|dot|cross)\s*\(/g)) vistos.add(m[1]);
  return [...vistos];
}

/** ¿La expresión NORMALIZADA contiene la variable `y` suelta? El lookaround descarta la
 *  `y` interior de identificadores (`hypot`); tras normalizar, las variables ya quedan
 *  separadas por `*`, así que una `y` sin letras/dígitos pegados es la variable. Decide
 *  si una expresión suelta puede ser y=f(x) (no) o va como implícita expr=0 (sí). */
export function contieneYLibre(exprNorm: string): boolean {
  return noTras(/[a-zA-Z0-9_]/, /y(?![a-zA-Z0-9_])/).test(exprNorm);
}
