// Parámetros declarados antes de la fórmula (PURO)
//
// La segunda mitad del issue #1, y la sintaxis de Desmos: se declaran valores en sus propias
// líneas y la fórmula los usa por su nombre.
//
//   A = 1
//   \alpha = 1
//   \phi = 0
//   B = 2
//   f(x) = A\sin(\alpha x + \phi) + B
//
// ── Por qué se separan ANTES de repartir ecuaciones ───────────────────────────────────────
// Porque una línea `A = 1` no es una curva ni es basura: es un tercer tipo de cosa, y el reparto
// de líneas solo conoce los dos primeros. Sin este paso, `A = 1` se clasifica como la IMPLÍCITA
// `A − 1 = 0` y, fuera de _system, se convierte en LA curva del bloque —la fórmula de debajo
// ni se mira—. Es el mismo orden que ya sigue la restricción de dominio: lo que no es la ecuación
// se aparta antes de que nadie intente leerla como tal (ver restriccionDominio.ts).
//
// ── Qué es una declaración, exactamente ───────────────────────────────────────────────────
// `nombre = constante`, y nada más. El lado derecho tiene que evaluarse con ÁMBITO VACÍO
// (`evaluarConstante`), lo cual decide dos cosas de una vez:
//
//   · `B = 2A` NO es una declaración. Un parámetro que depende de otro pide un grafo de
//     dependencias, y esa es la misma decisión que ya se tomó en _vector con `w = u+v`: se
//     escribe, no se resuelve. Al no serlo, la línea sigue su camino de siempre.
//   · `y = 2` NO es una declaración: `y` es una COORDENADA, y esa línea es la recta horizontal
//     de toda la vida. Igual `x`, y el `r`/`t`/`theta` de las polares y paramétricas.
//
// ── Un nombre declarado TAPA a la constante que se llame igual ────────────────────────────
// El issue declara `\phi = 0` como fase, y `phi` es a la vez la razón áurea de mathjs. Gana lo
// declarado: quien escribe `\phi = 0` en la línea de arriba no está pidiendo 1,618. La regla es
// general y no una lista de excepciones —cualquier nombre que se declare tapa lo que hubiera—,
// pero conviene saber que también alcanza a `e` si a alguien se le ocurre declararla, y entonces
// `e^x` de ese bloque deja de ser la exponencial. Renombrar el parámetro es la salida.
//
// ── Qué NO decide este módulo ─────────────────────────────────────────────────────────────
// El recorrido de los deslizadores, ni cuándo se retraza, ni dónde vive el mando. Aquí solo se
// leen las declaraciones y se sabe sustituirlas; todo lo demás es del host.

import { normalizarEntrada } from "../../algebra/parser";
import { evaluarConstante } from "../../algebra/evaluador";
import { partirEnAtomos, insertarProductoImplicito } from "./productoImplicito";
import { leerFormaDeclaracion } from "./formaDeclaracion";
export { esDeclaracion } from "./formaDeclaracion";

/** Un parámetro declarado, con lo que hace falta para pintarlo y para sustituirlo. */
export interface Parametro {
  /** El nombre YA NORMALIZADO (`A`, `alpha`, `phi`): es como lo nombra el motor. */
  readonly nombre: string;
  /**
   * El nombre TAL COMO SE ESCRIBIÓ (`A`, `\alpha`). Es lo que hay que buscar en la fórmula para
   * sustituirlo, y lo que el mando enseña: un deslizador rotulado `alpha` junto a una fórmula que
   * dice `\alpha` no se reconoce como el mismo.
   */
  readonly escrito: string;
  /** El valor declarado, que es donde arranca el deslizador. */
  readonly valor: number;
  /** Constante escrita; se conserva hasta que el usuario mueve el mando. */
  readonly expresion?: string;
}

export interface EntradaParametrizada {
  /** Los parámetros, en el orden en que se declararon. */
  readonly parametros: readonly Parametro[];
  /** El source SIN las líneas de declaración: lo que se reparte en ecuaciones. */
  readonly source: string;
}

/**
 * Lee una línea como declaración de parámetro, o devuelve `null`.
 *
 * El `[^=]` del lado derecho no es cosmética: descarta de entrada cualquier línea con un segundo
 * `=` (`x = y = 2`), que no es una declaración de nada.
 */
function leerDeclaracion(linea: string, coordenadas: ReadonlySet<string> | undefined): Parametro | null {
  const forma = leerFormaDeclaracion(linea, coordenadas);
  if (!forma) return null;
  const valor = evaluarConstante(forma.derecha);
  return valor === null
    ? null
    : { nombre: forma.nombre, escrito: forma.escrito, valor, expresion: insertarProductoImplicito(normalizarEntrada(forma.derecha.trim())) };
}

/**
 * Parte un source en «los parámetros» y «lo que se grafica».
 *
 * Una línea que no sea declaración vuelve intacta y en su sitio, así que un bloque sin parámetros
 * atraviesa esta función sin enterarse. Si el mismo nombre se declara dos veces gana la ÚLTIMA,
 * que es como se lee un cuaderno de arriba abajo.
 */
export function separarParametros(source: string, coordenadas: ReadonlySet<string> | undefined = undefined): EntradaParametrizada {
  const lineas = source.split(/\r?\n/);
  const porNombre = new Map<string, Parametro>();
  const resto: string[] = [];

  for (const linea of lineas) {
    const p = leerDeclaracion(linea, coordenadas);
    if (p) porNombre.set(p.nombre, p);
    else resto.push(linea);
  }
  return { parametros: [...porNombre.values()], source: resto.join("\n") };
}

/** El recorrido del mando de un parámetro: por dónde se mueve y con qué finura. */
export interface Recorrido {
  readonly min: number;
  readonly max: number;
  /** Salto de una flecha del teclado, y la rejilla a la que se redondea el arrastre. */
  readonly paso: number;
  /** Salto de Shift+flecha. */
  readonly pasoGrande: number;
  /** Decimales con los que se ESCRIBE el valor, deducidos del paso. */
  readonly decimales: number;
}

/**
 * El recorrido de un parámetro a partir de su valor declarado. **No hay sintaxis para
 * declararlo**, y eso es deliberado: el issue no la pidió, y una sintaxis de rango es una
 * decisión que conviene tomar viendo cómo se usa esto, no antes.
 *
 * `−10..10` por defecto, que es lo que hace Desmos y cubre casi todo lo que uno teclea. Si el
 * valor declarado se sale de ahí, el recorrido crece hasta contenerlo: un mando que arranca
 * pegado a su tope no sirve de nada, y peor aún sería recortar en silencio el valor que el autor
 * escribió.
 *
 * El paso sale del tamaño del recorrido y no de un número fijo: mil posiciones dan una finura
 * cómoda al arrastrar sea cual sea la escala, y en el caso corriente (`R = 10`) cae en `0,01`,
 * que es lo que uno espera teclear.
 */
export function recorridoDe(valor: number): Recorrido {
  const r = Math.max(10, Math.ceil(Math.abs(valor)));
  const paso = r / 1000;
  // r/1000 puede necesitar tres decimales (11 → 0.011), aunque su
  // orden de magnitud sugiera dos. No redondear un paso válido a otro.
  const decimales = Number.isInteger(paso) ? 0 : r % 100 === 0 ? 1 : r % 10 === 0 ? 2 : 3;
  return {
    min: -r, max: r, paso, pasoGrande: r / 10,
    decimales,
  };
}

/**
 * El patrón de un nombre escrito CON BARRA (`\alpha`). Un comando está delimitado por su propia
 * barra, así que basta con no dejar que case un prefijo de otro más largo (`\alpha` dentro de
 * `\alphaxyz`, que no existe, pero también `\pi` dentro de `\pity`).
 */
function patronDeComando(escrito: string): RegExp {
  return new RegExp(`${escrito.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&")}(?![a-zA-Z])`, "g");
}

/**
 * Literales científicos e identificadores, con la barra que los preceda si la hay.
 *
 * Se mira la barra para poder SALTARSE los comandos: dentro de `\tan` no hay ninguna variable
 * que sustituir, y un parámetro llamado `t` o `a` no debe tocar esas letras.
 */
const TOKENS_PARAMETROS = /(?:\d+(?:\.\d*)?|\.\d+)[eE][+-]?\d+|(\\?)([a-zA-Z][a-zA-Z0-9]*)/g;

/**
 * Sustituye cada parámetro por su valor ACTUAL, en el texto de la fórmula.
 *
 * **Por qué se sustituye en vez de pasar un ámbito.** El compilador nativo admite dos variables
 * como mucho; con los parámetros en el ámbito, una `f(x)` con dos de ellos tendría tres y caería
 * al camino de mathjs, que es entre 2,3 y 18 veces más lento — y justo en el caso que más veces
 * se recompila, porque cada movimiento del deslizador rehace la función. Sustituyendo, el motor
 * sigue viendo una función de una variable y conserva la ruta rápida. Recompilar cuesta
 * microsegundos al lado del retrazado.
 *
 * El valor va **entre paréntesis** por dos razones que se ven enseguida al quitarlos: un valor
 * negativo (`A = -2`) rompería `x^A`, y el producto implícito de `A\sin x` necesita que lo que
 * sustituye sea un factor y no dos.
 *
 * **Dónde está la dificultad.** Sin declaración, `Ax` es el producto `A·x` y `Ab` es `A·b`:
 * el producto implícito parte las letras en átomos. Los nombres declarados se añaden como
 * átomos completos, dando prioridad al más largo. Un parámetro `A` debe sustituirse en `Ax` —la
 * forma más natural de escribirlo— pero **no** dentro de `tan`, `alpha` o `Pi`, que son átomos
 * enteros. Preguntar «¿va seguido de una letra?» respondía mal a las dos cosas a la vez; quien
 * sabe la respuesta es `partirEnAtomos`, y por eso se le pregunta a él.
 *
 * Dos pasadas, y en este orden:
 *   1. los nombres CON BARRA (`\alpha`), que son comandos y están delimitados por su barra;
 *   2. los demás, partiendo cada secuencia de letras en átomos y sustituyendo los que sean un
 *      parámetro. Las secuencias precedidas de barra se saltan enteras: son comandos.
 */
export function sustituirParametros(
  expr: string,
  parametros: readonly Parametro[],
  valores?: ReadonlyMap<string, number>,
): string {
  return reemplazarParametros(expr, parametros, (p) => {
    const v = valores?.get(p.nombre) ?? p.valor;
    return `(${v === p.valor && p.expresion ? p.expresion : v})`;
  });
}

/** Nombres temporales para transformar el panel sin partir parámetros compuestos. */
export function renombrarParametros(
  expr: string,
  parametros: readonly Parametro[],
  nombres: ReadonlyMap<string, string>,
): string {
  return reemplazarParametros(expr, parametros, p => nombres.has(p.nombre)
    ? `(${nombres.get(p.nombre)})` : p.escrito);
}

/**
 * Los diferenciales que ESCRIBE el autor y que ningún parámetro `d` debe tocar: el que cierra una
 * integral (`\,dx`, `\; dx`, `\! dx` o un espacio, al final de la línea) y el operador
 * `\frac{d}{dx}` / `\frac{d^{2}}{dx^{2}}` / `\frac{dy}{dx}`. Cada uno se cambia por un marcador
 * (`marcar`) que `reemplazarParametros` devuelve intacto.
 *
 * Solo el diferencial de CIERRE de una integral: dentro del integrando `d x` sigue siendo el
 * producto `d·x`, que es lo que el autor escribe cuando declara `d`.
 */
function protegerDiferenciales(s: string, marcar: (texto: string) => string): string {
  const potencia = String.raw`(?:\^(?:\{[^{}]*\}|\w))?`;
  // La variable del diferencial: una letra o un comando (`\theta`, `\varphi`).
  const variable = String.raw`(?:\\[a-zA-Z]+|[a-zA-Z])`;
  // El propio `d`, tal cual o en redonda (`\mathrm{d}`), que se escribe igual con o sin parámetro.
  const redonda = String.raw`\\(?:mathrm|operatorname|textrm|text|mathup)\{d\}`;
  const letraD = String.raw`(?:${redonda}|d)`;
  s = s.replace(
    new RegExp(String.raw`\\[dt]?frac\{${letraD}${potencia}(?:${variable})?${potencia}\}\{${letraD}${variable}${potencia}\}`, "g"),
    marcar,
  );
  if (!/\\int(?![a-zA-Z])/.test(s)) return s;
  const cierre = String.raw`(?:\\!)?[ \t]*${variable}[ \t]*$`;
  // `\mathrm{d}x` no necesita un espacio delante: el comando ya separa.
  s = s.replace(new RegExp(String.raw`${redonda}(?=${cierre})`, "gm"), marcar);
  return s.replace(new RegExp(String.raw`(\\[,;:!]|\\ |\s)(d)(?=${cierre})`, "gm"),
    (_, antes: string, d: string) => antes + marcar(d));
}

function reemplazarParametros(
  expr: string,
  parametros: readonly Parametro[],
  reemplazo: (p: Parametro) => string,
): string {
  if (parametros.length === 0) return expr;
  // Sustitución simultánea: un literal insertado no puede ser reinterpretado
  // como otro parámetro (A=pi, pi=3 debe conservar el pi declarado en A).
  let prefijo = "\uE000";
  while (expr.includes(prefijo)) prefijo += "\uE000";
  const literales: string[] = [];
  const valorDe = (p: Parametro): string => {
    const literal = reemplazo(p);
    return `${prefijo}${literales.push(literal) - 1}\uE001`;
  };
  const restaurar = (s: string) => s.replace(new RegExp(`${prefijo}(\\d+)\uE001`, "g"), (_, i: string) => literales[Number(i)]);

  // 1. Los comandos, de más largo a más corto para que `\pi` no entre dentro de `\pixel`.
  const comandos = parametros
    .filter((p) => p.escrito.startsWith("\\"))
    .sort((a, b) => b.escrito.length - a.escrito.length);
  let s = expr;
  for (const p of comandos) s = s.replace(patronDeComando(p.escrito), valorDe(p));

  // 2. Los nombres desnudos, átomo a átomo.
  const desnudos = new Map(
    parametros.filter((p) => !p.escrito.startsWith("\\")).map((p) => [p.escrito, p] as const)
  );
  if (desnudos.size === 0) return restaurar(s);
  // Un parámetro llamado `d` no es el diferencial: `\int … \,dx` no es `… · d · x`.
  if (desnudos.has("d")) s = protegerDiferenciales(s, (t) => `${prefijo}${literales.push(t) - 1}`);
  const nombres = [...desnudos.keys()];
  return restaurar(s.replace(TOKENS_PARAMETROS, (todo, barra: string | undefined, run: string | undefined) => {
    if (barra || run === undefined) return todo; // comando o literal científico
    const piezas = partirEnAtomos(run, nombres);
    // Un identificador indexado no declarado (A12) no equivale a A·1·2.
    // Los nombres completos declarados y las funciones atan2/pm2 sí son átomos.
    if (piezas.some(a => /^\d/.test(a))) return todo;
    return piezas
      .map((a) => { const p = desnudos.get(a); return p ? valorDe(p) : a; })
      .join("");
  }));
}
