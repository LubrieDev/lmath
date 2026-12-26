import { calcularEdo } from "../../diferenciales/hallar";
import { estudiarCampoPlano } from "../../vector/estudioCampo";
import { derivadaLatex, extraerFuncion, resolverBloque, notablesDeImplicita, type ResultadoBloque } from "../../CAS/api-legado";
import { solucionTransportable } from "../info/latexSolucion";
import { integralOperadorLatex, integralPrimitivaLatex, integralValorLatex, diagnosticarConstantes, normalizarEntrada } from "../../CAS/api-legado";
import {resolverRaicesTexto,ejecutarConRecursos,extraerIntegral,evaluarValorIntegralRaicesTexto,integrarCuadradoAfinTexto,racionales,type OpcionesExactas,type PresentacionRaicesReales,type ResumenGlobalRaicesReales} from "../../CAS/api";
import {expandirDobleSigno, tieneDobleSigno} from "../../engine/parsing/dobleSigno";
import { evaluarArea, cuerpoAreaLatexExacto, prepararAreaExacta, prepararColaElemental } from "../analysis/areaIntegral";
import { insertarProductoImplicito } from "../../engine/parsing/productoImplicito";
import { TIPOS_TRABAJO_CAS_HOST, type TrabajoCASHost, type ResultadoCASHost, type VistaIntegralHost } from "./contrato";
import { separarRestriccion } from "../../engine/parsing/restriccionDominio";
import { zonaDeEcuacion } from "../../engine/analysis/zonasDeEcuacion";
import type { OpcionesCuadratura } from "../../engine/analysis/cuadratura";
import { PLAZO_WORKER_HOST_MS } from "./plazo";
import { ETIQUETA_DIVERGENTE } from "../../engine/analysis/areaBajoRama";
import type { ModoDesarrollo, Paso } from "../../desarrollo/contratos";
import { desarrollarDefinida } from "../../desarrollo/definida";
import { desarrollarDerivada } from "../../desarrollo/derivada";
import { desarrollarSistema } from "../../desarrollo/sistema";
import { calcularLinea } from "../../cuaderno/tarjeta";
import { calcularAlgoritmo } from "../../algoritmo/calculo";
import { calcularTensor } from "../../tensores/calculo";
import type { IntegralDefinida } from "../../calculadora/algebra";
import { calcularPeticion } from "../../calculadora/calculo";
import { examinar } from "../../espacio/examen/examinar";
import { conCoordenadasExactas, conOrigen, conjuntosEnEjes, estacionariosExactos, raicesExactas, valorEnCero } from "./formasExactas";

/** Lo que se sabe cuando la búsqueda por intervalos no admite la función: nada. */
const SIN_RAICES:PresentacionRaicesReales={intervalo:"",completitud:"parcial",raices:[],intervalosDeCeros:[],regionesNoResueltas:1};
/** Host presentation runs in its own realm, with its own bounded caches. This
 * keeps the historical compact formulas while moving algebra AND quadrature
 * off the UI thread. Compatibility is explicit and never retries a budget or
 * invalid-input failure as a successful unverified result. */
export function calcularCASHost(trabajo: TrabajoCASHost, milisegundos = PLAZO_WORKER_HOST_MS,
  opciones: OpcionesExactas = {}, cuadratura?: OpcionesCuadratura): ResultadoCASHost {
  if (!Number.isFinite(milisegundos) || milisegundos <= 0 || milisegundos > 60000)
    return { estado: "entrada-invalida", motivo: "Plazo global inválido" };
  if (!trabajo || !TIPOS_TRABAJO_CAS_HOST.includes(trabajo.tipo) || typeof trabajo.source !== "string" || trabajo.source.length > 32768)
    return { estado: "no-soportado", motivo: "Entrada fuera del límite del host" };
  const inicio = performance.now(), agotado = () => performance.now() - inicio >= milisegundos;
  try {
    const { source } = trabajo;
    // Los dos ⓘ que resuelven sistemas con el álgebra histórica (mathjs). No consultan el reloj;
    // si un caso no termina, el planificador termina el hilo al vencer su plazo de seguridad.
    if (trabajo.tipo === "sistema-panel") {
      const ecuaciones = source.split("\n"), vista = transportable(conCoordenadasExactas(ecuaciones, resolverBloque(ecuaciones)));
      return { estado: "terminado", tipo: "sistema-panel", source, vista,
        diagnostico: { proveedor: "resolverBloque", verificador: "resolverBloque" } };
    }
    if (trabajo.tipo === "notables-panel") {
      const n = notablesDeImplicita(source), enZona = zonaDeEcuacion(source) !== null;
      const vista = n === null ? null : { ...(enZona ? { enZona } : {}), ...(separarRestriccion(source).restriccion ? {} : conjuntosEnEjes(source)), raices: transportable(conOrigen(source, conCoordenadasExactas([source, "y=0"], n.raices))), interseccionesY: transportable(conOrigen(source, conCoordenadasExactas([source, "x=0"], n.interseccionesY))),
        vertices: n.vertices === null ? null : transportable(n.vertices),
        singulares: n.singulares && { ...n.singulares, puntos: n.singulares.puntos.map((p) => ({ ...p, solucion: solucionTransportable(p.solucion) })) } };
      return { estado: "terminado", tipo: "notables-panel", source, vista,
        diagnostico: { proveedor: "notablesDeImplicita", verificador: "resolverBloque" } };
    }
    if (trabajo.tipo === "desarrollo-panel") {
      const [modo, ...lineas] = source.split("\n"), vista = desarrollar(modo as ModoDesarrollo, lineas, () => calcularCASHost({ tipo: "integral-panel", source: lineas.join("\n") }, milisegundos, opciones, cuadratura));
      return { estado: "terminado", tipo: "desarrollo-panel", source, vista, diagnostico: { proveedor: `desarrollar:${modo}`, verificador: "resolverBloque/derivarExpr/esPrimitiva" } };
    }
    if (trabajo.tipo === "espacio-panel")
      return { estado: "terminado", tipo: "espacio-panel", source, vista: examinar(source), diagnostico: { proveedor: "examinar", verificador: "examinar" } };
    if (trabajo.tipo === "cuaderno-panel")
      return { estado: "terminado", tipo: "cuaderno-panel", source, vista: calcularLinea(source), diagnostico: { proveedor: "calcularLinea", verificador: "comprobada/resolver" } };
    if (trabajo.tipo === "algoritmo")
      return { estado: "terminado", tipo: "algoritmo", source, vista: calcularAlgoritmo(source), diagnostico: { proveedor: "calcularAlgoritmo", verificador: "simplificarLeida" } };
    if (trabajo.tipo === "tensor")
      return { estado: "terminado", tipo: "tensor", source, vista: calcularTensor(source), diagnostico: { proveedor: "calcularTensor", verificador: "Cuerpo" } };
    if (trabajo.tipo === "campo")
      return { estado: "terminado", tipo: "campo", source, vista: estudiarCampoPlano(source), diagnostico: { proveedor: "estudiarCampoPlano", verificador: "sigueAlCampo" } };
    if (trabajo.tipo === "edo")
      return { estado: "terminado", tipo: "edo", source, vista: calcularEdo(source), diagnostico: { proveedor: "calcularEdo", verificador: "valorEn" } };
    if (trabajo.tipo === "calculadora")
      return { estado: "terminado", tipo: "calculadora", source, vista: calcularPeticion(source, (integral) => definidaDe(calcularCASHost({ tipo: "integral-panel", source: integral }, milisegundos, opciones, cuadratura))), diagnostico: { proveedor: "calcularEntrada", verificador: "simplificarLeida" } };
    if (trabajo.tipo === "derivada-panel")
      return { estado: "terminado", tipo: "derivada-panel", source, vista: derivadaLatex(source.split("\n")), diagnostico: { proveedor: "derivadaLatex", verificador: "formaCorta" } };
    if(trabajo.tipo==="raices-panel") {
      const v=ejecutarConRecursos({...opciones,cancelado:()=>agotado()||!!opciones.cancelado?.()},recursos=>{
        const vistas:PresentacionRaicesReales[]=[];
        for(const rama of expandirDobleSigno(source)){
          const r=resolverRaicesTexto(rama,{recursos});
          if(r.estado!=="calculado")return r;
          vistas.push(r.valor);
        }
        const primera=vistas[0];if(vistas.length===1)return{estado:"calculado" as const,valor:primera};
        const globales=vistas.map(v=>v.resumenGlobal);
        // Exact spellings may be deduplicated. Equal rounded ENCLOSURES cannot
        // identify roots from different branches and are deliberately retained.
        let resumenGlobal:ResumenGlobalRaicesReales|undefined=globales.every(g=>g?.tipo==="finito")
          ?{tipo:"finito" as const,valores:[...new Set(globales.flatMap(g=>g?.tipo==="finito"?g.valores:[]))]}
          :globales.every(Boolean)&&globales.some(g=>g?.tipo==="periodico")?{tipo:"periodico" as const}:undefined;
        if(globales.some(g=>g?.tipo==="dominio"&&g.todo))resumenGlobal={tipo:"dominio",latex:"\\mathbb{R}",todo:true};
        else if(globales.every(g=>g?.tipo==="dominio"&&g.latex===(globales[0]?.tipo==="dominio"?globales[0].latex:undefined)))resumenGlobal=globales[0];
        if(resumenGlobal?.tipo==="finito"){
          if(globales.every(g=>g?.tipo==="finito"&&g.ordenRacional)){
            const unicas=new Map<string,readonly [string,string]>();
            for(const g of globales)if(g?.tipo==="finito")g.valores.forEach((texto,k)=>unicas.set(texto,g.ordenRacional![k]));
            const orden=[...unicas].map(([texto,par])=>({texto,par,q:recursos.racional(BigInt(par[0]),BigInt(par[1]))}));
            orden.sort((a,b)=>recursos.comparar(a.q,b.q));
            resumenGlobal={tipo:"finito",valores:orden.map(a=>a.texto),ordenRacional:orden.map(a=>a.par)};
          }
        }
        if(vistas.reduce((n,v)=>n+v.raices.length,0)>256)recursos.limite("raíces de ramas: máximo transportable de 256");
        const conjuntos=vistas.flatMap(v=>v.conjuntoExacto?[v.conjuntoExacto]:[]);
        const union:PresentacionRaicesReales={intervalo:primera.intervalo,
          completitud:vistas.every(v=>v.completitud==="completa-en-intervalo")?"completa-en-intervalo":"parcial",
          raices:vistas.flatMap(v=>v.raices),intervalosDeCeros:[...new Set(vistas.flatMap(v=>v.intervalosDeCeros))],
          regionesNoResueltas:vistas.reduce((n,v)=>n+v.regionesNoResueltas,0),...(resumenGlobal?{resumenGlobal}:{}),
          ...(conjuntos.length?{conjuntoExacto:conjuntos.join("\\cup ")}:{} )};
        return{estado:"calculado" as const,valor:union};
      });
      const r=v.estado==="calculado"?v.valor:v;
      // Rendirse por su propio límite de operaciones no dice nada de la ecuación; una cancelación o un presupuesto pedido, sí.
      const seRinde=r.estado==="no-soportado"||r.estado==="presupuesto"&&!opciones.presupuesto&&!agotado()&&!opciones.cancelado?.();
      if(r.estado!=="calculado"&&!seRinde)return r;
      const exactas=tieneDobleSigno(source)?null:raicesExactas(source),estacionarios=tieneDobleSigno(source)?[]:estacionariosExactos(source),enCero=tieneDobleSigno(source)?null:valorEnCero(source);
      if(r.estado!=="calculado"&&!exactas&&!estacionarios.length)return r;
      const vista:PresentacionRaicesReales=r.estado==="calculado"?r.valor:SIN_RAICES;
      if(agotado())return {estado:"presupuesto",motivo:"Plazo global del cálculo de raíces"};
      return {estado:"terminado",tipo:"raices-panel",source,vista,...(exactas?{exactas}:{}),...(estacionarios.length?{estacionarios}:{}),...(enCero===null?{}:{enCero}),
        diagnostico:{proveedor:"resolverRaicesTexto",verificador:"verificarRaicesReales/presentarRaicesReales"}};
    }
    const exacta = prepararAreaExacta(source, { ...opciones,
      cancelado: () => agotado() || !!opciones.cancelado?.() });
    // Preserve invalid-input semantics. A proved empty rational domain may
    // additionally carry the existing constant diagnosis to the plane, rather
    // than being retried as a completed integral or displayed over its LaTeX.
    if (exacta.estado === "entrada-invalida" && exacta.motivo === "dominio vacío") {
      const it = extraerIntegral(source), d = it && diagnosticarConstantes(insertarProductoImplicito(normalizarEntrada(it.integrando)));
      if (d && ["Indefinida", "Indeterminada"].includes(d.etiqueta))
        return { ...exacta, etiquetaEntrada: { tipo: "etiqueta", ...d } };
    }
    if (exacta.estado !== "calculado" && exacta.estado !== "no-soportado" && exacta.estado !== "entrada-incompleta")
      return exacta;
    const operador = integralOperadorLatex(source);
    if (exacta.estado === "no-soportado") {
      const cola = prepararColaElemental(source, { ...opciones, cancelado: () => agotado() || !!opciones.cancelado?.() });
      if (cola.estado === "calculado") {
        if (agotado() || opciones.cancelado?.()) return { estado: agotado() ? "presupuesto" : "cancelado", motivo: "Cola elemental interrumpida" };
        const { latex, area } = cola.valor;
        return { estado: "terminado", tipo: "integral-panel", source,
          vista: { operador, resultado: latex === null ? operador : integralValorLatex(source, latex, "="),
            cuerpo: latex, conector: "=", garantia: "cola-elemental-verificada", area },
          diagnostico: { proveedor: "integralColaElementalTexto", verificador: "verificarIntegralColaElementalTexto/verificarPrimitivaRealGeneral" } };
      }
      if (cola.estado !== "no-soportado") return cola;
      const it = extraerIntegral(source);
      const afin = it && integrarCuadradoAfinTexto(it.integrando, [it.a, it.b], { ...opciones,
        cancelado: () => agotado() || !!opciones.cancelado?.() });
      if (afin?.estado === "conservada") return { estado: afin.causa, motivo: afin.motivo };
      if (it && afin?.estado === "verificada" && afin.valor && afin.valorLatex !== undefined && afin.barrowLatex !== undefined) {
        const valor = racionales.aNumero(afin.valor);
        const barrow = /^[a-zA-Z]$/.test(it.variable) && it.variable !== "x"
          ? afin.barrowLatex.replace(/\bx\b/g, it.variable) : afin.barrowLatex;
        const resultado = `${barrow} = ${afin.valorLatex}`;
        if (agotado() || opciones.cancelado?.()) return { estado: agotado() ? "presupuesto" : "cancelado", motivo: "Cuadrado afín interrumpido" };
        return { estado: "terminado", tipo: "integral-panel", source,
          vista: { operador, resultado, cuerpo: afin.valorLatex, conector: "=", garantia: "cuadrado-afin-verificado",
            area: Number.isFinite(valor) ? { tipo: "valor", valor, impropia: false } : null },
          diagnostico: { proveedor: "integrarCuadradoAfinTexto", verificador: "verificarPrimitivaCuadradoAfin/Barrow-racional" } };
      }
    }
    let proyeccionRaices:VistaIntegralHost["proyeccionRaices"];
    let proyeccionIntentada=false;
    if(exacta.estado==="calculado"&&exacta.valor.tipo==="valor"&&exacta.valor.representacion==="raices"){
      // The public numerical API admits degree <=16 under explicit budgets.
      // Productive admission is narrower: higher-degree sums retain their
      // historical, clearly marked quadrature without attempting a new session.
      if((exacta.valor.integral.valor.logaritmos?.polinomio.length??0)>5)
        proyeccionRaices={estado:"no-soportado",motivo:"Proyección certificada productiva: resto de grado máximo 4"};
      else {
      proyeccionIntentada=true;
      const it=extraerIntegral(source)!;
      const n=evaluarValorIntegralRaicesTexto(it.integrando,it.a,it.b,exacta.valor.integral,{bitsAbsolutos:32},
        {...opciones,cancelado:()=>agotado()||!!opciones.cancelado?.()});
      if(n.estado==="cancelado")return {estado:agotado()?"presupuesto":"cancelado",motivo:n.motivo};
      if(n.estado==="calculado"){
        const v=n.valor.evaluacion;
        proyeccionRaices={estado:"calculado",bitsAbsolutos:32,metodo:v.metodo,inferior:v.inferior,superior:v.superior,presentacion:n.valor.presentacion};
      }else proyeccionRaices={estado:n.estado,motivo:n.motivo};
      }
    }
    const numero=proyeccionRaices?.estado==="calculado"?
      racionales.aNumero(proyeccionRaices.inferior)/2+racionales.aNumero(proyeccionRaices.superior)/2:NaN;
    // A checked RootSum gets its own interval projection, including infinite
    // tails. A failed projection stays explicit alongside the exact value; it
    // cannot trigger a fresh quadrature session or alter convergence.
    const area = proyeccionIntentada?
      Number.isFinite(numero)?{tipo:"valor" as const,valor:numero,impropia:exacta.estado==="calculado"&&exacta.valor.integral.convergencia.tipo==="impropia-convergente",aproximada:true as const}:null:
      exacta.estado === "entrada-incompleta" ? null : evaluarArea(source, false, cuadratura);
    if (area?.tipo === "fallo" && exacta.estado !== "calculado") return {
      estado: area.estado, motivo: `cuadratura:${area.motivo}`, numerica: area,
    };
    const { cuerpo, conector } = exacta.estado === "entrada-incompleta" ? { cuerpo: null, conector: "=" } : cuerpoAreaLatexExacto(source, area);
    const barrow = cuerpo === null ? null : integralPrimitivaLatex(source);
    const base = cuerpo === null ? operador : barrow ? `${barrow} ${conector} ${cuerpo}` : integralValorLatex(source, cuerpo, conector);
    const resultado=base+(proyeccionRaices?.estado==="calculado"&&proyeccionRaices.presentacion.forma==="encierro"?` \\in ${proyeccionRaices.presentacion.latex}`:"");
    const vista: VistaIntegralHost = { operador, resultado, cuerpo, conector,
      area,...(proyeccionRaices===undefined?{}:{proyeccionRaices}),
      garantia: exacta.estado === "calculado" ? "racional-verificada" : exacta.estado === "no-soportado" ? "compatibilidad" : "entrada-incompleta" };
    if (agotado()) return { estado: "presupuesto", motivo: "Plazo global del cálculo" };
    if(opciones.cancelado?.())return {estado:"cancelado",motivo:"Cancelación solicitada"};
    return { estado: "terminado", tipo: "integral-panel", source, vista,
      diagnostico: { proveedor: exacta.estado === "calculado" ? "integralDefinidaExactaTexto" : "presentacion-historica",
        verificador: exacta.estado !== "calculado" ? "compatibilidad-sin-certificacion-general"
          : exacta.valor.tipo === "valor" && exacta.valor.representacion === "raices"
            ? "verificarIntegralDefinidaRaices/presentarIntegralDefinidaRaices"+(proyeccionRaices?.estado==="calculado"?"/verificarEvaluacionIntegralRaices":"")
            : "verificarIntegralDefinidaRacional" } };
  } catch (e) { return { estado: "error", motivo: e instanceof Error ? e.message : String(e) }; }
}

function definidaDe(r: ResultadoCASHost): ReturnType<IntegralDefinida> {
  const vista = r.estado === "terminado" && r.tipo === "integral-panel" ? r.vista : null, area = vista?.area;
  return { exacta: vista?.conector === "=" ? vista.cuerpo : null, valor: area?.tipo === "valor" ? area.valor : null, diverge: area?.tipo === "etiqueta" && area.etiqueta === ETIQUETA_DIVERGENTE.etiqueta };
}

function desarrollar(modo: ModoDesarrollo, lineas: readonly string[], panel: () => ResultadoCASHost): readonly Paso[] {
  if (modo === "system") return desarrollarSistema(lineas);
  if (modo === "derivate") { const f = extraerFuncion(lineas[0] ?? ""); return f ? desarrollarDerivada(f) : []; }
  const it = extraerIntegral(lineas.join("\n"));
  if (modo !== "integral" || !it || tieneDobleSigno(insertarProductoImplicito(normalizarEntrada(it.integrando)))) return [];
  const r = panel(), vista = r.estado === "terminado" && r.tipo === "integral-panel" ? r.vista : null, area = vista?.area;
  return desarrollarDefinida(it, {
    valor: area?.tipo === "valor" ? area.valor : null, cuerpo: vista?.cuerpo ?? null, exacto: vista?.conector === "=" && vista.cuerpo !== null,
    impropia: area?.tipo === "valor" && area.impropia === true, diverge: area?.tipo === "etiqueta" && area.etiqueta === ETIQUETA_DIVERGENTE.etiqueta,
  });
}

/** Un `ResultadoBloque` listo para cruzar entre hilos (ver `solucionTransportable`). */
function transportable(r: ResultadoBloque): ResultadoBloque {
  return { ...r, puntos: r.puntos.map(solucionTransportable),
    ...(r.candidatos ? { candidatos: r.candidatos.map(solucionTransportable) } : {}) };
}
