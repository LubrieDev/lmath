// Precarga (`node --require`): simula la velocidad de la máquina reescalando performance.now().
//   LMATH_RELOJ=0   reloj congelado: una máquina infinitamente rápida, ningún plazo vence
//   LMATH_RELOJ=1   reloj real (sin cambios)
//   LMATH_RELOJ=10  cada ms real cuenta como 10: una máquina diez veces más lenta
// Solo cambia performance.now(); los temporizadores reales (setTimeout) no se tocan.
// La usa tools/reproducibilidadReloj.cjs; no forma parte del plugin.
'use strict';
const K = Number(process.env.LMATH_RELOJ ?? '1');
if (Number.isFinite(K) && K >= 0 && K !== 1) {
  const real = performance.now.bind(performance);
  const t0 = real();
  const now = K === 0 ? () => t0 : () => t0 + (real() - t0) * K;
  Object.defineProperty(performance, 'now', { value: now, configurable: true, writable: true });
}
