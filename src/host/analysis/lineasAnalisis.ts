import {expresionesPuntoAlgebraico,expresionExactaLatex} from "../../CAS/api";
// Convierte el análisis de una curva (cartesiana, implícita, polar, paramétrica, derivada,
// integral) en las líneas del cuadro ⓘ. Lógica pura: recibe el análisis ya calculado y devuelve
// strings; montar el cuadro es cosa de la interfaz.
//
// Reglas comunes:
//   • Cada línea aparece solo si hay algo que decir; una ausencia no se rellena con «no tiene».
//   • Las simetrías se afirman pero nunca se niegan: los tests son condiciones suficientes.
//   • Cada número declara su `Origen` (ver `formatoNumero`). Por defecto es `"medido"`: el valor
//     sale de un método numérico (bisección, ajuste, cuadratura, muestreo) y enseñar más cifras
//     sería enseñar ruido. `"evaluado"` queda para lo que se calcula sin estimar: `f(0)`, la
//     derivada simbólica en el origen, los límites escritos y los intervalos declarados.
//
// Una línea es prosa con la matemática entre `$…$`, que `pintarLineaPanel` compone con KaTeX.
// Los delimitadores los pone cada mensaje traducido (contrato en `i18n/textos.ts`, `resumen`).

import { t } from "../../i18n";
import {
  estadoGrupo, raicesALatex, type Vertice, type IntervaloRaiz,
} from "../../solver/analisis";
import { cuerpoAreaLatexExacto } from "./areaIntegral";
import {
  numeroALatex, puntoALatex, intervaloALatex, listaALatex,
} from "../../engine/analysis/formatoNumero";
import type { AnalisisPolar, PatronPolar } from "../../engine/analysis/analisisPolar";
import type { AnalisisParametrico, FamiliaParametrica } from "../../engine/analysis/analisisParametrico";
import type { AnalisisDerivada, TipoCritico } from "../../engine/analysis/analisisDerivada";
import type { AnalisisIntegral } from "../../engine/analysis/analisisIntegral";
import type { NotablesImplicita } from "../../CAS/api-legado";
import type { ResultadoBloque, Solucion } from "../../CAS/api-legado";
import { DOMINIO_X } from "../../CAS/api-legado";
import { aLatexE } from "../../CAS/api-legado";
import { infinitasPorPeriodicidad } from "../info/infinitasPeriodicas";

/**
 * Cuántos críticos o inflexiones enumera el ⓘ de _derivate antes de resumirlos. Es un límite de
 * lectura, no de análisis: `estadoGrupo` ya resume los grupos numerosos y los periódicos.
 */
const MAX_LISTA_DERIVADA = 6;

/**
 * Las líneas del resumen cartesiano (_graph con una y = f(x)): intersección con Y, raíces y
 * vértices. `interseccionY` es f(0) ya evaluada e `idénticamenteCero` viene de simplificar la
 * expresión: este módulo no puede averiguarlas por su cuenta.
 */
export type EstadoRaicesResumen=import("../../CAS/api").PresentacionRaicesReales|{readonly estado:"calculando"|"no-disponible";
  readonly diagnostico?:{readonly estado:string;readonly motivo?:string}};
/** Display projection only; this never decides root existence, equality or
 * completeness. Small nonzero roots must not snap to integer zero. */
function raizAproximadaLatex(n:number):string {
  if(n!==0&&(Math.abs(n)<1e-3||Math.abs(n)>=1e15)){
    const s=Number(n.toPrecision(5)).toString(),m=/^(.+)e([+-]?\d+)$/.exec(s);
    return m?`${m[1]}\\times 10^{${Number(m[2])}}`:s;
  }
  return numeroALatex(n);
}
export function lineasResumen(
  analisis: { raices: readonly number[]; vertices: readonly Vertice[];
    intervalosRaiz: readonly IntervaloRaiz[] },
  interseccionY: number | readonly number[],
  esTrig: boolean,
  identicamenteCero: boolean,
  raicesCertificadas?:EstadoRaicesResumen
): string[] {
  const T = t().resumen;
  const lineas: string[] = [];
  if (identicamenteCero && !raicesCertificadas) {
    lineas.push(T.interseccionY(puntoALatex(0, 0, "evaluado")));
    lineas.push(T.identicamenteCero);
    return lineas;
  }

  // La intersección con Y es `f(0)` evaluada; raíces y vértices se quedan en `"medido"`.
  const ys=typeof interseccionY==="number"?[interseccionY]:interseccionY;
  const interceptos=new Set<string>();
  for(const y of ys)interceptos.add(Number.isFinite(y)?T.interseccionY(puntoALatex(0,y,"evaluado")):T.interseccionYNoDefinida);
  lineas.push(...interceptos);

  // Un tramo de raíces (x∈[0,1) de ⌊x⌋) cuenta como un elemento del grupo, no como sus infinitos
  // puntos.
  const estR = estadoGrupo(analisis.raices.length + analisis.intervalosRaiz.length, esTrig);
  if(raicesCertificadas) {
    const v="estado" in raicesCertificadas?undefined:raicesCertificadas,g=v?.resumenGlobal;
    if(g?.tipo==="periodico")lineas.push(T.raicesInfinitas);
    else if(g?.tipo==="finito")lineas.push(g.valores.length>20?T.raicesDemasiadas:g.valores.length?`${T.raicesPrefijo}$${g.valores.join(",\\ ")}$`:T.noRaices);
    else if(g?.tipo==="dominio"){
      lineas.push(g.todo?T.identicamenteCero:`${T.raicesPrefijo}$x\\in ${g.latex}$`);
      if(g.todo)return lineas;
    }else{
      const puntos=(v?.raices??[]).map(a=>a.aproximacion===undefined?a.intervalo:raizAproximadaLatex(a.aproximacion));
      // Preserve independently certified entries even if their display rounds
      // alike. Numeric candidates are supplemental, never a completeness proof.
      for(const n of analisis.raices){const texto=raizAproximadaLatex(n);if(!puntos.includes(texto))puntos.push(texto);}
      const intervalos=analisis.intervalosRaiz.map(a=>({...a,a:Math.max(-10,a.a),b:Math.min(10,a.b),
        cerradoA:a.a< -10?true:a.cerradoA,cerradoB:a.b>10?true:a.cerradoB})).filter(a=>a.a<=a.b);
      if(puntos.length+intervalos.length>20)lineas.push(T.raicesDemasiadas);
      else if(puntos.length||intervalos.length){
        const partes=[...puntos,...(intervalos.length?[raicesALatex(intervalos,[])]:[]),...(v?.intervalosDeCeros??[]).map(i=>`x\\in ${i}`)];
        lineas.push(`${T.raicesAproximadasPrefijo}$${partes.join(",\\ ")}$`);
      }else if(v?.conjuntoExacto)lineas.push(`${T.raicesPrefijo}$x\\in ${v.conjuntoExacto}$`);
      else if(v?.intervalosDeCeros.length)lineas.push(`${T.raicesPrefijo}$x\\in ${v.intervalosDeCeros.join("\\cup ")}$`);
      else if(v?.completitud==="completa-en-intervalo")lineas.push(`${T.raicesIntervalo(v.intervalo)} $\\varnothing$`);
      // Pending, unavailable and empty partial searches keep their structured
      // diagnostics. They add neither operational prose nor a false absence.
    }
  }
  else if (estR === "infinitas") lineas.push(T.raicesInfinitas);
  else if (estR === "demasiadas") lineas.push(T.raicesDemasiadas);
  else if (analisis.intervalosRaiz.length > 0)
    lineas.push(`${T.raicesPrefijo}$${raicesALatex(analisis.intervalosRaiz, analisis.raices)}$`);
  else if (analisis.raices.length > 0)
    lineas.push(`${T.raicesPrefijo}$${listaALatex(analisis.raices)}$`);
  else lineas.push(T.noRaices);

  const vertices=analisis.vertices.filter((v,k,vs)=>vs.findIndex(w=>w.x===v.x&&w.y===v.y&&w.tipo===v.tipo)===k);
  const estV = estadoGrupo(vertices.length, esTrig);
  if (estV === "infinitas") lineas.push(T.verticesInfinitos);
  else if (estV === "demasiadas") lineas.push(T.verticesDemasiados);
  else if (vertices.length > 0)
    for (const v of vertices)
      lineas.push((v.tipo === "min" ? T.verticeMin : T.verticeMax)(puntoALatex(v.x, v.y)));
  else lineas.push(T.noVertices);

  return lineas;
}

/** Cuántos puntos enumera el cuadro de una implícita antes de resumirlos. */
const MAX_LISTA_IMPLICITA = 12;

/**
 * Las líneas del resumen de una curva implícita, a partir de lo que el motor dedujo de su
 * ecuación (`notablesDeImplicita`), no de lo que se ve en el plano. Cada grupo acaba en uno de
 * tres desenlaces:
 *
 *   • Enumerado y vacío  → «no hay», una afirmación respaldada.
 *   • Enumerado con lista → los puntos, exactos cuando el sistema es polinómico.
 *   • Sin resolver        → no se dice nada del grupo y el pie lo advierte: escribir «no hay
 *     raíces» porque el motor no supo encontrarlas sería mentir.
 */
export function lineasImplicita(N: NotablesImplicita, hayTrigonometria: boolean): string[] {
  const T = t().resumen;
  const lineas: string[] = [];
  let sinDeterminar = false;
  const exploradas = new Set<"x" | "y">();

  /** Anota los matices del grupo y dice si se puede AFIRMAR algo sobre él. */
  const afirmable = (r: ResultadoBloque | null): boolean => {
    if (r === null || r.tipo === "noResoluble" || r.parcial) { sinDeterminar = true; return false; }
    for (const v of r.exploradas) exploradas.add(v);
    return true;
  };

  const iy = N.interseccionesY;
  if (afirmable(iy)) {
    if (iy.tipo === "solape") lineas.push(T.interseccionesYInfinitas);
    else if (infinitasPorPeriodicidad(iy, hayTrigonometria)) lineas.push(T.interseccionesYInfinitas);
    else if (iy.puntos.length > MAX_LISTA_IMPLICITA) lineas.push(T.interseccionesYDemasiadas);
    else if (iy.puntos.length === 0) lineas.push(T.noCortaY);
    else for (const p of iy.puntos) lineas.push(T.interseccionY(puntoALatex(0, p.y)));
  }

  const r = N.raices;
  if (afirmable(r)) {
    if (r.tipo === "solape") lineas.push(T.raicesInfinitas);
    else if (infinitasPorPeriodicidad(r, hayTrigonometria)) lineas.push(T.raicesInfinitas);
    else if (r.puntos.length > MAX_LISTA_IMPLICITA) lineas.push(T.raicesDemasiadas);
    else if (r.puntos.length === 0) lineas.push(T.noRaices);
    else lineas.push(`${T.raicesPrefijo}$${listaExactaALatex(r.puntos, "x")}$`);
  }

  // Vértices: tangente horizontal (∂F/∂x = 0, con ∂F/∂y ≠ 0).
  const v = N.vertices;
  if (afirmable(v) && v !== null) {
    // Un solape significa que ∂F/∂x se anula sobre toda la curva: una recta horizontal, que no
    // tiene vértices.
    if (v.tipo === "solape") lineas.push(T.verticesInfinitos);
    else if (infinitasPorPeriodicidad(v, hayTrigonometria)) lineas.push(T.verticesInfinitos);
    else if (v.puntos.length > MAX_LISTA_IMPLICITA) lineas.push(T.verticesDemasiados);
    else if (v.puntos.length === 0) lineas.push(T.noVertices);
    else for (const p of v.puntos) lineas.push(T.vertice(puntoALatex(p.x, p.y)));
  }

  // Los pies (de dónde salen los números y qué quedó sin determinar) solo cuando aplican: una
  // curva polinómica resuelta entera tiene un resumen completo sobre ℝ.
  const aproximado = [N.raices, N.interseccionesY, N.vertices]
    .some((g) => g !== null && g.aproximado);
  if (aproximado) {
    const vars = exploradas.size > 0 ? [...exploradas].join(", ") : "x";
    lineas.push(t().solucion.enIntervalo(String(DOMINIO_X[0]), String(DOMINIO_X[1]), vars));
  }
  if (sinDeterminar) lineas.push(T.sinDeterminar);
  return lineas;
}

/** La coordenada pedida de cada punto, exacta cuando la hay, como un solo fragmento matemático. */
function listaExactaALatex(puntos: readonly Solucion[], eje: "x" | "y"): string {
  return puntos
    .map((p) => {
      if(p.presentacionAlgebraica)return p.presentacionAlgebraica.latex[eje==="x"?0:1];
      if(p.algebraico)return expresionExactaLatex(expresionesPuntoAlgebraico(p.algebraico)[eje==="x"?0:1],{notacionLMath:true,multiplicacionImplicita:true});
      const exacto = eje === "x" ? p.exactoX : p.exactoY;
      return exacto !== null ? aLatexE(exacto) : numeroALatex(eje === "x" ? p.x : p.y);
    })
    .join(",\\ ");
}

export function nombrePatron(p: PatronPolar): string {
  const P = t().polar.patron;
  switch (p.tipo) {
    case "circunferenciaCentrada": return P.circunferenciaCentrada;
    case "circunferenciaPorPolo": return P.circunferenciaPorPolo;
    case "rosa": return P.rosa(String(p.petalos));
    case "cardioide": return P.cardioide;
    case "limaconLazo": return P.limaconLazo;
    case "limaconHoyuelo": return P.limaconHoyuelo;
    case "limaconConvexo": return P.limaconConvexo;
  }
}

/**
 * Las líneas del ⓘ de una curva polar, en orden de prioridad: qué es, cada cuánto se repite, sus
 * simetrías, el rango del radio, dónde están sus extremos, si toca el origen y el área barrida.
 * Con radio constante se omiten los extremos: coinciden con el rango ya dicho.
 */
export function lineasPolar(a: AnalisisPolar): string[] {
  const T = t().polar;
  const lineas: string[] = [];

  const familia = a.patron ? nombrePatron(a.patron) : null;
  lineas.push(familia ? `${T.titulo} · ${familia}` : T.titulo);

  // Toda polar se cierra al dar la vuelta, así que un periodo de 2π sin repetición interna no
  // distingue a esta curva. Solo se dice cuando se repite varias veces por vuelta o tarda más de
  // una vuelta en cerrarse (r=sin(θ/10) necesita 20π).
  const periodoInformativo = a.periodoR !== null &&
    (a.ordenRotacional !== null || a.periodoR > 2 * Math.PI + 1e-6);
  if (periodoInformativo && a.periodoR !== null) {
    const trozos = [T.periodo(numeroALatex(a.periodoR))];
    if (a.ordenRotacional !== null)
      trozos.push(T.ordenRotacional(String(a.ordenRotacional)));
    lineas.push(trozos.join(" · "));
  }

  if (a.simetrias.length > 0) {
    const nombres = a.simetrias.map((s) =>
      s === "polo" ? T.simetriaPolo :
      s === "ejePolar" ? T.simetriaEjePolar : T.simetriaVertical);
    lineas.push(T.simetriasPrefijo + nombres.join(", "));
  }

  const radioConstante = Math.abs(a.rMax - a.rMin) < 1e-9;
  if (radioConstante) {
    lineas.push(T.radioConstante(numeroALatex(a.rMax)));
  } else {
    lineas.push(T.rangoRadial(numeroALatex(a.rMin), numeroALatex(a.rMax)));
    if (a.cambiaSigno) lineas.push(T.cambiaSigno);

    // Los extremos van en una línea y solo con su ángulo: el valor de r ya lo dio el rango. El
    // «(+ k·P)» solo se añade cuando la figura se repite varias veces por vuelta.
    const extremos = T.extremosEn(
      numeroALatex(a.thetaRMax), numeroALatex(a.thetaRMin));
    lineas.push(
      a.ordenRotacional !== null && a.periodoR !== null
        ? T.masMultiplos(extremos, numeroALatex(a.periodoR))
        : extremos);
  }

  if (a.angulosPolo === null) lineas.push(T.poloDemasiados);
  else if (a.angulosPolo.length === 0) lineas.push(T.noPasaPorPolo);
  else lineas.push(T.pasaPorPolo(listaALatex(a.angulosPolo)));

  if (a.areaBarrida !== null)
    lineas.push(T.areaBarrida(
      numeroALatex(a.areaBarrida), numeroALatex(a.intervaloArea)));

  return lineas;
}

export function nombreFamilia(f: FamiliaParametrica): string {
  const F = t().parametrica.familia;
  switch (f.tipo) {
    case "circunferencia": return F.circunferencia;
    case "elipse": return F.elipse;
    case "lissajous":
      return F.lissajous(String(f.a), String(f.b), numeroALatex(f.desfase));
  }
}

/**
 * Las líneas del ⓘ de una curva paramétrica: qué es, intervalo, caja, si toca el origen,
 * simetrías, autointersecciones, longitud y área. Mismas reglas que la polar.
 *
 * El área se rotula algebraica a propósito: ½∮(x dy − y dx) cuenta el sentido de giro, y en una
 * Lissajous los lóbulos opuestos se cancelan. Solo aparece cuando la curva se cierra.
 */
export function lineasParametricas(a: AnalisisParametrico): string[] {
  const T = t().parametrica;
  const lineas: string[] = [];

  const familia = a.familia ? nombreFamilia(a.familia) : null;
  lineas.push(familia ? `${T.titulo} · ${familia}` : T.titulo);

  // Intervalo, cierre y periodo en una sola línea: son la misma pregunta y caben pocas líneas.
  const trozos = [T.intervalo(numeroALatex(a.tMin, "evaluado"), numeroALatex(a.tMax, "evaluado"))];
  if (a.cerrada) trozos.push(T.cerrada);
  if (a.periodo !== null) {
    trozos.push(a.periodoExcedeDominio
      ? T.periodoExcede(numeroALatex(a.periodo))
      : T.periodo(numeroALatex(a.periodo)));
  }
  lineas.push(trozos.join(" · "));

  lineas.push(T.caja(
    numeroALatex(a.xMin), numeroALatex(a.xMax),
    numeroALatex(a.yMin), numeroALatex(a.yMax)));

  if (a.pasaPorOrigen) lineas.push(T.pasaPorOrigen);

  if (a.simetrias.length > 0) {
    const nombres = a.simetrias.map((s) =>
      s === "origen" ? T.simetriaOrigen :
      s === "ejeX" ? T.simetriaEjeX : T.simetriaEjeY);
    lineas.push(T.simetriasPrefijo + nombres.join(", "));
  }

  // Con demasiados cruces el conteo no es fiable y se calla.
  if (a.autointersecciones !== null) {
    lineas.push(a.autointersecciones === 0
      ? T.sinAutointersecciones
      : T.autointersecciones(String(a.autointersecciones)));
  }

  const cierre: string[] = [];
  if (a.longitud !== null) cierre.push(T.longitud(numeroALatex(a.longitud)));
  if (a.areaAlgebraica !== null)
    cierre.push(T.areaAlgebraica(numeroALatex(a.areaAlgebraica)));
  if (cierre.length > 0) lineas.push(cierre.join(" · "));

  return lineas;
}


/**
 * Las líneas del ⓘ de una derivada: qué hace f, leído en f′. Pendiente en el origen, críticos
 * clasificados, crecimiento, inflexiones y puntos angulosos, con los nombres que tienen para f.
 *
 * Los grupos numerosos se resumen como en el resumen cartesiano (`estadoGrupo`). Si un tramo
 * muere en el borde del muestreo sin llegar a ±∞, se anuncia el rango analizado: hay críticos
 * fuera sin listar.
 */
export function lineasDerivada(
  A: AnalisisDerivada, esTrig: boolean
): { texto: string; sangrado?: boolean }[] {
  const T = t().derivada;
  const lineas: { texto: string; sangrado?: boolean }[] = [{ texto: T.titulo }];
  const push = (texto: string, sangrado?: boolean) => lineas.push({ texto, sangrado });

  if (A.pendienteEn0 !== null)
    push(T.pendienteEn0(numeroALatex(A.pendienteEn0, "evaluado")));

  const nombreTipo = (tipo: TipoCritico): string => T.tipo[tipo];
  const estCriticos = estadoGrupo(A.criticos.length, esTrig);
  if (estCriticos === "infinitas") push(T.criticosInfinitos);
  else if (estCriticos === "demasiadas" || A.criticos.length > MAX_LISTA_DERIVADA) {
    if (A.criticos.length > 0) push(T.criticosDemasiados);
  } else if (A.criticos.length === 1) {
    push(T.criticoUno(
      T.criticoItem(numeroALatex(A.criticos[0].x), nombreTipo(A.criticos[0].tipo))));
  } else if (A.criticos.length > 1) {
    push(T.criticosPrefijo);
    for (const c of A.criticos)
      push(T.criticoItem(numeroALatex(c.x), nombreTipo(c.tipo)), true);
  }

  if (A.monotonia !== null)
    for (const tramo of A.monotonia)
      push((tramo.creciente ? T.creciente : T.decreciente)(
        intervaloALatex(tramo.a, tramo.b)));

  const estInflex = estadoGrupo(A.inflexiones.length, esTrig);
  if (estInflex === "infinitas") push(T.inflexionesInfinitas);
  else if (estInflex === "demasiadas" || A.inflexiones.length > MAX_LISTA_DERIVADA) {
    if (A.inflexiones.length > 0) push(T.inflexionesDemasiadas);
  } else if (A.inflexiones.length === 1) {
    push(T.inflexionUna(numeroALatex(A.inflexiones[0])));
  } else if (A.inflexiones.length > 1) {
    push(T.inflexionesPrefijo);
    for (const x of A.inflexiones) push(T.punto(numeroALatex(x)), true);
  }

  // Los no derivables ya aparecen como críticos con su forma; aquí se dice que f′ no existe, otro
  // hecho. Con la lista de críticos resumida, esta es además la única que los nombra.
  if (A.noDerivables !== null && A.noDerivables.length > 0) {
    if (A.noDerivables.length === 1)
      push(T.noDerivableUno(numeroALatex(A.noDerivables[0])));
    else {
      push(T.noDerivablesPrefijo);
      for (const x of A.noDerivables) push(T.punto(numeroALatex(x)), true);
    }
  }

  if (A.acotadoPorRango)
    push(T.rangoAnalisis(numeroALatex(A.rango[0], "evaluado"), numeroALatex(A.rango[1], "evaluado")));

  return lineas;
}

/**
 * Las líneas del ⓘ de una integral definida: la región, el valor, qué es ese número (un área o
 * una diferencia de áreas) y el valor medio.
 *
 *   • Si el integrando no cruza el eje, valor y área coinciden y se dice uno solo.
 *   • Si lo cruza, el valor es la suma con signo y se añaden las dos áreas, solo cuando los
 *     trozos reconstruyen el total (ver `descomponer`).
 *
 * El valor va en KaTeX y sale del mismo reconocedor que el panel de la fórmula
 * (`cuerpoAreaLatexExacto`), para que los dos sitios no puedan discrepar.
 */
export function lineasIntegral(
  A: AnalisisIntegral, variable: string, source: string
): string[] {
  const T = t().integral;
  const lineas: string[] = [];

  // Si es impropia se dice dónde y que converge: su valor es aproximado.
  const cabecera = [T.titulo];
  if (A.impropia && A.singularidades.length > 0)
    cabecera.push(T.impropia(variable, listaALatex(A.singularidades, "evaluado")));
  lineas.push(cabecera.join(" · "));

  // Intervalo nulo: la integral es 0 y no hay región, signo ni valor medio (0/0) que describir.
  if (A.a === A.b) {
    lineas.push(T.intervaloVacio);
    return lineas;
  }

  lineas.push(T.intervalo(
    numeroALatex(Math.min(A.a, A.b), "evaluado"),
    numeroALatex(Math.max(A.a, A.b), "evaluado"), variable));
  // El intervalo se enseña ordenado (la región sombreada), así que hay que avisar del signo.
  if (A.invertido) lineas.push(T.limitesInvertidos);

  // Sin valor el bloque lleva velo y este panel no se monta: `numeroALatex` es la red de seguridad.
  const { cuerpo, conector } = cuerpoAreaLatexExacto(source);
  const tex = cuerpo
    ? (conector === "=" ? cuerpo : `\\approx ${cuerpo}`)
    : numeroALatex(A.valor);
  // Con los límites al revés el signo deja de ser el del dibujo (∫₂⁰x²dx es negativa con la curva
  // encima del eje): no se rotula, la línea de límites invertidos ya lo explica.
  const nota = A.invertido ? null :
    A.signo === 1 ? T.valorEsArea :
    A.signo === -1 ? T.valorBajoEje :
    A.signo === 0 ? T.integrandoNulo :
    T.valorFirmado;   // cruza el eje (o lo cruza demasiadas veces para enumerarlo)
  lineas.push(`${T.valorPrefijo}$${tex}$${nota ? ` · ${nota}` : ""}`);

  if (A.signo === null) {
    if (A.cruces === null) lineas.push(T.crucesMuchos);
    else if (A.cruces.length > 0)
      lineas.push(T.cruces(variable, listaALatex(A.cruces)));
  }

  if (A.areaPositiva !== null && A.areaNegativa !== null) {
    lineas.push(T.areaPositiva(numeroALatex(A.areaPositiva)));
    lineas.push(T.areaNegativa(numeroALatex(A.areaNegativa)));
  }

  if (A.promedio !== null) lineas.push(T.promedio(numeroALatex(A.promedio)));

  return lineas;
}
