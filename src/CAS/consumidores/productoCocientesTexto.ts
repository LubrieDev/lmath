import { type Expresion, entero, racional, producto, suma, potencia, aplicacion, cociente, simbolosDe } from "../nucleo/expresion";
import { leerEntradaSimbolica } from "../io/leer/latex";
import { tokenizar } from "../io/leer/lexico";
import { normalizar } from "../normal/canonica";
import { iguales } from "../nucleo/igualdad";
import { expresionExactaTexto } from "../presentacion/texto";
import { expresionExactaLatex, ErrorPresentacion } from "../presentacion/latex";
import { verificarEquivalenciaReal } from "./verificarDiferencial";
import { conRecursos, type ResultadoExacto } from "../transformar/exactos/proveedores";
import { RecursosExactos, FalloProveedor, type OpcionesExactas } from "../transformar/exactos/recursos";
import { plazoSeguridad } from "../ejecucion/plazoSeguridad";

export interface ProductoCocientesPresentado {
  readonly expresion: Expresion;
  readonly texto: string;
  readonly latex: string;
}
export interface OpcionesProductoCocientes extends OpcionesExactas {
  /** Compatibility consumers retain their established rational/elementary
   * typography outside Laurent sums with exact transcendental coefficients. */
  readonly soloLaurentTrascendente?: boolean;
}
export const LIMITES_PRODUCTO_COCIENTES = /* @__PURE__ */ Object.freeze({
  caracteres: 2048, nodos: 256, profundidad: 48, bits: 1024, grado: 64,
  operaciones: 40000, celdas: 24000, milisegundos: plazoSeguridad(24),
});

/** Simplify the multiplicative envelope, keeping function arguments opaque.
 * Clearing Laurent denominators may remove an apparent hole: the independent
 * real checker must prove BOTH domain implications before publishing it. */
export function presentarProductoCocientesTexto(texto: string, opciones: OpcionesProductoCocientes = {}): ResultadoExacto<ProductoCocientesPresentado> {
  return conRecursos(opciones, p => {
    const r = new RecursosExactos({ ...opciones, recursos: p.r, presupuesto: LIMITES_PRODUCTO_COCIENTES });
    if (!texto.trim()) throw new FalloProveedor("entrada-invalida", "producto vacío");
    if (texto.length > LIMITES_PRODUCTO_COCIENTES.caracteres) r.limite("caracteres");
    let tokens;
    try { tokens = tokenizar(texto, true); }
    catch (e) { if (e instanceof SyntaxError) throw new FalloProveedor("entrada-invalida", "producto no legible"); throw e; }
    for (const t of tokens) {
      r.paso(); if (t.tipo !== "numero") continue;
      const partes = t.texto.split(/[eE]/), exponente = Number(partes[1] ?? 0);
      if (!Number.isSafeInteger(exponente) || Math.abs(exponente) > r.p.bits || partes[0].length > r.p.bits) r.limite("literal");
    }
    const lectura = leerEntradaSimbolica(texto, "lmath"); r.paso(0);
    if (!lectura) throw new FalloProveedor("no-soportado", "producto no legible");
    // Constant expressions retain their established exact arithmetic route.
    if (!simbolosDe(lectura.expresion).length) throw new FalloProveedor("no-soportado", "cociente constante");
    type Fraccion = { n: Expresion[]; d: Expresion[] };
    let nodos = 0, inversos = 0;
    // An integer rational power must print as an integer exponent: serializing
    // x^(-1*10) verbatim would re-enter LMath's computed principal-power syntax.
    // Fold only exact integer exponents; retain all functions, sums and branches.
    const preparar = (e: Expresion, nivel = 1): Expresion => {
      r.paso(); if (++nodos > r.p.nodos || nivel > r.p.profundidad) r.limite("AST del producto");
      const h = (a: Expresion) => preparar(a, nivel + 1);
      if (e.clase === "producto") { const hs=e.factores.map(h); return hs.every((v,i)=>v===e.factores[i])?e:producto(hs); }
      if (e.clase === "suma") { const hs=e.sumandos.map(h); return hs.every((v,i)=>v===e.sumandos[i])?e:suma(hs); }
      if (e.clase === "aplicacion") { const hs=e.args.map(h); return hs.every((v,i)=>v===e.args[i])?e:aplicacion(e.funcion,hs); }
      if (e.clase === "potencia") {
        const base = h(e.base), exponente = h(e.exponente), k = normalizar(exponente);
        const ex = k.clase === "literal" && k.numero.clase === "racional" && k.numero.valor.d === 1n ? k : exponente;
        return base===e.base&&ex===e.exponente?e:potencia(base,ex);
      }
      if (!["literal", "simbolo", "constante"].includes(e.clase)) throw new FalloProveedor("no-soportado", "clase del producto");
      return e;
    };
    const preparada = preparar(lectura.expresion);
    const visitar = (e: Expresion, nivel: number): Fraccion => {
      r.paso(); if (++nodos > r.p.nodos || nivel > r.p.profundidad) r.limite("producto compuesto");
      if (e.clase === "producto") {
        const f: Fraccion = { n: [], d: [] };
        for (const h of e.factores) { const a = visitar(h, nivel + 1); f.n.push(...a.n); f.d.push(...a.d); }
        r.reservar(f.n.length + f.d.length); return f;
      }
      if (e.clase === "potencia") {
        const k = normalizar(e.exponente);
        if (k.clase === "literal" && k.numero.clase === "racional" && k.numero.valor.d === 1n &&
            k.numero.valor.n !== 0n && k.numero.valor.n >= -64n && k.numero.valor.n <= 64n) {
          const exponente = k.numero.valor.n, a = visitar(e.base, nivel + 1);
          if (exponente < 0n) { inversos++; [a.n, a.d] = [a.d, a.n]; }
          const magnitud = exponente < 0n ? -exponente : exponente;
          const elevar = (hs: Expresion[]) => hs.map(h => magnitud === 1n ? h : potencia(h, entero(magnitud)));
          return { n: elevar(a.n), d: elevar(a.d) };
        }
      }
      return { n: [e], d: [] };
    };
    const f = visitar(preparada, 1);
    if (inversos < 1) throw new FalloProveedor("no-soportado", "sin cociente multiplicativo");
    const coeficienteTrascendente = (e: Expresion): boolean => {
      r.paso();
      if (e.clase === "producto") return e.factores.some(coeficienteTrascendente);
      if (e.clase === "aplicacion" && e.funcion === "nthRoot") return coeficienteTrascendente(e.args[0]);
      return e.clase === "aplicacion" && e.funcion === "potenciaReal" && !simbolosDe(e).length &&
        simbolosDe(e.args[1]).length === 0 && normalizar(e.args[1]).clase !== "literal";
    };
    if (opciones.soloLaurentTrascendente && !f.d.some(e => e.clase === "suma" && e.sumandos.some(coeficienteTrascendente)))
      throw new FalloProveedor("no-soportado", "fuera del cociente Laurent trascendente");
    // Fold rational factors only. Every opaque zero/domain-bearing operand stays.
    const formar = (hs: Expresion[], signo = 1n): Expresion => {
      let coef = r.racional(signo); const otros: Expresion[] = [];
      for (const h of hs) {
        r.paso();
        if (h.clase === "literal" && h.numero.clase === "racional") coef = r.producto(coef, r.entrada(h.numero.valor));
        else otros.push(h);
      }
      return producto(coef.n === coef.d && otros.length ? otros : [racional(coef), ...otros]);
    };
    // A positive constant power has an unambiguous real root. Preserve all
    // variable radicals (including odd roots of possibly negative arguments).
    const raicesConstantes = (e: Expresion): Expresion => {
      r.paso();
      if (e.clase === "producto") return producto(e.factores.map(raicesConstantes));
      if (e.clase === "suma") return suma(e.sumandos.map(raicesConstantes));
      if (e.clase !== "aplicacion" || e.funcion !== "nthRoot") return e;
      const [u, indice] = e.args, k = normalizar(indice);
      const par = u.clase === "potencia" ? [u.base, u.exponente] :
        u.clase === "aplicacion" && u.funcion === "potenciaReal" ? u.args : null;
      if (par && k.clase === "literal" && k.numero.clase === "racional" && k.numero.valor.d === 1n && k.numero.valor.n > 0n &&
          (par[0].clase === "constante" || par[0].clase === "literal" && par[0].numero.clase === "racional" && par[0].numero.valor.n > 0n))
        return aplicacion("potenciaReal", [par[0], cociente(par[1], k)]);
      return e;
    };
    const enteros = (h: Expresion): bigint | null => h.clase === "literal" && h.numero.clase === "racional" &&
      h.numero.valor.d === 1n ? h.numero.valor.n : null;
    const variables = new Set<string>();
    const recoger = (e: Expresion): void => {
      r.paso();
      if (e.clase === "simbolo") variables.add(e.nombre);
      if (e.clase === "producto") e.factores.forEach(recoger);
      if (e.clase === "suma") e.sumandos.forEach(recoger);
      if (e.clase === "potencia" && enteros(e.exponente) !== null) recoger(e.base);
    };
    f.d.forEach(recoger);
    const monomio = (e: Expresion, variable: string): { grado: bigint; resto: Expresion[]; base?: Expresion } => {
      let grado = 0n, base: Expresion | undefined; const resto: Expresion[] = [];
      for (const h of e.clase === "producto" ? e.factores : [e]) {
        r.paso();
        if (h.clase === "simbolo" && h.nombre === variable) { grado++; base = h; }
        else if (h.clase === "potencia" && h.base.clase === "simbolo" && h.base.nombre === variable && enteros(h.exponente) !== null) {
          grado += enteros(h.exponente)!; base = h.base;
        } else resto.push(h);
        if (grado > BigInt(r.p.grado) || grado < -BigInt(r.p.grado)) r.limite("grado Laurent");
      }
      return { grado, resto, base };
    };
    const montar = (resto: Expresion[], base: Expresion, grado: bigint): Expresion =>
      formar([...resto, ...(grado === 0n ? [] : [grado === 1n ? base : potencia(base, entero(grado))])]);
    const nf = [...f.n], df = [...f.d];
    let modificada = false;
    for (const variable of variables) {
      for (let i = 0; i < df.length; i++) {
        const h = df[i]; if (h.clase !== "suma") continue;
        const ts = h.sumandos.map(t => monomio(t, variable));
        const minimo = ts.reduce((a, t) => t.grado < a ? t.grado : a, 0n);
        if (minimo === 0n) continue;
        const base = ts.find(t => t.base)!.base!;
        df[i] = suma(ts.map(t => montar(t.resto, base, t.grado - minimo)));
        nf.unshift(potencia(base, entero(-minimo))); modificada = true;
      }
      const a = monomio(producto(nf), variable), b = monomio(producto(df), variable);
      if (!a.base && !b.base || !modificada) continue;
      const grado = a.grado - b.grado, base = a.base ?? b.base!;
      if (grado > BigInt(r.p.grado) || grado < -BigInt(r.p.grado)) r.limite("grado Laurent");
      nf.splice(0, nf.length, ...a.resto); df.splice(0, df.length, ...b.resto);
      if (grado > 0n) nf.unshift(grado === 1n ? base : potencia(base, entero(grado)));
      if (grado < 0n) df.unshift(grado === -1n ? base : potencia(base, entero(-grado)));
    }
    const denominadores = modificada ? df.map(raicesConstantes) : f.d;
    // Keep a grouped polynomial after the logarithmic/other denominator factors.
    if (modificada) denominadores.sort((a, b) => Number(a.clase === "suma") - Number(b.clase === "suma"));
    let n = formar(modificada ? nf : f.n), d = formar(denominadores);
    const coefD = d.clase === "producto" ? d.factores[0] : d;
    if (coefD.clase === "literal" && coefD.numero.clase === "racional" && coefD.numero.valor.n < 0n) {
      n = formar([n], -1n); d = formar([d], -1n);
      // Constructor flattening alone does not combine the new minus sign.
      n = n.clase === "producto" ? formar([...n.factores]) : n;
      d = d.clase === "producto" ? formar([...d.factores]) : d;
    }
    let expresion = cociente(n, d); const opt = { recursos: r };
    if (!verificarEquivalenciaReal(lectura.expresion, expresion, opt)) {
      r.paso(0);
      // Keep the conservative envelope if clearing a denominator cannot prove
      // its exclusions. A budget/cancellation is never retried with new limits.
      expresion = cociente(formar(f.n), formar(f.d));
      if (!verificarEquivalenciaReal(lectura.expresion, expresion, opt)) {
        r.paso(0); throw new FalloProveedor("no-soportado", "valor o exclusiones del cociente sin prueba");
      }
    }
    try {
      const interno = expresionExactaTexto(expresion, { notacionLMath: true }), latex = expresionExactaLatex(expresion, { notacionLMath: true, multiplicacionImplicita: true });
      let esperada: Expresion | undefined;
      for (const s of [interno, latex]) {
        const vuelta = leerEntradaSimbolica(s, "lmath"); r.paso(0);
        // Most writer round trips preserve the AST literally, apart from the
        // exact integer-exponent spelling already handled at admission. Check
        // that identity before canonicalizing every opaque function argument.
        nodos = 0;
        const leida = vuelta && preparar(vuelta.expresion);
        if (!leida || !iguales(expresion, leida) &&
            !iguales(esperada ??= normalizar(expresion), normalizar(leida)) &&
            !verificarEquivalenciaReal(expresion, leida, opt)) {
          r.paso(0); throw new FalloProveedor("no-soportado", "cociente impreso sin identidad exacta");
        }
      }
      r.paso(0); return { expresion, texto: interno, latex };
    } catch (e) {
      if (e instanceof ErrorPresentacion) throw new FalloProveedor(e.motivo, "presentación del cociente");
      throw e;
    }
  });
}
