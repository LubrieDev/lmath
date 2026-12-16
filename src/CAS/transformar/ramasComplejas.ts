import { type Dictamen, type IntervaloExacto } from "./contrato";
import { type Racional, CERO } from "../../math/racional";
import { RecursosExactos, FalloProveedor, type OpcionesExactas } from "./exactos/recursos";

export interface RegionCompleja { readonly real: IntervaloExacto; readonly imaginaria: IntervaloExacto }
export type OperacionCompleja = { readonly funcion: "log-principal" | "raiz-principal" }
  | { readonly funcion: "potencia-principal"; readonly exponente: Racional };
export type ConsultaCompleja = "definida" | "continua" | "holomorfa";
export interface DictamenComplejo {
  readonly estado: "analizada" | "entrada-invalida" | "presupuesto" | "cancelado" | "no-soportado";
  readonly dictamen: Dictamen;
  readonly rama: "principal";
  readonly motivo?: string;
}
function validar(i: IntervaloExacto, r: RecursosExactos): void {
  for (const e of [i.inferior, i.superior]) if (e) {
    r.entrada(e.valor);
    if (typeof e.cerrado !== "boolean") throw new FalloProveedor("entrada-invalida", "extremo de región");
  }
  if (i.inferior && i.superior) {
    const orden = r.comparar(i.inferior.valor, i.superior.valor);
    if (orden > 0 || (orden === 0 && (!i.inferior.cerrado || !i.superior.cerrado)))
      throw new FalloProveedor("entrada-invalida", "región vacía");
  }
}
function contieneCero(i: IntervaloExacto): boolean {
  const a = i.inferior, b = i.superior;
  return (!a || a.valor.n < 0n || (a.valor.n === 0n && a.cerrado)) &&
    (!b || b.valor.n > 0n || (b.valor.n === 0n && b.cerrado));
}
function soloCero(i: IntervaloExacto): boolean {
  return !!i.inferior?.cerrado && !!i.superior?.cerrado && i.inferior.valor.n === 0n && i.superior.valor.n === 0n;
}

/** Consulta de la rama principal, separada del AST real. Log usa Arg en (-π,π]
 * y está definido fuera de cero; sqrt incluye cero. Fuera del corte (-∞,0]
 * ambas son holomorfas. No demuestra identidades entre ramas ni crea valores
 * complejos aceptables por las inferencias reales.
 * Potencia no entera significa exp(q Log(z)), sin extensión al origen. */
export function consultarRamaCompleja(op: OperacionCompleja, region: RegionCompleja, consulta: ConsultaCompleja,
  opciones: OpcionesExactas = {}): DictamenComplejo {
  try {
    const r = new RecursosExactos({ ...opciones, presupuesto: { bits: 512, ...opciones.presupuesto } });
    validar(region.real, r); validar(region.imaginaria, r);
    if (!["definida", "continua", "holomorfa"].includes(consulta)) throw new FalloProveedor("entrada-invalida", "consulta compleja");
    const cr = contieneCero(region.real), ci = contieneCero(region.imaginaria);
    const origenPosible = cr && ci, soloOrigen = soloCero(region.real) && soloCero(region.imaginaria);
    const sinCero: Dictamen = !origenPosible ? "demostrado" : soloOrigen ? "refutado" : "desconocido";
    let dictamen: Dictamen;
    if (op.funcion === "potencia-principal" && r.entrada(op.exponente).d === 1n) {
      // Polinomio para entero positivo; 0^0 permanece fuera del dominio.
      dictamen = op.exponente.n > 0n ? "demostrado" : sinCero;
    } else {
      if (!["log-principal", "raiz-principal", "potencia-principal"].includes(op.funcion))
        throw new FalloProveedor("no-soportado", "rama compleja");
      if (consulta === "definida") dictamen = op.funcion === "raiz-principal" ? "demostrado" : sinCero;
      else {
        // sqrt es continua en cero pero no holomorfa allí. En un punto
        // negativo del corte hay salto de rama, aun con Im(z)=0 como región.
        const incluyeOrigen = !(op.funcion === "raiz-principal" && consulta === "continua");
        const inferior = region.real.inferior, superior = region.real.superior;
        const puedeNegativo = !inferior || r.comparar(inferior.valor, CERO) < 0;
        const todoNegativo = !!superior && (superior.valor.n < 0n || (superior.valor.n === 0n && !superior.cerrado));
        const todoNoPositivo = !!superior && superior.valor.n <= 0n;
        const tocaCorte = ci && (puedeNegativo || (incluyeOrigen && cr));
        const soloCorte = soloCero(region.imaginaria) && (incluyeOrigen ? todoNoPositivo : todoNegativo);
        dictamen = !tocaCorte ? "demostrado" : soloCorte ? "refutado" : "desconocido";
      }
    }
    r.paso(0);
    return { estado: "analizada", dictamen, rama: "principal" };
  } catch (e) {
    if (!(e instanceof FalloProveedor)) throw e;
    return { estado: e.estado, dictamen: "desconocido", rama: "principal", motivo: e.motivo };
  }
}
