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
  numeroALatex, puntoALatex, medidaALatex, listaMedidaALatex, puntoMedidoALatex, intervaloMedidoALatex, fundirAproximados,
} from "../../engine/analysis/formatoNumero";
import type { AnalisisPolar, PatronPolar } from "../../engine/analysis/analisisPolar";
import type { AnalisisParametrico, FamiliaParametrica } from "../../engine/analysis/analisisParametrico";
import type { AnalisisDerivada, TipoCritico } from "../../engine/analysis/analisisDerivada";
import type { AnalisisIntegral } from "../../engine/analysis/analisisIntegral";
import type { NotablesImplicita } from "../../CAS/api-legado";
import type { ResultadoBloque, Solucion } from "../../CAS/api-legado";
import { huecosDe } from "../../solver/huecos";
import { extremoLatex, imagenExacta } from "../../solver/puntoExacto";
import type { PuntoExacto, RaicesExactas } from "../cas/contrato";
import { DOMINIO_X } from "../../CAS/api-legado";
import { aLatexE } from "../../CAS/api-legado";
import { infinitasPorPeriodicidad } from "../info/infinitasPeriodicas";

/**
 * Cuántos críticos o inflexiones enumera el ⓘ de _derivate antes de resumirlos. Es un límite de
 * lectura, no de análisis: `estadoGrupo` ya resume los grupos numerosos y los periódicos.
 */
const MAX_LISTA_DERIVADA = 6;
/** Lo que puede separarse un extremo muestreado de su abscisa exacta. */
const CERCA_EXTREMO = 1e-3;

/**
 * Las líneas del resumen cartesiano (_graph con una y = f(x)): intersección con Y, raíces y
 * vértices. `interseccionY` es f(0) ya evaluada e `idénticamenteCero` viene de simplificar la
 * expresión: este módulo no puede averiguarlas por su cuenta.
 */
export type EstadoRaicesResumen=(import("../../CAS/api").PresentacionRaicesReales&{readonly exactas?:RaicesExactas;readonly estacionarios?:readonly PuntoExacto[];readonly enCero?:string})|{readonly estado:"calculando"|"no-disponible";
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
const REALES="\\in\\mathbb{R}",TODOS=`x${REALES}`;
/** Las raíces en forma cerrada, si cuadran con lo que se sabe por el otro camino y aportan algo. */
function lineaRaicesExactas(v:Extract<EstadoRaicesResumen,{readonly completitud:string}>|undefined,vistas:readonly number[]):string|null {
  const e=v?.exactas,g=v?.resumenGlobal,T=t().resumen;
  if(e?.conjunto===TODOS)return T.identicamenteCero;
  if(e?.conjunto)return `${T.raicesPrefijo}$${e.conjunto}$`;
  if(!v||!e||v.intervalosDeCeros.length||v.conjuntoExacto||g?.tipo==="dominio")return null;
  const periodicas=e.periodos.some(p=>p>0);
  const es=(n:number)=>(a:number,i:number):boolean=>{const p=e.periodos[i],d=n-a;return Math.abs(p?d-p*Math.round(d/p):d)<=1e-4*Math.max(1,Math.abs(n));};
  if(g?.tipo==="finito"&&(periodicas||e.valores.length!==g.valores.length||!g.valores.some(s=>s.includes("\\operatorname"))))return null;
  if(g?.tipo==="periodico"&&!periodicas)return null;
  if(g?.tipo!=="finito"&&!vistas.every(n=>e.aproximadas.some(es(n))))return null;
  if(e.valores.length===0)return T.noRaices;
  return e.valores.length>20?T.raicesDemasiadas:`${T.raicesPrefijo}$${[...e.valores,...(periodicas?["k\\in\\mathbb{Z}"]:[])].join(",\\ ")}$`;
}
export function lineasResumen(
  analisis: { raices: readonly number[]; vertices: readonly Vertice[];
    intervalosRaiz: readonly IntervaloRaiz[] },
  interseccionY: number | readonly number[],
  esTrig: boolean,
  identicamenteCero: boolean,
  raicesCertificadas?:EstadoRaicesResumen,
  /** La función, si es una sola: sus puntos se escriben en forma cerrada cuando se demuestra. */
  expr?: string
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
  const raicesConocidas = raicesCertificadas && "completitud" in raicesCertificadas ? raicesCertificadas : undefined;
  const cortaY = (y: number): string => {
    if (expr === undefined) return puntoMedidoALatex(0, y, "evaluado");
    const tex = imagenExacta(expr, "0") ?? raicesConocidas?.enCero ?? null;
    return tex === null ? `\\approx ${puntoALatex(0, y, "evaluado")}` : `\\left(0,\\ ${tex}\\right)`;
  };
  const interceptos=new Set<string>();
  for(const y of ys)interceptos.add(Number.isFinite(y)?T.interseccionY(cortaY(y)):T.interseccionYNoDefinida);
  lineas.push(...interceptos);

  // Un tramo de raíces (x∈[0,1) de ⌊x⌋) cuenta como un elemento del grupo, no como sus infinitos
  // puntos.
  const estR = estadoGrupo(analisis.raices.length + analisis.intervalosRaiz.length, esTrig);
  if(raicesCertificadas) {
    const v="estado" in raicesCertificadas?undefined:raicesCertificadas,g=v?.resumenGlobal;
    const exacta=analisis.intervalosRaiz.length&&!v?.exactas?.conjunto?null:lineaRaicesExactas(v,analisis.raices);
    if(exacta!==null){lineas.push(exacta);if(exacta===T.identicamenteCero)return lineas;}
    else if(g?.tipo==="periodico")lineas.push(T.raicesInfinitas);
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
    lineas.push(`${T.raicesPrefijo}$${listaMedidaALatex(analisis.raices)}$`);
  else lineas.push(T.noRaices);

  const vertices=analisis.vertices.filter((v,k,vs)=>vs.findIndex(w=>w.x===v.x&&w.y===v.y&&w.tipo===v.tipo)===k);
  const estV = estadoGrupo(vertices.length, esTrig);
  if (estV === "infinitas") lineas.push(T.verticesInfinitos);
  else if (estV === "demasiadas") lineas.push(T.verticesDemasiados);
  else if (vertices.length > 0) {
    const exactos = raicesCertificadas && "completitud" in raicesCertificadas ? raicesCertificadas.estacionarios ?? [] : [];
    for (const v of vertices) {
      const escrito = expr === undefined ? puntoMedidoALatex(v.x, v.y) : extremoLatex(expr, v);
      const suyos = escrito.includes("\\approx") ? exactos.filter((p) => Math.abs(p.x - v.x) <= CERCA_EXTREMO) : [], p = suyos.length === 1 ? suyos[0] : null;
      lineas.push((v.tipo === "min" ? T.verticeMin : T.verticeMax)(p ? `\\left(${p.latex[0]},\\ ${p.latex[1]}\\right)` : escrito));
    }
  }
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
/** Sin `conVertices` se callan los puntos de tangente horizontal: en una cónica «vértice» ya significa otra cosa. */
export function lineasImplicita(N: NotablesImplicita, hayTrigonometria: boolean, conVertices = true): string[] {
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

  if (N.enZona) lineas.push(T.enZona);
  const iy = N.interseccionesY;
  if (N.conjuntoY && !N.conjuntoY.endsWith(REALES)) lineas.push(T.interseccionesY(N.conjuntoY));
  else if (N.conjuntoY || afirmable(iy)) {
    if (N.conjuntoY || iy.tipo === "solape") lineas.push(T.interseccionesYInfinitas);
    else if (infinitasPorPeriodicidad(iy, hayTrigonometria)) lineas.push(T.interseccionesYInfinitas);
    else if (iy.puntos.length > MAX_LISTA_IMPLICITA) lineas.push(T.interseccionesYDemasiadas);
    else if (iy.puntos.length === 0) lineas.push(T.noCortaY);
    else for (const p of iy.puntos) lineas.push(T.interseccionY(puntoDeSolucion(p)));
  }

  const r = N.raices;
  if (N.conjuntoX && !N.conjuntoX.endsWith(REALES)) lineas.push(`${T.raicesPrefijo}$${N.conjuntoX}$`);
  else if (N.conjuntoX || afirmable(r)) {
    if (N.conjuntoX || r.tipo === "solape") lineas.push(T.raicesInfinitas);
    else if (infinitasPorPeriodicidad(r, hayTrigonometria)) lineas.push(T.raicesInfinitas);
    else if (r.puntos.length > MAX_LISTA_IMPLICITA) lineas.push(T.raicesDemasiadas);
    else if (r.puntos.length === 0) lineas.push(T.noRaices);
    else lineas.push(`${T.raicesPrefijo}$${listaExactaALatex(r.puntos, "x")}$`);
  }

  // Vértices: tangente horizontal (∂F/∂x = 0, con ∂F/∂y ≠ 0).
  const v = N.vertices;
  if (conVertices && !N.enZona && afirmable(v) && v !== null) {
    // Un solape significa que ∂F/∂x se anula sobre toda la curva: una recta horizontal, que no
    // tiene vértices.
    if (v.tipo === "solape") lineas.push(T.verticesInfinitos);
    else if (infinitasPorPeriodicidad(v, hayTrigonometria)) lineas.push(T.verticesInfinitos);
    else if (v.puntos.length > MAX_LISTA_IMPLICITA) lineas.push(T.verticesDemasiados);
    else if (v.puntos.length === 0) lineas.push(T.noVertices);
    else for (const p of v.puntos) lineas.push(T.vertice(puntoDeSolucion(p)));
  }

  // Los puntos donde la curva se cruza o se corta de golpe. Que no haya ninguno es lo normal y no se dice.
  const s = N.singulares;
  if (s !== null && !N.enZona) {
    if (!s.completo || s.puntos.length > MAX_LISTA_IMPLICITA) sinDeterminar = true;
    for (const { solucion, clase } of s.puntos.slice(0, MAX_LISTA_IMPLICITA)) lineas.push(T.singulares[clase](puntoDeSolucion(solucion)));
  }

  // Los pies (de dónde salen los números y qué quedó sin determinar) solo cuando aplican: una
  // curva polinómica resuelta entera tiene un resumen completo sobre ℝ.
  const aproximado = [N.conjuntoX ? null : N.raices, N.conjuntoY ? null : N.interseccionesY, N.enZona ? null : N.vertices]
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
  return puntos.map((p) => coordenadaExacta(p, eje) ?? numeroALatex(eje === "x" ? p.x : p.y)).join(",\\ ");
}

/** La coordenada en forma cerrada; `null` si solo se conoce su decimal. */
function coordenadaExacta(p: Solucion, eje: "x" | "y"): string | null {
  const i = eje === "x" ? 0 : 1;
  if (p.presentacionAlgebraica) return p.presentacionAlgebraica.latex[i];
  if (p.algebraico) return expresionExactaLatex(expresionesPuntoAlgebraico(p.algebraico)[i], { notacionLMath: true, multiplicacionImplicita: true });
  const exacto = eje === "x" ? p.exactoX : p.exactoY;
  return exacto === null ? null : aLatexE(exacto);
}

function puntoDeSolucion(p: Solucion): string {
  const x = coordenadaExacta(p, "x"), y = coordenadaExacta(p, "y");
  return x !== null && y !== null ? `\\left(${x},\\ ${y}\\right)` : `\\approx ${puntoALatex(p.x, p.y)}`;
}

/** Ventana en la que se buscan los huecos que no se pueden deducir de un polinomio. */
const VENTANA_HUECOS = [-10, 10] as const;

/** Los huecos de `y = expr`. Si hay demasiados sitios donde mirar, se dice que quedan sin determinar. */
export function lineasHuecos(expr: string): string[] {
  const T = t().resumen, h = huecosDe(expr, VENTANA_HUECOS);
  if (h === null || h.puntos.length > MAX_LISTA_IMPLICITA) return [T.sinDeterminar];
  if (h.puntos.length === 0) return [];
  return [
    ...h.puntos.map(({ x, y, tex }) => T.hueco(tex ? `\\left(${tex[0]},\\ ${tex[1]}\\right)` : `\\approx ${puntoALatex(x, y)}`)),
    ...(h.completo ? [] : [T.huecosBuscados]),
  ];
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
    const trozos = [T.periodo(medidaALatex(a.periodoR))];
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
    lineas.push(T.radioConstante(medidaALatex(a.rMax)));
  } else if (!Number.isFinite(a.rMin) || !Number.isFinite(a.rMax)) {
    if (Number.isFinite(a.rMin)) lineas.push(`$r \\ge ${medidaALatex(a.rMin)}$`);
    if (Number.isFinite(a.rMax)) lineas.push(`$r \\le ${medidaALatex(a.rMax)}$`);
    lineas.push(`$r \\to ${Number.isFinite(a.rMin) ? "" : Number.isFinite(a.rMax) ? "-" : "\\pm"}\\infty$`);
    if (a.cambiaSigno) lineas.push(T.cambiaSigno);
  } else {
    lineas.push(T.rangoRadial(medidaALatex(a.rMin), medidaALatex(a.rMax)));
    if (a.cambiaSigno) lineas.push(T.cambiaSigno);

    // Los extremos van en una línea y solo con su ángulo: el valor de r ya lo dio el rango. El
    // «(+ k·P)» solo se añade cuando la figura se repite varias veces por vuelta.
    const extremos = T.extremosEn(
      medidaALatex(a.thetaRMax), medidaALatex(a.thetaRMin));
    lineas.push(
      a.ordenRotacional !== null && a.periodoR !== null
        ? T.masMultiplos(extremos, medidaALatex(a.periodoR))
        : extremos);
  }

  if (a.angulosPolo === null) lineas.push(T.poloDemasiados);
  else if (a.angulosPolo.length === 0) lineas.push(T.noPasaPorPolo);
  else {
    const paso = T.pasaPorPolo(listaMedidaALatex(a.angulosPolo));
    lineas.push(a.periodoR !== null && a.periodoR < a.intervaloArea - 1e-6 ? T.masMultiplos(paso, medidaALatex(a.periodoR)) : paso);
  }

  if (a.areaBarrida !== null)
    lineas.push(T.areaBarrida(
      medidaALatex(a.areaBarrida), medidaALatex(a.intervaloArea)));

  return lineas.map(fundirAproximados);
}

export function nombreFamilia(f: FamiliaParametrica): string {
  const F = t().parametrica.familia;
  switch (f.tipo) {
    case "circunferencia": return F.circunferencia;
    case "elipse": return F.elipse;
    case "lissajous":
      return F.lissajous(String(f.a), String(f.b), medidaALatex(f.desfase));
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
  const trozos = [T.intervalo(medidaALatex(a.tMin, "evaluado"), medidaALatex(a.tMax, "evaluado"))];
  if (a.cerrada) trozos.push(T.cerrada);
  if (a.periodo !== null) {
    trozos.push(a.periodoExcedeDominio
      ? T.periodoExcede(medidaALatex(a.periodo))
      : T.periodo(medidaALatex(a.periodo)));
  }
  lineas.push(trozos.join(" · "));

  lineas.push(T.caja(
    medidaALatex(a.xMin), medidaALatex(a.xMax),
    medidaALatex(a.yMin), medidaALatex(a.yMax)));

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
  if (a.longitud !== null) cierre.push(T.longitud(medidaALatex(a.longitud)));
  if (a.areaAlgebraica !== null)
    cierre.push(T.areaAlgebraica(medidaALatex(a.areaAlgebraica)));
  if (cierre.length > 0) lineas.push(cierre.join(" · "));

  return lineas.map(fundirAproximados);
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
  A: AnalisisDerivada, esTrig: boolean,
  /** La abscisa en forma cerrada, cuando se demuestra. */
  exacta: { readonly critico: (x: number) => string | null; readonly inflexion: (x: number) => string | null } = { critico: () => null, inflexion: () => null }
): { texto: string; sangrado?: boolean }[] {
  const T = t().derivada;
  const lineas: { texto: string; sangrado?: boolean }[] = [{ texto: T.titulo }];
  const push = (texto: string, sangrado?: boolean) => lineas.push({ texto: fundirAproximados(texto), sangrado });

  if (A.pendienteEn0 !== null)
    push(T.pendienteEn0(medidaALatex(A.pendienteEn0, "evaluado")));

  const critico = (x: number): string => exacta.critico(x) ?? medidaALatex(x), inflexion = (x: number): string => exacta.inflexion(x) ?? medidaALatex(x);
  const nombreTipo = (tipo: TipoCritico): string => T.tipo[tipo];
  const estCriticos = estadoGrupo(A.criticos.length, esTrig);
  if (estCriticos === "infinitas") push(T.criticosInfinitos);
  else if (estCriticos === "demasiadas" || A.criticos.length > MAX_LISTA_DERIVADA) {
    if (A.criticos.length > 0) push(T.criticosDemasiados);
  } else if (A.criticos.length === 1) {
    push(T.criticoUno(
      T.criticoItem(critico(A.criticos[0].x), nombreTipo(A.criticos[0].tipo))));
  } else if (A.criticos.length > 1) {
    push(T.criticosPrefijo);
    for (const c of A.criticos)
      push(T.criticoItem(critico(c.x), nombreTipo(c.tipo)), true);
  }

  if (A.monotonia !== null)
    for (const tramo of A.monotonia)
      push((tramo.creciente ? T.creciente : T.decreciente)(
        intervaloMedidoALatex(tramo.a, tramo.b)));

  const estInflex = estadoGrupo(A.inflexiones.length, esTrig);
  if (estInflex === "infinitas") push(T.inflexionesInfinitas);
  else if (estInflex === "demasiadas" || A.inflexiones.length > MAX_LISTA_DERIVADA) {
    if (A.inflexiones.length > 0) push(T.inflexionesDemasiadas);
  } else if (A.inflexiones.length === 1) {
    push(T.inflexionUna(inflexion(A.inflexiones[0])));
  } else if (A.inflexiones.length > 1) {
    push(T.inflexionesPrefijo);
    for (const x of A.inflexiones) push(T.punto(inflexion(x)), true);
  }

  // Los no derivables ya aparecen como críticos con su forma; aquí se dice que f′ no existe, otro
  // hecho. Con la lista de críticos resumida, esta es además la única que los nombra.
  if (A.noDerivables !== null && A.noDerivables.length > 0) {
    if (A.noDerivables.length === 1)
      push(T.noDerivableUno(critico(A.noDerivables[0])));
    else {
      push(T.noDerivablesPrefijo);
      for (const x of A.noDerivables) push(T.punto(critico(x)), true);
    }
  }

  if (A.acotadoPorRango)
    push(T.rangoAnalisis(medidaALatex(A.rango[0], "evaluado"), medidaALatex(A.rango[1], "evaluado")));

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
    cabecera.push(T.impropia(variable, listaMedidaALatex(A.singularidades, "evaluado")));
  lineas.push(cabecera.join(" · "));

  // Intervalo nulo: la integral es 0 y no hay región, signo ni valor medio (0/0) que describir.
  if (A.a === A.b) {
    lineas.push(T.intervaloVacio);
    return lineas;
  }

  const lo = Math.min(A.a, A.b), hi = Math.max(A.a, A.b), escrito = (x: number): string => medidaALatex(x, "evaluado");
  lineas.push(Number.isFinite(lo) && Number.isFinite(hi) ? T.intervalo(escrito(lo), escrito(hi), variable)
    : Number.isFinite(lo) ? `$${variable} \\ge ${escrito(lo)}$` : Number.isFinite(hi) ? `$${variable} \\le ${escrito(hi)}$` : `$${variable} \\in \\mathbb{R}$`);
  // El intervalo se enseña ordenado (la región sombreada), así que hay que avisar del signo.
  if (A.invertido) lineas.push(T.limitesInvertidos);

  // Sin valor el bloque lleva velo y este panel no se monta: `numeroALatex` es la red de seguridad.
  const { cuerpo, conector } = cuerpoAreaLatexExacto(source);
  const tex = cuerpo
    ? (conector === "=" ? cuerpo : `\\approx ${cuerpo}`)
    : medidaALatex(A.valor);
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
      lineas.push(T.cruces(variable, listaMedidaALatex(A.cruces)));
  }

  if (A.areaPositiva !== null && A.areaNegativa !== null) {
    lineas.push(T.areaPositiva(medidaALatex(A.areaPositiva)));
    lineas.push(T.areaNegativa(medidaALatex(A.areaNegativa)));
  }

  if (A.promedio !== null) lineas.push(T.promedio(medidaALatex(A.promedio)));

  return lineas.map(fundirAproximados);
}
