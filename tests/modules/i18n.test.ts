import { describe, test, assert, igual } from "../runner";
import { IDIOMAS, fijarIdioma, idiomaActivo, localizarVelo, t } from "../../src/i18n";
import { EN, VELO_NUCLEO_EN } from "../../src/i18n/en";
import { VELO_NUCLEO_PT } from "../../src/i18n/pt";
import { VELO_NUCLEO_DE } from "../../src/i18n/de";
import { VELO_NUCLEO_ZH_CN } from "../../src/i18n/zh-CN";
import { VELO_NUCLEO_HI } from "../../src/i18n/hi";
import { RU, VELO_NUCLEO_RU } from "../../src/i18n/ru";
import { ID, VELO_NUCLEO_ID } from "../../src/i18n/id";
import { JA, VELO_NUCLEO_JA } from "../../src/i18n/ja";
import { KO, VELO_NUCLEO_KO } from "../../src/i18n/ko";
import { FR, VELO_NUCLEO_FR } from "../../src/i18n/fr";
import { AR, VELO_NUCLEO_AR } from "../../src/i18n/ar";
import { IT, VELO_NUCLEO_IT } from "../../src/i18n/it";
import { TR, VELO_NUCLEO_TR } from "../../src/i18n/tr";
import { ETIQUETA_DIVERGENTE, MOTIVOS_DIVERGENCIA } from "../../src/engine/analysis/areaBajoRama";

/** Compara también resultados interpolados, incluidos los diagnósticos con dos campos. */
function comprobarCatalogo(base: unknown, traducido: unknown, ruta: string): void {
  igual(typeof traducido, typeof base, ruta);
  if (typeof base === "function" && typeof traducido === "function") {
    igual(traducido.length, base.length, `${ruta}: aridad`);
    const args = Array.from({ length: base.length }, (_, i) => `VALOR_${i}`);
    const original: unknown = base(...args);
    const resultado: unknown = traducido(...args);
    comprobarCatalogo(original, resultado, ruta);
    for (const arg of args) {
      const apariciones = (valor: unknown) => JSON.stringify(valor).split(arg).length - 1;
      igual(apariciones(resultado), apariciones(original), `${ruta}: interpolación ${arg}`);
    }
  } else if (typeof base === "string" && typeof traducido === "string") {
    assert(traducido.trim().length > 0, `${ruta}: traducción vacía`);
    assert(!traducido.includes("undefined" ) || base.includes("undefined"), `${ruta}: interpolación ausente`);
    // Los valores y comandos LaTeX no se traducen; la prosa sí puede cambiar de orden.
    const mate = (s: string) => s.split("$").filter((_, i) => i % 2 === 1).sort().join("|");
    igual(traducido.split("$").length % 2, 1, `${ruta}: delimitadores LaTeX`);
    igual(mate(traducido), mate(base), `${ruta}: cambió la matemática`);
    const comandos = (s: string) => (s.match(/\\[a-zA-Z]+/g) ?? []).sort().join("|");
    igual(comandos(traducido), comandos(base), `${ruta}: comandos LaTeX`);
  } else if (base && traducido && typeof base === "object" && typeof traducido === "object") {
    igual(Object.keys(traducido).sort().join("|"), Object.keys(base).sort().join("|"), ruta);
    for (const key of Object.keys(base))
      comprobarCatalogo((base as Record<string, unknown>)[key], (traducido as Record<string, unknown>)[key], `${ruta}.${key}`);
  }
}

describe("i18n · catálogos completos y diagnósticos", () => {
  test("los catorce idiomas conservan campos, aridades, interpolaciones y matemática", () => {
    const previo = idiomaActivo();
    try {
      igual(IDIOMAS.join(","), "en,es,pt,de,zh-CN,hi,ru,id,ja,ko,fr,ar,it,tr");
      for (const idioma of IDIOMAS) {
        fijarIdioma(idioma);
        igual(idiomaActivo(), idioma);
        comprobarCatalogo(EN(), t(), idioma);
        igual(t().ajustes.idioma.opcionZhCn, "简体中文");
        igual(t().ajustes.idioma.opcionHi, "हिन्दी");
        igual(t().ajustes.idioma.opcionRu, "Русский");
        igual(t().ajustes.idioma.opcionId, "Bahasa Indonesia");
        igual(t().ajustes.idioma.opcionJa, "日本語");
        igual(t().ajustes.idioma.opcionKo, "한국어");
        igual(t().ajustes.idioma.opcionFr, "Français");
        igual(t().ajustes.idioma.opcionAr, "العربية");
        igual(t().ajustes.idioma.opcionIt, "Italiano");
        igual(t().ajustes.idioma.opcionTr, "Türkçe");
      }
    } finally { fijarIdioma(previo); }
  });

  test("todos los mapas del velo tienen exactamente las claves y los campos del núcleo", () => {
    for (const [idioma, mapa] of Object.entries({
      en: VELO_NUCLEO_EN, pt: VELO_NUCLEO_PT, de: VELO_NUCLEO_DE,
      "zh-CN": VELO_NUCLEO_ZH_CN, hi: VELO_NUCLEO_HI, ru: VELO_NUCLEO_RU, id: VELO_NUCLEO_ID,
      ja: VELO_NUCLEO_JA, ko: VELO_NUCLEO_KO, fr: VELO_NUCLEO_FR,
      ar: VELO_NUCLEO_AR, it: VELO_NUCLEO_IT, tr: VELO_NUCLEO_TR,
    })) comprobarCatalogo(VELO_NUCLEO_EN, mapa, `${idioma}.VELO_NUCLEO`);
  });

  test("todos los idiomas localizan los diagnósticos sin alterar el original", () => {
    const previo = idiomaActivo();
    try {
      for (const idioma of IDIOMAS.filter(idioma => idioma !== "es")) {
        fijarIdioma(idioma);
        for (const etiqueta of Object.keys(VELO_NUCLEO_EN)) {
          const original = Object.freeze({ etiqueta, detalle: "Detalle original" });
          const localizado = localizarVelo(original);
          assert(localizado !== original, `${idioma}: diagnóstico sin localizar: ${etiqueta}`);
          assert(localizado.detalle !== original.detalle, `${idioma}: detalle de ${etiqueta}`);
          igual(original.etiqueta, etiqueta);
          igual(original.detalle, "Detalle original");
        }
        const desconocido = { etiqueta: "Diagnóstico futuro", detalle: "Conservar" };
        igual(localizarVelo(desconocido), desconocido);
      }
      fijarIdioma("es");
      const original = { etiqueta: "Indefinida", detalle: "Original" };
      igual(localizarVelo(original), original);
    } finally { fijarIdioma(previo); }
  });

  test("un motivo de divergencia del host se traduce, no se cambia por el detalle genérico", () => {
    // El genérico dice «la función no está acotada», falso para ∫₀^∞ sin x dx.
    const previo = idiomaActivo();
    try {
      for (const idioma of IDIOMAS) {
        fijarIdioma(idioma);
        for (const [clave, texto] of Object.entries(MOTIVOS_DIVERGENCIA)) {
          const velo = { etiqueta: ETIQUETA_DIVERGENTE.etiqueta, detalle: texto };
          const localizado = localizarVelo(velo);
          igual(localizado.detalle, t().velo.motivosDivergencia[clave as keyof typeof MOTIVOS_DIVERGENCIA],
            `${idioma}.${clave}`);
          if (idioma === "es") { igual(localizado, velo); continue; }
          igual(localizado.etiqueta, localizarVelo(ETIQUETA_DIVERGENTE).etiqueta, `${idioma}: etiqueta`);
          assert(localizado.detalle !== texto, `${idioma}.${clave}: sigue en español`);
        }
        const textos = Object.values(t().velo.motivosDivergencia);
        igual(new Set(textos).size, textos.length, `${idioma}: dos motivos con el mismo texto`);
      }
    } finally { fijarIdioma(previo); }
  });

  test("cada recurso nuevo usa su escritura y conserva los valores dinámicos", () => {
    const previo = idiomaActivo();
    try {
      for (const [idioma, recurso, escritura] of [
        ["ru", RU(), /\p{Script=Cyrillic}/u],
        ["id", ID(), /\p{Script=Latin}/u],
        ["ja", JA(), /[\p{Script=Han}\p{Script=Hiragana}]/u],
        ["ko", KO(), /\p{Script=Hangul}/u],
        ["fr", FR(), /\p{Script=Latin}/u],
        ["ar", AR(), /\p{Script=Arabic}/u],
        ["it", IT(), /\p{Script=Latin}/u],
        ["tr", TR(), /\p{Script=Latin}/u],
      ] as const) {
        fijarIdioma(idioma);
        igual(t().aviso.cargado, recurso.aviso.cargado);
        for (const n of [1, 2, 5, 11, 21, 101]) {
          assert(t().solucion.nSoluciones(n).includes(String(n)), `${idioma}: soluciones ${n}`);
          assert(t().polar.patron.rosa(String(n)).includes(String(n)), `${idioma}: pétalos ${n}`);
        }
        for (const etiqueta of Object.keys(VELO_NUCLEO_EN)) {
          const traducido = localizarVelo({ etiqueta, detalle: "Original" });
          assert(escritura.test(traducido.etiqueta), `${idioma}: ${etiqueta}`);
          assert(escritura.test(traducido.detalle), `${idioma}: detalle de ${etiqueta}`);
        }
      }
    } finally { fijarIdioma(previo); }
  });

  test("el inventario no tiene códigos duplicados y cada código apunta a un recurso distinto", () => {
    const previo = idiomaActivo();
    try {
      igual(new Set(IDIOMAS).size, IDIOMAS.length);
      const recursos = IDIOMAS.map((idioma) => {
        fijarIdioma(idioma);
        igual(idiomaActivo(), idioma);
        return t();
      });
      igual(new Set(recursos).size, IDIOMAS.length);
    } finally { fijarIdioma(previo); }
  });

  test("un idioma desconocido sigue recurriendo al inglés", () => {
    const previo = idiomaActivo();
    try {
      for (const invalido of [undefined, "", "desconocido"]) {
        fijarIdioma("hi");
        fijarIdioma(invalido);
        igual(idiomaActivo(), "en");
        igual(t().aviso.cargado, EN().aviso.cargado);
      }
    } finally { fijarIdioma(previo); }
  });
});
