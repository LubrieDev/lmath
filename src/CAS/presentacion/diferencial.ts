import { type Expresion, type Condicion } from "../nucleo/expresion";
import { iguales } from "../nucleo/igualdad";
import { normalizar } from "../normal/canonica";
import { leerEntradaSimbolica } from "../io/leer/latex";
import { type DiferencialGeneral, type DiferencialVectorial } from "../consumidores/diferencialGeneral";
import { type DiferencialImplicito } from "../consumidores/derivadaImplicita";
import { verificarDerivadaGeneral, verificarGradienteGeneral, verificarJacobianoGeneral,
  verificarHessianoGeneral, verificarDerivadaImplicitaGeneral, verificarDominioDiferencialGeneral } from "../consumidores/verificarDiferencial";
import { conRecursos, type ResultadoExacto } from "../transformar/exactos/proveedores";
import { type OpcionesExactas, FalloProveedor, type RecursosExactos } from "../transformar/exactos/recursos";
import { expresionExactaTexto } from "./texto";
import { expresionExactaLatex, ErrorPresentacion, LIMITES_PRESENTACION } from "./latex";

export type PeticionPresentacionDiferencial =
  | { readonly tipo: "derivada"; readonly expresion: Expresion; readonly variable: string;
      readonly orden: number; readonly valor: DiferencialGeneral }
  | { readonly tipo: "gradiente" | "hessiano"; readonly expresion: Expresion;
      readonly variables: readonly string[]; readonly valor: DiferencialVectorial }
  | { readonly tipo: "jacobiano"; readonly expresiones: readonly Expresion[];
      readonly variables: readonly string[]; readonly valor: DiferencialVectorial }
  | { readonly tipo: "implicita"; readonly expresion: Expresion; readonly independiente: string;
      readonly dependiente: string; readonly orden: 1 | 2; readonly valor: DiferencialImplicito };

export interface CondicionDiferencialPresentada {
  readonly condicion: Exclude<Condicion, { tipo: "y" }>;
  readonly texto: string;
  readonly latex: string;
  /** Each guard means a defined, nonnegative real value. */
  readonly guardas: readonly string[];
}
export interface PresentacionDiferencial {
  readonly tipo: PeticionPresentacionDiferencial["tipo"];
  readonly variables: readonly string[];
  readonly orden?: number;
  readonly ecuacion?: { readonly texto: string; readonly latex: string };
  /** Gradient: one row; Jacobian/Hessian: their original dimensions;
   * implicit derivatives: one row per derivative order. */
  readonly textos: readonly (readonly string[])[];
  readonly formulasLatex: readonly (readonly string[])[];
  readonly originalesLatex: readonly string[];
  readonly condiciones: readonly CondicionDiferencialPresentada[];
  readonly condicionesLatex: string;
  /** Guarded expressions for numerical consumers. Scalar strings and condition
   * expressions are independently read back before guard constructors apply. */
  readonly textosCondicionados: readonly (readonly string[])[];
  readonly latex: string;
  readonly dominio: "suficiente-abierto";
}

function exigir(valido: boolean, r: RecursosExactos, motivo: string): void {
  // Preserve resource failures instead of relabelling them as unsupported.
  r.paso(0);
  if (!valido) throw new FalloProveedor("no-soportado", motivo);
}
function escribir(e: Expresion, r: RecursosExactos): { texto: string; latex: string } {
  r.paso();
  const texto = expresionExactaTexto(e), vuelta = leerEntradaSimbolica(texto, "matematico");
  exigir(!!vuelta && iguales(normalizar(vuelta.expresion), normalizar(e)), r, "texto diferencial sin identidad estructural");
  r.reservar(texto.length);
  return { texto, latex: expresionExactaLatex(e) };
}
function condicionesPresentadas(cs: readonly Condicion[], r: RecursosExactos): CondicionDiferencialPresentada[] {
  const salida: CondicionDiferencialPresentada[] = [], pila = [...cs];
  while (pila.length) {
    r.paso(); const c = pila.pop()!;
    if (c.tipo === "y") { r.reservar(c.partes.length); pila.push(...c.partes); continue; }
    const expr = normalizar(c.expr);
    // The verifier has already established these conditions as hypotheses;
    // discard only exact literal tautologies, never approximate samples.
    if (expr.clase === "literal" && expr.numero.clase === "racional") {
      const q = expr.numero.valor;
      const cierta = c.tipo === "positivo" ? q.n > 0n : c.tipo === "noNegativo" ? q.n >= 0n
        : c.tipo === "noCero" ? q.n !== 0n : q.n >= -q.d && q.n <= q.d;
      if (cierta) continue;
    }
    if (salida.some(h => h.condicion.tipo === c.tipo && iguales(h.condicion.expr, expr))) continue;
    const s = escribir(expr, r), u = `(${s.texto})`, tex = `\\left(${s.latex}\\right)`;
    const signo = { positivo: ">0", noNegativo: "\\ge 0", noCero: "\\ne 0", acotado: "" }[c.tipo];
    const restricciones = c.tipo === "positivo" ? [s.texto, `0/${u}`] : c.tipo === "noCero" ? [`0/${u}`]
      : c.tipo === "noNegativo" ? [s.texto] : [`1-abs(${s.texto})`];
    // 0/u alone is insufficient: an undefined u=1/0 may numerically become
    // Infinity, making 0/u evaluate to zero. Preserve u's own definedness too.
    const guardas = [`0*${u}`, ...restricciones];
    salida.push({ condicion: { tipo: c.tipo, expr }, texto: s.texto,
      latex: c.tipo === "acotado" ? `\\left|${s.latex}\\right|\\le 1` : tex + signo, guardas });
    r.reservar(1 + guardas.length);
  }
  return salida.reverse();
}

/** Exact, domain-explicit presentation of independently certified differential
 * results. It requires the displayed conditions alone to imply original
 * definedness, rather than silently dropping that separate obligation. No
 * mathjs conversion, decimal reconstruction or algebraic formatting occurs. */
export function presentarDiferencial(p: PeticionPresentacionDiferencial, opciones: OpcionesExactas = {}): ResultadoExacto<PresentacionDiferencial> {
  return conRecursos(opciones, proveedor => {
    const r = proveedor.r, opt: OpcionesExactas = { recursos: r };
    let valido: boolean, originales: readonly Expresion[], filas: readonly (readonly Expresion[])[];
    const condiciones = p.valor.condiciones;
    if (p.tipo === "derivada") {
      valido = verificarDerivadaGeneral(p.expresion, p.variable, p.orden, p.valor, opt);
      originales = [p.expresion]; filas = [[p.valor.derivada]];
    } else if (p.tipo === "jacobiano") {
      valido = verificarJacobianoGeneral(p.expresiones, p.variables, p.valor, opt);
      originales = p.expresiones; filas = p.valor.expresiones;
    } else if (p.tipo === "implicita") {
      valido = verificarDerivadaImplicitaGeneral(p.expresion, p.independiente, p.dependiente, p.orden, p.valor, opt);
      originales = [p.expresion]; filas = p.orden === 1 ? [[p.valor.primera]] : [[p.valor.primera], [p.valor.segunda!]];
    } else {
      valido = p.tipo === "gradiente" ? verificarGradienteGeneral(p.expresion, p.variables, p.valor, opt)
        : verificarHessianoGeneral(p.expresion, p.variables, p.valor, opt);
      originales = [p.expresion]; filas = p.valor.expresiones;
    }
    exigir(valido, r, "resultado diferencial sin prueba completa");
    for (const e of originales) exigir(verificarDominioDiferencialGeneral(e, condiciones, opt), r, "condiciones insuficientes para publicar el dominio original");
    try {
      const cs = condicionesPresentadas(condiciones, r);
      // Retain only scalar text that is structurally identical on exact reparse.
      const escritos = filas.map(fila => fila.map(e => escribir(e, r)));
      const textos = escritos.map(fila => fila.map(e => e.texto)), formulasLatex = escritos.map(fila => fila.map(e => e.latex));
      const fuentes = originales.map(e => escribir(e, r)), originalesLatex = fuentes.map(e => e.latex);
      const ecuacion = p.tipo === "implicita" ? fuentes[0] : undefined;
      const condicionesLatex = [...(ecuacion ? [`\\left(${ecuacion.latex}\\right)=0`] : []), ...cs.map(c => c.latex)].join(",\\quad ");
      const guardas = cs.flatMap(c => c.guardas);
      if (ecuacion) guardas.push(`-abs(${ecuacion.texto})`);
      // A single wrapper avoids the legacy guard extractor's nesting ceiling.
      // Every term is zero when its guard is a defined nonnegative real, and
      // undefined otherwise. Multiplying the raw guards would be unsound:
      // two negative guards could produce a positive product.
      const guarda = guardas.map(g => `(0*sqrt(${g}))`).join("+");
      const textosCondicionados = textos.map(fila => fila.map(t => {
        const s = guarda ? `dom(${t},${guarda})` : t;
        if (s.length > LIMITES_PRESENTACION.caracteres) r.limite("texto diferencial condicionado");
        r.reservar(s.length); return s;
      }));
      const cuerpo = filas.length === 1 && filas[0].length === 1 ? formulasLatex[0][0]
        : `\\begin{pmatrix}${formulasLatex.map(f => f.join("&")).join("\\\\")}\\end{pmatrix}`;
      const latex = cuerpo + (condicionesLatex ? `\\quad\\text{si }${condicionesLatex}` : "");
      const variables = p.tipo === "derivada" ? [p.variable] : p.tipo === "implicita" ? [p.independiente, p.dependiente] : [...p.variables];
      const orden = p.tipo === "derivada" || p.tipo === "implicita" ? p.orden : undefined;
      r.paso(0);
      return { tipo: p.tipo, variables, orden, ecuacion, textos, formulasLatex, originalesLatex, condiciones: cs,
        condicionesLatex, textosCondicionados, latex, dominio: "suficiente-abierto" };
    } catch (e) {
      if (e instanceof ErrorPresentacion) throw new FalloProveedor(e.motivo === "presupuesto" ? "presupuesto" : "no-soportado", "presentación diferencial: " + e.motivo);
      throw e;
    }
  });
}
