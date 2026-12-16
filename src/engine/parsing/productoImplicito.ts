// Multiplicación implícita (3xy → 3*x*y, x(x+1) → x*(x+1))
//
// Inserta el `*` que el usuario omite, como en Desmos:
//   3xy → 3*x*y     xy → x*y      2sin(x) → 2*sin(x)     x(x+1) → x*(x+1)
//   (x+1)(x-1) → (x+1)*(x-1)      xsin(x) → x*sin(x)     2theta → 2*theta
// SIN romper:
//   • nombres de FUNCIÓN: `sin`, `cos`, `sqrt`, `log`, `nthRoot`… se reconocen como
//     átomos (no se parten letra a letra) → "si aparece sin, no es variable".
//   • CONSTANTES de varias letras: `pi`, `theta`, `tau`, `phi` (y `e`).
//   • NOTACIÓN CIENTÍFICA: `2e5`, `1.5e-3` (la `e` exponencial no es variable).
//
// Se aplica a la expresión YA normalizada (tras `normalizarEntrada`): el LaTeX ya se
// convirtió, las funciones están en forma mathjs y las constantes son `pi`/`e`, así
// que el análisis es puramente algebraico.

// Funciones reconocidas (forma mathjs, tras normalizar). Si una secuencia de letras
// coincide con una de estas, se preserva como un solo átomo (no se multiplica dentro).
const FUNCIONES = new Set([
  "sin", "cos", "tan", "sec", "csc", "cot",
  "asin", "acos", "atan", "acsc", "asec", "acot", "atan2",
  "sinh", "cosh", "tanh", "asinh", "acosh", "atanh",
  "sech", "csch", "coth", // hiperbólicas recíprocas: mathjs las tiene, faltaban como átomo
  "asech", "acsch", "acoth", "square", "cube", "erf",

  "log", "log10", "log2", "ln", "exp", "expm1",
  "sqrt", "cbrt", "nthRoot", "pow", "hypot", "potenciaReal",
  "abs", "sign", "floor", "ceil", "round", "fix",
  "gamma", "factorial", "min", "max", "mod", "gcd", "lcm",
  // Centinelas del DOBLE SIGNO (`y = pm(sqrt(16-x²))` = ±√…), que emiten tanto el despeje
  // par (solver/despejar.ts) como el `\pm`/`\mp` escrito por el usuario (algebra/parser.ts). Son átomos
  // (si no, se partirían en `p*m`), se evalúan en su rama principal (algebra/constantes.ts) y el
  // motor los expande en las DOS ramas (motor/parsing/dobleSigno.ts). `toTex` los pinta
  // `\pm` / `\mp` (algebra/latex.ts).
  // `pm2`/`mp2` son el SEGUNDO eje de signo (dos ± independientes → cuatro curvas).
  "pm", "mp", "pm2", "mp2",
  // Centinela de FAMILIA PERIÓDICA (`y = atan(g) + fam(k, pi)` = arctan(g)+kπ, k∈ℤ),
  // que emite el despeje por inversión trig (solver/despejeInverso.ts). Átomo (si no, se
  // partiría en `f*a*m`); NO se evalúa ni se expande para graficar (el despeje es
  // presentación: lo graficado es siempre la ecuación original). `toTex` lo pinta
  // `k\pi`/`2k\pi` y añade la coletilla `, k∈ℤ` (algebra/latex.ts). `famN` es su hermano de
  // dominio NATURAL (k∈ℕ): mismo render `k\pi`, pero la coletilla es `, k∈ℕ` —lo emite
  // el despeje de `T(u)=0` cuando u>0 obliga a kπ>0 (`sin(1/(x²+y²))=0`, solver/despejar.ts).
  "fam", "famN",
  // Centinela de CONDICIÓN DE DOMINIO (`y = dom((x-27)², x-27)` = (x−27)² donde x−27≥0), que
  // emite el despeje de las inversas de rango restringido (√ par, |·|). Átomo (si no, `d*o*m`);
  // se evalúa a NaN fuera del dominio (algebra/constantes.ts) y `toTex` lo pinta como el cuerpo más la
  // coletilla `, R≥0` (algebra/latex.ts). Lo graficado es siempre la original: el despeje es presentación.
  "dom",
]);
// Constantes/variables de varias letras que NO deben partirse.
//
// Las LETRAS GRIEGAS están aquí porque un nombre griego es un nombre, no un producto: sin ellas
// `alpha` se parte en `a*l*p*h*a` —cinco variables libres— y el panel lo pinta `al{p}h{a}`, que
// es lo que se veía al declarar un parámetro `\alpha` (issue #1). `pi`, `theta`, `tau` y `phi` ya
// estaban; el resto entra por el mismo motivo.
//
// Están TODAS, incluidas las cortas (`xi`, `mu`, `nu`, `chi`, `eta`, `rho`, `psi`), que son las
// únicas capaces de aparecer dentro de una expresión escrita sin intención griega. La razón de
// que entren igual es que ninguna de esas lecturas dibujaba nada: partidas letra a letra, todas
// contienen una variable LIBRE o la unidad imaginaria —`xi` es `x·i`, `eta` es `e·t·a`, `rho` es
// `r·h·o`— y una expresión con una variable libre ya valía NaN. Convertirlas en un símbolo suelto
// cambia lo que se PINTA, no lo que se dibuja. Verificado además contra el banco de huellas.
//
// El orden de `ATOMOS` (longitud descendente) es lo que impide que las cortas se coman a las
// largas: `eta` no muerde dentro de `theta`, `beta` ni `zeta` porque las de cinco y cuatro se
// prueban antes.
//
// Ser átomo NO es ser soportado: `\alpha` sigue fuera de `COMANDOS_SOPORTADOS`, así que escribirla
// sin declararla sigue velando el bloque. Lo que cambia es que, DECLARADA, se puede pintar.
const GRIEGAS = [
  "alpha", "beta", "gamma", "delta", "epsilon", "varepsilon", "zeta", "eta", "iota", "kappa",
  "lambda", "mu", "nu", "xi", "omicron", "rho", "varrho", "sigma", "varsigma", "upsilon",
  "varphi", "vartheta", "chi", "psi", "omega",
  "Gamma", "Delta", "Theta", "Lambda", "Xi", "Pi", "Sigma", "Upsilon", "Phi", "Psi", "Omega",
];
const CONSTANTES = new Set([
  "pi", "theta", "tau", "phi", "Infinity", "NaN", ...GRIEGAS,
]);

const ATOMOS = [...FUNCIONES, ...CONSTANTES].sort((a, b) => b.length - a.length);

export const esNombreFuncion = (nombre: string): boolean => FUNCIONES.has(nombre);

const esDigito = (c: string): boolean => c >= "0" && c <= "9";
const esLetra = (c: string): boolean => /[a-zA-Z_]/.test(c);
const esLetraODigito = (c: string): boolean => /[a-zA-Z0-9_]/.test(c);

/**
 * Parte una secuencia de letras en sus piezas: átomos conocidos y variables de una letra.
 *
 * Se exporta porque hay un segundo interesado con la MISMA pregunta: la sustitución de
 * parámetros (`parametros.ts`) necesita saber si la `A` de `Ax` es un factor suelto —y hay que
 * sustituirla— o parte de un nombre como `tan` o `alpha` —y no—. Copiar el criterio allí daría
 * dos respuestas para una sola pregunta, y se desincronizarían en cuanto la tabla creciera.
 */
export function partirEnAtomos(run: string, nombresDeclarados: readonly string[] = []): string[] {
  const atomos = nombresDeclarados.length
    ? [...new Set([...ATOMOS, ...nombresDeclarados])].sort((a, b) => b.length - a.length)
    : ATOMOS;
  const piezas: string[] = [];
  let j = 0;
  while (j < run.length) {
    let atomo: string | null = null;
    for (const a of atomos) {
      if (run.startsWith(a, j)) { atomo = a; break; } // ATOMOS está por longitud desc
    }
    if (atomo) { piezas.push(atomo); j += atomo.length; }
    else { piezas.push(run[j]); j++; }
  }
  return piezas;
}

/** Parte una secuencia de letras en producto de átomos conocidos + variables de 1 letra. */
function expandir(run: string): string {
  // Un identificador indexado nunca equivale al producto de sus caracteres.
  if (/[0-9_]/.test(run) && !FUNCIONES.has(run)) return run;
  return partirEnAtomos(run).join("*");
}

/** El sufijo de función conocida MÁS LARGO de `run` (p.ej. "xsin" → "sin"), o "". */
function sufijoFuncion(run: string): string {
  for (const f of ATOMOS) {
    if (FUNCIONES.has(f) && run.endsWith(f)) return f;
  }
  return "";
}

export function insertarProductoImplicito(expr: string): string {
  let out = "";
  let finOperador = 0;
  const prev = (): string => {
    for (let k = out.length - 1; k >= finOperador; k--) if (!/\s/.test(out[k])) return out[k];
    return "";
  };
  // ¿Lo último emitido fue un NOMBRE DE FUNCIÓN? El `(` que sigue es su llamada, no un
  // producto. Hace falta como HECHO aparte porque `prev()` mira el último CARÁCTER, que es
  // un mal proxy del token: en una función acabada en dígito (`atan2(`, `pm2(`) veía el `2`,
  // lo tomaba por número y emitía `atan2*(y, x)` —una llamada rota, con el nombre convertido
  // en variable—. Afectaba a toda función con dígito en el nombre, no a un caso concreto.
  let ultimaFueFuncion: boolean = false;

  let i = 0;
  while (i < expr.length) {
    const c = expr[i];
    const trasFuncion: boolean = ultimaFueFuncion;
    ultimaFueFuncion = false;

    // Notación científica: una `e`/`E` precedida de dígito o '.' y seguida de dígito
    // (o signo + dígito) es el exponente de un número, NO una variable. Se copia tal cual.
    if (c === "e" || c === "E") {
      const p = prev();
      const sig = expr[i + 1] ?? "";
      const sig2 = expr[i + 2] ?? "";
      const cientifica =
        (esDigito(p) || p === ".") &&
        (esDigito(sig) || ((sig === "+" || sig === "-") && esDigito(sig2)));
      if (cientifica) { out += c; i++; continue; }
    }

    if (esLetra(c)) {
      let j = i;
      while (j < expr.length && esLetraODigito(expr[j])) j++;
      const run = expr.slice(i, j);
      // `mod` entre operandos es un operador, no una función multiplicada.
      // No convertir a `%`: mathjs también lo interpreta como porcentaje ante
      // un signo. Al inicio, `mod(a,b)` sigue siendo una llamada normal.
      if (run === "mod" && /[A-Za-z0-9_).!]/.test(prev())) {
        out += " mod ";
        finOperador = out.length;
        i = j;
        continue;
      }
      // `*` implícito si lo anterior cierra un operando (número, ')', '.' o el final de
      // otra variable/identificador, p.ej. "x cos(y)" → "x*cos(y)").
      const p = prev();
      if (esDigito(p) || p === ")" || p === "." || esLetra(p)) out += "*";
      // ¿seguido de '(' (saltando espacios)? → llamada a función o variable·paréntesis.
      let k = j;
      while (k < expr.length && /\s/.test(expr[k])) k++;
      const seguidoParen = expr[k] === "(";
      if (seguidoParen) {
        if (FUNCIONES.has(run)) {
          out += run;                          // función directa: sin(, sqrt(, …
          ultimaFueFuncion = true;
        } else {
          const fs = sufijoFuncion(run);
          if (fs && /^[a-zA-Z]+$/.test(run.slice(0, run.length - fs.length))) {
            const pref = run.slice(0, run.length - fs.length);
            out += (pref ? expandir(pref) + "*" : "") + fs; // xsin( → x*sin(
            ultimaFueFuncion = true;
          } else {
            // No es función conocida: trátalo como variables que multiplican el paréntesis.
            out += expandir(run) + "*";          // x( → x*( ,  xy( → x*y*(
          }
        }
      } else {
        out += expandir(run);                    // xy → x*y , 2theta-run → theta
      }
      i = j;
      continue;
    }

    if (c === "(") {
      const p = prev();
      // `trasFuncion`: el paréntesis abre los ARGUMENTOS de la función recién emitida.
      if (!trasFuncion && (esDigito(p) || p === ")" || p === ".")) out += "*"; // 3( , )( , x)( …
      out += c; i++; continue;
    }

    // Los espacios no son un token: `sin (x)` sigue siendo una llamada, así que el hecho
    // "lo último fue una función" los atraviesa.
    if (/\s/.test(c)) ultimaFueFuncion = trasFuncion;
    out += c; i++;
  }
  return out;
}
