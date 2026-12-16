// La fachada del NÚCLEO simbólico
//
// La puerta a lo construido en esta reforma: la expresión, la torre numérica, el orden total, el
// registro de funciones, la forma canónica, los números algebraicos y el puente.
//
// ── Dos puertas, y por qué ───────────────────────────────────────────────────────────────
// El motor histórico —simplificar, despejar, derivar, integrar, el LaTeX de mathjs— sale por
// `api-legado.ts`, no por aquí. Mientras estuvieron juntos, importar la fachada para usar un tipo
// del núcleo metía en el grafo `simplificar`, `despejar`, `integral`, `latex` y `evaluador`: el
// núcleo parecía depender del motor viejo cuando no lo hace.
//
// Separadas, el tamaño de `api-legado.ts` es literalmente el marcador de progreso de la
// migración. Cada etapa que traslade una capacidad al núcleo le quita una línea, y cuando se
// quede vacío, la transición habrá terminado.
//
// ── La regla ─────────────────────────────────────────────────────────────────────────────
// Desde fuera de `src/CAS/` se importa `src/CAS/api` o `src/CAS/api-legado`, y nada más. Lo
// comprueba `tests/modules/frontera.test.ts`, no la disciplina de nadie.
//
// ── Lo que NO va a entrar aquí nunca ─────────────────────────────────────────────────────
// Nada que sepa que existe un plano, un lienzo, una nota o un idioma. El trazado, la cámara, los
// paneles, los bloques y la traducción son CONSUMIDORES del CAS, no partes de él.

// Lectura compartida de la notación definida (adaptación confinada al puente).
export { presentarProductoCocientesTexto, LIMITES_PRODUCTO_COCIENTES, type ProductoCocientesPresentado } from "./consumidores/productoCocientesTexto";
export { type Integral, extraerIntegral, nombresReservadosIntegral, notacionLatex,
  integralConIntegrandoInvalido } from "./puente/integralDefinida";

// La expresión y sus primitivas.
export { ejecutarConRecursos, type ResultadoOperacionExacta } from "./ejecucion/operacionExacta";
export { plazoSeguridad, FACTOR_PLAZO_SEGURIDAD, PLAZO_SEGURIDAD_MINIMO_MS, PLAZO_SEGURIDAD_MAXIMO_MS, PLAZO_WORKER_MS } from "./ejecucion/plazoSeguridad";
export {
  type Expresion, type Condicion, type NombreConstante,
  aplicacion, condicionado, constante, entero, esExacta, familia, literal, opuesto,
  potencia, producto, racional, rama, simbolo, simbolosDe, suma, resta, cociente, inverso,
  contieneSimbolo, recorrer,
} from "./nucleo/expresion";
export { type Numero, aproximar, desdeTexto, desdeCalculo, esExacto, numAlgebraico, numEntero,
  numRacional, numFlotante, textoN } from "./nucleo/numero";
export { comparar, ordenar } from "./nucleo/orden";
export { operarExpresionExacta, verificarOperacionExpresion, polinomioComoExpresion,
  type PeticionOperacionExpresion, type OperacionExpresionExacta } from "./algebra/operacionesExpresion";
export { expandirPolinomioTexto, LIMITES_POLINOMIO_TEXTO, type ResultadoPolinomioTexto } from "./consumidores/polinomioTexto";
export { simplificarElementalTexto, LIMITES_ELEMENTAL_TEXTO, type ResultadoElementalTexto } from "./consumidores/elementalTexto";
export { presentarOperacionExpresion, type PresentacionOperacionExpresion } from "./presentacion/operaciones";
export { iguales, contiene, sinRepetidas } from "./nucleo/igualdad";

// El registro de funciones: añadir una función es añadir una ficha, no tocar siete archivos.
export { type FichaFuncion, type Inversa, type IntervaloFuncionReal } from "./registro/ficha";
export { CATALOGO, conocida, fichaDe } from "./registro/catalogo";

// La forma canónica, que ahora es estructural y no se calcula al imprimir.
export { normalizar, normalizarInversosDeProducto } from "./normal/canonica";
export { indicesExponentesDescendentes } from "./normal/ordenExponentes";
export { verificarValorBarrowTexto, type PeticionValorBarrowTexto, type ValorBarrowTexto } from "./consumidores/valorBarrowTexto";
export { reducirCerosPolinomicos, verificarReduccionCerosPolinomicos,
  type ReduccionCerosPolinomicos, type FactorCerosPolinomicos } from "./algebra/cerosPolinomicos";
export { siempreDefinida } from "./dominio/definicion";

// Números exactos de cualquier grado, y el camino de vuelta a expresión.
export {
  type Algebraico, aproximarA, bienFormado, comoRadical, compararA, desdeRacional,
  igualesA, negadoA, productoA, raicesAlgebraicas, signoA, sumaA,
} from "./numeros/algebraico";
export { comoExpresion, formaCerrada, tieneFormaCerrada } from "./numeros/forma";
export { type SolucionExacta, raicesExactas } from "./resolver/exactas";
export { resolverLinealExacto, verificarLinealExacto, extraerSistemaLineal,
  type ResultadoLinealExacto, type CertificadoLineal } from "./algebra/lineal";
export { factorizarRacional, verificarFactorizacionRacional, type FactorizacionRacional } from "./algebra/factorizacionRacional";
export { factorizarFinito, verificarFactorizacionFinita, type PolinomioFinito, type FactorizacionFinita } from "./algebra/polinomiosFinitos";
export { levantarHensel, verificarHensel, type LevantamientoHensel } from "./algebra/hensel";
export { integrarRacional, verificarPrimitivaRacional, type PrimitivaRacional } from "./consumidores/integralRacional";
export { integrarCuadradoAfin, verificarPrimitivaCuadradoAfin, integrarCuadradoAfinTexto,
  type PrimitivaCuadradoAfin, type ResultadoCuadradoAfinTexto } from "./consumidores/cuadradoAfin";
export { derivarCuadradoAfin, verificarDerivadaCuadradoAfin, derivarCuadradoAfinTexto,
  type DerivadaCuadradoAfin, type ResultadoDerivadaCuadradoAfinTexto } from "./consumidores/derivadaCuadradoAfin";
export { derivarGeneral, gradienteGeneral, jacobianoGeneral, hessianoGeneral, type DiferencialGeneral, type DiferencialVectorial } from "./consumidores/diferencialGeneral";
export { verificarEquivalenciaReal, verificarPrimitivaRealGeneral, verificarDerivadaGeneral, verificarGradienteGeneral, verificarJacobianoGeneral, verificarHessianoGeneral, verificarDerivadaImplicitaGeneral, verificarDominioDiferencialGeneral, verificarCondicionesDesdeDefinicionDiferencial, verificarImplicacionCondicionesDiferenciales } from "./consumidores/verificarDiferencial";
export { limiteRacional, verificarLimiteRacional, type PeticionLimiteRacional, type PuntoLimiteRacional, type LimiteRacional } from "./consumidores/limiteRacional";
export { serieRacional, verificarSerieRacional, expresionSerieRacional, type PeticionSerieRacional, type SerieRacional } from "./consumidores/serieRacional";
export { serieElemental, verificarSerieElemental, type SerieElemental, type NodoSerieElemental } from "./consumidores/serieElemental";
export { limiteElemental, verificarLimiteElemental, type LimiteElemental } from "./consumidores/limiteElemental";

// El puente con mathjs, que es lo único que sabe de centinelas.
export { aMathjs, deMathjs, funcionSoportada } from "./puente/mathjs";
export { aMathjsConProcedencia, deMathjsConProcedencia } from "./puente/procedencia";
export { leerEntradaSimbolica, type PerfilNotacion } from "./io/leer/latex";
export { leerProgramaNumerico, leerProgramaNumericoAcotado, LIMITES_LECTURA_NUMERICA } from "./io/leer/latex";
export type { ProgramaNumerico } from "./io/leer/programaNumerico";
export { compilarRealRapido, compilarProgramaReal, potenciaReal, potenciaPrincipalReal, logaritmoReal, type FuncionNativa, type PerfilEvaluacionNumerica } from "./numeros/compiladorReal";
export { compilarProgramaRealDiagnosticado } from "./numeros/compiladorReal";
export type { CausaIncidenciaNumerica, IncidenciaNumerica, ResultadoEvaluacionNumerica, FuncionNumericaDiagnosticada } from "./numeros/resultadoNumerico";
export { derivarPolinomioTexto, LIMITES_DERIVADA_TEXTO, type ResultadoDerivadaTexto } from "./consumidores/derivadaTexto";
export { derivarElementalTexto, LIMITES_DIFERENCIAL_TEXTO, type FormateadorDiferencialTexto } from "./consumidores/diferencialTexto";
export { verificarDerivadaReal } from "./transformar/calculo/calculo";
export { presentarDiferencial, type PeticionPresentacionDiferencial, type PresentacionDiferencial, type CondicionDiferencialPresentada } from "./presentacion/diferencial";


// Aritmética racional para consumidores que conservan la procedencia exacta.
export * as racionales from "../math/racional";
export { leerRacionalConstante, evaluarConstanteRacionalTexto, LIMITES_CONSTANTE_TEXTO } from "./consumidores/constanteTexto";

// Transformación contextual opt-in. La primera capacidad productiva acotada es
// derivarPolinomioTexto; la búsqueda general y los demás consumidores no se migran.
export { buscarTransformacion, type OpcionesBusqueda } from "./transformar/busqueda";
export { consultarSupuesto, verificarCandidato, verificarTrayectoria } from "./transformar/verificar";
export { registroTransformaciones, TRANSFORMACIONES_GENERALES } from "./transformar/registro";
export { LIMITES_SIMBOLICOS } from "./transformar/estructura";
export { ServicioSimbolicoWorker, type PuertoWorkerSimbolico, type OpcionesServicioWorker, type ResultadoInterrumpidoWorker } from "./transformar/ejecucion/servicio";
export { MotorTrabajosSimbolicos, type TrabajoSimbolico, type ResultadoTrabajo, type ValorTrabajo,
  type ValoresTrabajo, type DiagnosticoTrabajo, type LimitesCache, type PeticionWorker, type RespuestaWorker } from "./transformar/ejecucion/trabajos";
export { LimiteExacto } from "./numeros/error";
export { normalizarEstructural, type ResultadoNormalizacion, type OpcionesNormalizacion } from "./transformar/normalizar";
export { ejecutarProveedorExacto, type PeticionExacta, type ValorExacto, type ResultadoExacto,
  type FraccionExacta, type ParcialesExactas } from "./transformar/exactos/proveedores";
export { verificarProveedorExacto, type ValidacionExacta } from "./transformar/exactos/verificar";
export { reducirHermiteRacional, verificarReduccionHermiteRacional,
  type ReduccionHermiteRacional, type FraccionHermite } from "./consumidores/hermiteRacional";
export { integrarRacionalRaices, verificarPrimitivaRacionalRaices,
  type PrimitivaRacionalRaices, type LogaritmosRaicesRacionales } from "./consumidores/integralRacionalRaices";
export { presentarPrimitivaRacionalRaices, type PresentacionPrimitivaRaices } from "./presentacion/integralRacionalRaices";
export { presentarIntegralDefinidaRaices, type PresentacionIntegralRaices } from "./presentacion/integralDefinidaRaices";
export { integrarHermiteTexto, intervaloHermiteTextoValido, LIMITES_HERMITE_TEXTO, type ResultadoHermiteTexto } from "./consumidores/hermiteTexto";
export { convergenciaRacional, verificarConvergenciaRacional, type PeticionConvergenciaRacional, type ConvergenciaRacional } from "./consumidores/convergenciaRacional";
export { convergenciaRacionalTexto } from "./consumidores/convergenciaTexto";
export { signoInfinitoTexto } from "./consumidores/racionalTexto";
export { integralColaElementalTexto, verificarIntegralColaElementalTexto,
  type CertificadoColaElemental, type IntegralColaElementalPresentada } from "./consumidores/colaElementalTexto";
export { integralDefinidaRacional, verificarIntegralDefinidaRacional, type IntegralDefinidaRacional } from "./consumidores/integralDefinidaRacional";
export { integralDefinidaRaices, verificarIntegralDefinidaRaices,
  type IntegralDefinidaRaices, type ExtremoPrimitivaRaices, type ValorIntegralRaices,
  type SumaLogaritmicaConstante, type TerminoLogaritmicoRaices } from "./consumidores/integralDefinidaRaices";
export { integralDefinidaRacionalTexto, primitivaIntegralDefinidaRacionalTexto, LIMITES_INTEGRAL_DEFINIDA_TEXTO, type IntegralDefinidaTexto, type PrimitivaIntegralDefinidaTexto } from "./consumidores/integralDefinidaTexto";
export { primitivaIntegralDefinidaExactaTexto, type PrimitivaIntegralDefinidaExactaTexto } from "./consumidores/integralDefinidaRaicesTexto";
export { integralDefinidaRaicesTexto, integralDefinidaExactaTexto,
  type IntegralDefinidaRaicesTexto, type IntegralDefinidaExactaTexto } from "./consumidores/integralDefinidaRaicesTexto";
export { analizarSupuestos, consultarRelacionSupuestos, partirCasosSigno, type AnalisisSupuestos } from "./transformar/condiciones";
export { consultarRamaCompleja, type RegionCompleja, type OperacionCompleja,
  type ConsultaCompleja, type DictamenComplejo } from "./transformar/ramasComplejas";
export { prepararOperacion, verificarPreparacion, type PerfilPreparacion, type PeticionPreparacion,
  type ResultadoPreparacion, type OpcionesPreparacion, type ObligacionPreparacion } from "./transformar/preparar";
export { calcularIntegral, verificarCalculo, transformarReal, verificarIgualdadReal,
  type PeticionCalculo, type ResultadoCalculo, type ResultadoAlgebraReal } from "./transformar/calculo/calculo";
export { expresionExactaLatex, ErrorPresentacion, LIMITES_PRESENTACION } from "./presentacion/latex";
export { expresionExactaTexto } from "./presentacion/texto";
export { encerrarArcotangente, verificarEncierroArcotangente, type EncierroArcotangente } from "./numeros/cotasArcotangente";
export { encerrarSenoCoseno, verificarEncierroSenoCoseno, type EncierroSenoCoseno, type IntervaloTrigonometrico } from "./numeros/cotasTrigonometrico";
export { encerrarNumeroAlgebraico, verificarEncierroNumeroAlgebraico, type PeticionNumeroAlgebraico, type EncierroNumeroAlgebraico } from "./numeros/cotasAlgebraico";
export { encerrarPi, verificarEncierroPi, type EncierroPi } from "./numeros/cotasPi";
export { encerrarExponencial, verificarEncierroExponencial, type EncierroExponencial } from "./numeros/cotasExponencial";
export { presentarRacionalTexto, primitivaLaurentTexto, simplificarRacionalTexto, LIMITES_SIMPLIFICACION_RACIONAL_TEXTO, type PresentacionRacionalTexto, type OpcionesPresentacionRacional } from "./consumidores/racionalPresentacion";
export { presentarEvaluacionCompleja, type PresentacionCompleja } from "./presentacion/compleja";
export { encerrarExpresionCompleja, verificarEvaluacionCompleja, type PeticionEvaluacionCompleja, type EvaluacionCompleja, type CertificadoEvaluacionCompleja, type RectanguloComplejo, type TestigoNumericoComplejo } from "./numeros/evaluacionCompleja";
export { encerrarExpresionReal, verificarEvaluacionReal, type PeticionEvaluacionReal, type PrecisionEvaluacionReal, type SustitucionReal, type EvaluacionReal, type CertificadoEvaluacionReal, type IntervaloReal } from "./numeros/evaluacionReal";
export { encerrarEnIntervaloReal, verificarEvaluacionIntervaloReal, type PeticionIntervaloReal, type EvaluacionIntervaloReal } from "./numeros/evaluacionReal";
export { resolverRaicesReales, verificarRaicesReales, type PeticionRaicesReales, type BusquedaRaicesReales, type RaicesRealesCertificadas, type RegionRaicesReales, type ContraccionRaizReal, type MonotoniaRaizReal } from "./numeros/raicesReales";
export {resolverRaicesComplejas,verificarRaicesComplejas,type PeticionRaicesComplejas,type RaicesComplejasCertificadas,type DiscoRaizCompleja,type CentroComplejo} from "./numeros/raicesComplejas";
export {encerrarEnIntervaloComplejo,verificarEvaluacionIntervaloComplejo,type PeticionIntervaloComplejo,type EvaluacionIntervaloComplejo} from "./numeros/evaluacionCompleja";
export {evaluarIntegralRaices,verificarEvaluacionIntegralRaices,type PeticionEvaluacionIntegralRaices,type EvaluacionIntegralRaices,type ContribucionIntegralRaices} from "./consumidores/evaluacionIntegralRaices";
export {presentarEvaluacionIntegralRaices,type PresentacionEvaluacionIntegralRaices} from "./presentacion/evaluacionIntegralRaices";
export {evaluarValorIntegralRaicesTexto,type EvaluacionIntegralRaicesTexto} from "./consumidores/evaluacionIntegralRaicesTexto";
export {presentarRaicesComplejas,type PresentacionRaicesComplejas} from "./presentacion/raicesComplejas";
export type {RaicesRacionalesCertificadas,RaizRacionalRefinada} from "./numeros/raicesRacionales";
export type {RaicesPeriodicasCertificadas} from "./numeros/raicesPeriodicas";
export {presentarRaicesReales,type PresentacionRaicesReales,type ResumenGlobalRaicesReales} from "./presentacion/raicesReales";
export {resolverRaicesTexto} from "./consumidores/raicesTexto";
export {reducirCerosElementales,verificarCerosElementales,type ReduccionCerosElementales,type PasoCerosElementales} from "./consumidores/cerosElementales";
export { encerrarLogaritmo, verificarEncierroLogaritmo, type EncierroLogaritmo } from "./numeros/cotasLogaritmo";
export { analizarMatrizExacta, verificarMatrizExacta, potenciaMatrizExacta, type MatrizRacional, type AnalisisMatrizExacta, type InerciaExacta } from "./algebra/matrices";
export { calcularGroebner, verificarGroebner, extraerPolinomiosMultivariantes, reducirPorGroebner, cambiarOrdenGroebner, verificarCombinacionPolinomica,
  type MonomioRacional, type PolinomioMultivariante, type BaseGroebner, type OrdenMonomial, type OpcionesMultivariantes, type OpcionesGroebner } from "./algebra/multivariante";
export { radicalizarIdealCeroDimensional, verificarRadicalIdealCeroDimensional,
  type RadicalIdealCeroDimensional, type AnuladorCoordenada, type OpcionesRadicalIdeal } from "./algebra/radicalIdeal";
export { resolverSistemaPolinomicoExacto, verificarSistemaPolinomicoExacto, encerrarCoordenadasAlgebraicas,
  type SistemaPolinomicoExacto, type IntervaloRacional, type AproximacionAlgebraica } from "./algebra/sistemaPolinomico";
export { resolverSistemaPolinomicoRefinado, verificarSistemaPolinomicoRefinado,
  type SistemaPolinomicoRefinado, type ProyeccionIdealFinito } from "./algebra/sistemaPolinomicoRefinado";
export type { Polinomio } from "../math/polinomio";
export { resolverRelacionRacional, verificarRelacionRacional, type PeticionRelacionRacional,
  type ConjuntoRacionalReal, type OperadorRacional } from "./algebra/desigualdadRacional";
export { resolverEcuacionRadical, verificarEcuacionRadical, type PeticionEcuacionRadical,
  type EcuacionRadicalReal, type AlgebraizacionRadical, type DefinicionRadical, type RefinamientoEcuacionRadical } from "./algebra/ecuacionRadical";
export { resolverSistemaRadicalAfin, verificarSistemaRadicalAfin, type PeticionSistemaRadicalAfin,
  type SistemaRadicalAfin } from "./consumidores/sistemaRadicalAfin";
export { analizarCuadraticaExacta, verificarCuadraticaExacta, type AnalisisCuadraticaExacta, type ClaseCuadratica } from "./algebra/cuadratica";
export { derivarImplicitaGeneral, type DiferencialImplicito } from "./consumidores/derivadaImplicita";
export { resolverEDOLineal, verificarEDOLineal, expresionEDOLineal, type PeticionEDOLineal, type SolucionEDOLineal } from "./consumidores/edoLineal";
export { operarCampoAlgebraico, verificarCampoAlgebraico, type PeticionCampoAlgebraico, type ValorCampoAlgebraico } from "./algebra/campoAlgebraico";
export { resolverLinealParametrica, verificarLinealParametrica, type PeticionLinealParametrica, type LinealParametricaExacta } from "./algebra/linealParametrica";
export { resolverLinealTexto, type ResultadoLinealTexto } from "./consumidores/linealTexto";
export { resolverParejaAfinTexto, verificarParejaAfinTexto, LIMITES_PAREJA_AFIN, type ParejaAfinExacta } from "./consumidores/parejaAfinTexto";
export { resolverSistemaParametrico, verificarSistemaParametrico, type PeticionSistemaParametrico, type SistemaParametricoExacto, type RamaLinealParametro, type CertificadoLinealParametro } from "./algebra/sistemaParametrico";
export type { FuncionRacionalExacta } from "./algebra/funcionesRacionales";
export { resolverLinealAlgebraico, verificarLinealAlgebraico, type MatrizCampoAlgebraico, type CertificadoLinealAlgebraico, type LinealAlgebraicoExacto } from "./algebra/linealAlgebraica";
export { espacioPropioExacto, verificarEspacioPropio, espaciosPropiosRealesExactos, verificarEspaciosPropiosReales,
  type EspacioPropioExacto, type EspaciosPropiosReales } from "./algebra/espaciosPropios";
export { espectroRealMatrizExacta, verificarEspectroRealMatriz, type EspectroRealExacto } from "./algebra/espectro";
export { antidiferenciaPolinomica, verificarAntidiferenciaPolinomica, sumarPolinomioExacto, verificarSumaPolinomica,
  type AntidiferenciaPolinomica, type PeticionSumaPolinomica, type SumaPolinomicaExacta } from "./consumidores/sumaDiscreta";
export { resolverRecurrenciaRacional, verificarRecurrenciaRacional, terminoRecurrenciaRacional, verificarTerminoRecurrencia,
  type PeticionRecurrenciaRacional, type RecurrenciaRacionalExacta, type TerminoRecurrenciaExacto } from "./algebra/recurrencia";
export { presentarCalculo, type PresentacionCalculo, type FormasCalculo, type OpcionesPresentacionCalculo,
  type CampoCalculo } from "./presentacion/calculo";
export { LIMITES_EXACTOS, type OpcionesExactas, type PresupuestoExacto, type EstadisticasExactas } from "./transformar/exactos/recursos";
export { medirDatos } from "./transformar/ejecucion/datos";
export { type FactorExacto, type FactorizacionExacta, type BezoutExacto } from "./transformar/exactos/polinomios";
export {
  terminoEscalar, componerTerminos, ligarTermino, validarAmbito, variablesLibres,
  sustituirLibres, equivalentesAlfa, ErrorAmbito,
  type TerminoSimbolico, type OperacionFormal, type LigaduraFormal, type LimitesAmbito,
} from "./transformar/ambitos";
export {
  verificarRelacion, parametrosDelProblema, especializarProblema, type PredicadoSimbolico, type ProblemaSoluciones,
  type VecindadLocal, type PeticionRelacion, type PruebaTermino, type PruebaPredicado,
  type CertificadoRelacion, type ValidacionRelacion,
} from "./transformar/problemas";
export type {
  Propiedad, SupuestoSimbolo, Consulta, Dictamen, UsoSimbolico, ContextoSimbolico,
  FormulaSupuestos, OperadorSupuesto, ExtremoExacto, IntervaloExacto,
  Ley, Propuesta, EvidenciaPaso, Validacion, Transformacion, PresupuestoSimbolico,
  MotivoParada, PasoTransformacion, ResultadoTransformacion,
} from "./transformar/contrato";

export {resolverParejaAfinAlgebraicaTexto,verificarParejaAfinAlgebraicaTexto,type ParejaAfinAlgebraica} from "./consumidores/parejaAfinTexto";
export {proyectarPuntoAlgebraico,comprobarPuntoAlgebraico,mismosPuntosAlgebraicos,expresionesPuntoAlgebraico,type PuntoAlgebraicoReal} from "./consumidores/puntoAlgebraico";
