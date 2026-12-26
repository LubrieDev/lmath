import type { MarkdownPostProcessorContext, MarkdownRenderChild } from "obsidian";
import type { Escena3D, Caja, Objeto3D } from "../../espacio/contratos";
import type { Examen, RotuloExamen, SeccionExamen } from "../../espacio/examen/contratos";
import { t } from "../../i18n";
import { lineaEspacioALatex } from "../analysis/latexEspacio";
import type { PluginConAjustes } from "../ajustes";
import { calcularCASHost } from "../cas/calcular";
import { panelRemoto, textoPendiente } from "./panelRemoto";
import { montarInfoSecciones, type Fila, type Seccion } from "./secciones";

/** Lo que se sabe de la escena ahora mismo: `examen` puede ser el anterior mientras llega el nuevo. */
export interface EstadoExamen { readonly examen: Examen | null; readonly pendiente: string | null }

/** El examen de la escena, calculado en el worker del CAS y compartido por el cuadro ⓘ y el procedimiento. */
export function montarExamen(
  plugin: PluginConAjustes, limpieza: MarkdownRenderChild, fuente: () => { caja: Caja; cuerpo: string }, alLlegar: () => void,
): { obtener: () => EstadoExamen; reintentar: () => void } {
  const extraer = (r: ReturnType<typeof calcularCASHost>): Examen | undefined => r.estado === "terminado" && r.tipo === "espacio-panel" ? r.vista : undefined;
  const nada: Examen = { secciones: [], pasos: [], marcas: [], sistema: [] };
  const remoto = panelRemoto(plugin, limpieza, "espacio-panel", (source) => extraer(calcularCASHost({ tipo: "espacio-panel", source })) ?? nada, extraer);
  let ultimo: Examen | null = null;
  return {
    reintentar: () => remoto.olvidarFallo(),
    obtener: () => {
      const { caja, cuerpo } = fuente(), e = remoto.obtener(`${JSON.stringify(caja)}\n${cuerpo}`, alLlegar);
      if (e.estado === "listo") ultimo = e.valor;
      else if (e.estado === "fallo") ultimo = null;
      return { examen: ultimo, pendiente: e.estado === "listo" ? null : textoPendiente(e) };
    },
  };
}

const APILADAS: ReadonlySet<RotuloExamen> = new Set(["canonica", "planoTangente", "rectaNormal", "eje", "ecuacion", "cartesiana", "parametricas", "simetrica", "areaTotal", "pie", "proyeccion", "tangenteUnitario", "normalPrincipal", "binormal", "maximoLigado", "minimoLigado"]);

const VALOR_LARGO = 48;
function filasDe({ datos }: SeccionExamen): Fila[] {
  const T = t().espacio, { avisos } = t().procedimiento;
  return datos.map(({ rotulo, tex, valor, figura, corte, aviso }) => ({
    ...(rotulo ? { rotulo: T.nombres[rotulo] } : { tex }), ...(rotulo && valor && (APILADAS.has(rotulo) || valor.length > VALOR_LARGO) ? { apilada: true } : {}),
    ...(figura ? { prosa: T.cuadricas[figura] } : corte ? { prosa: T.cortes[corte] } : aviso ? { prosa: avisos[aviso] } : { valor }),
  }));
}

const nombreDeObjeto = (o: Objeto3D | undefined): string => !o ? "" : "nombre" in o && o.nombre ? o.tipo === "vector" || o.tipo === "campo" ? `\\vec{${o.nombre}}` : o.nombre : lineaEspacioALatex(o.linea);
function secciones(escena: Escena3D, { examen, pendiente }: EstadoExamen, colores: (i: number) => string): Seccion[] {
  if (!examen) return [{ prosa: pendiente ?? "", color: null, filas: [] }];
  return examen.secciones.flatMap((s): Seccion[] => {
    const comun = { filas: filasDe(s) };
    if (s.clase === "pareja") return [{ ...comun, titulo: s.titulo ?? (s.entre ?? []).map((i) => nombreDeObjeto(escena.objetos[i])).join(",\\quad "), color: null }];
    if (s.clase === "tangente") {
      const tangente = escena.tangentes[s.indice];
      return tangente ? [{ ...comun, prosa: t().espacio.nombres[tangente.normal ? "rectaNormal" : "tangente"], color: colores(tangente.estilo?.color ?? escena.objetos.length + s.indice) }] : [];
    }
    const o = escena.objetos[s.indice];
    return o ? [{ ...comun, titulo: lineaEspacioALatex(o.linea), color: colores(o.estilo?.color ?? s.indice) }] : [];
  });
}

/** El chip ⓘ de `_graph3d`. */
export function montarInfoEspacio(
  plugin: PluginConAjustes, wrap: HTMLElement, ctx: MarkdownPostProcessorContext, lado: number,
  leer: () => { escena: Escena3D; estado: EstadoExamen }, colores: (i: number) => string, alCambiar: (abierto: boolean) => void,
): { cerrar: () => void; refrescar: () => void } {
  return montarInfoSecciones(plugin, wrap, ctx, lado, t().espacio.chip, () => {
    const { escena, estado } = leer();
    return secciones(escena, estado, colores);
  }, alCambiar);
}
