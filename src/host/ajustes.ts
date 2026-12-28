// Preferencias persistentes, sus valores por defecto y la pestaña de configuración. El plugin las
// carga y guarda (loadData/saveData); los motores las leen por un getter, así que un cambio se
// refleja en los bloques sin recargar el plugin.

import {
  App,
  getLanguage,
  type DropdownComponent,
  PluginSettingTab,
  type Plugin,
  type Setting,
  type SettingDefinitionItem,
} from "obsidian";

import { IDIOMAS, fijarIdioma, idiomaDeCodigos, t, type Idioma } from "../i18n";
import { aplicarFuente, FUENTES, normalizarFuente, type PreferenciaFuente } from "./ui/fuenteElegida";
import { asegurarFuentesFluvent } from "./fuentes";
import { normalizarUnidadEje, type PreferenciaUnidadEje } from "../engine/rendering/overlay/graduacionPi";

/** Lo que se elige en el selector: un idioma concreto, o seguir al sistema o a Obsidian. */
export type PreferenciaIdioma = Idioma | "system" | "obsidian";

export function normalizarIdioma(valor: unknown): PreferenciaIdioma {
  return valor === "system" || valor === "obsidian" || (IDIOMAS as readonly unknown[]).includes(valor)
    ? (valor as PreferenciaIdioma)
    : AJUSTES_POR_DEFECTO.idioma;
}

export function aplicarIdioma(preferencia: PreferenciaIdioma): void {
  fijarIdioma(preferencia === "system" ? idiomaDeCodigos(navigator.languages)
    : preferencia === "obsidian" ? idiomaDeCodigos([getLanguage()])
      : preferencia);
}

/** Preferencias persistentes. Simplificar no es un ajuste: se aplica siempre. */
export interface AjustesTransformaciones {
  /** Solo presentación de las marcas. `auto` se resuelve por bloque (π con trigonometría,
   *  números sin ella); un bloque puede pedir otra en su encabezado: `_graph(pi)`. */
  unidadEjes: PreferenciaUnidadEje;
  /** Con límites escritos (`_graph(x1,x2:y1,y2)`), ¿la vista queda encerrada en ellos? Un
   *  bloque puede pedir lo contrario en su encabezado: `lock` / `free`. */
  bloquearLimites: boolean;
  /** Mostrar directamente el resultado despejado (y=f(x)) y ocultar el botón. */
  despejarAuto: boolean;
  /** ¿Pintar los marcadores de puntos notables e intersecciones? Solo render: el análisis se
   *  sigue haciendo y el ⓘ los lista igual. */
  puntosNotables: boolean;
  /** ¿Acercar la vista inicial a las curvas acotadas que dejan mucho plano vacío? */
  encuadreAuto: boolean;
  /** Unidad en la que _trig rotula los ángulos. Presentación pura: la entrada de un bloque son
   *  siempre radianes y cambiar esto no reinterpreta lo escrito. */
  unidadAngulo: "degrees" | "radians" | "gradians";
  /** ¿El arrastre del círculo trigonométrico se pega a los ángulos notables? */
  imanTrig: boolean;
  /** Copia persistida de la preferencia; el idioma activo lo lleva i18n (`fijarIdioma`). */
  idioma: PreferenciaIdioma;
  /** Letra de los textos (no de las matemáticas) y, con `custom`, su nombre. */
  fuente: PreferenciaFuente;
  fuentePersonalizada: string;
  /** ¿Ya se abrió sola la guía de inicio? Solo lo hace la primera vez. */
  bienvenidaVista: boolean;
  /** Hasta qué versión se han enseñado las novedades. */
  novedadesVistas: string;
}

/** Valores por defecto. Los puntos notables no se pintan, para que el plano salga limpio (el ⓘ los
 *  sigue listando); el idioma sigue al de Obsidian. */
export const AJUSTES_POR_DEFECTO: AjustesTransformaciones = {
  despejarAuto: false,
  puntosNotables: false,
  encuadreAuto: true,
  unidadEjes: "numbers",
  bloquearLimites: true,
  unidadAngulo: "radians",
  imanTrig: true,
  idioma: "obsidian",
  fuente: "fluvent",
  fuentePersonalizada: "",
  bienvenidaVista: false,
  novedadesVistas: "",
};

/**
 * El plugin visto por la pestaña y los bloques: un contrato, para no acoplar este módulo a la
 * clase de main.ts.
 */
export interface PluginConAjustes extends Plugin {
  crearSesionCAS?(): import("./cas/contrato").SesionCASHost;
  /** Desde los ajustes se cierra su ventana y la guía sale en la principal. */
  abrirBienvenida(desdeAjustes?: boolean): Promise<void>;
  abrirNovedades(desdeAjustes?: boolean): Promise<void>;
  ajustes: AjustesTransformaciones;
  guardarAjustes(): Promise<void>;
  /**
   * Suscribe a los cambios de ajustes y devuelve la baja, que es idempotente (se llama al
   * rehacerse y al desmontarse).
   */
  alCambiarAjustes(oyente: () => void): () => void;
  /** La llama la pestaña después de persistir cada cambio. */
  notificarCambioDeAjustes(): void;
}

/**
 * Pestaña de configuración, declarada con `getSettingDefinitions()`: Obsidian pinta las secciones,
 * indexa sus ajustes en el buscador y lee/escribe vía `getControlValue`/`setControlValue`.
 */
export class PestanaAjustesLMath extends PluginSettingTab {
  /** La fila del selector de idioma, mientras está montada (ver su `render`). */
  private filaIdioma: Setting | null = null;
  private selectorIdioma: DropdownComponent | null = null;
  /** Espera a que se deje de teclear el nombre de la fuente antes de avisar a los bloques. */
  private esperaFuente = 0;

  constructor(app: App, private readonly plugin: PluginConAjustes) {
    super(app, plugin);
    this.containerEl.addClass("lmath-pestana");
    aplicarFuente(this.containerEl, plugin.ajustes);
  }

  /** Escribe el rótulo y la descripción de la fila del idioma en el idioma activo. */
  private escribirFilaIdioma(): void {
    const T = t();
    this.filaIdioma?.setName(T.ajustes.idioma.nombre);
    this.filaIdioma?.setDesc(T.ajustes.idioma.desc);
    // Las opciones «seguir…» son las únicas que se traducen; los idiomas van con su nombre propio.
    for (const opcion of Array.from(this.selectorIdioma?.selectEl?.options ?? [])) {
      if (opcion.value === "system") opcion.text = T.ajustes.idioma.opcionSistema;
      if (opcion.value === "obsidian") opcion.text = T.ajustes.idioma.opcionObsidian;
    }
    // Bidi solo en los dos textos traducidos de la fila.
    this.filaIdioma?.nameEl?.setAttr("dir", "auto");
    this.filaIdioma?.descEl?.setAttr("dir", "auto");
  }

  /** Los `key` son las claves de `AjustesTransformaciones`, resueltas contra `plugin.ajustes`. */
  getSettingDefinitions(): SettingDefinitionItem[] {
    const txt = t();
    return [
      // Idioma primero: cambiarlo reescribe toda la pestaña.
      //
      // Es la única fila imperativa (`render`): Obsidian reutiliza una fila ya renderizada cuando
      // su `name` no cambia, y entonces no reescribe su `desc`. Esta fila se traduce a sí misma y
      // varios idiomas dicen «Idioma», así que la descripción se quedaba en el idioma anterior.
      // Con `render` se guarda el `Setting` y `setControlValue` reescribe rótulo y descripción.
      // `name` y `desc` se conservan porque son los que indexa el buscador de ajustes.
      {
        type: "group",
        heading: txt.ajustes.idioma.seccion,
        items: [
          {
            name: txt.ajustes.idioma.nombre,
            desc: txt.ajustes.idioma.desc,
            render: (setting) => {
              asegurarFuentesFluvent(setting.settingEl.ownerDocument);
              this.filaIdioma = setting;
              this.escribirFilaIdioma();
              setting.addDropdown((dd) => {
                const T = t();
                this.selectorIdioma = dd;
                dd.addOption("system", T.ajustes.idioma.opcionSistema);
                dd.addOption("obsidian", T.ajustes.idioma.opcionObsidian);
                dd.addOption("en", T.ajustes.idioma.opcionEn);
                dd.addOption("es", T.ajustes.idioma.opcionEs);
                dd.addOption("pt", T.ajustes.idioma.opcionPt);
                dd.addOption("de", T.ajustes.idioma.opcionDe);
                dd.addOption("zh-CN", T.ajustes.idioma.opcionZhCn);
                dd.addOption("hi", T.ajustes.idioma.opcionHi);
                dd.addOption("ru", T.ajustes.idioma.opcionRu);
                dd.addOption("id", T.ajustes.idioma.opcionId);
                dd.addOption("ja", T.ajustes.idioma.opcionJa);
                dd.addOption("ko", T.ajustes.idioma.opcionKo);
                dd.addOption("fr", T.ajustes.idioma.opcionFr);
                dd.addOption("ar", T.ajustes.idioma.opcionAr);
                dd.addOption("it", T.ajustes.idioma.opcionIt);
                dd.addOption("tr", T.ajustes.idioma.opcionTr);
                dd.setValue(this.plugin.ajustes.idioma);
                dd.onChange((v) => { void this.setControlValue("idioma", v); });
              });
              return () => { this.filaIdioma = null; this.selectorIdioma = null; };
            },
          },
          {
            name: txt.bienvenida.ajuste.etiqueta,
            desc: txt.bienvenida.ajuste.detalle,
            render: (setting) => {
              setting.addButton((b) => b.setButtonText(txt.bienvenida.abrir).onClick(() => { void this.plugin.abrirBienvenida(true); }));
            },
          },
          {
            name: txt.novedades.ajuste.etiqueta,
            desc: txt.novedades.ajuste.detalle,
            render: (setting) => {
              setting.addButton((b) => b.setButtonText(txt.bienvenida.abrir).onClick(() => { void this.plugin.abrirNovedades(true); }));
            },
          },
        ],
      },
      {
        type: "group",
        heading: txt.ajustes.fuente.seccion,
        items: [
          {
            name: txt.ajustes.fuente.nombre,
            desc: txt.ajustes.fuente.detalle,
            control: {
              type: "dropdown",
              key: "fuente",
              options: Object.fromEntries(FUENTES.map((f) => [f, txt.ajustes.fuente.opciones[f]])),
            },
          },
          {
            name: txt.ajustes.fuente.personalizada.etiqueta,
            desc: txt.ajustes.fuente.personalizada.detalle,
            visible: () => this.plugin.ajustes.fuente === "custom",
            control: { type: "text", key: "fuentePersonalizada", placeholder: "Georgia" },
          },
        ],
      },
      {
        type: "group",
        heading: txt.ajustes.transformaciones,
        items: [
          {
            name: txt.ajustes.despejarAuto.etiqueta,
            desc: txt.ajustes.despejarAuto.detalle,
            control: { type: "toggle", key: "despejarAuto" },
          },
        ],
      },
      {
        type: "group",
        heading: txt.ajustes.plano,
        items: [
          {
            name: txt.ajustes.puntosNotables.etiqueta,
            desc: txt.ajustes.puntosNotables.detalle,
            control: { type: "toggle", key: "puntosNotables" },
          },
          {
            name: txt.ajustes.encuadreAuto.etiqueta,
            desc: txt.ajustes.encuadreAuto.detalle,
            control: { type: "toggle", key: "encuadreAuto" },
          },
          {
            name: txt.ajustes.unidadesEjes.nombre,
            desc: txt.ajustes.unidadesEjes.detalle,
            control: {
              type: "dropdown", key: "unidadEjes",
              options: {
                numbers: txt.ajustes.unidadesEjes.numeros, pi: txt.ajustes.unidadesEjes.pi,
                both: txt.ajustes.unidadesEjes.ambos, auto: txt.ajustes.unidadesEjes.auto,
              },
            },
          },
          {
            name: txt.ajustes.bloquearLimites.etiqueta,
            desc: txt.ajustes.bloquearLimites.detalle,
            control: { type: "toggle", key: "bloquearLimites" },
          },
        ],
      },
      {
        type: "group",
        heading: txt.ajustes.trig.seccion,
        items: [
          {
            name: txt.ajustes.trig.unidad.etiqueta,
            desc: txt.ajustes.trig.unidad.detalle,
            control: {
              type: "dropdown",
              key: "unidadAngulo",
              // Las claves se guardan en data.json, así que van en inglés; se ve el texto traducido.
              options: {
                degrees: txt.ajustes.trig.opcionGrados,
                radians: txt.ajustes.trig.opcionRadianes,
                gradians: txt.ajustes.trig.opcionGradianes,
              },
            },
          },
          {
            name: txt.ajustes.trig.iman.etiqueta,
            desc: txt.ajustes.trig.iman.detalle,
            control: { type: "toggle", key: "imanTrig" },
          },
        ],
      },
    ];
  }

  /** Lee el valor actual de un control desde `plugin.ajustes`. */
  getControlValue(key: string): unknown {
    switch (key) {
      case "idioma":
        return this.plugin.ajustes.idioma;
      case "fuente":
        return this.plugin.ajustes.fuente;
      case "fuentePersonalizada":
        return this.plugin.ajustes.fuentePersonalizada;
      case "despejarAuto":
        return this.plugin.ajustes.despejarAuto;
      case "puntosNotables":
        return this.plugin.ajustes.puntosNotables;
      case "encuadreAuto":
        return this.plugin.ajustes.encuadreAuto;
      case "bloquearLimites":
        return this.plugin.ajustes.bloquearLimites;
      case "unidadEjes":
        return this.plugin.ajustes[key];
      case "unidadAngulo":
        return this.plugin.ajustes.unidadAngulo;
      case "imanTrig":
        return this.plugin.ajustes.imanTrig;
      default:
        return undefined;
    }
  }

  /**
   * Persiste el cambio de un control: escribe en `plugin.ajustes` y guarda. Para el idioma,
   * además fija el idioma activo y rehace las definiciones, que llevan los textos traducidos.
   *
   * Al final, siempre, avisa a los bloques: así un ajuste se ve en el momento. Va aquí, por donde
   * pasan todos los controles, para que un ajuste nuevo lo herede.
   */
  async setControlValue(key: string, value: unknown): Promise<void> {
    switch (key) {
      case "idioma": {
        // Contra el inventario de idiomas (`IDIOMAS`): un idioma nuevo funciona sin tocar esto.
        this.plugin.ajustes.idioma = normalizarIdioma(value);
        aplicarIdioma(this.plugin.ajustes.idioma);
        await this.plugin.guardarAjustes();
        // `update()` repinta la pestaña salvo la fila del propio selector (ver su `render`).
        this.update();
        this.escribirFilaIdioma();
        this.plugin.notificarCambioDeAjustes();
        return;
      }
      case "fuente":
        this.plugin.ajustes.fuente = normalizarFuente(value);
        aplicarFuente(this.containerEl, this.plugin.ajustes);
        // El campo del nombre solo se ve con «otra fuente».
        this.update();
        break;
      case "fuentePersonalizada":
        this.plugin.ajustes.fuentePersonalizada = typeof value === "string" ? value : "";
        aplicarFuente(this.containerEl, this.plugin.ajustes);
        await this.plugin.guardarAjustes();
        // Llega una vez por tecla, y avisar rehace todos los bloques: se espera a que pare.
        window.clearTimeout(this.esperaFuente);
        this.esperaFuente = window.setTimeout(() => this.plugin.notificarCambioDeAjustes(), 600);
        return;
      case "despejarAuto":
        this.plugin.ajustes.despejarAuto = value === true;
        break;
      case "puntosNotables":
        this.plugin.ajustes.puntosNotables = value === true;
        break;
      case "encuadreAuto":
        this.plugin.ajustes.encuadreAuto = value === true;
        break;
      case "bloquearLimites":
        this.plugin.ajustes.bloquearLimites = value === true;
        break;
      case "unidadEjes":
        this.plugin.ajustes[key] = normalizarUnidadEje(value);
        break;
      case "unidadAngulo":
        this.plugin.ajustes.unidadAngulo =
          value === "radians" ? "radians" : value === "gradians" ? "gradians" : "degrees";
        break;
      case "imanTrig":
        this.plugin.ajustes.imanTrig = value === true;
        break;
      default:
        return;
    }
    await this.plugin.guardarAjustes();
    this.plugin.notificarCambioDeAjustes();
  }

}
