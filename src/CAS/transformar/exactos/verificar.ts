import { type Polinomio } from "../../../math/polinomio";
import { CERO, negado } from "../../../math/racional";
import { type Algebraico } from "../../numeros/algebraico";
import { type PolinomiosExactos } from "./polinomios";
import { type OpcionesExactas, type EstadisticasExactas, FalloProveedor } from "./recursos";
import {
  type PeticionExacta, type ValorExacto, conRecursos, extraerFraccion, leerFactores,
  reconstruirFactores, factoresCoprimos, polinomioRadical,
} from "./proveedores";

export type ValidacionExacta =
  | { readonly estado: "demostrada" | "rechazada"; readonly estadisticas: Readonly<EstadisticasExactas> }
  | { readonly estado: "inconclusa"; readonly motivo: string; readonly estadisticas: Readonly<EstadisticasExactas> };

function mismasExclusiones(a: readonly Polinomio[], b: readonly Polinomio[], p: PolinomiosExactos): boolean {
  if (a.length !== b.length) return false;
  p.r.reservar(b.length);
  return a.every((v, i) => p.iguales(v, p.entrada(b[i])));
}
function validarRaiz(a: Algebraico, f: Polinomio, p: PolinomiosExactos): Algebraico | null {
  const q = p.entrada(a.polinomio), izq = p.r.entrada(a.a), der = p.r.entrada(a.b);
  if (q.length < 2 || p.r.comparar(izq, der) >= 0 || p.mcd(q, p.derivada(q)).length !== 1) return null;
  const cadena = p.sturm(q), g = p.mcd(f, q), comun = p.sturm(g);
  if (p.variaciones(cadena, izq) - p.variaciones(cadena, der) !== 1 ||
      p.variaciones(comun, izq) - p.variaciones(comun, der) !== 1) return null;
  return { polinomio: q, a: izq, b: der };
}

/** Comprueba identidades y condiciones; no repite la factorización, Euclides
 * extendido, descomposición o aislamiento que eligieron el resultado. Sturm y
 * aritmética exacta son la base de confianza compartida. */
function comprobar(s: PeticionExacta, v: ValorExacto, p: PolinomiosExactos): boolean {
  if (s.operacion !== v.operacion) return false;
  switch (s.operacion) {
    case "polinomio": case "fraccion": {
      const f = extraerFraccion(s.expresion, s.variable, p);
      if (v.operacion === "polinomio") return v.variable === s.variable && f.denominador.length === 1 &&
        f.exclusiones.every(a => a.length === 1) && p.iguales(f.numerador, p.entrada(v.polinomio));
      if (v.operacion !== "fraccion" || v.fraccion.variable !== s.variable) return false;
      const a = v.fraccion;
      // La forma reducida es parte del contrato; la lista de exclusiones conserva
      // el dominio de los subárboles incluso cuando n=0 o se canceló un inverso.
      return p.iguales(f.numerador, p.entrada(a.numerador)) && p.iguales(f.denominador, p.entrada(a.denominador)) &&
        mismasExclusiones(f.exclusiones, a.exclusiones, p);
    }
    case "dividir": {
      if (v.operacion !== "dividir") return false;
      const a = p.entrada(s.a), b = p.entrada(s.b), c = p.entrada(v.cociente), r = p.entrada(v.resto);
      return b.length > 0 && r.length < b.length && p.iguales(a, p.suma(p.producto(b, c), r));
    }
    case "mcd": {
      if (v.operacion !== "mcd") return false;
      const a = p.entrada(s.a), b = p.entrada(s.b), g = p.entrada(v.mcd), x = p.entrada(v.s), y = p.entrada(v.t);
      if (!g.length) return !a.length && !b.length;
      return p.iguales(g, p.monico(g)) && !p.dividir(a, g).resto.length && !p.dividir(b, g).resto.length &&
        p.iguales(g, p.suma(p.producto(a, x), p.producto(b, y)));
    }
    case "factorizar": {
      if (v.operacion !== "factorizar" || v.alcance !== "libre-de-cuadrados") return false;
      const f = p.entrada(s.polinomio), k = p.r.entrada(v.contenido), fs = leerFactores(v.factores, p);
      return f.length > 0 && k.n !== 0n && factoresCoprimos(fs, p) &&
        p.iguales(f, p.escalar(reconstruirFactores(fs, p), k));
    }
    case "parciales": {
      if (v.operacion !== "parciales") return false;
      const n = p.entrada(s.numerador), d = p.entrada(s.denominador);
      if (!d.length || !mismasExclusiones([p.monico(d)], v.exclusiones, p)) return false;
      if (s.factores !== undefined) {
        const fs = leerFactores(s.factores, p);
        if (!factoresCoprimos(fs, p) || !p.iguales(reconstruirFactores(fs, p), p.monico(d))) return false;
      }
      if (v.terminos.length > p.r.p.grado) p.r.limite("términos");
      let reconstruido = p.producto(p.entrada(v.polinomio), d);
      for (const t of v.terminos) {
        const f = leerFactores([{ factor: t.factor, multiplicidad: t.potencia }], p)[0];
        const numerador = p.entrada(t.numerador), divisor = p.potencia(f.factor, f.multiplicidad);
        if (numerador.length >= f.factor.length || p.mcd(f.factor, p.derivada(f.factor)).length !== 1) return false;
        const div = p.dividir(d, divisor);
        if (div.resto.length) return false; // no introducir polos ajenos al denominador
        reconstruido = p.suma(reconstruido, p.producto(numerador, div.cociente));
      }
      return p.iguales(n, reconstruido);
    }
    case "raices": {
      if (v.operacion !== "raices") return false;
      const f = p.entrada(s.polinomio);
      if (!f.length) return false;
      if (v.raices.length > p.r.p.grado) p.r.limite("raíces");
      if (f.length === 1) return v.raices.length === 0;
      const libre = p.libre(f), cadena = p.sturm(libre), c = p.cota(libre);
      if (p.variaciones(cadena, negado(c)) - p.variaciones(cadena, c) !== v.raices.length) return false;
      let previa: Algebraico | undefined;
      for (const a of v.raices) {
        const raiz = validarRaiz(a, libre, p);
        if (!raiz || (previa && p.r.comparar(previa.b, raiz.a) > 0)) return false;
        previa = raiz;
      }
      return true;
    }
    case "radical": {
      if (v.operacion !== "radical") return false;
      const f = polinomioRadical(s.radicando, s.indice, p), raiz = validarRaiz(v.raiz, p.libre(f), p);
      if (!raiz) return false;
      if (s.indice % 2 || s.radicando.n === 0n) return true;
      if (p.r.comparar(raiz.b, CERO) <= 0) return false;
      if (p.r.comparar(raiz.a, CERO) >= 0) return true;
      // Contar la raíz del candidato, no otra raíz positiva del radicando
      // que pudiera compartir su intervalo pero no su polinomio definidor.
      const cadena = p.sturm(raiz.polinomio);
      return p.variaciones(cadena, CERO) - p.variaciones(cadena, raiz.b) === 1;
    }
  }
}

export function verificarProveedorExacto(s: PeticionExacta, v: ValorExacto, opciones: OpcionesExactas = {}): ValidacionExacta {
  const r = conRecursos(opciones, p => {
    try { return comprobar(s, v, p); }
    catch (e) {
      if (e instanceof FalloProveedor && (e.estado === "entrada-invalida" || e.estado === "no-soportado")) return false;
      throw e;
    }
  });
  return r.estado === "calculado" ? { estado: r.valor ? "demostrada" : "rechazada", estadisticas: r.estadisticas }
    : { estado: "inconclusa", motivo: `${r.estado}: ${r.motivo}`, estadisticas: r.estadisticas };
}
