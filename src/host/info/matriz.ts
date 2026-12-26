import { conDecimal, igual, numero } from "../../complejos/latex";
import { desarrolloDe } from "../../matrices/desarrollo";
import { cosaLatex, matrizLatex, nodoLatex, tamanoLatex, tipoDe, tituloDe } from "../../matrices/latex";
import type { BloqueMatrices, Pieza } from "../../matrices/lectura";
import { altoDe, determinante, elevarM, esCuadrada, rango, traza, type Matriz } from "../../matrices/matriz";
import { diagonalizar, efectoDe, propiedadesDe } from "../../matrices/propiedades";
import { esDeDos } from "../../matrices/vista";
import { t } from "../../i18n";
import type { Fila, Seccion } from "./secciones";

function efecto(m: Matriz): Fila[] {
  if (!esDeDos(m)) return [];
  const T = t().matriz, cual = efectoDe(m), d = determinante(m), k = numero({ ...d, n: Math.abs(d.n) }), area = numero(d).tex.replace(/^-/, "");
  return [
    { rotulo: T.efecto, prosa: cual === "aplasta" ? T.aplasta : "" },
    ...(cual === "aplasta" ? [] : [{ rotulo: T.areas, valor: `\\times ${conDecimal({ tex: area, exacto: k.exacto }, Math.abs(d.n))}` }]),
    ...(cual === "invierte" ? [{ rotulo: "", prosa: T.invierte }] : []),
  ];
}
function datosDe(m: Matriz): Fila[] {
  const T = t().matriz, filas: Fila[] = [{ rotulo: T.tamano, valor: tamanoLatex(m) }], propias = propiedadesDe(m);
  if (propias.length) filas.push({ rotulo: T.tipo, prosa: propias.map((p) => T.tipos[p]).join(", ") });
  if (esCuadrada(m)) { const d = determinante(m), s = traza(m); filas.push({ rotulo: T.determinante, valor: conDecimal(numero(d), d.n) }, { rotulo: T.traza, valor: conDecimal(numero(s), s.n) }); }
  filas.push({ rotulo: T.rango, valor: String(rango(m)) });
  const inversa = esCuadrada(m) && altoDe(m) > 1 && altoDe(m) <= 3 ? elevarM(m, -1) : null;
  if (inversa) filas.push({ rotulo: T.inversa, valor: matrizLatex(inversa) });
  return [...filas, ...efecto(m)];
}

/** Una sección por línea; la elegida va primero y abierta. Los pasos sobran si ya están en la pizarra. */
export function seccionesMatriz(b: BloqueMatrices, elegida: number, enPizarra: boolean, color: (i: number) => string): Seccion[] {
  const T = t().matriz;
  const pasos = (p: Pieza): Fila[] => desarrolloDe(p, T.fila).flatMap((s, i): Fila[] => [
    { ...(i ? {} : { rotulo: t().geo.desarrollo }), valor: `${s.notas ? `{\\scriptstyle ${s.notas.join(",\\;")}}\\quad ` : ""}${s.tex}`, apilada: true },
    ...(s.aviso ? [{ rotulo: "", prosa: T.avisos[s.aviso] }] : []),
  ]);
  const filasDe = (p: Pieza, conPasos: boolean): Fila[] => {
    if (p.clase === "valor") {
      const desarrollo = conPasos && p.operacion ? pasos(p) : [];
      if (p.cosa.t === "matriz") return [...datosDe(p.cosa.m), ...desarrollo];
      const de = p.nodo.t === "fn" && p.nodo.f === "det" && p.operacion && "a" in p.operacion && !("t" in p.operacion.a) ? efecto(p.operacion.a) : [];
      return [{ rotulo: "", valor: `${tituloDe(p)}${igual(cosaLatex(p.cosa))}` }, ...de, ...desarrollo];
    }
    if (p.clase === "sistema") return [
      { rotulo: T.avisos[tipoDe(p)], prosa: "" }, { rotulo: T.rango, valor: `\\operatorname{rank}A=${p.solucion.rangoA},\\quad \\operatorname{rank}[A|B]=${rango({ filas: p.solucion.reduccion.matriz.filas })}`, apilada: true },
      ...(conPasos ? pasos(p) : []),
    ];
    if (p.clase === "estudio") return [...p.hallazgo.halladas.map((valor): Fila => ({ valor, apilada: true })), ...(p.hallazgo.aviso ? [{ rotulo: "", prosa: T.avisos[p.hallazgo.aviso] }] : []), ...(conPasos ? pasos(p) : [])];
    const d = diagonalizar(p), a = p.nodo.t === "nombre" ? nodoLatex(p.nodo) : "A";
    return [
      ...(d ? [{ rotulo: T.diagonalizacion, valor: `${a}=PDP^{-1}` }, { rotulo: "", valor: `P=${matrizLatex(d.p)},\\quad D=${matrizLatex(d.d)}`, apilada: true }] : [{ rotulo: T.diagonalizacion, prosa: T.noDiagonalizable }]),
      ...(conPasos ? pasos(p) : []),
    ];
  };
  const una = (i: number): Seccion => ({ titulo: tituloDe(b.piezas[i]) || cosaLatex((b.piezas[i] as { cosa: Parameters<typeof cosaLatex>[0] }).cosa).tex, color: color(i), plegable: i !== elegida, filas: filasDe(b.piezas[i], i !== elegida || !enPizarra) });
  return b.piezas.length ? [elegida, ...b.piezas.map((_, i) => i).filter((i) => i !== elegida)].map(una) : [];
}
