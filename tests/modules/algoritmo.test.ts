import { assert as afirmar, describe, igual, test } from "../runner";
import { calcularAlgoritmo } from "../../src/algoritmo/calculo";
import { esVistaAlgoritmo, type Resultado, type VistaAlgoritmo } from "../../src/algoritmo/contratos";
import { cambiarEntrada, correr, leerDocumento, pegar, ponerCeldas, rellenar } from "../../src/algoritmo/documento";
import { PLANTILLAS } from "../../src/algoritmo/plantillas";
import { nombreCelda } from "../../src/lenguaje/arbol";

const assert = (c: boolean, que = "no se cumple"): void => afirmar(c, que);
const s = (r: Resultado | null | undefined): string => !r ? "-" : "falla" in r ? `!${r.falla}${r.dato ? ` ${r.dato}` : ""}` : r.texto;
const ver = (source: string): VistaAlgoritmo => { const v = calcularAlgoritmo(source); assert(esVistaAlgoritmo(JSON.parse(JSON.stringify(v))), source); return v; };
const nombres = (v: VistaAlgoritmo): Record<string, string> => Object.fromEntries(v.renglones.map((r) => [r.nombre || `${r.t}${r.linea}`, s(r.r)]));
const hoja = (v: VistaAlgoritmo): Record<string, string> => Object.fromEntries(v.celdas.map((c) => [nombreCelda(c.col, c.fila), s(c.r)]));

const CUADRATICA = (a: string, b: string, c: string): string => `title: Ecuación cuadrática
input a = ${a} "Coeficiente de x²"
input b = ${b}
input c = ${c}
D = b^2 - 4ac
x1 = if(a = 0, "N/A", (-b + sqrt(D)) / (2a))
x2 = if(a = 0, "N/A", (-b - sqrt(D)) / (2a))
f(x) = a x^2 + b x + c
Vx = -b/(2a)
Vy = f(Vx)
check x1 + x2 = -b/a
check x1 * x2 = c/a
check a*(x1*x2) = c
A1: x
B1: f(x)
A2:A24 = -12 + row
B2:B24 = f(A2)
plot A2:A24, B2:B24`;

describe("algoritmo · leer, calcular y comprobar", () => {
  test("ecuación cuadrática en una hoja, con a = 1", () => {
    const v = ver(CUADRATICA("1", "-3", "2")), n = nombres(v), h = hoja(v);
    igual(v.titulo, "Ecuación cuadrática"); igual([n.D, n.x1, n.x2, n.Vx, n.Vy].join(), "1,2,1,3/2,-1/4"); igual([n.comprueba10, n.comprueba11, n.comprueba12].join(), "true,true,true");
    igual([h.A2, h.B2, h.A24, h.B24, h.B14].join(), "-12,182,10,72,2"); igual(h.B1, "f(x)"); igual(v.graficas[0][0].length, 23); igual(v.graficas[0][0][0]!.join(), "-12,182");
  });
  test("raíces irracionales, complejas y a ≠ 1: la comprobación es exacta", () => {
    for (const [a, b, c] of [["1", "-3", "1"], ["2", "3", "-7"], ["3", "1", "5"], ["-1/2", "0.3", "4"], ["6", "11", "-10"]]) {
      const n = nombres(ver(CUADRATICA(a, b, c)));
      igual([n.comprueba10, n.comprueba11, n.comprueba12].join(), "true,true,true", `${a} ${b} ${c}: ${n.x1} ${n.x2}`);
    }
    assert(nombres(ver(CUADRATICA("1", "0", "4"))).x1.includes("i"));
  });
  test("con a = 0 lo dice, y no arrastra un número falso", () => { const n = nombres(ver(CUADRATICA("0", "2", "1"))); igual(n.x1, "N/A"); igual(n.Vx, "!division"); igual(n.comprueba10, "!tipo N/A"); });
  test("el orden de las líneas da igual y un ciclo se nombra", () => {
    igual(nombres(ver("y = 2z\nz = k+1\nk = 3")).y, "8"); igual(nombres(ver("a = b\nb = a")).a, "!ciclo a → b → a"); assert(hoja(ver("A1 = B1+1\nB1 = A1")).A1.startsWith("!ciclo ") && hoja(ver("A1 = B1+1\nB1 = A1")).A1.includes("A1 → B1"));
    igual(hoja(ver("A1 = if(1 > 2, B1, 1)\nB1 = A1")).B1, "1");
  });
  test("el total de pasos solo pasa de los guardados cuando se recorta", () => {
    const corto = ver("steps\nx = 0\nfor i = 1 to 5\nif i > 2\nx = x + i\nend\nend\nend").ejecucion!, largo = ver("steps\nx = 0\nrepeat 2000\nx = x + 1\nend\nend").ejecucion!;
    igual(corto.total, corto.pasos.length); igual(largo.pasos.length, 1500); igual(largo.total > 2000, true);
  });
  test("una letra sin valor se nombra entera", () => { igual(nombres(ver("y = total + 1")).y, "!nombre total"); igual(nombres(ver("y = f(2)")).y.startsWith("!"), true); });
  test("celdas: números, textos, vacías y fórmulas", () => {
    const h = hoja(ver("A1: 3/4\nA2: 25%\nA3: -1,5\nA4: Total 3\nA5 = A1+A2\nA6 = sum(A1:A4)\nA7 = A5 + C9\nA8 = AVERAGE(A1:A2)\nA9 = lookup(\"Total 3\", A1:A4, A1:A4)\nA10 = A4+1"));
    igual([h.A1, h.A2, h.A3, h.A4, h.A5, h.A8, h.A9, h.A10].join("|"), "3/4|1/4|-3/2|Total 3|1|1/2|Total 3|!tipo Total 3"); igual(h.A6, "-1/2"); igual(h.A7, "1");
  });
  test("una celda suelta manda sobre el relleno que la cubre", () => { const h = hoja(ver("A1:A5 = row^2\nA3: 7\nA5:")); igual([h.A1, h.A2, h.A3, h.A4, h.A5].join(), "0,1,7,9,"); });
  test("$ fija la referencia y sin él se corre", () => { const h = hoja(ver("A1: 2\nA2: 3\nB1:C2 = $A1*A$1")); igual([h.B1, h.C1, h.B2, h.C2].join(), "4,8,6,12"); });
  test("una columna de 2000 filas encadenadas, en los dos sentidos", () => {
    igual(hoja(ver("A1: 1\nA2:A2000 = A1+1")).A2000, "2000"); igual(hoja(ver("A2000: 1\nA1:A1999 = A2+1")).A1, "2000");
  });
  test("álgebra dentro del algoritmo", () => {
    const n = nombres(ver("input x = 5\nr = solve(x^2-5x+6 = 0, x)\ns = item(r, 2)\nd = diff(x^3, x, 2)\nq = factor(t^2-1)\nn = solve(t^2+1 = 0, t)\nw = solve(sin(t) = 0, t)\nz = solve(t = t, t)\nm = item(r, 3)\nh = solve(t^3 = 2, t)"));
    igual(n.r, "2, 3"); igual(n.s, "3"); igual(n.d, "12"); assert(n.q.includes("t-1") || n.q.includes("t+1"), n.q); igual(n.n, ""); igual(n.w, "!infinitas"); igual(n.z, "!infinitas"); igual(n.m, "!indice 3"); igual(n.h, "root(2, 3)");
  });
  test("una función propia puede llamarse a sí misma, con tope", () => { igual(nombres(ver("f(n) = if(n <= 1, 1, n*f(n-1))\ny = f(20)")).y, "2432902008176640000"); assert(nombres(ver("f(n) = f(n+1)\ny = f(1)")).y.startsWith("!limite")); });
  test("lo que no se entiende se señala en su línea", () => { const v = ver("a = 1\n¿qué?\nb = (2"); igual(s(v.renglones[1].r).slice(0, 9), "!sintaxis"); igual(nombres(v).b, "!incompleta )"); });
});

describe("algoritmo · pasos", () => {
  test("Euclides, Newton y una tabla escrita por el programa", () => {
    const v = ver("input a = 252\ninput b = 105\nsteps\n  while b != 0\n    r = a mod b\n    a = b\n    b = r\n  end\n  show \"mcd\", a\nend\ng = gcd(252, 105)\ncheck r = 0");
    igual(v.ejecucion!.fin, "fin"); igual(s(v.ejecucion!.pasos.slice(-1)[0].r), "mcd, 21"); igual(nombres(v).g, "21"); igual(nombres(v).comprueba11, "true");
    const w = ver("steps\n  x = 1\n  for i = 1 to 4\n    x = (x + 2/x)/2\n    A[i] = i\n    B[i] = x\n  end\nend\ne = abs(B4^2 - 2)\nB6 = sum(A1:A4)");
    igual(w.ejecucion!.fin, "fin", s(w.ejecucion!.pasos.slice(-1)[0].r)); igual(hoja(w).B4, "665857/470832"); igual(hoja(w).B6, "10"); igual(nombres(ver("z = sqrt(-9)\nw = z*i")).w, "-3"); igual(nombres(w).e, "1/221682772224");
  });
  test("si, si no, repetir, parar y paso negativo", () => {
    const t = (c: string): string => ver(`steps\n${c}\nend`).ejecucion!.pasos.filter((p) => !p.nombre && p.r).map((p) => s(p.r)).join(" ");
    igual(t("if 1 > 2\nshow 1\nelse if 2 > 1\nshow 22\nelse\nshow 3\nend"), "false true 22"); igual(t("for k = 3 to 1 step -1\nshow k\nend"), "3 2 1"); igual(t("n = 0\nrepeat 3\nn = n+1\nend\nshow n\nstop\nshow 9"), "1 2 3 3");
  });
  test("un bucle sin fin se corta contando, siempre en el mismo sitio", () => { const f = (): string => JSON.stringify(ver("steps\nn = 0\nwhile true\nn = n+1\nend\nend").ejecucion); igual(f(), f()); igual(ver("steps\nwhile true\nend\nend").ejecucion!.fin, "falla"); });
  test("lo que falla dice en qué línea", () => { const e = ver("steps\n  x = 1\n  y = x/0\nend").ejecucion!; igual(e.pasos.slice(-1)[0].linea, 2); igual(s(e.pasos.slice(-1)[0].r), "!division"); });
  test("no pisa lo escrito en la hoja ni se lee a sí mismo", () => { igual(s(ver("A1: 3\nsteps\nA1 = 4\nend").ejecucion!.pasos.slice(-1)[0].r), "!ocupada A1"); assert(s(ver("k = n+1\nsteps\nn = k\nend").ejecucion!.pasos.slice(-1)[0].r).startsWith("!ciclo")); });
  test("un bloque sin cerrar se señala", () => { igual(leerDocumento("a = 1\nsteps\nwhile a > 0\n").slice(-1)[0].t, "mala"); });
});

describe("algoritmo · la hoja reescribe el texto", () => {
  const igualHoja = (a: string, b: string, muda: (k: string) => string | null): void => {
    const x = hoja(calcularAlgoritmo(a)), y = hoja(calcularAlgoritmo(b));
    for (const [k, v] of Object.entries(x)) { const n = muda(k); if (n) igual(y[n], v, `${k} → ${n}\n${b}`); }
  };
  test("poner, borrar y cambiar tocan solo su línea", () => {
    igual(ponerCeldas("a = 1\nA1: 2\n\n% nota\nB1 = A1", [{ col: 0, fila: 0, contenido: "5" }]), "a = 1\nA1: 5\n\n% nota\nB1 = A1"); igual(ponerCeldas("A1: 2\nB1 = A1", [{ col: 0, fila: 0, contenido: "" }]), "B1 = A1");
    igual(ponerCeldas("a = 1", [{ col: 1, fila: 2, contenido: "= a + 1" }]), "a = 1\nB3 = a + 1"); igual(ponerCeldas("A1:A3 = row", [{ col: 0, fila: 1, contenido: "" }]), "A1:A3 = row\nA2:");
    igual(hoja(calcularAlgoritmo(ponerCeldas("A2: 9\nA1:A3 = row", [{ col: 0, fila: 1, contenido: "8" }]))).A2, "8"); igual(cambiarEntrada('input a = 3 "lado, en m"', 0, "7/2"), 'input a = 7/2 "lado, en m"');
  });
  test("rellenar escribe una línea y sirve también desde dentro de otro relleno", () => {
    igual(rellenar("A1: 1\nB1 = A1^2\nB2: 5", { col: 1, fila: 0 }, { col: 1, fila: 4 }), "A1: 1\nB1:B5 = A1^2"); igual(hoja(calcularAlgoritmo(rellenar("A1:A3 = row", { col: 0, fila: 2 }, { col: 0, fila: 4 }))).A5, "4");
  });
  test("pegar desde Excel", () => { const h = hoja(calcularAlgoritmo(pegar("", { col: 1, fila: 1 }, "x\ty\r\n1\t=B3*2\r\n2,5\t=SUM(B3:B4)\r\n"))); igual([h.B2, h.C2, h.B3, h.C3, h.B4, h.C4].join("|"), "x|y|1|2|5/2|7/2"); });
  test("meter y quitar filas y columnas deja cada valor como estaba", () => {
    const docs = ["A1: 1\nA2:A9 = A1+2\nB1:B9 = A1^2+$A$1\nC1 = sum(A1:A9)\nD5 = C1/A5", "A1:A9 = -4+row\nB2:C8 = A2*(col+1)+row\nD1 = max(B2:C8)", "A1: 3\nB1 = A5\nB2:B4 = A4\nA4: 7\nA5: 8\nA6: 9\nA7: 10"];
    for (const d of docs) for (let en = 0; en < 10; en++) {
      igualHoja(d, correr(d, "fila", en, 1), (k) => k.replace(/\d+/, (n) => String(Number(n) - 1 >= en ? Number(n) + 1 : Number(n))));
      if (en < 4) igualHoja(d, correr(d, "col", en, 1), (k) => k.replace(/^[A-Z]/, (c) => (c.charCodeAt(0) - 65 >= en ? String.fromCharCode(c.charCodeAt(0) + 1) : c)));
      igual(JSON.stringify(hoja(calcularAlgoritmo(correr(correr(d, "fila", en, 1), "fila", en, -1)))), JSON.stringify(hoja(calcularAlgoritmo(d))), `${d}\n${en}`);
    }
  });
  test("quitar una fila usada avisa, y un rango se encoge", () => { igual(hoja(calcularAlgoritmo(correr("A1: 1\nA2: 2\nB1 = A2", "fila", 1, -1))).B1, "!nombre REF"); igual(correr("C1 = sum(A1:A9)+k\nk = A3", "fila", 0, -1), "k = A2"); igual(correr("C2 = sum(A1:A9)", "fila", 0, -1), "C1 = sum(A1:A8)"); });
  test("lo que va entre comillas no es una celda", () => igual(correr('B1 = if(A3 > 1, "A3", A3)', "fila", 0, 1), 'B2 = if(A4 > 1, "A3", A4)'));
  test("las plantillas corren enteras y sus comprobaciones se cumplen", () => {
    for (const p of PLANTILLAS) {
      const v = ver(p.codigo);
      for (const r of [...v.renglones.map((x) => x.r), ...v.celdas.map((x) => x.r), ...(v.ejecucion?.pasos ?? []).map((x) => x.r)]) assert(!r || !("falla" in r), `${p.clave}: ${s(r)}`);
      for (const r of v.renglones) if (r.t === "comprueba") igual(s(r.r), "true");
      assert(v.graficas.every((g) => g.every((ps) => ps.every((q) => q !== null))), p.clave);
      assert(!v.ejecucion || v.ejecucion.fin === "fin", p.clave);
    }
  });
});
