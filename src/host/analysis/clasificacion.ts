// Qué etiqueta formal (el «velo») merece un bloque antes de graficarlo y qué f(x) tiene un _graph
// explícito. Lógica pura: lee lo escrito y devuelve texto o `null`.

import { t } from "../../i18n";
import { normalizarEntrada, contieneYLibre, comandosNoSoportados } from "../../CAS/api-legado";
import { compilarFuncion } from "../../CAS/api-legado";
import {
  clasificarDegenerada, degeneradaPorSingularidad, type FuncionDegenerada,
} from "../../CAS/api-legado";
import { alcanceDe } from "../../solver/alcanceEcuacion";
import { etiquetaIntegral } from "./areaIntegral";
import { integralConIntegrandoInvalido } from "../../CAS/api";
import { construirObjeto } from "../../engine/parsing/construirObjeto";
import { insertarProductoImplicito } from "../../engine/parsing/productoImplicito";
import { funcionDelParametro, renombrarParametroAX } from "../../engine/parsing/componentesParametricas";
import {
  sinRestricciones, separarRestriccion, lineasDeEcuacion,
} from "../../engine/parsing/restriccionDominio";
import { leerDesigualdad } from "../../engine/parsing/desigualdad";
import { esPorTrozos, leerTrozos, sinCondiciones } from "../../engine/parsing/trozos";
import { esDesigualdad, variableDeRecta, veloDesigualdades } from "./desigualdadesPlano";

/** Los rasgos del bloque que la clasificación consulta, resueltos fuera para no depender de `ModoBloque`. */
export interface RasgosBloque {
  sistema: boolean;
  derivada: boolean;
  integral: boolean;
}

/**
 * Etiqueta formal del bloque, o null si es graficable: bloque vacío → «Sin función»; forma
 * explícita sin ningún valor real → Indeterminada / Indefinida / No definida en ℝ (con el
 * evaluador compartido, que preserva los valores complejos). Implícitas, paramétricas, polares y
 * sistemas no se clasifican: el motor grafica lo que pueda.
 */
export function clasificarBloque(
  ecuaciones: readonly string[], rasgos: RasgosBloque, source = ""
): FuncionDegenerada | null {
  // Comandos LaTeX que el parser no sabe traducir (`\alpha`, `\sum`…), mirados en el source
  // escrito. Va primero: sin esta etiqueta el comando se degrada a símbolos libres y el bloque no
  // dibuja nada sin decir por qué, o en _derivate deriva esa basura.
  //
  // La restricción de dominio y los comparadores de una desigualdad se retiran antes del veto. Solo
  // donde significan algo: _derivate e _integral no los admiten y ahí `\leq` sigue velando.
  const admiteRestriccion = !rasgos.derivada && !rasgos.integral;
  for (const ec of ecuaciones) {
    if (!esPorTrozos(ec)) continue;
    if (rasgos.sistema || !admiteRestriccion) return { ...t().trozos.soloGraph };
    const F = leerTrozos(ec);
    if ("ilegible" in F) return t().trozos.ilegible(F.ilegible);
    if (F.cortes.length === 0 && F.trozos.every(({ tramos }) => tramos.length === 0)) return { ...t().trozos.vacia };
  }
  source = sinCondiciones(source);
  const noSoportados = comandosNoSoportados(
    admiteRestriccion ? sinComparadores(source) : source,
    rasgos.integral ? "integral" : "expresion"
  );

  // Restricción sobre una variable que el bloque no tiene (`\sin x {0 ≤ t ≤ 3}`): el objeto se
  // construyó vacío a propósito, y sin este velo el plano solo diría «no definida en ℝ».
  if (admiteRestriccion) {
    // Un intervalo ilegible va antes del veto de comandos, que señalaría el `≤`, perfectamente
    // soportado dentro de las llaves.
    const ilegible = restriccionIlegible(source);
    if (ilegible) return ilegible;
    const vacia = restriccionVacia(source);
    if (vacia) return vacia;
    const ajena = restriccionAjena(ecuaciones);
    if (ajena) return ajena;
  }
  if (noSoportados.length > 0) {
    return {
      etiqueta: noSoportados.length === 1 ? t().velo.simboloNoSoportado : t().velo.simbolosNoSoportados,
      detalle: t().velo.simboloDetalle(noSoportados.join(", ")),
    };
  }

  // _integral sin integrando graficable → «Sin integral». Con integrando, se clasifica como una
  // explícita más abajo; los fallos del valor también se etiquetan sobre el plano.
  if (rasgos.integral && ecuaciones.length === 0) {
    // El integrando es una ecuación (`\int_0^1 (x²+y²−1)³=x²y³ dx`): de una curva implícita no se
    // integra nada, se grafica.
    if (integralConIntegrandoInvalido(source)) {
      return { ...t().velo.integrandoNoValido };
    }
    return { ...t().velo.sinIntegral };
  }
  // Integral sin valor: todas sus etiquetas salen aquí, sobre el plano; el panel solo muestra la
  // fórmula.
  if (rasgos.integral) {
    const etiqueta = etiquetaIntegral(source);
    if (etiqueta) return etiqueta;
  }

  // Un sistema necesita dos o más ecuaciones; con ellas grafica normal.
  if (rasgos.sistema) {
    if (ecuaciones.length === 0) {
      return { ...t().velo.sinSistema };
    }
    if (ecuaciones.length === 1 && !esDesigualdad(ecuaciones[0])) {
      return { ...t().velo.sistemaIncompleto };
    }
    return veloDesigualdades(ecuaciones);
  }
  if (ecuaciones.length === 0) {
    return { ...t().velo.sinFuncion };
  }
  if (admiteRestriccion) {
    const velo = variableDeRecta(ecuaciones) === null ? veloDesigualdades(ecuaciones) : null;
    if (velo || esDesigualdad(ecuaciones[0])) return velo;
  }
  return degeneradaDeEcuacion(ecuaciones[0]) ?? sinCurva(ecuaciones[0]);
}

/** El velo de una ecuación que cumple todo el plano (`x = x`) o que no cumple ningún punto. */
function sinCurva(ec: string): FuncionDegenerada | null {
  const { expr } = separarRestriccion(ec);
  try {
    if (construirObjeto(ec, "alcance").tipo !== "implicita") return null;
    const a = alcanceDe(expr);
    return a && (a.clase === "todo" ? t().velo.todoElPlano : t().velo.ningunPunto)(a.demostrado);
  } catch { return null; }
}

const sinComparadores = (source: string): string =>
  lineasDeEcuacion(sinRestricciones(source)).map((l) => leerDesigualdad(l)?.cadenas.flatMap((c) => c.lados).join("\n") ?? l).join("\n");

/**
 * Etiqueta del velo de una ecuación explícita, o null si es graficable o no es una f(x). _derivate
 * la usa sobre la función escrita: `\frac{0}{0}` deriva a `0` y se graficaría una derivada
 * inventada.
 */
export function degeneradaDeEcuacion(ec: string): FuncionDegenerada | null {
  if (esPorTrozos(ec)) {
    const F = leerTrozos(ec);
    return "ilegible" in F ? null : F.trozos.reduce<FuncionDegenerada | null>((d, { escrita }) => d ?? degeneradaDeEcuacion(escrita), null);
  }
  // El intervalo pertenece al recorte del objeto, no a su expresión: clasificar la cadena con
  // `{a ≤ x ≤ b}` daba NaN y un falso velo. Se separa igual que en construirObjeto.
  ec = separarRestriccion(ec).expr;
  // Función del parámetro (`x(t)=…`): el motor la grafica con la abscisa renombrada a x, así que se
  // clasifica esa; compilar `t` contra `x` daría un falso «Indeterminada».
  const comp = funcionDelParametro(ec);
  if (comp) {
    try {
      const enX = renombrarParametroAX(insertarProductoImplicito(normalizarEntrada(comp.expr.trim())));
      const evalX = compilarFuncion(enX, "x");
      return clasificarDegenerada(evalX, enX) ?? degeneradaPorSingularidad(enX, evalX);
    } catch {
      return { ...t().velo.expresionNoValida };
    }
  }

  const partes = ec.split("=");
  let expr: string | null = null;
  if (partes.length === 1) expr = partes[0];
  else if (partes.length === 2) {
    if (normalizarEntrada(partes[0].trim()) === "y") expr = partes[1];
    else if (normalizarEntrada(partes[1].trim()) === "y") expr = partes[0];
  }
  if (expr === null) return null; // no es y=f(x): sin clasificación
  if (expr.trim() === "") {
    return { ...t().velo.sinFuncion };
  }
  try {
    // Una tupla cartesiana no se compila como f(x).
    if (construirObjeto(ec, "clasificacion").tipo !== "explicita") return null;
    // La misma normalización con la que grafica el motor, producto implícito incluido: sin él,
    // `\pi(2x+4)` sería una llamada a `pi` y daría un falso «Indeterminada».
    const norm = insertarProductoImplicito(normalizarEntrada(expr.trim()));
    // Con `y` libre el motor la grafica como implícita expr=0.
    if (contieneYLibre(norm)) return null;
    const evalX = compilarFuncion(norm, "x");
    // ¿No existe en ninguna parte? Y si existe salvo en puntos sueltos donde la sustitución de un
    // parámetro fabricó una forma rota, lo dibujado sería una constante con agujeros invisibles.
    return clasificarDegenerada(evalX, norm) ?? degeneradaPorSingularidad(norm, evalX);
  } catch {
    return { ...t().velo.expresionNoValida };
  }
}

/**
 * El velo de una restricción que acota una variable ajena al bloque, o `null`. Quién es ajena lo
 * decide `construirObjeto` (`avisoRestriccion`); aquí solo se pone el texto.
 */
export function restriccionAjena(ecuaciones: readonly string[]): FuncionDegenerada | null {
  for (const ec of ecuaciones) {
    const r = separarRestriccion(ec).restriccion;
    if (!r || esDesigualdad(ec)) continue;
    let objeto;
    try { objeto = construirObjeto(ec, "aviso"); } catch { continue; }
    if (objeto.avisoRestriccion !== "variableAjena") continue;
    // Una implícita se dibuja en dos variables: «x / y» es más útil que elegir una.
    const propia = objeto.variables.join(" / ");
    return t().velo.restriccionAjena(r.variable, propia);
  }
  return null;
}

/**
 * El velo de un intervalo que no se deja leer, o `null`. Se mira el source: si el grupo no se
 * entiende, `separarRestriccion` devuelve la línea intacta. Sin él, el comparador tecleado en
 * Unicode y las llaves vacías dejaban un plano en blanco sin explicación.
 */
export function restriccionIlegible(source: string): FuncionDegenerada | null {
  for (const linea of lineasDeEcuacion(source)) {
    const texto = separarRestriccion(linea).ilegible;
    if (texto) return t().velo.restriccionIlegible(texto);
  }
  return null;
}

/**
 * El velo de un intervalo legible pero vacío (`{5 ≤ x ≤ 2}`), o `null`. Los extremos se citan tal
 * como se escribieron, porque casi siempre están al revés. Un intervalo de un solo punto no
 * entra: contiene algo.
 */
export function restriccionVacia(source: string): FuncionDegenerada | null {
  for (const linea of lineasDeEcuacion(source)) {
    const r = separarRestriccion(linea).restriccion;
    if (!r || r.min <= r.max) continue;
    // Solo la forma encadenada puede quedar vacía; las cotas escritas son la primera y la última
    // pieza.
    const [izq, , der] = r.piezas;
    const [a, b] = r.signos[0] === "le" ? [izq, der] : [der, izq];
    return t().velo.restriccionVacia(r.variable, a, b);
  }
  return null;
}

/**
 * La f(x) de un _graph explícito, normalizada a sintaxis mathjs, o null si no aplica. Es la misma
 * que grafica el motor, así que el resumen ⓘ coincide con lo dibujado.
 */
export function exprExplicita(ecuaciones: readonly string[], sistema: boolean): string | null {
  if (sistema || ecuaciones.length === 0 || esDesigualdad(ecuaciones[0]) || esPorTrozos(ecuaciones[0])) return null;
  // Con restricción de dominio no hay resumen analítico: listaría raíces no dibujadas y llamaría
  // periódica a una curva que empieza y acaba. El ⓘ geométrico sale de la geometría recortada.
  if (separarRestriccion(ecuaciones[0]).restriccion !== null) return null;
  // Solo las explícitas tienen una f(x) que compilar; una paramétrica `(X, Y)` compilada como f(x)
  // lanzaba y abortaba el render del plano.
  let tipo: string;
  try { tipo = construirObjeto(ecuaciones[0], "info").tipo; } catch { return null; }
  if (tipo !== "explicita") return null;
  // Función del parámetro: con el valor en la ordenada (`y(t)=…`) es la gráfica clásica con la
  // abscisa llamada `t`. Con el valor en la abscisa (`x(t)=…`) la curva sale tumbada y sus
  // «raíces» no serían las del dibujo: sin ⓘ analítico.
  const comp = funcionDelParametro(ecuaciones[0]);
  if (comp) {
    if (comp.eje === "x") return null;
    const enX = renombrarParametroAX(insertarProductoImplicito(normalizarEntrada(comp.expr.trim())));
    return enX === "" ? null : enX;
  }
  const partes = ecuaciones[0].split("=");
  let expr: string | null = null;
  if (partes.length === 1) expr = partes[0];
  else if (partes.length === 2) {
    if (normalizarEntrada(partes[0].trim()) === "y") expr = partes[1];
    else if (normalizarEntrada(partes[1].trim()) === "y") expr = partes[0];
  }
  if (expr === null) return null;
  // La misma normalización que grafica el motor (`\pi(2x+4)` → `pi*(2*x+4)`).
  const norm = insertarProductoImplicito(normalizarEntrada(expr.trim()));
  return norm === "" || (partes.length === 2 && contieneYLibre(norm)) ? null : norm;
}
