/** Triángulos rectángulos que se parten por la hipotenusa: los de un nivel son hijos de los del anterior. */
const tablas = new Map<number, Int16Array>();

function tablaDe(lado: number): Int16Array {
  const previa = tablas.get(lado);
  if (previa) return previa;
  const n = 2 * lado * lado - 2, tabla = new Int16Array(4 * n);
  for (let i = 0; i < n; i++) {
    let id = i + 2, ax = 0, ay = 0, bx = 0, by = 0, cx = 0, cy = 0;
    if (id & 1) bx = by = cx = lado; else ax = ay = cy = lado;
    while ((id >>= 1) > 1) {
      const mx = (ax + bx) >> 1, my = (ay + by) >> 1;
      if (id & 1) { bx = ax; by = ay; ax = cx; ay = cy; } else { ax = bx; ay = by; bx = cx; by = cy; }
      cx = mx; cy = my;
    }
    tabla.set([ax, ay, bx, by], 4 * i);
  }
  tablas.set(lado, tabla);
  return tabla;
}

/**
 * Reparte triángulos sobre una rejilla de `lado` celdas (potencia de dos): finos donde `error` pasa
 * de `tolerancia` y gruesos en lo demás. El error de cada punto medio incluye el de sus
 * descendientes, así que dos triángulos vecinos siempre coinciden en su arista y no quedan grietas.
 * `error` recibe los índices de los dos extremos de una arista y el de su punto medio.
 */
export function triangular(
  lado: number, error: (a: number, b: number, medio: number) => number, tolerancia: number,
  cerrada: { readonly a: boolean; readonly b: boolean } = { a: false, b: false },
): Uint32Array {
  const m = lado + 1, tabla = tablaDe(lado), n = tabla.length / 4, padres = n - lado * lado, errores = new Float32Array(m * m);
  const acumular = (propio: boolean): void => {
    for (let i = n - 1; i >= 0; i--) {
      const ax = tabla[4 * i], ay = tabla[4 * i + 1], bx = tabla[4 * i + 2], by = tabla[4 * i + 3];
      const mx = (ax + bx) >> 1, my = (ay + by) >> 1, cx = mx + my - ay, cy = my + ax - mx, medio = my * m + mx;
      let e = errores[medio];
      if (propio) e = Math.max(e, error(ay * m + ax, by * m + bx, medio));
      if (i < padres) e = Math.max(e, errores[((ay + cy) >> 1) * m + ((ax + cx) >> 1)], errores[((by + cy) >> 1) * m + ((bx + cx) >> 1)]);
      errores[medio] = e;
    }
  };
  acumular(true);
  // Los dos bordes que se pegan al cerrar la superficie han de partirse por los mismos puntos.
  if (cerrada.a || cerrada.b) for (let vez = 0; vez < 2; vez++) {
    for (let i = 0; i < m; i++) for (const [p, q] of [...(cerrada.a ? [[i * m, i * m + lado]] : []), ...(cerrada.b ? [[i, lado * m + i]] : [])])
      errores[p] = errores[q] = Math.max(errores[p], errores[q]);
    acumular(false);
  }
  const salida: number[] = [];
  const partir = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number): void => {
    const mx = (ax + bx) >> 1, my = (ay + by) >> 1;
    if (Math.abs(ax - cx) + Math.abs(ay - cy) > 1 && errores[my * m + mx] > tolerancia) {
      partir(cx, cy, ax, ay, mx, my);
      partir(bx, by, cx, cy, mx, my);
    } else salida.push(ay * m + ax, by * m + bx, cy * m + cx);
  };
  partir(0, 0, lado, lado, lado, 0);
  partir(lado, lado, 0, 0, 0, lado);
  return Uint32Array.from(salida);
}

export const potenciaDeDos = (n: number): number => 2 ** Math.ceil(Math.log2(Math.max(2, n)));
