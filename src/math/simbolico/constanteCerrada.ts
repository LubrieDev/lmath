// Constantes con π, e, radicales, logaritmos y ángulos notables, en forma cerrada (PURO)
//
// Lo que deja la regla de Barrow: `(π − sin π·cos π)/2` es `π/2` y `1·e¹ − 0·e⁰`, `e`. Una
// constante es una suma de monomios `k·√r·π^p·e^q·…` con `k` y `q` racionales, y toda la cuenta
// es aritmética exacta: aquí no se reconoce ningún decimal. Lo que no se sabe escribir es `null`.

import type { Nodo } from "../../algebra/expr/nodo";
import { absoluto, aNumero, CERO, cociente, esCero, iguales, negado, potencia, producto, rac, signo, suma, UNO, type Racional } from "../racional";
import { constanteExacta } from "./constanteExacta";

/** Un valor sin forma más simple: `\ln 2`, `\sin(1 rad)`. */
interface Atomo { readonly tex: string; readonly valor: number; readonly n: number }
interface Monomio { readonly rad: bigint; readonly pi: number; readonly e: Racional; readonly atomos: ReadonlyMap<string, Atomo> }
interface Termino { readonly k: Racional; readonly m: Monomio }
export type Cerrada = readonly Termino[];

const MAX_TERMINOS = 8, MAX_POTENCIA = 8, MAX_RADICANDO = 10n ** 10n, MAX_CIFRAS = 7;
const SIN_ATOMOS: ReadonlyMap<string, Atomo> = new Map();
const LISO: Monomio = { rad: 1n, pi: 0, e: CERO, atomos: SIN_ATOMOS };
const claveDe = (m: Monomio): string => `${m.rad}|${m.pi}|${m.e.n}/${m.e.d}|${[...m.atomos].map(([c, a]) => `${c}^${a.n}`).sort().join("·")}`;
const deRacional = (k: Racional): Cerrada => esCero(k) ? [] : [{ k, m: LISO }];
const atomo = (clave: string, tex: string, valor: number): Cerrada => [{ k: UNO, m: { ...LISO, atomos: new Map([[clave, { tex, valor, n: 1 }]]) } }];

function reunir(ts: readonly Termino[]): Cerrada | null {
  const juntos = new Map<string, Termino>();
  for (const t of ts) {
    const c = claveDe(t.m), previo = juntos.get(c);
    juntos.set(c, previo ? { k: suma(previo.k, t.k), m: t.m } : t);
  }
  const r = [...juntos.values()].filter((t) => !esCero(t.k));
  return r.length > MAX_TERMINOS ? null : r;
}
const mcd = (a: bigint, b: bigint): bigint => b === 0n ? (a < 0n ? -a : a) : mcd(b, a % b);

function porMonomio(a: Termino, b: Termino): Termino {
  const g = mcd(a.m.rad, b.m.rad), atomos = new Map(a.m.atomos);
  for (const [c, x] of b.m.atomos) {
    const n = (atomos.get(c)?.n ?? 0) + x.n;
    if (n === 0) atomos.delete(c); else atomos.set(c, { ...x, n });
  }
  return { k: producto(producto(a.k, b.k), rac(g)), m: { rad: a.m.rad / g * (b.m.rad / g), pi: a.m.pi + b.m.pi, e: suma(a.m.e, b.m.e), atomos } };
}
const sumar = (a: Cerrada, b: Cerrada): Cerrada | null => reunir([...a, ...b]);
const menos = (a: Cerrada): Cerrada => a.map((t) => ({ ...t, k: negado(t.k) }));
const multiplicar = (a: Cerrada, b: Cerrada): Cerrada | null => reunir(a.flatMap((x) => b.map((y) => porMonomio(x, y))));
export const restarCerradas = (a: Cerrada, b: Cerrada): Cerrada | null => sumar(a, menos(b));
const soloRadicales = (a: Cerrada): boolean => a.every(({ m }) => m.pi === 0 && esCero(m.e) && m.atomos.size === 0);

function inverso(a: Cerrada): Cerrada | null {
  if (a.length === 1) {
    const { k, m } = a[0];
    return [{ k: cociente(UNO, producto(k, rac(m.rad))), m: { rad: m.rad, pi: -m.pi, e: negado(m.e), atomos: new Map([...m.atomos].map(([c, x]) => [c, { ...x, n: -x.n }])) } }];
  }
  if (a.length !== 2 || !soloRadicales(a)) return null;
  const conjugado: Cerrada = [a[0], ...menos([a[1]])], norma = multiplicar(a, conjugado), d = norma && racionalDe(norma);
  return d && !esCero(d) ? multiplicar(conjugado, deRacional(cociente(UNO, d))) : null;
}
const racionalDe = (a: Cerrada): Racional | null => a.length === 0 ? CERO : a.length === 1 && claveDe(a[0].m) === claveDe(LISO) ? a[0].k : null;

export const valorCerrado = (a: Cerrada): number => a.reduce((s, { k, m }) =>
  s + aNumero(k) * Math.sqrt(Number(m.rad)) * Math.PI ** m.pi * Math.exp(aNumero(m.e)) * [...m.atomos.values()].reduce((p, x) => p * x.valor ** x.n, 1), 0);

function factores(n: bigint): Map<bigint, number> | null {
  if (n > MAX_RADICANDO) return null;
  const r = new Map<bigint, number>();
  for (let p = 2n; p * p <= n; p += p === 2n ? 1n : 2n) while (n % p === 0n) { r.set(p, (r.get(p) ?? 0) + 1); n /= p; }
  if (n > 1n) r.set(n, (r.get(n) ?? 0) + 1);
  return r;
}
function raiz(a: Cerrada): Cerrada | null {
  if (a.length === 0) return [];
  if (a.length > 1 || signo(a[0].k) < 0 || a[0].m.rad !== 1n || a[0].m.pi % 2 !== 0 || a[0].m.atomos.size > 0) return opaca("\\sqrt{·}", a, Math.sqrt);
  const { k, m } = a[0], fs = factores(k.n * k.d);
  if (!fs) return null;
  let fuera = 1n, dentro = 1n;
  for (const [p, n] of fs) { fuera *= p ** BigInt(n >> 1); if (n & 1) dentro *= p; }
  return [{ k: rac(fuera, k.d), m: { rad: dentro, pi: m.pi / 2, e: producto(m.e, rac(1n, 2n)), atomos: SIN_ATOMOS } }];
}
/** `\sin 1`, `\ln(1+π)`: exacto, pero sin nada más simple con que escribirlo. */
function opaca(molde: string, a: Cerrada, f: (x: number) => number): Cerrada | null {
  const dentro = cerradaLatex(a), valor = f(valorCerrado(a));
  if (dentro === null || !Number.isFinite(valor)) return null;
  const tex = molde.replace("·", /\{·\}|·\\,/.test(molde) || /^(?:\d+|\\pi|e)$/.test(dentro) ? dentro : `\\left(${dentro}\\right)`);
  return atomo(tex, tex, valor);
}
function logaritmo(a: Cerrada): Cerrada | null {
  if (!(valorCerrado(a) > 0)) return null;
  if (a.length > 1 || a[0].m.pi !== 0 || a[0].m.atomos.size > 0) return opaca("\\ln ·", a, Math.log);
  const { k, m } = a[0], arriba = factores(k.n), abajo = factores(k.d), dentro = factores(m.rad);
  if (!arriba || !abajo || !dentro) return null;
  const partes: Termino[] = [...deRacional(m.e)];
  for (const [fs, peso] of [[arriba, UNO], [abajo, rac(-1n)], [dentro, rac(1n, 2n)]] as const)
    for (const [p, n] of fs) partes.push({ k: producto(peso, rac(BigInt(n))), m: atomo(`ln:${p}`, `\\ln ${p}`, Math.log(Number(p)))[0].m });
  return reunir(partes);
}
function exponencial(a: Cerrada): Cerrada | null {
  let r: Cerrada | null = [{ k: UNO, m: LISO }];
  for (const { k, m } of a) {
    const ln = m.rad === 1n && m.pi === 0 && esCero(m.e) && m.atomos.size === 1 ? /^ln:(\d+)$/.exec([...m.atomos.keys()][0]) : null;
    const f: Cerrada | null = claveDe(m) === claveDe(LISO) ? [{ k: UNO, m: { ...LISO, e: k } }] : ln && [...m.atomos.values()][0].n === 1 ? elevar(deRacional(rac(BigInt(ln[1]))), k) : null;
    r = f && r && multiplicar(r, f);
    if (!r) return opaca("e^{·}", a, Math.exp);
  }
  return r;
}
function elevar(a: Cerrada, q: Racional): Cerrada | null {
  if (q.d === 1n) {
    const n = Number(q.n), base = n < 0 ? inverso(a) : a;
    if (!base || Math.abs(n) > 64 || (base.length > 1 && Math.abs(n) > MAX_POTENCIA)) return null;
    let r: Cerrada | null = [{ k: UNO, m: LISO }];
    for (let i = 0; i < Math.abs(n) && r; i++) r = multiplicar(r, base);
    return r;
  }
  if (q.d === 2n) { const r = raiz(a); return r && elevar(r, rac(q.n)); }
  if (a.length === 1 && !esCero(a[0].m.e) && iguales(a[0].k, UNO) && a[0].m.rad === 1n && a[0].m.pi === 0 && a[0].m.atomos.size === 0) return [{ k: UNO, m: { ...LISO, e: producto(a[0].m.e, q) } }];
  const entera = racionalDe(a);
  if (entera === null || signo(entera) <= 0 || q.d > 9n) return null;
  const dentro = cerradaLatex(deRacional(potencia(entera, Math.abs(Number(q.n)))));
  if (dentro === null) return null;
  const r = atomo(`${dentro}^1/${q.d}`, `\\sqrt[${q.d}]{${dentro}}`, aNumero(entera) ** (Math.abs(Number(q.n)) / Number(q.d)));
  return q.n < 0n ? inverso(r) : r;
}

const RAIZ = (n: bigint, d: bigint, k = 1n): Cerrada => [{ k: rac(k, d), m: { ...LISO, rad: n } }];
/** Seno de los ángulos notables del primer cuadrante, por doceavos de π. */
const SENOS: Readonly<Record<number, Cerrada>> = {
  0: [], 1: [...RAIZ(6n, 4n), ...RAIZ(2n, 4n, -1n)], 2: deRacional(rac(1n, 2n)), 3: RAIZ(2n, 2n), 4: RAIZ(3n, 2n), 5: [...RAIZ(6n, 4n), ...RAIZ(2n, 4n)], 6: deRacional(UNO),
};
function doceavos(a: Cerrada): number | null {
  if (a.length === 0) return 0;
  const { k, m } = a[0];
  if (a.length > 1 || m.pi !== 1 || m.rad !== 1n || !esCero(m.e) || m.atomos.size > 0 || 12n % k.d !== 0n) return null;
  return Number(((k.n * (12n / k.d)) % 24n + 24n) % 24n);
}
function seno(a: Cerrada, giro: number, nombre: "sin" | "cos"): Cerrada | null {
  const d = doceavos(a);
  if (d !== null) {
    const t = (d + giro) % 24, media = t % 12, v = SENOS[Math.min(media, 12 - media)];
    return t >= 12 ? menos(v) : v;
  }
  const negativo = a.length > 0 && a.every((t) => signo(t.k) < 0), suelto = racionalDe(a) !== null;
  // Sin la unidad, `\sin 30` se leería como ½, y es el seno de 30 radianes.
  const r = opaca(suelto ? `\\${nombre}\\left(·\\,\\mathrm{rad}\\right)` : `\\${nombre} ·`, negativo ? menos(a) : a, Math[nombre]);
  return r && negativo && nombre === "sin" ? menos(r) : r;
}
const dividir = (a: Cerrada | null, b: Cerrada | null): Cerrada | null => {
  const i = a && b && b.length > 0 ? inverso(b) : null;
  return a && i ? multiplicar(a, i) : null;
};
const angulo = (n: number): Cerrada => n === 0 ? [] : [{ k: rac(BigInt(n), 12n), m: { ...LISO, pi: 1 } }];
const mismas = (a: Cerrada, b: Cerrada): boolean => sumar(a, menos(b))?.length === 0;
function inversa(a: Cerrada, directa: (x: Cerrada) => Cerrada | null, desde: number, hasta: number, nombre: string, f: (x: number) => number): Cerrada | null {
  for (let n = desde; n <= hasta; n++) { const v = directa(angulo(n)); if (v && mismas(v, a)) return angulo(n); }
  const negativa = nombre !== "arccos" && a.length > 0 && a.every((t) => signo(t.k) < 0), r = opaca(`\\${nombre} ·`, negativa ? menos(a) : a, f);
  return r && negativa ? menos(r) : r;
}

const sin = (a: Cerrada): Cerrada | null => seno(a, 0, "sin"), cos = (a: Cerrada): Cerrada | null => seno(a, 6, "cos");
const tan = (a: Cerrada): Cerrada | null => dividir(sin(a), cos(a));
const hiperbolica = (a: Cerrada, s: 1 | -1): Cerrada | null => {
  const p = exponencial(a), n = exponencial(menos(a)), r = p && n && sumar(p, s < 0 ? menos(n) : n);
  return r && multiplicar(r, deRacional(rac(1n, 2n)));
};
const FUNCIONES = new Map<string, (a: Cerrada) => Cerrada | null>(Object.entries({
  sqrt: raiz, exp: exponencial, abs: (a) => valorCerrado(a) < 0 ? menos(a) : a,
  sin, cos, tan, sec: (a) => dividir(deRacional(UNO), cos(a)), csc: (a) => dividir(deRacional(UNO), sin(a)), cot: (a) => dividir(cos(a), sin(a)),
  asin: (a) => inversa(a, sin, -6, 6, "arcsin", Math.asin), acos: (a) => inversa(a, cos, 0, 12, "arccos", Math.acos), atan: (a) => inversa(a, tan, -5, 5, "arctan", Math.atan),
  sinh: (a) => hiperbolica(a, -1), cosh: (a) => hiperbolica(a, 1), tanh: (a) => dividir(hiperbolica(a, -1), hiperbolica(a, 1)),
} satisfies Record<string, (a: Cerrada) => Cerrada | null>));

/** La constante que vale `n`, con `x` sustituida; `null` si no tiene forma cerrada aquí. */
export function cerradaDe(n: Nodo, x: Cerrada | null = null): Cerrada | null {
  const q = constanteExacta(n);
  if (q) return deRacional(q);
  if (n.type === "ParenthesisNode") return cerradaDe(n.content, x);
  if (n.type === "SymbolNode") return n.name === "pi" ? angulo(12) : n.name === "e" ? [{ k: UNO, m: { ...LISO, e: UNO } }] : n.name === "x" ? x : null;
  if (n.type === "FunctionNode") {
    const a = n.args[0] && cerradaDe(n.args[0], x), f = n.fn.name;
    if (!a) return null;
    if (f === "nthRoot" && n.args.length === 2) { const k = constanteExacta(n.args[1]); return k && k.d === 1n && k.n > 0n ? elevar(a, rac(1n, k.n)) : null; }
    if (f === "log") {
      const b = n.args[1] ? cerradaDe(n.args[1], x) : deRacional(rac(10n));
      return b && dividir(logaritmo(a), logaritmo(b));
    }
    return n.args.length === 1 ? FUNCIONES.get(f)?.(a) ?? null : null;
  }
  if (n.type !== "OperatorNode") return null;
  const partes = n.args.map((h) => cerradaDe(h, x));
  if (partes.some((p) => p === null)) return null;
  const [a, b] = partes as Cerrada[];
  if (n.args.length === 1) return n.op === "-" ? menos(a) : n.op === "+" ? a : null;
  if (n.op === "+") return (partes as Cerrada[]).reduce<Cerrada | null>((s, p) => s && sumar(s, p), []);
  if (n.op === "-") return sumar(a, menos(b));
  if (n.op === "*") return (partes as Cerrada[]).reduce<Cerrada | null>((s, p) => s && multiplicar(s, p), deRacional(UNO));
  if (n.op === "/") return dividir(a, b);
  if (n.op !== "^") return null;
  const k = racionalDe(b);
  if (k) return a.length === 0 ? (signo(k) > 0 ? [] : null) : elevar(a, k);
  if (a.length === 1 && iguales(a[0].m.e, UNO) && iguales(a[0].k, UNO) && claveDe({ ...a[0].m, e: CERO }) === claveDe(LISO)) return exponencial(b);
  const ln = logaritmo(a), l = ln && multiplicar(ln, b);
  return l && exponencial(l);
}

/** `\ln 8 + \ln 3` se escribe `\ln 24`, y `\ln 3/2 + …`, con el racional delante. */
function juntarLogaritmos(ts: Cerrada): Cerrada {
  const grupos = new Map<string, { resto: Monomio; logs: { p: bigint; k: Racional }[] }>(), otros: Termino[] = [];
  for (const t of ts) {
    const solo = [...t.m.atomos].filter(([c]) => c.startsWith("ln:"));
    if (solo.length !== 1 || solo[0][1].n !== 1) { otros.push(t); continue; }
    const atomos = new Map(t.m.atomos); atomos.delete(solo[0][0]);
    const resto = { ...t.m, atomos }, g = grupos.get(claveDe(resto)) ?? { resto, logs: [] };
    g.logs.push({ p: BigInt(solo[0][0].slice(3)), k: t.k });
    grupos.set(claveDe(resto), g);
  }
  for (const { resto, logs } of grupos.values()) {
    const d = logs.reduce((a, { k }) => a / mcd(a, k.d) * k.d, 1n), g = logs.reduce((a, { k }) => mcd(a, k.n * (d / k.d)), 0n);
    const signoDe = logs.reduce((s, { p, k }) => s + aNumero(k) * Math.log(Number(p)), 0) < 0 ? -1n : 1n;
    const veces = logs.map(({ p, k }) => ({ p, n: signoDe * k.n * (d / k.d) / g })), chico = veces.every(({ n }) => n < 12n && n > -12n);
    const dentro = chico ? veces.reduce((a, { p, n }) => producto(a, n < 0n ? rac(1n, p ** -n) : rac(p ** n)), UNO) : CERO;
    if (!chico || String(dentro.n).length > MAX_CIFRAS || String(dentro.d).length > MAX_CIFRAS) {
      for (const { p, k } of logs) otros.push({ k, m: porMonomio({ k: UNO, m: resto }, atomo(`ln:${p}`, `\\ln ${p}`, Math.log(Number(p)))[0]).m });
      continue;
    }
    const tex = dentro.d === 1n ? `\\ln ${dentro.n}` : `\\ln\\frac{${dentro.n}}{${dentro.d}}`;
    otros.push({ k: rac(signoDe * g, d), m: porMonomio({ k: UNO, m: resto }, atomo(tex, tex, Math.log(aNumero(dentro)))[0]).m });
  }
  return otros;
}

const elevado = (base: string, n: string): string => n === "1" ? base : /^\\/.test(base) && base !== "\\pi" ? `\\left(${base}\\right)^{${n}}` : `${base}^{${n}}`;
function factoresLatex({ m }: Termino, lado: 1 | -1): string {
  const partes: string[] = [];
  if (lado > 0 && m.rad !== 1n) partes.push(`\\sqrt{${m.rad}}`);
  if (Math.sign(m.pi) === lado) partes.push(elevado("\\pi", String(Math.abs(m.pi))));
  if (signo(m.e) === lado) { const q = absoluto(m.e); partes.push(q.d === 2n && q.n === 1n ? "\\sqrt{e}" : elevado("e", q.d === 1n ? String(q.n) : `${q.n}/${q.d}`)); }
  for (const x of [...m.atomos.values()].sort((a, b) => a.tex < b.tex ? -1 : 1)) if (Math.sign(x.n) === lado) partes.push(elevado(x.tex, String(Math.abs(x.n))));
  return partes.reduce((a, b) => a + (/\\(?:ln|sin|cos|arc)/.test(a) ? "\\," : /\\pi$/.test(a) && /^[a-z]/.test(b) ? " " : "") + b, "");
}
const conNumero = (n: bigint, letras: string): string => letras === "" ? String(n) : n === 1n ? letras : `${n}${letras}`;

/** La forma escrita, o `null` si sale con cifras que ya no dicen nada. */
export function cerradaLatex(a: Cerrada): string | null {
  if (a.length === 0) return "0";
  const peso = ({ m }: Termino): number => Number(m.pi !== 0) * 8 + Number(!esCero(m.e)) * 4 + m.atomos.size * 2 + Number(m.rad !== 1n);
  const ts = [...juntarLogaritmos(a)].sort((p, q) => signo(q.k) - signo(p.k) || peso(q) - peso(p) || aNumero(q.m.e) - aNumero(p.m.e));
  if (ts.some(({ k, m }) => [k, m.e].some((q) => String(absoluto(q).n).length > MAX_CIFRAS || String(q.d).length > MAX_CIFRAS))) return null;
  const comun = ts.length > 1 && ts.every((t) => factoresLatex(t, -1) === "") ? ts.reduce((d, { k }) => d / mcd(d, k.d) * k.d, 1n) : 1n;
  const cuerpo = ts.map((t, i) => {
    const k = producto(absoluto(t.k), rac(comun)), arriba = conNumero(k.n, factoresLatex(t, 1)), abajo = factoresLatex(t, -1);
    const den = k.d === 1n ? abajo : conNumero(k.d, abajo);
    return `${signo(t.k) < 0 ? "-" : i ? "+" : ""}${den ? `\\frac{${arriba}}{${den}}` : arriba}`;
  }).join("");
  return comun === 1n ? cuerpo : `\\frac{${cuerpo}}{${comun}}`;
}

/** `F(b) − F(a)` en forma cerrada, contrastada con el valor numérico que ya se conoce. */
export function barrowCerrado(F: Nodo, a: Nodo, b: Nodo, valor: number, tolerancia: number): string | null {
  try {
    const xa = cerradaDe(a), xb = cerradaDe(b), arriba = xb && cerradaDe(F, xb), abajo = xa && cerradaDe(F, xa), r = arriba && abajo && sumar(arriba, menos(abajo));
    return r && Math.abs(valorCerrado(r) - valor) <= tolerancia * (1 + Math.abs(valor)) ? cerradaLatex(r) : null;
  } catch {
    return null;
  }
}
