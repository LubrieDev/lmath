// Un ⓘ que se calcula en el worker del CAS. El álgebra histórica (mathjs) a veces tarda segundos
// y en el hilo principal congelaba Obsidian; en el worker el cuadro dice «Calculando…» y, si no
// termina, el planificador mata el hilo al vencer su plazo de seguridad.
//
// Una petición viva por cuadro: una respuesta solo se acepta si sigue siendo la de la fuente
// actual. Sin worker (pruebas), el cálculo es local.

import type { MarkdownRenderChild } from "obsidian";

import type { PluginConAjustes } from "../ajustes";
import type { ResultadoCASHost, TipoTrabajoCASHost } from "../cas/contrato";

export type EstadoPanelRemoto<T> =
  | { readonly estado: "listo"; readonly valor: T }
  | { readonly estado: "calculando" }
  | { readonly estado: "fallo"; readonly causa: ResultadoCASHost["estado"] };

export interface PanelRemoto<T> {
  /** El estado para `source`; si cambió, lanza el cálculo y avisa con `alLlegar` cuando termine. */
  obtener(source: string, alLlegar: () => void): EstadoPanelRemoto<T>;
}

export function panelRemoto<T>(
  plugin: PluginConAjustes, limpieza: MarkdownRenderChild, tipo: TipoTrabajoCASHost,
  local: (source: string) => T, extraer: (r: ResultadoCASHost) => T | undefined,
): PanelRemoto<T> {
  let sesion: ReturnType<NonNullable<PluginConAjustes["crearSesionCAS"]>> | undefined;
  let fuente: string | undefined, version = 0, cerrado = false;
  let estado: EstadoPanelRemoto<T> = { estado: "calculando" };
  limpieza.register(() => { cerrado = true; version++; sesion?.cerrar(); sesion = undefined; });
  return {
    obtener(source, alLlegar) {
      if (source === fuente) return estado;
      fuente = source;
      const v = ++version;
      sesion?.cancelar();
      if (!plugin.crearSesionCAS) {
        estado = { estado: "listo", valor: local(source) };
        return estado;
      }
      estado = { estado: "calculando" };
      sesion ??= plugin.crearSesionCAS();
      void sesion.ejecutar({ tipo, source }).then((r) => {
        if (cerrado || v !== version) return;
        const valor = r.estado === "terminado" ? extraer(r) : undefined;
        estado = valor !== undefined ? { estado: "listo", valor }
          : { estado: "fallo", causa: r.estado === "terminado" ? "error" : r.estado };
        alLlegar();
      });
      return estado;
    },
  };
}
