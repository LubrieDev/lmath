import { racionalCercano, raicesConForma } from "../../math/simbolico/raicesSimbolicas";
import { compilar3D, variablesDe } from "../compilar";
import { POLAR, type Cadena } from "../condiciones";
import { escribir, leerPrograma, transformar } from "../programa";
import {
  coeficiente, constanteDe, constanteP, elevado, atomo, escalarP, esPolinomio, fraccionesDe, gradoP, negadoP, polinomioDe, productoP, restaP, sumaP, valorP, variable, variablesP,
  type Poli, entreP } from "./algebra";
import { aproximar, deFraccion, numero, soloFraccion, type Exacto } from "./numero";
import { raizP, simplificarP, sustituirP } from "./primitivas";
import { deValor, propuestas } from "./reconocer";

export const LETRAS_DOMINIO = ["x", "y", "z", "r", "theta", "rho", POLAR] as const;
export type SistemaDominio = "cartesianas" | "cilindricas" | "esfericas";
/** Los límites de una integral, de fuera adentro; todo texto en las variables anteriores. */
export interface Dominio {
  readonly sistema: SistemaDominio;
  readonly variables: readonly string[];
  readonly tramos: readonly (readonly [string, string])[];
  /** `x`, `y` y, si hay tres dimensiones, `z` en esas variables. */
  readonly cambio: readonly string[];
  readonly jacobiano: string;
  /** Algún límite no tiene forma exacta. */
  readonly aproximado?: true;
}

const HIPERBOLICAS: Readonly<Record<string, string>> = { sinh: "((e^(#)-e^(-(#)))/2)", cosh: "((e^(#)+e^(-(#)))/2)", tanh: "((e^(#)-e^(-(#)))/(e^(#)+e^(-(#))))" };
export function leerP(texto: string, variables: readonly string[] = LETRAS_DOMINIO): Poli | null {
  const p = leerPrograma(texto);
  return p && polinomioDe(transformar(p, (q) => {
    const h = q.clase === "funcion" ? HIPERBOLICAS[q.nombre] : undefined;
    return h && q.clase === "funcion" ? leerPrograma(h.replace(/#/g, escribir(q.argumentos[0]))) : null;
  }), variables);
}

const exactoTexto = (x: Exacto): string => x.flatMap(({ s, p, q }) => s.map(({ r, c }) =>
  [`(${c.n}/${c.d})`, ...(r === 1n ? [] : [`sqrt(${r})`]), ...(p ? [`pi^(${p})`] : []), ...(q.n ? [`e^(${q.n}/${q.d})`] : [])].join("*"))).join("+") || "0";
const FUNCIONES = { raiz: "sqrt", ln: "log", exp: "exp", sin: "sin", cos: "cos", tan: "tan", atan: "atan", asin: "asin" } as const;
/** El texto que vuelve a leerse como el mismo polinomio. */
export const textoP = (p: Poli): string => p.map((t) => [`(${exactoTexto(t.c)})`, ...t.m.map(({ a, k }) =>
  `(${a.clase === "var" ? a.clave : a.clase === "pol" ? `(${textoP(a.de)})` : a.clase === "exp" ? `e^(${textoP(a.de)})` : `${FUNCIONES[a.clase]}(${textoP(a.de)})`})${k === 1 ? "" : `^(${k})`}`)].join("*")).join("+") || "0";

export interface Hecho { readonly menor: Poli; readonly mayor: Poli }
const fr = (n: number, d = 1): Exacto => deFraccion({ n: BigInt(n), d: BigInt(d) });
const enteroP = (n: number): Poli => constanteP(fr(n));
const valorDe = (p: Poli): number | null => { const v = variablesP(p).size === 0 ? valorP(p, new Map()).n : NaN; return Number.isFinite(v) ? v : null; };
const tiene = (p: Poli, v: string): boolean => variablesP(p).has(v);
const enV = (p: Poli, v: string, x: number): number => valorP(p, new Map([[v, numero(x)]])).n;

/** Las desigualdades, como pares `menor ≤ mayor`; `null` si alguna no se sabe leer. */
export function hechosDe(cadenas: readonly Cadena[]): Hecho[] | null {
  const hechos: Hecho[] = [];
  for (const { lados, signos } of cadenas) for (const [i, s] of signos.entries()) {
    const [a, b] = s === "le" ? [lados[i], lados[i + 1]] : [lados[i + 1], lados[i]];
    if (/Infinity/.test(a) || /Infinity/.test(b)) return null;
    const menor = leerP(a), mayor = leerP(b);
    if (!menor || !mayor) return null;
    hechos.push({ menor: simplificarP(menor), mayor: simplificarP(mayor) });
  }
  return hechos;
}

interface Cotas { readonly bajo: Poli; readonly alto: Poli; readonly aproximado?: boolean }
/** Lo que un hecho dice de `v` si no la deja escondida: cotas por abajo y por arriba. */
export function despejar({ menor, mayor }: Hecho, v: string): { bajo?: Poli; alto?: Poli } | null {
  const d = restaP(mayor, menor), con = d.filter((t) => t.m.some((f) => f.a.clave === v)), sin = d.filter((t) => !con.includes(t));
  if (con.length === 0 || tiene(sin, v)) return null;
  const grado = con[0].m.find((f) => f.a.clave === v)!.k, a = con.reduce<Poli>((s, t) => sumaP(s, [{ c: t.c, m: t.m.filter((f) => f.a.clave !== v) }]), []), k = constanteDe(a);
  if (!k || !con.every((t) => t.m.find((f) => f.a.clave === v)?.k === grado)) return null;
  const corte = simplificarP(entreP(negadoP(sin), a) ?? []), sube = aproximar(k) > 0;
  if (grado === 1) return sube ? { bajo: corte } : { alto: corte };
  if (grado !== 2 || sube) return null;
  const r = raizP(corte);
  return { bajo: negadoP(r), alto: r };
}

const lista = (cotas: readonly ReturnType<typeof despejar>[], lado: "bajo" | "alto"): Poli[] => cotas.flatMap((c) => c?.[lado] ? [c[lado]!] : []);
const iguales = (a: Poli, b: Poli): boolean => simplificarP(restaP(a, b)).length === 0;
/** La más exigente de varias cotas; solo se elige sin dudar entre constantes o entre iguales. */
function exigente(cs: readonly Poli[], mayor: boolean): Poli | null {
  if (cs.length === 0) return null;
  const vs = cs.map(valorDe);
  if (vs.every((v) => v !== null)) return cs[vs.indexOf((mayor ? Math.max : Math.min)(...vs as number[]))];
  return cs.every((c) => iguales(c, cs[0])) ? cs[0] : null;
}

/** El tramo de `v` donde `d(v) ≥ 0`, si es uno solo; un lado sin cota no tiene fin. */
function dondePositivo(d: Poli, v: string, dentro: readonly [number, number]): Partial<Cotas> | null {
  const raices: { n: number; p?: Poli; exacto: boolean }[] = [], r = fraccionesDe(d);
  if (esPolinomio(d) && r && gradoP(d) <= 12) {
    const p = Array.from({ length: gradoP(d) + 1 }, () => ({ n: 0n, d: 1n }));
    d.forEach((t, i) => { p[t.m[0]?.k ?? 0] = r[i]; });
    for (const { raiz, exacto } of raicesConForma(p)) {
      const n = numero(raiz.valor, exacto && deValor(raiz.valor, exacto).x);
      raices.push({ n: n.n, p: n.x ? constanteP(n.x) : enteroP(0), exacto: n.x !== null });
      if (!n.x) raices[raices.length - 1] = { n: n.n, p: decimalP(n.n), exacto: false };
    }
  } else {
    const f = (x: number): number => enV(d, v, x), N = 4000, L = 20, vistos: number[] = [];
    let previo = f(-L);
    for (let i = 1; i <= N; i++) {
      const a = -L + 2 * L * (i - 1) / N, b = -L + 2 * L * i / N, fb = f(b);
      if (fb === 0) vistos.push(b);
      else if (Number.isFinite(previo) !== Number.isFinite(fb) || previo * fb < 0) {
        const bien = (x: number): boolean => Number.isFinite(previo) !== Number.isFinite(fb) ? Number.isFinite(f(x)) === Number.isFinite(previo) : f(x) * previo > 0;
        let [p, q] = [a, b];
        for (let k = 0; k < 70; k++) { const m = (p + q) / 2; if (bien(m)) p = m; else q = m; }
        vistos.push((p + q) / 2);
      }
      previo = fb;
    }
    for (const x of vistos) {
      if (raices.some((o) => Math.abs(o.n - x) < 1e-7)) continue;
      const e = propuestas(Math.abs(x) < 1e-9 ? 0 : x).find((c) => { const w = valorP(d, new Map([[v, numero(0, c)]])); return w.x ? w.x.length === 0 : Math.abs(w.n) < 1e-10; });
      raices.push(e ? { n: aproximar(e), p: constanteP(e), exacto: true } : { n: x, p: decimalP(x), exacto: false });
    }
  }
  raices.push({ n: -Infinity, exacto: true }, { n: Infinity, exacto: true });
  raices.sort((a, b) => a.n - b.n);
  const buenos = raices.slice(1).flatMap((b, i) => { const a = raices[i], x = Number.isFinite(a.n) ? Number.isFinite(b.n) ? (a.n + b.n) / 2 : a.n + 1 : Number.isFinite(b.n) ? b.n - 1 : 0, m = enV(d, v, x); return m > 0 && b.n > dentro[0] + 1e-9 && a.n < dentro[1] - 1e-9 ? [i] : []; });
  if (buenos.length === 0 || buenos.some((i, k) => k > 0 && i !== buenos[k - 1] + 1)) return null;
  const a = raices[buenos[0]], b = raices[buenos[buenos.length - 1] + 1];
  return { ...(a.p ? { bajo: a.p } : {}), ...(b.p ? { alto: b.p } : {}), ...(a.exacto && b.exacto ? {} : { aproximado: true }) };
}
const decimalP = (v: number): Poli => { const r = racionalCercano(v, 10n ** 12n) ?? { n: BigInt(Math.round(v * 1e12)), d: 10n ** 12n }; return constanteP(deFraccion(r)); };

/** Dónde vive la última variable que queda: cotas constantes o, entre dos funciones, sus cruces. */
function tramoDe(v: string, hechos: readonly Hecho[]): Cotas | null {
  const bajos: Poli[] = [], altos: Poli[] = [], otros: Hecho[] = [];
  for (const h of hechos) {
    const c = despejar(h, v);
    if (!c) { otros.push(h); continue; }
    if (c.bajo) bajos.push(c.bajo);
    if (c.alto) altos.push(c.alto);
  }
  let aproximado = false;
  for (const h of otros) {
    const d = restaP(h.mayor, h.menor);
    if ([...variablesP(d)].some((o) => o !== v)) return null;
    if (!variablesP(d).size) continue;
    const lim = [exigente(bajos, true), exigente(altos, false)].map((p, i) => p ? valorDe(p)! : [-Infinity, Infinity][i]) as [number, number];
    // Con las dos cotas puestas, basta con que se cumpla entre ellas.
    if (lim.every(Number.isFinite) && [0.03, 0.27, 0.5, 0.71, 0.96].every((k) => enV(d, v, lim[0] + k * (lim[1] - lim[0])) >= 0)) continue;
    const c = dondePositivo(d, v, lim);
    if (!c) { if (lim.every(Number.isFinite)) return null; continue; }
    if (c.bajo) bajos.push(c.bajo);
    if (c.alto) altos.push(c.alto);
    aproximado ||= !!c.aproximado;
  }
  const bajo = exigente(bajos, true), alto = exigente(altos, false), a = bajo && valorDe(bajo), b = alto && valorDe(alto);
  return bajo && alto && a !== null && b !== null && b > a + 1e-12 ? { bajo, alto, aproximado } : null;
}

interface Llano { readonly variables: string[]; readonly tramos: [Poli, Poli][]; readonly cambio: Poli[]; readonly jacobiano: Poli; readonly polar: boolean; readonly aproximado: boolean }
/** El arco común a varios semiplanos por el centro, en doceavos de π. */
function arcoDe(normales: readonly (readonly [number, number])[]): readonly [number, number] | null {
  let arco: [number, number] = [0, 24], entero = true;
  for (const [a, b] of normales) {
    const k = Math.atan2(b, a) * 12 / Math.PI, c = Math.round(k);
    if (Math.abs(k - c) > 1e-9) return null;
    if (entero) { arco = [c - 6, c + 6]; entero = false; continue; }
    const giro = [-24, 0, 24].map((g): [number, number] => [Math.max(arco[0], c - 6 + g), Math.min(arco[1], c + 6 + g)]).filter(([p, q]) => q > p);
    if (giro.length !== 1) return null;
    [arco] = giro;
  }
  return arco[0] >= 24 ? [arco[0] - 24, arco[1] - 24] : arco[1] <= 0 && arco[0] < -6 ? [arco[0] + 24, arco[1] + 24] : arco;
}
const angulo = (k: number): Poli => constanteP([{ s: fr(k, 12)[0]?.s ?? [], p: 1, q: { n: 0n, d: 1n } }].filter((g) => g.s.length));

interface Conica { readonly centro: readonly Poli[]; /** Los semiejes, con su cuadrado. */ readonly cuadrados: readonly Exacto[]; readonly interior: boolean }
/** `mayor - menor ≥ 0` como el interior o el exterior de una elipse o un elipsoide de ejes paralelos a los de coordenadas. */
function conica({ menor, mayor }: Hecho, vs: readonly string[]): Conica | null {
  const d = restaP(mayor, menor);
  if (!esPolinomio(d) || gradoP(d) !== 2 || d.some((t) => t.m.length > 1) || [...variablesP(d)].some((v) => !vs.includes(v))) return null;
  const A = vs.map((v) => coeficiente(d, { [v]: 2 }).x!), interior = A[0].length > 0 && aproximar(A[0]) < 0;
  if (!A.every((a) => a.length > 0 && aproximar(a) < 0 === interior && soloFraccion(a))) return null;
  const centro = vs.map((v, i) => escalarP(entreP(constanteP(coeficiente(d, { [v]: 1 }).x!), constanteP(A[i]))!, fr(-1, 2)));
  const k = vs.reduce<Poli>((s, v, i) => restaP(s, productoP(constanteP(A[i]), productoP(centro[i], centro[i]))), constanteP(coeficiente(d, {}).x!));
  const cuadrados = A.map((a) => constanteDe(negadoP(entreP(k, constanteP(a))!))!);
  return cuadrados.every((c) => aproximar(c) > 0) ? { centro, cuadrados, interior } : null;
}
const mismoCentro = (a: Conica, b: Conica): boolean => a.centro.every((c, i) => iguales(c, b.centro[i]));

/** Un disco, una corona o un sector suyo, también con forma de elipse. */
function enPolares(hechos: readonly Hecho[], [a, b]: readonly string[]): Llano | null {
  const cs = hechos.map((h) => conica(h, [a, b])), dentro = cs.filter((c): c is Conica => !!c?.interior), fuera = cs.filter((c): c is Conica => c !== null && !c.interior);
  if (dentro.length !== 1 || fuera.length > 1) return null;
  const [c] = dentro, [h] = fuera, redonda = iguales(constanteP(c.cuadrados[0]), constanteP(c.cuadrados[1])), razon = h ? entreP(constanteP(h.cuadrados[0]), constanteP(c.cuadrados[0])) : [];
  if (h && (!mismoCentro(c, h) || !razon || !iguales(productoP(razon, constanteP(c.cuadrados[1])), constanteP(h.cuadrados[1])))) return null;
  const normales: [number, number][] = [];
  for (const [i, hecho] of hechos.entries()) {
    if (cs[i]) continue;
    const d = restaP(hecho.mayor, hecho.menor);
    if (!esPolinomio(d) || gradoP(d) !== 1 || !redonda && d.filter((t) => t.m.length).length > 1) return null;
    if (Math.abs(valorP(d, new Map([[a, numero(valorDe(c.centro[0])!)], [b, numero(valorDe(c.centro[1])!)]])).n) > 1e-12) return null;
    normales.push([coeficiente(d, { [a]: 1 }).n, coeficiente(d, { [b]: 1 }).n]);
  }
  const arco = arcoDe(normales), r = variable("r"), t = variable("theta"), semiejes = c.cuadrados.map((q) => raizP(constanteP(q)));
  if (!arco) return null;
  const [ea, eb] = redonda ? [enteroP(1), enteroP(1)] : semiejes;
  return {
    variables: ["theta", "r"], tramos: [[angulo(arco[0]), angulo(arco[1])], [h ? raizP(redonda ? constanteP(h.cuadrados[0]) : razon!) : [], redonda ? semiejes[0] : enteroP(1)]], polar: true, aproximado: false,
    cambio: [sumaP(c.centro[0], productoP(ea, productoP(r, elevado(atomo("cos", t))))), sumaP(c.centro[1], productoP(eb, productoP(r, elevado(atomo("sin", t)))))], jacobiano: productoP(r, productoP(ea, eb)),
  };
}

const pares = (bajos: readonly Poli[], altos: readonly Poli[]): (readonly [Poli, Poli])[] => {
  const uno = exigente(bajos, true), otro = exigente(altos, false);
  return (uno ? [uno] : bajos).flatMap((b) => (otro ? [otro] : altos).map((a) => [b, a] as const));
};
/** ¿Son esas dos cotas las que aprietan en todo el tramo? Una que solo aprieta en una parte lo partiría. */
const mandan = (bajo: Poli, alto: Poli, bajos: readonly Poli[], altos: readonly Poli[], v: string, t: Cotas): boolean => {
  const [a, b] = [valorDe(t.bajo!)!, valorDe(t.alto!)!];
  return [0.01, 0.13, 0.37, 0.5, 0.68, 0.9, 0.99].every((k) => { const x = a + k * (b - a); return bajos.every((c) => enV(c, v, x) <= enV(bajo, v, x) + 1e-9) && altos.every((c) => enV(c, v, x) >= enV(alto, v, x) - 1e-9); });
};

/** Una variable entre dos funciones de la otra. */
function enBandas(hechos: readonly Hecho[], [a, b]: readonly string[], alReves = false): Llano | null {
  for (const [fuera, dentro] of alReves ? [[b, a]] : [[a, b], [b, a]]) {
    const suyos = hechos.filter((h) => tiene(h.menor, dentro) || tiene(h.mayor, dentro)), cotas = suyos.map((h) => despejar(h, dentro));
    if (!cotas.every((c) => c !== null)) continue;
    const [bajos, altos] = [lista(cotas, "bajo"), lista(cotas, "alto")], resto = hechos.filter((h) => !suyos.includes(h));
    const elegido = pares(bajos, altos).flatMap(([bajo, alto]) => { const t = tramoDe(fuera, [...resto, { menor: bajo, mayor: alto }]); return t && mandan(bajo, alto, bajos, altos, fuera, t) ? [{ bajo, alto, t }] : []; })[0];
    if (!elegido) continue;
    const { bajo, alto, t } = elegido;
    return { variables: [fuera, dentro], tramos: [[t.bajo!, t.alto!], [bajo, alto]], cambio: [variable(a), variable(b)], jacobiano: enteroP(1), polar: false, aproximado: !!t.aproximado };
  }
  return null;
}
/** Un disco con el centro del plano en su borde: visto desde ahí, `r` llega hasta `2a·cos θ + 2b·sen θ`. */
function desdeElOrigen(hechos: readonly Hecho[], [a, b]: readonly string[]): Llano | null {
  const [c, ...sobra] = hechos.flatMap((h) => conica(h, [a, b]) ?? []);
  if (!c?.interior || sobra.length || !iguales(constanteP(c.cuadrados[0]), constanteP(c.cuadrados[1]))) return null;
  const [p, q] = c.centro, normales: [number, number][] = [[valorDe(p)!, valorDe(q)!]];
  if (!iguales(sumaP(productoP(p, p), productoP(q, q)), constanteP(c.cuadrados[0]))) return null;
  for (const h of hechos) {
    if (conica(h, [a, b])) continue;
    const d = restaP(h.mayor, h.menor);
    if (!esPolinomio(d) || gradoP(d) !== 1 || coeficiente(d, {}).n !== 0) return null;
    normales.push([coeficiente(d, { [a]: 1 }).n, coeficiente(d, { [b]: 1 }).n]);
  }
  const arco = arcoDe(normales), r = variable("r"), t = variable("theta"), [cos, sin] = [elevado(atomo("cos", t)), elevado(atomo("sin", t))];
  return arco && {
    variables: ["theta", "r"], tramos: [[angulo(arco[0]), angulo(arco[1])], [[], escalarP(sumaP(productoP(p, cos), productoP(q, sin)), fr(2))]], polar: true, aproximado: false,
    cambio: [productoP(r, cos), productoP(r, sin)], jacobiano: r,
  };
}

/** `variante`: 0, la mejor; 1, sin polares; 2, integrando antes en el otro eje; 3, en polares desde el origen. */
type Variante = 0 | 1 | 2 | 3;
const enElPlano = (hechos: readonly Hecho[], ejes: readonly string[], variante: Variante = 0): Llano | null => variante === 3 ? desdeElOrigen(hechos, ejes) : variante === 0 ? enPolares(hechos, ejes) ?? enBandas(hechos, ejes) : enBandas(hechos, ejes, variante === 2);

const aTexto = (d: { sistema: SistemaDominio; variables: string[]; tramos: [Poli, Poli][]; cambio: Poli[]; jacobiano: Poli; aproximado: boolean }): Dominio => ({
  sistema: d.sistema, variables: d.variables, tramos: d.tramos.map(([p, q]) => [textoP(p), textoP(q)] as const), cambio: d.cambio.map(textoP), jacobiano: textoP(d.jacobiano), ...(d.aproximado ? { aproximado: true as const } : {}),
});

/** Una bola, media, un octante o lo que deja fuera un cono; también con forma de elipsoide. */
function enEsfericas(hechos: readonly Hecho[]): Dominio | null {
  const ejes = ["x", "y", "z"], cs = hechos.map((h) => conica(h, ejes)), dentro = cs.filter((c): c is Conica => !!c?.interior), fuera = cs.filter((c): c is Conica => c !== null && !c.interior);
  if (dentro.length !== 1 || fuera.length > 1) return null;
  const [c] = dentro, [h] = fuera, redonda = c.cuadrados.every((q) => iguales(constanteP(q), constanteP(c.cuadrados[0])));
  if (h && (!mismoCentro(c, h) || !redonda || !h.cuadrados.every((q) => iguales(constanteP(q), constanteP(h.cuadrados[0]))))) return null;
  const normales: [number, number][] = [], centro = new Map(ejes.map((v, i) => [v, numero(valorDe(c.centro[i])!)]));
  let polar: [Poli, Poli] = [[], angulo(12)];
  for (const [i, hecho] of hechos.entries()) {
    if (cs[i]) continue;
    const d = restaP(hecho.mayor, hecho.menor), cono = redonda && c.centro.every((k) => k.length === 0) ? aperturaDe(d) : null;
    if (cono) { polar = cono.sube ? [polar[0], cono.angulo] : [cono.angulo, polar[1]]; continue; }
    if (!esPolinomio(d) || gradoP(d) !== 1 || Math.abs(valorP(d, centro).n) > 1e-12) return null;
    const [nx, ny, nz] = ejes.map((v) => coeficiente(d, { [v]: 1 }).n);
    if (nz && (nx || ny) || !redonda && nx && ny) return null;
    if (nz) polar = nz > 0 ? [polar[0], valorDe(polar[1])! > Math.PI / 2 ? angulo(6) : polar[1]] : [angulo(6), polar[1]];
    else normales.push([nx, ny]);
  }
  const arco = arcoDe(normales);
  if (!arco) return null;
  const R = c.cuadrados.map((q) => raizP(constanteP(q))), rho = variable("rho"), [t, p] = [variable("theta"), variable(POLAR)], f = (n: "sin" | "cos", v: Poli): Poli => elevado(atomo(n, v));
  const semi = redonda ? [enteroP(1), enteroP(1), enteroP(1)] : R, direccion = [productoP(f("sin", p), f("cos", t)), productoP(f("sin", p), f("sin", t)), f("cos", p)];
  return aTexto({
    sistema: "esfericas", variables: ["theta", POLAR, "rho"], tramos: [[angulo(arco[0]), angulo(arco[1])], polar, [h ? raizP(constanteP(h.cuadrados[0])) : [], redonda ? R[0] : enteroP(1)]], aproximado: false,
    cambio: direccion.map((d, i) => sumaP(c.centro[i], productoP(semi[i], productoP(rho, d)))), jacobiano: productoP(productoP(productoP(rho, rho), f("sin", p)), semi.reduce(productoP, enteroP(1))),
  });
}
/** `z ≥ k√(x²+y²)` y su contrario: hasta qué ángulo con el eje `z` llega. */
function aperturaDe(d: Poli): { sube: boolean; angulo: Poli } | null {
  const z = d.find((t) => t.m.length === 1 && t.m[0].a.clave === "z" && t.m[0].k === 1), r = d.find((t) => t.m.length === 1 && t.m[0].a.clase === "raiz" && t.m[0].k === 1), circulo = sumaP(productoP(variable("x"), variable("x")), productoP(variable("y"), variable("y")));
  if (d.length !== 2 || !z || !r || !iguales(r.m[0].a.de, circulo) || aproximar(z.c) * aproximar(r.c) > 0) return null;
  const k = -aproximar(r.c) / aproximar(z.c), a = Math.atan2(1, k) * 12 / Math.PI;
  return Math.abs(a - Math.round(a)) < 1e-9 ? { sube: aproximar(z.c) > 0, angulo: angulo(Math.round(a)) } : null;
}

function enCartesianas(hechos: readonly Hecho[], dimension: 2 | 3, variante: Variante): Dominio | null {
  if (dimension === 2) {
    const d = enElPlano(hechos, ["x", "y"], variante);
    return d && aTexto({ ...d, sistema: d.polar ? "cilindricas" : "cartesianas" });
  }
  const bola = variante === 0 ? enEsfericas(hechos) : null;
  if (bola) return bola;
  // Una base redonda da una cuenta mucho más corta que cualquier otra: se busca antes en los tres ejes.
  for (const soloPolar of [true, false]) {
    if (!soloPolar) { const d = variante === 0 && enRodajas(hechos); if (d) return d; }
    for (const [i, ejes] of [["x", "y"], ["x", "z"], ["y", "z"]].entries()) {
      const v = ["z", "y", "x"][i], suyos = hechos.filter((h) => tiene(h.menor, v) || tiene(h.mayor, v)), cotas = suyos.map((h) => despejar(h, v));
      if (!cotas.every((c) => c !== null)) continue;
      const bajos = lista(cotas, "bajo"), altos = lista(cotas, "alto"), resto = hechos.filter((h) => !suyos.includes(h));
      const elegido = pares(bajos, altos).flatMap(([bajo, alto]) => {
        const sombra = sombraDe(bajo, alto), suelo = enElPlano(resto, ejes, variante) ?? (sombra && enElPlano([...resto, sombra], ejes, variante));
        return suelo && (suelo.polar || !soloPolar) && caben(suelo, ejes, [[bajo, alto], ...bajos.map((b) => [b, bajo] as const), ...altos.map((a) => [alto, a] as const)]) ? [{ suelo, bajo, alto }] : [];
      })[0];
      if (!elegido) continue;
      const { suelo, bajo, alto } = elegido;
      const poner = (p: Poli): Poli | null => { const [a, b] = suelo.cambio, q = suelo.polar ? sustituirP(p, ejes[0], renombrada(a)) : p, s = q && suelo.polar ? sustituirP(q, ejes[1], b) : q; return s && (suelo.polar ? sustituirP(s, "§", variable("r")) : s); };
      const [desde, hasta] = [poner(bajo), poner(alto)];
      if (!desde || !hasta) continue;
      const cambio: Poli[] = [];
      [...ejes, v].forEach((e, k) => { cambio[["x", "y", "z"].indexOf(e)] = [...suelo.cambio, variable(v)][k]; });
      return aTexto({ sistema: suelo.polar ? "cilindricas" : "cartesianas", variables: [...suelo.variables, v], tramos: [...suelo.tramos, [desde, hasta]], cambio, jacobiano: suelo.jacobiano, aproximado: suelo.aproximado });
    }
  }
  return null;
}
/** Un cuerpo de rodajas redondas con el radio según la altura: el casquete de una bola o lo que queda de ella. */
function enRodajas(hechos: readonly Hecho[]): Dominio | null {
  for (const v of ["z", "y", "x"]) {
    const ejes = ["x", "y", "z"].filter((e) => e !== v), redondos = hechos.filter((h) => ejes.some((e) => tiene(h.menor, e) || tiene(h.mayor, e)));
    if (redondos.length !== 1) continue;
    const d = restaP(redondos[0].mayor, redondos[0].menor), [a, b] = ejes.map((e) => coeficiente(d, { [e]: 2 }).x), k = a && b && iguales(constanteP(a), constanteP(b)) && aproximar(a) < 0 ? a : null;
    if (!esPolinomio(d) || !k) continue;
    const g = restaP(d, escalarP(sumaP(productoP(variable(ejes[0]), variable(ejes[0])), productoP(variable(ejes[1]), variable(ejes[1]))), k)), cuadrado = entreP(negadoP(g), constanteP(k));
    if (!cuadrado || [...variablesP(g)].some((e) => e !== v)) continue;
    const t = tramoDe(v, [...hechos.filter((h) => h !== redondos[0]), { menor: [], mayor: cuadrado }]);
    if (!t) continue;
    const r = variable("r"), cambio: Poli[] = [];
    [productoP(r, elevado(atomo("cos", variable("theta")))), productoP(r, elevado(atomo("sin", variable("theta")))), variable(v)].forEach((p, i) => { cambio[["x", "y", "z"].indexOf([...ejes, v][i])] = p; });
    return aTexto({ sistema: "cilindricas", variables: [v, "theta", "r"], tramos: [[t.bajo!, t.alto!], [[], angulo(24)], [[], raizP(cuadrado)]], cambio, jacobiano: r, aproximado: !!t.aproximado });
  }
  return null;
}
const renombrada = (p: Poli): Poli => sustituirP(p, "r", variable("§")) ?? p;
/** La base de un cuerpo: donde su suelo queda por debajo de su techo. */
function sombraDe(menor: Poli, mayor: Poli): Hecho | null {
  const cuadrado = (p: Poli): Poli | null => p.length === 1 && p[0].m.length === 1 && p[0].m[0].a.clase === "raiz" && p[0].m[0].k === 1 && aproximar(p[0].c) > 0 ? productoP(p, p) : null;
  const a = cuadrado(menor) ?? (menor.length === 0 ? [] : (valorDe(menor) ?? -1) > 0 ? productoP(menor, menor) : null), b = cuadrado(mayor) ?? (constanteDe(mayor) ? productoP(mayor, mayor) : null);
  if (a && b && (cuadrado(menor) || cuadrado(mayor))) return { menor: a, mayor: b };
  if (iguales(negadoP(menor), mayor) && cuadrado(mayor)) return { menor: [], mayor: cuadrado(mayor)! };
  return { menor, mayor };
}
/** En la base entera, cada suelo está de verdad por debajo de su techo. */
function caben({ variables: [u, v], tramos, cambio }: Llano, [a, b]: readonly string[], parejas: readonly (readonly [Poli, Poli])[]): boolean {
  const alzadas = parejas.map(([bajo, alto]) => restaP(alto, bajo));
  for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) {
    const en = new Map<string, ReturnType<typeof numero>>(), poner = (n: string, [p, q]: readonly [Poli, Poli], k: number): void => { const [x, y] = [valorP(p, en).n, valorP(q, en).n]; en.set(n, numero(x + (y - x) * k)); };
    poner(u, tramos[0], i / 12); poner(v, tramos[1], j / 12);
    const punto = new Map([[a, numero(valorP(cambio[0], en).n)], [b, numero(valorP(cambio[1], en).n)]]);
    if (!alzadas.every((h) => valorP(h, punto).n >= -1e-9)) return false;
  }
  return true;
}

/** Sin tramo para `θ`, se recorre donde el radio no es negativo: `r ≤ 2cos θ` se cierra en media vuelta. */
function vueltaDe(largo: Poli): readonly [number, number] | null {
  const signo = (k: number): number => { const v = valorP(largo, new Map([["theta", numero(k * Math.PI / 12)]])).n; return Math.abs(v) < 1e-9 ? 0 : Math.sign(v); };
  const buenos = Array.from({ length: 240 }, (_, i) => signo((i + 0.5) / 10) > 0);
  if (buenos.every(Boolean)) return [0, 24];
  const entradas = buenos.flatMap((v, i) => v && !buenos[(i + 239) % 240] ? [i] : []);
  if (entradas.length !== 1) return null;
  const desde = entradas[0], largoArco = buenos.filter(Boolean).length;
  if (desde % 10 || largoArco % 10) return null;
  const a = desde / 10, b = a + largoArco / 10;
  return b > 24 ? [a - 24, b - 24] : [a, b];
}

/** ¿Va cada límite de menos a más en toda la región? */
function enOrden({ variables, tramos }: Dominio): boolean {
  const L = tramos.map((t, i) => t.map((s) => compilar3D(s, i ? variables.slice(0, i) : ["x"])));
  if (L.some((t) => t.some((f) => !f))) return false;
  const v: [number, number, number] = [0, 0, 0], K = [0.004, 0.09, 0.27, 0.41, 0.5, 0.63, 0.78, 0.92, 0.996];
  const baja = (e: number): boolean => {
    if (e === tramos.length) return true;
    const [a, b] = L[e].map((f) => f!(...v));
    return b >= a - 1e-9 * (1 + Math.abs(a)) && (e > 0 || b > a + 1e-12) && K.every((k) => { v[e] = a + (b - a) * k; return baja(e + 1); });
  };
  return baja(0);
}

/** Límites escritos ya en `r`, `θ` o en esféricas; lo que no se diga es la vuelta entera. */
function enCurvilineas(hechos: readonly Hecho[], dimension: 2 | 3, esfericas: boolean): Dominio | null {
  const variables = esfericas ? ["theta", POLAR, "rho"] : dimension === 3 ? ["theta", "r", "z"] : ["theta", "r"], defecto: Readonly<Record<string, readonly [Poli, Poli | null]>> = { theta: [[], angulo(24)], [POLAR]: [[], angulo(12)], r: [[], null], rho: [[], null] };
  const tramos: [Poli, Poli][] = [];
  let conAngulo = false;
  for (const [i, v] of variables.entries()) {
    const libres = variables.slice(0, i), cotas = hechos.filter((h) => tiene(h.menor, v) || tiene(h.mayor, v)).filter((h) => variables.slice(i + 1).every((o) => !tiene(h.menor, o) && !tiene(h.mayor, o))).map((h) => despejar(h, v));
    if (!cotas.every((c) => c !== null)) return null;
    if (v === "theta") conAngulo = cotas.length > 0;
    const bajo = exigente(lista(cotas, "bajo"), true) ?? defecto[v]?.[0], alto = exigente(lista(cotas, "alto"), false) ?? defecto[v]?.[1];
    if (!bajo || !alto || [...variablesP(bajo), ...variablesP(alto)].some((o) => !libres.includes(o))) return null;
    tramos.push([bajo, alto]);
  }
  if (!esfericas && !conAngulo) {
    const arco = vueltaDe(restaP(tramos[1][1], tramos[1][0]));
    if (!arco) return null;
    tramos[0] = [angulo(arco[0]), angulo(arco[1])];
  }
  const f = (n: "sin" | "cos", v: string): Poli => elevado(atomo(n, variable(v))), r = esfericas ? productoP(variable("rho"), f("sin", POLAR)) : variable("r"), plano = [productoP(r, f("cos", "theta")), productoP(r, f("sin", "theta"))];
  return aTexto({
    sistema: esfericas ? "esfericas" : "cilindricas", variables, tramos, aproximado: false, cambio: dimension === 2 ? plano : [...plano, esfericas ? productoP(variable("rho"), f("cos", POLAR)) : variable("z")],
    jacobiano: esfericas ? productoP(productoP(variable("rho"), variable("rho")), f("sin", POLAR)) : variable("r"),
  });
}

/** Los límites de integración de una región escrita con desigualdades; `null` si no se saben poner. */
export function dominioDe(cadenas: readonly Cadena[], dimension: 2 | 3, variante: Variante = 0): Dominio | null {
  const d = sinComprobar(cadenas, dimension, variante);
  return d && enOrden(d) ? d : null;
}
function sinComprobar(cadenas: readonly Cadena[], dimension: 2 | 3, variante: Variante): Dominio | null {
  const nombres = new Set(cadenas.flatMap((c) => c.lados.flatMap((l) => [...variablesDe(l) ?? ["?"]]))), hechos = hechosDe(cadenas);
  if (!hechos || !hechos.length || ![...nombres].every((n) => (LETRAS_DOMINIO as readonly string[]).includes(n))) return null;
  const esfericas = nombres.has("rho") || nombres.has(POLAR), curvas = esfericas || nombres.has("r") || nombres.has("theta");
  if (curvas) return variante > 0 || nombres.has("x") || nombres.has("y") || esfericas && (nombres.has("z") || nombres.has("r") || dimension === 2) || dimension === 2 && nombres.has("z") ? null : enCurvilineas(hechos, dimension, esfericas);
  return dimension === 2 && nombres.has("z") ? null : enCartesianas(hechos, dimension, variante);
}

/** Entre qué valores de `v` una función queda por encima de la otra. */
export function entreFunciones(f: Poli, g: Poli, v: string): readonly [string, string] | null {
  for (const d of [restaP(f, g), restaP(g, f)]) { const c = dondePositivo(d, v, [-Infinity, Infinity]); if (c?.bajo && c.alto && !c.aproximado) return [textoP(c.bajo), textoP(c.alto)]; }
  return null;
}
