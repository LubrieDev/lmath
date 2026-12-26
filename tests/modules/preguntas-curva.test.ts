import { aprox, assert, describe, igual, test } from "../runner";
import { distanciaARamas } from "../../src/engine/analysis/lecturaRama";
import { separarDirectivas } from "../../src/engine/parsing/directivas";
import {
  escribirValor, lineasArea, marcasDePuntos, medirArea, tramoDeArea, xPulsada,
} from "../../src/host/analysis/preguntasCurva";
import { alternarMarca, anadirTangente, fijarArea, quitarTangente } from "../../src/host/edicionFuente";
import { guardarEstado, recuperarEstado } from "../../src/host/estadoBloque";
import { curvaExplicita, puntosDeCurva } from "../../src/solver/puntosCurva";
import { evaluarConstante } from "../../src/CAS/api-legado";

const VISTA = [-10, 10] as const;
const curva = (expr: string, dominio: { min: number; max: number } | null = null) => curvaExplicita(expr, dominio)!;
const puntos = (expr: string) => puntosDeCurva(curva(expr), VISTA);

describe("preguntas a la curva · puntos", () => {
  test("raíces y extremos sin ruido numérico", () => {
    igual(puntos("x^2-4").raices.join(), "-2,2");
    const { x, y, tipo } = puntos("x^2-4").extremos[0];
    igual(`${x},${y},${tipo}`, "0,-4,min");
    igual(puntos("(x-1)^2").raices.join(), "1", "una raíz doble no cambia de signo");
    igual(puntos("1/x").raices.length, 0, "un polo no es una raíz");
    aprox(puntos("sin(x)").extremos.find((v) => v.x > 0)!.x, Math.PI / 2, 1e-10);
  });
  test("un extremo sin derivada también se encuentra", () => {
    const { extremos } = puntos("abs(x-1)");
    igual(extremos.length, 1);
    aprox(extremos[0].x, 1, 1e-6);
  });
  test("respeta el dominio escrito y rechaza lo que no es una función", () => {
    igual(puntosDeCurva(curva("x^2-4", { min: 0, max: 5 }), VISTA).raices.join(), "2");
    igual(curvaExplicita("pm(sqrt(x))", null), null);
  });
  test("demasiados puntos se marcan sin rótulo", () => {
    const marcas = marcasDePuntos(curva("sin(10*x)"), new Set(["roots"]), VISTA);
    assert(marcas.length > 20 && marcas.every((m) => m.tipo === "etiqueta" && m.texto === ""), String(marcas.length));
  });
});

describe("preguntas a la curva · área", () => {
  test("mide sin signo y avisa si la curva cruza el eje", () => {
    const abajo = medirArea(curva("x^2-4"), 2, -2);
    aprox(abajo.area!, 32 / 3, 1e-9);
    igual(abajo.cruzaEje, false);
    const cruza = medirArea(curva("x"), -1, 1);
    aprox(cruza.area!, 1, 1e-9);
    igual(cruza.cruzaEje, true);
    igual(medirArea(curva("1/x"), -1, 1).area, null);
  });
  test("el panel da el valor exacto, sin el signo de la integral", () => {
    const c = curva("x^2-4");
    const [linea] = lineasArea(c, medirArea(c, -2, 2));
    assert(linea.includes("$\\frac{32}{3}$"), linea);
    igual(lineasArea(curva("x"), medirArea(curva("x"), -1, 1)).length, 2);
  });
  test("ofrece la región entre raíces que rodea al punto pulsado", () => {
    const c = curva("x^2-4"), p = puntosDeCurva(c, VISTA);
    const dentro = tramoDeArea(c, p, 1)!, fuera = tramoDeArea(c, p, 3)!;
    igual(`${dentro.a},${dentro.b}`, "-2,2");
    igual(`${fuera.a},${fuera.b}`, "2,3");
    const sinRaices = tramoDeArea(curva("x^2+1"), puntosDeCurva(curva("x^2+1"), VISTA), 2)!;
    igual(`${sinRaices.a},${sinRaices.b}`, "0,2");
  });
});

describe("preguntas a la curva · escritura", () => {
  test("la pulsación se ajusta a lo cercano", () => {
    igual(xPulsada(1.97, 0.1, [2.03]), 2.03);
    igual(xPulsada(1.03, 0.1, []), 1);
    igual(xPulsada(-0.02, 0.1, []), 0);
    igual(xPulsada(0.0123, 0.001, []), 0.012);
  });
  test("lo que se escribe se vuelve a leer igual", () => {
    for (const v of [2, -Math.SQRT2, Math.PI / 2, 0.75, 1.2345678])
      aprox(evaluarConstante(escribirValor(v))!, v, 1e-7, escribirValor(v));
  });
  test("cada respuesta es una línea que se pone y se quita", () => {
    const base = "y = x^2 - 4";
    const conTangentes = anadirTangente(anadirTangente(base, "1"), "2");
    igual(quitarTangente(conTangentes, 0), `${base}\ntangent: 2`);
    const ambas = alternarMarca(alternarMarca(base, "roots"), "extrema");
    igual(ambas, `${base}\nmark: roots, extrema`);
    igual(alternarMarca(alternarMarca(ambas, "roots"), "extrema"), base);
    igual(fijarArea(fijarArea(base, { a: "-2", b: "2" }), { a: "0", b: "1" }), `${base}\narea: 0, 1`);
    igual(fijarArea(`${base}\narea: 0, 1`, null), base);
  });
  test("lee las líneas y señala la que no entiende", () => {
    const d = separarDirectivas("y = x\nmark: extrema, roots\narea: 0, \\frac{\\pi}{2}").directivas;
    igual([...d.marcas].join(), "extrema,roots");
    igual(d.area?.b, "\\frac{\\pi}{2}");
    igual(separarDirectivas("mark: zeros").directivas.ilegible, "mark: zeros");
    igual(separarDirectivas("area: 1").directivas.ilegible, "area: 1");
  });
  test("la vista sobrevive a la escritura solo para ese bloque", () => {
    const estado = { vista: { domX: [1, 2], domY: [3, 4] }, plegado: true, valores: new Map([["k", 2]]) } as const;
    guardarEstado("a.md", "y = x\n", estado);
    igual(JSON.stringify(recuperarEstado("a.md", "y = x")), JSON.stringify({ ...estado, menu: null }));
    igual(recuperarEstado("b.md", "y = x"), null);
  });
  test("mide la distancia en píxeles a la curva", () => {
    const vp = { domX: [0, 10], domY: [0, 10], anchoPx: 100, altoPx: 100, dpr: 1 } as const;
    const rama = { puntos: new Float64Array([0, 5, 10, 5]) } as unknown as Parameters<typeof distanciaARamas>[0][number];
    aprox(distanciaARamas([rama], 50, 42, vp), 8, 1e-9);
    igual(distanciaARamas([], 0, 0, vp), Infinity);
  });
});
