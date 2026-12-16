import { describe, test, assert, igual } from "../runner";
import { antidiferenciaPolinomica, verificarAntidiferenciaPolinomica, sumarPolinomioExacto, verificarSumaPolinomica,
  resolverRecurrenciaRacional, verificarRecurrenciaRacional, terminoRecurrenciaRacional, verificarTerminoRecurrencia,
  leerEntradaSimbolica, racionales, type PeticionRecurrenciaRacional, type ResultadoExacto } from "../../src/CAS/api";
const q = (n: number | bigint, d: number | bigint = 1) => racionales.rac(BigInt(n), BigInt(d));
const leer = (s: string) => { const e = leerEntradaSimbolica(s, "matematico"); if (!e) throw new Error(s); return e.expresion; };
const valor = <T>(r: ResultadoExacto<T>): T => { if (r.estado !== "calculado") throw new Error(r.motivo); return r.valor; };
const fijo = { reloj: () => 0 };
describe("Sumas discretas exactas y telescopado", () => {
  test("Faulhaber: cuadrados, cubos y extremos enormes sin enumeración", () => {
    const N = 10n ** 30n;
    for (const grado of [1, 2, 3]) {
      const s = { expresion: leer(`x^${grado}`), variable: "x", inferior: 1n, superior: N }, v = valor(sumarPolinomioExacto(s, fijo));
      const esperado = grado === 1 ? N*(N+1n)/2n : grado === 2 ? N*(N+1n)*(2n*N+1n)/6n : (N*(N+1n)/2n)**2n;
      igual(v.valor.n, esperado); igual(v.valor.d, 1n); assert(verificarSumaPolinomica(s, v, fijo), "telescopado");
    }
  });
  test("diferencias finitas coinciden con la suma directa en 40 familias", () => {
    for (let k = 0; k < 40; k++) {
      const s = { expresion: leer(`${k+1}*x^${1+k%8}/3-${k%7}*x+1/5`), variable: "x", inferior: -5n, superior: BigInt(k%9) };
      let esperado = q(0); for (let n = s.inferior; n <= s.superior; n++) esperado = racionales.suma(esperado,
        racionales.suma(q(BigInt(k+1)*n**BigInt(1+k%8), 3), racionales.suma(q(-BigInt(k%7)*n), q(1,5))));
      const v = valor(sumarPolinomioExacto(s, fijo)); igual(racionales.aTexto(v.valor), racionales.aTexto(esperado));
      assert(verificarSumaPolinomica(s, v, fijo), "identidad independiente");
    }
  });
  test("intervalos negativos, vacíos, puntuales y sumando cero", () => {
    for (const [texto, a, b, esperado] of [["x", -4, -2, "-9"], ["x^2", 3, 2, "0"], ["x/2", -3, -3, "-3/2"], ["0", -5, 8, "0"]] as const) {
      const s = { expresion: leer(texto), variable: "x", inferior: BigInt(a), superior: BigInt(b) }, v = valor(sumarPolinomioExacto(s));
      igual(racionales.aTexto(v.valor), esperado); assert(verificarSumaPolinomica(s, v), texto);
    }
  });
  test("un certificado alterado no demuestra la suma", () => {
    const e = leer("x^4-2*x"), a = valor(antidiferenciaPolinomica(e, "x")), s = { expresion: e, variable: "x", inferior: 0n, superior: 9n }, v = valor(sumarPolinomioExacto(s));
    assert(verificarAntidiferenciaPolinomica(e, "x", a), "antidiferencia");
    assert(!verificarAntidiferenciaPolinomica(e, "x", { ...a, polinomio: [q(1), ...a.polinomio.slice(1)] }), "normalización F(0)");
    assert(!verificarSumaPolinomica(s, { ...v, valor: q(1) }), "valor falsificado");
    assert(!verificarSumaPolinomica(s, { ...v, antidiferencia: { ...a, polinomio: [q(0), q(1)] } }), "diferencia falsa");
    assert(!verificarSumaPolinomica(s, { ...v, vacia: true }), "intervalo");
  });
  test("no se borran agujeros ni se convierten términos no polinómicos", () => {
    for (const s of ["(x^2-1)/(x-1)", "0/x", "x^0", "sin(x)", "1/x", "a*x"]) igual(antidiferenciaPolinomica(leer(s), "x").estado, "no-soportado", s);
    const e = leer("x^5"); igual(antidiferenciaPolinomica(e, "x", { cancelado: () => true }).estado, "cancelado");
    igual(antidiferenciaPolinomica(e, "x", { presupuesto: { operaciones: 5 } }).estado, "presupuesto");
    igual(antidiferenciaPolinomica(leer("x^32"), "x").estado, "presupuesto", "el grado de salida consume presupuesto");
  });
});
describe("Recurrencias lineales racionales y términos exactos", () => {
  const fib: PeticionRecurrenciaRacional = { coeficientes: [q(1), q(1)], iniciales: [q(0), q(1)] };
  test("Fibonacci conserva su función generatriz y obtiene F_1000", () => {
    const r = valor(resolverRecurrenciaRacional(fib)); igual(r.numerador.map(racionales.aTexto).join(), "0,1"); igual(r.denominador.map(racionales.aTexto).join(), "1,-1,-1");
    assert(verificarRecurrenciaRacional(fib, r), "serie formal completa");
    let a = 0n, b = 1n; for (let k = 0; k < 1000; k++) [a,b] = [b,a+b];
    const v = valor(terminoRecurrenciaRacional(fib, 1000n, fijo)); igual(v.valor.n, a); igual(v.valor.d, 1n);
    assert(verificarTerminoRecurrencia(fib, 1000n, v, fijo), "Bostan–Mori separado");
  });
  test("raíces repetidas, fracciones y coeficientes nulos", () => {
    for (const s of [
      { coeficientes: [q(2),q(-1)], iniciales: [q(1),q(2)] },
      { coeficientes: [q(1,2)], iniciales: [q(3,7)] },
      { coeficientes: [q(0),q(0),q(0)], iniciales: [q(2),q(-1),q(5)] },
      { coeficientes: [q(-1)], iniciales: [q(2)] },
    ]) {
      const solucion = valor(resolverRecurrenciaRacional(s, fijo)); assert(verificarRecurrenciaRacional(s, solucion, fijo), "reducción válida");
      const secuencia = [...s.iniciales]; for (let n = secuencia.length; n < 65; n++) secuencia.push(s.coeficientes.reduce((suma,c,j) => racionales.suma(suma, racionales.producto(c,secuencia[n-j-1])), q(0)));
      for (const n of [0,1,2,3,8,32,64]) { const v = valor(terminoRecurrenciaRacional(s, BigInt(n), fijo)); igual(racionales.aTexto(v.valor), racionales.aTexto(secuencia[n])); assert(verificarTerminoRecurrencia(s,BigInt(n),v,fijo), "coeficiente independiente"); }
    }
  });
  test("50 recurrencias plantadas se comparan con iteración directa", () => {
    for (let k = 1; k <= 50; k++) {
      const orden = 1+k%5, s = { coeficientes: Array.from({length:orden}, (_,j) => q((k+j*3)%5-2)), iniciales: Array.from({length:orden}, (_,j) => q((k*7+j)%11-5)) };
      const secuencia = [...s.iniciales]; for (let n = orden; n <= 40; n++) secuencia.push(s.coeficientes.reduce((suma,c,j) => racionales.suma(suma,racionales.producto(c,secuencia[n-j-1])),q(0)));
      const v = valor(terminoRecurrenciaRacional(s,40n,fijo)); igual(racionales.aTexto(v.valor),racionales.aTexto(secuencia[40])); assert(verificarTerminoRecurrencia(s,40n,v,fijo), "50 referencias");
    }
  });
  test("periodicidad con un índice de cien bits y cancelación de factores", () => {
    const s = { coeficientes: [q(0),q(1)], iniciales: [q(3),q(-2)] }, n = (1n<<100n)+1n, v = valor(terminoRecurrenciaRacional(s,n,fijo));
    igual(v.valor.n,-2n); assert(verificarTerminoRecurrencia(s,n,v,fijo), "índice grande logarítmico");
    const constante = { coeficientes: [q(2),q(-1)], iniciales: [q(7),q(7)] }, r = valor(resolverRecurrenciaRacional(constante));
    igual(r.denominador.map(racionales.aTexto).join(),"1,-1"); assert(verificarRecurrenciaRacional(constante,r), "cancelación exacta");
  });
  test("datos iniciales y recurrencia global rechazan funciones falsas", () => {
    const r = valor(resolverRecurrenciaRacional(fib)), v = valor(terminoRecurrenciaRacional(fib,100n));
    assert(!verificarRecurrenciaRacional(fib,{...r,numerador:[q(0),q(1),q(1)]}),"cola alterada");
    assert(!verificarRecurrenciaRacional(fib,{...r,denominador:[q(1),q(-2),q(-1)]}),"coeficientes");
    assert(!verificarRecurrenciaRacional(fib,{...r,numerador:r.numerador.map(c=>racionales.producto(c,q(2))),denominador:r.denominador.map(c=>racionales.producto(c,q(2)))}),"D(0)=1");
    assert(!verificarTerminoRecurrencia(fib,100n,{...v,valor:q(2)}),"término falso");
    assert(!verificarTerminoRecurrencia(fib,99n,v),"índice falso");
  });
  test("recursos y entradas inválidas no producen valores parciales", () => {
    igual(resolverRecurrenciaRacional({coeficientes:[],iniciales:[]}).estado,"entrada-invalida");
    igual(resolverRecurrenciaRacional({...fib,iniciales:[q(1)]}).estado,"entrada-invalida");
    igual(terminoRecurrenciaRacional(fib,-1n).estado,"entrada-invalida");
    igual(terminoRecurrenciaRacional(fib,1n<<128n).estado,"no-soportado");
    igual(terminoRecurrenciaRacional(fib,10000n,fijo).estado,"presupuesto","crecimiento de bigint");
    igual(terminoRecurrenciaRacional(fib,100n,{cancelado:()=>true}).estado,"cancelado");
    igual(resolverRecurrenciaRacional(fib,{presupuesto:{operaciones:0}}).estado,"presupuesto");
  });
});
