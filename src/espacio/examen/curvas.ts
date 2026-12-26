import type { Paso } from "../../desarrollo/contratos";
import { longitudDeCurva } from "../analisis";
import { triedroDe } from "../campos";
import { trayectoria } from "../composicion";
import { separarCondiciones } from "../condiciones";
import type { Objeto3D, Triedro3D } from "../contratos";
import { cruz, norma } from "../vectores";
import { constanteDe, derivarP, letraDe, negadoP, poliLatex, potenciaP, productoP, restaP, sumaP, inversoP, valorP, type Poli } from "./algebra";
import type { Dato } from "./contratos";
import { leerP, textoP } from "./dominios";
import { constante } from "./evaluar";
import { conIgual, medidaP, piezasDe, sumaDeIntegrales } from "./integrales";
import type { Estudio } from "./medidas";
import { cifra, deDecimal, entre, igualA, medida, numero, por, UNIDAD, ternaLatex, ternaMedida } from "./numero";
import { cuadradoDe, cuadradoTrigonometrico, raizP, simplificarP } from "./primitivas";
import { propuestas } from "./reconocer";
import { modulo, productoCruz, productoEscalar, terna, type Terna } from "./vector";

type Curva = Extract<Objeto3D, { tipo: "curva" }>;
type TernaP = readonly [Poli, Poli, Poli];
const LARGO_GENERAL = 60;

const cruzP = (a: TernaP, b: TernaP): TernaP => [0, 1, 2].map((i) => { const j = (i + 1) % 3, k = (i + 2) % 3; return simplificarP(restaP(productoP(a[j], b[k]), productoP(a[k], b[j]))); }) as unknown as TernaP;
const escalarPor = (a: TernaP, b: TernaP): Poli => simplificarP(a.map((v, i) => productoP(v, b[i])).reduce(sumaP));
const ternaP = (a: TernaP): string => `\\left(${a.map(poliLatex).join(",\\;")}\\right)`;
const derivada = (a: TernaP, v: string): TernaP | null => { const d = a.map((c) => derivarP(c, v)); return d.every((c) => c !== null) ? d.map((c) => simplificarP(c!)) as unknown as TernaP : null; };

/** Los extremos del parámetro tal como se escribieron; la vuelta entera si no se dicen. */
function extremos(o: Curva): readonly [Poli, Poli] | null {
  for (const { lados, signos } of separarCondiciones(o.linea).escritas) if (lados.length === 3 && lados[1] === o.parametro) {
    const [a, b] = (signos[0] === "le" ? [lados[0], lados[2]] : [lados[2], lados[0]]).map((s) => leerP(s));
    if (a && b) return [a, b];
  }
  const [a, b] = o.rango.map((v) => { const x = propuestas(v)[0] ?? deDecimal(v).x; return x ? leerP(textoP([{ c: x, m: [] }].filter((t) => t.c.length))) : null; });
  return a && b && Math.abs(valorP(b, new Map()).n - o.rango[1]) < 1e-12 ? [a, b] : null;
}

export function estudiarCurva(o: Curva, triedros: readonly Triedro3D[]): Estudio {
  const v = o.parametro, L = letraDe(v).trim(), datos: Dato[] = [], pasos: Paso[] = [], libre = o.condiciones.length === 0 && o.recorte.every((r) => r.every((x) => !Number.isFinite(x)));
  const c = o.componentes.map((s) => leerP(s, [v])), r = c.every((p) => p !== null) ? c as unknown as TernaP : null;
  datos.push({ tex: L, valor: r && extremos(o) ? `\\left[${extremos(o)!.map(poliLatex).join(",\\;")}\\right]` : `\\left[${o.rango.map((x) => cifra(numero(x))).join(",\\;")}\\right]` });
  const suyos = triedros.filter((t) => t.en >= o.rango[0] - 1e-9 && t.en <= o.rango[1] + 1e-9);
  const numerica = (): Estudio => {
    const camino = trayectoria(o.componentes, [v]), largo = libre ? longitudDeCurva(camino, o.rango) : null;
    if (largo !== null) datos.push({ rotulo: "longitud", valor: medida(numero(largo)) });
    for (const t of suyos) {
      const m = triedroDe((s) => camino(s), t.en);
      datos.push({ rotulo: "punto", valor: ternaMedida(camino(t.en).map((x) => numero(x))) });
      if (!m) { datos.push({ rotulo: "tangenteUnitario", aviso: "sinTriedro" }); continue; }
      const h = 1e-3, d = (k: number): number[] => { const [a, b] = [camino(t.en + h * k), camino(t.en - h * k)]; return a.map((x, i) => (x - b[i]) / (2 * h * k)); }, uno = d(1) as unknown as [number, number, number];
      const dos = camino(t.en + h).map((x, i) => (x - 2 * camino(t.en)[i] + camino(t.en - h)[i]) / (h * h)) as unknown as [number, number, number], k = norma(cruz(uno, dos)) / norma(uno) ** 3;
      for (const [rotulo, w] of [["tangenteUnitario", m.tangente], ["normalPrincipal", m.normal], ["binormal", m.binormal]] as const) datos.push({ rotulo, valor: ternaMedida(w.map((x) => numero(Math.abs(x) < 1e-9 ? 0 : Number(x.toPrecision(6))))) });
      datos.push({ rotulo: "curvatura", valor: medida(numero(Number(k.toPrecision(5)))) });
    }
    return { datos, pasos };
  };
  const d1 = r && derivada(r, v), d2 = d1 && derivada(d1, v), d3 = d2 && derivada(d2, v);
  if (!r || !d1 || !d2 || !d3) return numerica();

  const cuadrado = escalarPor(d1, d1), limites = extremos(o), entera = cuadradoDe(cuadrado, 1) ?? cuadradoDe(cuadrado, -1) ?? cuadradoTrigonometrico(cuadrado), piezas = entera && limites ? piezasDe(entera, v, ...limites) : null;
  const signo = entera && valorP(entera, new Map([[v, numero(o.rango[0] + 0.5003 * (o.rango[1] - o.rango[0]))]])).n < 0 ? -1 : 1, positiva = entera && (signo < 0 ? negadoP(entera) : entera), rapidez = positiva ?? raizP(cuadrado);
  pasos.push({ apartado: "curva", reglas: ["velocidad"], tex: `\\vec{r}\\,'(${L})=${ternaP(d1)}` },
    { reglas: ["modulo"], tex: `\\left|\\vec{r}\\,'(${L})\\right|=\\sqrt{${poliLatex(cuadrado)}}${poliLatex(rapidez) === `\\sqrt{${poliLatex(cuadrado)}}` ? "" : `=${piezas && piezas.length > 1 ? `\\left|${poliLatex(rapidez)}\\right|` : poliLatex(rapidez)}`}` });
  if (libre && limites) {
    const [a, b] = limites, n = longitudDeCurva(trayectoria(o.componentes, [v]), o.rango);
    const tramos = piezas ? piezas.map((q) => ({ desde: q.desde, hasta: q.hasta, p: q.signo < 0 ? negadoP(entera!) : entera! })) : [{ desde: a, hasta: b, p: raizP(cuadrado) }];
    const { exacta, valor, pasos: suyosL } = sumaDeIntegrales("L", UNIDAD, "", tramos, v), bien = exacta && (n === null || Math.abs(valor! - n) <= 2e-5 * (1 + n));
    const [plantea, ...hace] = suyosL, total = n ?? valor;
    pasos.push({ ...plantea, reglas: ["longitudArco"], formulas: [`L=\\int_{a}^{b}\\left|\\vec{r}\\,'(${L})\\right|\\,d${L}`] });
    if (bien) { pasos.push(...hace); datos.push({ rotulo: "longitud", valor: medidaP(exacta) }); }
    else if (total !== null) { pasos.push({ tex: `L${igualA(numero(total))}`, aviso: "sinPrimitiva" }); datos.push({ rotulo: "longitud", valor: medida(numero(total)) }); }
  } else if (libre) {
    const n = longitudDeCurva(trayectoria(o.componentes, [v]), o.rango);
    if (n !== null) datos.push({ rotulo: "longitud", valor: medida(numero(n)) });
  }

  const x = cruzP(d1, d2), xx = escalarPor(x, x), triple = escalarPor(x, d3), recta = xx.length === 0;
  if (recta) datos.push({ rotulo: "curvatura", valor: "0" });
  const iCubo = potenciaP(rapidez, -3), iXX = recta ? null : inversoP(xx), modXX = recta ? null : cuadradoDe(xx, 1) ?? raizP(xx);
  const sinSigno = iCubo && modXX ? simplificarP(productoP(modXX, iCubo)) : null, signos = sinSigno ? new Set([0.03, 0.21, 0.37, 0.5003, 0.66, 0.83, 0.97].map((k) => Math.sign(valorP(sinSigno, new Map([[v, numero(o.rango[0] + k * (o.rango[1] - o.rango[0]))]])).n))) : null;
  const kappa = !signos || signos.has(1) && signos.has(-1) ? null : signos.has(-1) ? negadoP(sinSigno!) : sinSigno, tau = iXX ? simplificarP(productoP(triple, iXX)) : null;
  if (!recta && (suyos.length || kappa && poliLatex(kappa).length <= LARGO_GENERAL)) {
    pasos.push({ tex: `\\vec{r}\\,''(${L})=${ternaP(d2)}` }, { reglas: ["vectorial"], tex: `\\vec{r}\\,'\\times\\vec{r}\\,''=${ternaP(x)}` });
    const general = (rotulo: "curvatura" | "torsion", letra: string, p: Poli | null, formula: string): void => {
      if (!p || poliLatex(p).length > LARGO_GENERAL) return;
      const fija = constanteDe(p) !== null;
      pasos.push({ reglas: [rotulo], formulas: [formula], tex: `${letra}${fija ? conIgual(medidaP(p)) : `(${L})=${poliLatex(p)}`}` });
      datos.push({ rotulo, valor: fija ? medidaP(p) : poliLatex(p) });
    };
    general("curvatura", "\\kappa", kappa, "\\kappa=\\frac{\\left|\\vec{r}\\,'\\times\\vec{r}\\,''\\right|}{\\left|\\vec{r}\\,'\\right|^{3}}");
    general("torsion", "\\tau", tau, "\\tau=\\frac{\\left(\\vec{r}\\,'\\times\\vec{r}\\,''\\right)\\cdot\\vec{r}\\,'''}{\\left|\\vec{r}\\,'\\times\\vec{r}\\,''\\right|^{2}}");
  }
  for (const t of suyos) {
    const s = constante(t.escrito), en = (a: TernaP): Terna => terna((i) => valorP(a[i], new Map([[v, s]]))), P = en(r), uno = en(d1), dos = en(d2), B = productoCruz(uno, dos), m = modulo(uno), b = modulo(B);
    datos.push({ rotulo: "punto", valor: ternaMedida(P) });
    pasos.push({ tex: `\\vec{r}\\,(${cifra(s)})=${ternaLatex(P)}` });
    if (!(m.n > 1e-9) || !(b.n > 1e-9)) { datos.push({ rotulo: "tangenteUnitario", aviso: "sinTriedro" }); pasos.push({ tex: `\\vec{r}\\,'(${cifra(s)})=${ternaLatex(uno)},\\quad \\vec{r}\\,''(${cifra(s)})=${ternaLatex(dos)}`, aviso: "sinTriedro" }); continue; }
    const T = terna((i) => entre(uno[i], m)), Bu = terna((i) => entre(B[i], b)), N = productoCruz(Bu, T), igual = (w: Terna): string => { const q = ternaMedida(w); return q.startsWith("\\approx") ? q : `=${q}`; };
    pasos.push({ reglas: ["tangenteUnitario"], formulas: ["\\vec{T}=\\frac{\\vec{r}\\,'}{\\left|\\vec{r}\\,'\\right|}"], tex: `\\vec{T}${igual(T)}` },
      { reglas: ["binormal"], formulas: ["\\vec{B}=\\frac{\\vec{r}\\,'\\times\\vec{r}\\,''}{\\left|\\vec{r}\\,'\\times\\vec{r}\\,''\\right|}"], tex: `\\vec{B}${igual(Bu)}` },
      { reglas: ["normalPrincipal"], formulas: ["\\vec{N}=\\vec{B}\\times\\vec{T}"], tex: `\\vec{N}${igual(N)}` });
    datos.push({ rotulo: "tangenteUnitario", valor: ternaMedida(T) }, { rotulo: "normalPrincipal", valor: ternaMedida(N) }, { rotulo: "binormal", valor: ternaMedida(Bu) });
    if (kappa && constanteDe(kappa)) continue;
    const k = entre(b, por(por(m, m), m)), tt = entre(productoEscalar(B, en(d3)), por(b, b));
    datos.push({ tex: `\\kappa(${cifra(s)})`, valor: medida(k) }, { tex: `\\tau(${cifra(s)})`, valor: medida(tt) });
    pasos.push({ reglas: ["curvatura"], tex: `\\kappa(${cifra(s)})${igualA(k)}` }, { reglas: ["torsion"], tex: `\\tau(${cifra(s)})${igualA(tt)}` });
  }
  return { datos, pasos };
}
