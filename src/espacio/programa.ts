import { leerProgramaNumerico } from "../CAS/api";

export type Programa = NonNullable<ReturnType<typeof leerProgramaNumerico>>;

export const leerPrograma = (texto: string): Programa | null => {
  try { return leerProgramaNumerico(texto); } catch { return null; }
};

export function transformar(p: Programa, cambio: (p: Programa) => Programa | null): Programa {
  const nuevo = cambio(p);
  if (nuevo) return nuevo;
  const dentro = (q: Programa): Programa => transformar(q, cambio);
  switch (p.clase) {
    case "unaria": return { ...p, argumento: dentro(p.argumento) };
    case "binaria": return { ...p, izquierda: dentro(p.izquierda), derecha: dentro(p.derecha) };
    case "funcion": return { ...p, argumentos: p.argumentos.map(dentro) };
    default: return p;
  }
}

export function escribir(p: Programa): string {
  switch (p.clase) {
    case "numero": return p.valor < 0 ? `(${p.valor})` : String(p.valor);
    case "nombre": return p.nombre;
    case "unaria": return `(${p.operador}${escribir(p.argumento)})`;
    case "binaria": return `(${escribir(p.izquierda)}${p.operador === "mod" ? " mod " : p.operador}${escribir(p.derecha)})`;
    case "funcion": return `${p.nombre}(${p.argumentos.map(escribir).join(",")})`;
  }
}
