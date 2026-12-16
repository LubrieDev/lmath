/** Peso conservador de datos retenidos/transportados, NO bytes reales del heap.
 * Cuenta referencias repetidas como copias; acepta DAG y rechaza ciclos. Se
 * comprueba antes de clonar o construir claves de caché. */
export function medirDatos(valor: unknown, maxBytes = 16 * 1024 * 1024): number {
  const activos = new Set<object>();
  const pila: Array<{ valor: unknown; nivel: number; salir?: boolean }> = [{ valor, nivel: 0 }];
  let bytes = 0, celdas = 0;
  const sumar = (n: number): void => {
    bytes += n;
    if (bytes > maxBytes) throw new Error("presupuesto de datos: bytes");
  };
  while (pila.length) {
    const tarea = pila.pop()!, v = tarea.valor;
    if (tarea.salir) { activos.delete(v as object); continue; }
    if (++celdas > 250000 || tarea.nivel > 128) throw new Error("presupuesto de datos: estructura");
    if (v === null || v === undefined || typeof v === "boolean" || typeof v === "number") { sumar(16); continue; }
    if (typeof v === "string") { sumar(24 + v.length * 2); continue; }
    if (typeof v === "bigint") {
      const techo = 1n << 16384n;
      if (v >= techo || v <= -techo) throw new Error("presupuesto de datos: bigint");
      sumar(32 + (v < 0n ? -v : v).toString(2).length / 8); continue;
    }
    if (typeof v !== "object" || activos.has(v)) throw new Error("datos no transportables o cíclicos");
    if (!Array.isArray(v) && Object.getPrototypeOf(v) !== Object.prototype && Object.getPrototypeOf(v) !== null)
      throw new Error("datos no planos");
    activos.add(v); sumar(64);
    pila.push({ valor: v, nivel: tarea.nivel, salir: true });
    const claves = Object.keys(v);
    if (claves.length + celdas + pila.length > 250000) throw new Error("presupuesto de datos: estructura");
    for (const k of claves) {
      const descriptor = Object.getOwnPropertyDescriptor(v, k)!;
      if (!("value" in descriptor)) throw new Error("datos con accesores");
      sumar(16 + k.length * 2);
      pila.push({ valor: descriptor.value, nivel: tarea.nivel + 1 });
    }
  }
  return Math.ceil(bytes);
}

/** Serialización tipada completa: un hash nunca decide un hit. Los valores de
 * contexto, semántica del AST, opciones y versiones forman parte de la clave. */
export function claveDatos(valor: unknown): string {
  medirDatos(valor);
  const codificar = (v: unknown): unknown => {
    if (v === undefined) return ["undefined"];
    if (typeof v === "bigint") return ["bigint", v.toString()];
    if (typeof v === "number") return ["number", Object.is(v, -0) ? "-0" : String(v)];
    if (v === null || typeof v !== "object") return [typeof v, v];
    if (Array.isArray(v)) return ["array", v.map(codificar)];
    return ["object", Object.keys(v).sort().map(k => [k, codificar((v as Record<string, unknown>)[k])])];
  };
  return JSON.stringify(codificar(valor));
}
