import { CERO, UNO, negado, type Racional } from "../../math/racional";
import type { Polinomio } from "../../math/polinomio";
import { PolinomiosExactos, type FactorExacto } from "../transformar/exactos/polinomios";
import { conRecursos, type ResultadoExacto } from "../transformar/exactos/proveedores";
import type { OpcionesExactas } from "../transformar/exactos/recursos";
import {PolinomiosFinitos,irreducibleFinito} from "./polinomiosFinitos";
import {buscarFactorHenselMonico} from "./hensel";

export interface FactorizacionRacional {
  readonly contenido: Racional;
  readonly factores: readonly FactorExacto[];
  readonly alcance: "irreducible-sobre-racionales";
  readonly metodo: "raices-racionales-y-Kronecker"|"modular-y-Kronecker";
}
const abs = (n: bigint): bigint => n < 0n ? -n : n;
/** Una reducción irreducible que conserva el grado prueba irreducibilidad
 * sobre Q. Un primo malo o una reducción reducible no permiten concluir nada. */
function irreduciblePorReduccion(f:Polinomio,p:PolinomiosExactos):boolean {
  for(const primo of [2,3,5,7,11,13,17,19]) {
    p.r.paso();const mod=BigInt(primo);
    if(f.some(q=>{p.r.paso();return q.d%mod===0n;}))continue;
    const c=new PolinomiosFinitos(primo,p.r);p.r.reservar(f.length);
    const a=f.map(q=>c.reducir(Number(q.n%mod)*c.inverso(Number(q.d%mod))));
    if(a[a.length-1]!==0 && irreducibleFinito(c.normal(a),c))return true;
  }return false;
}
function mcd(a: bigint, b: bigint, p: PolinomiosExactos): bigint {
  while (b) { p.r.paso(); [a, b] = [b, a % b]; } return abs(a);
}
/** Lema de Gauss: la factorización sobre Q se busca en el polinomio primitivo Z[x]. */
function primitivo(a: Polinomio, p: PolinomiosExactos): Polinomio {
  let d = 1n; for (const q of a) d = p.r.multiplicarEnteros(d / mcd(d, q.d, p), q.d);
  const enteros = a.map(q => p.r.multiplicarEnteros(q.n, d / q.d));
  let g = 0n; for (const q of enteros) g = mcd(g, q, p);
  if (enteros[enteros.length - 1] < 0n) g = -g;
  return enteros.map(q => p.r.racional(q / g));
}
function divisores(n: bigint, p: PolinomiosExactos): bigint[] {
  n = abs(n); const valores: bigint[] = [];
  for (let i = 1n; i * i <= n; i++) { p.r.paso(); if (n % i === 0n) { p.r.reservar(1); valores.push(i); if (i * i !== n) { p.r.reservar(1); valores.push(n / i); } } }
  return valores.sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
}
function factorLineal(f: Polinomio, p: PolinomiosExactos): Polinomio | null {
  if (f[0].n === 0n) return [CERO, UNO];
  const a = primitivo(f, p), ns = divisores(a[0].n, p), ds = divisores(a[a.length - 1].n, p);
  const probados = new Set<string>();
  for (const n of ns) for (const d of ds) for (const signo of [1n, -1n]) {
    const q = p.r.racional(n * signo, d), clave = `${q.n}/${q.d}`; if (probados.has(clave)) continue; probados.add(clave);
    if (!p.evaluar(f, q).n) return [negado(q), UNO];
  }
  return null;
}
/** Criterio exhaustivo de Kronecker. Todo factor de grado k en Z[x] toma en
 * k+1 enteros valores que dividen los del polinomio. La interpolación enumera
 * todas esas posibilidades. Solo el agotamiento completo demuestra irreducibilidad;
 * cualquier límite conserva el estado presupuesto y nunca certifica el resto. */
export function buscarFactorRacional(f: Polinomio, p: PolinomiosExactos): Polinomio | null {
  if (f.length <= 2) return null;
  if (irreduciblePorReduccion(f,p)) return null;
  // Monicización entera: si A tiene coeficiente principal a y grado n,
  // G(t)=a^(n-1)*A(t/a) es mónico en Z[t]. Volver por t=a*x
  // preserva exactamente la factorización sobre Q, también si A no es mónico.
  const A=primitivo(f,p),a=A[A.length-1].n,n=A.length-1;
  let escala=1n;const potencias:bigint[]=[1n];p.r.reservar(n);
  for(let i=1;i<n;i++){escala=p.r.multiplicarEnteros(escala,a);potencias.push(escala);}
  p.r.reservar(A.length);const G=A.map((q,i)=>i===n?UNO:p.r.racional(p.r.multiplicarEnteros(q.n,potencias[n-1-i]))),modular=buscarFactorHenselMonico(G,p);
  if(modular) {
    if(!modular.factor)return null;
    let potencia=UNO;p.r.reservar(modular.factor.length);
    return p.monico(modular.factor.map((q,i)=>{const v=p.r.producto(q,potencia);if(i<modular.factor!.length-1)potencia=p.r.producto(potencia,p.r.racional(a));return v;}));
  }
  const lineal = factorLineal(f, p); if (lineal) return lineal;
  if (f.length <= 4) return null; // grados 2 y 3 reducibles tienen raíz racional.
  const F = primitivo(f, p), puntos: Racional[] = [], valores: bigint[][] = [];
  const maxGrado = Math.floor((f.length - 1) / 2);
  for (let j = 0; puntos.length <= maxGrado; j++) {
    p.r.paso(); const x = p.r.racional(BigInt(j % 2 ? (j + 1) / 2 : -j / 2)), y = p.evaluar(F, x);
    if (!y.n) continue; puntos.push(x); valores.push(divisores(y.n, p));
  }
  for (let k = 2; k <= maxGrado; k++) {
    const xs = puntos.slice(0, k + 1), bases = xs.map((x, i) => {
      let a: Polinomio = [UNO], denominador = UNO;
      for (let j = 0; j < xs.length; j++) if (i !== j) { a = p.producto(a, [negado(xs[j]), UNO]); denominador = p.r.producto(denominador, p.r.suma(x, negado(xs[j]))); }
      return p.escalar(a, p.r.cociente(UNO, denominador));
    });
    const ys: Racional[] = [];
    function recorrer(i: number): Polinomio | null {
      p.r.paso();
      if (i <= k) {
        for (const v of valores[i]) for (const signo of i === 0 ? [1n] : [1n, -1n]) { ys[i] = p.r.racional(v * signo); const hallado = recorrer(i + 1); if (hallado) return hallado; }
        return null;
      }
      let candidato: Polinomio = [];
      for (let j = 0; j <= k; j++) candidato = p.suma(candidato, p.escalar(bases[j], ys[j]));
      if (candidato.length < 2 || candidato.length >= f.length || candidato.some(q => q.d !== 1n)) return null;
      candidato = p.monico(candidato);
      return !p.dividir(f, candidato).resto.length ? candidato : null;
    }
    const hallado = recorrer(0); if (hallado) return hallado;
  }
  return null;
}
export function descomponerRacional(a: Polinomio, p: PolinomiosExactos): FactorizacionRacional {
  const libre = p.factorizar(a), factores: FactorExacto[] = [];
  function dividir(f: Polinomio, multiplicidad: number): void {
    p.r.paso(); const divisor = buscarFactorRacional(f, p);
    if (!divisor) { p.r.reservar(1); factores.push({ factor: f, multiplicidad }); return; }
    dividir(divisor, multiplicidad); dividir(p.exacta(f, divisor), multiplicidad);
  }
  for (const f of libre.factores) dividir(f.factor, f.multiplicidad);
  return { contenido: libre.contenido, factores, alcance: "irreducible-sobre-racionales", metodo: "modular-y-Kronecker" };
}
export function factorizarRacional(polinomio: Polinomio, opciones: OpcionesExactas = {}): ResultadoExacto<FactorizacionRacional> {
  return conRecursos(opciones, p => descomponerRacional(p.entrada(polinomio), p));
}
/** Verifica contenido, multiplicidades, reconstrucción, coprimalidad e
 * irreducibilidad de cada factor. No acepta una etiqueta de alcance como prueba. */
export function verificarFactorizacionRacional(original: Polinomio, resultado: FactorizacionRacional, opciones: OpcionesExactas = {}): boolean {
  const r = conRecursos(opciones, p => {
    const a = p.entrada(original); if (!a.length || resultado.alcance !== "irreducible-sobre-racionales") return false;
    let reconstruido: Polinomio = [p.r.entrada(resultado.contenido)];
    if (resultado.factores.length > a.length - 1) return false;
    for (let i = 0; i < resultado.factores.length; i++) {
      const f = resultado.factores[i], q = p.entrada(f.factor);
      if (q.length < 2 || !Number.isSafeInteger(f.multiplicidad) || f.multiplicidad < 1 || f.multiplicidad > a.length - 1 ||
          !p.iguales(q, p.monico(q)) || buscarFactorRacional(q, p)) return false;
      for (let j = 0; j < i; j++) if (p.mcd(q, resultado.factores[j].factor).length !== 1) return false;
      reconstruido = p.producto(reconstruido, p.potencia(q, f.multiplicidad));
    }
    return p.iguales(a, reconstruido);
  });
  return r.estado === "calculado" && r.valor;
}
