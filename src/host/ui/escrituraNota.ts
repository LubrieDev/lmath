import { MarkdownView, Notice, TFile, type App } from "obsidian";
import { t } from "../../i18n";
import { insertarBloqueDebajo, leerSeccion, reescribirSeccion, type SeccionLeida } from "../reescrituraBloque";
import { textoEnMemoria } from "../textoEnMemoria";

/** Obsidian tarda dos segundos en guardar lo tecleado; hasta entonces el fichero dice otra cosa que la nota. */
async function guardarAbiertas(app: App, ruta: string): Promise<void> {
  for (const { view } of app.workspace.getLeavesOfType("markdown")) if (view instanceof MarkdownView && view.file?.path === ruta) await view.save();
}

/** Devuelve si había dónde escribir. */
async function procesarTexto(app: App, ruta: string, cambiar: (texto: string) => string): Promise<boolean> {
  const memoria = textoEnMemoria(ruta);
  if (memoria) {
    const antes = memoria.leer(), nuevo = cambiar(antes);
    if (nuevo !== antes) memoria.escribir(nuevo);
    return true;
  }
  const fichero = app.vault.getAbstractFileByPath(ruta);
  if (!(fichero instanceof TFile)) { new Notice(t().menuBloque.sinNota); return false; }
  await guardarAbiertas(app, ruta);
  await app.vault.process(fichero, cambiar);
  return true;
}

/** Dos lecturas del mismo bloque, sin contar sangrías. */
function mismaSeccion(a: SeccionLeida, b: SeccionLeida): boolean {
  const limpia = (s: string) => s.split(/\r?\n/).map((l) => l.trim()).join("\n").trim();
  return a.cabecera === b.cabecera && limpia(a.source) === limpia(b.source);
}

/**
 * Cambia en la nota el bloque que abre en `linea`, solo si sigue diciendo `previa`. Devuelve lo que
 * quedó escrito, o `null` si no se escribió (el motivo ya se ha avisado).
 */
export async function escribirSeccion(
  app: App, ruta: string, linea: number, modo: string, previa: SeccionLeida, pedida: SeccionLeida,
): Promise<{ seccion: SeccionLeida | null; ajena: boolean }> {
  let leida: SeccionLeida | null = null;
  const habia = await procesarTexto(app, ruta, (texto) => {
    const antes = leerSeccion(texto, linea, modo);
    const nuevo = antes && mismaSeccion(antes, previa)
      ? reescribirSeccion(texto, linea, modo, {
        cabecera: pedida.cabecera === previa.cabecera ? undefined : pedida.cabecera,
        cuerpo: pedida.source === previa.source ? undefined : pedida.source,
      }) : null;
    leida = nuevo === null ? null : leerSeccion(nuevo, linea, modo);
    return nuevo ?? texto;
  });
  if (!habia) return { seccion: null, ajena: false };
  if (!leida) new Notice(t().menuBloque.noEscrito);
  return { seccion: leida, ajena: leida === null };
}

/** Añade un bloque a la nota, debajo del que abre en `linea`. Devuelve si se escribió. */
export async function insertarBloque(
  app: App, ruta: string, linea: number, modo: string, previa: SeccionLeida, nuevo: SeccionLeida,
): Promise<boolean> {
  let escrito = false;
  const habia = await procesarTexto(app, ruta, (texto) => {
    const antes = leerSeccion(texto, linea, modo);
    const resultado = antes && mismaSeccion(antes, previa) ? insertarBloqueDebajo(texto, linea, modo, nuevo) : null;
    escrito = resultado !== null;
    return resultado ?? texto;
  });
  if (habia && !escrito) new Notice(t().menuBloque.noEscrito);
  return escrito;
}
