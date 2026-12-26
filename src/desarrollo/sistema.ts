import { ecuacionALatex } from "../algebra/latex";
import { infinitasPorPeriodicidad } from "../host/info/infinitasPeriodicas";
import { solucionALatex } from "../host/info/latexSolucion";
import { ecuacionAPolinomio } from "../math/extraer";
import { esNulo, evaluar, evaluarNum, grado, normalizar, productoPol, sumaPol, type Polinomio } from "../math/polinomio";
import {
  compartenComponente, constante2, esNulo2, evaluarNum2, gradoX, gradoY, normalizar2, resta2, resultanteY, sinComponentesDe, sustituirX, sustituirY, type Polinomio2,
} from "../math/polinomio2";
import { desplegarRama, ramasDe } from "../math/ramas";
import { resolverBloque, type ResultadoBloque, type Solucion } from "../math/resolverSistema";
import { aLatexE, racionalDe } from "../math/simbolico/valorExacto";
import { evaluarConstante } from "../algebra/evaluador";
import { decimalLatex } from "../solver/valorExacto";
import type { Paso } from "./contratos";
import { despejarInversa } from "./inversas";
import {
  agrupado, aNumero, CERO, cociente, entreParentesis, escalar2, esCero, factorPrimitivo, intercambiar, negado, nombrada, polinomio2Latex, polinomioLatex, primitivo,
  racLatex, resolverEcuacion, signo, UNO, type Raiz,
} from "./polinomios";

const RELATIVA = 1e-6;
const iguales = (a: number, b: number): boolean => Math.abs(a - b) <= RELATIVA * Math.max(1, Math.abs(a), Math.abs(b));
const casos = (filas: readonly string[]): string => `\\begin{cases}${filas.join("\\\\")}\\end{cases}`;
const mcd = (a: bigint, b: bigint): bigint => b === 0n ? (a < 0n ? -a : a) : mcd(b, a % b);

interface Ecuacion { readonly p: Polinomio2; readonly tex: string; readonly conDenominador: boolean }

/** `y = f(x)` con el coeficiente de `y` constante. */
function explicita(p: Polinomio2): Polinomio | null {
  const P = normalizar2(p);
  return gradoY(P) === 1 && grado(P[1]) === 0 ? normalizar(P[0].map((c) => negado(cociente(c, P[1][0])))) : null;
}
const coeficientes = (p: Polinomio2): ReturnType<typeof negado>[] => p.flatMap((c) => [...c]).filter((k) => !esCero(k));
const independiente = (p: Polinomio2) => p[0]?.[0] ?? CERO;
/** Los términos con incógnita a la izquierda y el número a la derecha. */
function ordenada(p: Polinomio2, texto = polinomio2Latex): string {
  const k = independiente(p), menos = p.map((c) => c.map((a) => signo(a) < 0 ? negado(a) : CERO)), mas = p.map((c) => c.map((a) => signo(a) > 0 ? a : CERO));
  if (esCero(k) && texto === polinomio2Latex && !esNulo2(menos) && !esNulo2(mas)) return `${texto(mas)}=${texto(menos)}`;
  return `${texto(resta2(p, constante2(k)))}=${racLatex(negado(k))}`;
}
function principal(p: Polinomio2): ReturnType<typeof negado> {
  let mejor = { g: -1, i: -1, k: UNO };
  p.forEach((c, j) => c.forEach((k, i) => { if (!esCero(k) && (i + j > mejor.g || (i + j === mejor.g && i > mejor.i))) mejor = { g: i + j, i, k }; }));
  return mejor.k;
}
const entera = (p: Polinomio2): Polinomio2 => escalar2(p, factorPrimitivo(coeficientes(p), principal(p)));

function leer(fuente: string): Ecuacion | null {
  const e = ecuacionAPolinomio(fuente);
  if (!e || esNulo2(e.p)) return null;
  const conDenominador = gradoX(e.denominador) > 0 || gradoY(e.denominador) > 0;
  if (conDenominador) return { p: entera(sinComponentesDe(e.p, e.denominador)), tex: ecuacionALatex(fuente), conDenominador };
  const f = explicita(e.p), g = explicita(intercambiar(e.p)), [izq, der] = fuente.split("=");
  if (f && (der === undefined || (izq.trim() === "y" && !der.includes("y")))) return { p: entera(e.p), tex: `y=${polinomioLatex(f)}`, conDenominador };
  if (g && der !== undefined && izq.trim() === "x" && !der.includes("x")) return { p: entera(e.p), tex: `x=${polinomioLatex(g, "y")}`, conDenominador };
  const p = entera(e.p);
  return { p, tex: ordenada(p), conDenominador };
}

/** El mismo cálculo sirve para las dos incógnitas: `v` es la que se resuelve primero y `u`, la que se quita. */
interface Papel { readonly v: "x" | "y"; readonly u: "x" | "y"; readonly pinta: (p: Polinomio2, v?: string, u?: string) => string }
const papel = (girado: boolean): Papel => girado
  ? { v: "y", u: "x", pinta: (p, v = "y", u = "x") => polinomio2Latex(intercambiar(p), { x: u, y: v }) }
  : { v: "x", u: "y", pinta: (p, v = "x", u = "y") => polinomio2Latex(p, { x: v, y: u }) };

type Puntos = readonly Solucion[];
const coordenada = (s: Solucion, v: "x" | "y"): number => v === "x" ? s.x : s.y;
const forma = (s: Solucion, v: "x" | "y") => v === "x" ? s.exactoX : s.exactoY;
const coordenadaTex = (s: Solucion, v: "x" | "y"): string => {
  const e = forma(s, v);
  return e ? aLatexE(e) : decimalLatex(coordenada(s, v));
};
/** El punto como lo escribe el panel ⓘ; una raíz sin radicales se da con su decimal. */
function puntoTex(s: Solucion, polinomico: boolean): string {
  const tex = solucionALatex(s);
  return tex.includes("operatorname{Root}") || (polinomico && !exacta(s)) ? `\\left(${coordenadaTex(s, "x")},\\ ${coordenadaTex(s, "y")}\\right)` : tex;
}
const exacta = (s: Solucion): boolean => !!((s.exactoX && s.exactoY) || (s.algebraico && !solucionALatex(s).includes("operatorname{Root}")));
const conSigno = (s: Solucion, v: "x" | "y"): string => `${forma(s, v) ? "=" : "\\approx "}${coordenadaTex(s, v)}`;

/** Con la primera incógnita ya resuelta, la otra se halla en `q`; las soluciones son siempre las del motor. */
function haciaAtras(q: Polinomio2, raices: readonly Raiz[], { v, u, pinta }: Papel, puntos: Puntos): Paso[] {
  const f = explicita(q);
  return raices.flatMap((r, k): Paso[] => {
    const suyos = puntos.filter((s) => iguales(coordenada(s, v), r.valor)), vk = nombrada(v, k, raices.length), reglas = k === 0 ? ["sustituirAtras" as const] : undefined;
    const valor = agrupado(r.tex), con = raices.length > 1 ? `${vk}${r.exacto ? "=" : "\\approx "}${r.tex}:\\quad ` : "";
    const notas = reglas ? { reglas } : {};
    if (f) {
      const uk = nombrada(u, k, raices.length), hecho = polinomioLatex(f, valor), igual = r.exacto ? "=" : "\\approx ";
      if (suyos.length === 0) return [{ ...notas, tex: `${con}${uk}${igual}${hecho}`, aviso: "descartada" }];
      const fin = conSigno(suyos[0], u);
      return [{ ...notas, tex: `${con}${uk}${igual}${hecho}${fin.replace(/^(?:=|\\approx )/, "") === hecho ? "" : fin}` }];
    }
    const abscisa = r.exacto && racionalDe(r.exacto);
    if (!abscisa) return [suyos.length === 0
      ? { ...notas, tex: con + ordenada(q, (r) => pinta(r, valor)), aviso: "descartada" }
      : { ...notas, tex: `${con}${suyos.map((s) => `${u}${conSigno(s, u)}`).join(",\\quad ")}` }];
    const enU = sustituirX(q, abscisa);
    if (esNulo(enU)) return [{ ...notas, tex: `${con}0=0` }];
    const { pasos, raices: us } = resolverEcuacion(primitivo(enU), u);
    const quedan = us.filter((s) => suyos.some((p) => iguales(coordenada(p, u), s.valor)));
    const ultimo = pasos.length - 1, faltan = quedan.length < us.length;
    return [{ ...notas, tex: `${con}${pinta(resta2(q, constante2(independiente(q))), valor)}=${racLatex(negado(independiente(q)))}` },
      ...pasos.map((s, i): Paso => ({ ...s, ...(i === ultimo && faltan && !s.aviso ? { aviso: "descartada" as const } : {}) }))];
  });
}

/** Una vez queda una sola incógnita: se resuelve y se vuelve a la otra ecuación. */
function rematar(enV: Polinomio, vuelta: Polinomio2, rol: Papel, puntos: Puntos): Paso[] {
  const { pasos, raices } = resolverEcuacion(primitivo(enV), rol.v);
  return [...pasos, ...haciaAtras(vuelta, raices, rol, puntos)];
}

const compleja = (f: Polinomio): number => grado(f) * 10 + f.filter((k) => !esCero(k)).length + (f.some((k) => k.d !== 1n) ? 50 : 0);

function reduccionLineal(p: Polinomio2, q: Polinomio2, puntos: Puntos): Paso[] | null {
  if (gradoX(p) + gradoY(p) !== 2 || gradoX(q) + gradoY(q) !== 2 || p[1].length > 1 || q[1].length > 1) return null;
  const datos = (r: Polinomio2) => ({ a: r[0][1].n, b: r[1][0].n }), P = datos(p), Q = datos(q);
  if ([p, q].some((r) => coeficientes(r).some((k) => k.d !== 1n))) return null;
  const mcm = (a: bigint, b: bigint): bigint => { const m = a * b / mcd(a, b); return m < 0n ? -m : m; };
  const quitaX = mcm(P.a, Q.a) < mcm(P.b, Q.b), [s, t] = quitaX ? [P.a, Q.a] : [P.b, Q.b], m = mcm(s, t);
  const abs = (n: bigint) => n < 0n ? -n : n, kp = m / abs(s), kq = m / abs(t), suman = (s < 0n) !== (t < 0n);
  const A = escalar2(p, { n: kp, d: 1n }), B = escalar2(q, { n: kq, d: 1n }), queda = suman ? normalizar2(resta2(A, escalar2(B, { n: -1n, d: 1n }))) : resta2(A, B);
  const pasos: Paso[] = [];
  if (kp !== 1n || kq !== 1n) pasos.push({ reglas: ["equivale"], tex: casos([[A, p, kp], [B, q, kq]].map(([r, , k]) => `${ordenada(r as Polinomio2)}${k === 1n ? "" : `&\\quad(\\times ${k})`}`)) });
  const regla = suman ? "sumarEcuaciones" as const : "restarEcuaciones" as const, k = negado(independiente(queda));
  const libres = gradoX(queda) <= 0 && gradoY(queda) <= 0;
  if (libres) return [...pasos, { reglas: [regla], tex: `0=${racLatex(k)}`, aviso: esCero(k) ? "infinitas" : "sinSolucion" }];
  const rol = papel(quitaX), enV = quitaX ? intercambiar(queda) : queda, desde = quitaX ? intercambiar(p) : p;
  const { pasos: despeje, raices } = resolverEcuacion(primitivo(enV[0]), rol.v), linea = ordenada(queda);
  return [...pasos, { reglas: [regla], tex: linea }, ...despeje.filter((e) => e.tex !== linea), ...haciaAtras(desde, raices, rol, puntos)];
}

/** Una combinación `λp + μq` que deja una ecuación despejable o de una sola incógnita. */
function combinacion(p: Polinomio2, q: Polinomio2): { r: Polinomio2; suman: boolean; kp: bigint; kq: bigint } | null {
  let mejor: { r: Polinomio2; suman: boolean; kp: bigint; kq: bigint; coste: number } | null = null;
  for (let j = 0; j < p.length; j++) for (let i = 0; i < p[j].length; i++) {
    const s = p[j][i], t = q[j]?.[i];
    if (i + j === 0 || !t || esCero(s) || esCero(t) || s.d !== 1n || t.d !== 1n) continue;
    const abs = (n: bigint) => n < 0n ? -n : n, g = mcd(s.n, t.n), kp = abs(t.n / g), kq = abs(s.n / g), suman = (s.n < 0n) !== (t.n < 0n);
    const r = normalizar2(resta2(escalar2(p, { n: kp, d: 1n }), escalar2(q, { n: suman ? -kq : kq, d: 1n })));
    if (esNulo2(r)) continue;
    const gx = gradoX(r), gy = gradoY(r), vale = gx === 0 || gy === 0 || explicita(r) !== null || explicita(intercambiar(r)) !== null;
    const coste = (gx === 0 || gy === 0 ? 0 : 20) + Math.max(gx, gy) * 2 + coeficientes(r).length + (kp === 1n && kq === 1n ? 0 : 1);
    if (vale && (!mejor || coste < mejor.coste)) mejor = { r, suman, kp, kq, coste };
  }
  return mejor;
}

/** `A(x)·y + B(x) = 0`: se despeja con denominador y se quita al multiplicar. */
function despejeRacional(p: Polinomio2, q: Polinomio2, rol: Papel, puntos: Puntos): Paso[] | null {
  const P = normalizar2(p);
  if (gradoY(P) !== 1 || grado(P[1]) < 1) return null;
  const A = P[1], menosB = normalizar(P[0].map(negado)), n = gradoY(q);
  if (esNulo(menosB)) return null;
  const potencias = (b: Polinomio, k: number): Polinomio => k === 0 ? [UNO] : productoPol(b, potencias(b, k - 1));
  const enV = q.reduce<Polinomio>((s, c, j) => sumaPol(s, productoPol(c, productoPol(potencias(menosB, j), potencias(A, n - j)))), []);
  if (esNulo(enV)) return null;
  const { pasos, raices } = resolverEcuacion(primitivo(enV), rol.v);
  if (raices.some((r) => Math.abs(evaluarNum(A, r.valor)) < 1e-9)) return null;
  const f = `\\frac{${polinomioLatex(menosB, rol.v)}}{${polinomioLatex(A, rol.v)}}`;
  return [
    { reglas: ["despejar"], tex: `${rol.u}=${f}` },
    { reglas: ["sustituir"], tex: `${rol.pinta(q, rol.v, entreParentesis(f))}=0` },
    { reglas: ["simplificar"], tex: `${polinomioLatex(primitivo(enV), rol.v)}=0` },
    ...pasos,
    ...raices.map((r, k): Paso => {
      const s = puntos.find((s) => iguales(coordenada(s, rol.v), r.valor)), valor = agrupado(r.tex);
      const con = raices.length > 1 ? `${nombrada(rol.v, k, raices.length)}${r.exacto ? "=" : "\\approx "}${r.tex}:\\quad ` : "";
      return { ...(k === 0 ? { reglas: ["sustituirAtras" as const] } : {}), tex: `${con}${nombrada(rol.u, k, raices.length)}=\\frac{${polinomioLatex(menosB, valor)}}{${polinomioLatex(A, valor)}}${s ? conSigno(s, rol.u) : ""}`, ...(s ? {} : { aviso: "descartada" as const }) };
    }),
  ];
}

function pareja(a: Ecuacion, b: Ecuacion, puntos: Puntos): Paso[] {
  const { p } = a, q = b.p;
  if (compartenComponente(p, q)) return [{ reglas: ["simplificar"], tex: casos([ordenada(p), ordenada(q)]), aviso: "infinitas" }];

  const f = explicita(p), g = explicita(q);
  if (f && g && a.tex.startsWith("y=") && b.tex.startsWith("y=")) {
    const enX = primitivo(sustituirY(p, g)), simple = compleja(f) <= compleja(g) ? p : q;
    if (grado(enX) === 0) return [{ reglas: ["igualar"], tex: `${polinomioLatex(f)}=${polinomioLatex(g)}` }, ...resolverEcuacion(enX, "x").pasos];
    return [
      { reglas: ["igualar"], tex: `${polinomioLatex(f)}=${polinomioLatex(g)}` },
      ...(g.every(esCero) && polinomioLatex(f) === polinomioLatex(enX) ? [] : [{ reglas: ["ordenar"] as const, tex: `${polinomioLatex(enX)}=0` }]),
      ...rematar(enX, simple, papel(false), puntos),
    ];
  }

  for (const girado of [false, true]) {
    const [P, Q] = girado ? [intercambiar(p), intercambiar(q)] : [p, q], rol = papel(girado);
    if (gradoY(P) === 0) return rematar(P[0], Q, rol, puntos);
    if (gradoY(Q) === 0) return rematar(Q[0], P, rol, puntos);
  }

  const unidad = (r: Polinomio2 | undefined): boolean => !!r && coeficientes(r).length > 0;
  const opciones = [false, true].flatMap((girado) => [[p, q], [q, p]].flatMap(([r, otra]) => {
    const [R, O] = girado ? [intercambiar(r), intercambiar(otra)] : [r, otra], h = explicita(R);
    return h && unidad(O) ? [{ girado, R, O, h, coste: compleja(h) + (girado ? 1 : 0) }] : [];
  })).sort((s, t) => s.coste - t.coste);
  const mejor = opciones[0], lineales = [p, q].every((r) => gradoX(r) <= 1 && gradoY(r) <= 1 && (r[1]?.length ?? 0) <= 1);
  if (lineales && (!mejor || mejor.h.some((k) => k.d !== 1n))) {
    const r = reduccionLineal(p, q, puntos);
    if (r) return r;
  }
  if (mejor) {
    const rol = papel(mejor.girado), { R, O, h } = mejor, dicho = `${rol.u}=${polinomioLatex(h, rol.v)}`;
    const enV = primitivo(sustituirY(O, h)), sustituida = ordenada(O, (r) => rol.pinta(r, rol.v, agrupado(polinomioLatex(h, rol.v))));
    const primero: Paso[] = [a.tex, b.tex].includes(dicho) ? [] : [{ reglas: ["despejar"], tex: dicho }], linea = `${polinomioLatex(enV, rol.v)}=0`;
    const resto = rematar(enV, R, rol, puntos);
    return [...primero, { reglas: ["sustituir"], tex: sustituida }, ...(grado(enV) > 0 ? [{ reglas: ["desarrollar"] as const, tex: linea }] : []), ...resto.filter((s) => s.tex !== linea)];
  }

  const c = combinacion(p, q);
  if (c) {
    const visible = signo(principal(c.r)) < 0 ? escalar2(c.r, { n: -1n, d: 1n }) : c.r, nueva: Ecuacion = { p: entera(c.r), tex: ordenada(visible), conDenominador: false }, simple = gradoX(p) + gradoY(p) <= gradoX(q) + gradoY(q) ? a : b;
    const multiplica: Paso[] = c.kp === 1n && c.kq === 1n ? [] : [{ reglas: ["equivale"], tex: casos([[p, c.kp], [q, c.kq]].map(([r, k]) => `${ordenada(escalar2(r as Polinomio2, { n: k as bigint, d: 1n }))}${k === 1n ? "" : `&\\quad(\\times ${k})`}`)) }];
    return [...multiplica, { reglas: [c.suman ? "sumarEcuaciones" : "restarEcuaciones"], tex: nueva.tex }, ...pareja(nueva, simple, puntos)];
  }

  for (const girado of [false, true]) for (const [r, otra] of [[p, q], [q, p]]) {
    const pasos = despejeRacional(girado ? intercambiar(r) : r, girado ? intercambiar(otra) : otra, papel(girado), puntos);
    if (pasos) return pasos;
  }

  const enX = primitivo(resultanteY(p, q)), { pasos, raices } = resolverEcuacion(enX, "x");
  return [{ reglas: ["eliminar"], tex: `${polinomioLatex(enX)}=0` }, ...pasos, ...raices.map((r, k): Paso => {
    const suyos = puntos.filter((s) => iguales(s.x, r.valor)), con = `${nombrada("x", k, raices.length)}${r.exacto ? "=" : "\\approx "}${r.tex}:\\quad `;
    return { ...(k === 0 ? { reglas: ["sustituirAtras" as const] } : {}), tex: con + (suyos.length ? suyos.map((s) => `y${conSigno(s, "y")}`).join(",\\quad ") : ordenada(p, (q) => polinomio2Latex(q, { x: agrupado(r.tex), y: "y" }))), ...(suyos.length ? {} : { aviso: "descartada" as const }) };
  })];
}

const racionales = (s: Solucion) => {
  const x = s.exactoX && racionalDe(s.exactoX), y = s.exactoY && racionalDe(s.exactoY);
  return x && y ? { x, y } : null;
};
/** Las soluciones racionales puestas en las ecuaciones, con sus números a la vista. */
function comprobacion(ecuaciones: readonly Ecuacion[], puntos: Puntos): Paso[] {
  if (puntos.length > 2) return [];
  return puntos.flatMap((s, n): Paso[] => {
    const r = racionales(s);
    if (!r) return [];
    const nombres = { x: agrupado(racLatex(r.x)), y: agrupado(racLatex(r.y)) };
    const filas = ecuaciones.map(({ p, tex }) => {
      const directa = /^([xy])=/.exec(tex)?.[1] as "x" | "y" | undefined, h = directa && explicita(directa === "y" ? p : intercambiar(p));
      if (h) {
        const [de, a, letra] = directa === "y" ? [r.x, r.y, nombres.x] : [r.y, r.x, nombres.y], da = evaluar(h, de), izq = racLatex(a), der = polinomioLatex(h, letra);
        return grado(h) <= 0 ? "" : da.n * a.d === a.n * da.d ? `${izq}=${der}\\;\\checkmark` : null;
      }
      const k = independiente(p), sin = resta2(p, constante2(k)), da = evaluar(sustituirX(sin, r.x), r.y), izq = polinomio2Latex(sin, nombres), valor = racLatex(da);
      return esCero({ n: da.n * k.d + k.n * da.d, d: da.d * k.d }) ? izq === valor ? "" : `${izq}=${valor}\\;\\checkmark` : null;
    }).filter((f) => f !== "");
    return filas.includes(null) || filas.length === 0 ? [] : [{ ...(n === 0 ? { reglas: ["comprobar" as const] } : {}), tex: filas.length > 1 ? `\\begin{aligned}${filas.map((f) => `&${f}`).join("\\\\")}\\end{aligned}` : filas[0]! }];
  });
}

const PERIODICA = /\b(?:sin|cos|tan|cot|sec|csc|sen)\b|\\(?:sin|cos|tan|cot|sec|csc)/;

function final(r: ResultadoBloque, ecuaciones: readonly string[], polinomico: boolean): Paso {
  if (r.tipo === "solape" || infinitasPorPeriodicidad(r, ecuaciones.some((e) => PERIODICA.test(e)))) return { reglas: ["soluciones"], tex: "", aviso: "infinitas" };
  if (r.tipo === "noResoluble") return { tex: "", aviso: "sinForma" };
  const aviso = r.aproximado && !polinomico ? "numerica" as const : r.parcial ? "parcial" as const : r.puntos.length === 0 ? "sinSolucion" as const : r.puntos.every(exacta) ? undefined : "sinForma" as const;
  const tex = r.puntos.slice(0, MAX_PUNTOS).map((s) => puntoTex(s, polinomico)).join(",\\quad ");
  return { reglas: ["soluciones"], tex: tex || (r.parcial ? "" : "\\varnothing"), ...(aviso ? { aviso } : {}) };
}

const MAX_CASOS = 16, CASOS_A_LA_VISTA = 4, MAX_PUNTOS = 20;
interface Condicion { readonly tex: string; readonly vale: (s: Solucion) => boolean }
function condicion(guarda: string): Condicion | null {
  const g = ecuacionAPolinomio(`${guarda} = 0`);
  if (!g) return { tex: `${ecuacionALatex(`y=${guarda}`).replace(/^\s*y\s*=\s*/, "")}\\ge 0`, vale: () => true };
  if (gradoX(g.p) <= 0 && gradoY(g.p) <= 0) return null;
  return { tex: `${polinomio2Latex(g.p)}\\ge 0`, vale: (s) => evaluarNum2(g.p, s.x, s.y) >= -RELATIVA * Math.max(1, Math.abs(s.x), Math.abs(s.y)) };
}

const cerca = (p: Polinomio2, s: Solucion): boolean => Math.abs(evaluarNum2(p, s.x, s.y)) <= RELATIVA * p.flat().reduce((m, k) => m + Math.abs(aNumero(k)), 1) * Math.max(1, Math.abs(s.x), Math.abs(s.y)) ** (gradoX(p) + gradoY(p));

/** Raíces y valores absolutos: un sistema polinómico por cada caso, con sus condiciones. */
function porRamas(ecuaciones: readonly string[], puntos: Puntos): Paso[] | null {
  const ramas = ecuaciones.map((e) => leer(e) ? [{ ecuacion: e, guardas: [] as readonly string[] }] : ramasDe(e)?.flatMap(desplegarRama));
  if (ramas.some((r) => !r)) return null;
  const parejas = ramas[0]!.flatMap((a) => ramas[1]!.map((b) => [a, b] as const));
  if (parejas.length > MAX_CASOS) return null;
  const pasos: Paso[] = [];
  for (const [a, b] of parejas) {
    const A = leer(a.ecuacion), B = leer(b.ecuacion);
    if (!A || !B) return null;
    const condiciones = [...new Set([...a.guardas, ...b.guardas])].flatMap((g) => condicion(g) ?? []);
    const deAqui = puntos.filter((s) => condiciones.every((c) => c.vale(s)) && [A, B].every((e) => cerca(e.p, s)));
    if (parejas.length > CASOS_A_LA_VISTA && deAqui.length === 0) continue;
    const suyos = pareja(A, B, deAqui);
    pasos.push({ reglas: [parejas.length > 1 ? "caso" : "equivale"], tex: casos([A.tex, B.tex]) + (condiciones.length ? `,\\quad ${condiciones.map((c) => c.tex).join(",\\; ")}` : "") },
      ...(suyos[0]?.aviso === "infinitas" ? [] : suyos));
  }
  return pasos;
}

const despejada = (e: string): string | null => {
  const [izq, der] = e.split("=");
  if (der === undefined) return e;
  return izq.trim() === "y" && !/y/.test(der) ? der : null;
};

/** `f(x) = k`: la solución exacta que el cálculo numérico no puede escribir. */
function porInversa(f: string, k: string, puntos: Puntos): Paso[] | null {
  if (evaluarConstante(k) === null) return null;
  const inv = despejarInversa(f, k), alto = ecuacionALatex(`y=${k}`).replace(/^\s*y\s*=\s*/, "");
  if (!inv) return null;
  if (inv.tipo === "periodicas") return [
    { reglas: ["despejar"], tex: `${inv.formas.map((x) => `x=${x}`).join(",\\quad ")},\\quad n\\in\\mathbb{Z}` },
    { reglas: ["soluciones"], tex: inv.formas.map((x) => `\\left(${x},\\ ${alto}\\right)`).join(",\\quad "), aviso: "infinitas" },
  ];
  if (puntos.length > 1 || (puntos.length === 1 && !iguales(puntos[0].x, inv.valor))) return null;
  const decimal = decimalLatex(inv.valor);
  return [
    { reglas: ["despejar"], tex: `x=${inv.tex}${decimal === inv.tex ? "" : `\\approx ${decimal}`}` },
    { reglas: ["soluciones"], tex: `\\left(${inv.tex},\\ ${alto}\\right)` },
  ];
}

/** Con tres o más se resuelven dos y sus soluciones se prueban en las demás. */
function conMasEcuaciones(ecuaciones: readonly string[], leidas: readonly (Ecuacion | null)[], textos: readonly string[], puntos: Puntos): Paso[] {
  let mejor: { i: number; j: number; dos: ResultadoBloque } | null = null;
  for (let i = 0; i < ecuaciones.length; i++) for (let j = i + 1; j < ecuaciones.length; j++) {
    const dos = resolverBloque([ecuaciones[i], ecuaciones[j]]), previo: ResultadoBloque | undefined = mejor?.dos;
    if (dos.tipo !== "puntos" || (dos.puntos.length === 0 && (dos.parcial || dos.aproximado))) continue;
    if (!previo || (previo.aproximado && !dos.aproximado) || (previo.aproximado === dos.aproximado && dos.puntos.length < previo.puntos.length)) mejor = { i, j, dos };
  }
  if (!mejor) return [];
  const { i, j, dos } = mejor, demas = ecuaciones.map((_, k) => k).filter((k) => k !== i && k !== j);
  const [, ...pasos] = desarrollarSistema([ecuaciones[i], ecuaciones[j]], dos), sinCierre = dos.puntos.length > 0 ? pasos.filter((s) => !s.reglas?.includes("soluciones") && !s.reglas?.includes("comprobar") && s.tex) : pasos;
  const prueba = dos.puntos.slice(0, MAX_PUNTOS).map((s, n): Paso => {
    const vale = puntos.some((t) => iguales(s.x, t.x) && iguales(s.y, t.y)), r = racionales(s);
    const filas = demas.map((k) => {
      const e = leidas[k];
      if (!r || !e) return textos[k];
      const c = independiente(e.p), sin = resta2(e.p, constante2(c)), da = evaluar(sustituirX(sin, r.x), r.y), bien = esCero({ n: da.n * c.d + c.n * da.d, d: da.d * c.d });
      return `${polinomio2Latex(sin, { x: agrupado(racLatex(r.x)), y: agrupado(racLatex(r.y)) })}=${racLatex(da)}${bien ? "\\;\\checkmark" : `\\neq ${racLatex(negado(c))}`}`;
    }).join(",\\quad ");
    return { ...(n === 0 ? { reglas: ["comprobar" as const] } : {}), tex: `${puntoTex(s, true)}:\\quad ${filas}`, ...(vale ? {} : { aviso: "descartada" as const }) };
  });
  return [{ reglas: ["reducir"], tex: casos([textos[i], textos[j]]) }, ...sinCierre, ...prueba];
}

/**
 * El procedimiento completo de un sistema. Cada valor final es el que da el motor, así que el
 * desarrollo no puede contradecir a las soluciones del plano.
 */
export function desarrollarSistema(ecuaciones: readonly string[], resuelto: ResultadoBloque = resolverBloque(ecuaciones)): Paso[] {
  const leidas = ecuaciones.map(leer), textos = leidas.map((e, i) => e?.tex ?? ecuacionALatex(ecuaciones[i]));
  const inicio: Paso = { reglas: ["sistema"], tex: casos(textos) }, fin = final(resuelto, ecuaciones, leidas.every(Boolean));
  if (ecuaciones.length < 2) return [inicio];
  const cierre = (pasos: readonly Paso[]): Paso[] => {
    const ultimo = pasos[pasos.length - 1], repetido = ultimo?.aviso && (ultimo.aviso === fin.aviso) && (resuelto.puntos.length === 0);
    return [inicio, ...pasos, ...(repetido ? [] : [fin])];
  };

  if (ecuaciones.length > 2) return cierre(resuelto.tipo === "solape" ? [] : conMasEcuaciones(ecuaciones, leidas, textos, resuelto.puntos));
  if (leidas.every((e): e is Ecuacion => e !== null)) return cierre([...pareja(leidas[0], leidas[1], resuelto.puntos), ...comprobacion(leidas, resuelto.puntos)]);
  if (ecuaciones.length === 2 && resuelto.tipo === "puntos") {
    const f = despejada(ecuaciones[0]), g = despejada(ecuaciones[1]), igualadas: Paso[] = f && g ? [{ reglas: ["igualar"], tex: ecuacionALatex(`${f}=${g}`) }] : [];
    if (!resuelto.aproximado) {
      const ramas = porRamas(ecuaciones, resuelto.puntos);
      if (ramas) return cierre([...igualadas, ...ramas]);
    }
    const inversa = f && g ? porInversa(f, g, resuelto.puntos) ?? porInversa(g, f, resuelto.puntos) : null;
    return inversa ? [inicio, ...igualadas, ...inversa] : cierre(igualadas);
  }
  return cierre([]);
}
