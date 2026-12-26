import { describe, test, igual } from "../runner";
import { ICONO, ICONO_UNIDAD, type TrazoIcono } from "../../src/host/ui/iconos";

declare const require: (m: string) => {
  readFileSync(p: string, e: string): string;
  readdirSync(p: string): string[];
};

const trazosDelArchivo = (nombre: string): TrazoIcono[] => {
  const svg = require("fs").readFileSync(`assets/icons/${nombre}.svg`, "utf8");
  return [...svg.matchAll(/<path( fill="currentColor")?( stroke="none")? d="([^"]+)"/g)]
    .map(([, relleno, sinTrazo, d]) => ({ d, ...(relleno && { relleno: true as const }), ...(sinTrazo && { sinTrazo: true as const }) }));
};

describe("iconos · el código dibuja lo mismo que assets/icons", () => {
  test("cada icono coincide con su SVG y no sobra ningún archivo", () => {
    const nombres = Object.keys(ICONO);
    for (const nombre of nombres) {
      igual(JSON.stringify(ICONO[nombre as keyof typeof ICONO]), JSON.stringify(trazosDelArchivo(nombre)), nombre);
    }
    igual(require("fs").readdirSync("assets/icons").sort().join(), nombres.map((n) => `${n}.svg`).sort().join());
  });

  test("los punteros de styles.css son los de assets/cursors", () => {
    const fs = require("fs"), css = fs.readFileSync("styles.css", "utf8");
    const enCss = [...css.matchAll(/url\("data:image\/png;base64,([^"]+)"\)/g)].map((m) => m[1]).sort();
    const archivos = fs.readdirSync("assets/cursors").filter((f) => f.endsWith(".png"));
    igual(enCss.join(), archivos.map((f) => fs.readFileSync(`assets/cursors/${f}`, "base64")).sort().join());
  });

  test("las tres unidades tienen su propio icono", () => {
    igual(new Set(Object.values(ICONO_UNIDAD)).size, 3);
  });
});
