import type { EstiloLinea } from "../engine/parsing/estiloLinea";
import type { Valor } from "./surdo";

export interface Punto { readonly x: Valor; readonly y: Valor }

export type RefCurva = RefRecta | { readonly circulo: string };
export type ClaseArco = "arco" | "sector" | "segmento";
/** Una recta se nombra por dos de sus puntos (`AB`) o por su letra (`r`). */
export type RefRecta = { readonly puntos: readonly [string, string] } | { readonly nombre: string };

export type Trio = readonly [string, string, string];
/** Una figura cerrada, nombrada por sus vértices. */
export type Vertices = readonly string[];
export type Centro = "circuncentro" | "incentro" | "baricentro" | "ortocentro" | "exincentro" | "centro";
export type LineaFigura = "altura" | "mediana" | "bisectriz" | "mediatriz" | "paralelaMedia" | "euler" | "apotema" | "radio" | "diagonal";
export type CirculoNotable = "circunscrito" | "inscrito" | "exinscrito" | "nuevePuntos";
export type ClaseAngulo = "interior" | "exterior" | "central";
export type ClaseCuadrilatero = "cuadrado" | "rectangulo" | "rombo" | "paralelogramo" | "trapecio" | "cometa";
/** En un cuadrilátero `ABCD` el lado `k` va del vértice `k` al siguiente; la diagonal 0 es `AC` y la 1, `BD`. */
export interface DatoCuadrilatero { readonly clase: "lado" | "angulo" | "diagonal" | "altura"; readonly k: number; readonly texto: string }
export type ClaseDatoRegular = "lado" | "radio" | "apotema";
/** Un lado o un ángulo conocido; `k` es la posición del vértice opuesto o del propio ángulo. */
export interface Dato { readonly clase: "lado" | "angulo"; readonly k: 0 | 1 | 2; readonly texto: string }

export type ClaseTransformacion = "traslacion" | "giro" | "axial" | "central" | "homotecia";
/** Con qué se transforma: un vector, un centro con su ángulo o su razón, o un eje. */
export type DatoTransformacion =
  | { readonly clase: "traslacion"; readonly vector: { readonly par: readonly [string, string] } | { readonly puntos: readonly [string, string] } }
  | { readonly clase: "giro"; readonly centro: string; readonly grados: string }
  | { readonly clase: "axial"; readonly eje: RefRecta | { readonly coordenado: "x" | "y" } }
  | { readonly clase: "central"; readonly centro: string }
  | { readonly clase: "homotecia"; readonly centro: string; readonly razon: string };

export type Relacion = "congruentes" | "semejantes";
/** `L`, un lado; `A`, un ángulo; `HC`, la hipotenusa y un cateto. */
export type DerivadoAngulo = "complemento" | "suplemento" | "conjugado" | "opuesto";
export type Criterio = "LLL" | "LAL" | "ALA" | "AAL" | "HC" | "AA";

/** Lo escrito en cada línea, sin calcular nada. */
export type Declaracion = { readonly fila: number; readonly escrita: string; readonly estilo: EstiloLinea | null } & (
  | { readonly tipo: "punto"; readonly nombre: string; readonly coordenadas: readonly [string, string] }
  | { readonly tipo: "medio"; readonly nombre: string; readonly de: readonly [string, string] }
  | { readonly tipo: "interseccion"; readonly nombre: string; readonly de: readonly [RefRecta, RefRecta] }
  | { readonly tipo: "segmento" | "recta" | "semirrecta"; readonly nombre: string | null; readonly de: readonly [string, string] }
  | { readonly tipo: "paralela" | "perpendicular"; readonly nombre: string | null; readonly por: string; readonly a: RefRecta }
  | { readonly tipo: "poligono"; readonly vertices: readonly string[] }
  /** `grados` se cuentan desde el semieje horizontal derecho. En todo lo de un círculo, `circulo` es su centro, o `null` si se deduce. */
  | { readonly tipo: "enCirculo"; readonly nombre: string; readonly circulo: string | null; readonly grados: string }
  /** Con tres puntos, el arco pasa por el segundo. */
  | { readonly tipo: "arco"; readonly clase: ClaseArco; readonly circulo: string | null; readonly entre: { readonly puntos: Vertices } | { readonly grados: readonly [string, string] } }
  | { readonly tipo: "cuerda"; readonly diametro: boolean; readonly de: readonly [string, string] | null; readonly circulo: string | null }
  | { readonly tipo: "radioCirculo"; readonly hasta: string | null; readonly circulo: string | null }
  /** `toques` nombra los puntos de tangencia. */
  | { readonly tipo: "tangente"; readonly nombre: string | null; readonly por: string; readonly toques: readonly string[]; readonly circulo: string | null }
  | { readonly tipo: "corte"; readonly puntos: readonly string[]; readonly de: readonly [RefCurva, RefCurva] }
  | { readonly tipo: "corona"; readonly centro: string; readonly radios: readonly [string, string] }
  | { readonly tipo: "circulo"; readonly centro: string; readonly medida: { readonly radio: string } | { readonly diametro: string } | { readonly por: string } }
  | { readonly tipo: "angulo"; readonly nombre: string | null; readonly vertices: Trio }
  /** Ángulos dados por su medida, que puede llevar letras por hallar. `suma` es lo que miden juntos; `nuevos`, los puntos que coloca. */
  | { readonly tipo: "medidos"; readonly nombres: readonly (string | null)[]; readonly angulos: readonly Trio[]; readonly medidas: readonly string[]; readonly suma: string | null; readonly opuestos: boolean; readonly nuevos: readonly string[] }
  | { readonly tipo: "derivado"; readonly clase: DerivadoAngulo; readonly puntos: readonly string[]; readonly de: Trio }
  | { readonly tipo: "transportador"; readonly de: Trio }
  | { readonly tipo: "triangulo"; readonly vertices: Trio; readonly datos: readonly Dato[]; readonly segunda: boolean }
  /** `vertices` es `null` si el bloque pone las letras; `lados`, si se cuentan por los vértices. */
  | { readonly tipo: "regular"; readonly vertices: Vertices | null; readonly lados: string | null; readonly dato: { readonly clase: ClaseDatoRegular; readonly texto: string } }
  /** Sin datos, se completa con los vértices que ya existen. */
  | { readonly tipo: "cuadrilatero"; readonly clase: ClaseCuadrilatero; readonly vertices: Vertices; readonly datos: readonly DatoCuadrilatero[] }
  | { readonly tipo: "angulos"; readonly clase: ClaseAngulo; readonly figura: Vertices | null; readonly una?: boolean }
  | { readonly tipo: "centro"; readonly centro: Centro; readonly nombre: string; readonly opuesto: string | null; readonly figura: Vertices | null }
  /** `desde` es el vértice de la línea, o `null` para todas; `nombre`, el punto donde acaba. `una`: basta con una apotema, un radio o una altura. */
  | { readonly tipo: "lineas"; readonly linea: LineaFigura; readonly desde: string | null; readonly nombre: string | null; readonly figura: Vertices | null; readonly una?: boolean }
  | { readonly tipo: "mediatriz"; readonly nombre: string | null; readonly de: readonly [string, string] }
  | { readonly tipo: "circuloNotable"; readonly clase: CirculoNotable; readonly opuesto: string | null; readonly figura: Vertices | null }
  /** `imagen` son los nombres de los puntos transformados; `automatica`, si los pone el bloque con primas. */
  | { readonly tipo: "transformacion"; readonly objeto: { readonly puntos: Vertices } | { readonly circulo: string }; readonly con: DatoTransformacion; readonly imagen: Vertices; readonly automatica: boolean }
  /** Con `crea`, la segunda figura no existe y sale de la primera con esa razón o ese lado. `criterio` es el que se quiere usar en la prueba. */
  | { readonly tipo: "comparar"; readonly pide: Relacion; readonly figuras: readonly Vertices[]; readonly criterio: Criterio | null; readonly crea: { readonly razon: string } | { readonly lado: readonly [string, string]; readonly mide: string } | null }
  /** Una paralela a un lado que corta a los otros dos: `razon` es la parte que toma de cada uno desde el primer vértice. */
  | { readonly tipo: "tales"; readonly nombres: readonly [string, string]; readonly razon: string; readonly figura: Vertices | null }
  /** El punto que parte un segmento en dos trozos proporcionales a `partes`. */
  | { readonly tipo: "division"; readonly nombre: string; readonly de: readonly [string, string]; readonly partes: readonly [string, string] }
);

export type MotivoTriangulo = "datos" | "positivo" | "desigualdad" | "angulos" | "corto";
export type MotivoPoligono = "lados" | "datos" | "positivo" | "angulos" | "contradiccion";

export type ErrorGeo =
  | { readonly tipo: "ilegible"; readonly linea: string }
  | { readonly tipo: "repetido"; readonly nombre: string }
  | { readonly tipo: "desconocido"; readonly nombre: string; readonly linea: string }
  | { readonly tipo: "radio" | "anguloDado" | "sinTotal" | "sinSolucion"; readonly linea: string }
  | { readonly tipo: "sinTriangulo" | "cualTriangulo" | "sinPoligono" | "cualPoligono" | "sinCirculo" | "cualCirculo"; readonly linea: string }
  | { readonly tipo: "poligono"; readonly motivo: MotivoPoligono; readonly detalle: string; readonly clase?: ClaseCuadrilatero }
  | { readonly tipo: "triangulo"; readonly motivo: MotivoTriangulo; readonly detalle: string }
  | { readonly tipo: "cabecera" };

export interface PuntoFigura {
  readonly nombre: string;
  readonly en: Punto;
  readonly dado: boolean;
  /** Se escribió con números, sin parámetros: se puede arrastrar y guardar. */
  readonly movible: boolean;
  /** La circunferencia en la que se colocó y, si se escribió así, a cuántos grados. */
  readonly circulo?: CirculoFigura;
  readonly vuelta?: Valor;
  /** El punto del que es imagen. */
  readonly imagenDe?: string;
  /** El vértice o el extremo de un lado de un ángulo: solo lleva su letra. */
  readonly extremo?: boolean;
  readonly notable?: { readonly centro: Centro; readonly opuesto: string | null; readonly figura: Vertices };
}
export interface RectaFigura {
  readonly tipo: "segmento" | "recta" | "semirrecta";
  readonly nombre: string | null;
  readonly extremos: readonly [string, string] | null;
  readonly a: Punto;
  readonly b: Punto;
  readonly construida: boolean;
  /** Dónde cae la perpendicular sobre su recta, y un punto de cada una. */
  readonly pie: { readonly en: Punto; readonly hacia: readonly [Punto, Punto] } | null;
  readonly estilo: EstiloLinea | null;
  readonly escrita: string;
  readonly clase?: LineaFigura | "prolongacion" | "auxiliar" | "tangente" | "cuerda" | "diametro" | "tales" | "ladoAngulo";
  /** De qué circunferencia es radio, cuerda o tangente. */
  readonly circulo?: CirculoFigura;
  /** Longitud al cuadrado de una tangente, exacta aunque el punto de tangencia no lo sea. */
  readonly cuadrado?: Valor;
  readonly fila?: number;
  readonly imagen?: boolean;
  /** Letra que lleva al lado: `h`, `a_p`, `R`. */
  readonly rotulo?: string;
  /** Los dos lados del ángulo que parte una bisectriz. */
  readonly parte?: readonly [Punto, Punto];
  /** De qué figura sale y desde qué vértice. */
  readonly desde?: { readonly figura: Vertices; readonly vertice: string };
}

/** Cómo se dedujo cada medida de un triángulo dado por sus datos; `k` es la medida hallada. */
export interface Paso { readonly regla: "cosenosLado" | "cosenosAngulo" | "senosLado" | "senosAngulo" | "suma"; readonly k: number; readonly desde: number }
export interface Resuelto {
  readonly lados: readonly [Valor, Valor, Valor];
  /** En grados; exactos solo si se dieron o salen de una resta. */
  readonly angulos: readonly [Valor, Valor, Valor];
  readonly pasos: readonly Paso[];
  /** Los mismos datos valen para otro triángulo. */
  readonly dos: boolean;
}
/** Lo que se sabe de un polígono construido por sus datos, aunque sus coordenadas no sean exactas. */
export interface MedidasDadas {
  readonly lados: readonly Valor[];
  /** En grados. */
  readonly angulos: readonly Valor[];
  readonly paralelos: readonly (readonly [number, number])[];
  /** Lados cuya medida se escribió: la llevan en la figura. */
  readonly escritos: readonly number[];
  readonly regular?: { readonly radio: Valor; readonly apotema: Valor; readonly dato: ClaseDatoRegular };
}
export interface PoligonoFigura {
  readonly nombres: readonly string[];
  readonly vertices: readonly Punto[];
  readonly estilo: EstiloLinea | null;
  readonly resuelto?: Resuelto;
  readonly dado?: MedidasDadas;
  /** Las letras las pone el bloque. */
  readonly automatico?: boolean;
  /** Sale de transformar otra. */
  readonly imagen?: boolean;
  /** Los datos que se rotulan tal como se escribieron. */
  readonly rotulos?: readonly { readonly clase: "lado" | "angulo"; readonly k: number; readonly tex: string }[];
  readonly fila: number;
}
/** Un segmento partido por la mitad en `en`. */
export interface MitadFigura {
  readonly de: readonly [string, string];
  readonly a: Punto;
  readonly b: Punto;
  readonly en: Punto;
  readonly punto: string | null;
}
export interface CirculoFigura {
  readonly centro: string | null;
  readonly en: Punto;
  readonly radio: Valor;
  /** Radio menor de una corona. */
  readonly interior?: Valor;
  readonly imagen?: boolean;
  readonly estilo: EstiloLinea | null;
  readonly fila: number;
  readonly notable?: { readonly clase: CirculoNotable; readonly opuesto: string | null; readonly figura: Vertices };
}
export interface ArcoFigura {
  readonly clase: ClaseArco;
  readonly circulo: CirculoFigura;
  readonly en: Punto;
  readonly radio: Valor;
  /** De `a` a `b` en sentido antihorario. */
  readonly a: Punto;
  readonly b: Punto;
  readonly grados: Valor;
  /** Los puntos escritos, si los hay. */
  readonly nombres: Vertices | null;
  readonly estilo: EstiloLinea | null;
  readonly fila: number;
}
export interface AnguloFigura {
  /** LaTeX de la letra que lo nombra. */
  readonly letra: string;
  readonly nombres: readonly [string, string, string];
  readonly vertice: Punto;
  readonly lados: readonly [Punto, Punto];
  readonly estilo: EstiloLinea | null;
  /** Sale de `angles`: en vez de una letra lleva su medida. */
  readonly clase?: ClaseAngulo;
  /** Mide más de 180°. */
  readonly mayor?: boolean;
  /** En grados, cuando se conoce mejor que por las coordenadas. */
  readonly grados?: Valor;
  readonly abarca?: { readonly clase: "central" | "inscrito"; readonly arco: Valor };
  /** Se dio por su medida: cuánto gira el primer lado, con su signo, y cómo se escribió. */
  readonly giro?: Valor;
  readonly escrito?: string;
  readonly flecha?: boolean;
  /** Sale de otro ángulo, que medía `de`. */
  readonly derivado?: { readonly clase: DerivadoAngulo; readonly de: Valor; readonly fila: number };
}
export interface TransformacionFigura {
  readonly clase: ClaseTransformacion;
  readonly fila: number;
  readonly estilo: EstiloLinea | null;
  readonly objeto: Vertices;
  readonly imagen: Vertices;
  readonly circulo: boolean;
  /** Cada punto con el suyo. */
  readonly pares: readonly (readonly [Punto, Punto])[];
  readonly centro: Punto | null;
  readonly eje: { readonly a: Punto; readonly b: Punto } | null;
  readonly vector: Punto | null;
  readonly grados: Valor | null;
  readonly razon: Valor | null;
}
/** Dos figuras puestas una al lado de otra, con los vértices de `b` en el orden de los de `a`. */
export interface ComparacionFigura {
  readonly fila: number;
  readonly estilo: EstiloLinea | null;
  readonly pide: Relacion;
  readonly a: Vertices;
  readonly b: Vertices;
  readonly va: readonly Punto[];
  readonly vb: readonly Punto[];
  readonly ladosA: readonly Valor[];
  readonly ladosB: readonly Valor[];
  /** `null` si no se parecen. */
  readonly relacion: Relacion | null;
  /** Cuánto mide un lado de `b` por cada unidad de `a`. */
  readonly razon: Valor | null;
  /** Solo en triángulos. */
  readonly criterio: Criterio | null;
  /** Posiciones de los ángulos iguales en que se apoya. */
  readonly angulos: readonly number[];
  /** Y los pares de lados: el `k` va del vértice `k` al siguiente. */
  readonly pares: readonly number[];
  readonly construida: boolean;
  /** El lado que es de las dos, y el ángulo de `a` opuesto por el vértice al suyo de `b`. */
  readonly comun: number | null;
  readonly opuestos: number | null;
  /** Con los mismos datos, en `figura` uno no está en el sitio que pide el criterio. */
  readonly motivo: { readonly clase: "lado" | "angulo"; readonly figura: Vertices; readonly dato: string; readonly otros: readonly [string, string] } | null;
}
/** Las igualdades con letras de una línea y sus valores, todo en LaTeX. */
export interface EcuacionFigura {
  readonly fila: number;
  readonly planteo: readonly string[];
  readonly pasos: readonly string[];
  readonly soluciones: readonly { readonly letra: string; readonly tex: string }[];
}
export interface TransportadorFigura { readonly en: Punto; readonly desde: Punto; readonly horario: boolean; readonly entero: boolean }
export interface TalesFigura {
  readonly fila: number;
  readonly figura: Vertices;
  readonly nombres: readonly [string, string];
  readonly razon: Valor;
  /** Los dos lados cortados, desde el vértice común, y el paralelo. */
  readonly lados: readonly [Valor, Valor, Valor];
}
export type Aviso = "alineados" | "euler" | "dos" | "sinCircunscrito" | "sinInscrito" | "sinRegular" | "sinAltura" | "sinTangente" | "sinComplemento" | "sinSuplemento";
export interface Figura {
  readonly puntos: ReadonlyMap<string, PuntoFigura>;
  readonly rectas: readonly RectaFigura[];
  readonly poligonos: readonly PoligonoFigura[];
  readonly circulos: readonly CirculoFigura[];
  readonly angulos: readonly AnguloFigura[];
  readonly arcos: readonly ArcoFigura[];
  /** Puntos de corte que no existen porque sus rectas son paralelas. */
  readonly sinCorte: readonly string[];
  /** Los que no existen porque la circunferencia no llega a la otra línea. */
  readonly sinToque: readonly string[];
  /** Puntos que deberían estar en una circunferencia y no lo están. */
  readonly fuera: readonly string[];
  readonly mitades: readonly MitadFigura[];
  readonly transformaciones: readonly TransformacionFigura[];
  readonly comparaciones: readonly ComparacionFigura[];
  readonly tales: readonly TalesFigura[];
  readonly ecuaciones: readonly EcuacionFigura[];
  readonly transportadores: readonly TransportadorFigura[];
  /** `alineados`: el triángulo es plano. `euler`: es equilátero y no tiene recta de Euler. `dos`: los datos valen para dos triángulos. `sinCircunscrito` y `sinInscrito`: el polígono no tiene esa circunferencia. `sinRegular` y `sinAltura`: hace falta un polígono regular, o dos lados paralelos. `sinTangente`: el punto está dentro del círculo. */
  readonly avisos: ReadonlySet<Aviso>;
  readonly error: ErrorGeo | null;
}
