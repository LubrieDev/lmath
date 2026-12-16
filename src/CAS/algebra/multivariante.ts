import { esLista } from "../nucleo/lista";
import { CERO, UNO, negado, type Racional } from "../../math/racional";
import type { Expresion } from "../nucleo/expresion";
import { conRecursos, type ResultadoExacto } from "../transformar/exactos/proveedores";
import { FalloProveedor, type RecursosExactos, type OpcionesExactas } from "../transformar/exactos/recursos";

export interface MonomioRacional { readonly exponentes: readonly number[]; readonly coeficiente: Racional }
export type PolinomioMultivariante = readonly MonomioRacional[];
export type OrdenMonomial = "lex" | "grlex" | "grevlex";
export interface OpcionesMultivariantes extends OpcionesExactas { readonly orden?: OrdenMonomial }
export interface OpcionesGroebner extends OpcionesMultivariantes { readonly ordenInicial?: OrdenMonomial }
const esOrdenMonomial = (orden: unknown): orden is OrdenMonomial => orden === "lex" || orden === "grlex" || orden === "grevlex";
export interface BaseGroebner {
  readonly variables: readonly string[]; readonly orden: OrdenMonomial;
  readonly base: readonly PolinomioMultivariante[];
  /** base[i] = sum_j desdeOriginales[i][j] * originales[j]. */
  readonly desdeOriginales: readonly (readonly PolinomioMultivariante[])[];
  /** originales[i] = sum_j haciaOriginales[i][j] * base[j]. */
  readonly haciaOriginales: readonly (readonly PolinomioMultivariante[])[];
  /** Dimensión sobre la clausura algebraica; no decide existencia real. */
  readonly dimension: "ideal-unidad" | "cero-dimensional" | "positiva";
}
const compararMonomios = (a: readonly number[], b: readonly number[], orden: OrdenMonomial): number => {
  if (orden !== "lex") {
    const d = a.reduce((s, n) => s + n, 0) - b.reduce((s, n) => s + n, 0);
    if (d) return d > 0 ? -1 : 1;
    if (orden === "grevlex") {
      for (let i = a.length - 1; i >= 0; i--) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
      return 0;
    }
  }
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] > b[i] ? -1 : 1; return 0;
};
const divide = (a: readonly number[], b: readonly number[]): boolean => a.every((n, i) => n <= b[i]);
function validarVariables(v: readonly string[]): void {
  if (!esLista(v) || !v.length || v.length > 6 || new Set(v).size !== v.length || v.some(s => !/^[A-Za-z][A-Za-z0-9_]*$/.test(s)))
    throw new FalloProveedor("entrada-invalida", "variables multivariantes (1..6, distintas)");
}
/** Aritmética dispersa con un orden global admisible explícito. Todo crecimiento atraviesa
 * el mismo presupuesto de grados, términos, bits y reservas. */
class Anillo {
  constructor(readonly variables: readonly string[], readonly r: RecursosExactos, readonly orden: OrdenMonomial = "lex") {
    validarVariables(variables);
    if (!esOrdenMonomial(orden))
      throw new FalloProveedor("entrada-invalida", "orden monomial: lex, grlex o grevlex");
  }
  comparar(a: readonly number[], b: readonly number[]): number { return compararMonomios(a, b, this.orden); }
  normal(terminos: PolinomioMultivariante, externa = false): PolinomioMultivariante {
    if (!esLista(terminos)) throw new FalloProveedor("entrada-invalida", "polinomio disperso");
    if (terminos.length > this.r.p.nodos) this.r.limite("términos multivariantes");
    this.r.reservar(terminos.length * (this.variables.length + 1));
    const mapa = new Map<string, MonomioRacional>();
    for (const t of terminos) {
      this.r.paso();
      if (!esLista(t.exponentes) || t.exponentes.length !== this.variables.length || t.exponentes.some((n: number) => !Number.isSafeInteger(n) || n < 0))
        throw new FalloProveedor("entrada-invalida", "exponentes multivariantes");
      this.r.grado(t.exponentes.reduce((s: number, n: number) => s + n, 0));
      const coeficiente = externa ? this.r.entrada(t.coeficiente) : t.coeficiente, clave = t.exponentes.join(",");
      const anterior = mapa.get(clave), q = anterior ? this.r.suma(anterior.coeficiente, coeficiente) : coeficiente;
      if (q.n) mapa.set(clave, { exponentes: [...t.exponentes], coeficiente: q }); else mapa.delete(clave);
    }
    return [...mapa.values()].sort((a, b) => this.comparar(a.exponentes, b.exponentes));
  }
  constante(q: Racional): PolinomioMultivariante { return this.normal(q.n ? [{ exponentes: this.variables.map(() => 0), coeficiente: q }] : []); }
  suma(a: PolinomioMultivariante, b: PolinomioMultivariante): PolinomioMultivariante { return this.normal([...a, ...b]); }
  escalar(a: PolinomioMultivariante, q: Racional): PolinomioMultivariante {
    return this.normal(a.map(t => ({ exponentes: t.exponentes, coeficiente: this.r.producto(t.coeficiente, q) })));
  }
  resta(a: PolinomioMultivariante, b: PolinomioMultivariante): PolinomioMultivariante { return this.suma(a, this.escalar(b, negado(UNO))); }
  monomio(a: PolinomioMultivariante, exponentes: readonly number[], q: Racional): PolinomioMultivariante {
    return this.normal(a.map(t => ({ exponentes: t.exponentes.map((n, i) => n + exponentes[i]), coeficiente: this.r.producto(t.coeficiente, q) })));
  }
  producto(a: PolinomioMultivariante, b: PolinomioMultivariante): PolinomioMultivariante {
    let resultado: PolinomioMultivariante = [];
    for (const t of b) resultado = this.suma(resultado, this.monomio(a, t.exponentes, t.coeficiente)); return resultado;
  }
  igual(a: PolinomioMultivariante, b: PolinomioMultivariante): boolean { return !this.resta(a, b).length; }
  dividir(a: PolinomioMultivariante, base: readonly PolinomioMultivariante[]): { resto: PolinomioMultivariante; cocientes: PolinomioMultivariante[] } {
    this.r.reservar(base.length); const cocientes = base.map((): PolinomioMultivariante => []);
    let pendiente = a, resto: PolinomioMultivariante = [];
    while (pendiente.length) {
      this.r.paso(); const lider = pendiente[0], i = base.findIndex(b => b.length && divide(b[0].exponentes, lider.exponentes));
      if (i < 0) { resto = this.suma(resto, [lider]); pendiente = pendiente.slice(1); continue; }
      const q = this.r.cociente(lider.coeficiente, base[i][0].coeficiente), exp = lider.exponentes.map((n, j) => n - base[i][0].exponentes[j]);
      cocientes[i] = this.suma(cocientes[i], [{ exponentes: exp, coeficiente: q }]);
      pendiente = this.resta(pendiente, this.monomio(base[i], exp, q));
    }
    return { resto, cocientes };
  }
  s(a: PolinomioMultivariante, b: PolinomioMultivariante): { polinomio: PolinomioMultivariante; u: PolinomioMultivariante; v: PolinomioMultivariante } {
    const m = a[0].exponentes.map((n, i) => Math.max(n, b[0].exponentes[i]));
    const u = [{ exponentes: m.map((n, i) => n - a[0].exponentes[i]), coeficiente: this.r.cociente(UNO, a[0].coeficiente) }];
    const v = [{ exponentes: m.map((n, i) => n - b[0].exponentes[i]), coeficiente: this.r.cociente(UNO, b[0].coeficiente) }];
    return { polinomio: this.resta(this.producto(u, a), this.producto(v, b)), u, v };
  }
}
function dimension(base: readonly PolinomioMultivariante[], n: number): BaseGroebner["dimension"] {
  if (base.some(b => b.length === 1 && b[0].exponentes.every(e => e === 0))) return "ideal-unidad";
  return Array.from({ length: n }, (_, i) => i).every(i => base.some(b => b[0].exponentes[i] > 0 && b[0].exponentes.every((e, j) => i === j || e === 0))) ? "cero-dimensional" : "positiva";
}
interface Etiqueta { polinomio: PolinomioMultivariante; combinacion: PolinomioMultivariante[] }

/** Buchberger acotado con testigos en ambas direcciones. Un plazo o presupuesto
 * agotado no entrega una base parcial como base de Gröbner. */
export function calcularGroebner(originales: readonly PolinomioMultivariante[], variables: readonly string[], opciones: OpcionesGroebner = {}): ResultadoExacto<BaseGroebner> {
  return conRecursos(opciones, p => {
    const a = new Anillo(variables, p.r, opciones.orden);
    if (opciones.ordenInicial !== undefined) {
      const origen = new Anillo(variables, p.r, opciones.ordenInicial);
      if (origen.orden !== a.orden) {
        const inicial = calcularGroebner(originales, variables, { recursos: p.r, orden: origen.orden });
        if (inicial.estado !== "calculado") throw new FalloProveedor(inicial.estado, inicial.motivo);
        const convertido = cambiarOrdenGroebner(originales, variables, inicial.valor, a.orden, { recursos: p.r });
        if (convertido.estado !== "calculado") throw new FalloProveedor(convertido.estado, convertido.motivo);
        return convertido.valor;
      }
    }
    if (!esLista(originales) || !originales.length || originales.length > 16) throw new FalloProveedor("entrada-invalida", "generadores multivariantes (1..16)");
    const entrada = originales.map(f => a.normal(f, true)), G: Etiqueta[] = [];
    const pares: { i: number; j: number; mcm: readonly number[]; grado: number }[] = [];
    const reducir = (f: Etiqueta, base: readonly Etiqueta[]): Etiqueta => {
      const d = a.dividir(f.polinomio, base.map(b => b.polinomio));
      const combinacion = f.combinacion.map((q, j) => d.cocientes.reduce((s, c, i) => a.resta(s, a.producto(c, base[i].combinacion[j])), q));
      if (!d.resto.length) return { polinomio: [], combinacion };
      const k = p.r.cociente(UNO, d.resto[0].coeficiente);
      return { polinomio: a.escalar(d.resto, k), combinacion: combinacion.map(q => a.escalar(q, k)) };
    };
    const agregar = (f: Etiqueta): void => {
      if (!f.polinomio.length) return;
      if (G.length >= 32) p.r.limite("tamaño de base de Gröbner");
      p.r.reservar(1);
      for (let i = 0; i < G.length; i++) {
        p.r.paso(variables.length);
        const u = G[i].polinomio[0].exponentes, v = f.polinomio[0].exponentes;
        // Product criterion: coprime leaders need no generated S-polynomial.
        if (u.every((e, t) => !e || !v[t])) continue;
        const mcm = u.map((e, t) => Math.max(e, v[t])); p.r.reservar(variables.length + 3);
        pares.push({ i, j: G.length, mcm, grado: mcm.reduce((s, e) => s+e, 0) });
      }
      G.push(f);
    };
    entrada.forEach((f, i) => agregar(reducir({ polinomio: f, combinacion: entrada.map((_, j) => a.constante(i === j ? UNO : CERO)) }, G)));
    while (pares.length) {
      // Process low-degree LCMs first to avoid growing witness polynomials
      // before a simpler leading relation becomes available. Ties are stable.
      let elegido = 0;
      for (let k = 1; k < pares.length; k++) {
        p.r.paso(); const u = pares[k], v = pares[elegido];
        if (u.grado < v.grado || u.grado === v.grado && a.comparar(u.mcm, v.mcm) > 0) elegido = k;
      }
      p.r.paso(); const { i, j } = pares.splice(elegido, 1)[0];
      // The independent verifier still reduces every S-pair, including pairs
      // omitted by the product criterion during generation.
      const s = a.s(G[i].polinomio, G[j].polinomio);
      const combinacion = G[i].combinacion.map((q, t) => a.resta(a.producto(s.u, q), a.producto(s.v, G[j].combinacion[t])));
      agregar(reducir({ polinomio: s.polinomio, combinacion }, G));
    }
    // Base mínima por monomios líderes, seguida de interreducción de las colas.
    const minima = G.filter((g, i) => !G.some((h, j) => i !== j && divide(h.polinomio[0].exponentes, g.polinomio[0].exponentes) &&
      (a.comparar(h.polinomio[0].exponentes, g.polinomio[0].exponentes) !== 0 || j < i)));
    const reducida = minima.map((g, i) => reducir(g, minima.filter((_, j) => j !== i))).filter(g => g.polinomio.length)
      .sort((u, v) => a.comparar(u.polinomio[0].exponentes, v.polinomio[0].exponentes));
    const base = reducida.map(g => g.polinomio);
    const haciaOriginales = entrada.map(f => { const d = a.dividir(f, base); if (d.resto.length) throw new Error("La interreducción perdió un generador"); return d.cocientes; });
    return { variables: [...variables], orden: a.orden, base, desdeOriginales: reducida.map(g => g.combinacion), haciaOriginales, dimension: dimension(base, variables.length) };
  });
}

/** Verifica reconstrucción en ambas direcciones, monicidad, reducción de colas
 * y el criterio de los S-polinomios. No ejecuta Buchberger de nuevo. */
export function verificarGroebner(originales: readonly PolinomioMultivariante[], variables: readonly string[], v: BaseGroebner, opciones: OpcionesMultivariantes = {}): boolean {
  const resultado = conRecursos(opciones, p => {
    if (!esOrdenMonomial(v.orden)) return false;
    const a = new Anillo(variables, p.r, v.orden);
    if (opciones.orden !== undefined && opciones.orden !== v.orden || v.variables.join("\0") !== variables.join("\0") || !originales.length || originales.length > 16 || v.base.length > 32) return false;
    const F = originales.map(f => a.normal(f, true)), G = v.base.map(f => a.normal(f, true));
    if (G.some(g => !g.length || g[0].coeficiente.n !== 1n || g[0].coeficiente.d !== 1n)) return false;
    const reconstruir = (objetivos: readonly PolinomioMultivariante[], fuentes: readonly PolinomioMultivariante[], testigos: readonly (readonly PolinomioMultivariante[])[]): boolean =>
      testigos.length === objetivos.length && objetivos.every((f, i) => testigos[i].length === fuentes.length && a.igual(f, testigos[i].reduce((s, t, j) => a.suma(s, a.producto(a.normal(t, true), fuentes[j])), [] as PolinomioMultivariante)));
    if (!reconstruir(G, F, v.desdeOriginales) || !reconstruir(F, G, v.haciaOriginales)) return false;
    for (let i = 0; i < G.length; i++) {
      for (let j = 0; j < G.length; j++) if (i !== j && G[i].some(t => divide(G[j][0].exponentes, t.exponentes))) return false;
      for (let j = i + 1; j < G.length; j++) if (a.dividir(a.s(G[i], G[j]).polinomio, G).resto.length) return false;
    }
    return v.dimension === dimension(G, variables.length);
  });
  return resultado.estado === "calculado" && resultado.valor;
}

/** Conversión FGLM acotada: dependencia lineal exacta de formas normales en
 * Q[x]/I, sin volver a ejecutar Buchberger para el orden destino. La base de
 * entrada se comprueba antes de usar su escalera de monomios. El certificado
 * final reconstruye los generadores originales, no solo la base intermedia. */
export function cambiarOrdenGroebner(originales: readonly PolinomioMultivariante[], variables: readonly string[],
  inicial: BaseGroebner, orden: OrdenMonomial, opciones: OpcionesExactas = {}): ResultadoExacto<BaseGroebner> {
  return conRecursos(opciones, p => {
    if (!esOrdenMonomial(orden)) throw new FalloProveedor("entrada-invalida", "orden destino de FGLM");
    if (!verificarGroebner(originales, variables, inicial, { recursos: p.r })) {
      p.r.paso(0);
      throw new FalloProveedor("entrada-invalida", "base inicial de FGLM sin certificado válido");
    }
    const origen = new Anillo(variables, p.r, inicial.orden), destino = new Anillo(variables, p.r, orden);
    const F = originales.map(f => destino.normal(f, true)), G = inicial.base.map(f => origen.normal(f, true));
    const desde = inicial.desdeOriginales.map(f => f.map(q => destino.normal(q, true)));
    const certificar = (base: readonly PolinomioMultivariante[]): BaseGroebner => {
      const desdeOriginales = base.map(f => {
        const d = origen.dividir(origen.normal(f), G);
        if (d.resto.length) throw new Error("FGLM produjo una relación fuera del ideal");
        return F.map((_f, j) => d.cocientes.reduce((s, q, i) => destino.suma(s, destino.producto(q, desde[i][j])), [] as PolinomioMultivariante));
      });
      const haciaOriginales = F.map(f => {
        const d = destino.dividir(f, base);
        if (d.resto.length) throw new Error("FGLM perdió un generador original");
        return d.cocientes;
      });
      const dim = dimension(base, variables.length);
      if (dim !== inicial.dimension) throw new Error("FGLM cambió la dimensión del ideal");
      return { variables: [...variables], orden, base, desdeOriginales, haciaOriginales, dimension: dim };
    };
    if (inicial.dimension === "ideal-unidad")
      return certificar(G.map(f => destino.normal(f)).sort((a, b) => destino.comparar(a[0].exponentes, b[0].exponentes)));
    if (inicial.dimension !== "cero-dimensional")
      throw new FalloProveedor("no-soportado", "FGLM requiere un ideal cero-dimensional");
    const n = variables.length, cero = variables.map(() => 0);
    const lideres = G.map(g => g[0].exponentes);
    const vecinos = (m: readonly number[]): number[][] => variables.map((_v, i) => {
      p.r.reservar(n); const v = m.map((k, j) => k + (i === j ? 1 : 0));
      p.r.grado(v.reduce((s, k) => s + k, 0)); return v;
    });
    // Enumeración finita de los monomios estándar del ideal inicial. El límite
    // es de dimensión del cociente, distinto al número de puntos reales.
    const estandar: number[][] = [cero], conocidos = new Set([cero.join(",")]);
    p.r.reservar(n + 1);
    for (let i = 0; i < estandar.length; i++) {
      p.r.paso();
      for (const m of vecinos(estandar[i])) {
        const k = m.join(",");
        if (conocidos.has(k) || lideres.some(l => divide(l, m))) continue;
        if (estandar.length >= 32) throw new FalloProveedor("no-soportado", "dimensión del cociente FGLM mayor que 32");
        conocidos.add(k); p.r.reservar(1); estandar.push(m);
      }
    }
    const d = estandar.length, indices = new Map(estandar.map((m, i) => [m.join(","), i]));
    if (inicial.orden === orden)
      return certificar(G.map(f => destino.normal(f)).sort((a, b) => destino.comparar(a[0].exponentes, b[0].exponentes)));
    const filaNormal = (m: readonly number[]): Racional[] => {
      const normal = origen.dividir(origen.normal([{ exponentes: m, coeficiente: UNO }]), G).resto;
      const v = p.r.ceros(d);
      for (const t of normal) {
        const i = indices.get(t.exponentes.join(","));
        if (i === undefined) throw new Error("Forma normal fuera de la escalera FGLM");
        v[i] = t.coeficiente;
      }
      return v;
    };
    const monos: number[][] = [], filas: { pivote: number; valor: Racional[]; combinacion: Racional[] }[] = [];
    const cola: number[][] = [cero], vistos = new Set([cero.join(",")]), relaciones: PolinomioMultivariante[] = [];
    while (cola.length) {
      p.r.paso(); cola.sort((a, b) => -destino.comparar(a, b));
      const m = cola.shift()!;
      if (relaciones.some(f => divide(f[0].exponentes, m))) continue;
      const v = filaNormal(m), combinacion = p.r.ceros(monos.length);
      for (const f of filas) {
        p.r.paso(); const q = v[f.pivote]; if (!q.n) continue;
        for (let i = 0; i < d; i++) v[i] = p.r.suma(v[i], negado(p.r.producto(q, f.valor[i])));
        for (let i = 0; i < f.combinacion.length; i++) combinacion[i] = p.r.suma(combinacion[i], p.r.producto(q, f.combinacion[i]));
      }
      const pivote = v.findIndex(q => q.n !== 0n);
      if (pivote < 0) {
        const f = destino.normal([{ exponentes: m, coeficiente: UNO }, ...combinacion.flatMap((q, i) =>
          q.n ? [{ exponentes: monos[i], coeficiente: negado(q) }] : [])]);
        if (!f.length || destino.comparar(f[0].exponentes, m) !== 0) throw new Error("Relación FGLM sin líder esperado");
        if (relaciones.length >= 32) p.r.limite("tamaño de base FGLM");
        p.r.reservar(1); relaciones.push(f);
      } else {
        if (monos.length >= d) throw new Error("FGLM excedió la dimensión del cociente");
        const k = p.r.cociente(UNO, v[pivote]);
        p.r.reservar(d + monos.length + 2);
        filas.push({ pivote, valor: v.map(q => p.r.producto(q, k)),
          combinacion: [...combinacion.map(q => negado(p.r.producto(q, k))), k] });
        monos.push(m);
        for (const vecino of vecinos(m)) {
          const clave = vecino.join(",");
          if (!vistos.has(clave)) { vistos.add(clave); p.r.reservar(1); cola.push(vecino); }
        }
      }
    }
    if (monos.length !== d) throw new Error("FGLM no reconstruyó el cociente completo");
    return certificar(relaciones.sort((a, b) => destino.comparar(a[0].exponentes, b[0].exponentes)));
  });
}

/** Extrae polinomios totales sobre Q. Inversos y cancelaciones de dominio no
 * ingresan en un ideal polinómico aunque su valor simplificado sea polinómico. */
export function extraerPolinomiosMultivariantes(expresiones: readonly Expresion[], variables: readonly string[], opciones: OpcionesMultivariantes = {}): ResultadoExacto<readonly PolinomioMultivariante[]> {
  return conRecursos(opciones, p => {
    const a = new Anillo(variables, p.r, opciones.orden); let nodos = 0;
    if (!expresiones.length || expresiones.length > 16) throw new FalloProveedor("entrada-invalida", "expresiones multivariantes");
    const leer = (e: Expresion, nivel: number): PolinomioMultivariante => {
      p.r.paso(); if (++nodos > p.r.p.nodos || nivel > p.r.p.profundidad) p.r.limite("árbol multivariante");
      if (e.clase === "literal" && e.numero.clase === "racional") return a.constante(p.r.entrada(e.numero.valor));
      if (e.clase === "simbolo") { const i = variables.indexOf(e.nombre); if (i < 0) throw new FalloProveedor("no-soportado", "coeficiente paramétrico multivariante");
        return a.normal([{ exponentes: variables.map((_, j) => i === j ? 1 : 0), coeficiente: UNO }]); }
      if (e.clase === "suma") return e.sumandos.reduce((s, h) => a.suma(s, leer(h, nivel + 1)), [] as PolinomioMultivariante);
      if (e.clase === "producto") return e.factores.reduce((s, h) => a.producto(s, leer(h, nivel + 1)), a.constante(UNO));
      if (e.clase === "potencia" && e.exponente.clase === "literal" && e.exponente.numero.clase === "racional") {
        const q = p.r.entrada(e.exponente.numero.valor);
        if (q.d !== 1n) throw new FalloProveedor("no-soportado", "potencia no entera total");
        if (q.n > BigInt(p.r.p.grado) || q.n < -BigInt(p.r.p.grado)) p.r.limite("exponente multivariante");
        let base = leer(e.base, nivel + 1);
        if (q.n <= 0n) {
          // Dividir por una constante racional no nula es total. Dividir por
          // x, o convertir x^0 en 1, perdería sus restricciones originales.
          if (base.length !== 1 || base[0].exponentes.some(n => n !== 0)) throw new FalloProveedor("no-soportado", "potencia no positiva total");
          let n = Number(-q.n), b = p.r.cociente(UNO, base[0].coeficiente), valor = UNO;
          while (n) { if (n % 2) valor = p.r.producto(valor, b); n = Math.floor(n / 2); if (n) b = p.r.producto(b, b); }
          return a.constante(valor);
        }
        let n = Number(q.n), v = a.constante(UNO);
        while (n) { if (n % 2) v = a.producto(v, base); n = Math.floor(n / 2); if (n) base = a.producto(base, base); } return v;
      }
      throw new FalloProveedor("no-soportado", "expresión fuera del anillo polinómico racional");
    };
    return expresiones.map(e => leer(e, 0));
  });
}

export function reducirPorGroebner(polinomio: PolinomioMultivariante, v: BaseGroebner, opciones: OpcionesExactas = {}): ResultadoExacto<
  { readonly resto: PolinomioMultivariante; readonly cocientes: readonly PolinomioMultivariante[] }> {
  // Reducción exacta por la lista suministrada. La llamada no certifica que esa
  // lista sea una base; verificarGroebner es la admisión correspondiente.
  return conRecursos(opciones, p => {
    if (!esOrdenMonomial(v.orden) || v.base.length > 32) throw new FalloProveedor("entrada-invalida", "base de reducción");
    const a = new Anillo(v.variables, p.r, v.orden);
    return a.dividir(a.normal(polinomio, true), v.base.map(f => a.normal(f, true))); });
}

/** Local ideal-membership identity. No division, elimination or basis
 * generation is needed to check objetivo = sum_i coeficientes[i]*fuentes[i]. */
export function verificarCombinacionPolinomica(objetivo: PolinomioMultivariante, fuentes: readonly PolinomioMultivariante[],
  coeficientes: readonly PolinomioMultivariante[], variables: readonly string[], opciones: OpcionesExactas = {}): boolean {
  const r = conRecursos(opciones, p => {
    if (fuentes.length > 32 || coeficientes.length !== fuentes.length) return false;
    const a = new Anillo(variables, p.r), f = a.normal(objetivo, true);
    const suma = fuentes.reduce((s, h, i) => a.suma(s, a.producto(a.normal(h, true), a.normal(coeficientes[i], true))), [] as PolinomioMultivariante);
    return a.igual(f, suma);
  });
  return r.estado === "calculado" && r.valor;
}
