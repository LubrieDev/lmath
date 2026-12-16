// Barrido de una identidad integral con deslizadores.
//
// Toma una integral con valor conocido que depende de parámetros, recorre una rejilla de valores
// de deslizador y comprueba, por la misma ruta que usa el host (separar parámetros → sustituir →
// operador, primitiva y valor exacto), que (1) el valor sale exacto y es el esperado y (2) nada de
// lo que se muestra cae a decimales aproximados. Salió de comprobar ∫ c(1-d)/((b^(1-d)-a^(1-d))x^d) = c.
//
// Uso (desde la raíz del plugin):
//   npm run medir:identidad -- --valor c \
//     --formula '\int_{a}^{b} \frac{c\left(1-d\right)}{\left(b^{1-d}-a^{1-d}\right)x^{d}}\,dx' \
//     --rejilla a=0.5,1,2 --rejilla b=3,4 --rejilla c=0.1,0.25,1.5,3 --rejilla d=0.1,0.3,0.5,2,2.5 \
//     --excluir 'd==1' --excluir 'b<=a'
//
//   --formula   la integral en LaTeX (sin las líneas `p = valor`: las pone el barrido)
//   --valor     expresión mathjs del valor esperado en función de los parámetros
//   --rejilla   nombre=v1,v2,… (repetible); el producto cartesiano es el barrido
//   --excluir   condición mathjs que descarta una combinación (repetible)
//   --exponentes-decimales   no exigir fracciones en el operador ni en la primitiva: con pasos de 0.01 el
//               exponente `x^{0.47}` se queda decimal por diseño (solo el valor debe salir exacto)
//   --muestra   ver cuántos fallos imprimir (por defecto 20)
import { parse } from "mathjs";
import { separarParametros, sustituirParametros } from "../src/engine/parsing/parametros";
import { nombresReservadosIntegral, integralOperadorLatex, integralPrimitivaLatex } from "../src/solver/integral";
import { cuerpoAreaLatexExacto } from "../src/host/analysis/areaIntegral";

const args = process.argv.slice(2);
const todos = (clave: string): string[] => args.flatMap((a, i) => a === `--${clave}` && args[i + 1] !== undefined ? [args[i + 1]] : []);
const uno = (clave: string): string | undefined => todos(clave)[0];

const formula = uno("formula"), valor = uno("valor");
const rejilla = todos("rejilla").map((r) => {
  const [nombre, lista = ""] = r.split("=");
  return [nombre.trim(), lista.split(",").map(Number)] as const;
});
if (!formula || !valor || rejilla.length === 0 || rejilla.some(([, v]) => v.length === 0 || v.some(Number.isNaN))) {
  process.stderr.write("Falta --formula, --valor o --rejilla (ver la cabecera de tools/barridoIdentidad.ts)\n");
  process.exit(2);
}
const esperado = parse(valor).compile();
const exclusiones = todos("excluir").map((c) => parse(c).compile());

const mcd = (a: number, b: number): number => (b ? mcd(b, a % b) : a);
/** Racional con denominador ≤ 1000 como lo escribe el panel: `\frac{p}{q}`, o el entero. */
function comoLatex(v: number): string | null {
  for (let q = 1; q <= 1000; q++) {
    const p = Math.round(v * q);
    if (Math.abs(p / q - v) < 1e-9 && mcd(Math.abs(p), q) === 1) {
      return q === 1 ? String(p) : p < 0 ? `-\\frac{${-p}}{${q}}` : `\\frac{${p}}{${q}}`;
    }
  }
  return null;
}

const nombres = rejilla.map(([n]) => n);
let total = 0, exactos = 0;
const fallos: Record<string, unknown>[] = [];
const t0 = Date.now();
const recorrer = (i: number, asignacion: Record<string, number>): void => {
  if (i < rejilla.length) { for (const v of rejilla[i][1]) recorrer(i + 1, { ...asignacion, [nombres[i]]: v }); return; }
  if (exclusiones.some((e) => e.evaluate(asignacion))) return;
  total++;
  const bloque = [formula, ...nombres.map((n) => `${n}=${asignacion[n]}`)].join("\n");
  const { parametros, source } = separarParametros(bloque, nombresReservadosIntegral(bloque));
  const fuente = sustituirParametros(source, parametros, new Map(parametros.map((p) => [p.nombre, p.valor] as const)));
  let cuerpo: string | null = null, conector: string | null = null, operador: string | null = null, primitiva: string | null = null, error: string | null = null;
  const t1 = Date.now();
  try {
    const r = cuerpoAreaLatexExacto(fuente);
    cuerpo = r.cuerpo; conector = r.conector;
    operador = integralOperadorLatex(fuente); primitiva = integralPrimitivaLatex(fuente);
  } catch (e) { error = String(e).slice(0, 120); }
  const esperadoLatex = comoLatex(Number(esperado.evaluate(asignacion)));
  const revisados = args.includes("--exponentes-decimales") ? [cuerpo] : [cuerpo, operador, primitiva];
  const decimales = revisados.some((s) => typeof s === "string" && /\d\.\d|\\approx/.test(s));
  if (!error && !decimales && conector === "=" && esperadoLatex !== null && cuerpo === esperadoLatex) exactos++;
  else fallos.push({ ...asignacion, esperado: esperadoLatex, cuerpo, conector, operador, primitiva, error, ms: Date.now() - t1 });
};
recorrer(0, {});
const muestra = Number(uno("muestra") ?? 20);
console.log(JSON.stringify({ total, exactos, fallos: fallos.length, segundos: (Date.now() - t0) / 1000 }));
for (const f of fallos.slice(0, muestra)) console.log(JSON.stringify(f));
if (fallos.length > muestra) console.log(`… y ${fallos.length - muestra} más (--muestra N)`);
process.exitCode = fallos.length ? 1 : 0;
