import { type Expresion, type Condicion, hijos, suma, producto, potencia, aplicacion } from "../nucleo/expresion";
import { iguales } from "../nucleo/igualdad";
import { normalizar } from "../normal/canonica";
import { fichaDe } from "../registro/catalogo";
import { leerEntradaSimbolica } from "../io/leer/latex";
import { derivarGeneral } from "./diferencialGeneral";
import { verificarDerivadaGeneral, verificarDominioDiferencialGeneral, verificarCondicionesDesdeDefinicionDiferencial, verificarImplicacionCondicionesDiferenciales } from "./verificarDiferencial";
import { expresionExactaTexto } from "../presentacion/texto";
import { expresionExactaLatex, ErrorPresentacion } from "../presentacion/latex";
import { type OpcionesExactas, type PresupuestoExacto, presupuestoExactoDe, RecursosExactos, FalloProveedor } from "../transformar/exactos/recursos";
import type { ResultadoDerivadaTexto } from "./derivadaTexto";
import { plazoSeguridad } from "../ejecucion/plazoSeguridad";

export const LIMITES_DIFERENCIAL_TEXTO = /* @__PURE__ */ Object.freeze({
  caracteres: 512, nodosEntrada: 96, profundidadEntrada: 12,
  operaciones: 100000, grado: 32, bits: 1024, celdas: 60000, nodos: 512, profundidad: 48, milisegundos: plazoSeguridad(250),
});
export type FormateadorDiferencialTexto = (texto: string, original: boolean) => { readonly texto: string; readonly latex: string };

function admitida(e: Expresion): boolean {
  const pila = [{ e, nivel: 1 }]; let n = 0;
  while (pila.length) {
    const { e: h, nivel } = pila.pop()!;
    if (++n > LIMITES_DIFERENCIAL_TEXTO.nodosEntrada || nivel > LIMITES_DIFERENCIAL_TEXTO.profundidadEntrada) return false;
    if (h.clase === "simbolo" && h.nombre !== "x" || h.clase === "literal" && h.numero.clase !== "racional" ||
        !["simbolo", "literal", "constante", "suma", "producto", "potencia", "aplicacion", "condicionado"].includes(h.clase)) return false;
    if (h.clase === "aplicacion") {
      const f = fichaDe(h.funcion);
      if (!f?.derivada || !h.args.length || f.aridad !== null && f.aridad !== h.args.length) return false;
    }
    for (const e of hijos(h)) pila.push({ e, nivel: nivel + 1 });
  }
  return true;
}

/** Bounded productive scalar differentiator. Reads exact LMath source before
 * numerical parsing, independently checks value and original domain, and uses
 * one session through generation, format proposals, re-reading and guards.
 * Only unsupported admission permits the historical fallback. */
export function derivarElementalTexto(texto: string, opciones: OpcionesExactas = {}, formato?: FormateadorDiferencialTexto): ResultadoDerivadaTexto {
  if (texto.length > LIMITES_DIFERENCIAL_TEXTO.caracteres) return { estado: "no-soportado", motivo: "texto diferencial grande" };
  const entrada = leerEntradaSimbolica(texto, "lmath");
  if (!entrada || !admitida(entrada.expresion)) return { estado: "no-soportado", motivo: "fuera del fragmento diferencial escalar" };
  const original = entrada.expresion;
  let operadorOriginal = expresionExactaLatex(original);
  const conservar = (motivo: string): ResultadoDerivadaTexto => ({ estado: "conservada", motivo, operadorOriginal });
  try {
    const solicitado = presupuestoExactoDe(opciones.presupuesto);
    const presupuesto = Object.fromEntries(Object.keys(solicitado).map(k => [k,
      Math.min(solicitado[k as keyof PresupuestoExacto], LIMITES_DIFERENCIAL_TEXTO[k as keyof PresupuestoExacto])])) as unknown as PresupuestoExacto;
    let ahora = opciones.reloj;
    if (!opciones.recursos) {
      const reloj = opciones.reloj ?? (() => performance.now()); let ultimo = reloj();
      if (!Number.isFinite(ultimo)) throw new FalloProveedor("entrada-invalida", "reloj diferencial no finito");
      ahora = () => { const t = reloj(); if (!Number.isFinite(t) || t < ultimo) throw new FalloProveedor("entrada-invalida", "reloj diferencial no monótono"); ultimo = t; return t; };
    }
    const r = new RecursosExactos({ presupuesto, reloj: ahora,
      cancelado: opciones.cancelado, recursos: opciones.recursos });
    const opt: OpcionesExactas = { recursos: r };
    const resultado = derivarGeneral(original, "x", 1, opt);
    if (resultado.estado !== "calculado") return conservar("derivación: " + resultado.motivo);
    const diferencial = resultado.valor;
    if (!verificarDerivadaGeneral(original, "x", 1, diferencial, opt) || !verificarDominioDiferencialGeneral(original, diferencial.condiciones, opt))
      return conservar("valor o dominio diferencial sin prueba completa");
    const cs: Exclude<Condicion, { tipo: "y" }>[] = [], pila = [...diferencial.condiciones];
    while (pila.length) {
      r.paso(); const c = pila.pop()!;
      if (c.tipo === "y") { pila.push(...c.partes); continue; }
      let expr = normalizar(c.expr);
      if (c.tipo === "noCero") while (expr.clase === "potencia") {
        const k = normalizar(expr.exponente);
        if (k.clase !== "literal" || k.numero.clase !== "racional" || k.numero.valor.d !== 1n) break;
        expr = normalizar(expr.base);
      }
      if (expr.clase === "literal" && expr.numero.clase === "racional") {
        const q = expr.numero.valor, cierta = c.tipo === "positivo" ? q.n > 0n : c.tipo === "noNegativo" ? q.n >= 0n
          : c.tipo === "noCero" ? q.n !== 0n : q.n <= q.d && q.n >= -q.d;
        if (!cierta) return conservar("dominio suficiente vacío");
        continue;
      }
      if (!cs.some(g => g.tipo === c.tipo && iguales(g.expr, expr))) cs.push({ tipo: c.tipo, expr });
    }
    cs.reverse();
    const peso = (e: Expresion): number => { r.paso(); return 1 + hijos(e).reduce((n, h) => n + peso(h), 0); };
    const pesos = new Map(cs.map(c => [c, peso(c.expr)]));
    cs.sort((a, b) => pesos.get(a)! - pesos.get(b)!);
    // Remove only conditions proved by those that remain, one at a time.
    // In particular x>0 subsumes x>=0 and (2*sqrt(x))!=0.
    for (let i = cs.length - 1; i >= 0; i--) {
      const otras = cs.filter((_c, j) => i !== j);
      if (verificarImplicacionCondicionesDiferenciales(otras, [cs[i]], opt)) cs.splice(i, 1);
    }
    // A conventional power is only a formatting proposal. The independent
    // checker must prove equivalence on the declared positive-base branch.
    const convencional = (e: Expresion): Expresion => {
      r.paso();
      if (e.clase === "suma") return suma(e.sumandos.map(convencional));
      if (e.clase === "producto") return producto(e.factores.map(convencional));
      if (e.clase === "potencia") return potencia(convencional(e.base), convencional(e.exponente));
      if (e.clase === "aplicacion") return e.funcion === "potenciaReal" ? potencia(convencional(e.args[0]), convencional(e.args[1])) : aplicacion(e.funcion, e.args.map(convencional));
      return e;
    };
    const verificar = (derivada: Expresion) => verificarDerivadaGeneral(original, "x", 1, { ...diferencial, derivada }, opt);
    let cuerpo = convencional(diferencial.derivada);
    if (!iguales(cuerpo, diferencial.derivada) && !verificar(cuerpo)) cuerpo = diferencial.derivada;
    let salida = expresionExactaTexto(cuerpo), latex = expresionExactaLatex(cuerpo);
    const releer = (s: string, perfil: "matematico" | "lmath" = "matematico") => s.length <= 65536 ? leerEntradaSimbolica(s, perfil)?.expresion : undefined;
    const canon = (e: Expresion): Expresion => {
      const pila = [{ e, nivel: 1 }]; let n = 0;
      while (pila.length) {
        r.paso(); const h = pila.pop()!;
        if (++n > r.p.nodos || h.nivel > r.p.profundidad) r.limite("AST de presentación diferencial");
        if (h.e.clase === "literal" && h.e.numero.clase === "racional") r.entrada(h.e.numero.valor);
        for (const e of hijos(h.e)) pila.push({ e, nivel: h.nivel + 1 });
      }
      return normalizar(e);
    };
    if (formato) {
      const propuesta = formato(salida, false);
      r.reservar(propuesta.texto.length + propuesta.latex.length);
      const leida = releer(propuesta.texto), tex = releer(propuesta.latex);
      r.paso(0);
      if (leida && tex && verificar(leida) && (iguales(canon(leida), canon(tex)) || verificar(tex))) { cuerpo = leida; salida = propuesta.texto; latex = propuesta.latex; }
      const operador = formato(texto, true), op = releer(operador.latex, "lmath");
      r.paso(0);
      if (op && iguales(normalizar(op), normalizar(original))) operadorOriginal = operador.latex;
    }
    const vuelta = releer(salida);
    if (!vuelta || !iguales(canon(vuelta), canon(cuerpo))) return conservar("texto diferencial sin prueba completa");
    const pendientes = cs.filter(c => c.tipo === "noCero" && c.expr.clase === "aplicacion" && ["sin", "cos"].includes(c.expr.funcion)
      || !verificarCondicionesDesdeDefinicionDiferencial(cuerpo, [c], opt));
    // Compact guards are safe for total condition expressions. A partial
    // condition additionally retains its own finite-real evaluation obligation.
    const guardas: string[] = [], condicionesLatex: string[] = [];
    for (const c of cs) {
      r.paso(); const u = expresionExactaTexto(c.expr), tex = expresionExactaLatex(c.expr);
      const leida = releer(u);
      if (!leida || !iguales(normalizar(leida), normalizar(c.expr))) return conservar("condición diferencial ilegible");
      if (pendientes.includes(c)) {
        const total = verificarDominioDiferencialGeneral(c.expr, [], opt);
        if (!total) guardas.push(`0*(${u})`);
        if (c.tipo === "positivo" || c.tipo === "noNegativo") guardas.push(u);
        if (c.tipo === "noCero" || c.tipo === "positivo" && !verificarCondicionesDesdeDefinicionDiferencial(cuerpo, [{ tipo: "noCero", expr: c.expr }], opt)) guardas.push(`0/(${u})`);
        if (c.tipo === "acotado") guardas.push(`1-abs(${u})`);
      }
      const simple = c.expr.clase === "simbolo" || c.expr.clase === "constante";
      const t = simple ? tex : `\\left(${tex}\\right)`;
      condicionesLatex.push(c.tipo === "acotado" ? `\\left|${tex}\\right|\\le 1` : t + { positivo: " > 0", noNegativo: " \\ge 0", noCero: " \\ne 0" }[c.tipo]);
    }
    // Retain standard compact dom strings for small conjunctions; larger ones
    // use one sum of real zero guards to avoid the legacy nesting ceiling.
    const textoSalida = guardas.length <= 6 ? guardas.reduce((d, g) => `dom(${d},${g})`, salida)
      : `dom(${salida},${guardas.map(g => `(0*sqrt(${g}))`).join("+")})`;
    r.reservar(textoSalida.length + latex.length);
    if (textoSalida.length > 65536) return conservar("texto diferencial demasiado grande");
    if (condicionesLatex.length) latex += `\\quad\\text{si }${condicionesLatex.join(",\\quad ")}`;
    r.paso(0);
    return { estado: "verificada", original, derivada: cuerpo, texto: textoSalida, latex,
      operador: operadorOriginal, operadorOriginal, diferencial: { ...diferencial, derivada: cuerpo },
      procedencia: { tipo: "texto-exacto", texto, perfil: "lmath" } };
  } catch (e) {
    if (e instanceof FalloProveedor || e instanceof ErrorPresentacion) return conservar(e.message);
    throw e;
  }
}
