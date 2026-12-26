import type { ClaseCuadrilatero, ClaseDatoRegular, DatoCuadrilatero, MedidasDadas, MotivoPoligono, Punto } from "./contratos";
import { angulosDe, clasificarPoligono, ladosDe } from "./medidas";
import { cosenoGrados, senoGrados } from "./resolverTriangulo";
import { entero, entre, leerSurdo, mas, menos, por, raiz, valor, type Valor } from "./surdo";

export type ResolucionPoligono =
  | { readonly ok: true; readonly vertices: readonly Punto[]; readonly dado: MedidasDadas }
  | { readonly ok: false; readonly motivo: MotivoPoligono; readonly detalle: string };

export const LADOS_MAXIMOS = 24;
/** Con qué palabra se escribe cada cuadrilátero, y unos datos que bastan para construirlo. */
export const ESCRITURA: Readonly<Record<ClaseCuadrilatero, { readonly orden: string; readonly datos: string }>> = {
  cuadrado: { orden: "square", datos: "AB = 4" },
  rectangulo: { orden: "rectangle", datos: "AB = 6, BC = 4" },
  rombo: { orden: "rhombus", datos: "AB = 4, A = 60°" },
  paralelogramo: { orden: "parallelogram", datos: "AB = 6, BC = 4, A = 60°" },
  trapecio: { orden: "trapezoid", datos: "AB = 8, CD = 4, height = 3" },
  cometa: { orden: "kite", datos: "AB = 3, BC = 5, BD = 4" },
};
/** `cot(180°/n)`, cuando es suma de raíces. */
const COTANGENTES: Readonly<Record<number, string>> = { 3: "sqrt(3)/3", 4: "1", 6: "sqrt(3)", 8: "1+sqrt(2)", 12: "2+sqrt(3)" };
const DOS = entero(2);
const corto = (n: number): string => String(Number(n.toPrecision(5)));
const cuadrado = (v: Valor): Valor => por(v, v);
const fallo = (motivo: MotivoPoligono, detalle = ""): ResolucionPoligono => ({ ok: false, motivo, detalle });
const texto = (n: number, exacto: string | undefined): Valor => exacto ? valor(0, leerSurdo(exacto)) : valor(n);

/** Con el centro en el origen y el lado `AB` abajo, horizontal. */
export function resolverRegular(n: number, clase: ClaseDatoRegular, dato: Valor): ResolucionPoligono {
  if (!Number.isInteger(n) || n < 3 || n > LADOS_MAXIMOS) return fallo("lados", corto(n));
  if (!(dato.n > 0)) return fallo("positivo", corto(dato.n));
  const paso = entre(entero(360), entero(n)), medio = entre(entero(180), entero(n)), seno = senoGrados(medio);
  const cot = texto(1 / Math.tan(Math.PI / n), COTANGENTES[n]);
  const lado = clase === "lado" ? dato : clase === "radio" ? por(por(DOS, dato), seno) : entre(por(DOS, dato), cot);
  const mitad = entre(lado, DOS), apotema = clase === "apotema" ? dato : clase === "radio" ? por(dato, cosenoGrados(medio)) : por(mitad, cot);
  const radio = clase === "radio" ? dato : seno.x ? entre(mitad, seno) : raiz(mas(cuadrado(mitad), cuadrado(apotema)));
  let p: Punto = { x: menos(entero(0), mitad), y: menos(entero(0), apotema) };
  const vertices = Array.from({ length: n }, (_, k) => {
    const este = p, giro = por(entero(k), paso);
    p = { x: mas(p.x, por(lado, cosenoGrados(giro))), y: mas(p.y, por(lado, senoGrados(giro))) };
    return este;
  });
  return {
    ok: true, vertices,
    dado: {
      lados: vertices.map(() => lado), angulos: vertices.map(() => menos(entero(180), paso)), paralelos: [],
      escritos: clase === "lado" ? [0] : [], regular: { radio, apotema, dato: clase },
    },
  };
}

type Uno = (clase: DatoCuadrilatero["clase"], ...ks: readonly number[]) => Valor | null;

/** El vértice `A` va en el origen y `AB` en horizontal; la cometa, con su eje vertical. */
export function resolverCuadrilatero(clase: ClaseCuadrilatero, datos: readonly (DatoCuadrilatero & { readonly v: Valor })[]): ResolucionPoligono {
  for (const d of datos) {
    if (d.clase === "angulo" ? !(d.v.n > 0 && d.v.n < 180) : !(d.v.n > 0)) return fallo(d.clase === "angulo" ? "angulos" : "positivo", corto(d.v.n));
  }
  const cero = entero(0), noventa = entero(90), recta = entero(180), suplemento = (g: Valor): Valor => menos(recta, g);
  // Dos datos que dicen lo mismo de lados iguales se contradicen o sobran: solo vale uno.
  let usados = 0;
  const uno: Uno = (c, ...ks) => {
    const hay = datos.filter((d) => d.clase === c && ks.includes(d.k));
    usados += hay.length ? 1 : 0;
    return hay[0]?.v ?? null;
  };
  const anguloA = (): Valor | null => {
    const a = uno("angulo", 0, 2), b = a ? null : uno("angulo", 1, 3);
    return a ?? (b && suplemento(b));
  };
  const sobra = (cuantos: number): boolean => datos.length !== cuantos || usados !== cuantos;
  const arco = (coseno: number): Valor => valor(Math.acos(Math.max(-1, Math.min(1, coseno))) * 180 / Math.PI);
  const cerrar = (vertices: readonly Punto[], lados: readonly Valor[], angulos: readonly Valor[] | null, paralelos: MedidasDadas["paralelos"]): ResolucionPoligono => {
    if (!vertices.every((p) => Number.isFinite(p.x.n) && Number.isFinite(p.y.n)) || lados.some((l) => !(l.n > 0)) || clasificarPoligono(vertices) === "cruzado") return fallo("contradiccion");
    const escritos = datos.filter((d) => d.clase === "lado").map((d) => d.k);
    return { ok: true, vertices, dado: { lados, angulos: angulos ?? angulosDe(vertices).map((a) => valor(a * 180 / Math.PI)), paralelos, escritos } };
  };
  const conBase = (a: Valor, b: Valor, A: Valor, alto?: Valor): ResolucionPoligono => {
    const x = por(b, cosenoGrados(A)), y = alto ?? por(b, senoGrados(A)), B = suplemento(A);
    return cerrar([{ x: cero, y: cero }, { x: a, y: cero }, { x: mas(a, x), y }, { x, y }], [a, b, a, b], [A, B, A, B], [[0, 2], [1, 3]]);
  };
  const conAltura = (a: Valor, b: Valor, h: Valor): ResolucionPoligono => {
    const x2 = menos(cuadrado(b), cuadrado(h));
    if (x2.n < 0) return fallo("contradiccion");
    const x = raiz(x2), G = x.n === 0 ? noventa : arco(x.n / b.n), H = suplemento(G);
    return cerrar([{ x: cero, y: cero }, { x: a, y: cero }, { x: mas(a, x), y: h }, { x, y: h }], [a, b, a, b], [G, H, G, H], [[0, 2], [1, 3]]);
  };

  switch (clase) {
    case "cuadrado": {
      const l = uno("lado", 0, 1, 2, 3), d = l ? null : uno("diagonal", 0, 1), s = l ?? (d && entre(d, raiz(DOS)));
      return !s || sobra(1) ? fallo("datos", clase) : conBase(s, s, noventa);
    }
    case "rectangulo": {
      const a = uno("lado", 0, 2), b = uno("lado", 1, 3), d = uno("diagonal", 0, 1);
      if (sobra(2)) return fallo("datos", clase);
      if (a && b) return conBase(a, b, noventa);
      const dado = (a ?? b)!, otro = menos(cuadrado(d!), cuadrado(dado));
      if (!(otro.n > 0)) return fallo("contradiccion");
      return a ? conBase(a, raiz(otro), noventa) : conBase(raiz(otro), b!, noventa);
    }
    case "rombo": {
      const l = uno("lado", 0, 1, 2, 3), A = anguloA(), p = uno("diagonal", 0), q = uno("diagonal", 1), h = uno("altura", 0);
      if (sobra(2)) return fallo("datos", clase);
      if (l && A) return conBase(l, l, A);
      if (l && h) return conAltura(l, l, h);
      if (h && A) { const s = entre(h, senoGrados(A)); return conBase(s, s, A, h); }
      if (h) return fallo("datos", clase);
      const mitadA = A && entre(A, DOS);
      const s = l ?? (p && q ? entre(raiz(mas(cuadrado(p), cuadrado(q))), DOS) : p ? entre(p, por(DOS, cosenoGrados(mitadA!))) : entre(q!, por(DOS, senoGrados(mitadA!))));
      if (A) return conBase(s, s, A);
      const s2 = cuadrado(s), q2 = q ? cuadrado(q) : menos(por(entero(4), s2), cuadrado(p!));
      if (!(q2.n > 0 && q2.n < 4 * s2.n)) return fallo("contradiccion");
      const coseno = menos(entero(1), entre(q2, por(DOS, s2))), x = por(s, coseno), y = raiz(menos(s2, cuadrado(x)));
      const grados = arco(coseno.n), exactos = coseno.n === 0 ? noventa : grados;
      return cerrar([{ x: cero, y: cero }, { x: s, y: cero }, { x: mas(s, x), y }, { x, y }], [s, s, s, s], [exactos, suplemento(exactos), exactos, suplemento(exactos)], [[0, 2], [1, 3]]);
    }
    case "paralelogramo": {
      const a = uno("lado", 0, 2), b = uno("lado", 1, 3), A = anguloA(), p = uno("diagonal", 0), q = uno("diagonal", 1), h = uno("altura", 0);
      if (sobra(3)) return fallo("datos", clase);
      if (a && b && A) return conBase(a, b, A);
      if (a && A && h) return conBase(a, entre(h, senoGrados(A)), A, h);
      if (a && b && h) return conAltura(a, b, h);
      if (a && b && (p || q)) {
        const suma = mas(cuadrado(a), cuadrado(b)), x = p ? entre(menos(cuadrado(p), suma), por(DOS, a)) : entre(menos(suma, cuadrado(q!)), por(DOS, a));
        const y2 = menos(cuadrado(b), cuadrado(x));
        if (!(y2.n > 0)) return fallo("contradiccion");
        const y = raiz(y2), G = x.n === 0 ? noventa : arco(x.n / b.n);
        return cerrar([{ x: cero, y: cero }, { x: a, y: cero }, { x: mas(a, x), y }, { x, y }], [a, b, a, b], [G, suplemento(G), G, suplemento(G)], [[0, 2], [1, 3]]);
      }
      return fallo("datos", clase);
    }
    case "trapecio": {
      const a = uno("lado", 0), c = uno("lado", 2), b = uno("lado", 1), d = uno("lado", 3), h = uno("altura", 0);
      const A = uno("angulo", 0) ?? (uno("angulo", 3) && suplemento(uno("angulo", 3)!)), B = uno("angulo", 1) ?? (uno("angulo", 2) && suplemento(uno("angulo", 2)!));
      const extra = datos.length - 2;
      if (!a || !c || extra < 1 || extra > 2) return fallo("datos", clase);
      const e = menos(a, c), tangente = (g: Valor): Valor => entre(senoGrados(g), cosenoGrados(g)), cot = (g: Valor): Valor => entre(cosenoGrados(g), senoGrados(g));
      let x: Valor, y: Valor;
      if (extra === 1) {
        x = entre(e, DOS);
        const pata = b ?? d, G = A ?? B, y2 = pata && menos(cuadrado(pata), cuadrado(x));
        y = h ?? (y2 ? raiz(y2) : por(x, tangente(G!)));
      } else if (h && (A || B)) { y = h; x = A ? por(h, cot(A)) : menos(e, por(h, cot(B!))); }
      else if (A && B) { y = entre(e, mas(cot(A), cot(B))); x = por(y, cot(A)); }
      else if (A && d) { x = por(d, cosenoGrados(A)); y = por(d, senoGrados(A)); }
      else if (B && b) { x = menos(e, por(b, cosenoGrados(B))); y = por(b, senoGrados(B)); }
      else if (b && d) { x = entre(mas(menos(cuadrado(d), cuadrado(b)), cuadrado(e)), por(DOS, e)); y = raiz(menos(cuadrado(d), cuadrado(x))); }
      else if (h && d) { x = raiz(menos(cuadrado(d), cuadrado(h))); y = h; }
      else if (h && b) { x = menos(e, raiz(menos(cuadrado(b), cuadrado(h)))); y = h; }
      else return fallo("datos", clase);
      if (!(y.n > 0) || !Number.isFinite(x.n)) return fallo("contradiccion");
      const v = [{ x: cero, y: cero }, { x: a, y: cero }, { x: mas(x, c), y }, { x, y }], lados = ladosDe(v);
      const isosceles = extra === 1, pata = b ?? d ?? lados[3];
      return cerrar(v, [a, isosceles ? pata : b ?? lados[1], c, isosceles ? pata : d ?? lados[3]], null, [[0, 2]]);
    }
    case "cometa": {
      const a = uno("lado", 0, 3), b = uno("lado", 1, 2), p = uno("diagonal", 0), q = uno("diagonal", 1), A = uno("angulo", 0), B = uno("angulo", 1, 3), C = uno("angulo", 2);
      if (sobra(3)) return fallo("datos", clase);
      // `arriba` y `abajo` miden desde el cruce de las diagonales hasta A y C; `m`, media BD.
      let arriba: Valor, abajo: Valor, m: Valor;
      const cateto = (hip: Valor, otro: Valor): Valor => raiz(menos(cuadrado(hip), cuadrado(otro)));
      if (a && b && q) { m = entre(q, DOS); arriba = cateto(a, m); abajo = cateto(b, m); }
      else if (a && b && (p || B)) {
        const eje = p ?? raiz(menos(mas(cuadrado(a), cuadrado(b)), por(por(DOS, por(a, b)), cosenoGrados(B!))));
        arriba = entre(mas(menos(cuadrado(a), cuadrado(b)), cuadrado(eje)), por(DOS, eje)); abajo = menos(eje, arriba); m = cateto(a, arriba);
      } else if (a && b && A) { const g = entre(A, DOS); m = por(a, senoGrados(g)); arriba = por(a, cosenoGrados(g)); abajo = cateto(b, m); }
      else if (a && b && C) { const g = entre(C, DOS); m = por(b, senoGrados(g)); abajo = por(b, cosenoGrados(g)); arriba = cateto(a, m); }
      else if (p && a && A) { const g = entre(A, DOS); m = por(a, senoGrados(g)); arriba = por(a, cosenoGrados(g)); abajo = menos(p, arriba); }
      else return fallo("datos", clase);
      const v = [{ x: cero, y: arriba }, { x: menos(cero, m), y: cero }, { x: cero, y: menos(cero, abajo) }, { x: m, y: cero }];
      if (!(m.n > 0) || !(arriba.n + abajo.n > 0) || !Number.isFinite(arriba.n + abajo.n)) return fallo("contradiccion");
      const lados = ladosDe(v), ba = b ?? lados[1];
      return cerrar(v, [a, ba, ba, a], null, []);
    }
  }
}
