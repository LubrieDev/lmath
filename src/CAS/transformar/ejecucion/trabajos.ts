import { type Expresion } from "../../nucleo/expresion";
import { type ContextoSimbolico, type PresupuestoSimbolico, type ResultadoTransformacion } from "../contrato";
import { type PeticionExacta, type ResultadoExacto, ejecutarProveedorExacto, conRecursos } from "../exactos/proveedores";
import { type PresupuestoExacto, type OpcionesExactas, presupuestoExactoDe, RecursosExactos, FalloProveedor } from "../exactos/recursos";
import { verificarProveedorExacto } from "../exactos/verificar";
import { type PeticionCalculo, type ResultadoCalculo, calcularIntegral, verificarCalculo } from "../calculo/calculo";
import { buscarTransformacion } from "../busqueda";
import { verificarTrayectoria } from "../verificar";
import { claveDatos, medirDatos } from "./datos";
import { LIMITES_SIMBOLICOS, presupuestoAdmisible } from "../estructura";
import { type Racional } from "../../../math/racional";
import {encerrarArcotangente,verificarEncierroArcotangente,type EncierroArcotangente} from "../../numeros/cotasArcotangente";
import {encerrarSenoCoseno,verificarEncierroSenoCoseno,type EncierroSenoCoseno} from "../../numeros/cotasTrigonometrico";
import {encerrarNumeroAlgebraico,verificarEncierroNumeroAlgebraico,type PeticionNumeroAlgebraico,type EncierroNumeroAlgebraico} from "../../numeros/cotasAlgebraico";
import {encerrarExponencial,verificarEncierroExponencial,type EncierroExponencial} from "../../numeros/cotasExponencial";
import {encerrarExpresionCompleja,verificarEvaluacionCompleja,type PeticionEvaluacionCompleja,type EvaluacionCompleja} from "../../numeros/evaluacionCompleja";
import {encerrarExpresionReal,verificarEvaluacionReal,type PeticionEvaluacionReal,type EvaluacionReal} from "../../numeros/evaluacionReal";
import {encerrarLogaritmo,verificarEncierroLogaritmo,type EncierroLogaritmo} from "../../numeros/cotasLogaritmo";
import { type Polinomio } from "../../../math/polinomio";
import { resolverLinealExacto, verificarLinealExacto, type ResultadoLinealExacto } from "../../algebra/lineal";
import { operarExpresionExacta, verificarOperacionExpresion, type PeticionOperacionExpresion, type OperacionExpresionExacta } from "../../algebra/operacionesExpresion";
import { factorizarRacional, verificarFactorizacionRacional, type FactorizacionRacional } from "../../algebra/factorizacionRacional";
import {factorizarFinito,verificarFactorizacionFinita,type PolinomioFinito,type FactorizacionFinita} from "../../algebra/polinomiosFinitos";
import {levantarHensel,verificarHensel,type LevantamientoHensel} from "../../algebra/hensel";
import { integrarRacional, verificarPrimitivaRacional, type PrimitivaRacional } from "../../consumidores/integralRacional";
import { reducirHermiteRacional, verificarReduccionHermiteRacional, type ReduccionHermiteRacional } from "../../consumidores/hermiteRacional";
import { integrarRacionalRaices, verificarPrimitivaRacionalRaices, type PrimitivaRacionalRaices } from "../../consumidores/integralRacionalRaices";
import { limiteRacional, verificarLimiteRacional, type PeticionLimiteRacional, type LimiteRacional } from "../../consumidores/limiteRacional";
import { convergenciaRacional, verificarConvergenciaRacional, type PeticionConvergenciaRacional, type ConvergenciaRacional } from "../../consumidores/convergenciaRacional";
import { integralDefinidaRacional, verificarIntegralDefinidaRacional, type IntegralDefinidaRacional } from "../../consumidores/integralDefinidaRacional";
import { integralDefinidaRaices, verificarIntegralDefinidaRaices, type IntegralDefinidaRaices } from "../../consumidores/integralDefinidaRaices";
import { serieRacional, verificarSerieRacional, type PeticionSerieRacional, type SerieRacional } from "../../consumidores/serieRacional";
import { analizarMatrizExacta, verificarMatrizExacta, type MatrizRacional, type AnalisisMatrizExacta } from "../../algebra/matrices";
import { calcularGroebner, verificarGroebner, cambiarOrdenGroebner, type PolinomioMultivariante, type BaseGroebner, type OrdenMonomial } from "../../algebra/multivariante";
import { resolverSistemaPolinomicoExacto, verificarSistemaPolinomicoExacto, type SistemaPolinomicoExacto } from "../../algebra/sistemaPolinomico";
import { resolverSistemaPolinomicoRefinado, verificarSistemaPolinomicoRefinado, type SistemaPolinomicoRefinado } from "../../algebra/sistemaPolinomicoRefinado";
import { radicalizarIdealCeroDimensional, verificarRadicalIdealCeroDimensional, type RadicalIdealCeroDimensional } from "../../algebra/radicalIdeal";
import { reducirCerosPolinomicos, verificarReduccionCerosPolinomicos, type ReduccionCerosPolinomicos } from "../../algebra/cerosPolinomicos";
import { resolverRelacionRacional, verificarRelacionRacional, type PeticionRelacionRacional, type ConjuntoRacionalReal } from "../../algebra/desigualdadRacional";
import { resolverEcuacionRadical, verificarEcuacionRadical, type PeticionEcuacionRadical, type EcuacionRadicalReal } from "../../algebra/ecuacionRadical";
import { resolverSistemaRadicalAfin, verificarSistemaRadicalAfin, type PeticionSistemaRadicalAfin, type SistemaRadicalAfin } from "../../consumidores/sistemaRadicalAfin";
import { analizarCuadraticaExacta, verificarCuadraticaExacta, type AnalisisCuadraticaExacta } from "../../algebra/cuadratica";
import { sumarPolinomioExacto, verificarSumaPolinomica, type PeticionSumaPolinomica, type SumaPolinomicaExacta } from "../../consumidores/sumaDiscreta";
import { resolverEDOLineal, verificarEDOLineal, type PeticionEDOLineal, type SolucionEDOLineal } from "../../consumidores/edoLineal";
import { resolverLinealParametrica, verificarLinealParametrica, type PeticionLinealParametrica, type LinealParametricaExacta } from "../../algebra/linealParametrica";
import { resolverSistemaParametrico, verificarSistemaParametrico, type PeticionSistemaParametrico, type SistemaParametricoExacto } from "../../algebra/sistemaParametrico";
import type { Algebraico } from "../../numeros/algebraico";
import { resolverLinealAlgebraico, verificarLinealAlgebraico, type MatrizCampoAlgebraico, type LinealAlgebraicoExacto } from "../../algebra/linealAlgebraica";
import { espaciosPropiosRealesExactos, verificarEspaciosPropiosReales, type EspaciosPropiosReales } from "../../algebra/espaciosPropios";
import { serieElemental, verificarSerieElemental, type SerieElemental } from "../../consumidores/serieElemental";
import { limiteElemental, verificarLimiteElemental, type LimiteElemental } from "../../consumidores/limiteElemental";
import {derivarGeneral,gradienteGeneral,jacobianoGeneral,hessianoGeneral,type DiferencialGeneral,type DiferencialVectorial} from "../../consumidores/diferencialGeneral";
import {encerrarEnIntervaloReal,verificarEvaluacionIntervaloReal,type PeticionIntervaloReal,type EvaluacionIntervaloReal} from "../../numeros/evaluacionReal";
import {resolverRaicesReales,verificarRaicesReales,type PeticionRaicesReales,type BusquedaRaicesReales} from "../../numeros/raicesReales";
import {resolverRaicesComplejas,verificarRaicesComplejas,type PeticionRaicesComplejas,type RaicesComplejasCertificadas} from "../../numeros/raicesComplejas";
import {encerrarEnIntervaloComplejo,verificarEvaluacionIntervaloComplejo,type PeticionIntervaloComplejo,type EvaluacionIntervaloComplejo} from "../../numeros/evaluacionCompleja";
import {construirEvaluacionIntegralRaicesConRecursos,verificarEvaluacionIntegralRaices,type PeticionEvaluacionIntegralRaices,type EvaluacionIntegralRaices} from "../../consumidores/evaluacionIntegralRaices";
import {derivarImplicitaGeneral,type DiferencialImplicito} from "../../consumidores/derivadaImplicita";
import {verificarDerivadaGeneral,verificarGradienteGeneral,verificarJacobianoGeneral,verificarHessianoGeneral,verificarDerivadaImplicitaGeneral} from "../../consumidores/verificarDiferencial";
import { resolverRecurrenciaRacional, verificarRecurrenciaRacional, terminoRecurrenciaRacional, verificarTerminoRecurrencia,
  type PeticionRecurrenciaRacional, type RecurrenciaRacionalExacta, type TerminoRecurrenciaExacto } from "../../algebra/recurrencia";
import { plazoSeguridad, PLAZO_WORKER_MS } from "../../ejecucion/plazoSeguridad";

/** Contrato interno tipado. No admite funciones, registros externos ni JSON
 * arbitrario. Structured clone conserva bigint y la semántica propia del AST. */
export type TrabajoSimbolico =
  | {readonly tipo:"rango-complejo";readonly peticion:PeticionIntervaloComplejo;readonly presupuesto?:Partial<PresupuestoExacto>}
  | {readonly tipo:"evaluacion-integral-raices";readonly peticion:PeticionEvaluacionIntegralRaices;readonly presupuesto?:Partial<PresupuestoExacto>}
  | {readonly tipo:"raices-complejas";readonly peticion:PeticionRaicesComplejas;readonly presupuesto?:Partial<PresupuestoExacto>}
  | {readonly tipo:"rango-real";readonly peticion:PeticionIntervaloReal;readonly presupuesto?:Partial<PresupuestoExacto>}
  | {readonly tipo:"raices-reales";readonly peticion:PeticionRaicesReales;readonly presupuesto?:Partial<PresupuestoExacto>}
  | {readonly tipo:"encierro-arcotangente";readonly argumento:Racional;readonly bitsAbsolutos:number;readonly presupuesto?:Partial<PresupuestoExacto>}
  | {readonly tipo:"encierro-trigonometrico";readonly argumento:Racional;readonly bitsAbsolutos:number;readonly presupuesto?:Partial<PresupuestoExacto>}
  | {readonly tipo:"encierro-algebraico";readonly peticion:PeticionNumeroAlgebraico;readonly bitsAbsolutos:number;readonly presupuesto?:Partial<PresupuestoExacto>}
  | {readonly tipo:"evaluacion-compleja";readonly peticion:PeticionEvaluacionCompleja;readonly presupuesto?:Partial<PresupuestoExacto>}
  | {readonly tipo:"evaluacion-real";readonly peticion:PeticionEvaluacionReal;readonly presupuesto?:Partial<PresupuestoExacto>}
  | {readonly tipo:"encierro-logaritmo";readonly argumento:Racional;readonly bitsAbsolutos:number;readonly presupuesto?:Partial<PresupuestoExacto>}
  | {readonly tipo:"encierro-exponencial";readonly argumento:Racional;readonly bitsAbsolutos:number;readonly presupuesto?:Partial<PresupuestoExacto>}
  | { readonly tipo: "ceros-polinomicos"; readonly expresion: Expresion; readonly variables: readonly string[]; readonly presupuesto?: Partial<PresupuestoExacto> }
  | { readonly tipo:"derivada-general";readonly expresion:Expresion;readonly variable:string;readonly orden:number;readonly presupuesto?:Partial<PresupuestoExacto> }
  | { readonly tipo:"gradiente-general";readonly expresion:Expresion;readonly variables:readonly string[];readonly presupuesto?:Partial<PresupuestoExacto> }
  | { readonly tipo:"hessiano-general";readonly expresion:Expresion;readonly variables:readonly string[];readonly presupuesto?:Partial<PresupuestoExacto> }
  | { readonly tipo:"jacobiano-general";readonly expresiones:readonly Expresion[];readonly variables:readonly string[];readonly presupuesto?:Partial<PresupuestoExacto> }
  | { readonly tipo:"derivada-implicita";readonly expresion:Expresion;readonly independiente:string;readonly dependiente:string;readonly orden:1|2;readonly presupuesto?:Partial<PresupuestoExacto> }
  | { readonly tipo: "operacion-expresion"; readonly peticion: PeticionOperacionExpresion; readonly presupuesto?: Partial<PresupuestoExacto> }
  | { readonly tipo: "buscar"; readonly expresion: Expresion; readonly contexto: ContextoSimbolico;
      readonly presupuesto?: Partial<PresupuestoSimbolico>; readonly diversidad?: boolean }
  | { readonly tipo: "exacto"; readonly peticion: PeticionExacta; readonly presupuesto?: Partial<PresupuestoExacto> }
  | { readonly tipo: "integral"; readonly peticion: PeticionCalculo; readonly contexto: ContextoSimbolico;
      readonly presupuesto?: Partial<PresupuestoExacto> }
  | { readonly tipo: "lineal-general"; readonly matriz: readonly (readonly Racional[])[]; readonly independientes: readonly Racional[]; readonly presupuesto?: Partial<PresupuestoExacto> }
  | { readonly tipo: "factor-racional"; readonly polinomio: Polinomio; readonly presupuesto?: Partial<PresupuestoExacto> }
  | { readonly tipo: "factor-finito"; readonly polinomio: PolinomioFinito; readonly primo:number; readonly presupuesto?: Partial<PresupuestoExacto> }
  | { readonly tipo: "hensel"; readonly polinomio: Polinomio; readonly primo:number; readonly exponente:number; readonly presupuesto?: Partial<PresupuestoExacto> }
  | { readonly tipo: "integral-racional"; readonly expresion: Expresion; readonly variable: string; readonly presupuesto?: Partial<PresupuestoExacto> }
  | { readonly tipo: "hermite-racional"; readonly expresion: Expresion; readonly variable: string; readonly presupuesto?: Partial<PresupuestoExacto> }
  | { readonly tipo: "integral-racional-raices"; readonly expresion: Expresion; readonly variable: string; readonly presupuesto?: Partial<PresupuestoExacto> }
  | { readonly tipo: "limite-racional"; readonly peticion: PeticionLimiteRacional; readonly presupuesto?: Partial<PresupuestoExacto> }
  | { readonly tipo: "convergencia-racional"; readonly peticion: PeticionConvergenciaRacional; readonly presupuesto?: Partial<PresupuestoExacto> }
  | { readonly tipo: "integral-definida-racional"; readonly peticion: PeticionConvergenciaRacional; readonly presupuesto?: Partial<PresupuestoExacto> }
  | { readonly tipo: "integral-definida-raices"; readonly peticion: PeticionConvergenciaRacional; readonly presupuesto?: Partial<PresupuestoExacto> }
  | { readonly tipo: "serie-racional"; readonly peticion: PeticionSerieRacional; readonly presupuesto?: Partial<PresupuestoExacto> }
  | { readonly tipo: "matriz-exacta"; readonly matriz: MatrizRacional; readonly presupuesto?: Partial<PresupuestoExacto> }
  | { readonly tipo: "groebner"; readonly polinomios: readonly PolinomioMultivariante[]; readonly variables: readonly string[]; readonly orden?: OrdenMonomial; readonly ordenInicial?: OrdenMonomial; readonly presupuesto?: Partial<PresupuestoExacto> }
  | { readonly tipo: "cambiar-orden-groebner"; readonly polinomios: readonly PolinomioMultivariante[]; readonly variables: readonly string[]; readonly inicial: BaseGroebner; readonly orden: OrdenMonomial; readonly presupuesto?: Partial<PresupuestoExacto> }
  | { readonly tipo: "sistema-polinomico"; readonly ecuaciones: readonly Expresion[]; readonly variables: readonly string[]; readonly presupuesto?: Partial<PresupuestoExacto> }
  | { readonly tipo: "sistema-polinomico-refinado"; readonly ecuaciones: readonly Expresion[]; readonly variables: readonly string[]; readonly presupuesto?: Partial<PresupuestoExacto> }
  | { readonly tipo: "radical-ideal"; readonly polinomios: readonly PolinomioMultivariante[]; readonly variables: readonly string[]; readonly presupuesto?: Partial<PresupuestoExacto> }
  | { readonly tipo: "relacion-racional"; readonly peticion: PeticionRelacionRacional; readonly presupuesto?: Partial<PresupuestoExacto> }
  | { readonly tipo: "ecuacion-radical"; readonly peticion: PeticionEcuacionRadical; readonly presupuesto?: Partial<PresupuestoExacto> }
  | { readonly tipo: "sistema-radical-afin"; readonly peticion: PeticionSistemaRadicalAfin; readonly presupuesto?: Partial<PresupuestoExacto> }
  | { readonly tipo: "cuadratica-exacta"; readonly expresion: Expresion; readonly variables: readonly string[]; readonly presupuesto?: Partial<PresupuestoExacto> }
  | { readonly tipo: "suma-polinomica"; readonly peticion: PeticionSumaPolinomica; readonly presupuesto?: Partial<PresupuestoExacto> }
  | { readonly tipo: "recurrencia-racional"; readonly peticion: PeticionRecurrenciaRacional; readonly presupuesto?: Partial<PresupuestoExacto> }
  | { readonly tipo: "termino-recurrencia"; readonly peticion: PeticionRecurrenciaRacional; readonly indice: bigint; readonly presupuesto?: Partial<PresupuestoExacto> }
  | { readonly tipo: "edo-lineal"; readonly peticion: PeticionEDOLineal; readonly presupuesto?: Partial<PresupuestoExacto> }
  | { readonly tipo: "lineal-parametrica"; readonly peticion: PeticionLinealParametrica; readonly presupuesto?: Partial<PresupuestoExacto> }
  | { readonly tipo: "sistema-parametrico"; readonly peticion: PeticionSistemaParametrico; readonly presupuesto?: Partial<PresupuestoExacto> }
  | { readonly tipo: "lineal-algebraica"; readonly raiz: Algebraico; readonly matriz: MatrizCampoAlgebraico; readonly independientes: readonly Polinomio[]; readonly presupuesto?: Partial<PresupuestoExacto> }
  | { readonly tipo: "espacios-propios-reales"; readonly matriz: MatrizRacional; readonly presupuesto?: Partial<PresupuestoExacto> }
  | { readonly tipo: "serie-elemental"; readonly peticion: PeticionSerieRacional; readonly presupuesto?: Partial<PresupuestoExacto> }
  | { readonly tipo: "limite-elemental"; readonly peticion: PeticionLimiteRacional; readonly presupuesto?: Partial<PresupuestoExacto> };
export interface ValoresTrabajo {
  readonly "raices-complejas":ResultadoExacto<RaicesComplejasCertificadas>;
  readonly "rango-complejo":ResultadoExacto<EvaluacionIntervaloComplejo>;
  readonly "evaluacion-integral-raices":ResultadoExacto<EvaluacionIntegralRaices>;
  readonly "rango-real":ResultadoExacto<EvaluacionIntervaloReal>;
  readonly "raices-reales":ResultadoExacto<BusquedaRaicesReales>;
  readonly "encierro-arcotangente":ResultadoExacto<EncierroArcotangente>;
  readonly "encierro-trigonometrico":ResultadoExacto<EncierroSenoCoseno>;
  readonly "encierro-algebraico":ResultadoExacto<EncierroNumeroAlgebraico>;
  readonly "evaluacion-compleja":ResultadoExacto<EvaluacionCompleja>;
  readonly "evaluacion-real":ResultadoExacto<EvaluacionReal>;
  readonly "encierro-logaritmo":ResultadoExacto<EncierroLogaritmo>;
  readonly "encierro-exponencial":ResultadoExacto<EncierroExponencial>;
  readonly "ceros-polinomicos": ResultadoExacto<ReduccionCerosPolinomicos>;
  readonly "derivada-general":ResultadoExacto<DiferencialGeneral>;
  readonly "gradiente-general":ResultadoExacto<DiferencialVectorial>;
  readonly "hessiano-general":ResultadoExacto<DiferencialVectorial>;
  readonly "jacobiano-general":ResultadoExacto<DiferencialVectorial>;
  readonly "derivada-implicita":ResultadoExacto<DiferencialImplicito>;
  readonly "operacion-expresion": ResultadoExacto<OperacionExpresionExacta>;
  readonly buscar: ResultadoTransformacion; readonly exacto: ResultadoExacto; readonly integral: ResultadoCalculo;
  readonly "lineal-general": ResultadoLinealExacto; readonly "factor-racional": ResultadoExacto<FactorizacionRacional>;
  readonly "factor-finito":ResultadoExacto<FactorizacionFinita>;
  readonly hensel:ResultadoExacto<LevantamientoHensel>;
  readonly "integral-racional": ResultadoExacto<PrimitivaRacional>; readonly "limite-racional": ResultadoExacto<LimiteRacional>;
  readonly "hermite-racional": ResultadoExacto<ReduccionHermiteRacional>;
  readonly "integral-racional-raices": ResultadoExacto<PrimitivaRacionalRaices>;
  readonly "convergencia-racional": ResultadoExacto<ConvergenciaRacional>;
  readonly "integral-definida-racional": ResultadoExacto<IntegralDefinidaRacional>;
  readonly "integral-definida-raices": ResultadoExacto<IntegralDefinidaRaices>;
  readonly "serie-racional": ResultadoExacto<SerieRacional>;
  readonly "matriz-exacta": ResultadoExacto<AnalisisMatrizExacta>;
  readonly groebner: ResultadoExacto<BaseGroebner>;
  readonly "cambiar-orden-groebner": ResultadoExacto<BaseGroebner>;
  readonly "sistema-polinomico": ResultadoExacto<SistemaPolinomicoExacto>;
  readonly "sistema-polinomico-refinado": ResultadoExacto<SistemaPolinomicoRefinado>;
  readonly "radical-ideal": ResultadoExacto<RadicalIdealCeroDimensional>;
  readonly "relacion-racional": ResultadoExacto<ConjuntoRacionalReal>;
  readonly "ecuacion-radical": ResultadoExacto<EcuacionRadicalReal>;
  readonly "sistema-radical-afin": ResultadoExacto<SistemaRadicalAfin>;
  readonly "cuadratica-exacta": ResultadoExacto<AnalisisCuadraticaExacta>;
  readonly "suma-polinomica": ResultadoExacto<SumaPolinomicaExacta>;
  readonly "recurrencia-racional": ResultadoExacto<RecurrenciaRacionalExacta>;
  readonly "termino-recurrencia": ResultadoExacto<TerminoRecurrenciaExacto>;
  readonly "edo-lineal": ResultadoExacto<SolucionEDOLineal>;
  readonly "lineal-parametrica": ResultadoExacto<LinealParametricaExacta>;
  readonly "sistema-parametrico": ResultadoExacto<SistemaParametricoExacto>;
  readonly "lineal-algebraica": ResultadoExacto<LinealAlgebraicoExacto>;
  readonly "espacios-propios-reales": ResultadoExacto<EspaciosPropiosReales>;
  readonly "serie-elemental": ResultadoExacto<SerieElemental>;
  readonly "limite-elemental": ResultadoExacto<LimiteElemental>;
}
export type ValorTrabajo = ValoresTrabajo[keyof ValoresTrabajo];
export interface DiagnosticoTrabajo { readonly proveedor: string; readonly verificador: string }
export type ResultadoTrabajo =
  | { [T in keyof ValoresTrabajo]: { readonly estado: "terminado"; readonly tipo: T; readonly valor: ValoresTrabajo[T];
      readonly cache: boolean; readonly milisegundos: number; readonly bytesDatos: number; readonly diagnostico?: DiagnosticoTrabajo } }[keyof ValoresTrabajo]
  | { readonly estado: "presupuesto" | "cancelado" | "obsoleto" | "error"; readonly motivo: string };
export interface LimitesCache { readonly entradas: number; readonly bytes: number }
export interface PeticionWorker {
  readonly version: 1; readonly id: number; readonly trabajo: TrabajoSimbolico; readonly milisegundos: number;
}
export interface RespuestaWorker { readonly version: 1; readonly id: number; readonly resultado: ResultadoTrabajo }

/** La caché está encerrada en el ejecutor. Solo almacena resultados completos
 * comprobados; devuelve copias y no adopta resultados proporcionados por clientes. */
export class MotorTrabajosSimbolicos {
  private readonly cache = new Map<string, { valor: ValorTrabajo; peso: number }>();
  private bytes = 0;
  private hits = 0;
  private expulsiones = 0;
  constructor(private readonly limites: LimitesCache = { entradas: 16, bytes: 4 * 1024 * 1024 }) {
    if (!Number.isSafeInteger(limites.entradas) || limites.entradas < 0 || limites.entradas > 128 ||
        !Number.isSafeInteger(limites.bytes) || limites.bytes < 0 || limites.bytes > 64 * 1024 * 1024)
      throw new Error("Límites de caché inválidos");
    this.limites = { ...limites };
  }
  estadisticasCache(): { entradas: number; bytes: number; hits: number; expulsiones: number } {
    return { entradas: this.cache.size, bytes: this.bytes, hits: this.hits, expulsiones: this.expulsiones };
  }
  limpiarCache(): void { this.cache.clear(); this.bytes = 0; }

  ejecutar(trabajo: TrabajoSimbolico, milisegundos = PLAZO_WORKER_MS): ResultadoTrabajo {
    if (!Number.isFinite(milisegundos) || milisegundos <= 0 || milisegundos > 60000)
      return { estado: "error", motivo: "Plazo global inválido" };
    const inicio = performance.now();
    const restante = (): number => Math.max(0, milisegundos - (performance.now() - inicio));
    const cancelado = (): boolean => restante() === 0;
    try {
      // Copia antes de ejecutar: el resultado y la clave describen el mismo estado.
      medirDatos(trabajo);
      const s = structuredClone(trabajo);
      // Validar las opciones ORIGINALES antes de reducirlas al tiempo restante.
      // Un clamp no debe ocultar Infinity, fracciones ni techos inválidos.
      if (s.tipo === "buscar") {
        if (!presupuestoAdmisible(presupuestoBusqueda(s))) throw new Error("Presupuesto de búsqueda inválido");
      } else presupuestoExactoDe(s.presupuesto);
      const clave = claveDatos({ versionMotor: "expansion-v1", registro: "funciones-simbolicas-v1", trabajo: s });
      if (cancelado()) return { estado: "presupuesto", motivo: "tiempo global" };
      const hit = this.cache.get(clave);
      if (hit) {
        this.cache.delete(clave); this.cache.set(clave, hit); this.hits++;
        const valor = structuredClone(hit.valor);
        return cancelado() ? { estado: "presupuesto", motivo: "tiempo global" } :
          terminar(s.tipo, valor, true, performance.now() - inicio, medirDatos(valor), true);
      }
      let valor: ValorTrabajo, completo = false;
      // Cálculo y comprobación consumen una misma sesión. Ni los contadores ni
      // el reloj se reinician al crear proveedores o verificadores anidados.
      const recursos = s.tipo === "buscar" ? undefined : new RecursosExactos({ presupuesto: { ...s.presupuesto,
        milisegundos: Math.floor(Math.min(s.presupuesto?.milisegundos ?? plazoSeguridad(250), restante())) }, cancelado });
      const exactas = (): OpcionesExactas => ({ recursos, cancelado });
      if (s.tipo === "buscar") {
        const presupuesto = { ...s.presupuesto, milisegundos: Math.min(s.presupuesto?.milisegundos ?? plazoSeguridad(50), restante()) };
        valor = buscarTransformacion(s.expresion, s.contexto, { presupuesto, diversidad: s.diversidad, cancelado });
        completo = valor.parada === "agotado" && verificarTrayectoria(s.expresion, valor, s.contexto,
          { ...presupuestoBusqueda(s), milisegundos: restante() });
      } else if (s.tipo === "derivada-general") {
        const r=derivarGeneral(s.expresion,s.variable,s.orden,exactas());valor=r;
        completo=r.estado==="calculado"&&verificarDerivadaGeneral(s.expresion,s.variable,s.orden,r.valor,exactas());
      } else if (s.tipo === "gradiente-general") {
        const r=gradienteGeneral(s.expresion,s.variables,exactas());valor=r;
        completo=r.estado==="calculado"&&verificarGradienteGeneral(s.expresion,s.variables,r.valor,exactas());
      } else if (s.tipo === "jacobiano-general") {
        const r=jacobianoGeneral(s.expresiones,s.variables,exactas());valor=r;
        completo=r.estado==="calculado"&&verificarJacobianoGeneral(s.expresiones,s.variables,r.valor,exactas());
      } else if (s.tipo === "hessiano-general") {
        const r=hessianoGeneral(s.expresion,s.variables,exactas());valor=r;
        completo=r.estado==="calculado"&&verificarHessianoGeneral(s.expresion,s.variables,r.valor,exactas());
      } else if (s.tipo === "derivada-implicita") {
        const r=derivarImplicitaGeneral(s.expresion,s.independiente,s.dependiente,s.orden,exactas());valor=r;
        completo=r.estado==="calculado"&&verificarDerivadaImplicitaGeneral(s.expresion,s.independiente,s.dependiente,s.orden,r.valor,exactas());
      } else if (s.tipo === "exacto") {
        valor = ejecutarProveedorExacto(s.peticion, exactas());
        completo = valor.estado === "calculado" && verificarProveedorExacto(s.peticion, valor.valor, exactas()).estado === "demostrada";
      } else if (s.tipo === "integral") {
        valor = calcularIntegral(s.peticion, s.contexto, exactas());
        completo = valor.estado === "demostrada" && verificarCalculo(s.peticion, valor, s.contexto, exactas());
      } else if (s.tipo === "lineal-general") {
        valor = resolverLinealExacto(s.matriz, s.independientes, exactas());
        completo = valor.estado === "demostrada" && verificarLinealExacto(s.matriz, s.independientes, valor, exactas());
      } else if (s.tipo === "operacion-expresion") {
        const r = operarExpresionExacta(s.peticion, exactas()); valor = r;
        completo = r.estado === "calculado" && verificarOperacionExpresion(s.peticion, r.valor, exactas());
      } else if (s.tipo === "factor-finito") {
        const r=factorizarFinito(s.polinomio,s.primo,exactas());valor=r;
        completo=r.estado==="calculado"&&verificarFactorizacionFinita(s.polinomio,s.primo,r.valor,exactas());
      } else if (s.tipo === "hensel") {
        const r=levantarHensel(s.polinomio,s.primo,s.exponente,exactas());valor=r;
        completo=r.estado==="calculado"&&verificarHensel(s.polinomio,r.valor,exactas());
      } else if (s.tipo === "factor-racional") {
        const r = factorizarRacional(s.polinomio, exactas()); valor = r;
        completo = r.estado === "calculado" && verificarFactorizacionRacional(s.polinomio, r.valor, exactas());
      } else if (s.tipo === "integral-racional") {
        const r = integrarRacional(s.expresion, s.variable, exactas()); valor = r;
        completo = r.estado === "calculado" && verificarPrimitivaRacional(s.expresion, r.valor, exactas());
      } else if (s.tipo === "hermite-racional") {
        const r = reducirHermiteRacional(s.expresion, s.variable, exactas()); valor = r;
        completo = r.estado === "calculado" && verificarReduccionHermiteRacional(s.expresion, s.variable, r.valor, exactas());
      } else if (s.tipo === "integral-racional-raices") {
        const r = integrarRacionalRaices(s.expresion, s.variable, exactas()); valor = r;
        completo = r.estado === "calculado" && verificarPrimitivaRacionalRaices(s.expresion, s.variable, r.valor, exactas());
      } else if (s.tipo === "limite-racional") {
        const r = limiteRacional(s.peticion, exactas()); valor = r;
        completo = r.estado === "calculado" && verificarLimiteRacional(s.peticion, r.valor, exactas());
      } else if (s.tipo === "convergencia-racional") {
        const r = convergenciaRacional(s.peticion, exactas()); valor = r;
        completo = r.estado === "calculado" && verificarConvergenciaRacional(s.peticion, r.valor, exactas());
      } else if (s.tipo === "integral-definida-racional") {
        const r = integralDefinidaRacional(s.peticion, exactas()); valor = r;
        completo = r.estado === "calculado" && verificarIntegralDefinidaRacional(s.peticion, r.valor, exactas());
      } else if (s.tipo === "integral-definida-raices") {
        const r = integralDefinidaRaices(s.peticion, exactas()); valor = r;
        completo = r.estado === "calculado" && verificarIntegralDefinidaRaices(s.peticion, r.valor, exactas());
      } else if (s.tipo === "serie-racional") {
        const r = serieRacional(s.peticion, exactas()); valor = r;
        completo = r.estado === "calculado" && verificarSerieRacional(s.peticion, r.valor, exactas());
      } else if (s.tipo === "matriz-exacta") {
        const r = analizarMatrizExacta(s.matriz, exactas()); valor = r;
        completo = r.estado === "calculado" && verificarMatrizExacta(s.matriz, r.valor, exactas());
      } else if (s.tipo === "groebner") {
        const opt = { ...exactas(), orden: s.orden ?? "lex", ordenInicial: s.ordenInicial };
        const r = calcularGroebner(s.polinomios, s.variables, opt); valor = r;
        completo = r.estado === "calculado" && verificarGroebner(s.polinomios, s.variables, r.valor, opt);
      } else if (s.tipo === "sistema-polinomico") {
        const r = resolverSistemaPolinomicoExacto(s.ecuaciones, s.variables, exactas()); valor = r;
        completo = r.estado === "calculado" && verificarSistemaPolinomicoExacto(s.ecuaciones, s.variables, r.valor, exactas());
      } else if (s.tipo === "cambiar-orden-groebner") {
        const r = cambiarOrdenGroebner(s.polinomios, s.variables, s.inicial, s.orden, exactas()); valor = r;
        completo = r.estado === "calculado" && verificarGroebner(s.polinomios, s.variables, r.valor, { ...exactas(), orden: s.orden });
      } else if (s.tipo === "relacion-racional") {
        const r = resolverRelacionRacional(s.peticion, exactas()); valor = r;
        completo = r.estado === "calculado" && verificarRelacionRacional(s.peticion, r.valor, exactas());
      } else if (s.tipo === "sistema-polinomico-refinado") {
        const r = resolverSistemaPolinomicoRefinado(s.ecuaciones, s.variables, exactas()); valor = r;
        completo = r.estado === "calculado" && verificarSistemaPolinomicoRefinado(s.ecuaciones, s.variables, r.valor, exactas());
      } else if (s.tipo === "radical-ideal") {
        const r = radicalizarIdealCeroDimensional(s.polinomios, s.variables, exactas()); valor = r;
        completo = r.estado === "calculado" && verificarRadicalIdealCeroDimensional(s.polinomios, s.variables, r.valor, exactas());
      } else if (s.tipo === "ceros-polinomicos") {
        const r = reducirCerosPolinomicos(s.expresion, s.variables, exactas()); valor = r;
        completo = r.estado === "calculado" && verificarReduccionCerosPolinomicos(s.expresion, s.variables, r.valor, exactas());
      } else if (s.tipo === "ecuacion-radical") {
        const r = resolverEcuacionRadical(s.peticion, exactas()); valor = r;
        completo = r.estado === "calculado" && verificarEcuacionRadical(s.peticion, r.valor, exactas());
      } else if (s.tipo === "sistema-radical-afin") {
        const r = resolverSistemaRadicalAfin(s.peticion, exactas()); valor = r;
        completo = r.estado === "calculado" && verificarSistemaRadicalAfin(s.peticion, r.valor, exactas());
      } else if (s.tipo === "cuadratica-exacta") {
        const r = analizarCuadraticaExacta(s.expresion, s.variables, exactas()); valor = r;
        completo = r.estado === "calculado" && verificarCuadraticaExacta(s.expresion, s.variables, r.valor, exactas());
      } else if (s.tipo === "suma-polinomica") {
        const r = sumarPolinomioExacto(s.peticion, exactas()); valor = r;
        completo = r.estado === "calculado" && verificarSumaPolinomica(s.peticion, r.valor, exactas());
      } else if (s.tipo === "recurrencia-racional") {
        const r = resolverRecurrenciaRacional(s.peticion, exactas()); valor = r;
        completo = r.estado === "calculado" && verificarRecurrenciaRacional(s.peticion, r.valor, exactas());
      } else if (s.tipo === "termino-recurrencia") {
        const r = terminoRecurrenciaRacional(s.peticion, s.indice, exactas()); valor = r;
        completo = r.estado === "calculado" && verificarTerminoRecurrencia(s.peticion, s.indice, r.valor, exactas());
      } else if (s.tipo === "edo-lineal") {
        const r = resolverEDOLineal(s.peticion, exactas()); valor = r;
        completo = r.estado === "calculado" && verificarEDOLineal(s.peticion, r.valor, exactas());
      } else if (s.tipo === "sistema-parametrico") {
        const r = resolverSistemaParametrico(s.peticion, exactas()); valor = r;
        completo = r.estado === "calculado" && verificarSistemaParametrico(s.peticion, r.valor, exactas());
      } else if (s.tipo === "lineal-parametrica") {
        const r = resolverLinealParametrica(s.peticion, exactas()); valor = r;
        completo = r.estado === "calculado" && verificarLinealParametrica(s.peticion, r.valor, exactas());
      } else if (s.tipo === "lineal-algebraica") {
        const r = resolverLinealAlgebraico(s.raiz, s.matriz, s.independientes, exactas()); valor = r;
        completo = r.estado === "calculado" && verificarLinealAlgebraico(s.raiz, s.matriz, s.independientes, r.valor, exactas());
      } else if (s.tipo === "espacios-propios-reales") {
        const r = espaciosPropiosRealesExactos(s.matriz, exactas()); valor = r;
        completo = r.estado === "calculado" && verificarEspaciosPropiosReales(s.matriz, r.valor, exactas());
      } else if(s.tipo==="encierro-arcotangente") {
        const r=encerrarArcotangente(s.argumento,s.bitsAbsolutos,exactas());valor=r;
        completo=r.estado==="calculado"&&verificarEncierroArcotangente(s.argumento,r.valor,exactas());
      } else if(s.tipo==="encierro-trigonometrico") {
        const r=encerrarSenoCoseno(s.argumento,s.bitsAbsolutos,exactas());valor=r;
        completo=r.estado==="calculado"&&verificarEncierroSenoCoseno(s.argumento,r.valor,exactas());
      } else if(s.tipo==="encierro-algebraico") {
        const r=encerrarNumeroAlgebraico(s.peticion,s.bitsAbsolutos,exactas());valor=r;
        completo=r.estado==="calculado"&&verificarEncierroNumeroAlgebraico(s.peticion,r.valor,exactas());
      } else if(s.tipo==="evaluacion-compleja") {
        const r=encerrarExpresionCompleja(s.peticion,exactas());valor=r;
        completo=r.estado==="calculado"&&verificarEvaluacionCompleja(s.peticion,r.valor,exactas());
      } else if(s.tipo==="rango-complejo") {
        const r=encerrarEnIntervaloComplejo(s.peticion,exactas());valor=r;
        completo=r.estado==="calculado"&&verificarEvaluacionIntervaloComplejo(s.peticion,r.valor,exactas());
      } else if(s.tipo==="evaluacion-integral-raices") {
        const r=conRecursos(exactas(),p=>construirEvaluacionIntegralRaicesConRecursos(s.peticion,p.r));valor=r;
        completo=r.estado==="calculado"&&verificarEvaluacionIntegralRaices(s.peticion,r.valor,exactas());
      } else if(s.tipo==="rango-real") {
        const r=encerrarEnIntervaloReal(s.peticion,exactas());valor=r;
        completo=r.estado==="calculado"&&verificarEvaluacionIntervaloReal(s.peticion,r.valor,exactas());
      } else if(s.tipo==="raices-complejas") {
        const r=resolverRaicesComplejas(s.peticion,exactas());valor=r;
        completo=r.estado==="calculado"&&verificarRaicesComplejas(s.peticion,r.valor,exactas());
      } else if(s.tipo==="raices-reales") {
        const r=resolverRaicesReales(s.peticion,exactas());valor=r;
        completo=r.estado==="calculado"&&verificarRaicesReales(s.peticion,r.valor,exactas());
      } else if(s.tipo==="evaluacion-real") {
        const r=encerrarExpresionReal(s.peticion,exactas());valor=r;
        completo=r.estado==="calculado"&&verificarEvaluacionReal(s.peticion,r.valor,exactas());
      } else if(s.tipo==="encierro-logaritmo") {
        const r=encerrarLogaritmo(s.argumento,s.bitsAbsolutos,exactas());valor=r;
        completo=r.estado==="calculado"&&verificarEncierroLogaritmo(s.argumento,r.valor,exactas());
      } else if(s.tipo==="encierro-exponencial") {
        const r=encerrarExponencial(s.argumento,s.bitsAbsolutos,exactas());valor=r;
        completo=r.estado==="calculado"&&verificarEncierroExponencial(s.argumento,r.valor,exactas());
      } else if (s.tipo === "serie-elemental") {
        const r = serieElemental(s.peticion, exactas()); valor = r;
        completo = r.estado === "calculado" && verificarSerieElemental(s.peticion, r.valor, exactas());
      } else if (s.tipo === "limite-elemental") {
        const r = limiteElemental(s.peticion, exactas()); valor = r;
        completo = r.estado === "calculado" && verificarLimiteElemental(s.peticion, r.valor, exactas());
      } else {
        throw new Error("Tipo de trabajo desconocido");
      }
      if (cancelado()) return { estado: "presupuesto", motivo: "tiempo global" };
      if (recursos?.falloSesion && "estado" in valor && ["calculado", "demostrada"].includes(valor.estado)) {
        const f = recursos.falloSesion;
        return { estado: f.estado === "presupuesto" || f.estado === "cancelado" ? f.estado : "error", motivo: `comprobación: ${f.motivo}` };
      }
      // Un fallo de comprobación no se convierte en un resultado confiable.
      if (!completo && (("estado" in valor && ["calculado", "demostrada"].includes(valor.estado)) ||
          ("parada" in valor && valor.parada === "agotado")))
        return { estado: "error", motivo: "Resultado sin verificación completa" };
      const bytesDatos = medirDatos(valor);
      const parcial=s.tipo==="raices-reales"&&"estado" in valor&&valor.estado==="calculado"&&"completitud" in valor.valor&&valor.valor.completitud==="parcial";
      if (completo && !parcial && this.limites.entradas > 0) {
        const peso = clave.length * 2 + bytesDatos + 64;
        if (peso <= this.limites.bytes) {
          const copia = structuredClone(valor);
          while (this.cache.size >= this.limites.entradas || this.bytes + peso > this.limites.bytes) {
            const primera = this.cache.keys().next().value!;
            this.bytes -= this.cache.get(primera)!.peso; this.cache.delete(primera); this.expulsiones++;
          }
          this.cache.set(clave, { valor: copia, peso }); this.bytes += peso;
        }
      }
      return cancelado() ? { estado: "presupuesto", motivo: "tiempo global" } :
        terminar(s.tipo, valor, false, performance.now() - inicio, bytesDatos, completo);
    } catch (e) {
      if (e instanceof FalloProveedor && (e.estado === "presupuesto" || e.estado === "cancelado"))
        return { estado: e.estado, motivo: e.motivo };
      return { estado: "error", motivo: e instanceof Error ? e.message : String(e) };
    }
  }
}

function presupuestoBusqueda(s: Extract<TrabajoSimbolico, { tipo: "buscar" }>): PresupuestoSimbolico {
  return { ...LIMITES_SIMBOLICOS, ...s.presupuesto };
}
function diagnostico(tipo: TrabajoSimbolico["tipo"], verificado: boolean): DiagnosticoTrabajo {
  const nombres: Record<TrabajoSimbolico["tipo"], readonly [string, string]> = {
    "rango-real":["encerrarEnIntervaloReal","verificarEvaluacionIntervaloReal"],
    "raices-reales":["resolverRaicesReales","verificarRaicesReales"],
    "raices-complejas":["resolverRaicesComplejas","verificarRaicesComplejas"],
    "rango-complejo":["encerrarEnIntervaloComplejo","verificarEvaluacionIntervaloComplejo"],
    "evaluacion-integral-raices":["evaluarIntegralRaices","verificarEvaluacionIntegralRaices"],
    "derivada-general":["derivarGeneral","verificarDerivadaGeneral"],
    "gradiente-general":["gradienteGeneral","verificarGradienteGeneral"],
    "jacobiano-general":["jacobianoGeneral","verificarJacobianoGeneral"],
    "hessiano-general":["hessianoGeneral","verificarHessianoGeneral"],
    "derivada-implicita":["derivarImplicitaGeneral","verificarDerivadaImplicitaGeneral"],
    "operacion-expresion": ["operarExpresionExacta", "verificarOperacionExpresion"],
    buscar: ["buscarTransformacion", "verificarTrayectoria"], exacto: ["ejecutarProveedorExacto", "verificarProveedorExacto"],
    integral: ["calcularIntegral", "verificarCalculo"], "lineal-general": ["resolverLinealExacto", "verificarLinealExacto"],
    "factor-racional": ["factorizarRacional", "verificarFactorizacionRacional"], "integral-racional": ["integrarRacional", "verificarPrimitivaRacional"],
    "hermite-racional": ["reducirHermiteRacional", "verificarReduccionHermiteRacional"],
    "integral-racional-raices": ["integrarRacionalRaices", "verificarPrimitivaRacionalRaices"],
    "convergencia-racional": ["convergenciaRacional", "verificarConvergenciaRacional"],
    "integral-definida-racional": ["integralDefinidaRacional", "verificarIntegralDefinidaRacional"],
    "integral-definida-raices": ["integralDefinidaRaices", "verificarIntegralDefinidaRaices"],
    "factor-finito":["factorizarFinito","verificarFactorizacionFinita"],hensel:["levantarHensel","verificarHensel"],
    "limite-racional": ["limiteRacional", "verificarLimiteRacional"], "serie-racional": ["serieRacional", "verificarSerieRacional"],
    "matriz-exacta": ["analizarMatrizExacta", "verificarMatrizExacta"],
    groebner: ["calcularGroebner", "verificarGroebner"], "cambiar-orden-groebner": ["cambiarOrdenGroebner", "verificarGroebner"], "sistema-polinomico": ["resolverSistemaPolinomicoExacto", "verificarSistemaPolinomicoExacto"],
    "relacion-racional": ["resolverRelacionRacional", "verificarRelacionRacional"],
    "sistema-polinomico-refinado": ["resolverSistemaPolinomicoRefinado", "verificarSistemaPolinomicoRefinado"],
    "radical-ideal": ["radicalizarIdealCeroDimensional", "verificarRadicalIdealCeroDimensional"],
    "ceros-polinomicos": ["reducirCerosPolinomicos", "verificarReduccionCerosPolinomicos"],
    "ecuacion-radical": ["resolverEcuacionRadical", "verificarEcuacionRadical"],
    "sistema-radical-afin": ["resolverSistemaRadicalAfin", "verificarSistemaRadicalAfin"],
    "cuadratica-exacta": ["analizarCuadraticaExacta", "verificarCuadraticaExacta"],
    "suma-polinomica": ["sumarPolinomioExacto", "verificarSumaPolinomica"],
    "recurrencia-racional": ["resolverRecurrenciaRacional", "verificarRecurrenciaRacional"],
    "termino-recurrencia": ["terminoRecurrenciaRacional", "verificarTerminoRecurrencia"],
    "edo-lineal": ["resolverEDOLineal", "verificarEDOLineal"],
    "lineal-parametrica": ["resolverLinealParametrica", "verificarLinealParametrica"],
    "sistema-parametrico": ["resolverSistemaParametrico", "verificarSistemaParametrico"],
    "lineal-algebraica": ["resolverLinealAlgebraico", "verificarLinealAlgebraico"],
    "espacios-propios-reales": ["espaciosPropiosRealesExactos", "verificarEspaciosPropiosReales"],
    "encierro-exponencial":["encerrarExponencial","verificarEncierroExponencial"],
    "encierro-arcotangente":["encerrarArcotangente","verificarEncierroArcotangente"],
    "encierro-trigonometrico":["encerrarSenoCoseno","verificarEncierroSenoCoseno"],
    "encierro-algebraico":["encerrarNumeroAlgebraico","verificarEncierroNumeroAlgebraico"],
    "evaluacion-compleja":["encerrarExpresionCompleja","verificarEvaluacionCompleja"],
    "evaluacion-real":["encerrarExpresionReal","verificarEvaluacionReal"],
    "encierro-logaritmo":["encerrarLogaritmo","verificarEncierroLogaritmo"],
    "serie-elemental": ["serieElemental", "verificarSerieElemental"],
    "limite-elemental": ["limiteElemental", "verificarLimiteElemental"],
  };
  return { proveedor: nombres[tipo][0], verificador: verificado ? nombres[tipo][1] : "no-ejecutado-o-no-completo" };
}
function terminar(tipo: TrabajoSimbolico["tipo"], valor: ValorTrabajo, cache: boolean, milisegundos: number, bytesDatos: number, verificado: boolean): Extract<ResultadoTrabajo, { estado: "terminado" }> {
  // El despacho anterior establece la correlación. La clave de caché incluye
  // el tipo completo de petición; los consumidores pueden estrechar por tipo.
  return { estado: "terminado", tipo, valor, cache, milisegundos, bytesDatos, diagnostico: diagnostico(tipo, verificado) } as Extract<ResultadoTrabajo, { estado: "terminado" }>;
}
