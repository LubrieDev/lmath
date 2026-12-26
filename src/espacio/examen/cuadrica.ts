import type { NombreCuadrica, Paso } from "../../desarrollo/contratos";
import { raicesConForma } from "../../math/simbolico/raicesSimbolicas";
import { rac, type Racional } from "../../math/racional";
import { deValor } from "./reconocer";
import { coeficiente, escalarP, esPolinomio, gradoP, poliLatex, restaP, variable, constanteP, type Poli } from "./algebra";
import {
  absoluto, cifra, combinacionLatex, conCoeficiente, deFraccion, entero, entre, igualesX, mas, menos, numero, opuesto, por, raiz, seAnula, seEscribe, signoIgual, soloFraccion,
  sumandos, sumarTodos, ternaMedida, UNIDAD, type Numero,
} from "./numero";
import { deEnteros, desplazada, direccionSimple, escalarV, productoCruz, productoEscalar, rectaLatex, restaV, terna, type Terna } from "./vector";

export interface Cuadrica {
  readonly nombre: NombreCuadrica;
  /** El centro, o el vértice de un paraboloide. */
  readonly centro?: Terna; readonly vertice?: Terna;
  readonly radio?: Numero; readonly semiejes?: readonly Numero[];
  readonly normal?: Terna;
  /** El eje de un cilindro, ya escrito. */
  readonly eje?: string;
  readonly canonica: string;
  /** `n·X = k` de cada plano, si no es más que planos. */
  readonly planos?: readonly { readonly n: Terna; readonly k: Numero }[];
  readonly pasos: readonly Paso[];
}

const V = ["x", "y", "z"] as const, GIRADAS = ["u", "v", "w"] as const, DOS = entero(2), CERO = entero(0), UNO = entero(1);
type Matriz = readonly [Terna, Terna, Terna];
const EJES: Matriz = [deEnteros(1, 0, 0), deEnteros(0, 1, 0), deEnteros(0, 0, 1)];

/** Valores y vectores propios de una matriz simétrica 3×3, por rotaciones de Jacobi. */
function propiosNumericos(m: Matriz): { valores: number[]; vectores: Terna[] } {
  const a = m.map((f) => f.map((v) => v.n)), v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let vuelta = 0; vuelta < 24; vuelta++) for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
    if (Math.abs(a[p][q]) < 1e-15) continue;
    const t = 0.5 * Math.atan2(2 * a[p][q], a[q][q] - a[p][p]), c = Math.cos(t), s = Math.sin(t);
    for (let k = 0; k < 3; k++) { const x = a[k][p], y = a[k][q]; a[k][p] = c * x - s * y; a[k][q] = s * x + c * y; }
    for (let k = 0; k < 3; k++) { const x = a[p][k], y = a[q][k]; a[p][k] = c * x - s * y; a[q][k] = s * x + c * y; }
    for (let k = 0; k < 3; k++) { const x = v[k][p], y = v[k][q]; v[k][p] = c * x - s * y; v[k][q] = s * x + c * y; }
  }
  return { valores: [a[0][0], a[1][1], a[2][2]], vectores: [0, 1, 2].map((i) => terna((k) => numero(v[k][i]))) };
}

const sinParentesis = (s: string): string => s.replace(/^\\left\(|\\right\)$/g, "");
const det3 = (m: Matriz): Numero => productoEscalar(m[0], productoCruz(m[1], m[2]));
const mayor = (l: readonly Terna[]): Terna => l.reduce((a, b) => productoEscalar(b, b).n > productoEscalar(a, a).n ? b : a);
const perpendicular = (n: Terna): Terna => seAnula(n[0]) && seAnula(n[1]) ? EJES[0] : [opuesto(n[1]), n[0], CERO];

interface Eje { readonly valor: Numero; readonly dir: Terna }

/** Los ejes propios, exactos cuando el polinomio característico se deja factorizar. */
function ejesPropios(m: Matriz, lineal: Terna): { ejes: Eje[]; rango: number; positivos: number } {
  const e1 = sumarTodos([m[0][0], m[1][1], m[2][2]]), e3 = det3(m);
  const menor = (i: 0 | 1 | 2, j: 0 | 1 | 2): Numero => menos(por(m[i][i], m[j][j]), por(m[i][j], m[i][j]));
  const e2 = sumarTodos([menor(0, 1), menor(0, 2), menor(1, 2)]);
  // Con las tres raíces reales, la regla de los signos cuenta las positivas sin calcularlas.
  const rango = !seAnula(e3) ? 3 : !seAnula(e2) ? 2 : seAnula(e1) ? 0 : 1, signos = [1, -e1.n, e2.n, -e3.n].slice(0, rango + 1).filter((v, i) => i === 0 || !seAnula([e1, e2, e3][i - 1]));
  const positivos = signos.reduce((k, v, i) => k + (i > 0 && v * signos[i - 1] < 0 ? 1 : 0), 0);
  const { valores, vectores } = propiosNumericos(m), pol = [opuesto(e3), e2, opuesto(e1)].map((v) => v.x && soloFraccion(v.x));
  let exactos = pol.every((r): r is Racional => r !== null)
    ? raicesConForma([...pol, rac(1n)]).flatMap((r) => r.exacto ? [deValor(r.raiz.valor, r.exacto)] : []) : [];
  // Con un solo par cruzado, el tercer eje ya es propio y los otros dos salen de una ecuación de segundo grado.
  for (const k of [0, 1, 2] as const) {
    const [i, j] = ([0, 1, 2] as const).filter((q) => q !== k);
    if (exactos.length > 0 || !seAnula(m[k][i]) || !seAnula(m[k][j])) continue;
    const s = mas(m[i][i], m[j][j]), d = raiz(menos(por(s, s), por(entero(4), menor(i, j))));
    exactos = [m[k][k], entre(mas(s, d), DOS), entre(menos(s, d), DOS)];
  }
  const escala = Math.max(...valores.map(Math.abs)), igual = (a: number, b: number): boolean => Math.abs(a - b) < 1e-8 * escala;
  const ejes: Eje[] = [];
  const poner = (valor: Numero, dir: Terna): void => { ejes.push({ valor, dir: direccionSimple(dir) }); };
  for (const [i, n] of valores.entries()) {
    const valor = Math.abs(n) < 1e-11 * escala ? CERO : exactos.find((e) => igual(e.n, n));
    if (!valor || valor.x === null) { ejes.push({ valor: numero(n), dir: vectores[i] }); continue; }
    if (ejes.some((e) => igual(e.valor.n, n) && e.valor.x)) continue;
    const veces = valores.filter((w) => igual(w, n)).length, M = [0, 1, 2].map((r) => terna((c) => r === c ? menos(m[r as 0][c], valor) : m[r as 0][c])) as unknown as Matriz;
    if (veces === 3) EJES.forEach((d) => poner(valor, d));
    else if (veces === 1) poner(valor, mayor([productoCruz(M[0], M[1]), productoCruz(M[0], M[2]), productoCruz(M[1], M[2])]));
    else {
      const normal = direccionSimple(mayor(M)), d = menos(productoEscalar(lineal, lineal), entre(por(productoEscalar(lineal, normal), productoEscalar(lineal, normal)), productoEscalar(normal, normal)));
      // En un plano de ejes libres se elige el que recoge toda la parte lineal.
      const dentro = seAnula(d) || valor !== CERO ? perpendicular(normal) : direccionSimple(restaV(lineal, escalarV(normal, entre(productoEscalar(lineal, normal), productoEscalar(normal, normal)))));
      poner(valor, dentro); poner(valor, productoCruz(normal, dentro));
    }
  }
  const orden = (e: Eje): number => (seAnula(e.valor) ? 2 : Math.sign(e.valor.n) * (positivos * 2 >= rango ? 1 : -1) > 0 ? 0 : 1);
  return { ejes: ejes.slice(0, 3).sort((a, b) => orden(a) - orden(b) || Math.abs(b.valor.n) - Math.abs(a.valor.n)), rango, positivos };
}

const NOMBRES_RANGO3: Record<number, NombreCuadrica> = { 3: "elipsoide", 2: "hiperboloide1", 1: "hiperboloide2", 0: "vacia" };

/** Clasifica `F = 0` y la lleva a su forma canónica; `null` si no es un polinomio de grado dos como mucho. */
export function estudiarCuadrica(entrada: Poli): Cuadrica | null {
  if (!esPolinomio(entrada) || gradoP(entrada) > 2 || gradoP(entrada) < 1) return null;
  const de = (P: Poli) => {
    const c = (e: Record<string, number>): Numero => coeficiente(P, e);
    const Q = [0, 1, 2].map((i) => terna((j) => i === j ? c({ [V[i]]: 2 }) : entre(c({ [V[i]]: 1, [V[j]]: 1 }), DOS))) as unknown as Matriz;
    return { P, Q, b: terna((i) => c({ [V[i]]: 1 })), d: c({}) };
  };
  let F = de(entrada);
  const previo = ejesPropios(F.Q, F.b), primero = [F.Q[0][0], F.Q[1][1], F.Q[2][2], ...F.b].find((v) => !seAnula(v));
  const cruzada = [F.Q[0][1], F.Q[0][2], F.Q[1][2]].some((v) => !seAnula(v));
  if (previo.rango > 2 * previo.positivos && (!cruzada || previo.positivos === 0) || previo.rango === 2 * previo.positivos && (primero?.n ?? 1) < 0) F = de(escalarP(entrada, deFraccion(rac(-1n))));
  const plano = (n: Terna, k: Numero) => ({ n, k });
  const { Q, b, d } = F, terminoSuelto = constanteP(d.x ?? []);
  const ordenada = `${poliLatex(restaP(F.P, terminoSuelto))}=${cifra(opuesto(d))}`;
  const apertura: Paso = { apartado: "cuadrica", reglas: ["ordenar"], tex: ordenada };

  if (previo.rango === 0) {
    const n = b, distancia = entre(absoluto(d), raiz(productoEscalar(n, n)));
    return { nombre: "plano", normal: n, planos: [plano(n, opuesto(d))], canonica: ordenada, radio: distancia, pasos: [apertura, { reglas: ["vectorNormal"], figura: "plano", tex: `\\vec{n}=${ternaMedida(n)}` }] };
  }
  const lineales = [0, 1, 2].filter((i) => seAnula(Q[i as 0][i as 0]) && !seAnula(b[i]));
  const girada = cruzada || lineales.length > 1, { ejes: propios, rango, positivos } = girada ? ejesPropios(Q, b) : previo;
  const ejes: readonly Eje[] = girada ? propios : EJES.map((dir, i) => ({ valor: Q[i as 0][i as 0], dir })), letras = girada ? GIRADAS : V, pasos: Paso[] = [apertura];

  /** Coordenada `s = (e·p)/|e|` de cada eje: sus coeficientes en la ecuación y el desplazamiento al completar cuadrados. */
  const datos = ejes.map(({ valor: l, dir }, i) => {
    const q = productoEscalar(dir, dir), largo = raiz(q), bd = productoEscalar(b, dir), beta = girada ? entre(bd, largo) : b[i as 0], libre = seAnula(l);
    return { l, dir, q, largo, bd, beta, libre, letra: letras[i], s0: libre ? CERO : entre(opuesto(beta), por(DOS, l)), resta: libre ? CERO : entre(por(bd, bd), por(por(entero(4), l), q)) };
  });
  if (girada) {
    if (cruzada) pasos.push({ reglas: ["valoresPropios"], tex: `\\begin{pmatrix}${Q.map((f) => f.map(cifra).join("&")).join("\\\\ ")}\\end{pmatrix}\\;\\Rightarrow\\;${datos.map((e, i) => `\\lambda_{${i + 1}}${seEscribe(e.l) ? "=" : "\\approx "}${cifra(e.l)}`).join(",\\;")}` });
    pasos.push({ reglas: ["ejesPropios"], tex: datos.map((e) => {
      const suma = combinacionLatex(e.dir.map((k, i) => [k, V[i]] as const));
      return seEscribe(e.largo) ? `${e.letra}=${igualesX(e.largo.x!, UNIDAD) ? suma : `\\frac{${suma}}{${cifra(e.largo)}}`}` : `${e.letra}\\approx ${combinacionLatex(e.dir.map((k, i) => [numero(k.n / e.largo.n), V[i]] as const))}`;
    }).join(",\\quad ") });
    pasos.push({ tex: `${combinacionLatex([...datos.map((e) => [e.l, `${e.letra}^{2}`] as const), ...datos.map((e) => [e.beta, e.letra] as const)])}=${cifra(opuesto(d))}` });
  }
  const suelta = datos.find((e) => e.libre && !seAnula(e.beta)), R = menos(sumarTodos(datos.map((e) => e.resta)), d);
  const base = (e: typeof datos[number]): string => `${desplazada(e.letra, e.s0)}^{2}`, llenos = datos.filter((e) => !e.libre);
  const cuadrados = combinacionLatex(llenos.map((e) => [e.l, base(e)] as const)), conSuelta = suelta ? sumandos([cuadrados, conCoeficiente(suelta.beta, suelta.letra)]) : cuadrados;
  const movidos = llenos.filter((e) => !seAnula(e.s0));
  if (movidos.length) pasos.push({
    reglas: ["completarCuadrado"], tex: `${conSuelta}=${cifra(R)}`,
    formulas: movidos.map((e) => `${combinacionLatex([[e.l, `${e.letra}^{2}`], [e.beta, e.letra]])}=${combinacionLatex([[e.l, base(e)], [opuesto(e.resta), ""]])}`),
  });

  /** Lleva al espacio el punto cuyas coordenadas propias son `s`. */
  const enEspacio = (s: readonly Numero[]): Terna => terna((i) => sumarTodos(datos.map((e, k) => girada ? por(entre(s[k], e.largo), e.dir[i]) : k === i ? s[k] : CERO)));
  // Sin pasar por las longitudes de los ejes, que pueden llevar raíces que se cancelan.
  const corrido = (w: Numero): Terna => terna((i) => sumarTodos([
    ...llenos.map((e) => por(entre(opuesto(e.bd), por(por(DOS, e.l), e.q)), e.dir[i])), ...(suelta ? [por(entre(w, suelta.q), suelta.dir[i])] : []),
  ]));
  const hueca = (paso: Partial<Paso>): Cuadrica => cerrar({ nombre: "vacia", canonica: `${cuadrados}=${cifra(R)}` }, paso);
  const cerrar = (c: Omit<Cuadrica, "pasos">, paso: Partial<Paso> = {}): Cuadrica => ({
    ...c, pasos: pasos.length === 1 && c.canonica === ordenada ? [{ ...apertura, figura: c.nombre }] : [...pasos, { reglas: ["simplificar"], tex: c.canonica, figura: c.nombre, ...paso }],
  });

  if (suelta) {
    const w0 = entre(R, suelta.beta), k = llenos.map((e) => entre(opuesto(e.l), suelta.beta));
    const canonica = `${sinParentesis(desplazada(suelta.letra, w0))}=${combinacionLatex(llenos.map((e, i) => [k[i], base(e)] as const))}`;
    const vertice = corrido(entre(por(w0, suelta.q), suelta.largo));
    const punto = vertice.every((v) => v.x) ? vertice : enEspacio(datos.map((e) => e === suelta ? w0 : e.s0));
    if (rango === 1) return cerrar({ nombre: "cilindroParabolico", canonica }, { reglas: ["despejar"] });
    return cerrar({ nombre: positivos === rango || positivos === 0 ? "paraboloide" : "paraboloideHiperbolico", vertice: punto, canonica }, { reglas: ["despejar"] });
  }
  const centro = corrido(CERO), nula = seAnula(R), entreR = llenos.map((e) => entre(e.l, R));
  const canonica = nula ? `${cuadrados}=0` : `${combinacionLatex(llenos.map((e, i) => [entreR[i], base(e)] as const))}=1`;
  const semiejes = nula ? [] : llenos.map((e) => raiz(absoluto(entre(R, e.l)))), iguales = llenos.every((e) => seAnula(menos(e.l, llenos[0].l))), delLado = entreR.filter((v) => v.n > 0).length;
  if (rango === 3) {
    if (nula) return cerrar({ nombre: positivos === 3 ? "unPunto" : "cono", ...(positivos === 3 ? { centro } : { vertice: centro }), canonica });
    const nombre = iguales && delLado === 3 ? "esfera" : NOMBRES_RANGO3[delLado];
    if (nombre === "esfera") return cerrar({ nombre, centro, radio: semiejes[0], canonica: `${sumandos(llenos.map(base))}=${cifra(entre(R, llenos[0].l))}` }, seAnula(menos(llenos[0].l, UNO)) ? {} : { reglas: ["division"] });
    return nombre === "vacia" ? hueca({ reglas: [], aviso: "sinReales" }) : cerrar({ nombre, centro, semiejes, canonica }, { reglas: ["division"] });
  }
  const libres = datos.filter((e) => e.libre);
  if (rango === 2) {
    const eje = rectaLatex(centro, libres[0].dir);
    if (nula && positivos === 1) {
      const [p, q] = llenos, k = raiz(absoluto(entre(q.l, p.l)));
      const j = raiz(absoluto(entre(por(q.l, p.q), por(p.l, q.q)))), normales = [1, -1].map((g) => terna((i) => mas(p.dir[i], por(por(j, entero(g)), q.dir[i]))));
      return cerrar({ nombre: "planosSecantes", planos: normales.map((n) => plano(n, productoEscalar(n, centro))), eje, canonica: `${sinParentesis(desplazada(p.letra, p.s0))}${signoIgual(k)}\\pm ${conCoeficiente(k, desplazada(q.letra, q.s0))}` }, { reglas: ["raizCuadrada"] });
    }
    if (nula) return cerrar({ nombre: "recta", eje, canonica });
    if (delLado === 0) return hueca({ reglas: [], aviso: "sinReales" });
    if (delLado === 1) return cerrar({ nombre: "cilindroHiperbolico", eje, semiejes, canonica }, { reglas: ["division"] });
    return iguales ? cerrar({ nombre: "cilindro", eje, radio: semiejes[0], canonica: `${sumandos(llenos.map(base))}=${cifra(entre(R, llenos[0].l))}` }, seAnula(menos(llenos[0].l, UNO)) ? {} : { reglas: ["division"] })
      : cerrar({ nombre: "cilindroEliptico", eje, semiejes, canonica }, { reglas: ["division"] });
  }
  const [e] = llenos, t = sinParentesis(desplazada(e.letra, e.s0));
  if (nula) return cerrar({ nombre: "plano", normal: e.dir, planos: [plano(e.dir, productoEscalar(e.dir, centro))], canonica: `${t}=0` });
  return delLado === 0 ? hueca({ reglas: [], aviso: "sinReales" }) : cerrar({ nombre: "planosParalelos", planos: [1, -1].map((g) => plano(e.dir, mas(productoEscalar(e.dir, centro), por(raiz(absoluto(por(entre(R, e.l), e.q))), entero(g))))), canonica: `${t}${seEscribe(semiejes[0]) ? "=" : "\\approx "}\\pm ${cifra(semiejes[0])}` }, { reglas: ["raizCuadrada"] });
}

/** `v - f` para una superficie despejada en el eje `v`. */
export const nivelDe = (v: string, f: Poli): Poli => restaP(variable(v), f);
