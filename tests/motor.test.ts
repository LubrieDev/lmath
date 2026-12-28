import "./modules/transporte-sistemas.test";
import "./modules/patron-aislado.test";
import "./modules/cabecera-opciones.test";
import "./modules/plazo-seguridad.test";
import "./modules/simplify-acotado.test";
import "./modules/reescritura-bloque.test";
import "./modules/tangente-exponencial.test";
import "./modules/iconos.test";
import "./modules/espacio.test";
import "./modules/espacioFiguras.test";
import "./modules/espacioCortes.test";
import "./modules/espacioCalculo.test";
import "./modules/espacioArrastre.test";
import "./modules/herramientas.test";
// ─────────────────────────────────────────────
// tests · Suite del motor gráfico general (índice)
// ─────────────────────────────────────────────
//
// Pruebas de lógica PURA (sin DOM/Canvas/Obsidian). Este archivo ya no contiene
// pruebas: solo carga los módulos de `tests/modules/` —cada uno registra sus
// `describe` al importarse— e imprime el resumen final una única vez.
//
// El runner (`./runner`) lleva el contador de pasadas/fallos a nivel de módulo, así
// que la suite entera debe seguir siendo UN solo bundle con UNA sola llamada a
// `resumen()` al final: por eso los módulos se importan por efecto secundario y
// ninguno cierra la cuenta por su lado.
//
// Es la suite RÁPIDA (`npm run test`, ~30 s): la que se corre en CADA cambio. El barrido de
// zoom vive aparte en `zoom.test.ts` (~80 s, `npm run test:zoom`) porque su coste dominaba el
// ciclo. Regla para un bloque nuevo: si tarda más de unos segundos (el runner cronometra cada
// `describe`), va a la suite lenta; si no, aquí —en el módulo que le toque por tema.

import { resumen } from "./runner";

import "./modules/trazado.test";        // samplers, continuación, caché, puntos notables, robustez
import "./modules/robustez-geometria.test"; // dominios estrechos, polos y continuidad
import "./modules/ceros-y-underflow.test"; // picos perdidos y ceros trigonométricos repetidos
import "./modules/evaluador.test";      // paridad de evaluación y guardas anidadas
import "./modules/despeje.test";        // panel Despejar y / Simplificar: contrato de presentación
import "./modules/despeje-radicales.test"; // familia radical/cuadrática y guarda de expansión
import "./modules/despeje-bateria.test";   // cobertura graduada y frontera de lo imposible
import "./modules/parser-latex.test";   // entrada (± , comandos LaTeX) y renderizado de fórmulas
import "./modules/carril.test";         // seguimiento de la cámara sobre la curva
import "./modules/gestos.test";         // punteros sobre el plano: arrastre, pellizco, cancelación
import "./modules/limites-vista.test";  // dom: lectura, navegación y vista inicial
import "./modules/ejes-pi.test";        // unidades de ejes: marcas, zoom y proporción 1:1
import "./modules/implicitas.test";     // separación, polos, periodicidad y teselado
import "./modules/parametricas.test";   // paramétricas y polares
import "./modules/escena.test";         // sistemas, intersecciones, autoencuadre, estrés
import "./modules/calculo.test";        // integral definida y derivadas
import "./modules/cuadratura.test";
import "./modules/colas-elementales.test";
import "./modules/trig.test";           // obs-trig: parser del bloque y modelo del ángulo
import "./modules/vector.test";         // obs-vector: parser del bloque, tipografía y dibujo
import "./modules/restriccion.test";    // restricción de dominio: `expr {a ≤ x ≤ b}`
import "./modules/trozos.test";
import "./modules/parametros.test";     // parámetros declarados: `A = 1` + `f(x) = A\sin x`
import "./modules/crosshair.test";      // la y del crosshair: evaluada en explícitas, rama en el resto
import "./modules/carril-readout.test"; // carril/huecos: el readout evalúa f, no lee la geometría
import "./modules/mate.test";           // motor matemático: racionales, polinomios y sistemas
import "./modules/sistemas-conjuntos.test"; // every equation, not pairwise curve intersections
import "./modules/sistemas-simbolicos.test";
import "./modules/pareja-afin.test";
import "./modules/dominio.test";        // condiciones de dominio y fidelidad de las transformaciones
import "./modules/dominio-presentacion.test";
import "./modules/sintaxis-despeje-bordes.test";
import "./modules/dominio-derivada.test"; // restricciones de derivadas y cambios de parámetros
import "./modules/paneles-info.test";   // cuadros ⓘ: prosa fuera, matemática entre `$…$`
import "./modules/i18n.test";           // catálogos, interpolación y diagnósticos localizados
import "./modules/compactacion.test";
import "./modules/matrices.test";
import "./modules/matrices-estudio.test";
import "./modules/vector-campos.test";
import "./modules/sucesiones.test";
import "./modules/desarrollo.test";
import "./modules/complejos.test";   // signos, fracciones anidadas y sumas trigonométricas
import "./modules/pulido-presentacion.test"; // delimitadores, recíprocos y dominio de la fórmula publicada
import "./modules/release-math.test"; // weighted harmonics, phases and independent domain samples
import "./modules/latex-split-input.test"; // visual wrapping with copy/paste semantics
import "./modules/oro.test";           // volcado dorado del CAS + autodiagnóstico del oráculo
import "./modules/frontera.test";      // la fachada de src/CAS/ es la única puerta
import "./modules/lector.test";        // el lector propio (E4): gramática y divergencia cero
import "./modules/nucleo.test";        // núcleo simbólico: hash, orden total y puente con mathjs
import "./modules/normal.test";        // forma canónica estructural: idempotencia, valor y dominio
import "./modules/algebraico.test";    // números algebraicos exactos y el camino de vuelta a expresión

import "./modules/potencias-dominio.test";
import "./modules/exponentes-decimales.test";
import "./modules/constantes-exactas.test";
import "./modules/integral-parametros.test";
import "./modules/racional-presentacion.test";
import "./modules/transformaciones.test";
import "./modules/torre-numerica.test";
import "./modules/procedencia.test";
import "./modules/ambitos-problemas.test";
import "./modules/proveedores-exactos.test";
import "./modules/supuestos-relacionales.test";
import "./modules/preparacion.test";
import "./modules/calculo-certificado.test";
import "./modules/presentacion-certificada.test";
import "./modules/ejecucion-simbolica.test";
import "./modules/propiedades-simbolicas.test";
import "./modules/diferencial-simbolico.test";
import "./modules/derivada-productiva.test";
import "./modules/lineal-general.test";
import "./modules/factorizacion-racional.test";
import "./modules/factorizacion-finita.test";
import "./modules/hensel.test";
import "./modules/operaciones-expresion.test";
import "./modules/identidades-elementales.test";
import "./modules/cotas-pi.test";
import "./modules/cotas-exponencial.test";
import "./modules/cotas-logaritmo.test";
import "./modules/evaluacion-real.test";
import "./modules/cotas-algebraico.test";
import "./modules/cotas-trigonometrico.test";
import "./modules/cotas-inversas-hiperbolicas.test";
import "./modules/precision-sustitucion-real.test";
import "./modules/atan2-certificado.test";
import "./modules/evaluacion-compleja.test";
import "./modules/raices-reales-certificadas.test";
import "./modules/raices-complejas-certificadas.test";
import "./modules/rangos-complejos-certificados.test";
import "./modules/evaluacion-integrales-raices.test";
import "./modules/inversas-hiperbolicas-reciprocas.test";
import "./modules/inversas-contextuales.test";
import "./modules/elemental-productivo.test";
import "./modules/cuadrados-polinomicos.test";
import "./modules/fracciones-anidadas.test";
import "./modules/polinomio-productivo.test";
import "./modules/integral-racional.test";
import "./modules/hermite-racional.test";
import "./modules/integral-racional-raices.test";
import "./modules/integral-definida-raices.test";
import "./modules/convergencia-racional.test";
import "./modules/integral-definida-racional.test";
import "./modules/ecuacion-radical.test";
import "./modules/primitiva-racional-independiente.test";
import "./modules/diferencial-general.test";
import "./modules/diferencial-certificado.test";
import "./modules/diferencial-presentacion.test";
import "./modules/diferencial-texto.test";
import "./modules/limites-series-racionales.test";
import "./modules/corpus-expansion.test";
import "./modules/ejecucion-expansion.test";
import "./modules/recursos-sesion.test";
import "./modules/texto-exacto.test";
import "./modules/matrices-exactas.test";
import "./modules/groebner-exacto.test";
import "./modules/sistema-polinomico.test";
import "./modules/sistema-raices-irracionales.test";
import "./modules/radical-ideal.test";
import "./modules/ceros-polinomicos.test";
import "./modules/relacion-racional.test";
import "./modules/multivariable-calculo.test";
import "./modules/discretas-exactas.test";
import "./modules/edo-lineal.test";
import "./modules/contorno.test";
import "./modules/campo-parametros.test";
import "./modules/lineal-campo-espectro.test";
import "./modules/sistema-parametrico.test";
import "./modules/lineal-productiva.test";
import "./modules/series-elementales.test";
import "./modules/orden-exponentes.test";
import "./modules/valor-barrow-texto.test";
import "./modules/corpus-multifamilia.test";
import "./modules/unicode-lectura.test";
import "./modules/vector-operaciones.test";
import "./modules/vector-proyecciones.test";
import "./modules/vector-bases.test";
import "./modules/resumen-raices.test";
import "./modules/edicion-fuente.test";
import "./modules/bloques-calculo.test";
import "./modules/preguntas-curva.test";
import "./modules/geometria.test";
import "./modules/geometriaArrastre.test";
import "./modules/geometriaCirculo.test";
import "./modules/geometriaTransformaciones.test";
import "./modules/geometriaSemejanza.test";
import "./modules/geometriaAngulos.test";
import "./modules/ajusteDatos.test";
import "./modules/conica.test";
import "./modules/desigualdad.test";
import "./modules/desigualdadesPlano.test";

import "./modules/exportar.test";
import "./modules/plano-lejano.test";
import "./modules/puntos-de-curva.test";
import "./modules/formas-exactas.test";
import "./modules/presentar.test";
import "./modules/robustez-entrada.test";
import "./modules/radianes.test";
import "./modules/despeje-constantes.test";
import "./modules/curvas-plot.test";
import "./modules/polares-plano.test";
import "./modules/bateria-curvas.test";
import "./modules/factorizar-varias-letras.test";
import "./modules/lectura-argumentos.test";
import "./modules/simplificar.test";
import "./modules/ceros-exactos.test";
import "./modules/factorizar-exacto.test";
import "./modules/transformar.test";
import "./modules/identidad.test";
import "./modules/ecuaciones.test";
import "./modules/ecuaciones-tramos.test";
import "./modules/zonas-y-paneles.test";
import "./modules/cuaderno.test";
import "./modules/calculadora.test";
import "./modules/diferenciales.test";
import "./modules/algoritmo.test";
import "./modules/tensores.test";
resumen();
