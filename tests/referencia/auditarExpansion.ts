import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { leerEntradaSimbolica, ejecutarProveedorExacto, verificarProveedorExacto, factorizarRacional, verificarFactorizacionRacional,
  derivarGeneral, integrarRacional, limiteRacional, verificarLimiteRacional, resolverLinealExacto, verificarLinealExacto,
  serieRacional, verificarSerieRacional, desdeRacional, compararA, racionales, CATALOGO, type Expresion, type OpcionesExactas } from "../../src/CAS/api";
import {limiteElemental,verificarLimiteElemental} from "../../src/CAS/api";
import { integrarExpr } from "../../src/solver/integrar";
import { compilarFuncion } from "../../src/algebra/evaluador";

export interface CasoExpansion { readonly id: string; readonly operacion: string; readonly ruta: string; readonly prueba: string; readonly entrada?: string; readonly esperada?: unknown;
  readonly punto?: number | string; readonly intervalo?: number[]; readonly multiplicidad?: number; readonly raices?: number[];
  readonly matriz?: number[][]; readonly independientes?: number[]; readonly centro?: number; readonly orden?: number; readonly inicio?: number; readonly coeficientes?: number[] }
export const corpusExpansion = JSON.parse(readFileSync(resolve(process.cwd(), "tests/referencia/cas-expansion-v1.json"), "utf8")) as { version: number; reglas: Record<string, string>; casos: CasoExpansion[] };
const q = (n: number) => racionales.rac(BigInt(n));
const exigir = (v: unknown, mensaje: string): void => { if (!v) throw new Error(mensaje); };
const leer = (s: string): Expresion => { const e = leerEntradaSimbolica(s, "matematico"); if (!e) throw new Error(s); return e.expresion; };
export function auditarCasoExpansion(c: CasoExpansion, verificar = true, opciones: OpcionesExactas = {}) {
  const inicio = performance.now(), e = c.entrada ? leer(c.entrada) : null;
  let observacion = "calculado", estadisticas: unknown = null;
  switch (c.operacion) {
    case "factorizar": case "raices": {
      const pol = ejecutarProveedorExacto({ operacion: "polinomio", expresion: e!, variable: "x" }, opciones);
      if (pol.estado !== "calculado" || pol.valor.operacion !== "polinomio") throw new Error(c.id);
      const a = pol.valor.polinomio;
      if (c.operacion === "factorizar") {
        const r = factorizarRacional(a, opciones); if (r.estado !== "calculado") throw new Error(c.id + ": " + r.estado); estadisticas = r.estadisticas;
        if (verificar) { exigir(verificarFactorizacionRacional(a, r.valor, opciones), "factorización no verificada");
          exigir(r.valor.factores.length === 2 && r.valor.factores.every(f => f.multiplicidad === c.multiplicidad), "multiplicidades");
          for (const v of c.raices!) exigir(r.valor.factores.some(f => f.factor.length === 2 && racionales.aTexto(f.factor[0]) === String(-v)), "factor esperado"); }
      } else {
        const s = { operacion: "raices" as const, polinomio: a }, r = ejecutarProveedorExacto(s, opciones);
        if (r.estado !== "calculado" || r.valor.operacion !== "raices") throw new Error(c.id); estadisticas = r.estadisticas;
        if (verificar) { exigir(verificarProveedorExacto(s, r.valor, opciones).estado === "demostrada", "raíces no verificadas");
          const esperadas = c.esperada as number[]; exigir(r.valor.raices.length === esperadas.length, "completitud");
          esperadas.forEach((v, i) => exigir(compararA(r.valor.operacion === "raices" ? r.valor.raices[i] : desdeRacional(q(0)), desdeRacional(q(v))) === 0, "raíz exacta")); }
      }
      break;
    }
    case "derivar": {
      const r = derivarGeneral(e!, "x", 1, opciones); if (r.estado !== "calculado") throw new Error(c.id); estadisticas = r.estadisticas;
      if (verificar) {
        const a = ejecutarProveedorExacto({ operacion: "polinomio", expresion: r.valor.derivada, variable: "x" }, opciones), b = ejecutarProveedorExacto({ operacion: "polinomio", expresion: leer(c.esperada as string), variable: "x" }, opciones);
        exigir(a.estado === "calculado" && b.estado === "calculado" && a.valor.operacion === "polinomio" && b.valor.operacion === "polinomio" &&
          a.valor.polinomio.map(racionales.aTexto).join() === b.valor.polinomio.map(racionales.aTexto).join(), "derivada polinómica esperada");
      } break;
    }
    case "integrar": {
      const p = integrarExpr(c.entrada!); exigir(p !== null, c.id);
      if (verificar) { const F = compilarFuncion(p!, "x"), G = compilarFuncion(c.esperada as string, "x"), [a, b] = c.intervalo!;
        const obtenido = Number(F(b)) - Number(F(a)), esperado = Number(G(b)) - Number(G(a));
        exigir(Number.isFinite(obtenido) && Math.abs(obtenido - esperado) < 2e-8 * (1 + Math.abs(esperado)), "integral definida de referencia"); }
      break;
    }
    case "limite": {
      const s = { expresion: e!, variable: "x", punto: typeof c.punto === "number" ? { tipo: "finito" as const, valor: q(c.punto) } : { tipo: "infinito" as const, signo: 1 as const }, direccion: "ambas" as const };
      const r = limiteRacional(s, opciones); if (r.estado !== "calculado") throw new Error(c.id); estadisticas = r.estadisticas;
      if (verificar) { exigir(verificarLimiteRacional(s, r.valor, opciones), "límite no verificado");
        if (c.esperada === "+infinity") exigir(r.valor.tipo === "infinito" && r.valor.signo === 1, "signo");
        else if (c.esperada === "does-not-exist") exigir(r.valor.tipo === "no-existe", "dos lados");
        else { const texto = c.esperada as string, [n, d = "1"] = texto.split("/"); exigir(r.valor.tipo === "finito" && racionales.comparar(r.valor.valor, racionales.rac(BigInt(n), BigInt(d))) === 0, "valor exacto"); }
      } break;
    }
    case "lineal": {
      const a = c.matriz!.map(f => f.map(q)), b = c.independientes!.map(q), r = resolverLinealExacto(a, b, opciones);
      if (r.estado !== "demostrada" || r.tipo !== "unica") throw new Error(c.id); estadisticas = r.estadisticas;
      if (verificar) { exigir(verificarLinealExacto(a, b, r, opciones), "sistema no verificado"); exigir(r.particular.map(racionales.aTexto).join() === (c.esperada as number[]).join(), "solución plantada"); } break;
    }
    case "serie": {
      const s = { expresion: e!, variable: "x", centro: q(c.centro!), orden: c.orden! }, r = serieRacional(s, opciones);
      if (r.estado !== "calculado") throw new Error(c.id); estadisticas = r.estadisticas;
      if (verificar) { exigir(verificarSerieRacional(s, r.valor, opciones), "serie no verificada"); exigir(r.valor.inicio === c.inicio && r.valor.coeficientes.map(racionales.aTexto).join() === c.coeficientes!.join(), "coeficientes geométricos"); } break;
    }
    case "agujero-integral": {
      const r = integrarRacional(e!, "x", opciones); if (r.estado !== "calculado") throw new Error(c.id); estadisticas = r.estadisticas;
      if (verificar) exigir(r.valor.exclusiones.some(p => p.reduce((a, b) => racionales.suma(a, b), racionales.CERO).n === 0n), "agujero en x=1"); break;
    }
    case "frontera-derivada": {
      const r = derivarGeneral(e!, "x", 1, opciones); if (r.estado !== "calculado") throw new Error(c.id); estadisticas = r.estadisticas;
      if (verificar) exigir(r.valor.condiciones.some(h => h.tipo === "noCero" && h.expr.clase === "simbolo" && h.expr.nombre === "x"), "frontera de abs"); break;
    }
    case "gap-integral": observacion = integrarExpr(c.entrada!) === null ? "gap" : "respuesta-disponible-revisar-referencia"; break;
    case "gap-derivada": observacion = derivarGeneral(e!, "x", 1, opciones).estado; break;
    case "limite-elemental": {
      const s={expresion:e!,variable:"x",punto:{tipo:"finito" as const,valor:q(0)},direccion:"ambas" as const},r=limiteElemental(s,opciones);
      if(r.estado!=="calculado")throw new Error(c.id);estadisticas=r.estadisticas;
      if(verificar){exigir(verificarLimiteElemental(s,r.valor,opciones),"límite elemental no verificado");exigir(r.valor.limite.tipo==="finito" && racionales.aTexto(r.valor.limite.valor)===c.esperada,"límite clásico exacto");}break;
    }
    default: throw new Error("Operación de corpus desconocida: " + c.operacion);
  }
  return { id: c.id, operacion: c.operacion, ruta: c.ruta, observacion, milisegundos: performance.now() - inicio, estadisticas };
}
export function inventarioFunciones() {
  return [...CATALOGO.values()].map(f => ({ id: f.id, aridad: f.aridad, evaluacionReal: true, dominioDeclarado: !!f.dominioNatural,
    derivadaRegistrada: !!f.derivada, dominioDerivadaDeclarado: !!f.dominioDerivada, primitivaRegistrada: !!f.primitiva,
    inversaRegistrada: !!f.inversa, rangoRealDeclarado: !!f.rangoReal, valoresExactosRegistrados: !!f.valoresExactos, presentacionLatexDeclarada: !!f.presentacionLatex,
    admisionDerivada: f.derivada ? "condicionada-en-abierto" : "no-registrada", admisionPrimitiva: f.primitiva ? "elemental-local" : "no-registrada" }));
}
