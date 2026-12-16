import { type Expresion, type Condicion, hijos, resta, simbolosDe, simbolo, opuesto } from "../nucleo/expresion";
import { leerEntradaSimbolica } from "../io/leer/latex";
import { normalizar } from "../normal/canonica";
import { encerrarExpresionReal } from "../numeros/evaluacionReal";
import { sustituirLibres, ErrorAmbito } from "../transformar/ambitos";
import { verificarIgualdadReal } from "../transformar/calculo/calculo";
import { RecursosExactos, FalloProveedor, type OpcionesExactas } from "../transformar/exactos/recursos";
import { verificarDominioDiferencialGeneral, verificarPrimitivaRealGeneral } from "./verificarDiferencial";
import { plazoSeguridad } from "../ejecucion/plazoSeguridad";

export interface PeticionValorBarrowTexto {
  readonly primitiva: string;
  readonly inferior: string;
  readonly superior: string;
  readonly propuesta: string;
  readonly variable?: string;
  readonly integrando?: string;
}
export type ValorBarrowTexto =
  | { readonly estado: "verificada"; readonly expresion: Expresion; readonly alcance: "identidad-exacta-de-extremos" }
  | { readonly estado: "conservada" | "no-soportado"; readonly motivo: string };

/** Verify F(b)-F(a)=q against the written exact endpoints. With an integrand,
 * independently verify its primitive identity under source/interval-justified
 * open conditions too. Continuity and convergence remain separate obligations;
 * a numerical recognition is merely a proposed q. */
export function verificarValorBarrowTexto(p: PeticionValorBarrowTexto, opciones: OpcionesExactas = {}): ValorBarrowTexto {
  const variable = p.variable ?? "x";
  if (!/^[a-zA-Z]$/.test(variable) || [p.primitiva, p.inferior, p.superior, p.propuesta, p.integrando ?? ""].some(s => s.length > 512))
    return { estado: "no-soportado", motivo: "texto o variable fuera de la comprobación de extremos" };
  try {
    const r = new RecursosExactos({ ...opciones, presupuesto: { ...opciones.presupuesto,
      operaciones: Math.min(opciones.presupuesto?.operaciones ?? 24000, 24000),
      celdas: Math.min(opciones.presupuesto?.celdas ?? 12000, 12000),
      bits: Math.min(opciones.presupuesto?.bits ?? 1024, 1024),
      nodos: Math.min(opciones.presupuesto?.nodos ?? 256, 256),
      profundidad: Math.min(opciones.presupuesto?.profundidad ?? 24, 24),
      milisegundos: Math.min(opciones.presupuesto?.milisegundos ?? plazoSeguridad(24), plazoSeguridad(24)),
    } });
    const leer = (s: string): Expresion => {
      r.paso(); const leida = leerEntradaSimbolica(s, "lmath");
      if (!leida) throw new FalloProveedor("no-soportado", "notación de extremos no admitida");
      const pila = [{ e: leida.expresion, nivel: 1 }]; let n = 0;
      while (pila.length) {
        r.paso(); const { e, nivel } = pila.pop()!;
        if (++n > r.p.nodos || nivel > r.p.profundidad) r.limite("AST de extremos");
        if (!["literal", "simbolo", "constante", "suma", "producto", "potencia", "aplicacion"].includes(e.clase))
          throw new FalloProveedor("no-soportado", "extremos escalares requeridos");
        if (e.clase === "literal") {
          if (e.numero.clase !== "racional") throw new FalloProveedor("no-soportado", "literales exactos requeridos");
          r.entrada(e.numero.valor);
        }
        for (const h of hijos(e)) pila.push({ e: h, nivel: nivel + 1 });
      }
      return leida.expresion;
    };
    const f = leer(p.primitiva), a = leer(p.inferior), b = leer(p.superior), q = leer(p.propuesta);
    if (simbolosDe(f).some(s => s !== variable) || [a, b, q].some(e => simbolosDe(e).length))
      return { estado: "no-soportado", motivo: "parámetros libres en la comprobación de extremos" };
    if (p.integrando !== undefined) {
      const fuente = leer(p.integrando);
      if (simbolosDe(fuente).some(s => s !== variable))
        return { estado: "conservada", motivo: "derivada exacta de la primitiva no admitida" };
      let verificada = verificarPrimitivaRealGeneral(f, fuente, variable, [], { recursos: r });
      if (!verificada) {
        const cotas = [a, b].map(expresion => encerrarExpresionReal({ dominio: "real", expresion, bitsAbsolutos: 8 }, { recursos: r }));
        const positivas = cotas.every(c => c.estado === "calculado" && c.valor.inferior.n >= 0n);
        const negativas = cotas.every(c => c.estado === "calculado" && c.valor.superior.n <= 0n);
        const abierto: Condicion[] = positivas ? [{ tipo: "positivo", expr: simbolo(variable) }]
          : negativas ? [{ tipo: "positivo", expr: opuesto(simbolo(variable)) }] : [];
        verificada = abierto.length > 0 && verificarPrimitivaRealGeneral(f, fuente, variable, abierto, { recursos: r });
      }
      if (!verificada)
        return { estado: "conservada", motivo: "derivada exacta de la primitiva no demostrada" };
    }
    const sustituir = (valor: Expresion): Expresion => {
      r.paso(); const t = sustituirLibres({ tipo: "escalar", expresion: f },
        new Map([[variable, { tipo: "escalar" as const, expresion: valor }]]), { nodos: r.p.nodos, profundidad: r.p.profundidad });
      if (t.tipo !== "escalar") throw new FalloProveedor("no-soportado", "sustitución no escalar");
      return t.expresion;
    };
    const original = resta(sustituir(b), sustituir(a)), contexto = { uso: "presentar" as const, variable, supuestos: [] };
    // This verifier checks original definedness and equality together. Avoid
    // proving the same closed radical endpoint domains three times.
    if(verificarIgualdadReal(original,q,contexto,{recursos:r})){
      r.paso(0);return {estado:"verificada",expresion:q,alcance:"identidad-exacta-de-extremos"};
    }
    // Check every original operand before exact structural folding. In
    // particular a zero coefficient must not erase an undefined endpoint.
    if (!verificarDominioDiferencialGeneral(original, [], { recursos: r }) && !verificarIgualdadReal(original, original, contexto, {recursos:r}))
      return { estado: "conservada", motivo: "dominio original de los extremos no demostrado" };
    const diferencia = normalizar(original);
    const comprobar = (e: Expresion): boolean => verificarIgualdadReal(e, q, contexto, { recursos: r });
    if (comprobar(diferencia)) {
      r.paso(0); return { estado: "verificada", expresion: q, alcance: "identidad-exacta-de-extremos" };
    }
    // A certified singleton can establish an exact rational notable value.
    // Merely enclosing zero, however narrow the enclosure, proves no equality.
    const propuesta = normalizar(q);
    if (propuesta.clase === "literal" && propuesta.numero.clase === "racional") {
      const c = encerrarExpresionReal({ dominio: "real", expresion: diferencia, bitsAbsolutos: 8 }, { recursos: r });
      if (c.estado === "calculado" && r.comparar(c.valor.inferior, propuesta.numero.valor) === 0
          && r.comparar(c.valor.superior, propuesta.numero.valor) === 0) {
        r.paso(0); return { estado: "verificada", expresion: q, alcance: "identidad-exacta-de-extremos" };
      }
    }
    return { estado: "conservada", motivo: "diferencia exacta de extremos no demostrada" };
  } catch (e) {
    if (e instanceof FalloProveedor || e instanceof ErrorAmbito)
      return { estado: "conservada", motivo: e instanceof FalloProveedor ? `${e.estado}: ${e.motivo}` : e.message };
    throw e;
  }
}
