// ─────────────────────────────────────────────
// tests · Integrales con parámetros declarados: `a = …` + `\int_{a}^{b} …`
// ─────────────────────────────────────────────
//
// La frontera de QUIÉN es cada línea de un bloque _integral. Dos fallos distintos comparten la
// misma causa —dos formas de leer la misma nota— y aquí se fija cada uno por su lado:
//
//   1. QUÉ nombres reserva el bloque. En la forma por líneas, `a = 0` / `b = 2` SON los límites
//      (`parsearLineas` los lee del source), así que no pueden ser parámetros. En notación
//      LaTeX los límites van dentro de `\int_{a}^{b}`: ahí una línea `a = \sqrt{3/4}` es una
//      DECLARACIÓN, y reservarla la dejaba fuera del parámetro —sin sustituir, sin deslizador,
//      con el valor que el autor escribió tirado en una línea suelta—.
//   2. DÓNDE termina la integral. El diferencial `dx` cierra el operador; lo que va debajo no es
//      integrando. Anclado al FINAL del source, unas líneas de declaración pegadas debajo se
//      comían el integrando, salían con un `=`, la guarda de `esIntegrandoValido` las rechazaba
//      y el bloque entero se velaba con «integrando no válido».
//
// Ambos caminos se prueban por la MISMA ruta que usa el host (`MotorExperimental.process`):
// separar parámetros → sustituir → extraer la integral → clasificar → área.

import { describe, test, igual, assert, aprox } from "../runner";
import { separarParametros, sustituirParametros, renombrarParametros } from "../../src/engine/parsing/parametros";
import { derivadaLatex } from "../../src/solver/derivar";
import { dividirEcuaciones } from "../../src/engine/parsing/dividirEcuaciones";
import {
  extraerIntegral, evaluarLimite, nombresReservadosIntegral, notacionLatex,
  integralOperadorLatex, integralPrimitivaLatex, type Integral,
} from "../../src/solver/integral";
import {
  evaluarArea, cuerpoAreaLatexExacto,
} from "../../src/host/analysis/areaIntegral";
import { clasificarBloque } from "../../src/host/analysis/clasificacion";
import { agruparPorFrame } from "../../src/host/ui/agruparPorFrame";
import { compilarFuncion } from "../../src/algebra/evaluador";
import { normalizarEntrada } from "../../src/algebra/parser";
import { insertarProductoImplicito } from "../../src/engine/parsing/productoImplicito";

/** Lo que hace `MotorExperimental.process` con la entrada, en orden y sin DOM. */
interface Bloque {
  /** Las líneas que ve el PANEL (los nombres, como los escribió el autor). */
  readonly escrito: string;
  /** El source con los valores ya puestos, que es lo que ven el motor y el panel de cálculo. */
  readonly fuente: string;
  readonly parametros: ReadonlyArray<{ nombre: string; valor: number }>;
  readonly integral: Integral | null;
}
function montar(source: string): Bloque {
  const { parametros, source: escrito } = separarParametros(source, nombresReservadosIntegral(source));
  const valores = new Map(parametros.map((p) => [p.nombre, p.valor] as const));
  const fuente = sustituirParametros(escrito, parametros, valores);
  return { escrito, fuente, parametros, integral: extraerIntegral(fuente) };
}

/** La misma pregunta que hace el velo del plano (`clasificarBloque`, con el integrando ya
 *  sustituido como única fuente graficada, igual que en `MotorExperimental`). */
function velo(source: string): string | null {
  const { fuente, integral } = montar(source);
  const d = clasificarBloque(
    integral ? [integral.integrando] : [],
    { sistema: false, derivada: false, integral: true },
    fuente,
  );
  return d ? d.etiqueta : null;
}

// La entrada real que reportó el usuario: LaTeX arriba, declaraciones debajo.
const ENTRADA = [
  "\\int_{a}^{b} \\frac{c\\left(1-o\\right)}{\\left(b^{1-o}-a^{1-o}\\right)x^{o}}\\,dx",
  "",
  "a=\\sqrt{\\frac{3}{4}}",
  "b=\\sqrt{5}",
  "c=64",
  "o=2",
].join("\n");

describe("integral · denominadores constantes desarrollados", () => {
  for (const [id, b, coef, potencia, primitiva] of [
    [65, 4, 3.75, 1.5, String.raw`\left[\frac{5x\sqrt{x}}{16-4\sqrt{2}}\right]_{2}^{4}`],
    [71, 6, 6.25, 2.5, String.raw`\left[\frac{5x^{2}\sqrt{x}}{72\sqrt{6}-8\sqrt{2}}\right]_{2}^{6}`],
  ] as const) {
    test(`caso ${id}: Barrow desarrollado y valor exacto 5/2`, () => {
      const input = String.raw`\int_{2}^{${b}} \frac{${coef}}{(${b}^{${potencia}}-2^{${potencia}})x^{${1-potencia}}} \, dx`;
      igual(integralPrimitivaLatex(input), primitiva);
      const valor = cuerpoAreaLatexExacto(input);
      igual(valor.conector, "=");
      igual(valor.cuerpo, String.raw`\frac{5}{2}`);
    });
  }
  for (const [id, a, b, coef, potencia, numerador, denominador] of [
    [1, 3, 7, 10.5, 3.5, String.raw`21x^{2}\sqrt{x}`, String.raw`686\sqrt{7}-54\sqrt{3}`],
    [11, 4, 5, 3.5, 3.5, String.raw`7x^{2}\sqrt{x}`, String.raw`250\sqrt{5}-256`],
    [12, 2, 4, 12.5, 2.5, String.raw`25x\sqrt{x}`, String.raw`64-8\sqrt{2}`],
    [20, 4, 7, 7.5, 1.5, String.raw`15\sqrt{x}`, String.raw`14\sqrt{7}-16`],
    [65, 2, 4, 3.75, 1.5, String.raw`15\sqrt{x}`, String.raw`32-8\sqrt{2}`],
    [69, 4, 5, 12.5, 2.5, String.raw`25x\sqrt{x}`, String.raw`50\sqrt{5}-64`],
    [71, 2, 6, 6.25, 2.5, String.raw`25x\sqrt{x}`, String.raw`144\sqrt{6}-16\sqrt{2}`],
  ] as const) {
    test(`caso ${id}: operador exacto con el factor distribuido`, () => {
      const input = String.raw`\int_{${a}}^{${b}} \frac{${coef}}{(${b}^{${potencia}}-${a}^{${potencia}})x^{${1-potencia}}} \, dx`;
      igual(integralOperadorLatex(input), String.raw`\int_{${a}}^{${b}} \frac{${numerador}}{${denominador}}\,dx`);
      // El área usa la entrada original; la preferencia visual conserva su valor.
      igual(cuerpoAreaLatexExacto(input).cuerpo, coef/potencia === 2.5 ? String.raw`\frac{5}{2}` : String(coef/potencia));
    });
  }
});

describe("integral parametrizada · coeficientes radicales exactos", () => {
  const funcion = (latex: string) => compilarFuncion(insertarProductoImplicito(normalizarEntrada(latex)), "x");
  const fuente = (a: string, b: string, c: number, o: number) => montar([
    String.raw`\int_{a}^{b} \frac{c(1-o)}{(b^{1-o}-a^{1-o})x^o}\,dx`,
    `a=${a}`, `b=${b}`, `c=${c}`, `o=${o}`,
  ].join("\n")).fuente;

  test("el ejemplo literal y las declaraciones dan la fracción racionalizada y la primitiva", () => {
    const literal = String.raw`\int_{\sqrt{3/4}}^{\sqrt{5}} \frac{64(1-2)}{\left((\sqrt{5})^{1-2}-(\sqrt{3/4})^{1-2}\right)x^{2}}\,dx`;
    for (const input of [literal, montar(ENTRADA).fuente]) {
      // El orden de los sumandos es libre; se exige la forma desarrollada,
      // el denominador racional y los límites exactos escritos por el usuario.
      const op = integralOperadorLatex(input);
      assert([
        String.raw`\int_{\frac{\sqrt{3}}{2}}^{\sqrt{5}} \frac{640\sqrt{3}+192\sqrt{5}}{17x^{2}}\,dx`,
        String.raw`\int_{\frac{\sqrt{3}}{2}}^{\sqrt{5}} \frac{192\sqrt{5}+640\sqrt{3}}{17x^{2}}\,dx`,
      ].includes(op), op);
      const primitiva = integralPrimitivaLatex(input);
      assert(primitiva !== null && primitiva.includes("{17x}") && !primitiva.includes("^{-1}"), String(primitiva));
      igual(cuerpoAreaLatexExacto(input).cuerpo, "64");
    }
  });

  test("otros exponentes y radicales reducen coeficientes sin aproximarlos", () => {
    for (const [a,b,c,o,esperada] of [
      ["sqrt(2)","sqrt(3)",5,2,String.raw`\frac{10\sqrt{3}+15\sqrt{2}}{x^{2}}`],
      ["sqrt(2)","sqrt(3)",5,3,String.raw`\frac{60}{x^{3}}`],
      ["sqrt(2)","sqrt(3)",5,4,String.raw`\frac{360\sqrt{3}+810\sqrt{2}}{19x^{4}}`],
      ["sqrt(1/2)","sqrt(7/3)",2.5,2,String.raw`\frac{5\sqrt{21}+35\sqrt{2}}{22x^{2}}`],
    ] as const) {
      const tex = integralOperadorLatex(fuente(a,b,c,o));
      assert(tex.includes(esperada), tex);
    }
  });

  test("coeficientes radicales grandes conservan la forma exacta compacta", () => {
    // Regresión: el operador dejaba la integral cruda cuando el guard exacto
    // agotaba su presupuesto de operaciones antes de probar la identidad.
    const input = montar([
      String.raw`\int_{a}^{b} \frac{c\left(1-d\right)}{\left(b^{1-d}-a^{1-d}\right)x^{d}}`,
      String.raw`a=\sqrt{3}`,
      String.raw`b=\frac{3\sqrt{42}}{5}`,
      String.raw`c=\frac{6\sqrt{69}}{69}+\frac{2\sqrt{2}}{3}`,
      String.raw`d=5`,
    ].join("\n")).fuente;
    igual(integralOperadorLatex(input),
      String.raw`\int_{\sqrt{3}}^{\frac{3\sqrt{42}}{5}} \frac{1143072\sqrt{69}+8763552\sqrt{2}}{350773x^{5}}\,dx`);
  });

  const limites = [
    ["sqrt(3/4)", "sqrt(5)"], ["sqrt(2)", "sqrt(3)"],
    ["sqrt(1/2)", "sqrt(7/3)"], ["sqrt(5)", "sqrt(3/4)"],
    ["-sqrt(5)", "-sqrt(3/4)"],
  ];
  for (const [a,b] of limites) for (const o of [-3,-2,-1,0,2,3,4,5]) {
    const c = o % 2 === 0 ? 2.5 : -3;
    test(`operador y Barrow equivalentes: a=${a}, b=${b}, c=${c}, o=${o}`, () => {
      const input = fuente(a,b,c,o), A = evaluarLimite(a)!, B = evaluarLimite(b)!;
      const tex = integralOperadorLatex(input), mostrada = extraerIntegral(tex);
      assert(mostrada !== null && !/_lmathConstante|\d\.\d{7}/.test(tex), tex);
      const f = funcion(mostrada!.integrando);
      const coef = c*(1-o)/(B**(1-o)-A**(1-o));
      for (let i = 0; i <= 6; i++) {
        const x = A+(B-A)*i/6, esperado = coef/x**o;
        aprox(Number(f(x)), esperado, 1e-10*Math.max(1,Math.abs(esperado)), tex);
      }
      if (o > 0) assert(!Number.isFinite(f(0)), "el polo en cero permanece: " + tex);
      const primitiva = integralPrimitivaLatex(input);
      assert(primitiva !== null, input);
      const cuerpo = primitiva!.match(/^\\left\[(.*)\\right\]_/);
      assert(cuerpo !== null, primitiva!);
      const F = funcion(cuerpo![1]);
      aprox(Number(F(B))-Number(F(A)), c, 1e-9, primitiva!);
      const x = (A+B)/2, h = 1e-5;
      aprox((Number(F(x+h))-Number(F(x-h)))/(2*h), coef/x**o,
        1e-7*Math.max(1,Math.abs(coef/x**o)), primitiva!);
      const area = evaluarArea(input);
      assert(area?.tipo === "valor", input);
      if (area?.tipo === "valor") aprox(area.valor,c,1e-9,input);
    });
  }

  test("o=1, límites iguales y radicales no reales conservan la indeterminación", () => {
    for (const input of [fuente("sqrt(2)","sqrt(3)",5,1),
      fuente("sqrt(2)","sqrt(2)",5,2),
      String.raw`\int_1^2 1/(sqrt(-3)^2*x^2)\,dx`]) {
      const mostrada = extraerIntegral(integralOperadorLatex(input));
      assert(mostrada !== null && !Number.isFinite(funcion(mostrada.integrando)(1.5)), input);
      igual(integralPrimitivaLatex(input), null);
      assert(evaluarArea(input)?.tipo === "etiqueta", input);
    }
  });
});

describe("integral parametrizada · qué nombre reserva el bloque", () => {
  test("en notación LaTeX, a y b NO se reservan: son declaraciones", () => {
    // Es la regla nueva: los límites ya están escritos dentro de \int_{a}^{b}, así que una
    // línea `a = …` sobra como límite y tiene que convertirse en parámetro.
    igual([...nombresReservadosIntegral("\\int_{a}^{b}x^{2}\\,dx")].sort().join(","), "x,y");
    assert(notacionLatex("\\int_{a}^{b}x^{2}\\,dx"), "se lee como LaTeX");
    assert(notacionLatex("\\in_{a}^{b}x^{2}\\,dx"), "el desliz \\in_ también");
  });

  test("en la forma por líneas, a y b SON los límites y se quedan para el bloque", () => {
    const src = "f(x) = x^2\na = 0\nb = 2";
    igual([...nombresReservadosIntegral(src)].sort().join(","), "a,b,x,y");
    const { parametros, source } = separarParametros(src, nombresReservadosIntegral(src));
    igual(parametros.length, 0, "ninguna línea es parámetro:");
    igual(extraerIntegral(source)!.a, "0", "y el límite a sigue ahí");
    igual(extraerIntegral(source)!.b, "2", "y el límite b también");
  });

  test("la variable del diferencial se reserva… y solo ella", () => {
    // `\int f(t)\,dt` reserva `t` (un parámetro llamado `t` se comería la variable de
    // integración), pero NO `a`/`b`: en notación LaTeX siguen siendo declaraciones.
    const reservas = [...nombresReservadosIntegral("\\int_{0}^{1} t^{2}\\,dt")].sort().join(",");
    igual(reservas, "t,x,y");
    // La forma por líneas no tiene diferencial, así que su variable es siempre `x` y ahí
    // `a`/`b` siguen siendo los límites del bloque.
    assert(nombresReservadosIntegral("f(t) = t^2\na = 0\nb = 1").has("a"), "a reservado por líneas");
    assert(!nombresReservadosIntegral("f(t) = t^2\na = 0\nb = 1").has("t"), "t libre por líneas");
  });

  test("un \\infty de la forma por líneas no es notación LaTeX", () => {
    // `\infty` CONTIENE `\in`: sin mirar el límite que le sigue, una línea `b=\infty` mandaba
    // al bloque entero al parser LaTeX (que no encuentra ningún `\int`) y perdía sus límites.
    assert(!notacionLatex("y = 1/x\na = 0\nb = \\infty"), "es la flecha del infinito, no un operador");
    assert(notacionLatex("\\int_{0}^{1} x \\, dx"), "una integral sí");
  });
});

describe("integral parametrizada · declaraciones DEBAJO de la \\int (regresión)", () => {
  test("la integral se reconoce: el diferencial la cierra y las líneas no se cuelan", () => {
    const it = extraerIntegral(ENTRADA);
    assert(it !== null, "reconocida");
    igual(it!.a, "a", "límite inferior");
    igual(it!.b, "b", "límite superior");
    igual(it!.variable, "x", "diferencial");
    // El integrando es la fracción SOLO: ni `a=…` ni `c=64` forman parte de él.
    igual(it!.integrandoDisplay, "\\frac{c\\left(1-o\\right)}{\\left(b^{1-o}-a^{1-o}\\right)x^{o}}");
    assert(!it!.integrando.includes("="), "sin ningún `=` colado");
  });

  test("las cuatro declaraciones se leen como parámetros (a y b incluidas)", () => {
    const { parametros } = montar(ENTRADA);
    igual(parametros.map((p) => p.nombre).join(","), "a,b,c,o");
    const [a, b, c, o] = parametros.map((p) => p.valor);
    aprox(a, Math.sqrt(3 / 4), 1e-12, "a");
    aprox(b, Math.sqrt(5), 1e-12, "b");
    igual(c, 64, "c");
    igual(o, 2, "o");
  });

  test("el bloque se dibuja sin velo y el área sale: ∫ = 64 exacto", () => {
    const { fuente, integral } = montar(ENTRADA);
    assert(integral !== null, "hay integral graficable");
    igual(velo(ENTRADA), null, "sin velo");
    const area = evaluarArea(fuente);
    assert(area !== null && area.tipo === "valor", "la integral tiene valor");
    aprox((area as { valor: number }).valor, 64, 1e-9, "valor del área");
    igual(cuerpoAreaLatexExacto(fuente).cuerpo, "64", "y el panel lo enseña exacto");
    // Los límites ya NUMÉRICOS es lo que permite sombrear la franja (evaluarLimite).
    const a = evaluarLimite(integral!.a), b = evaluarLimite(integral!.b);
    assert(a !== null && b !== null, "los límites evalúan a número");
    aprox(a!, Math.sqrt(3 / 4), 1e-12, "a = √(3/4)");
    aprox(b!, Math.sqrt(5), 1e-12, "b = √5");
  });

  test("sobra el `dx`: sin diferencial, las declaraciones del final también se apartan", () => {
    const src = "\\int_{a}^{b} c\\,x^{o}\na=2\nb=3\nc=4\no=1";
    const it = extraerIntegral(src);
    assert(it !== null, "reconocida sin diferencial");
    igual(it!.integrandoDisplay, "c\\,x^{o}", "el integrando no arrastra las declaraciones");
  });

  test("la guarda de la ecuación sigue intacta (no se come el `=` legítimo)", () => {
    // Un integrando que ES una ecuación sigue sin integrarse: el corte por diferencial no
    // puede convertir `\int (x²+y²−1)³=x²y³` en una integral válida.
    igual(extraerIntegral("\\int_{0}^{1}(x^{2}+y^{2}-1)^{3}=x^{2}y^{3}"), null, "con `=`:");
    igual(extraerIntegral("\\int_{0}^{1}x+y\\,dx"), null, "con y libre:");
  });

  test("las declaraciones no se convierten en curvas del bloque", () => {
    // Sin el paso de parámetros, `a = \sqrt{3/4}` sería LA ecuación del bloque (implícita
    // `a − … = 0`) y la integral ni se miraría: aquí queda UNA sola ecuación, la del operador.
    igual(dividirEcuaciones(montar(ENTRADA).escrito).length, 1, "una sola ecuación");
    igual(montar(ENTRADA).escrito.trim().startsWith("\\int"), true, "y es la integral");
  });
});

describe("integral parametrizada · declaraciones ENCIMA de la \\int (documentación)", () => {
  // El ejemplo del README.
  const BLOQUE = "A = 1\nB = 2\nC = 0.8\nD = 2\n\\int_{A}^{B}Cx^{D}\\,dx";

  test("las cuatro se declaran y la integral las usa", () => {
    const { parametros, integral } = montar(BLOQUE);
    igual(parametros.length, 4, "cuatro parámetros");
    assert(integral !== null, "integral reconocida");
    igual(integral!.a, "(1)", "límite inferior sustituido");
    igual(integral!.b, "(2)", "límite superior sustituido");
  });

  test("el área responde al valor declarado (∫₁² 0,8x² dx)", () => {
    const area = evaluarArea(montar(BLOQUE).fuente);
    assert(area !== null && area.tipo === "valor", "valor");
    aprox((area as { valor: number }).valor, (0.8 * (8 - 1)) / 3, 1e-6, "0,8·7/3");
  });

  test("declaraciones debajo también valen para esta forma (el caso del benchmark)", () => {
    const src = "\\int_{A}^{B}Cx^{D}\\,dx\nA=1\nB=2\nC=0.8\nD=2";
    igual(montar(src).parametros.length, 4, "las cuatro líneas son parámetros");
    assert(montar(src).integral !== null, "y la integral se lee");
  });
});

describe("parameterized integral · independent area and scheduling regressions", () => {
  test("operator and primitive reduce radical-bound coefficients with the shared simplifier", () => {
    const source = String.raw`\int_{\sqrt{3/4}}^{2.5} x\,dx`;
    for (const tex of [integralOperadorLatex(source), integralPrimitivaLatex(source)]) {
      assert(tex !== null && tex.includes(String.raw`_{\frac{\sqrt{3}}{2}}^{\frac{5}{2}}`), String(tex));
    }
  });
  test("1,728 parameter states agree with the signed power/log integral on positive bounds", () => {
    const template = "A=1\nB=2\nC=1\nD=2\n\\int_{A}^{B} Cx^{D}\\,dx";
    const { parametros, source } = separarParametros(template, nombresReservadosIntegral(template));
    let count = 0;
    for (const a of [.125, .25, .5, 1, 1.5, 2, 2.5, 3])
      for (const b of [.25, .75, 1.25, 2, 3, 4]) for (const c of [-2, 0, .8])
        for (const d of [-2, -1, -.75, -.5, 0, .01, .25, .5, 1, 1.01, 2, 3]) {
          const input = sustituirParametros(source, parametros, new Map([['A',a],['B',b],['C',c],['D',d]]));
          const result = evaluarArea(input);
          assert(result?.tipo === 'valor', input + ': ' + JSON.stringify(result));
          if (result?.tipo !== 'valor') continue;
          const expected = d === -1 ? c * Math.log(b/a) : c * (b**(d+1) - a**(d+1))/(d+1);
          aprox(result.valor, expected, 1e-9 * Math.max(1,Math.abs(expected)), input);
          count++;
        }
    igual(count, 1728);
  });

  test("invalid constants remain invalid even with equal integration bounds", () => {
    for (const integrand of ['1/0', 'sqrt(-1)', '(-2)^0.98', '0^0']) {
      const result = evaluarArea(`\\int_{1}^{1} ${integrand}\\,dx`);
      assert(result?.tipo === 'etiqueta', integrand + ': ' + JSON.stringify(result));
    }
  });

  test("1,000 events use the latest state once; destruction cancels queued and late callbacks", () => {
    const frames = new Map<number, () => void>(); let serial = 0, state = 0;
    const values: number[] = [];
    const scheduler = agruparPorFrame(() => values.push(state), fn => { frames.set(++serial, fn); return serial; }, id => { frames.delete(id); });
    for (state = 0; state < 1000; state++) scheduler.solicitar();
    igual(frames.size, 1); const first = frames.get(1)!; frames.delete(1); first();
    igual(values.length, 1); igual(values[0], 1000);
    scheduler.solicitar(); const late = frames.get(2)!;
    scheduler.destruir(); igual(frames.size, 0); late(); scheduler.solicitar();
    igual(values.length, 1); igual(frames.size, 0);
  });
});


describe("integral parametrizada · decimales y primitivas racionales sin redondeo",()=>{
 const original=String.raw`\int_{a}^{b}\frac{c(1-d)}{(b^{1-d}-a^{1-d})x^{d}}`+"\na=3.39\nb=3.84\nc=3\nd=4";
 test("el ejemplo conserva coeficiente exacto, derivada exacta y área 3",()=>{
  const bloque=montar(original);
  igual(integralOperadorLatex(bloque.fuente),String.raw`\int_{\frac{339}{100}}^{\frac{96}{25}} \frac{1276582920192}{1135859375x^{4}}\,dx`);
  igual(integralPrimitivaLatex(bloque.fuente),String.raw`\left[-\frac{425527640064}{1135859375x^{3}}\right]_{\frac{339}{100}}^{\frac{96}{25}}`);
  igual(cuerpoAreaLatexExacto(bloque.fuente).cuerpo,"3");
 });
 test("volver al valor original del deslizador recupera la misma expresión exacta",()=>{
  const entrada=separarParametros(original),valores=new Map(entrada.parametros.map(p=>[p.nombre,p.valor]));
  const referencia=integralOperadorLatex(sustituirParametros(entrada.source,entrada.parametros,valores));
  for(const a of [3.4,3.39,3.5,3.39]){
   valores.set("a",a);const fuente=sustituirParametros(entrada.source,entrada.parametros,valores);
   igual(cuerpoAreaLatexExacto(fuente).cuerpo,"3");
   if(a===3.39)igual(integralOperadorLatex(fuente),referencia);
   assert(!integralOperadorLatex(fuente).includes("11238916967093749"),"sin recuperar decimales aproximados");
  }
 });
});

describe("parámetro llamado `d` · el diferencial no es una variable",()=>{
 const identidad=(cierre:string)=>String.raw`\int_{a}^{b} \frac{c\left(1-d\right)}{\left(b^{1-d}-a^{1-d}\right)x^{d}}${cierre}`+"\na=1\nb=3\nc=3\nd=2";
 for(const cierre of [String.raw`\,dx`,String.raw`\;dx`,String.raw`\! dx`," dx"]){
  test(`«${cierre}» al cerrar la integral sigue siendo el diferencial`,()=>{
   const bloque=montar(identidad(cierre));
   assert(bloque.fuente.includes("dx"),bloque.fuente);
   assert(!/\(2\)\s*x\s*$/m.test(bloque.fuente.split("\n")[0]),bloque.fuente);
   igual(cuerpoAreaLatexExacto(bloque.fuente).cuerpo,"3");
  });
 }
 test("el panel (nombres temporales) y el motor leen la misma integral",()=>{
  const {parametros,source}=separarParametros(identidad(String.raw`\,dx`),nombresReservadosIntegral(identidad(String.raw`\,dx`)));
  const panel=renombrarParametros(source,parametros,new Map(parametros.map(p=>[p.nombre,"Q"+p.nombre])));
  assert(panel.endsWith(String.raw`\,dx`),panel);
 });
 test("dentro del integrando `d x` sigue siendo el producto d·x",()=>{
  const bloque=montar(String.raw`\int_{0}^{1} d x \,dx`+"\nd=2");
  igual(bloque.fuente.trim(),String.raw`\int_{0}^{1} (2) x \,dx`);
 });
 test("`\\frac{d}{dx}` no se sustituye cuando hay un parámetro d",()=>{
  const {parametros,source}=separarParametros("\\frac{d}{dx}\\left(d x^{2}\\right)\nd=3");
  const fuente=sustituirParametros(source,parametros,new Map([["d",3]]));
  igual(fuente.trim(),String.raw`\frac{d}{dx}\left((3) x^{2}\right)`);
 });
});

describe("parámetro llamado `d` · otras escrituras del diferencial",()=>{
 const sustituir=(fuente:string)=>{
  const {parametros,source}=separarParametros(fuente+"\nd=3",nombresReservadosIntegral(fuente+"\nd=3"));
  return sustituirParametros(source,parametros,new Map(parametros.map(p=>[p.nombre,p.valor] as const))).trim();
 };
 test("`\\frac{d}{dx}` con un parámetro d llega al bloque _derivate y se deriva",()=>{
  igual(derivadaLatex([sustituir(String.raw`\frac{d}{dx}\left(d x^{2}\right)`)]),String.raw`f'\left(x\right) = 6x`);
  igual(derivadaLatex([sustituir(String.raw`\frac{d}{dx}\left(d \sin x\right)`)]),String.raw`f'\left(x\right) = 3\cos x`);
 });
 for(const escrito of [
  String.raw`\int_{0}^{\pi} \sin\theta\,d\theta`,
  String.raw`\int_{0}^{1} x\,\mathrm{d}x`,
  String.raw`\int_{0}^{1} x \mathrm{d} x`,
  String.raw`\int_{0}^{1} x\,\operatorname{d}x`,
  String.raw`\int_{0}^{1} x\,d\!x`,
  String.raw`\frac{d}{d\theta}\sin\theta`,
  String.raw`\frac{\mathrm{d}}{\mathrm{d}x}x^{2}`,
  String.raw`\frac{\mathrm{d}y}{\mathrm{d}x}`,
  String.raw`\frac{d^{2}y}{dx^{2}}`,
 ]) test(`«${escrito}» no se toca`,()=>{ igual(sustituir(escrito),escrito); });
});

describe("integral parametrizada · identidad ∫ c(1-d)/((b^{1-d}-a^{1-d})x^d) dx = c con deslizadores",()=>{
 const plantilla=String.raw`\int_{a}^{b} \frac{c\left(1-d\right)}{\left(b^{1-d}-a^{1-d}\right)x^{d}}\,dx`;
 const mcd=(x:number,y:number):number=>y?mcd(y,x%y):x;
 const esperada=(c:number)=>{const n=Math.round(c*100),g=mcd(Math.abs(n),100),p=n/g,q=100/g;return q===1?String(p):String.raw`\frac{${p}}{${q}}`;};
 const fuente=(a:number,b:number,c:number,d:number)=>montar([plantilla,`a=${a}`,`b=${b}`,`c=${c}`,`d=${d}`].join("\n")).fuente;
 test("el valor es c, exacto, y nada de lo mostrado lleva decimales (valores de deslizador de 0.1 en 0.1)",()=>{
  for(const a of [0.5,1,2])for(const b of [3,4])for(const c of [0.1,1.5,3])for(const d of [0.1,0.3,0.5,2]){
   const f=fuente(a,b,c,d),etiqueta=`a=${a} b=${b} c=${c} d=${d}`;
   const v=cuerpoAreaLatexExacto(f);
   igual(`${etiqueta}: ${v.conector} ${v.cuerpo}`,`${etiqueta}: = ${esperada(c)}`);
   const operador=integralOperadorLatex(f),primitiva=integralPrimitivaLatex(f);
   assert(!/\d\.\d/.test(operador),`${etiqueta}: ${operador}`);
   assert(primitiva!==null&&!/\d\.\d/.test(primitiva),`${etiqueta}: ${primitiva}`);
  }
 });
 test("los exponentes decimales cortos se escriben como la fracción que son",()=>{
  igual(integralOperadorLatex(fuente(2,3,0.25,0.1)),String.raw`\int_{2}^{3} \frac{9}{40x^{\frac{1}{10}}\left(3^{\frac{9}{10}}-2^{\frac{9}{10}}\right)}\,dx`);
  igual(integralPrimitivaLatex(fuente(2,3,0.25,0.1)),String.raw`\left[\frac{x^{\frac{9}{10}}}{4\left(3^{\frac{9}{10}}-2^{\frac{9}{10}}\right)}\right]_{2}^{3}`);
 });
 test("con a=1 la potencia 1^e no impide reducir el resto",()=>{
  igual(integralOperadorLatex(fuente(1,3,3,0.3)),String.raw`\int_{1}^{3} \frac{21}{10x^{\frac{3}{10}}\left(3^{\frac{7}{10}}-1\right)}\,dx`);
  igual(integralPrimitivaLatex(fuente(1,3,3,0.3)),String.raw`\left[\frac{3x^{\frac{7}{10}}}{3^{\frac{7}{10}}-1}\right]_{1}^{3}`);
 });
 test("con a=1 y un exponente que deja radicales el valor sigue siendo exacto, no `\\approx`",()=>{
  for(const [c,esp] of [[1.5,String.raw`\frac{3}{2}`],[3,"3"],[1.01,String.raw`\frac{101}{100}`]] as const){
   const v=cuerpoAreaLatexExacto(fuente(1,3,c,1.5));
   igual(`${v.conector} ${v.cuerpo}`,`= ${esp}`);
  }
 });
 test("la política de decimales no cambia: 0.333 conserva su decimal y un radical legible sigue siendo radical",()=>{
  igual(integralOperadorLatex(fuente(2,3,3,0.333)),String.raw`\int_{2}^{3} \frac{2001}{1000x^{0.333}\left(3^{0.667}-2^{0.667}\right)}\,dx`);
  igual(integralOperadorLatex(fuente(2,3,3,0.5)).includes("\\sqrt{x}"),true);
 });
});
