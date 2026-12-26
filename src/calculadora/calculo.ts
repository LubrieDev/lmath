import { GRIEGAS, NoLegible, letrasDe, poner, sim } from "../expresiones/arbol";
import { CERO } from "../math/racional";
import { type Nodo, visitar } from "../lenguaje/arbol";
import { leerExpresion } from "../lenguaje/lector";
import { esConstante, evaluarNodo } from "../lenguaje/evaluador";
import { type EscrituraPropia, escribirValor, nodoLatex, nombreTex } from "../lenguaje/escribir";
import { Falla } from "../lenguaje/fallas";
import { escribirContinua } from "../lenguaje/continuas";
import { exacto } from "../lenguaje/enteros";
import { FUNCIONES } from "../lenguaje/funciones";
import { type Valor, numero } from "../lenguaje/valores";
import {
  DE_CALCULO, INFINITO, type Hecho, type IntegralDefinida, SoloEscrito, calcular, deCongruencias, enPrimos, ligada, relaciones, resolverRelaciones, simplificar,
} from "./algebra";
import type { Cuenta, PeticionCalculadora, RespuestaCalculadora } from "./contratos";
import { porSeparador, traducirOperadores } from "./traducir";

/** Los valores viajan entre hilos como texto, porque JSON no conoce los enteros grandes. */
export const empaquetar = (v: Valor): string => JSON.stringify(v, (_, x: unknown) => typeof x === "bigint" ? `${x}n` : x);
export const desempaquetar = (s: string): Valor => JSON.parse(s, (k, x: unknown) => (k === "n" || k === "d") && typeof x === "string" && /^-?\d+n$/.test(x) ? BigInt(x.slice(0, -1)) : x) as Valor;

const DEFINICION = /^\s*([A-Za-zÀ-ɏͰ-Ͽ][A-Za-z0-9À-ɏͰ-Ͽ_]*)\s*(?::=|=(?![=]))\s*(.+)$/u;
const PASOS_MAXIMOS = 20000;
export const esReservado = (n: string): boolean => FUNCIONES.has(n) || esConstante(n) || /^(?:ans|if|and|or|not|mod)$/i.test(n);

const DE_ANGULO = /^(?:sin|cos|tan|sec|csc|cot)$/, A_ANGULO = /^(?:asin|acos|atan|asec|acsc|acot|atan2)$/;
type EsLibre = (letra: string) => boolean;
const conLetra = (n: Nodo, esLibre: EsLibre): boolean => { let si = false; visitar(n, (m) => { if (m.t === "nombre" && esLibre(m.n)) si = true; }); return si; };
/** Fuera de la calculadora nadie sabe que estaba en grados: la fórmula lleva el signo escrito. */
function conGrados(n: Nodo, esLibre: EsLibre, enEcuacion: boolean): Nodo {
  const c = (m: Nodo): Nodo => conGrados(m, esLibre, enEcuacion);
  switch (n.t) {
    case "llama": {
      const xs = n.xs.map(c), [x] = xs;
      return { ...n, xs: DE_ANGULO.test(n.f) && xs.length === 1 && x.t !== "grados" && (enEcuacion || !conLetra(x, esLibre)) ? [{ t: "grados", a: x }] : xs };
    }
    case "op": return { ...n, a: c(n.a), b: c(n.b) };
    case "neg": case "no": case "fact": case "porcentaje": case "grados": return { ...n, a: c(n.a) };
    default: return n;
  }
}
const suma = (n: Nodo): boolean => n.t === "neg" || (n.t === "op" && (n.op === "+" || n.op === "-"));
const escribeCalculo = (letraDe: (f: string, xs: readonly Nodo[]) => string | null): EscrituraPropia => (n, x) => {
  if (n.t === "nombre") return n.n === INFINITO ? "\\infty" : null;
  if (n.t !== "llama") return null;
  const l = letraDe(n.f, n.xs), dicha = n.xs[1]?.t === "nombre" && n.xs[1].n === l, resto = n.xs.slice(dicha ? 2 : 1), cuerpo = (): string => suma(n.xs[0]) ? `\\left(${x(n.xs[0])}\\right)` : x(n.xs[0]);
  if (l === null || !n.xs.length) return null;
  const letra = nombreTex(l);
  switch (n.f) {
    case "diff": { const k = resto[0] ? `^{${x(resto[0])}}` : ""; return `\\frac{d${k}}{d${letra}${k}}\\left(${x(n.xs[0])}\\right)`; }
    case "int": return `\\int${resto.length === 2 ? `_{${x(resto[0])}}^{${x(resto[1])}}` : ""} ${cuerpo()}\\,d${letra}`;
    case "lim": { const lado = resto[1]?.t === "texto" ? `^{${resto[1].v}}` : ""; return resto[0] ? `\\lim_{${letra}\\to ${x(resto[0])}${lado}} ${cuerpo()}` : null; }
    default: return `\\${n.f}_{${letra}=${x(resto[0])}}^{${x(resto[1])}} ${cuerpo()}`;
  }
};

const SIN_INTEGRAL: IntegralDefinida = () => ({ exacta: null, valor: null, diverge: false });
const esLetra = (n: string): boolean => /^\p{L}$/u.test(n) || GRIEGAS.has(n) || /^\p{L}+_\w+$/u.test(n);
const esFuncion = (f: string): boolean => FUNCIONES.has(f) || f === "if" || DE_CALCULO.has(f);

export function calcularEntrada({ entrada, unidad, nombres }: PeticionCalculadora, integral: IntegralDefinida = SIN_INTEGRAL): RespuestaCalculadora {
  try {
    const texto = traducirOperadores(entrada), valores = new Map(nombres.map(([n, v]) => [n, desempaquetar(v)] as const));
    /** Lo que no tiene valor es una incógnita, si es una letra y no una palabra mal escrita. */
    const leer = (s: string): Nodo => {
      const cx = { esFuncion, esNombre: (x: string) => valores.has(x) || esConstante(x) || x === INFINITO };
      try { return leerExpresion(s, cx); } catch (x) { if (!(x instanceof Falla) || (x.codigo !== "nombre" && x.codigo !== "funcion")) throw x; }
      const n = leerExpresion(s, { ...cx, libres: true });
      visitar(n, (m) => {
        if (m.t !== "nombre" || cx.esNombre(m.n) || esLetra(m.n)) return;
        const i = s.indexOf(m.n);
        throw new Falla(i >= 0 && /^\s*\(/.test(s.slice(i + m.n.length)) ? "funcion" : "nombre", m.n);
      });
      return n;
    };
    const esLibre: EsLibre = (n) => !valores.has(n) && !esConstante(n) && n !== INFINITO;
    const sueltas = (n: Nodo): string[] => { const s = new Set<string>(); visitar(n, (m) => { if (m.t !== "nombre") return;
      const v = valores.get(m.n);
      if (esLibre(m.n)) s.add(m.n); else if (v?.t === "num") letrasDe(v.re).forEach((l) => s.add(l));
    }); return [...s]; };
    const letraDe = (f: string, xs: readonly Nodo[]): string | null => xs.length ? ligada(f, xs, sueltas) : null;

    let pasos = 0;
    const evalua = (n: Nodo, ligadas: ReadonlyMap<string, Valor>, enEcuacion: boolean): Valor => evaluarNodo(n, {
      unidad, libres: true, gastar: () => { if (++pasos > PASOS_MAXIMOS) throw new Falla("limite"); },
      nombre: (x) => {
        if (ligadas.has(x)) return ligadas.get(x);
        if (x === INFINITO) throw new Falla("noExiste");
        const v = valores.get(x);
        if (v?.t !== "num" || v.im || !letrasDe(v.re).length) return v;
        // `f = x^2` guarda la fórmula: si después `x` vale 3, `f` vale 9.
        let e = v.re;
        for (const l of letrasDe(v.re)) { const w = ligadas.get(l) ?? valores.get(l); if (w?.t === "num" && !w.im && l !== x) e = poner(e, l, w.re); }
        return numero(e, null, v.aprox);
      },
      llamar: (f, xs, v) => {
        const l = letraDe(f, xs), dentro = (m: Nodo, mas: ReadonlyMap<string, Valor>): Valor => evalua(m, new Map([...ligadas, ...mas]), enEcuacion);
        if (f === "solve") return solucion(xs, dentro).valor;
        if (DE_CALCULO.has(f) || l !== null) return f === "prod" && l === null ? v({ t: "llama", f: "product", xs }) : calcular(f, xs, l, dentro, integral);
        // Con una incógnita dentro, el ángulo va en radianes: las reglas de derivar e integrar solo valen así.
        if (unidad === "deg" && !enEcuacion && (DE_ANGULO.test(f) || A_ANGULO.test(f)) && xs.length === 1) { const a = v(xs[0]); if (a.t === "num" && letrasDe(a.re).length) return FUNCIONES.get(f)!.f([a], "rad"); }
        return undefined;
      },
    });
    const solucion = (xs: readonly Nodo[], dentro: (m: Nodo, mas: ReadonlyMap<string, Valor>) => Valor): Hecho => {
      const ultima = xs[xs.length - 1], pedida = xs.length > 1 && ultima.t === "nombre" ? ultima.n : null, ecuaciones = pedida ? xs.slice(0, -1) : xs;
      if (!ecuaciones.length) throw new Falla("argumentos", "solve");
      const libres = new Map<string, Valor>(pedida ? [[pedida, numero(sim(pedida))]] : []);
      return resolverRelaciones(ecuaciones.flatMap((n) => relaciones(n) ?? [{ t: "op" as const, op: "=" as const, a: n, b: { t: "num" as const, v: CERO, escrito: "0" } }]), pedida, (n) => dentro(n, libres));
    };
    const enEcuacion = (n: Nodo, mas: ReadonlyMap<string, Valor>): Valor => evalua(n, mas, true), escribe = escribeCalculo(letraDe);
    const escrita = (n: Nodo, deEcuacion: boolean): string => nodoLatex(unidad === "deg" ? conGrados(n, esLibre, deEcuacion) : n, unidad, escribe);
    const responde = (tex: string, { valor, ...h }: Hecho, nombre?: string): Cuenta => ({ entrada: nombre ? `${nombreTex(nombre)}=${tex}` : tex, ...h, ...(nombre ? { nombre } : {}), valor: empaquetar(valor) });

    const partes = porSeparador(texto);
    if (partes.length > 1 && partes.every((p) => /[=<>≤≥]|\\(?:leq?|geq?|lt|gt)(?![a-zA-Z])/.test(p))) {
      const ns = partes.map(leer);
      return responde(ns.map((n) => escrita(n, true)).join(",\\;"), solucion(ns, enEcuacion));
    }
    const m = DEFINICION.exec(texto), n = leer(m ? m[2] : texto);
    const despejada = m !== null && esLibre(m[1]) && conLetra(n, (l) => l === m[1]);
    const nombre = despejada ? undefined : m?.[1];
    if (nombre && (esReservado(nombre) || DE_CALCULO.has(nombre) || nombre === INFINITO)) throw new Falla("reservado", nombre);
    const entera = despejada ? leer(texto) : n;
    try {
      const rs = nombre ? null : relaciones(entera);
      if (rs && conLetra(entera, esLibre)) return responde(escrita(entera, true), solucion([entera], enEcuacion));
      if (n.t === "llama" && n.f === "solve" && !nombre) return responde(n.xs.map((x) => escrita(x, true)).join(",\\;"), solucion(n.xs, enEcuacion));
      const v = evalua(n, new Map(), false), propia = n.t === "llama" && DE_CALCULO.has(n.f) ? n.f : null;
      if (propia === "factor" && v.t === "num" && v.re.t === "num" && v.re.v.d === 1n && !v.im) return responde(escrita(n, false), enPrimos(v.re.v.n), nombre);
      if (!nombre && n.t === "llama" && (n.f === "egcd" || n.f === "crt")) {
        const xs = n.xs.map((x) => exacto(evalua(x, new Map(), false))), r = deCongruencias(n.f, xs, v);
        if (r) return responde(n.f === "crt" ? Array.from({ length: xs.length / 2 }, (_, i) => `x\\equiv ${xs[2 * i]}\\pmod{${xs[2 * i + 1]}}`).join(",\\;") : escrita(n, false), r);
      }
      const continua = n.t === "llama" && FUNCIONES.has(n.f) ? escribirContinua(n.f, n.f === "cfrac" || n.f === "convergents" ? n.xs.map((x) => evalua(x, new Map(), false)) : []) : null;
      if (continua) return responde(escrita(n, false), { ...continua, valor: v }, nombre);
      return responde(escrita(n, false), escrito(v, propia, n), nombre);
    } catch (x) {
      if (x instanceof SoloEscrito) return responde(escrita(entera, x.hecho.deduce === true), x.hecho, nombre);
      throw x;
    }
  } catch (x) {
    if (x instanceof Falla) return { falla: x.codigo, dato: x.dato };
    if (x instanceof NoLegible) return { falla: "sinDecidir", dato: "" };
    if (x instanceof RangeError) return { falla: "limite", dato: "" };
    throw x;
  }

  function escrito(v: Valor, propia: string | null, n: Nodo): Hecho {
    if (v.t === "num" && !v.im && letrasDe(v.re).length) {
      const s = simplificar(v.re), re = propia ? v.re : s.e, base = escribirValor({ ...v, re });
      return { ...base, tex: base.tex + (propia === "int" && n.t === "llama" && n.xs.length < 3 ? "+C" : "") + (!propia && s.condiciones.length ? `\\;\\left(${s.condiciones.join(",\\ ")}\\right)` : ""), valor: { ...v, re } };
    }
    const base = escribirValor(v), signo = (x: string): string => unidad === "deg" && n.t === "llama" && A_ANGULO.test(n.f) ? `${/[+\-]/.test(x.slice(1)) ? `\\left(${x}\\right)` : x}^{\\circ}` : x;
    return { ...base, tex: signo(base.tex), ...(base.aprox ? { aprox: { ...base.aprox, tex: signo(base.aprox.tex) } } : {}), valor: v };
  }
}
export function calcularPeticion(source: string, integral?: IntegralDefinida): RespuestaCalculadora { return calcularEntrada(JSON.parse(source) as PeticionCalculadora, integral); }
