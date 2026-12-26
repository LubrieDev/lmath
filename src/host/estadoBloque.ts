import type { LimitesVista } from "../engine/contracts";
import type { EstadoAlgoritmo } from "./blocks/algoritmo";
import type { EstadoTensor } from "./blocks/tensor";
import type { PanelFila } from "./ui/filaCuaderno";

/** Lo que el bloque enseñaba al escribir en su nota: Obsidian lo rehace y sin esto volvería al inicio. */
export interface EstadoBloque {
  /** `null` si nadie la movió: la figura nueva se encuadra sola. */
  readonly vista: LimitesVista | null;
  readonly plegado: boolean;
  readonly valores: ReadonlyMap<string, number>;
  /** La curva elegida del plano, por su posición. */
  readonly seleccion?: number;
  readonly menu?: MenuAbierto | null;
  /** Desde dónde se miraba la escena de un bloque 3D. */
  readonly mirada?: Mirada;
  readonly algoritmo?: EstadoAlgoritmo;
  readonly tensor?: EstadoTensor;
  /** Lo que cada línea de un bloque `_algebra` tenía abierto debajo, y el botón que se acaba de pulsar. */
  readonly cuaderno?: { readonly abiertas: ReadonlyMap<number, PanelFila | null>; readonly foco: { readonly fila: number; readonly clave: string } };
}

export interface Mirada { readonly acimut: number; readonly elevacion: number; readonly zoom: number; readonly centro: readonly [number, number, number] }

/** El menú desde el que se escribió en la nota: sigue abierto cuando el bloque se rehace. */
export interface MenuAbierto {
  readonly clave: string;
  readonly origen: { readonly x: number; readonly y: number };
  /** La opción que llevó a esta lista, si no es la primera del menú. */
  readonly rama: number | null;
  readonly scroll: number;
  /** La opción elegida con el teclado, para seguir desde ella. */
  readonly foco: number | null;
}

const VIGENCIA_MS = 3000;
const pendientes = new Map<string, { estado: EstadoBloque; caduca: number }>();
let menuEnUso: MenuAbierto | null = null;
const claveDe = (ruta: string, source: string): string => `${ruta}\n${source.trim()}`;

export function guardarEstado(ruta: string, source: string, estado: EstadoBloque): void {
  for (const [clave, { caduca }] of pendientes) if (caduca < Date.now()) pendientes.delete(clave);
  pendientes.set(claveDe(ruta, source), { estado: { ...estado, menu: menuEnUso }, caduca: Date.now() + VIGENCIA_MS });
}

/** No se consume al leerlo: edición y lectura pueden montar el mismo bloque a la vez. */
export function recuperarEstado(ruta: string, source: string): EstadoBloque | null {
  const p = pendientes.get(claveDe(ruta, source));
  return p && p.caduca >= Date.now() ? p.estado : null;
}

/** Lo que `accion` guarde del bloque recordará también el menú. */
export function escribirDesdeMenu(menu: MenuAbierto, accion: () => void): void {
  menuEnUso = menu;
  try { accion(); } finally { menuEnUso = null; }
}

export function olvidarMenu(ruta: string, source: string): void {
  const clave = claveDe(ruta, source), p = pendientes.get(clave);
  if (p?.estado.menu) pendientes.set(clave, { ...p, estado: { ...p.estado, menu: null } });
}
