/** Los dos pares de delimitadores con los que se escribe un par ordenado. */
const DELIMITADORES: ReadonlyArray<readonly [string, string]> = [["(", ")"], ["[", "]"]];

/**
 * Divide `(a, b)` en sus dos componentes, o `null` si el texto no es un par ordenado.
 *
 * La coma se busca a NIVEL 0 y contando profundidad, no con una expresión regular: `(f(1,2), 3)`
 * tiene tres comas y solo una de ellas separa las componentes del par. Y el delimitador de
 * apertura tiene que envolver TODO el texto, para que `(1,2)+(3,4)` —que empieza y acaba como
 * haría falta— no se cuele como si fuera un par.
 */
export function separarPar(texto: string): readonly [string, string] | null {
  // `\left(`/`\right)` es tipografía, no estructura: se retira antes de mirar los delimitadores
  // para que un par copiado de una fórmula LaTeX se lea igual que uno escrito a mano.
  const s = texto.replace(/\\left|\\right/g, "").trim();
  const par = DELIMITADORES.find(([a, b]) => s.startsWith(a) && s.endsWith(b));
  if (!par || s.length < 4) return null;

  let prof = 0;
  let coma = -1;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "(" || c === "[" || c === "{") prof++;
    else if (c === ")" || c === "]" || c === "}") {
      // El delimitador inicial se cerró antes del final: no envuelve todo el texto.
      if (--prof === 0 && i < s.length - 1) return null;
    } else if (c === "," && prof === 1) {
      if (coma !== -1) return null;      // tres componentes o más: no es un par del plano
      coma = i;
    }
  }
  if (coma === -1) return null;
  const x = s.slice(1, coma).trim();
  const y = s.slice(coma + 1, -1).trim();
  return x && y ? [x, y] : null;
}
