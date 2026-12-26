import type { BloqueComplejo, Pieza } from "./lectura";
import { binomicaLatex, conIndice, nombreLatex, nodoLatex } from "./latex";
import type { Complejo } from "./numero";

/** Un número con sitio en el plano: el escrito, o uno de los que salen de unas raíces o una ecuación. */
export interface PuntoComplejo {
  readonly id: string;
  readonly z: Complejo;
  /** Cómo se llama en el plano y en la ficha. */
  readonly tex: string;
  readonly color: number;
  readonly pieza: Pieza;
  readonly movible: boolean;
  readonly multiplicidad: number;
}

const LETRAS = ["w", "u", "v", "s", "t"];
/** Unas raíces o potencias sin nombre toman la primera letra libre del bloque. */
export function letraDe(b: BloqueComplejo, p: Pieza): string {
  if (p.nombre) return p.nombre;
  if (p.clase === "potencias" && p.nodo.t === "nombre") return p.nodo.n;
  const usadas = new Set(b.piezas.flatMap((q) => q.nombre ? [q.nombre[0]] : [])), sinNombre = b.piezas.filter((q) => (q.clase === "raices" || (q.clase === "potencias" && q.nodo.t !== "nombre")) && !q.nombre);
  const libres = LETRAS.filter((l) => !usadas.has(l));
  return libres[sinNombre.indexOf(p)] ?? "w";
}

export function puntosDe(b: BloqueComplejo): readonly PuntoComplejo[] {
  const puntos: PuntoComplejo[] = [];
  b.piezas.forEach((p, color) => {
    const poner = (k: number, z: Complejo, tex: string, multiplicidad = 1): void => {
      puntos.push({ id: `${p.fila}:${k}`, z, tex, color, pieza: p, movible: p.clase === "numero" && p.movible !== null, multiplicidad });
    };
    switch (p.clase) {
      case "numero": if (!p.medida) poner(0, p.valor, p.nombre ? nombreLatex(p.nombre) : p.operacion ? nodoLatex(p.nodo) : binomicaLatex(p.valor).tex); break;
      case "raices": { const l = letraDe(b, p); p.raices.forEach((z, k) => poner(k, z, conIndice(l, k))); break; }
      case "potencias": { const l = nombreLatex(letraDe(b, p)); p.potencias.forEach((z, k) => poner(k, z, k ? `${l}^{${k + 1}}` : l)); break; }
      case "ecuacion": {
        const rs = p.resolucion.raices;
        rs.forEach((r, k) => poner(k, r.valor, rs.length > 1 ? conIndice(p.incognita, k + 1) : nombreLatex(p.incognita), r.multiplicidad));
      }
    }
  });
  return puntos;
}
