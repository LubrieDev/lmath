import { describe, test, assert, igual } from "../runner";
import {
  type Expresion, type ContextoSimbolico, type Propuesta, type ResultadoTransformacion,
  aplicacion, buscarTransformacion, cociente, consultarSupuesto, constante, desdeTexto, entero,
  iguales, literal, potencia, producto, racional, racionales as Q, registroTransformaciones,
  resta, simbolo, suma, TRANSFORMACIONES_GENERALES, verificarCandidato, verificarTrayectoria,
} from "../../src/CAS/api";
import { puntuar, compararPuntuacion } from "../../src/CAS/transformar/coste";

const x = simbolo("x"), y = simbolo("y");
const contexto = (uso: ContextoSimbolico["uso"] = "presentar", supuestos: ContextoSimbolico["supuestos"] = []): ContextoSimbolico =>
  ({ uso, variable: "x", supuestos });
const sinReloj = { reloj: () => 0 };
const ejecutar = (e: Expresion, c = contexto()) => buscarTransformacion(e, c, sinReloj);
const cert = (ley: Propuesta["ley"], resultado: Expresion, ruta: readonly number[] = []): Propuesta =>
  ({ ley, resultado, ruta, transformacion: "proveedor-externo" });

/** Reproduce cada certificado; no confía en las etiquetas guardadas. */
function comprobarCadena(original: Expresion, r: ResultadoTransformacion): void {
  let actual = original;
  for (const paso of r.pasos) {
    assert(iguales(actual, paso.origen), "pasos conectados");
    igual(verificarCandidato(actual, paso.propuesta, r.contexto).estado, "demostrada");
    actual = paso.propuesta.resultado;
  }
  assert(iguales(actual, r.expresion), "salida es extremo de la cadena");
  assert(verificarTrayectoria(original, r, r.contexto), "verificador final acepta la cadena");
}

describe("transformación · supuestos conservadores", () => {
  test("desconocido no es falso y el nombre n no implica entero", () => {
    igual(consultarSupuesto(x, "positivo", contexto()), "desconocido");
    igual(consultarSupuesto(x, "definida", contexto()), "demostrado");
    igual(consultarSupuesto(simbolo("n"), "entero", contexto()), "desconocido");
  });
  test("signo e integridad son propiedades diferentes", () => {
    const c = contexto("presentar", [{ simbolo: "x", propiedad: "positivo" }]);
    igual(consultarSupuesto(x, "noCero", c), "demostrado");
    igual(consultarSupuesto(x, "negativo", c), "refutado");
    igual(consultarSupuesto(x, "entero", c), "desconocido");
  });
  test("contradicciones no autorizan transformaciones", () => {
    const c = contexto("presentar", [{ simbolo: "x", propiedad: "positivo" }, { simbolo: "x", propiedad: "noPositivo" }]);
    igual(consultarSupuesto(x, "positivo", c), "desconocido");
    igual(ejecutar(cociente(x, x), c).parada, "supuestos-inconsistentes");
  });
  test("cuadrados y exponenciales propagan signo sin muestreo", () => {
    igual(consultarSupuesto(potencia(x, entero(2)), "noNegativo", contexto()), "demostrado");
    igual(consultarSupuesto(aplicacion("abs", [x]), "positivo", contexto()), "desconocido");
    igual(consultarSupuesto(aplicacion("exp", [x]), "positivo", contexto()), "demostrado");
  });
  test("argumentos parciales conservan sus condiciones", () => {
    const inv = cociente(entero(1), x);
    igual(consultarSupuesto(aplicacion("exp", [inv]), "positivo", contexto()), "desconocido");
    igual(consultarSupuesto(aplicacion("abs", [inv]), "definida", contexto()), "desconocido");
  });
  test("potencias racionales: paridad, cero y exponente negativo", () => {
    for (const [n, d, esperado] of [[2, 3, "demostrado"], [1, 2, "refutado"], [-2, 3, "demostrado"]] as const)
      igual(consultarSupuesto(potencia(entero(-8), racional(Q.rac(BigInt(n), BigInt(d)))), "definida", contexto()), esperado);
    igual(consultarSupuesto(potencia(entero(0), entero(0)), "definida", contexto()), "refutado");
    igual(consultarSupuesto(potencia(entero(0), entero(-1)), "definida", contexto()), "refutado");
    igual(consultarSupuesto(potencia(entero(-1), simbolo("n")), "definida", contexto()), "desconocido");
  });
  test("no usa un racional sin reducir para decidir paridad", () => {
    const mal = literal({ clase: "racional", valor: { n: 2n, d: 6n } });
    igual(consultarSupuesto(potencia(entero(-8), mal), "definida", contexto()), "desconocido");
    igual(ejecutar(mal).parada, "entrada-no-soportada");
  });
});

describe("transformación · certificados y dominio", () => {
  test("raíz de cuadrado da módulo; certificado que dice x es falso", () => {
    const e = aplicacion("sqrt", [potencia(x, entero(2))]), r = ejecutar(e);
    assert(iguales(r.expresion, aplicacion("abs", [x])), "sqrt(x²)=abs(x)");
    comprobarCadena(e, r);
    igual(verificarCandidato(e, cert("raiz-cuadrado", x), contexto()).estado, "rechazada");
  });
  test("reanaliza el módulo bajo positividad o negatividad", () => {
    const e = aplicacion("sqrt", [potencia(x, entero(2))]);
    const a = ejecutar(e, contexto("presentar", [{ simbolo: "x", propiedad: "positivo" }]));
    assert(iguales(a.expresion, x), "sqrt→abs→x"); igual(a.pasos.length, 2);
    const c = contexto("presentar", [{ simbolo: "x", propiedad: "negativo" }]), b = ejecutar(e, c);
    // -x y abs(x) son candidatos correctos; la preferencia no es una identidad.
    igual(verificarCandidato(aplicacion("abs", [x]), cert("modulo-signo", producto([entero(-1), x])), c).estado, "demostrada");
    comprobarCadena(e, b);
  });
  test("x/x se cancela solo con no nulidad y no contamina otra llamada", () => {
    const e = producto([x, potencia(x, entero(-1))]);
    assert(iguales(ejecutar(e, contexto("presentar", [{ simbolo: "x", propiedad: "noCero" }])).expresion, entero(1)), "bajo x≠0");
    assert(!iguales(ejecutar(e).expresion, entero(1)), "conserva agujero");
    igual(verificarCandidato(e, cert("cancelar-inversos", entero(1)), contexto()).estado, "rechazada");
  });
  test("no fabrica valores en 0/0, 1/0, 0^0 ni ceros parciales", () => {
    for (const e of [cociente(entero(0), entero(0)), cociente(entero(1), entero(0)), potencia(entero(0), entero(0)),
      producto([entero(0), potencia(x, entero(-1))]), resta(potencia(x, entero(-1)), potencia(x, entero(-1)))]) {
      const r = ejecutar(e);
      assert(!iguales(r.expresion, entero(0)) && !iguales(r.expresion, entero(1)), "no inventa valor total");
      comprobarCadena(e, r);
    }
  });
  test("potencia cero conserva la exclusión de base cero", () => {
    assert(!iguales(ejecutar(potencia(x, entero(0))).expresion, entero(1)), "x=0 excluido");
    assert(iguales(ejecutar(potencia(constante("pi"), entero(0))).expresion, entero(1)), "pi≠0");
  });
  test("certificado local no autoriza cambiar otros subárboles", () => {
    const e = suma([aplicacion("sqrt", [potencia(x, entero(2))]), y]);
    igual(verificarCandidato(e, cert("raiz-cuadrado", suma([aplicacion("abs", [x]), y]), [0]), contexto()).estado, "demostrada");
    igual(verificarCandidato(e, cert("raiz-cuadrado", suma([aplicacion("abs", [x]), entero(9)]), [0]), contexto()).estado, "rechazada");
    igual(verificarCandidato(e, cert("raiz-cuadrado", x, [99]), contexto()).estado, "rechazada");
  });
  test("una colisión de hash no demuestra un resultado falso", () => {
    const falso = { ...y, hash: x.hash } as Expresion;
    igual(verificarCandidato(producto([entero(1), x]), cert("estructura", falso), contexto()).estado, "rechazada");
  });
  test("certificado condicionado se vuelve a comprobar en otro contexto", () => {
    const e = aplicacion("abs", [x]), p = cert("modulo-signo", x);
    igual(verificarCandidato(e, p, contexto("presentar", [{ simbolo: "x", propiedad: "positivo" }])).estado, "demostrada");
    igual(verificarCandidato(e, p, contexto()).estado, "rechazada");
  });
  test("no adivina racionales desde doubles ni aproxima decimales exactos", () => {
    const e = literal({ clase: "flotante", valor: 0.33333333333333337 }), r = ejecutar(e);
    igual(r.parada, "entrada-no-soportada"); assert(r.expresion === e, "preserva double");
    assert(!iguales(ejecutar(literal(desdeTexto("0.33333333333333337"))).expresion, racional(Q.rac(1n, 3n))), "no es 1/3");
  });
  test("el verificador final detecta salida alterada y supuestos ajenos", () => {
    const e = aplicacion("sqrt", [potencia(x, entero(2))]);
    const c = contexto("presentar", [{ simbolo: "x", propiedad: "positivo" }]), r = ejecutar(e, c);
    assert(verificarTrayectoria(e, r, c), "cadena correcta");
    assert(!verificarTrayectoria(e, { ...r, expresion: entero(42) }, c), "salida falsa");
    assert(!verificarTrayectoria(e, r, contexto()), "no adopta x>0 de una traza ajena");
    assert(!verificarTrayectoria(e, { ...r, pasos: [] }, c), "no acepta un salto sin justificar");
  });
});

describe("transformación · búsqueda y selección contextual", () => {
  test("presentar conserva el cuadrado compacto; expandir elige polinomio", () => {
    const e = potencia(suma([x, y]), entero(2));
    assert(iguales(ejecutar(e).expresion, e), "forma compacta");
    const r = ejecutar(e, contexto("expandir")); assert(r.expresion.clase === "suma", "expandida"); comprobarCadena(e, r);
  });
  test("factorizar y expandir eligen representaciones diferentes", () => {
    const e = suma([producto([x, y]), producto([x, entero(2)])]);
    const r = ejecutar(e, contexto("factorizar")); assert(r.expresion.clase === "producto", "factor común");
    assert(ejecutar(r.expresion, contexto("expandir")).expresion.clase === "suma", "otra utilidad"); comprobarCadena(e, r);
  });
  test("un paso de crecimiento abre nuevas oportunidades aritméticas", () => {
    const e = producto([suma([x, entero(1)]), entero(2)]), r = ejecutar(e, contexto("expandir"));
    assert(r.pasos.some(p => p.propuesta.ley === "distributiva"), "distribución");
    assert(r.pasos.some(p => p.propuesta.ley === "estructura"), "simplificación posterior"); comprobarCadena(e, r);
  });
  test("presentación permite empeorar un paso para llegar a una constante", () => {
    const e = resta(producto([entero(2), suma([x, entero(1)])]), producto([entero(2), x]));
    const r = ejecutar(e);
    assert(iguales(r.expresion, entero(2)), "2(x+1)-2x=2");
    assert(r.pasos.some(p => compararPuntuacion(puntuar(p.propuesta.resultado, contexto()), puntuar(p.origen, contexto())) > 0),
      "algún paso aceptado para explorar empeora el score");
    comprobarCadena(e, r);
  });
  test("distribuir y factorizar no forman un ciclo infinito", () => {
    const e = producto([x, suma([y, entero(2)])]), r = ejecutar(e);
    assert(r.estadisticas.duplicados > 0, "detecta retornos"); assert(r.estadisticas.estados <= 128, "memoria acotada"); comprobarCadena(e, r);
  });
  test("el repertorio es configurable sin delegar la validez al proveedor", () => {
    const r = buscarTransformacion(potencia(suma([x, y]), entero(2)), contexto("expandir"),
      { ...sinReloj, transformaciones: TRANSFORMACIONES_GENERALES.filter(t => t.ley === "estructura") });
    assert(r.expresion.clase === "potencia", "no aplica regla ausente");
  });
  test("registro rechaza ids duplicados", () => {
    let lanzo = false;
    try { registroTransformaciones([TRANSFORMACIONES_GENERALES[0], TRANSFORMACIONES_GENERALES[0]]); } catch { lanzo = true; }
    assert(lanzo, "registro ambiguo");
  });
  test("resultado conserva una copia de las condiciones", () => {
    const ss: Array<{ simbolo: string; propiedad: "positivo" }> = [{ simbolo: "x", propiedad: "positivo" }];
    const r = ejecutar(aplicacion("abs", [x]), contexto("presentar", ss)); ss.length = 0;
    igual(r.contexto.supuestos.length, 1); igual(r.pasos[0].evidencia.supuestos.length, 1);
  });
});

describe("transformación · presupuestos y cancelación", () => {
  const e = potencia(suma([x, y]), entero(2));
  test("tiempo cero devuelve entrada segura", () => {
    const r = buscarTransformacion(e, contexto(), { ...sinReloj, presupuesto: { milisegundos: 0 } });
    assert(r.expresion === e, "sin trabajo"); igual(r.parada, "presupuesto"); igual(r.limite, "tiempo");
  });
  test("cancelación previa y durante búsqueda", () => {
    igual(buscarTransformacion(e, contexto(), { cancelado: () => true }).parada, "cancelado");
    let consultas = 0;
    const r = buscarTransformacion(e, contexto("expandir"), { ...sinReloj, cancelado: () => ++consultas > 15 });
    igual(r.parada, "cancelado"); comprobarCadena(e, r);
  });
  test("candidatos y estados tienen límites estrictos", () => {
    const r = buscarTransformacion(e, contexto("expandir"), { ...sinReloj, presupuesto: { candidatos: 1 } });
    igual(r.estadisticas.candidatos, 1); igual(r.parada, "presupuesto"); comprobarCadena(e, r);
    const s = buscarTransformacion(e, contexto("expandir"), { ...sinReloj, presupuesto: { estados: 1 } });
    igual(s.estadisticas.estados, 1); igual(s.limite, "estados");
  });
  test("crecimiento y profundidad no se confunden con optimalidad", () => {
    const r = buscarTransformacion(e, contexto("expandir"), { ...sinReloj, presupuesto: { crecimiento: 1 } });
    igual(r.parada, "presupuesto"); igual(r.limite, "crecimiento"); assert(iguales(r.expresion, e), "no expande");
    const s = buscarTransformacion(e, contexto(), { ...sinReloj, presupuesto: { profundidad: 0 } });
    igual(s.parada, "presupuesto"); igual(s.limite, "profundidad");
  });
  test("rechaza anidamiento antes de recursión", () => {
    let profundo: Expresion = x;
    for (let i = 0; i < 300; i++) profundo = aplicacion("abs", [profundo]);
    const r = ejecutar(profundo); igual(r.parada, "presupuesto"); igual(r.limite, "profundidadAST"); assert(r.expresion === profundo, "preserva entrada");
  });
  test("bits y opciones inválidas no activan trabajo ilimitado", () => {
    igual(ejecutar(entero(1n << 5000n)).limite, "bits");
    for (const n of [NaN, Infinity, -1, 0.5]) {
      let lanzo = false;
      try { buscarTransformacion(x, contexto(), { presupuesto: { candidatos: n } }); } catch { lanzo = true; }
      assert(lanzo, "presupuesto inválido rechazado");
    }
  });
  test("potencias costosas siguen simbólicas", () => {
    const grande = potencia(entero(2), entero(1000000000));
    assert(iguales(ejecutar(grande).expresion, grande), "no construye 2^1000000000");
  });
  test("funciones no soportadas se conservan explícitamente", () => {
    const f = aplicacion("desconocida", [x]), r = ejecutar(f);
    igual(r.parada, "entrada-no-soportada"); assert(r.expresion === f, "sin fallback aproximado");
  });
});

// Evaluación independiente para regresiones puntuales; nunca es una prueba
// simbólica ni se llama desde el motor.
function evaluarExacta(e: Expresion, xv: bigint, yv: bigint): Q.Racional {
  switch (e.clase) {
    case "literal": if (e.numero.clase === "racional") return e.numero.valor; break;
    case "simbolo": return Q.rac(e.nombre === "x" ? xv : yv);
    case "suma": return e.sumandos.reduce((a, h) => Q.suma(a, evaluarExacta(h, xv, yv)), Q.CERO);
    case "producto": return e.factores.reduce((a, h) => Q.producto(a, evaluarExacta(h, xv, yv)), Q.UNO);
    case "potencia": {
      const a = evaluarExacta(e.base, xv, yv), b = evaluarExacta(e.exponente, xv, yv);
      if (b.d !== 1n || b.n < 0n || b.n > 8n) throw new Error("fuera del fragmento del test");
      return Q.potencia(a, Number(b.n));
    }
  }
  throw new Error("evaluación exacta no soportada en este test");
}

describe("transformación · propiedades generadas reproducibles", () => {
  test("200 polinomios: certificados, regresión exacta y score nunca peor", () => {
    let semilla = 2871;
    const azar = () => { semilla = (Math.imul(semilla, 1664525) + 1013904223) >>> 0; return semilla >>> 8; };
    const generar = (nivel: number): Expresion => {
      if (nivel === 0) return [x, y, entero(-2), entero(0), racional(Q.rac(2n, 3n))][azar() % 5];
      switch (azar() % 4) {
        case 0: return suma([generar(nivel - 1), generar(nivel - 1)]);
        case 1: return producto([generar(nivel - 1), generar(nivel - 1)]);
        case 2: return potencia(generar(nivel - 1), entero(2));
        default: return resta(generar(nivel - 1), generar(nivel - 1));
      }
    };
    for (let i = 0; i < 200; i++) {
      const e = generar(2), c = contexto(i % 2 ? "presentar" : "expandir"), r = ejecutar(e, c);
      comprobarCadena(e, r);
      assert(compararPuntuacion(puntuar(r.expresion, c), puntuar(e, c)) <= 0, "no empeora selección");
      for (const [a, b] of [[-3n, 0n], [0n, 2n], [2n, -1n], [5n, 7n]])
        assert(Q.iguales(evaluarExacta(e, a, b), evaluarExacta(r.expresion, a, b)), `regresión exacta ${i}`);
    }
  });
  test("reproducible con presupuesto de trabajo y sin reloj", () => {
    const e = potencia(suma([producto([entero(2), x]), y]), entero(2));
    const a = ejecutar(e, contexto("expandir")), b = ejecutar(e, contexto("expandir"));
    assert(iguales(a.expresion, b.expresion), "misma forma");
    igual(JSON.stringify(a.estadisticas), JSON.stringify(b.estadisticas));
    igual(a.pasos.map(s => s.propuesta.ley).join(","), b.pasos.map(s => s.propuesta.ley).join(","));
  });
  test("150 expresiones parciales conservan valores y agujeros en puntos adversariales", () => {
    let semilla = 5401;
    const azar = () => { semilla = (Math.imul(semilla, 1664525) + 1013904223) >>> 0; return semilla >>> 8; };
    const generar = (nivel: number): Expresion => {
      if (nivel === 0) return [x, y, entero(-1), entero(0), entero(2)][azar() % 5];
      const a = generar(nivel - 1);
      switch (azar() % 6) {
        case 0: return suma([a, generar(nivel - 1)]);
        case 1: return producto([a, generar(nivel - 1)]);
        case 2: return potencia(a, entero(-1));
        case 3: return aplicacion("sqrt", [a]);
        case 4: return aplicacion("abs", [a]);
        default: return resta(a, a);
      }
    };
    const evaluar = (e: Expresion, a: number, b: number): number | null => {
      if (e.clase === "literal" && e.numero.clase === "racional") return Number(e.numero.valor.n) / Number(e.numero.valor.d);
      if (e.clase === "simbolo") return e.nombre === "x" ? a : b;
      const hs = e.clase === "suma" ? e.sumandos : e.clase === "producto" ? e.factores
        : e.clase === "potencia" ? [e.base, e.exponente] : e.clase === "aplicacion" ? e.args : [];
      const vs = hs.map(h => evaluar(h, a, b));
      if (vs.some(v => v === null)) return null;
      const ns = vs as number[];
      if (e.clase === "suma") return ns.reduce((s, v) => s + v, 0);
      if (e.clase === "producto") return ns.reduce((s, v) => s * v, 1);
      if (e.clase === "potencia") return ns[0] === 0 && ns[1] <= 0 ? null : Math.pow(ns[0], ns[1]);
      if (e.clase === "aplicacion" && e.funcion === "sqrt") return ns[0] < 0 ? null : Math.sqrt(ns[0]);
      if (e.clase === "aplicacion" && e.funcion === "abs") return Math.abs(ns[0]);
      throw new Error("fuera del evaluador adversarial");
    };
    for (let i = 0; i < 150; i++) {
      const e = generar(3), c = contexto(i % 2 ? "presentar" : "expandir"), r = ejecutar(e, c);
      comprobarCadena(e, r);
      for (const [a, b] of [[-3, -2], [-1, 0], [0, 0], [0, 2], [1, -1], [3, 4]]) {
        const v = evaluar(e, a, b), w = evaluar(r.expresion, a, b);
        assert((v === null) === (w === null), `dominio ${i} en ${a},${b}`);
        if (v !== null && w !== null) assert(Math.abs(v - w) <= 1e-12 * (1 + Math.abs(v)), `valor ${i}`);
      }
    }
  });
});
