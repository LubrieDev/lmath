/**
 * Un NOMBRE es una letra seguida de letras o dígitos, con un subíndice opcional (`v_1`, `v_{12}`)
 * y las primas que hagan falta (`u'`, `A''`). Es deliberadamente estrecho: todo lo que no encaje
 * cae a línea libre, que se pinta igual de bien y no obliga a inventar reglas para cada caso.
 */
export const NOMBRE_VECTOR = /^[A-Za-z][A-Za-z0-9]*(?:_(?:\{[A-Za-z0-9+-]*\}|[A-Za-z0-9]))?'*$/;

/**
 * La decoración de flecha alrededor de un nombre (`\vec{v}`, `\overrightarrow{AB}`), retirada.
 *
 * Se retira en vez de rechazarse porque quien la escribe está diciendo exactamente lo que el
 * bloque ya deduce: que eso es un vector. Es la misma convergencia que hace `leerExtremos` con
 * `AB` / `A->B` / `\vec{AB}` —una sola idea, varias formas de teclearla—, y evita el peor
 * resultado posible: que escribir la notación CORRECTA a mano sea justo lo que apague el bloque.
 */
export const desnudarFlecha = (s: string): string =>
  s.replace(/^\\(?:vec|overrightarrow)\s*\{([\s\S]*)\}$/, "$1").trim();
