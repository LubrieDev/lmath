import { assert, describe, igual, test } from "../runner";
import { enComando, noTras } from "../../src/algebra/patronAislado";

const PIEZAS = ["a", "d", "x", "n", "s", "sin", "rad", " ", "1", "20", ".", "\\", "\\frac", "\\sin", "{", "}", "(", ")", "\"", "$", "_", "A", "B2", "é", "𝑥", "/", "'", "^"];

function textos(cuantos: number): string[] {
  let semilla = 20261226;
  const azar = (n: number): number => { semilla = (semilla * 1103515245 + 12345) % 2147483648; return Math.floor((semilla / 2147483648) * n); };
  return Array.from({ length: cuantos }, () => Array.from({ length: 1 + azar(12) }, () => PIEZAS[azar(PIEZAS.length)]).join(""));
}

/** El patrón nativo va en texto: escrito como literal volvería a meter lo que se quiere evitar. */
const CASOS: readonly (readonly [string, string, RegExp])[] = [
  ["letra o barra", "(?<![a-zA-Z\\\\])[a-z](?![a-zA-Z])", noTras(/[a-zA-Z\\]/, /[a-z](?![a-zA-Z])/g)],
  ["número completo", "(?<![\\w.])(?:\\d+\\.?\\d*|\\.\\d+)", noTras(/[\w.]/, /(?:\d+\.?\d*|\.\d+)/g)],
  ["comillas exentas", "\"[^\"]*\"|(?<![\\w$\\\\])([A-Z]{1,2})", noTras(/[\w$\\]/, /"[^"]*"|([A-Z]{1,2})/g, "\"")],
  ["barra exenta", "(?:\\\\|(?<![A-Za-z\\\\]))(sin|s|d)(?![A-Za-z])", noTras(/[A-Za-z\\]/, /\\?(sin|s|d)(?![A-Za-z])/g, "\\")],
  ["fuera de un comando", "(?<!\\\\[a-zA-Z]*)([a-z])('*)", noTras(enComando, /([a-z])('*)/g)],
];

describe("Patrones sin lookbehind", () => {
  const muestra = textos(4000);
  for (const [nombre, nativo, propio] of CASOS) test(`${nombre}: coincide con el lookbehind nativo`, () => {
    const re = new RegExp(nativo, "g"), suelto = new RegExp(nativo), sueltoPropio = new RegExp(propio.source);
    assert(sueltoPropio.source === propio.source, "el patrón conserva su texto");
    for (const s of muestra) {
      const ver = (r: RegExp): string => JSON.stringify([...s.matchAll(r)].map((m) => [m.index, ...m]));
      igual(ver(propio), ver(re));
      igual(s.replace(propio, "<$&>"), s.replace(re, "<$&>"));
      igual(s.search(propio), s.search(suelto));
    }
  });
  test("con u, una letra de dos unidades cuenta como el carácter anterior", () => {
    const re = noTras(/\p{L}/u, /x/gu);
    igual("𝑥x x".replace(re, "_"), "𝑥x _");
  });
  test("sin g no recuerda dónde se quedó; con g sí", () => {
    const suelta = noTras(/[a-z]/, /x/), global = noTras(/[a-z]/, /x/g);
    igual([suelta.test("ax x"), suelta.test("ax x")].join(), "true,true");
    igual([global.exec("x ax x")?.index, global.exec("x ax x")?.index, global.exec("x ax x")].join(), "0,5,");
  });
});
