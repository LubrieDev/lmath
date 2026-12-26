import { calcularCaja, componerPiezas, type Pieza3D } from "./composicion";
import type { Caja, Escena3D, Rango } from "./contratos";

/** Lo que hay que calcular para dibujar una escena; sale y vuelve de un worker, así que solo lleva datos. */
export interface Encargo3D {
  readonly escena: Escena3D;
  readonly limites: readonly (Rango | null)[] | null;
  /** La caja se conserva mientras se arrastra un deslizador, salvo que el dibujo se salga entero; `null` la calcula de nuevo. */
  readonly caja: Caja | null;
  readonly rapido: boolean;
}
export interface Composicion3D {
  readonly caja: Caja;
  readonly piezas: readonly Pieza3D[];
}

export const seVe = (p: Pieza3D): boolean => p.clase === "superficie" ? p.malla.indices.length > 0 : p.clase !== "curva" || p.tramos.length > 0;

/** Lo que vuelve de un worker son copias: cada pieza recupera el objeto de la escena del que salió. */
export function conObjetosDe(escena: Escena3D, c: Composicion3D): Composicion3D {
  const porTexto = new Map(escena.objetos.map((o) => [JSON.stringify(o), o]));
  return { ...c, piezas: c.piezas.map((p) => p.objeto ? { ...p, objeto: porTexto.get(JSON.stringify(p.objeto)) ?? p.objeto } : p) };
}

/** Cede el turno de vez en cuando: quien la recorre puede abandonarla a medias. */
export function* componer(e: Encargo3D): Generator<void, Composicion3D> {
  let caja = e.caja ?? calcularCaja(e.escena, e.limites);
  yield;
  let piezas = yield* componerPiezas(e.escena, caja, e.rapido);
  if (e.caja && !piezas.some(seVe)) {
    caja = calcularCaja(e.escena, e.limites);
    piezas = yield* componerPiezas(e.escena, caja, e.rapido);
  }
  return { caja, piezas };
}
