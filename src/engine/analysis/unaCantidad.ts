// Ecuaciones en las que `x` e `y` solo aparecen juntas, como `xy` en `tan(xy) = cot(xy)`: se resuelve con una letra
// en su lugar, que da los valores exactos con sus polos ya descartados, y cada valor es una curva.

import { type E, PI, clave, conHijos, div, esNum, fun, hijos, igualE, letrasDe, menos, num, prod, sim, contiene } from "../../expresiones/arbol";
import { simple } from "../../expresiones/ceros";
import { type Solucion, resolver } from "../../expresiones/ecuacion";
import { latex } from "../../expresiones/escribir";

const LETRA = "t", CANTIDADES = 4, CURVAS = 12;

const conDos = (e: E): boolean => letrasDe(e).length === 2;
/** Las partes más pequeñas en las que ya están las dos letras. */
function minimas(e: E): E[] {
  const dentro = hijos(e).filter(conDos);
  return dentro.length ? dentro.flatMap(minimas) : conDos(e) ? [e] : [];
}

function sustituir(e: E, u: E): E {
  if (igualE(e, u)) return sim(LETRA);
  if (conDos(e) && !hijos(e).some(conDos)) {
    const k = simple(div(e, u));
    if (!letrasDe(k).length) return prod(k, sim(LETRA));
  }
  return conHijos(e, (h) => sustituir(h, u));
}

/** Con una potencia entera o una fracción de `t` ya basta el trazado normal. */
const compuesta = (h: E): boolean => (h.t === "fun" && contiene(h, LETRA)) || (h.t === "pot" && (contiene(h.e, LETRA) || (h.e.t === "num" && h.e.v.d !== 1n && contiene(h.b, LETRA)))) || hijos(h).some(compuesta);

function curvaDe(u: E, z: Solucion): E {
  const v = z.v ?? num(Math.round(z.n * 1e12), 1e12), d = simple(menos(u, v));
  return z.periodo ? fun("sin", simple(div(prod(PI, d), z.periodo))) : d;
}

/** Cada curva como una expresión que vale cero en ella, o `null` si no se conocen todas. */
export function enUnaCantidad(e: E): E[] | null {
  const vistas = new Set<string>();
  for (const u of minimas(e)) {
    if (esNum(u, 0) || vistas.has(clave(u)) || vistas.size >= CANTIDADES) continue;
    vistas.add(clave(u));
    const h = sustituir(e, u);
    if (letrasDe(h).join() !== LETRA || !compuesta(h)) continue;
    const r = resolver(`${latex(h)}=0`, { letra: LETRA, conPasos: false });
    if (r.estado === "todas" || r.estado === "ninguna" || r.estado === "vacia") return r.ventana || r.notas.includes("puedeFaltar") ? null : [];
    if (r.estado !== "soluciones" || r.ventana || r.notas.includes("puedeFaltar") || r.soluciones.length > CURVAS || r.soluciones.some((z) => z.condiciones.length)) return null;
    return r.soluciones.map((z) => curvaDe(u, z));
  }
  return null;
}
