import { assert, describe, igual, test } from "../runner";
import { plazoSeguridad, PLAZO_SEGURIDAD_MINIMO_MS, PLAZO_SEGURIDAD_MAXIMO_MS } from "../../src/CAS/api";
import { simplificarEcuaciones } from "../../src/algebra/simplificar";
import { bloqueALatex } from "../../src/algebra/latex";
import { resolverBloque } from "../../src/math/resolverSistema";

/**
 * Ejecuta `fn` con `performance.now()` reescalado: `factor` ms simulados por cada ms real.
 * Factor 10 equivale a una máquina diez veces más lenta frente a cualquier plazo de reloj.
 */
function conRelojLento<T>(factor: number, fn: () => T): T {
  const original = Object.getOwnPropertyDescriptor(performance, "now");
  // La matriz de reproducibilidad puede precargar ya un reloj escalado (LMATH_RELOJ=k); entonces
  // se compensa para que el total siga siendo `factor`, y no k·factor.
  const previo = Number((globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.LMATH_RELOJ ?? 1);
  const efectivo = previo > 0 ? factor / previo : factor;
  const real = performance.now.bind(performance), t0 = real();
  Object.defineProperty(performance, "now", { value: () => t0 + (real() - t0) * efectivo, configurable: true, writable: true });
  try { return fn(); } finally {
    if (original) Object.defineProperty(performance, "now", original);
    else delete (performance as unknown as Record<string, unknown>).now;
  }
}

const simp = (s: string) => bloqueALatex(simplificarEcuaciones([s]));

describe("CAS: el reloj es un plazo de seguridad, no un presupuesto", () => {
  test("plazoSeguridad escala el nominal y respeta suelo y techo", () => {
    igual(plazoSeguridad(24), PLAZO_SEGURIDAD_MINIMO_MS, "24 ms nominales → suelo");
    igual(plazoSeguridad(50), PLAZO_SEGURIDAD_MINIMO_MS);
    igual(plazoSeguridad(80), 3200);
    igual(plazoSeguridad(250), PLAZO_SEGURIDAD_MAXIMO_MS);
    igual(plazoSeguridad(10000), PLAZO_SEGURIDAD_MAXIMO_MS, "nunca más que el techo");
    igual(plazoSeguridad(0), PLAZO_SEGURIDAD_MINIMO_MS);
    igual(plazoSeguridad(Number.NaN), PLAZO_SEGURIDAD_MINIMO_MS);
  });
  test("una máquina 10× más lenta publica las mismas simplificaciones", () => conRelojLento(10, () => {
    igual(simp("sin(x)^2 + cos(x)^2"), "f(x)=1");
    igual(simp("x/x^2"), "f(x)=\\frac{1}{x}");
    igual(simp("y=\\sin(-30)"), "y=\\sin\\left(-\\frac{\\pi}{6}\\right)");
    igual(simp("x^2/x"), "f(x)=\\frac{x^{2}}{x}", "el agujero en 0 se conserva");
  }));
  test("una máquina 10× más lenta resuelve los mismos sistemas, con la misma exactitud", () => conRelojLento(10, () => {
    const cubica = resolverBloque(["x^3=2", "y=x", "y^3=2"]);
    assert(cubica.tipo === "puntos" && cubica.puntos.length === 1, "un punto");
    if (cubica.tipo === "puntos") {
      assert(!cubica.aproximado && !cubica.parcial, "exacto y completo, no ≈(1.26, 1.26)");
      assert(Math.abs(cubica.puntos[0].x - Math.cbrt(2)) < 1e-12, "x = ∛2");
    }
    const vacio = resolverBloque(["y=e^{x}-1", "y=\\ln{x}+1", "y=x"]);
    assert(vacio.tipo === "puntos" && vacio.puntos.length === 0 && !vacio.parcial && !vacio.aproximado,
      "demostrado sin solución, no «no se encontraron» en un intervalo");
  }));
});
