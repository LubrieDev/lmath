/** Lo que se hizo para llegar a un renglón; el idioma lo pone quien lo pinta. */
export const REGLAS = [
  "sistema", "ordenar", "despejar", "sustituir", "igualar", "reducir", "sumarEcuaciones", "restarEcuaciones", "eliminar",
  "equivale", "caso", "desarrollar", "simplificar", "factorComun", "factorizar", "formulaGeneral", "raizCuadrada", "cambio",
  "sustituirAtras", "comprobar", "soluciones", "derivada", "porPartes", "fraccionesSimples", "identidad", "completarCuadrado", "division",
  "primitiva", "barrow",
] as const;
/** Las reglas que solo usa `_graph3d`; se nombran igual que los renglones de su cuadro ⓘ. */
export const REGLAS_ESPACIO = [
  "parciales", "gradienteCero", "segundas", "hessiano", "minimo", "maximo", "silla", "valoresPropios", "ejesPropios", "vectorNormal", "planoTangente", "rectaNormal",
  "vectorEntre", "modulo", "unitario", "escalar", "vectorial", "angulo", "distancia", "area",
  "cartesiana", "cuadrado", "cilindricas", "esfericas", "vectorDirector", "parametricas", "simetrica", "radio", "altura", "generatriz", "areaBase", "areaBaseMenor", "areaLateral",
  "areaTotal", "volumen", "vertices", "euler", "pie", "direccionesPlano",
  "region", "jacobiano", "iterada", "ordenInvertido", "discos", "arandelas", "capas", "areaRevolucion", "areaSuperficie",
  "velocidad", "longitudArco", "tangenteUnitario", "normalPrincipal", "binormal", "curvatura", "torsion",
  "gradiente", "direccional", "ligadura", "lagrange", "comparar", "maximoLigado", "minimoLigado", "divergencia", "rotacional", "potencial",
] as const;
export type ReglaEspacio = typeof REGLAS_ESPACIO[number];
export type ReglaComun = typeof REGLAS[number];
export type Regla = ReglaComun | ReglaEspacio;

export const AVISOS = [
  "sinSolucion", "infinitas", "sinReales", "descartada", "numerica", "sinForma", "parcial", "sinPrimitiva", "diverge", "salto",
  "noDecide", "enLaCaja", "sinDerivada", "fueraDeSuperficie", "sinTangente", "sinCriticos",
  "noSeCortan", "coincidentes", "paralelos", "seCruzan", "tangentes", "contenida", "pertenece", "recortada", "fueraDelTramo",
  "vacia", "sinTriedro", "conservativo", "noConservativo", "sinPotencial",
] as const;
export type Aviso = typeof AVISOS[number];

/** Las superficies que salen de una ecuación de segundo grado, también las degeneradas. */
export const CUADRICAS = [
  "plano", "esfera", "elipsoide", "hiperboloide1", "hiperboloide2", "cono", "paraboloide", "paraboloideHiperbolico", "cilindro", "cilindroEliptico",
  "cilindroParabolico", "cilindroHiperbolico", "planosSecantes", "planosParalelos", "recta", "unPunto", "vacia",
] as const;
export type NombreCuadrica = typeof CUADRICAS[number];
/** La forma que tienen los puntos comunes a dos o más objetos del espacio. */
export const CORTES = ["unPunto", "recta", "circunferencia", "elipse", "parabola", "hiperbola", "rectasSecantes", "rectasParalelas", "plano", "sinNombre"] as const;
export type NombreCorte = typeof CORTES[number];
export const APARTADOS = ["cuadrica", "criticos", "tangente", "distancia", "vector", "vectores", "coordenadas", "ecuacionRecta", "ecuacionPlano", "solido", "interseccion", "integral", "revolucion", "areaSuperficie", "curva", "gradiente", "ligadura", "campo"] as const;
export type Apartado = typeof APARTADOS[number];

/** `formulas`: la regla aplicada, ya escrita: `(uv)' = u'v + uv'` se lee igual en todos los idiomas. */
export interface Paso { readonly tex: string; readonly reglas?: readonly Regla[]; readonly formulas?: readonly string[]; readonly aviso?: Aviso; readonly apartado?: Apartado; readonly figura?: NombreCuadrica; readonly corte?: NombreCorte }

export const MODOS_DESARROLLO = ["system", "derivate", "integral"] as const;
export type ModoDesarrollo = typeof MODOS_DESARROLLO[number];
