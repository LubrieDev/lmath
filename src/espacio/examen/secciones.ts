import type { NombreCorte, Paso } from "../../desarrollo/contratos";
import type { Vec3 } from "../contratos";
import { constanteP, escalarP, gradoP, poliLatex, restaP, valorP, coeficiente, type Poli } from "./algebra";
import type { Dato } from "./contratos";
import type { Cuadrica } from "./cuadrica";
import type { Plano } from "./medidas";
import {
  absoluto, cifra, combinacionLatex, conCoeficiente, deFraccion, entero, entre, igualA, mas, medida, menos, opuesto, por, raiz, seAnula, seEscribe, signoIgual, soloFraccion, sumandos, sumarTodos,
  ternaMedida, type Numero,
} from "./numero";
import {
  deEnteros, desplazada, direccionSimple, escalarDesarrollado, escalarV, escribible, esNuloV, modulo, moduloDesarrollado, productoCruz, productoEscalar, rectaLatex, restaV, terna, type Terna,
} from "./vector";

export interface RectaN { readonly en: Terna; readonly dir: Terna }
export interface Seccion {
  /** `null` si no hay puntos comunes. */
  readonly corte: NombreCorte | null;
  readonly tangente?: true;
  readonly datos: readonly Dato[];
  readonly pasos: readonly Paso[];
  /** Puntos del corte, para ver si caen en la parte dibujada. */
  readonly muestras: readonly Vec3[];
}

const V = ["x", "y", "z"] as const, DOS = entero(2), CUATRO = entero(4), CERO = entero(0);
const EJES = [deEnteros(1, 0, 0), deEnteros(0, 1, 0), deEnteros(0, 0, 1)] as const;
export const casosLatex = (t: readonly string[]): string => t.length === 1 ? t[0] : `\\begin{cases}${t.join("\\\\ ")}\\end{cases}`;
export const sumaV = (a: Terna, b: Terna): Terna => terna((i) => mas(a[i], b[i]));
export const vecDe = (p: Terna): Vec3 => [p[0].n, p[1].n, p[2].n];
export const igualTerna = (p: Terna): string => `${escribible(p) ? "=" : ""}${ternaMedida(p)}`;
export const planoOrdenado = (n: Terna, k: Numero): string => { const t = combinacionLatex(n.map((v, i) => [v, V[i]] as const)); return `${t}${signoIgual(...n, k)}${cifra(k)}`; };

const esEntero = (v: Numero): boolean => { const f = v.x && soloFraccion(v.x); return !!f && f.d === 1n; };
/** El plano con su normal reducida. */
export function reducido(n: Terna, k: Numero): Plano {
  const s = direccionSimple(n), i = n.findIndex((v) => !seAnula(v)) as 0 | 1 | 2, kk = por(k, entre(s[i], n[i]));
  return { normal: s, independiente: kk, tex: planoOrdenado(s, kk) };
}
/** Un punto del plano, mejor si es de coordenadas enteras. */
export function puntoDelPlano({ normal: n, independiente: k }: Plano): Terna {
  const cortes = ([2, 1, 0] as const).filter((i) => !seAnula(n[i])).map((i) => terna((j) => i === j ? entre(k, n[i]) : CERO));
  return cortes.find((p) => p.every(esEntero)) ?? cortes[0];
}

/** `x=1+2\cos t-\sin t`. */
export function curvaLatex(p: Terna, partes: readonly (readonly [Terna, string])[]): string {
  const todas = [p, ...partes.map(([v]) => v)];
  return V.map((v, i) => `${v}${signoIgual(...todas.map((q) => q[i]))}${sumandos([...(seAnula(p[i]) ? [] : [cifra(p[i])]), ...partes.filter(([d]) => !seAnula(d[i])).map(([d, l]) => conCoeficiente(d[i], l))])}`).join(",\\;");
}
const TRAMOS = Array.from({ length: 41 }, (_, i) => Math.sinh((i - 20) / 5));
export const muestrasDeRecta = ({ en, dir }: RectaN): Vec3[] => {
  const largo = modulo(dir).n;
  return TRAMOS.map((s) => en.map((v, i) => v.n + s * dir[i].n / largo) as unknown as Vec3);
};
const muestrasDe = (centro: Terna, a: Terna, b: Terna, f: (t: number) => readonly [number, number]): Vec3[] =>
  TRAMOS.map((_, i) => { const [s, t] = f(i / TRAMOS.length); return centro.map((v, e) => v.n + s * a[e].n + t * b[e].n) as unknown as Vec3; });

interface Base { readonly u: Terna; readonly v: Terna; readonly A: Numero; readonly B: Numero; readonly C: Numero }
/** Dos direcciones perpendiculares del plano en las que la sección no tiene término cruzado. */
function ejesDelPlano(n: Terna, forma: (a: Terna, b: Terna) => Numero): Base {
  const con = (u: Terna, v: Terna): Base => ({ u, v, A: forma(u, u), B: forma(v, v), C: por(DOS, forma(u, v)) });
  const paralelo = n.findIndex((_, i) => seAnula(n[(i + 1) % 3]) && seAnula(n[(i + 2) % 3]));
  const bases: Base[] = paralelo >= 0 ? [con(...(EJES.filter((_, i) => i !== paralelo) as [Terna, Terna]))]
    : [EJES[2], EJES[0], EJES[1]].map((e) => { const u = direccionSimple(productoCruz(n, e)); return con(u, direccionSimple(productoCruz(n, u))); });
  const limpia = bases.find((b) => seAnula(b.C));
  if (limpia) return limpia;
  const { u, v, A, B, C } = bases[0], p = productoEscalar(u, u), q = productoEscalar(v, v);
  const suma = mas(entre(A, p), entre(B, q)), det = entre(menos(por(CUATRO, por(A, B)), por(C, C)), por(CUATRO, por(p, q)));
  const l = entre(mas(suma, raiz(menos(por(suma, suma), por(CUATRO, det)))), DOS);
  const uno = direccionSimple(sumaV(escalarV(u, entre(C, DOS)), escalarV(v, menos(por(l, p), A)))), otro = direccionSimple(productoCruz(n, uno));
  return { ...con(uno, otro), C: CERO };
}

/** El corte de una superficie de segundo grado con un plano. */
export function seccionPlana(F: Poli, q: Cuadrica, textos: readonly string[], plano: Plano): Seccion {
  const { normal: n } = plano, apertura: Paso = { apartado: "interseccion", tex: casosLatex(textos) };
  if (q.nombre === "esfera") return seccionEsferica(q, plano, apertura);
  const c = (e: Record<string, number>): Numero => coeficiente(F, e);
  const cuadratica = (a: Terna, b: Terna): Numero => sumarTodos([0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => por(i === j ? c({ [V[i]]: 2 }) : entre(c({ [V[i]]: 1, [V[j]]: 1 }), DOS), por(a[i], b[j])))));
  const lineal = terna((i) => c({ [V[i]]: 1 })), { u, v, A, B } = ejesDelPlano(n, cuadratica), P = puntoDelPlano(plano);
  const D = mas(por(DOS, cuadratica(P, u)), productoEscalar(lineal, u)), E = mas(por(DOS, cuadratica(P, v)), productoEscalar(lineal, v)), G = valorP(F, new Map(V.map((l, i) => [l as string, P[i]])));
  const pasos: Paso[] = [
    apertura, { reglas: ["direccionesPlano"], tex: `\\vec{u}${igualTerna(u)},\\quad \\vec{v}${igualTerna(v)}` },
    { reglas: ["parametricas"], formulas: ["X=P+s\\,\\vec{u}+t\\,\\vec{v}"], tex: curvaLatex(P, [[u, "s"], [v, "t"]]) },
  ];
  const en = (s: Numero, t: Numero): Terna => sumaV(P, sumaV(escalarV(u, s), escalarV(v, t)));
  const terminos = [[A, "s^{2}"], [B, "t^{2}"], [D, "s"], [E, "t"]] as const, ecuacion = combinacionLatex(terminos), nula = [A, B, D, E].every(seAnula);
  const sustituida = nula ? seAnula(G) ? "0=0" : `${cifra(G)}\\neq 0` : `${ecuacion}${signoIgual(A, B, D, E, G)}${cifra(opuesto(G))}`;
  const cerrar = (corte: NombreCorte | null, datos: readonly Dato[], muestras: readonly Vec3[], tex: string | null, extra: readonly Paso[] = [], tangente = false): Seccion => ({
    corte, datos, muestras, ...(tangente ? { tangente } as const : {}),
    pasos: [...pasos, ...(tex === null ? [] : [{ reglas: ["simplificar"], tex, ...(corte ? { corte } : {}) } as Paso]), ...extra],
  });
  const vacia = (): Seccion => { const ultimo = pasos.length - 1; pasos[ultimo] = { ...pasos[ultimo], aviso: "noSeCortan" }; return cerrar(null, [], [], null); };
  pasos.push({ reglas: ["sustituir"], tex: sustituida });
  if (nula) return seAnula(G) ? cerrar("plano", [], [vecDe(P)], null) : vacia();
  const enRecta = (en: Terna, dir: Terna): RectaN => ({ en: simplificarPunto(en, dir), dir: direccionSimple(dir) });
  const rectas = (corte: NombreCorte, lista: readonly RectaN[], tangente = false): Seccion =>
    cerrar(corte, lista.map(({ en: p, dir }): Dato => ({ rotulo: "parametricas", valor: rectaLatex(p, dir) })), lista.flatMap(muestrasDeRecta), lista.map(({ en: p, dir }) => rectaLatex(p, dir)).join("\\\\[4pt] "), [], tangente);

  const enLaRecta = (): Terna => seAnula(D) ? en(CERO, entre(opuesto(G), E)) : en(entre(opuesto(G), D), CERO);
  if (seAnula(A) && seAnula(B)) return rectas("recta", [enRecta(enLaRecta(), sumaV(escalarV(u, E), escalarV(v, opuesto(D))))]);
  if (seAnula(A) || seAnula(B)) {
    // `K a² + L a + M b + G = 0`, con `b` la que no va al cuadrado.
    const [K, L, M, a, b, la, lb] = seAnula(B) ? [A, D, E, u, v, "s", "t"] as const : [B, E, D, v, u, "t", "s"] as const;
    const a0 = entre(opuesto(L), por(DOS, K)), R = menos(entre(por(L, L), por(CUATRO, K)), G);
    const punto = (x: Numero, y: Numero): Terna => sumaV(P, sumaV(escalarV(a, x), escalarV(b, y)));
    if (seAnula(M)) {
      const r = entre(R, K);
      if (r.n < 0 && !seAnula(r)) { pasos.push({ reglas: ["completarCuadrado"], tex: `${desplazada(la, a0)}^{2}=${cifra(r)}` }); return vacia(); }
      const m = raiz(r);
      pasos.push({ reglas: ["formulaGeneral"], tex: (seAnula(r) ? [a0] : [mas(a0, m), menos(a0, m)]).map((x, i, l) => `${la}${l.length > 1 ? `_{${i + 1}}` : ""}${signoIgual(x)}${cifra(x)}`).join(",\\quad ") });
      return seAnula(r) ? rectas("recta", [enRecta(punto(a0, CERO), b)], true) : rectas("rectasParalelas", [mas(a0, m), menos(a0, m)].map((x) => enRecta(punto(x, CERO), b)));
    }
    const b0 = entre(R, M), abre = entre(opuesto(K), M), vertice = punto(a0, b0), parametricas = curvaLatex(vertice, [[a, "t"], [escalarV(b, abre), "t^{2}"]]);
    return cerrar("parabola", [{ rotulo: "vertice", valor: ternaMedida(vertice) }, { rotulo: "parametricas", valor: parametricas }],
      muestrasDe(vertice, a, escalarV(b, abre), (t) => [8 * t - 4, (8 * t - 4) ** 2]), `${desplazada(lb, b0).replace(/^\\left\(|\\right\)$/g, "")}=${conCoeficiente(abre, `${desplazada(la, a0)}^{2}`)}`,
      [{ reglas: ["sustituirAtras"], tex: `V${igualTerna(vertice)}` }, { reglas: ["parametricas"], tex: parametricas }]);
  }
  const s0 = entre(opuesto(D), por(DOS, A)), t0 = entre(opuesto(E), por(DOS, B)), R = menos(mas(entre(por(D, D), por(CUATRO, A)), entre(por(E, E), por(CUATRO, B))), G);
  const centro = en(s0, t0), [ps, pt] = [`${desplazada("s", s0)}^{2}`, `${desplazada("t", t0)}^{2}`];
  if (!seAnula(s0) || !seAnula(t0)) pasos.push({ reglas: ["completarCuadrado"], tex: `${combinacionLatex([[A, ps], [B, pt]])}${signoIgual(R)}${cifra(R)}` });
  if (seAnula(R)) {
    if (A.n * B.n > 0) return cerrar("unPunto", [{ rotulo: "punto", valor: ternaMedida(centro) }], [vecDe(centro)], `P${igualTerna(centro)}`, [], true);
    const m = raiz(absoluto(entre(B, A)));
    return rectas("rectasSecantes", [m, opuesto(m)].map((r) => ({ en: centro, dir: direccionSimple(sumaV(escalarV(u, r), v)) })));
  }
  const ra = entre(R, A), rb = entre(R, B);
  if (ra.n < 0 && rb.n < 0) return vacia();
  const uno = `${combinacionLatex([[entre(A, R), ps], [entre(B, R), pt]])}=1`, eje = (w: Terna, r: Numero): Numero => raiz(absoluto(por(productoEscalar(w, w), r))), [a, b] = [eje(u, ra), eje(v, rb)];
  const centrado: Dato = { rotulo: "centro", valor: ternaMedida(centro) }, vuelta: Paso = { reglas: ["sustituirAtras"], tex: `C${igualTerna(centro)}` };
  if (ra.n < 0 || rb.n < 0) {
    const [real, w, r] = ra.n > 0 ? [a, u, ra] : [b, v, rb], pasoV = escalarV(w, raiz(r)), vertices = [sumaV(centro, pasoV), restaV(centro, pasoV)];
    return cerrar("hiperbola", [centrado, { rotulo: "vertice", valor: vertices.map(ternaMedida).join(",\\;") }, { rotulo: "semiejes", valor: `${seEscribe(a) && seEscribe(b) ? "" : "\\approx "}${[real, real === a ? b : a].map(cifra).join(",\\;")}` }],
      [1, -1].flatMap((g) => muestrasDe(centro, u, v, (t) => { const h = 6 * t - 3, [p, q] = [g * Math.cosh(h), Math.sinh(h)]; return ra.n > 0 ? [p * Math.sqrt(ra.n), q * Math.sqrt(-rb.n)] : [q * Math.sqrt(-ra.n), p * Math.sqrt(rb.n)]; })), uno,
      [vuelta, { tex: vertices.map((p, i) => `V_{${i + 1}}${igualTerna(p)}`).join(",\\quad ") }]);
  }
  const redonda = seAnula(menos(por(a, a), por(b, b))), parametricas = curvaLatex(centro, [[escalarV(u, raiz(ra)), "\\cos t"], [escalarV(v, raiz(rb)), "\\sin t"]]);
  const largo = (l: string, w: string, d: Terna, r: Numero, m: Numero): string => `${l}=\\left|\\vec{${w}}\\right|\\sqrt{${cifra(r)}}=${moduloDesarrollado(d)}\\cdot\\sqrt{${cifra(r)}}${igualA(m)}`;
  return cerrar(redonda ? "circunferencia" : "elipse", [
    centrado, redonda ? { rotulo: "radio", valor: medida(a) } : { rotulo: "semiejes", valor: `${seEscribe(a) && seEscribe(b) ? "" : "\\approx "}${(a.n >= b.n ? [a, b] : [b, a]).map(cifra).join(",\\;")}` }, { rotulo: "parametricas", valor: parametricas },
  ], muestrasDe(centro, escalarV(u, raiz(ra)), escalarV(v, raiz(rb)), (t) => [Math.cos(2 * Math.PI * t), Math.sin(2 * Math.PI * t)]), uno, [
    vuelta, { reglas: [redonda ? "radio" : "modulo"], tex: redonda ? largo("r", "u", u, ra, a) : `${largo("a", "u", u, ra, a)}\\\\[4pt] ${largo("b", "v", v, rb, b)}` }, { reglas: ["parametricas"], tex: parametricas },
  ]);
}

/** El punto de la recta con una coordenada nula, si así queda más sencillo. */
export function simplificarPunto(p: Terna, d: Terna): Terna {
  if (p.every(esEntero)) return p;
  const otros = ([0, 1, 2] as const).filter((i) => !seAnula(d[i])).map((i) => { const s = entre(p[i], d[i]); return terna((j) => j === i ? CERO : menos(p[j], por(s, d[j]))); });
  return otros.find((q) => q.every(esEntero)) ?? (escribible(p) ? p : otros.find(escribible) ?? p);
}

function seccionEsferica({ centro, radio }: Cuadrica, { normal: n, independiente: k }: Plano, apertura: Paso): Seccion {
  const C = centro!, R = radio!, resta = menos(productoEscalar(n, C), k), nn = productoEscalar(n, n), d = entre(absoluto(resta), raiz(nn)), pie = restaV(C, escalarV(n, entre(resta, nn)));
  const cola = seAnula(k) ? "" : `${k.n < 0 ? "+" : "-"}${cifra(absoluto(k))}`, r2 = menos(por(R, R), por(d, d));
  const pasos: Paso[] = [
    apertura, { tex: `C${igualTerna(C)},\\quad R${signoIgual(R)}${cifra(R)},\\quad \\vec{n}${igualTerna(n)}` },
    { reglas: ["distancia"], formulas: ["d=\\frac{\\left|\\vec{n}\\cdot C-k\\right|}{\\left|\\vec{n}\\right|}"], tex: `d=\\frac{\\left|${escalarDesarrollado(n, C)}${cola}\\right|}{${moduloDesarrollado(n)}}${igualA(d)}` },
  ];
  const paso = { reglas: ["pie"] as const, formulas: ["Q=C-\\frac{\\vec{n}\\cdot C-k}{\\left|\\vec{n}\\right|^{2}}\\,\\vec{n}"] };
  if (seAnula(r2)) return { corte: "unPunto", tangente: true, datos: [{ rotulo: "punto", valor: ternaMedida(pie) }], muestras: [vecDe(pie)], pasos: [...pasos, { tex: "d=R", aviso: "tangentes" }, { ...paso, tex: `Q${igualTerna(pie)}`, corte: "unPunto" }] };
  if (r2.n < 0) return { corte: null, datos: [], muestras: [], pasos: [...pasos, { tex: `d>R`, aviso: "noSeCortan" }] };
  const r = raiz(r2), { u, v } = ejesDelPlano(n, productoEscalar), [a, b] = [u, v].map((w) => escalarV(w, raiz(entre(r2, productoEscalar(w, w)))));
  const parametricas = curvaLatex(pie, [[a, "\\cos t"], [b, "\\sin t"]]);
  return {
    corte: "circunferencia", datos: [{ rotulo: "centro", valor: ternaMedida(pie) }, { rotulo: "radio", valor: medida(r) }, { rotulo: "parametricas", valor: parametricas }],
    muestras: muestrasDe(pie, a, b, (t) => [Math.cos(2 * Math.PI * t), Math.sin(2 * Math.PI * t)]),
    pasos: [
      ...pasos, ...(esNuloV(restaV(pie, C)) ? [{ tex: "Q=C" }] : [{ ...paso, tex: `Q${igualTerna(pie)}` }]),
      { reglas: ["radio"], formulas: ["r^{2}=R^{2}-d^{2}"], tex: `r=\\sqrt{${cifra(por(R, R))}-${cifra(por(d, d))}}${igualA(r)}`, corte: "circunferencia" }, { reglas: ["parametricas"], tex: parametricas },
    ],
  };
}

const MONOMIOS = [{ x: 2 }, { y: 2 }, { z: 2 }, { x: 1, y: 1 }, { x: 1, z: 1 }, { y: 1, z: 1 }] as const;
/** Las combinaciones `F - λG` en las que desaparece algún término de segundo grado. */
export function combinaciones(F: Poli, G: Poli): { readonly k: Numero; readonly resta: Poli }[] {
  const vistas: Numero[] = [];
  for (const m of MONOMIOS) {
    const a = coeficiente(F, m), b = coeficiente(G, m);
    if (seAnula(a) || seAnula(b)) continue;
    const k = entre(a, b);
    if (k.x && !vistas.some((w) => seAnula(menos(w, k)))) vistas.push(k);
  }
  return vistas.map((k) => ({ k, resta: restaP(F, escalarP(G, k.x!)) })).sort((a, b) => gradoP(a.resta) - gradoP(b.resta));
}
/** `x^2+y^2+z^2=9`: el término suelto, al otro lado. */
export function ecuacionLatex(F: Poli): string {
  const suelto = coeficiente(F, {}), giro = F.length && F.every((t) => t.c[0]?.s[0]?.c.n < 0n || t.m.length === 0) ? deFraccion({ n: -1n, d: 1n }) : null, P = giro ? escalarP(F, giro) : F, k = giro ? opuesto(suelto) : suelto;
  return k.x ? `${poliLatex(restaP(P, constanteP(k.x)))}=${cifra(opuesto(k))}` : `${poliLatex(P)}=0`;
}
