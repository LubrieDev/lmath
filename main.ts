import { Plugin, Notice } from "obsidian";

import type { MotorExperimental } from "./src/host/MotorExperimental";
import type { InstanciaCASHost } from "./src/host/cas/instancia";
import { procesarCabecerasGraph } from "./src/host/cabeceraGraph";
import { invalidarPaletaCSS } from "./src/host/ui/paletaCSS";
import { registrarFuenteLora } from "./src/host/fuentes";
import { t } from "./src/i18n";
import { normalizarUnidadEje } from "./src/engine/rendering/overlay/graduacionPi";
import { normalizarFuente } from "./src/host/ui/fuenteElegida";
import {
  AJUSTES_POR_DEFECTO,
  PestanaAjustesLMath,
  aplicarIdioma,
  normalizarIdioma,
  type AjustesTransformaciones,
  type PluginConAjustes,
} from "./src/host/ajustes";
import { nombresDe } from "./src/host/nombresBloque";
import type { ModoBloque } from "./src/host/contexto";
import { estadoIntegralesRemotas } from "./src/host/analysis/integralRemota";

const MODOS: readonly ModoBloque[] = ["graph", "system", "derivate", "integral", "trig", "vector"];

type Motores = Record<ModoBloque, MotorExperimental>;

export default class LMathPlugin extends Plugin implements PluginConAjustes {
  /**
   * El motor (mathjs, el CAS y todo lo que pinta un bloque) se carga con `import()` la primera
   * vez que un bloque lo pide. Obsidian solo distribuye main.js, así que esbuild no parte el
   * bundle: deja ese subárbol en el mismo archivo pero envuelto, y no lo evalúa hasta entonces.
   * Evaluarlo es caro, sobre todo por instanciar mathjs, y una bóveda sin bloques LMath abiertos
   * no tiene por qué pagarlo al arrancar (medición en docs/development/performance.md).
   */
  private motores?: Promise<Motores>;
  private casHost?: InstanciaCASHost;
  private descargado = false;

  ajustes: AjustesTransformaciones = { ...AJUSTES_POR_DEFECTO };

  // Un `Set` propio y no un evento del workspace: emisor y oyentes son todos de LMath, y cada
  // bloque se da de baja al desmontarse (`registrarRecarga` en MotorExperimental).
  private readonly oyentesAjustes = new Set<() => void>();

  /** Solo se llama desde el motor, que ya ha creado `casHost` al cargarse. */
  crearSesionCAS() {
    if (!this.casHost) throw new Error("LMath: CAS pedido antes de cargar el motor");
    return this.casHost.planificador.crearSesion();
  }

  estadoCAS() {
    const planificador = this.casHost?.planificador.estado() ??
      { clientes: 0, pendientes: 0, ejecutando: 0, workers: 0, cerrado: this.descargado };
    return { ...planificador, integrales: estadoIntegralesRemotas() };
  }

  alCambiarAjustes(oyente: () => void): () => void {
    this.oyentesAjustes.add(oyente);
    return () => { this.oyentesAjustes.delete(oyente); };
  }

  notificarCambioDeAjustes(): void {
    // Sobre una copia: cada oyente se da de baja y vuelve a apuntarse mientras se recorre, y
    // mutar el Set durante su propia iteración se salta bloques.
    for (const oyente of [...this.oyentesAjustes]) oyente();
  }

  /**
   * El identificador de bloque es una clave global compartida por todos los plugins: si otro ya
   * tomó uno de estos nombres, el registro puede lanzar, y sin el catch caería `onload()` entera.
   */
  private registrarBloque(
    nombre: string,
    manejador: Parameters<typeof this.registerMarkdownCodeBlockProcessor>[1]
  ): void {
    for (const alias of nombresDe(nombre)) {
      try {
        this.registerMarkdownCodeBlockProcessor(alias, manejador);
      } catch (e) {
        console.warn(`LMath: no se pudo registrar el bloque "${alias}"`, e);
      }
    }
  }

  private cargarMotores(): Promise<Motores> {
    this.motores ??= Promise.all([
      import("./src/host/MotorExperimental"),
      import("./src/host/cas/instancia"),
    ]).then(([{ MotorExperimental }, { InstanciaCASHost }]) => {
      this.casHost = new InstanciaCASHost();
      // Si el plugin se descargó mientras se evaluaba el motor, el dueño nace cerrado: las
      // sesiones que pida un bloque rezagado fallan en vez de lanzar un worker huérfano.
      if (this.descargado) this.casHost.cerrar();
      void registrarFuenteLora(this);
      const ajustes = () => this.ajustes;
      return Object.fromEntries(
        MODOS.map((modo) => [modo, new MotorExperimental(this, modo, ajustes)])
      ) as Motores;
    });
    return this.motores;
  }

  private async procesar(
    modo: ModoBloque,
    ...args: Parameters<MotorExperimental["process"]>
  ): Promise<void> {
    const motores = await this.cargarMotores();
    if (this.descargado) return;
    return motores[modo].process(...args);
  }

  async onload() {
    this.register(() => {
      this.descargado = true;
      this.casHost?.cerrar();
    });

    // Antes de cualquier texto de interfaz: `cargarAjustes` fija el idioma activo.
    await this.cargarAjustes();
    new Notice(t().aviso.cargado);

    this.addSettingTab(new PestanaAjustesLMath(this.app, this));

    // La tinta del plano se lee de los tokens CSS y se guarda por bloque (`ui/paletaCSS`); al
    // cambiar de tema o de fragmento se olvida y cada bloque la resuelve en su siguiente pintado.
    this.registerEvent(this.app.workspace.on("css-change", () => invalidarPaletaCSS()));

    for (const modo of MODOS) {
      this.registrarBloque(`_${modo}`, (source, el, ctx) => this.procesar(modo, source, el, ctx));
    }

    // Bloques con encabezado (`_graph(-4,4:-3,2)`): en modo lectura su lenguaje lleva los
    // paréntesis y ningún procesador registrado lo reconoce, así que se recogen aquí.
    this.registerMarkdownPostProcessor((el, ctx) =>
      procesarCabecerasGraph(el, ctx, (modo, source, bloque, contexto) =>
        this.procesar(modo, source, bloque, contexto))
    );
  }

  /** Copia del disco solo las claves vigentes y de tipo correcto. Un merge ciego re-adoptaría
   *  ajustes retirados del código y `guardarAjustes` los volvería a persistir para siempre. */
  async cargarAjustes(): Promise<void> {
    const disco = ((await this.loadData()) ?? {}) as Record<string, unknown>;
    const ajustes = { ...AJUSTES_POR_DEFECTO };
    for (const k of Object.keys(ajustes) as (keyof AjustesTransformaciones)[]) {
      if (typeof disco[k] === typeof ajustes[k]) (ajustes[k] as unknown) = disco[k];
    }
    this.ajustes = ajustes;
    // La versión provisional tenía dos selectores; se conserva π si alguno estaba activo.
    this.ajustes.unidadEjes = normalizarUnidadEje(disco.unidadEjes ??
      (disco.unidadEjeX === "pi" || disco.unidadEjeY === "pi" ? "pi" : "numbers"));
    this.ajustes.idioma = normalizarIdioma(this.ajustes.idioma);
    aplicarIdioma(this.ajustes.idioma);
    this.ajustes.fuente = normalizarFuente(this.ajustes.fuente);
    if (Object.keys(disco).some((k) => !(k in ajustes))) await this.guardarAjustes();
  }

  async guardarAjustes(): Promise<void> {
    await this.saveData(this.ajustes);
  }
}

// https://github.com/LubrieDev/lmath
