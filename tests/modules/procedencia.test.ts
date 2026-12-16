import { parse } from "mathjs";
import { type Nodo } from "../../src/algebra/expr/nodo";
import { describe, test, assert, igual } from "../runner";
import { fraccionDeExpresion } from "../../src/CAS/algebra/polinomica";
import {
  type Expresion, type PerfilNotacion, type ContextoSimbolico,
  aMathjsConProcedencia, deMathjsConProcedencia, leerEntradaSimbolica,
  aplicacion, buscarTransformacion, consultarSupuesto, constante, desdeCalculo, entero,
  esExacta, fichaDe, iguales, literal, normalizarEstructural, numFlotante, potencia,
  producto, racional, racionales as Q, simbolo, suma, verificarCandidato, verificarTrayectoria,
} from "../../src/CAS/api";

const contexto: ContextoSimbolico = { uso: "presentar", variable: "x", supuestos: [] };
const opciones = { reloj: () => 0, presupuesto: { candidatos: 4096 } };
const normal = (e: Expresion): Expresion => {
  const r = normalizarEstructural(e, contexto, opciones);
  igual(r.estado, "normalizado");
  assert(verificarTrayectoria(e, r, contexto, { milisegundos: 50, candidatos: 4096, expansiones: 48,
    profundidad: 8, ancho: 8, nodos: 512, profundidadAST: 48, bits: 4096, estados: 128, crecimiento: 4,
    bytesRetenidos: 8 * 1024 * 1024 }), "certificados");
  return r.expresion;
};
const leer = (texto: string, perfil: PerfilNotacion = "matematico"): Expresion => {
  const r = leerEntradaSimbolica(texto, perfil);
  assert(r !== null, `lectura: ${texto} (${perfil})`);
  igual(r!.procedencia.texto, texto); igual(r!.procedencia.perfil, perfil);
  return r!.expresion;
};
const igualesNormales = (a: Expresion, b: Expresion) => assert(iguales(normal(a), normal(b)), "igualdad estructural normalizada");
const externo = (texto: string) => deMathjsConProcedencia(parse(texto) as unknown as Nodo)!;

describe("E09 · procedencia textual y cálculo", () => {
  test("números grandes y decimales largos conservan todos sus dígitos", () => {
    for (const s of ["9007199254740993", "0.33333333333333337", "1e-30", "1.234567890123456789E+25", ".5", "2."])
      igualesNormales(leer(s), racional(Q.desdeDecimal(s)!));
    igualesNormales(leer("0.1+0.2"), racional(Q.rac(3n, 10n)));
    igualesNormales(leer("6.25e-1"), racional(Q.rac(5n, 8n)));
    igualesNormales(leer("2e"), producto([entero(2), constante("e")]));
  });
  test("ningún double externo se promueve a exacto por sus cifras", () => {
    for (const s of ["0", "1", "0.5", "2.5", "9007199254740993", "1/3", "0.1+0.2", "NaN", "Infinity", "-Infinity"])
      assert(!esExacta(externo(s)), `procedencia desconocida: ${s}`);
    assert(!esExacta(literal(desdeCalculo(0.5))), "cálculo explícito");
    igual(buscarTransformacion(externo("1/3"), contexto, opciones).parada, "entrada-no-soportada");
    igual(fraccionDeExpresion(externo("0.5*x")), null, "no se promueve al cruzar al álgebra exacta");
    assert(fraccionDeExpresion(leer("0.5*x")) !== null, "texto exacto sí admite coeficientes racionales");
  });
  test("transporte intacto conserva racionales, floats, NaN y ceros con signo", () => {
    const es = [racional(Q.rac(1n, 3n)), leer("sin(x)+0.125"),
      ...[0, -0, 1, NaN, Infinity, 0.3333333333333333].map(n => literal(numFlotante(n)))];
    for (const e of es) {
      const n = aMathjsConProcedencia(e);
      assert(n !== null, "transportable");
      const vuelta = deMathjsConProcedencia(n!)!;
      assert(iguales(e, vuelta), "identidad de transporte");
      igual(esExacta(e), esExacta(vuelta));
    }
  });
  test("modificar, clonar o serializar un nodo no conserva su garantía", () => {
    const e = leer("x+0.5"), n = aMathjsConProcedencia(e)!;
    n.args[1].args[0].value = 3; // el 0.5 exacto se exporta como nodo de cociente 1/2
    const cambiado = deMathjsConProcedencia(n)!;
    assert(!esExacta(cambiado) && !iguales(cambiado, e), "no restaura AST obsoleto");
    const n2 = aMathjsConProcedencia(racional(Q.rac(1n, 2n)))!;
    const clon = { ...n2, type: n2.type } as Nodo; // type es heredado en los nodos mathjs
    assert(!esExacta(deMathjsConProcedencia(clon)!), "no transfiere confianza por copia");
    assert(!esExacta(externo(n2.toString())), "texto de mathjs ya no tiene procedencia");
    igual(aMathjsConProcedencia(entero(9007199254740993n)), null, "no decimaliza enteros que no caben");
  });
  test("operador alterado y ciclos se rechazan sin inventar semántica", () => {
    const n = aMathjsConProcedencia(suma([simbolo("x"), simbolo("y")]))!;
    (n as unknown as { fn: string }).fn = "multiply";
    igual(deMathjsConProcedencia(n), null, "op y fn inconsistentes");
    const funcion = aMathjsConProcedencia(aplicacion("sin", [simbolo("x")]))!;
    (funcion as unknown as { fn: unknown }).fn = { type: "ConstantNode", name: "sin", value: 1 };
    igual(deMathjsConProcedencia(funcion), null, "el nombre no basta para conservar la función");
    const ciclico = parse("x+1") as unknown as Nodo;
    ciclico.args[0] = ciclico;
    igual(deMathjsConProcedencia(ciclico), null);
  });
  test("el lector explícito rechaza truncamientos y límites numéricos", () => {
    for (const s of ["x$+1", "1.2.3", "x^{", "(x]", "sin(x", "log(x,2,3)", "ln(x,2)", "sin(x,2)", "log_2(x,3)", "x^{}", "1e100001", "Infinity", "NaN", "\\infty"])
      igual(leerEntradaSimbolica(s, "matematico"), null, s);
  });
});

describe("E09 · semántica explícita de potencias", () => {
  test("decimal y fracción coinciden en perfil matemático y se distinguen en LMath", () => {
    const matematica = normal(leer("(-32)^0.2"));
    const fraccion = normal(leer("(-32)^(1/5)", "lmath"));
    const decimal = normal(leer("(-32)^0.2", "lmath"));
    assert(iguales(matematica, fraccion), "racional real");
    assert(!iguales(decimal, fraccion) && decimal.hash !== fraccion.hash, "operaciones distintas");
    igual(consultarSupuesto(matematica, "definida", contexto), "demostrado");
    igual(consultarSupuesto(decimal, "definida", contexto), "refutado");
    igual(verificarCandidato(decimal, { ley: "estructura", transformacion: "falso", ruta: [], resultado: fraccion }, contexto).estado, "rechazada");
  });
  test("exponentes negativos y ceros conservan restricciones", () => {
    for (const perfil of ["matematico", "lmath"] as const) {
      for (const s of ["0^0", "0^-1", "0^(-0.2)", "0^(-1/5)"])
        igual(consultarSupuesto(normal(leer(s, perfil)), "definida", contexto), "refutado", s);
      igual(consultarSupuesto(normal(leer("0^0.2", perfil)), "definida", contexto), "demostrado");
    }
    igual(consultarSupuesto(normal(leer("(-32)^(-1/5)", "lmath")), "definida", contexto), "demostrado");
    igual(consultarSupuesto(normal(leer("(-32)^(-0.2)", "lmath")), "definida", contexto), "refutado");
    igual(consultarSupuesto(aplicacion("potenciaReal", [entero(-1), simbolo("n")]), "definida", contexto), "desconocido");
  });
  test("un exponente entero demostrado unifica ambas operaciones con certificado", () => {
    const e = leer("(-2)^(0.5+0.5)", "lmath"), n = normal(e);
    assert(iguales(n, entero(-2)), "entero sin ampliar dominio");
    const r = buscarTransformacion(e, contexto, opciones);
    assert(verificarTrayectoria(e, r, contexto), "búsqueda verificada");
    assert(iguales(r.expresion, entero(-2)), "el registro expone la misma inferencia");
  });
  test("la operación sobrevive normalización y transporte de exponentes racionalizados", () => {
    for (const s of ["x^0.2", "x^2e-1", "x^-0.2", "sin^{0.2}(x)"]) {
      const original = leer(s, "lmath"), n = normal(original);
      assert(n.clase === "aplicacion" && n.funcion === "potenciaReal", s);
      const nodo = aMathjsConProcedencia(n)!;
      assert(iguales(deMathjsConProcedencia(nodo)!, n), "no se pierde el operador");
    }
  });
  test("una potencia externa sin procedencia no se convierte en raíz racional", () => {
    for (const s of ["x^0.2", "pow(x,0.2)", "x^(1/5)"]) {
      const e = externo(s);
      assert(e.clase === "aplicacion" && e.funcion === "potenciaReal", s);
      assert(!esExacta(e), "constantes desconocidas");
    }
    assert(Number.isNaN(fichaDe("potenciaReal")!.evaluar([-32, 0.2])), "no raíz quinta implícita");
  });
  test("200 exponentes decimales: valor exacto y dominio según operación", () => {
    for (let i = 1; i <= 200; i++) {
      const s = `0.${String(i).padStart(3, "0")}`;
      const q = Q.desdeDecimal(s)!;
      const a = normal(leer(`(-2)^${s}`)), b = normal(leer(`(-2)^${s}`, "lmath"));
      igual(consultarSupuesto(a, "definida", contexto), q.d % 2n === 0n ? "refutado" : "demostrado");
      igual(consultarSupuesto(b, "definida", contexto), "refutado");
      assert(b.clase === "aplicacion" && iguales(b.args[1], racional(q)), `dígitos ${i}`);
    }
  });
  test("fracción escrita y aritmética racional no se confunden en el perfil LMath", () => {
    for (const q of [3, 5, 7]) {
      for (const exp of [`1/${q}`, `1.0/${q}`, `\\frac{1}{${q}}`, `-1/${q}`, `1/(-${q})`]) {
        const e = normal(leer(`(-2)^(${exp})`, "lmath"));
        igual(consultarSupuesto(e, "definida", contexto), "demostrado", exp);
      }
      const calculado = normal(leer(`(-2)^(1/${q}+1/${q})`, "lmath"));
      igual(consultarSupuesto(calculado, "definida", contexto), "refutado", "no raíz por racionalización de un cálculo");
    }
  });
});

describe("E09 · unidades trigonométricas y bases de logaritmo", () => {
  test("el perfil fija unidades una vez, antes de sustituir o transformar", () => {
    const grados = producto([entero(30), constante("pi"), potencia(entero(180), entero(-1))]);
    igualesNormales(leer("sin(30)", "lmath"), aplicacion("sin", [grados]));
    igualesNormales(leer("sin(30)"), aplicacion("sin", [entero(30)]));
    for (const perfil of ["matematico", "lmath"] as const) {
      for (const s of ["sin(30°)", "sin 30°", "sin(30\\degree)"])
        igualesNormales(leer(s, perfil), aplicacion("sin", [grados]));
      igualesNormales(leer("sin(x)", perfil), aplicacion("sin", [simbolo("x")]));
    }
  });
  test("precedencia explícita en notación sin paréntesis", () => {
    const x = simbolo("x");
    igualesNormales(leer("sin x^2"), aplicacion("sin", [potencia(x, entero(2))]));
    igualesNormales(leer("sin x^2", "lmath"), potencia(aplicacion("sin", [x]), entero(2)));
    igualesNormales(leer("sin^2 x"), potencia(aplicacion("sin", [x]), entero(2)));
    const inversa = leer("sin^{-1}(x)");
    assert(inversa.clase === "aplicacion" && inversa.funcion === "asin", "función inversa, sin convertir a grados");
  });
  test("base logarítmica explícita prevalece y no se adivina al transportar", () => {
    const x = simbolo("x");
    igualesNormales(leer("log(x)"), aplicacion("log", [x, constante("e")]));
    igualesNormales(leer("log(x)", "lmath"), aplicacion("log", [x, entero(10)]));
    for (const perfil of ["matematico", "lmath"] as const) {
      igualesNormales(leer("ln(x)", perfil), aplicacion("log", [x, constante("e")]));
      igualesNormales(leer("log_2(x)", perfil), aplicacion("log", [x, entero(2)]));
      igualesNormales(leer("log(x,2)", perfil), aplicacion("log", [x, entero(2)]));
    }
    const n = aMathjsConProcedencia(normal(leer("log(x)", "lmath")))!;
    assert(iguales(deMathjsConProcedencia(n)!, aplicacion("log", [x, entero(10)])), "base preservada");
    assert(iguales(externo("log(x)"), aplicacion("log", [x, constante("e")])), "mathjs declara log natural");
  });
  test("logaritmos degenerados no autorizan cancelar dominios", () => {
    for (const s of ["log(1,1)", "log(2,0)", "log(2,-1)", "log(0,2)", "log(-1,2)"])
      igual(consultarSupuesto(normal(leer(s)), "definida", contexto), "refutado", s);
    igual(consultarSupuesto(normal(leer("ln(2)")), "definida", contexto), "demostrado");
    igual(consultarSupuesto(normal(leer("log(2,b)")), "definida", contexto), "desconocido");
    const e = normal(leer("0*log(x,1)"));
    assert(!iguales(e, entero(0)), "no borra base uno");
  });
  test("120 lecturas exactas recorren normalización, búsqueda y transporte", () => {
    for (let i = 1; i <= 120; i++) {
      const texto = `${i}.125*x + 0.875*x`;
      const original = leer(texto), n = normal(original);
      const r = buscarTransformacion(n, contexto, opciones);
      assert(verificarTrayectoria(n, r, contexto), "trayectoria");
      const nodo = aMathjsConProcedencia(r.expresion)!;
      const vuelta = deMathjsConProcedencia(nodo)!;
      assert(esExacta(vuelta) && iguales(vuelta, r.expresion), "exactitud extremo a extremo");
      igualesNormales(vuelta, producto([entero(i + 1), simbolo("x")]));
    }
  });
});
