import { type Expresion, type Condicion, aplicacion, entero, racional, suma, producto, potencia, cociente, resta, opuesto, constante } from "../nucleo/expresion";
import type { FichaFuncion, Inversa, IntervaloFuncionReal } from "./ficha";
import { normalizar } from "../normal/canonica";
const f = (nombre: string, u: Expresion): Expresion => aplicacion(nombre, [u]);
const sq = (u: Expresion): Expresion => potencia(u, entero(2));
const unoMas = (u: Expresion): Expresion => suma([entero(1), sq(u)]);
const unoMenos = (u: Expresion): Expresion => resta(entero(1), sq(u));
const ln = (u: Expresion): Expresion => aplicacion("log", [u, constante("e")]);
const lnAbs = (u: Expresion): Expresion => ln(f("abs", u));
const medio = (u: Expresion): Expresion => cociente(u, entero(2));
const noCero = (expr: Expresion): Condicion => ({ tipo: "noCero", expr });
const positivo = (expr: Expresion): Condicion => ({ tipo: "positivo", expr });

const derivadas: Readonly<Record<string, (u: Expresion) => Expresion>> = {
  sin: u => f("cos", u), cos: u => opuesto(f("sin", u)), tan: u => sq(f("sec", u)), cot: u => opuesto(sq(f("csc", u))),
  sec: u => producto([f("sec", u), f("tan", u)]), csc: u => opuesto(producto([f("csc", u), f("cot", u)])),
  asin: u => cociente(entero(1), f("sqrt", unoMenos(u))), acos: u => cociente(entero(-1), f("sqrt", unoMenos(u))),
  atan: u => cociente(entero(1), unoMas(u)), acot: u => cociente(entero(-1), unoMas(u)),
  asec: u => cociente(entero(1), producto([f("abs", u), f("sqrt", resta(sq(u), entero(1)))])),
  acsc: u => cociente(entero(-1), producto([f("abs", u), f("sqrt", resta(sq(u), entero(1)))])),
  sinh: u => f("cosh", u), cosh: u => f("sinh", u), tanh: u => sq(f("sech", u)),
  sech: u => opuesto(producto([f("sech", u), f("tanh", u)])), csch: u => opuesto(producto([f("csch", u), f("coth", u)])), coth: u => opuesto(sq(f("csch", u))),
  asinh: u => cociente(entero(1), f("sqrt", unoMas(u))), acosh: u => cociente(entero(1), f("sqrt", resta(sq(u), entero(1)))),
  atanh: u => cociente(entero(1), unoMenos(u)), exp: u => f("exp", u), expm1: u => f("exp", u),
  acoth:u=>cociente(entero(1),unoMenos(u)),
  asech:u=>cociente(entero(-1),producto([u,f("sqrt",unoMenos(u))])),
  acsch:u=>cociente(entero(-1),producto([f("abs",u),f("sqrt",unoMas(u))])),
  sqrt: u => cociente(entero(1), producto([entero(2), f("sqrt", u)])), cbrt: u => cociente(entero(1), producto([entero(3), sq(f("cbrt", u))])),
  abs: u => f("sign", u), sign: () => entero(0), floor: () => entero(0), ceil: () => entero(0), round: () => entero(0), fix: () => entero(0),
};
const primitivas: Readonly<Record<string, (u: Expresion) => Expresion>> = {
  sin: u => opuesto(f("cos", u)), cos: u => f("sin", u), exp: u => f("exp", u), expm1: u => resta(f("exp", u), u),
  tan: u => opuesto(lnAbs(f("cos", u))), cot: u => lnAbs(f("sin", u)),
  sec: u => lnAbs(suma([f("sec", u), f("tan", u)])), csc: u => opuesto(lnAbs(suma([f("csc", u), f("cot", u)]))),
  sinh: u => f("cosh", u), cosh: u => f("sinh", u), tanh: u => ln(f("cosh", u)),
  sech: u => f("atan", f("sinh", u)), csch: u => lnAbs(f("tanh", medio(u))), coth: u => lnAbs(f("sinh", u)),
  asin: u => suma([producto([u, f("asin", u)]), f("sqrt", unoMenos(u))]),
  acos: u => resta(producto([u, f("acos", u)]), f("sqrt", unoMenos(u))),
  atan: u => resta(producto([u, f("atan", u)]), medio(ln(unoMas(u)))),
  acot: u => suma([producto([u, f("acot", u)]), medio(ln(unoMas(u)))]),
  asinh: u => resta(producto([u, f("asinh", u)]), f("sqrt", unoMas(u))),
  acosh: u => resta(producto([u, f("acosh", u)]), f("sqrt", resta(sq(u), entero(1)))),
  atanh: u => suma([producto([u, f("atanh", u)]), medio(lnAbs(unoMenos(u)))]),
  acoth:u=>suma([producto([u,f("acoth",u)]),medio(lnAbs(unoMenos(u)))]),
  asech:u=>suma([producto([u,f("asech",u)]),f("asin",u)]),
  acsch:u=>suma([producto([u,f("acsch",u)]),f("asinh",f("abs",u))]),
  sqrt: u => producto([racional({ n: 2n, d: 3n }), potencia(u, racional({ n: 3n, d: 2n }))]),
  cbrt: u => producto([racional({ n: 3n, d: 4n }), u, f("cbrt", u)]), abs: u => medio(producto([u, f("abs", u)])), sign: u => f("abs", u),
};
const inversas: Readonly<Record<string, Inversa>> = {
  sin: { funcion: "asin", ramas: 2, periodo: producto([entero(2), constante("pi")]) },
  cos: { funcion: "acos", ramas: 2, periodo: producto([entero(2), constante("pi")]) },
  tan: { funcion: "atan", ramas: 1, periodo: constante("pi") }, cot: { funcion: "acot", ramas: 1, periodo: constante("pi") },
  sec: { funcion: "asec", ramas: 2, periodo: producto([entero(2), constante("pi")]) }, csc: { funcion: "acsc", ramas: 2, periodo: producto([entero(2), constante("pi")]) },
  sinh: { funcion: "asinh", ramas: 1 }, cosh: { funcion: "acosh", ramas: 2 }, tanh: { funcion: "atanh", ramas: 1 },
  asin:{funcion:"sin",ramas:1},acos:{funcion:"cos",ramas:1},atan:{funcion:"tan",ramas:1},acot:{funcion:"cot",ramas:1},
  asec:{funcion:"sec",ramas:1},acsc:{funcion:"csc",ramas:1},asinh:{funcion:"sinh",ramas:1},acosh:{funcion:"cosh",ramas:1},atanh:{funcion:"tanh",ramas:1},
  sech:{funcion:"asech",ramas:2},csch:{funcion:"acsch",ramas:1},coth:{funcion:"acoth",ramas:1},
  asech:{funcion:"sech",ramas:1},acsch:{funcion:"csch",ramas:1},acoth:{funcion:"coth",ramas:1},
};
const intervalo=(a?:Expresion,b?:Expresion,ca=true,cb=true):IntervaloFuncionReal=>({
  ...(a?{inferior:{valor:a,cerrado:ca}}:{}),...(b?{superior:{valor:b,cerrado:cb}}:{}),
});
const pi=constante("pi"),mitadPi=medio(pi);
const rangos:Readonly<Record<string,readonly IntervaloFuncionReal[]>>={
  sin:[intervalo(entero(-1),entero(1))],cos:[intervalo(entero(-1),entero(1))],
  tan:[intervalo()],cot:[intervalo()],sec:[intervalo(undefined,entero(-1)),intervalo(entero(1))],csc:[intervalo(undefined,entero(-1)),intervalo(entero(1))],
  asin:[intervalo(opuesto(mitadPi),mitadPi)],acos:[intervalo(entero(0),pi)],atan:[intervalo(opuesto(mitadPi),mitadPi,false,false)],acot:[intervalo(entero(0),pi,false,false)],
  asec:[intervalo(entero(0),mitadPi,true,false),intervalo(mitadPi,pi,false,true)],acsc:[intervalo(opuesto(mitadPi),entero(0),true,false),intervalo(entero(0),mitadPi,false,true)],
  sinh:[intervalo()],cosh:[intervalo(entero(1))],tanh:[intervalo(entero(-1),entero(1),false,false)],
  asinh:[intervalo()],acosh:[intervalo(entero(0))],atanh:[intervalo()],
  sech:[intervalo(entero(0),entero(1),false,true)],
  csch:[intervalo(undefined,entero(0),false,false),intervalo(entero(0),undefined,false,false)],
  coth:[intervalo(undefined,entero(-1),false,false),intervalo(entero(1),undefined,false,false)],
  asech:[intervalo(entero(0))],
  acsch:[intervalo(undefined,entero(0),false,false),intervalo(entero(0),undefined,false,false)],
  acoth:[intervalo(undefined,entero(0),false,false),intervalo(entero(0),undefined,false,false)],
};
const valoresCero: Readonly<Record<string, number>> = { sin: 0, cos: 1, tan: 0, sec: 1, asin: 0, acos: 0, atan: 0,
  sinh: 0, cosh: 1, tanh: 0, sech: 1, asinh: 0, atanh: 0, exp: 1, expm1: 0, sqrt: 0, cbrt: 0, abs: 0, sign: 0, floor: 0, ceil: 0, round: 0, fix: 0 };
/** Condiciones suficientes de un abierto regular; no afirman que sean necesarias. */
function dominioDerivada(id: string, args: readonly Expresion[]): readonly Condicion[] {
  const u = args[0];
  if (["asin", "acos", "atanh"].includes(id)) return [positivo(unoMenos(u))];
  if (["asec", "acsc", "acosh"].includes(id)) return [positivo(resta(sq(u), entero(1)))];
  if(id==="acoth")return [positivo(resta(sq(u),entero(1)))];
  if(id==="asech")return [positivo(u),positivo(unoMenos(u))];
  if(id==="acsch")return [noCero(u)];
  if (id === "sqrt") return [positivo(u)];
  if (["cbrt", "abs", "sign", "csch", "coth"].includes(id)) return [noCero(u)];
  if (["tan", "sec"].includes(id)) return [noCero(f("cos", u))];
  if (["cot", "csc"].includes(id)) return [noCero(f("sin", u))];
  if (["floor", "ceil", "fix"].includes(id)) return [noCero(f("sin", producto([constante("pi"), u])))];
  if (id === "round") return [noCero(f("cos", producto([constante("pi"), u])))];
  if (id === "atan2") return [noCero(u)]; // evita el corte y, conservadoramente, ambos semiejes.
  if (id === "hypot") return [noCero(aplicacion("hypot", args))];
  if (id === "potenciaReal" || id === "nthRoot") {
    const k = normalizar(args[1]);
    if (k.clase === "literal" && k.numero.clase === "racional" && k.numero.valor.d === 1n) {
      if (id === "potenciaReal") return k.numero.valor.n <= 0n ? [noCero(u)] : [];
      if (k.numero.valor.n % 2n !== 0n) return [noCero(u), noCero(args[1])];
    }
    return [positivo(u), ...(id === "nthRoot" ? [noCero(args[1])] : [])];
  }
  return [];
}
export function metadatosSimbolicos(id: string): Partial<FichaFuncion> {
  const derivada = derivadas[id]; const primitiva = primitivas[id];
  const campos: Partial<FichaFuncion> = {
    presentacionLatex: ["sin","cos","tan","cot","sec","csc","sinh","cosh","tanh","coth","exp"].includes(id)
      ? { tipo: "comando", nombre: id } : ["asin","acos","atan"].includes(id)
      ? { tipo: "comando", nombre: {asin:"arcsin",acos:"arccos",atan:"arctan"}[id]! }
      : { tipo: "operador", nombre: id },
    ...(derivada ? { derivada: (a, i) => i === 0 ? derivada(a[0]) : entero(0), dominioDerivada: a => dominioDerivada(id, a) } : {}),
    ...(primitiva ? { primitiva: a => primitiva(a[0]) } : {}),
    ...(inversas[id] ? { inversa: inversas[id] } : {}),
    ...(rangos[id]?{rangoReal:rangos[id]}:{}),
    ...(id in valoresCero ? { valoresExactos: new Map([["0", id === "acos" ? medio(constante("pi")) : entero(valoresCero[id])]]) } : {}),
  };
  if(id==="asech")return {...campos,valoresExactos:new Map([["1",entero(0)]])};
  if (id === "log") return { ...campos,
    derivada: (a, i) => i === 0 ? (a[1].clase === "constante" && a[1].nombre === "e" ? cociente(entero(1), a[0]) : cociente(entero(1), producto([a[0], ln(a[1])]))) : opuesto(cociente(ln(a[0]), producto([a[1], sq(ln(a[1]))]))),
    dominioDerivada: a => [positivo(a[0]), positivo(a[1]), noCero(resta(a[1], entero(1)))],
    primitiva: a => a[1].clase === "constante" && a[1].nombre === "e" ? resta(producto([a[0], ln(a[0])]), a[0]) : resta(producto([a[0], aplicacion("log", a)]), cociente(a[0], ln(a[1]))),
  };
  if (id === "atan2") return { ...campos, derivada: (a, i) => cociente(i === 0 ? a[1] : opuesto(a[0]), suma(a.map(sq))), dominioDerivada: a => dominioDerivada(id, a) };
  if (id === "hypot") return { ...campos, derivada: (a, i) => cociente(a[i], aplicacion("hypot", a)), dominioDerivada: a => dominioDerivada(id, a) };
  if (id === "potenciaReal") return { ...campos, derivada: (a, i) => {
    const k=normalizar(a[1]);
    if(i===0 && k.clase === "literal" && k.numero.clase === "racional") {
      if(k.numero.valor.n===0n)return entero(0);
      if(k.numero.valor.n===k.numero.valor.d)return entero(1);
    }
    return i === 0 ? producto([a[1], potencia(a[0], resta(a[1], entero(1)))]) : producto([aplicacion(id, a), ln(a[0])]);
  }, dominioDerivada: a => dominioDerivada(id, a) };
  if (id === "nthRoot") return { ...campos, derivada: (a, i) => i === 0 ? cociente(aplicacion(id, a), producto(a)) : opuesto(cociente(producto([aplicacion(id, a), ln(a[0])]), sq(a[1]))), dominioDerivada: a => dominioDerivada(id, a) };
  return campos;
}
