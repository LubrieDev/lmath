import { pelar, escrito, igualA, numeroS, restaS, texDe, UNIDAD, igualYDecimal } from "./exacto";
import { igualesS, valor, type Surdo } from "../geometria/surdo";
import type { OperatorNode } from "mathjs";
import { formaDe, formaLatex, geometricaLatex, polinomioLatex, raicesCaracteristicas, type Forma } from "./forma";
import { conSigno, dentro, enesimo, formulaLatex, idx, inicialesLatex, limiteLatex, lim, nombreSuma, planteoLatex, recurrenciaLatex, sd, valorLimiteLatex } from "./latex";
import type { ConsultaCual, ConsultaSuma, ConsultaTermino, Pieza, Sucesion } from "./lectura";
import { progresion, propiedadesDe, sumaHasta } from "./propiedades";

export type Aviso = "estimado" | "masSencilla" | "sinRegla" | "noEsta" | "noEntero" | "converge" | "diverge" | "sinLimite";
/** Un renglón del desarrollo. `notas` es lo que se hizo para llegar a él. */
export interface Paso { readonly tex: string; readonly notas?: readonly string[]; readonly aviso?: Aviso }

const n1 = (s: Sucesion, variable = "n"): string => s.desde === 0 ? variable : `${variable}-${s.desde}`;
const sustituciones = (s: Sucesion, desde: number, cuantas: number): Paso[] => !s.sustituido ? [] : Array.from({ length: cuantas }, (_, i) => desde + i).filter((n) => n <= s.hasta).map((n) => {
  const cuenta = s.sustituido!(n), v = igualA(s.valor(n));
  return { notas: [`n=${n - s.indice}`], tex: `${idx(s.nombre, n)}=${cuenta}${v === `= ${cuenta}` ? "" : v}` };
});

function limiteFinal(s: Sucesion): Paso[] {
  const l = propiedadesDe(s).limite;
  if (!l || l.tipo === "desconocido") return [];
  if (l.tipo === "no-existe") return [...(l.ramas ? [{ tex: `${idx(s.nombre, "2k")}\\to ${texDe(l.ramas[0])},\\quad ${idx(s.nombre, "2k+1")}\\to ${texDe(l.ramas[1])}` }] : []), { tex: limiteLatex(s, l)!, aviso: "sinLimite" }];
  const intermedio = cocienteEntreN(s);
  return [{ tex: `${lim(s)}${intermedio ? `=\\lim_{n\\to\\infty}${intermedio}` : ""}${valorLimiteLatex(l)}`, ...("estimado" in l && l.estimado ? { aviso: "estimado" as const } : {}) }];
}
/** `P(n)/Q(n)` con todo dividido entre la mayor potencia de `n`. */
function cocienteEntreN(s: Sucesion): string | null {
  const m = s.nodo && pelar(s.nodo) as OperatorNode;
  if (!m || m.type !== "OperatorNode" || m.op !== "/") return null;
  const partes = m.args.map(formaDe), poli = partes.every((f): f is Forma => f !== null && f.length === 1 && igualesS(f[0].r, UNIDAD));
  if (!poli) return null;
  const [p, q] = partes.map((f) => f[0].p), g = q.length - 1;
  if (g < 1 || p.length - 1 > g || (p.length === 1 && q.slice(0, -1).every((c) => !c.length))) return null;
  const dividido = (c: readonly Surdo[]): string => {
    let t = "";
    for (let k = c.length - 1; k >= 0; k--) {
      if (!c[k].length) continue;
      const e = g - k, a = sd(c[k]), signo = a.startsWith("-"), abs = signo ? a.slice(1) : a;
      t += `${signo ? "-" : t ? "+" : ""}${e === 0 ? abs : `\\frac{${abs}}{n${e > 1 ? `^{${e}}` : ""}}`}`;
    }
    return t || "0";
  };
  return `\\frac{${dividido(p)}}{${dividido(q)}}`;
}

const terminoGeneral = (s: Sucesion): string => `${enesimo(s)}=${formulaLatex(s) ?? ""}`;
/** `aₙ = a₁ + (n − 1)d`, con sus números y simplificada. */
function deProgresion(s: Sucesion): Paso[] {
  const p = progresion(s)!, a = idx(s.nombre, s.desde), v = texDe(s.valor(s.desde)), paso = sd(p.paso);
  if (p.tipo === "aritmetica") return [
    { tex: `${enesimo(s)}=${a}+${s.desde ? `\\left(${n1(s)}\\right)` : "n\\,"}d` },
    { tex: `${enesimo(s)}=${v}+${s.desde ? `\\left(${n1(s)}\\right)` : "n"}\\cdot ${dentro(paso)}` },
    { tex: terminoGeneral(s) },
  ];
  const cuentas = `${enesimo(s)}=${dentro(v)}\\cdot ${dentro(paso) === paso && /^\d+$/.test(paso) ? paso : `\\left(${paso}\\right)`}^{${n1(s)}}`, final = terminoGeneral(s);
  return [{ tex: `${enesimo(s)}=${a}\\cdot r^{${n1(s)}}` }, { tex: cuentas }, ...(final === cuentas ? [] : [{ tex: final }])];
}

function deLineal(s: Sucesion, coef: readonly Surdo[], q: readonly Surdo[]): Paso[] {
  const a = (i: string | number): string => idx(s.nombre, i), final: Paso = { tex: terminoGeneral(s) };
  if (!s.forma || !formulaLatex(s)) return [];
  const p = progresion(s);
  if (coef.length === 1) {
    const [r] = coef, rt = sd(r);
    if (p && ((p.tipo === "aritmetica" && q.length === 1) || (p.tipo === "geometrica" && !q.length))) return [{ tex: p.tipo === "aritmetica" ? `d=${sd(p.paso)}` : `r=${sd(p.paso)}` }, ...deProgresion(s)];
    if (igualesS(r, UNIDAD)) return q.length ? [{ tex: `${a("n")}=${a(s.desde)}+\\sum_{k=${s.desde + 1}}^{n}${q.filter((c) => c.length).length > 1 ? `\\left(${polinomioLatex(q, "k")}\\right)` : polinomioLatex(q, "k")}` }, final] : [final];
    if (!q.length) return [final];
    const c = sd(q[0]), L = s.forma.find((x) => igualesS(x.r, UNIDAD))?.p[0], Lt = L ? sd(L) : "0", k = rt === "-1" ? "-" : dentro(rt), primero = restaS(s.valor(s.desde).x!, L ?? []);
    const conL = Lt.startsWith("-") ? `+${Lt.slice(1)}` : `-${dentro(Lt)}`;
    return [
      { notas: ["L=f(L)"], tex: `L=${k}L${conSigno(c)}\\;\\Rightarrow\\; L=${Lt}` },
      { tex: `${a("n")}${conL}=${k}\\left(${a("n-1")}${conL}\\right)` },
      { tex: `${a("n")}${conL}=${geometricaLatex(primero, r, s.desde)}` }, final,
    ];
  }
  if (coef.length !== 2) return [final];
  const raices = raicesCaracteristicas(coef[0], coef[1]);
  if (!raices) return [final];
  const [r1, r2] = raices, doble = igualesS(r1, r2), fijo = q.length ? s.forma.find((x) => igualesS(x.r, UNIDAD))?.p[0] : undefined, c = fijo ? conSigno(sd(fijo)) : "";
  const pq = coef.reduce((t, k, i) => { const x = sd(k), l = i ? "" : "x", m = l && x === "1" ? "" : l && x === "-1" ? "-" : x; return k.length ? `${t}${t && !m.startsWith("-") ? "+" : ""}${m}${l}` : t; }, "");
  const R = doble ? ["x"] : ["x_1", "x_2"], modelo = (i: string): string => doble ? `\\left(A+${i === "n" ? "Bn" : i === "0" ? "0" : `${i === "1" ? "" : i}B`}\\right)x^{${i}}` : `A\\,${R[0]}^{${i}}+B\\,${R[1]}^{${i}}`;
  const parte = (r: Surdo, g: number): string => { const x = s.forma!.find((y) => igualesS(y.r, r))?.p[g]; return x ? sd(x) : "0"; };
  return [
    { notas: [`${a("n")}=x^{n}`], tex: `x^{2}=${pq}` },
    { tex: doble ? `x=${sd(r1)}` : `x_1=${sd(r1)},\\quad x_2=${sd(r2)}` },
    { tex: `${a("n")}=${modelo("n")}${c}` },
    { notas: [inicialesLatex(s) || `${a(s.desde)},\\,${a(s.desde + 1)}`], tex: `\\begin{cases}${[0, 1].map((i) => `${modelo(String(s.desde + i))}${c}=${texDe(s.valor(s.desde + i))}`).join("\\\\ ")}\\end{cases}` },
    { tex: `A=${parte(r1, 0)},\\quad B=${doble ? parte(r1, 1) : parte(r2, 0)}` }, final,
  ];
}

function deLista(s: Sucesion): Paso[] {
  const h = s.hallada, d = s.dados, a = (i: number | string): string => idx(s.nombre, i);
  const inicio: Paso = { tex: Array.from({ length: Math.min(8, s.dados.length || s.hasta - s.desde + 1) }, (_, i) => texDe(s.valor(s.desde + i))).join(",\\; ") };
  if (!h) return [{ ...inicio, aviso: "sinRegla" }];
  const pasos: Paso[] = [inicio], pocos = Math.min(4, d.length - 1), t = d.map(sd);
  if (h.clase === "aritmetica") pasos.push({ notas: ["d"], tex: `${Array.from({ length: pocos }, (_, i) => `${t[i + 1]}-${dentro(t[i])}`).join("=")}=${sd(progresion(s)!.paso)}` }, ...deProgresion(s));
  else if (h.clase === "geometrica" && progresion(s)) pasos.push({ notas: ["r"], tex: `${Array.from({ length: pocos }, (_, i) => `\\frac{${t[i + 1]}}{${t[i]}}`).join("=")}=${sd(progresion(s)!.paso)}` }, ...deProgresion(s));
  else if (h.clase === "polinomica") {
    const g = h.forma![0].p.length - 1;
    let fila = [...d];
    for (let k = 1; k <= g && fila.length > 1; k++) { fila = fila.slice(1).map((x, i) => restaS(x, fila[i])); pasos.push({ notas: [k > 1 ? `\\Delta^{${k}}` : "\\Delta"], tex: fila.slice(0, 7).map(sd).join(",\\; ") }); }
    const letras = "ABCD".slice(0, g + 1), p = h.forma![0].p;
    pasos.push({ tex: `${enesimo(s)}=${[...letras].map((l, i) => `${l}${g - i ? `n${g - i > 1 ? `^{${g - i}}` : ""}` : ""}`).join("+")}` });
    pasos.push({ notas: Array.from({ length: Math.min(3, g + 1) }, (_, i) => a(s.desde + i)), tex: [...letras].map((l, i) => `${l}=${sd(p[g - i])}`).join(",\\; ") }, { tex: terminoGeneral(s) });
  } else if (h.clase === "lineal" && h.recurrencia) pasos.push({ tex: recurrenciaLatex(s)! }, ...deLineal(s, h.recurrencia.coef, h.recurrencia.q.length ? [h.recurrencia.q] : []));
  else {
    if (h.clase === "factorial") pasos.push({ tex: Array.from({ length: pocos }, (_, i) => `\\frac{${a(s.desde + i + 1)}}{${a(s.desde + i)}}=${sd([...cociente(d[i + 1], d[i])])}`).join(",\\; ") });
    const ultimo = s.desde + d.length - 1;
    pasos.push({ tex: terminoGeneral(s) }, { notas: [`n=${ultimo}`], tex: `${a(ultimo)}=${texDe(s.valor(ultimo))}` });
  }
  pasos[pasos.length - 1] = { ...pasos[pasos.length - 1], aviso: "masSencilla" };
  return pasos;
}
const cociente = (a: Surdo, b: Surdo): Surdo => { const q = valor(numeroS(a) / numeroS(b)); return [{ r: 1n, c: { n: BigInt(Math.round(q.n)), d: 1n } }]; };

function deDatos(s: Sucesion): Paso[] {
  const p = s.origen === "aritmetica", [i, j] = s.iniciales, a = (n: number): string => idx(s.nombre, n), paso = s.lineal!.coef[0], d = p ? s.lineal!.q[0] ?? [] : paso;
  const pasos: Paso[] = [{ tex: j ? `${a(i.n)}=${texDe(i.v)},\\quad ${a(j.n)}=${texDe(j.v)}` : `${a(i.n)}=${texDe(i.v)},\\quad ${p ? "d" : "r"}=${sd(d)}` }];
  if (j) {
    const k = j.n - i.n, x = texDe(i.v), y = texDe(j.v);
    pasos.push({ tex: p ? `${a(j.n)}=${a(i.n)}+${k === 1 ? "" : k}d` : `${a(j.n)}=${a(i.n)}\\cdot r${k === 1 ? "" : `^{${k}}`}` });
    pasos.push({ tex: p ? `d=\\frac{${y}-${dentro(x)}}{${k}}=${sd(d)}` : `r=${k === 1 ? "" : k === 2 ? "\\sqrt" : `\\sqrt[${k}]`}{${`\\frac{${y}}{${x}}`}}=${sd(d)}` });
  }
  if (i.n !== s.desde) pasos.push({ tex: p ? `${a(s.desde)}=${a(i.n)}-${i.n - s.desde === 1 ? "" : i.n - s.desde}d${igualA(s.valor(s.desde))}` : `${a(s.desde)}=\\frac{${a(i.n)}}{r${i.n - s.desde === 1 ? "" : `^{${i.n - s.desde}}`}}${igualA(s.valor(s.desde))}` });
  return [...pasos, ...(progresion(s) ? deProgresion(s) : [])];
}

function deSucesion(s: Sucesion): Paso[] {
  if (s.origen === "lista") return [...deLista(s), ...limiteFinal(s)];
  if (s.origen === "aritmetica" || s.origen === "geometrica") return [...deDatos(s), ...limiteFinal(s)];
  const planteo: Paso = { tex: `${s.iniciales.length ? `${inicialesLatex(s)},\\quad ` : ""}${planteoLatex(s)}` }, l = propiedadesDe(s).limite;
  if (s.origen === "explicita") {
    const p = progresion(s), a = (k: string): string => idx(s.nombre, k);
    return [planteo, ...sustituciones(s, s.desde, 3), ...(p ? [{ tex: p.tipo === "aritmetica" ? `d=${a("n+1")}-${a("n")}=${sd(p.paso)}` : `r=\\frac{${a("n+1")}}{${a("n")}}=${sd(p.paso)}` }] : []), ...limiteFinal(s)];
  }
  const cuentas = sustituciones(s, s.desde + s.iniciales.length, 3);
  if (s.lineal && s.forma) return [planteo, ...cuentas, ...deLineal(s, s.lineal.coef, s.lineal.q), ...limiteFinal(s)];
  if (s.nodo && formulaLatex(s)) return [planteo, ...cuentas, { tex: `${enesimo(s)}=n\\left(n-1\\right)\\cdots ${s.desde + 1}\\cdot ${idx(s.nombre, s.desde)}` }, { tex: terminoGeneral(s) }, ...limiteFinal(s)];
  const fijo = s.mapa && l?.tipo === "finito" ? [{ notas: [`${enesimo(s)}\\to L`], tex: `L=${s.tex.split(idx(s.nombre, s.indice === 1 ? "n" : `n${s.indice ? conSigno(String(s.indice - 1)) : "-1"}`)).join("L")}` }] : [];
  return [planteo, ...cuentas, ...fijo, ...limiteFinal(s)];
}

function deTermino({ de: s, n }: ConsultaTermino): Paso[] {
  const a = idx(s.nombre, n), final = { tex: `${a}${igualYDecimal(s.valor(n))}` }, formula = formulaLatex(s);
  if (s.origen === "explicita" && s.sustituido) return [{ tex: planteoLatex(s) }, { notas: [`n=${n - s.indice}`], tex: `${a}=${s.sustituido(n)}` }, final];
  if (formula && s.forma) {
    const p = progresion(s), k = n - s.desde, v = texDe(s.valor(s.desde));
    if (p && k > 0) return [{ tex: `${enesimo(s)}=${formula}` }, { notas: [`n=${n}`], tex: p.tipo === "aritmetica" ? `${a}=${v}+${k}\\cdot ${dentro(sd(p.paso))}` : `${a}=${geometricaLatex(s.valor(s.desde).x!, p.paso, s.desde).replace(/n-\d+|(\{)n(?=\})/g, (_, llave = "") => `${llave}${k}`)}` }, final];
    return [{ tex: `${enesimo(s)}=${formula}` }, final];
  }
  if (formula) return [{ tex: `${enesimo(s)}=${formula}` }, final];
  if (!s.sustituido || n < s.desde + s.iniciales.length) return [{ tex: planteoLatex(s) }, final];
  const desde = Math.max(s.desde + s.iniciales.length, n - 3);
  return [{ tex: `${inicialesLatex(s)},\\quad ${planteoLatex(s)}` }, ...(desde > s.desde + s.iniciales.length ? [{ tex: "\\vdots" }] : []), ...sustituciones(s, desde, n - desde + 1)];
}

function deSuma({ de: s, n }: ConsultaSuma, solo: boolean): Paso[] {
  const S = nombreSuma(s, n, solo), p = progresion(s), a = (i: number | string): string => idx(s.nombre, i), v = (i: number): string => texDe(s.valor(i)), { parcial, serie } = propiedadesDe(s), formula = formulaLatex(s);
  const sigma: Paso = { tex: `${S}=\\sum_{n=${s.desde}}^{${n === Infinity ? "\\infty" : n}}${formula ? dentro(formula) : a("n")}` };
  const cuantos = n - s.desde + 1;
  if (n === Infinity) {
    const cierre: Paso[] = !serie ? [] : serie.tipo === "finito" ? [{ tex: `${S}${igualYDecimal(serie.v)}` }] : serie.tipo === "infinito" ? [{ tex: `${S}=${serie.signo < 0 ? "-" : ""}\\infty`, aviso: "diverge" }] : [{ tex: "", aviso: serie.tipo }];
    if (p?.tipo === "geometrica") {
      const r = sd(p.paso), abs = sd(numeroS(p.paso) < 0 ? restaS([], p.paso) : p.paso);
      if (Math.abs(numeroS(p.paso)) >= 1) return [sigma, { tex: `|r|=${abs}\\geq 1`, aviso: "diverge" }];
      return [sigma, { tex: `|r|=${abs}<1` }, { tex: `${S}=\\frac{${a(s.desde)}}{1-r}` }, { tex: `${S}=\\frac{${v(s.desde)}}{1-${dentro(r)}}` }, ...cierre];
    }
    const l = propiedadesDe(s).limite;
    if (parcial && serie?.tipo !== "finito") { const t = formaLatex(parcial, s.desde); return [sigma, ...(t.length < 90 ? [{ tex: `S_{n}=${t}` }] : []), ...cierre]; }
    if (l?.tipo === "finito" && l.v.n !== 0 && !l.estimado) return [sigma, { tex: `${lim(s)}${valorLimiteLatex(l)}\\neq 0` }, ...cierre];
    return [sigma, { tex: `S_{${s.desde + 9}}\\approx ${escrito(valor(sumaHasta(s, s.desde + 9).n)).tex},\\quad S_{${s.desde + 99}}\\approx ${escrito(valor(sumaHasta(s, s.desde + 99).n)).tex}` }, ...cierre];
  }
  const final = { tex: `${S}${igualYDecimal(sumaHasta(s, n))}` };
  if (cuantos <= 1) return [sigma, final];
  if (p?.tipo === "aritmetica") return [{ tex: `${S}=\\frac{k\\left(${a(s.desde)}+${a(n)}\\right)}{2},\\quad k=${cuantos}` }, { notas: [a(n)], tex: `${a(n)}=${v(s.desde)}+${cuantos - 1}\\cdot ${dentro(sd(p.paso))}=${v(n)}` }, { tex: `${S}=\\frac{${cuantos}\\left(${v(s.desde)}+${dentro(v(n))}\\right)}{2}` }, final];
  if (p?.tipo === "geometrica") { const r = sd(p.paso), b = /^\d+$/.test(r) ? r : `\\left(${r}\\right)`; return [{ tex: `${S}=${a(s.desde)}\\cdot\\frac{1-r^{${cuantos}}}{1-r}` }, { tex: `${S}=${dentro(v(s.desde))}\\cdot\\frac{1-${b}^{${cuantos}}}{1-${dentro(r)}}` }, final]; }
  const terminos = Array.from({ length: Math.min(cuantos, 5) }, (_, i) => i ? conSigno(v(s.desde + i)) || "+0" : v(s.desde)), cerrada = parcial && formaLatex(parcial, s.desde);
  const suma: Paso = { tex: `${S}=${terminos.join("")}${cuantos > 6 ? "+\\cdots" : ""}${cuantos > 5 ? conSigno(v(n)) : ""}` };
  return [sigma, ...(cerrada && cerrada.length < 90 ? [{ tex: `S_{n}=${cerrada}` }] : [suma]), final];
}

function deCual({ de: s, v, n }: ConsultaCual): Paso[] {
  const formula = formulaLatex(s), p = progresion(s), y = texDe(v), fin: Paso = n !== null ? { tex: `${idx(s.nombre, n)}=${y}` } : { tex: "", aviso: "noEsta" };
  if (!formula) return [{ tex: `${planteoLatex(s)}` }, fin];
  const pasos: Paso[] = [{ tex: `${formula}=${y}` }];
  if (p && v.x) {
    const [c0] = s.forma![0].p, d = sd(p.paso), exacta = (numeroS(v.x) - numeroS(s.valor(s.desde).x!)) / numeroS(p.paso) + s.desde;
    if (p.tipo === "aritmetica") pasos.push({ tex: `${d === "1" ? "" : d === "-1" ? "-" : dentro(d)}n=${sd(restaS(v.x, c0))}` }, { tex: `n${igualA(valor(n ?? exacta))}`, ...(n === null && exacta >= s.desde ? { aviso: "noEntero" as const } : {}) });
    else {
      const q = numeroS(v.x) / s.valor(s.desde).n, r = numeroS(p.paso), b = /^\d+$/.test(d) ? d : `\\left(${d}\\right)`;
      if (q > 0 && r > 0 && r !== 1) pasos.push({ tex: `${b}^{${n1(s)}}=${escrito(valor(q)).tex}` }, { tex: `n=${s.desde ? `${s.desde}+` : ""}\\frac{\\ln ${dentro(escrito(valor(q)).tex)}}{\\ln ${dentro(d)}}${igualA(valor(n ?? Math.log(q) / Math.log(r) + s.desde))}`, ...(n === null && Math.log(q) / Math.log(r) > 0 ? { aviso: "noEntero" as const } : {}) });
    }
  }
  return pasos.some((x) => x.aviso) ? pasos : [...pasos, fin];
}

const hechos = new WeakMap<Pieza, readonly Paso[]>();
/** Todo lo que se enseña de una pieza, del planteo al resultado. `solo`: hay una única sucesión y no hace falta decir de cuál es la suma. */
export function desarrolloDe(p: Pieza, solo: boolean): readonly Paso[] {
  let r = hechos.get(p);
  if (!r) hechos.set(p, r = p.clase === "sucesion" ? deSucesion(p) : p.clase === "termino" ? deTermino(p) : p.clase === "suma" ? deSuma(p, solo) : deCual(p));
  return r;
}
