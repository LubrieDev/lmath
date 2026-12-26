// ─────────────────────────────────────────────
// tests · Parámetros declarados: `A = 1` + `f(x) = A\sin x`
// ─────────────────────────────────────────────
//
// Lógica PURA, la primera mitad de los deslizadores del issue #1. Lo que se fija aquí es la
// FRONTERA de qué es una declaración, porque el daño de equivocarse es asimétrico: leer de más
// hace desaparecer una curva que el autor sí quería (`y = 2` es una recta), y leer de menos
// devuelve el bloque al comportamiento roto de antes (`A = 1` convertida en LA curva).
//
// La otra mitad es la sustitución, donde el riesgo es morder al vecino: una `A` que entre dentro
// de `\Alpha`, o un parámetro `pi` que se coma el `\pi` de la fórmula.

import { describe, test, igual, assert, aprox } from "../runner";
import {
  separarParametros, sustituirParametros, recorridoDe,
} from "../../src/engine/parsing/parametros";
import { dividirEcuaciones } from "../../src/engine/parsing/dividirEcuaciones";
import { insertarProductoImplicito } from "../../src/engine/parsing/productoImplicito";
import { evaluarConstante, compilarFuncion } from "../../src/algebra/evaluador";
import { normalizarEntrada } from "../../src/algebra/parser";
import { exprALatex } from "../../src/algebra/latex";
import { simplificarEcuaciones } from "../../src/algebra/simplificar";
import { prepararPresentacionParametros } from "../../src/host/analysis/presentacionParametros";
import { baseAutomatica } from "../../src/host/analysis/transformaciones";
import { compilarExpresion } from "../../src/algebra/evaluador";
import { bloqueALatex } from "../../src/algebra/latex";
import type { AjustesTransformaciones } from "../../src/host/ajustes";

const ajustesPanel = (despejarAuto: boolean): AjustesTransformaciones => ({
  despejarAuto, unidadEjes: "numbers", puntosNotables: false, encuadreAuto: false,
  unidadAngulo: "radians", imanTrig: true, idioma: "en", fuente: "fluvent", fuentePersonalizada: "", bienvenidaVista: true, novedadesVistas: "", bloquearLimites: true,
});

describe("parámetros · literales científicos, nombres completos y precisión", () => {
  test("simplificar y presentar conserva los nombres declarados como símbolos", () => {
    const parametros = separarParametros("Vmax=2\nA1=3\nA=2\nB=3\nAB=5").parametros;
    const p = prepararPresentacionParametros(["y=Vmaxx+A1*x+A*B+AB"], parametros);
    const base = baseAutomatica(p.ecuaciones, ajustesPanel(false));
    aprox(compilarExpresion(base[0].split("=")[1])({ x: 2, A1: 3, A: 2, B: 3, LMathParametro0: 2, LMathParametro1: 5 }) as number, 21, 1e-12);
    const tex = p.latex(base);
    assert(tex.includes("\\mathit{Vmax}") && tex.includes("\\mathit{AB}"), tex);
    assert(!tex.includes("LMathParametro"), tex);
    const simple = prepararPresentacionParametros(["Ax+x"], separarParametros("A=2").parametros);
    igual(simple.latex(simple.ecuaciones), bloqueALatex(["Ax+x"]), "sin nombres compuestos no altera la presentación");
  });
  test("despeje conserva parámetros compuestos y evita colisiones de alias", () => {
    const parametros = separarParametros("Vmax=2\ne=3").parametros;
    const p = prepararPresentacionParametros(["Vmaxy+1e-3*x=1"], parametros);
    const base = baseAutomatica(p.ecuaciones, ajustesPanel(true));
    aprox(compilarExpresion(base[0].split("=")[1])({ x: 2, LMathParametro0: 2 }) as number, .499, 1e-12);
    assert(p.latex(base).includes("\\mathit{Vmax}"), p.latex(base));
    const vecino = prepararPresentacionParametros(["Vmax*x+LMathParametro0"], parametros);
    assert(vecino.ecuaciones[0].includes("LMathParametroP0"), vecino.ecuaciones[0]);
    assert(vecino.latex(vecino.ecuaciones).includes("LMathParametro0"), vecino.latex(vecino.ecuaciones));
  });
  test("e y E declarados no modifican el exponente de un literal científico", () => {
    const entrada=separarParametros("e=2\nE=3\nA=1");
    for(const a of [1,4,1]) {
      const valores=new Map([["A",a],["e",4],["E",5]]);
      for(const literal of ["1e-3","1E+3",".5e-2","2.e+2"]) {
        const s=sustituirParametros(`${literal}*x+A+e+E`,entrada.parametros,valores);
        assert(s.startsWith(literal),s);
        const n=insertarProductoImplicito(normalizarEntrada(s));
        aprox(compilarFuncion(n,"x")(2) as number,Number(literal)*2+a+9,1e-12);
      }
    }
  });
  test("nombres de varias letras e indexados se sustituyen sin partir al vecino", () => {
    const entrada=separarParametros("Vmax=2\nA1=3\nA=4");
    for(const v of [2,-1,2]) {
      const s=sustituirParametros("Vmaxx+A1*x+A",entrada.parametros,new Map([["Vmax",v]]));
      const n=insertarProductoImplicito(normalizarEntrada(s));
      aprox(compilarFuncion(n,"x")(2) as number,2*v+10,1e-12);
      igual(sustituirParametros("A12",entrada.parametros),"A12","un identificador vecino no es A1·2");
    }
  });
  test("una declaración completa gana sobre los factores de una letra", () => {
    const entrada=separarParametros("A=2\nB=3\nAB=5");
    igual(sustituirParametros("AB+A*B",entrada.parametros),"(5)+(2)*(3)");
  });
  test("funciones indexadas y comandos permanecen intactos", () => {
    const entrada=separarParametros("A=2\nA1=3\ne=4");
    igual(sustituirParametros("Aatan2(x,1)+atan2(A1,x)",entrada.parametros),"(2)atan2(x,1)+atan2((3),x)");
    igual(sustituirParametros(String.raw`\arctan A1+\epsilon+e`,entrada.parametros),String.raw`\arctan (3)+\epsilon+(4)`);
    igual(sustituirParametros("2e",entrada.parametros),"2(4)","e sin exponente sigue siendo un parámetro");
  });
  test("cada recorrido conserva los decimales necesarios para su propio paso", () => {
    for(const [r,decimales] of [[10,2],[11,3],[15,3],[25,3],[70,2],[100,1],[250,2],[1000,0]]) {
      const p=recorridoDe(r);
      igual(p.decimales,decimales,`r=${r}`);
      const siguiente=Number((r-p.paso).toFixed(p.decimales));
      aprox(siguiente,r-p.paso,1e-12,`no alterar el paso ${p.paso}`);
    }
  });
});
import { mismaFuncion } from "../../src/math/dominio";
import { clasificarDegenerada, degeneradaPorSingularidad } from "../../src/algebra/degeneradas";
import { degeneradaDeEcuacion } from "../../src/host/analysis/clasificacion";

/** Los parámetros de un source, en texto compacto. */
const params = (src: string): string =>
  separarParametros(src).parametros.map((p) => `${p.escrito}→${p.nombre}=${p.valor}`).join(" ");

/** Lo que queda del source para graficar. */
const resto = (src: string): string => separarParametros(src).source.trim();

describe("parámetros · raíz de índice cero", () => {
  test("el parámetro A=0 produce una raíz indefinida", () => {
    const p = separarParametros(String.raw`\sqrt[A]{x}` + "\nA=0");
    const ec = dividirEcuaciones(sustituirParametros(p.source, p.parametros))[0];
    igual(degeneradaDeEcuacion(ec)?.etiqueta, "Indefinida");
    const f = compilarFuncion(insertarProductoImplicito(normalizarEntrada(ec)), "x");
    for (const x of [-1, 0, 1, 2]) assert(Number.isNaN(f(x)), "el evaluador conserva NaN");
  });
  test("el diagnóstico cubre índices constantes plegados y raíces dentro de otras operaciones", () => {
    for (const ec of [String.raw`\sqrt[0]{x}`, "nthRoot(x,2-2)", "nthRoot(1,0)",
      "1/nthRoot(x,0)", "sin(nthRoot(x,0))", "0*nthRoot(x,0)", "y(t)=nthRoot(t,0)"])
      igual(degeneradaDeEcuacion(ec)?.etiqueta, "Indefinida", ec);
  });
  test("una raíz con índice variable conserva sus puntos definidos y las indeterminaciones siguen siendo tales", () => {
    for (const ec of ["nthRoot(2,x-42)", "1/nthRoot(2,x-42)", String.raw`\sqrt[3]{x}`, String.raw`\sqrt[-3]{x}`])
      igual(degeneradaDeEcuacion(ec), null, ec);
    for (const ec of ["0/0", "0^0", "sin(0/0)"])
      igual(degeneradaDeEcuacion(ec)?.etiqueta, "Indeterminada", ec);
  });
});

describe("parámetros · qué es una declaración", () => {
  test("el bloque del issue, tal como lo escribió quien lo pidió", () => {
    const src = "A = 1;\n\\alpha = 1;\n\\phi = 0;\nB = 2;\nf(x) = A\\sin (\\alpha x + \\phi) + B";
    igual(params(src), "A→A=1 \\alpha→alpha=1 \\phi→phi=0 B→B=2");
    igual(resto(src), "f(x) = A\\sin (\\alpha x + \\phi) + B", "y queda una sola fórmula:");
    // La prueba de fuego: la fórmula tiene que ser UNA ecuación, no la quinta de cinco.
    igual(dividirEcuaciones(separarParametros(src).source).length, 1, "una ecuación:");
  });

  test("el punto y coma final es opcional", () => {
    igual(params("A = 1\nB = 2"), "A→A=1 B→B=2");
    igual(params("A = 1;\nB = 2;"), "A→A=1 B→B=2");
  });

  test("el lado derecho es cualquier constante, no solo un número", () => {
    igual(params("A = \\frac{1}{2}"), "A→A=0.5", "fracción:");
    igual(params("A = 2\\pi"), "A→A=" + 2 * Math.PI, "2π:");
    igual(params("A = -3"), "A→A=-3", "negativo:");
  });

  test("una COORDENADA no es un parámetro: sigue siendo la curva de siempre", () => {
    // Es la mitad cara del error: leer `y = 2` como declaración borraría una recta que el autor
    // sí quería dibujar, y sin decir nada.
    for (const c of ["y = 2", "x = 3", "r = 2", "t = 1", "theta = 1", "\\theta = 1"]) {
      igual(params(c), "", `${c}:`);
      igual(resto(c), c, `${c} intacta:`);
    }
  });

  test("un parámetro puede depender de los que tiene encima, no de los de abajo", () => {
    igual(params("A = 1\nB = 2A"), "A→A=1 B→B=2", "los dos:");
    igual(resto("A = 1\nB = 2A"), "", "y ninguna línea queda como curva:");
    igual(resto("B = 2A\nA = 1"), "B = 2A", "al revés, B no se declara:");
    igual(resto("A = 2B\nB = 2A"), "A = 2B\nB = 2A", "un ciclo no declara nada:");
  });

  test("lo que no tiene forma de declaración pasa de largo", () => {
    igual(params("y = x^2"), "", "una función:");
    igual(params("x^2+y^2=9"), "", "una implícita:");
    igual(params("f(x) = 2"), "", "con argumentos NO es declaración:");
    igual(params("x = y = 2"), "", "dos igualdades:");
    igual(params("A = "), "", "sin valor:");
    igual(params("A = k"), "", "valor que no es constante:");
  });

  test("un bloque sin parámetros atraviesa la función sin enterarse", () => {
    const src = "y = x^2\ny = 2x";
    igual(params(src), "");
    igual(separarParametros(src).source, src, "el source sale idéntico");
  });

  test("declarado dos veces, gana el último", () => {
    igual(params("A = 1\nA = 5"), "A→A=5");
  });

  test("un nombre declarado TAPA a la constante que se llame igual", () => {
    // El issue declara `\phi` como fase y mathjs lo tiene como razón áurea. Gana lo declarado:
    // quien escribe `\phi = 0` arriba no está pidiendo 1,618.
    igual(params("\\phi = 0"), "\\phi→phi=0");
    assert(Math.abs((evaluarConstante("\\phi") ?? 0) - 1.618) < 0.01, "y sin declarar sigue siendo φ");
  });
});

describe("parámetros · el recorrido del mando", () => {
  test("−10..10 por defecto, que es lo que cubre casi todo lo que se teclea", () => {
    const r = recorridoDe(1);
    igual(`${r.min}..${r.max}`, "-10..10", "recorrido:");
    igual(r.paso, 0.01, "paso:");
    igual(r.pasoGrande, 1, "salto de Shift:");
    igual(r.decimales, 2, "decimales:");
  });

  test("si el valor declarado se sale, el recorrido CRECE hasta contenerlo", () => {
    // Un mando que arranca pegado a su tope no sirve; y recortar en silencio el valor escrito
    // sería peor todavía, porque la curva dejaría de ser la que el autor pidió.
    const r = recorridoDe(37.5);
    igual(`${r.min}..${r.max}`, "-38..38", "contiene al 37,5:");
    const n = recorridoDe(-120);
    igual(`${n.min}..${n.max}`, "-120..120", "y también a un negativo:");
  });

  test("los decimales salen del paso, no de un número clavado", () => {
    igual(recorridoDe(0).decimales, 2, "escala normal:");
    igual(recorridoDe(1000).decimales, 0, "escala grande, paso de 1:");
  });
});

describe("parámetros · un nombre griego es un nombre, no un producto", () => {
  // Sin esto, `alpha` se parte en `a*l*p*h*a` y el panel lo pinta `al{p}h{a}`, que es lo que se
  // veía al declarar el `\alpha` del issue. Es la tabla de átomos del producto implícito.

  test("una letra griega llega entera al compilador", () => {
    igual(insertarProductoImplicito("alpha"), "alpha", "alpha:");
    igual(insertarProductoImplicito("omega"), "omega", "omega:");
    igual(insertarProductoImplicito("2alpha"), "2*alpha", "con coeficiente:");
    igual(insertarProductoImplicito("alpha*x"), "alpha*x", "por una variable:");
  });

  test("las cortas también, y no muerden a las largas", () => {
    // `eta` cabe dentro de `theta`, `beta` y `zeta`: el orden por longitud es lo que lo impide.
    igual(insertarProductoImplicito("theta"), "theta", "theta entera:");
    igual(insertarProductoImplicito("beta"), "beta", "beta entera:");
    igual(insertarProductoImplicito("zeta"), "zeta", "zeta entera:");
    igual(insertarProductoImplicito("eta"), "eta", "y eta suelta:");
    igual(insertarProductoImplicito("xi"), "xi", "xi:");
    igual(insertarProductoImplicito("mu"), "mu", "mu:");
  });

  test("y se pintan como la letra que son", () => {
    igual(exprALatex("alpha"), "\\alpha", "alpha:");
    igual(exprALatex("omega"), "\\omega", "omega:");
    igual(exprALatex("phi"), "\\phi", "la que ya funcionaba:");
  });

  test("lo que NO es griego se sigue partiendo igual que siempre", () => {
    igual(insertarProductoImplicito("xy"), "x*y", "dos variables:");
    igual(insertarProductoImplicito("3xy"), "3*x*y", "con coeficiente:");
    igual(insertarProductoImplicito("xsin(x)"), "x*sin(x)", "función:");
    igual(insertarProductoImplicito("2e5"), "2e5", "notación científica:");
  });
});

describe("parámetros · la sustitución", () => {
  const uno = separarParametros("A = 3").parametros;

  test("`Ax` ES el producto A·x, así que se sustituye dentro", () => {
    // Aquí no existen los nombres de varias letras: el producto implícito parte toda secuencia
    // de letras en átomos. Preguntar «¿va seguido de letra?» dejaba `Ax` sin sustituir —la forma
    // más natural de escribirlo— y el bloque salía velado como «Indeterminada».
    igual(sustituirParametros("Ax", uno), "(3)x", "pegado a la variable:");
    igual(sustituirParametros("Ax^2", uno), "(3)x^2", "con exponente:");
    igual(sustituirParametros("Ab + BA", uno), "(3)b + B(3)", "y a cualquier otra letra:");
    igual(sustituirParametros("A\\sin x", uno), "(3)\\sin x", "delante de un comando:");
    igual(sustituirParametros("x + A", uno), "x + (3)", "al final:");
  });

  test("pero NO dentro de un átomo, que sí es un nombre entero", () => {
    const a = separarParametros("a = 5").parametros;
    igual(sustituirParametros("a\\tan x", a), "(5)\\tan x", "el suyo:");
    igual(sustituirParametros("tan(x)", a), "tan(x)", "dentro de una función, no:");
    igual(sustituirParametros("alpha", a), "alpha", "dentro de una griega, no:");
    igual(sustituirParametros("tau", a), "tau", "ni de una constante:");
    const p = separarParametros("P = 1").parametros;
    igual(sustituirParametros("Pi + P", p), "Pi + (1)", "`P` no parte la Π:");
  });

  test("un nombre con barra no se come al comando parecido", () => {
    const alpha = separarParametros("\\alpha = 2").parametros;
    igual(sustituirParametros("\\alpha x", alpha), "(2) x", "el suyo:");
    igual(sustituirParametros("\\alphax", alpha), "\\alphax", "pegado, no:");
    const pi = separarParametros("pi = 3").parametros;
    igual(sustituirParametros("\\pi + pi", pi), "\\pi + (3)", "`pi` no toca `\\pi`:");
  });

  test("el valor va entre paréntesis, y eso no es cosmética", () => {
    const neg = separarParametros("A = -2").parametros;
    igual(sustituirParametros("x^A", neg), "x^(-2)", "un negativo sin paréntesis rompería x^A");
    igual(sustituirParametros("A\\sin x", neg), "(-2)\\sin x", "y el producto implícito sigue:");
  });

  test("los valores actuales del deslizador ganan al declarado", () => {
    const ps = separarParametros("A = 1\nB = 2").parametros;
    const ahora = new Map([["A", 7]]);
    igual(sustituirParametros("A + B", ps, ahora), "(7) + (2)", "A movido, B en su valor inicial");
  });

  test("el bloque del issue, sustituido entero", () => {
    const { parametros, source } = separarParametros(
      "A = 1\n\\alpha = 1\n\\phi = 0\nB = 2\nf(x) = A\\sin (\\alpha x + \\phi) + B"
    );
    igual(
      sustituirParametros(source, parametros),
      "f(x) = (1)\\sin ((1) x + (0)) + (2)"
    );
  });

  test("sin parámetros, la expresión sale idéntica", () => {
    igual(sustituirParametros("A\\sin x", []), "A\\sin x");
  });
});

describe("parámetros · BUG-001: un valor que indefiniza la fórmula", () => {
  // Con `A = 0`, `Ax^{A-1}` es `0·x^{-1}` (indefinida en x=0) y `Ax^{A}` es `0·x^0`
  // (0^0 indeterminada en el origen). El bug: la sustitución escribe los valores entre
  // paréntesis, el exponente llega como `(0)-1` y el lector de dominio no lo plegaba —
  // así que el guardián daba por buena la reducción a la constante `0`, que rellena el
  // agujero del origen, y el bloque graficaba una recta `y=0` que no es la función.
  // Lo tecleado A MANO (`0x^{-1}`) siempre se comportó bien: la regresión era del formato
  // `(valor)` que introdujo v1.4.0.

  /** La fórmula del bloque con los valores declarados puestos y normalizada, como llega
   *  al compilador (`construirObjeto.norm`). */
  const sustituida = (src: string): string => {
    const { parametros, source } = separarParametros(src);
    return insertarProductoImplicito(normalizarEntrada(sustituirParametros(source.trim(), parametros)));
  };

  test("los dos bloques de la reproducción, sustituidos", () => {
    igual(sustituirParametros("Ax^{A-1}", separarParametros("A = 0").parametros), "(0)x^{(0)-1}");
    igual(sustituirParametros("Ax^{A}", separarParametros("A = 0").parametros), "(0)x^{(0)}");
  });

  test("el guardián ya NO da por buena la reducción a la constante 0", () => {
    assert(!mismaFuncion("0", sustituida("Ax^{A-1}\nA=0")), "0·x^{-1} difiere de 0 en x=0");
    assert(!mismaFuncion("0", sustituida("Ax^{A}\nA=0")), "0·x^0 difiere de 0 en x=0");
  });

  test("Simplificar conserva la estructura, igual que lo tecleado a mano", () => {
    const p = separarParametros("A = 0").parametros;
    // Del slider: la forma `(valor)` sobrevive a Simplificar…
    igual(simplificarEcuaciones([sustituirParametros("Ax^{A-1}", p)])[0], "(0)*x^((0)-1)");
    igual(simplificarEcuaciones([sustituirParametros("Ax^{A}", p)])[0], "(0)*x^((0))");
    // …exactamente como la misma forma tecleada directamente, que siempre se conservó.
    igual(simplificarEcuaciones(["0x^{-1}"])[0], "0*x^(-1)");
  });

  test("la función compilada tiene su agujero en el origen, y cero fuera", () => {
    for (const src of ["Ax^{A-1}\nA=0", "Ax^{A}\nA=0"]) {
      const f = compilarFuncion(sustituida(src), "x");
      assert(Number.isNaN(f(0) as number), `${src}: f(0) es NaN`);
      igual(f(2) as number, 0, `${src}: f(2) = 0`);
      igual(f(-2) as number, 0, `${src}: f(-2) = 0`);
      igual(f(0.5) as number, 0, `${src}: f(0.5) = 0`);
    }
  });

  test("misma conducta que la forma tecleada directamente (paridad)", () => {
    const conSlider = compilarFuncion(sustituida("Ax^{A-1}\nA=0"), "x");
    const aMano = compilarFuncion("0*x^(-1)", "x");
    igual(Number.isNaN(conSlider(0) as number), Number.isNaN(aMano(0) as number), "f(0):");
    igual(conSlider(3), aMano(3), "f(3):");

    const conSliderB = compilarFuncion(sustituida("Ax^{A}\nA=0"), "x");
    const aManoB = compilarFuncion("0*x^0", "x");
    igual(Number.isNaN(conSliderB(0) as number), Number.isNaN(aManoB(0) as number), "f(0) caso B:");
  });

  test("0·x^{-1} se dibuja conservando el hueco; 0·x^0 se vela Indeterminada", () => {
    // El muestreo de `clasificarDegenerada` ve reales (ceros) y se queda callado: la decisión
    // la toma `degeneradaPorSingularidad`, que ve la constante con el dominio roto en un
    // punto. La rota por COCIENTE (`0·x^{-1}`) SE DIBUJA —el trazado deja el origen fuera—;
    // la de 0^0 (`0·x^0`) es la única que se vela (Indeterminada).
    for (const src of ["Ax^{A-1}\nA=0", "Ax^{A}\nA=0"]) {
      const n = sustituida(src);
      const f = compilarFuncion(n, "x");
      igual(clasificarDegenerada(f), null, `${src}: el muestreo solo no basta`);
    }
    igual(degeneradaPorSingularidad(sustituida("Ax^{A-1}\nA=0"), compilarFuncion(sustituida("Ax^{A-1}\nA=0"), "x")),
      null, "0·x^{-1}: se dibuja");
    igual(degeneradaPorSingularidad(sustituida("Ax^{A}\nA=0"), compilarFuncion(sustituida("Ax^{A}\nA=0"), "x"))?.etiqueta,
      "Indeterminada", "0·x^0: vela");
  });

  test("la decisión llega por el camino REAL del bloque (degeneradaDeEcuacion)", () => {
    // La misma pregunta que hace el host, sobre la ecuación YA SUSTITUIDA.
    const p = separarParametros("A = 0").parametros;
    igual(degeneradaDeEcuacion(sustituirParametros("Ax^{A-1}", p)), null, "0·x^{-1}: dibuja");
    igual(degeneradaDeEcuacion(sustituirParametros("Ax^{A}", p))?.etiqueta, "Indeterminada", "0·x^0: vela");
  });

  test("NO REGRESIÓN: lo que siempre se dibujó sigue dibujándose", () => {
    const sinVelo = (expr: string): string | undefined =>
      degeneradaPorSingularidad(expr, compilarFuncion(expr, "x"))?.etiqueta;
    igual(sinVelo("1/x"), undefined, "el polo de 1/x es una asíntota, no un velo");
    igual(sinVelo("tan(x)"), undefined, "tan no tiene condiciones leíbles: sin velo");
    igual(sinVelo("sqrt(x)"), undefined, "la frontera de una raíz SÍ existe");
    igual(sinVelo("(x^2 - 1)/(x - 1)"), undefined, "agujero removable NO constante: se dibuja");
    igual(sinVelo("5/(x - 5)"), undefined, "el polo del deslizador también es asíntota");
    igual(sinVelo("x^2"), undefined, "un polinomio no se vela");
  });

  test("la indeterminación PURA sí se vela: `y = 0^0` es Indeterminada", () => {
    igual(clasificarDegenerada(compilarFuncion("0^0", "x"))?.etiqueta, "Indeterminada");
  });
});

describe("parámetros · un 0^0 REMOVIBLE no es velo (x^0 se dibuja y=1)", () => {
  // Con `A = 1`, `Ax^{A-1}` es `1·x^0`: la constante c = 1 con un único punto roto (x=0)
  // cuya forma es 0^0. La expresión ES algebraicamente la función c —su extensión continua
  // en el roto es c·1 = c—, así que velar el bloque como «Indeterminada» (lo que hacía el
  // clasificador de singularidades de v2.0.2) fabricaba una degeneración donde no la hay.
  // Regla: `c·u^0` con c ≠ 0 se dibuja; el velo queda solo para `0·u^0` (el BUG-001: en el
  // origen hay de verdad 0^0, y simplificar a 0 rellenaría un agujero que la expresión
  // no afirma). Una constante no es una extensión de otra forma rota: la división anulada
  // y el exponente negativo siguen velándose.

  test("EL CASO: Ax^(A-1) con A=1 es x^0 → la recta y=1, no un velo", () => {
    const p = separarParametros("A = 1").parametros;
    const sust = sustituirParametros("Ax^{A-1}", p);
    igual(sust, "(1)x^{(1)-1}", "sustitución:");
    igual(degeneradaDeEcuacion(sust), null, "el bloque se dibuja:");
    const f = compilarFuncion(insertarProductoImplicito(normalizarEntrada(sust)), "x");
    igual(f(-2) as number, 1, "f(-2):");
    igual(f(0.5) as number, 1, "f(0.5):");
    igual(f(3) as number, 1, "f(3):");
  });

  test("paridad: la regla es sobre FORMAS rotas, no sobre la letra A", () => {
    const sinVelo = (expr: string): string | undefined =>
      degeneradaPorSingularidad(expr, compilarFuncion(expr, "x"))?.etiqueta;
    igual(sinVelo("x^0"), undefined, "x^0:");
    igual(sinVelo("1*x^0"), undefined, "1*x^0:");
    igual(sinVelo("2*x^0"), undefined, "2*x^0:");
    // El BUG-001 sigue velado: con c = 0 el «c·1 = c» no es una extensión, es un invento.
    igual(sinVelo("0*x^0"), "Indeterminada", "0*x^0:");
  });

  test("Ax^A con A=1 es x¹: recta de verdad, sin agujero", () => {
    const p = separarParametros("A = 1").parametros;
    const sust = sustituirParametros("Ax^{A}", p);
    igual(sust, "(1)x^{(1)}", "sustitución:");
    igual(degeneradaDeEcuacion(sust), null, "el bloque se dibuja:");
    const f = compilarFuncion(insertarProductoImplicito(normalizarEntrada(sust)), "x");
    igual(f(0) as number, 0, "f(0):");
    igual(f(2) as number, 2, "f(2):");
  });

  test("A=0: 0·x^0 sigue velando (BUG-001); 0·x^{-1} se dibuja conservando el hueco", () => {
    const p = separarParametros("A = 0").parametros;
    igual(degeneradaDeEcuacion(sustituirParametros("Ax^{A-1}", p)), null, "0·x^{-1}: se dibuja");
    igual(degeneradaDeEcuacion(sustituirParametros("Ax^{A}", p))?.etiqueta, "Indeterminada", "0·x^0: vela");
  });

  test("la indeterminación REAL sigue viva: cocientes y potencias por cero", () => {
    igual(degeneradaDeEcuacion("1/0")?.etiqueta, "Indefinida", "1/0:");
    igual(degeneradaDeEcuacion("0/0")?.etiqueta, "Indeterminada", "0/0:");
    igual(degeneradaDeEcuacion("0^(-1)")?.etiqueta, "Indefinida", "0^(-1):");
    igual(degeneradaDeEcuacion("1/x"), null, "el polo de 1/x se dibuja:");
  });
});

describe("parámetros · dominio: una constante con agujero se dibuja conservando el hueco", () => {
  // `Ax^{ceil(A-1)}` con A = 0 es `(0)x^{ceil((0)-1)}` = `0·x^{-1}` = `0/x`: vale 0 en todo su
  // dominio, pero en x=0 no existe (`0/0`). El lector de dominio NO pliega el exponente
  // funcional (`ceil((0)-1)` no es una constante que sepa evaluar), así que no emite ninguna
  // condición. La función sigue siendo `defined(x) ⇔ x ≠ 0` con `value(x) = 0`, y ESO es lo
  // que hay que conservar: no un velo que marque todo un "intervalo" de indefinición.
  //
  // Regla (igual para `0/x` y `0·x^{-1}`): la constante con agujeros AISLADOS se DIBUJA y el
  // trazado deja fuera cada punto sin valor —la recta y=0 con el origen fuera. Lo que la
  // muestra ve en un TRAMO (la frontera de `0·sqrt(1−x²)` fuera de [−1,1]) no es un agujero:
  // es el dominio legítimo de la curva, que se dibuja recortada como `sqrt(1−x²)` sola.
  // El ÚNICO velo que queda es el 0^0 con la constante en cero (BUG-001): `0·x^0`.

  /** La fórmula del bloque con los valores declarados puestos y normalizada. */
  const sustituida = (src: string): string => {
    const { parametros, source } = separarParametros(src);
    return insertarProductoImplicito(normalizarEntrada(sustituirParametros(source.trim(), parametros)));
  };
  /** El velo de una función de x, o undefined si se dibuja. */
  const sinVelo = (expr: string): string | undefined =>
    degeneradaPorSingularidad(expr, compilarFuncion(expr, "x"))?.etiqueta;

  test("EL CASO: Ax^ceil(A-1) con A=0 es 0/x: defined(x)⇔x≠0, value(x)=0", () => {
    const n = sustituida("Ax^{ceil(A-1)}\nA=0");
    igual(n, "(0)*x^(ceil((0)-1))", "sustitución:");
    const f = compilarFuncion(n, "x");
    igual(clasificarDegenerada(f), null, "el muestreo ve los ceros: graficable");
    igual(degeneradaPorSingularidad(n, f), null, "la singularidad NO se vela:");
    igual(degeneradaDeEcuacion(sustituirParametros("Ax^{ceil(A-1)}", separarParametros("A = 0").parametros)),
      null, "por el camino real del bloque: se dibuja;");
    // Los valores CONCRETOS de la verificación manual: solo x=0 no existe.
    for (const x of [-1, -0.5, -0.1, 0.1, 0.5, 0.99, 1, 2]) {
      igual(f(x), 0, `f(${x}):`);
    }
    igual(Number.isNaN(f(0) as number), true, "f(0) no existe (0/0):");
  });

  test("el mismo trazo para la familia floor (mismo 0/x)", () => {
    const n = sustituida("Ax^{floor(A-1)}\nA=0");
    igual(n, "(0)*x^(floor((0)-1))", "sustitución:");
    const f = compilarFuncion(n, "x");
    igual(degeneradaPorSingularidad(n, f), null, "se dibuja:");
    for (const x of [-1, -0.1, 0.1, 0.5, 0.99, 2]) igual(f(x), 0, `f(${x}):`);
    igual(Number.isNaN(f(0) as number), true, "y el hueco sigue en x=0:");
  });

  test("0/x y 0*x^(-1) explícitas se dibujan igual, con el hueco en 0", () => {
    igual(degeneradaDeEcuacion("0/x"), null, "0/x:");
    igual(degeneradaDeEcuacion("0*x^(-1)"), null, "0*x^(-1):");
    const f = compilarFuncion("0/x", "x");
    igual(f(0.1) as number, 0, "0/0.1:");
    igual(f(0.5) as number, 0, "0/0.5:");
    igual(f(0.99) as number, 0, "0/0.99:");
    igual(Number.isNaN(f(0) as number), true, "0/0:");
  });

  test("la regla no es del floor: vale para cualquier hueco que la muestra pise", () => {
    igual(sinVelo("0/(x-3)"), undefined, "0/(x−3): se dibuja con su agujero en 3");
    igual(sinVelo("0*(x-2)^(floor(-1))"), undefined, "potencia de exponente funcional:");
  });

  test("el BUG-001 sigue velado: 0·x^0 es 0^0 de verdad (Indeterminada)", () => {
    igual(sinVelo("0*x^0"), "Indeterminada", "0*x^0:");
    igual(degeneradaDeEcuacion("0*x^0")?.etiqueta, "Indeterminada", "por el bloque:");
  });

  test("lo REALMENTE indefinido no se toca: 0^(-1), 0/0, 1/0, tan(90°)", () => {
    igual(degeneradaDeEcuacion("0^(-1)")?.etiqueta, "Indefinida", "0^(-1):");
    igual(degeneradaDeEcuacion("0/0")?.etiqueta, "Indeterminada", "0/0:");
    igual(degeneradaDeEcuacion("1/0")?.etiqueta, "Indefinida", "1/0:");
    igual(degeneradaDeEcuacion("tan(90)")?.etiqueta, "Indefinida", "tan(90°):");
  });

  test("la FRONTERA de un dominio en intervalo no es un agujero: se dibuja", () => {
    igual(sinVelo("0*sqrt(1-x^2)"), undefined, "0·sqrt(1−x²): recortada a [−1,1]");
    igual(sinVelo("0*sqrt(1-x^2)*x"), undefined, "y con su factor:");
    igual(sinVelo("0*sqrt(x)"), undefined, "0·sqrt(x): recortada a x≥0");
    igual(sinVelo("0*sin(x)"), undefined, "0·sin(x): sin agujeros, recta y=0");
    igual(sinVelo("x-x"), undefined, "x−x: recta y=0");
    igual(sinVelo("5"), undefined, "y la constante 5 sigue siendo una recta");
  });

  test("NO REGRESIÓN: el 0^0 removible sigue dibujándose (Ax^(A-1), A=1)", () => {
    igual(degeneradaDeEcuacion(sustituirParametros("Ax^{A-1}", separarParametros("A = 1").parametros)),
      null, "x^0 se dibuja y=1:");
  });
});

describe("parámetros · polos trigonométricos en valores exactos (BUG-001, familia tan)", () => {
  // `tan(A)` con `A = 90`: el parser lee el argumento numérico de una trigonométrica directa
  // en GRADOS (`tan(90)` → `tan(90·pi/180)`), y en coma flotante `Math.tan(pi/2)` no es
  // infinito sino el residuo 1.633e16 — un valor que no existe, presentado como número. El
  // bloque graficaba una recta `y=1.63e16` fuera de la vista en vez de velarse. La arreglo
  // está en la EVALUACIÓN (polos honestos: ±Infinity en el polo, cero exacto en el cero),
  // porque con eso el clasificador de siempre —«algún ±∞ → Indefinida»— hace el resto, y
  // también cubre los casos no constantes (`tan(A)·x` con A=90 es Infinity·x).

  /** El bloque del reporte, con el valor del deslizador puesto. */
  const bloque = (formula: string, decl: string): string => {
    const { parametros, source } = separarParametros(`${formula}\n${decl}`);
    return insertarProductoImplicito(
      normalizarEntrada(sustituirParametros(source.trim(), parametros))
    );
  };

  test("EL CASO: `tan(A)` con A=90 se vela como Indefinida", () => {
    igual(degeneradaDeEcuacion(bloque("tan(A)", "A=90"))?.etiqueta, "Indefinida");
  });

  test("la familia entera de polos exactos, en grados y en radianes", () => {
    for (const expr of [
      "tan(90)", "tan(-90)", "tan(270)", "tan(pi/2)",
      "sec(90)", "sec(pi/2)", "csc(180)", "csc(pi)",
      "cot(180)", "cot(0)", "cot(pi)",
      "1/cos(pi/2)", "1/sin(pi)",
    ]) {
      igual(
        degeneradaDeEcuacion(expr)?.etiqueta, "Indefinida", `${expr}:`
      );
    }
  });

  test("un polo multiplicado no se cuela: `tan(A)·x` con A=90 tampoco se dibuja", () => {
    igual(degeneradaDeEcuacion(bloque("tan(A)x", "A=90"))?.etiqueta, "Indefinida");
  });

  test("los ceros exactos son cero: sin(pi) y cos(pi/2) valen 0", () => {
    const f = compilarFuncion("sin(pi)", "x");
    igual(f(0) as number, 0, "sin(pi):");
    const g = compilarFuncion("cos(pi/2)", "x");
    igual(g(0) as number, 0, "cos(pi/2):");
  });

  test("NO REGRESIÓN: lo legítimo cerca del polo no se toca", () => {
    // `tan(x)` es una función con asíntotas: se dibuja, no se vela.
    igual(degeneradaDeEcuacion("tan(x)"), null, "tan(x):");
    // A dos centésimas del polo el valor es legítimo (≈5729): recta dibujable.
    igual(degeneradaDeEcuacion("tan(89.99)"), null, "tan(89.99):");
    // Y un argumento que no es el polo evalúa lo suyo.
    igual(compilarFuncion("tan(1.57)", "x")(0) as number, Math.tan(1.57), "tan(1.57):");
    igual(compilarFuncion("sin(x)", "x")(1) as number, Math.sin(1), "sin(x) en 1:");
    igual(compilarFuncion("cos(x)", "x")(0) as number, 1, "cos(0):");
  });

  test("un polo no es una constante declarable", () => {
    igual(evaluarConstante("tan(90)"), null, "A = tan(90) no declara nada:");
    aprox(evaluarConstante("tan(45)") ?? NaN, 1, 1e-12, "y tan(45) sigue siendo 1:");
  });
});


describe("parámetros · coherencia de raíces al cruzar cero",()=>{
 test("la raíz del exponente vivo no recupera valores fuera del dominio",()=>{
  const entrada=separarParametros(String.raw`\sqrt[a]{x^{a}}`+"\na=2");
  for(const a of [2,-2.5,-3,-2,-1.5,-1,-.5,0,.5,1,1.5,2,2.5,3,-2.5,2]){
   const s=insertarProductoImplicito(normalizarEntrada(sustituirParametros(entrada.source,entrada.parametros,new Map([["a",a]]))));
   const nativa=compilarFuncion(s,"x"),referencia=compilarExpresion(s);
   for(const x of [-4,-1,-.125,0,.125,1,4]){
    const esperado=a===0||x===0&&a<0||x<0&&!Number.isInteger(a)?NaN:x<0&&a%2===0?-x:x;
    for(const v of [nativa(x),referencia({x})])if(Number.isNaN(esperado))assert(typeof v!=="number"||Number.isNaN(v),`a=${a}, x=${x}: ${String(v)}`);else aprox(v as number,esperado,1e-12,`a=${a}, x=${x}`);
   }
  }
 });
 test("una raíz recíproca no borra fallos de logaritmos ni otras raíces",()=>{
  for(const s of ["nthRoot(x^(-2.5),-2.5)","nthRoot(sqrt(x),-2)","nthRoot(log(x),-2)","nthRoot(1/(x-x),-2)"]){
   const a=compilarExpresion(s),b=compilarFuncion(s,"x");
   for(const f of [()=>a({x:-1}),()=>b(-1)])assert(Number.isNaN(f()),s);
  }
 });
});
