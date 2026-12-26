import type { Malla, Vec3 } from "./contratos";

type Color = readonly [number, number, number, number];

const VERTICE_MALLA = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec2 aUv;
uniform mat4 uM; uniform vec3 uEscala, uCentro;
out vec3 vN, vP, vW; out vec2 vUv;
void main() {
  vW = aPos; vP = (aPos - uCentro) * uEscala; vN = aNor / uEscala; vUv = aUv;
  gl_Position = uM * vec4(vP, 1.0);
}`;

const FRAGMENTO_MALLA = `#version 300 es
precision highp float;
in vec3 vN, vP, vW; in vec2 vUv; out vec4 sale;
uniform vec4 uColor; uniform vec3 uBajo, uAlto, uOjo, uLuz, uRelleno, uMin, uMax, uPaso, uEjes, uMitad;
uniform float uUv, uCara, uTinta, uMapa, uRaya, uClaro; uniform vec3 uRampa[6];
uniform highp sampler2D uPrevia; uniform float uPelar;
float raya(float c) {
  float ancho = max(fwidth(c), 1e-6), d = abs(fract(c - 0.5) - 0.5) / ancho;
  return (1.0 - smoothstep(0.35, 1.35, d)) * (1.0 - smoothstep(0.12, 0.35, ancho));
}
void main() {
  if (any(lessThan(vP, uMin)) || any(greaterThan(vP, uMax))) discard;
  if (uPelar > 0.5 && gl_FragCoord.z <= texelFetch(uPrevia, ivec2(gl_FragCoord.xy), 0).r + 2e-6) discard;
  vec3 n = normalize(vN), v = normalize(uOjo - vP);
  float lado = dot(n, v) < 0.0 ? -1.0 : 1.0;
  if (uCara != 0.0 && lado != uCara) discard;
  n *= lado;
  float altura = clamp(vP.z / uMitad.z * 0.5 + 0.5, 0.0, 1.0);
  vec3 base = altura < 0.5 ? mix(uBajo, uColor.rgb, smoothstep(0.0, 1.0, altura * 2.0)) : mix(uColor.rgb, uAlto, smoothstep(0.0, 1.0, altura * 2.0 - 1.0));
  if (uMapa > 0.5) {
    float h = altura * 5.0; int i = int(min(floor(h), 4.0));
    base = mix(uRampa[i], uRampa[i + 1], h - float(i));
  }
  base *= base;
  if (lado < 0.0) base = mix(base, vec3(dot(base, vec3(0.3, 0.59, 0.11))), 0.3) * mix(0.72, 0.84, uClaro);
  float cielo = n.z * 0.5 + 0.5, nv = max(dot(n, v), 0.0);
  float difusa = clamp((dot(n, uLuz) + 0.45) / 1.45, 0.0, 1.0);
  float nh = max(dot(n, normalize(uLuz + v)), 0.0), borde = pow(1.0 - nv, 3.0);
  vec3 ambiente = mix(vec3(0.24, 0.22, 0.25), vec3(0.46, 0.48, 0.52), cielo) + vec3(0.14) * uClaro;
  vec3 c = base * (ambiente + vec3(0.86, 0.83, 0.79) * difusa * difusa + vec3(0.09, 0.10, 0.13) * max(dot(n, uRelleno), 0.0));
  c += vec3(0.05) * pow(nh, 10.0) + vec3(0.09) * pow(nh, 60.0);
  c += (base * 0.45 + 0.04) * borde * (0.3 + 0.7 * cielo) * mix(1.0, 0.35, uClaro);
  c = c / (1.0 + 0.10 * c);
  vec3 q = vW / uPaso, plano = smoothstep(0.12, 0.4, sqrt(max(1.0 - n * n, 0.0)));
  float linea = uUv > 0.5 ? max(raya(vUv.x), raya(vUv.y))
    : max(max(raya(q.x) * plano.x * uEjes.x, raya(q.y) * plano.y * uEjes.y), raya(q.z) * plano.z * uEjes.z);
  c = sqrt(max(c, 0.0));
  c = mix(c, mix(c * 0.45, vec3(1.0), uTinta), uRaya * linea);
  sale = vec4(c * uColor.a, uColor.a);
}`;

const VERTICE_CAPA = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0); }`;

const FRAGMENTO_CAPA = `#version 300 es
precision highp float;
uniform sampler2D uTex; uniform highp sampler2D uHondo; out vec4 sale;
void main() {
  ivec2 q = ivec2(gl_FragCoord.xy);
  sale = texelFetch(uTex, q, 0);
  if (sale.a == 0.0) discard;
  gl_FragDepth = texelFetch(uHondo, q, 0).r;
}`;

const VERTICE_PLANTA = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
uniform vec3 uEscala, uCentro, uMitad; uniform float uMargen; out vec3 vP;
void main() { vP = (aPos - uCentro) * uEscala; gl_Position = vec4(vP.xy / (uMitad.xy * uMargen), vP.z / uMitad.z * 0.9, 1.0); }`;

const FRAGMENTO_PLANTA = `#version 300 es
precision highp float;
in vec3 vP; uniform vec3 uMin, uMax, uMitad; out vec4 sale;
void main() {
  if (any(lessThan(vP, uMin)) || any(greaterThan(vP, uMax))) discard;
  float h = clamp(vP.z / uMitad.z * 0.5 + 0.5, 0.0, 1.0);
  sale = vec4(mix(1.0, 0.45, h));
}`;

const VERTICE_LAMINA = `#version 300 es
precision highp float;
uniform mat4 uM; uniform vec3 uMitad; uniform float uMargen, uSuelo; out vec2 vT;
void main() {
  vec2 e = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vT = e * 0.5 + 0.5;
  gl_Position = uSuelo > 0.5 ? uM * vec4(e * uMitad.xy * uMargen, -uMitad.z, 1.0) : vec4(e, 0.0, 1.0);
}`;

const FRAGMENTO_LAMINA = `#version 300 es
precision highp float;
in vec2 vT; uniform sampler2D uTex; uniform vec2 uPasoTex; uniform float uFuerza; out vec4 sale;
void main() {
  float a = 0.0, total = 0.0;
  for (int i = -8; i <= 8; i++) {
    float w = exp(-float(i * i) / 26.0);
    a += texture(uTex, vT + float(i) * uPasoTex).a * w; total += w;
  }
  sale = vec4(0.0, 0.0, 0.0, a / total * uFuerza);
}`;

const VERTICE_LINEA = `#version 300 es
precision highp float;
layout(location=0) in vec3 aA; layout(location=1) in vec3 aB; layout(location=2) in float aL;
uniform mat4 uM; uniform vec2 uRes; uniform float uRadio;
out vec2 vPx; out float vLargo, vS; out vec3 vP;
void main() {
  vec4 a = uM * vec4(aA, 1.0), b = uM * vec4(aB, 1.0);
  float ta = 0.0, tb = 1.0;
  if (a.w < 0.06 && b.w > 0.06) ta = (0.06 - a.w) / (b.w - a.w);
  if (b.w < 0.06 && a.w > 0.06) tb = (0.06 - a.w) / (b.w - a.w);
  vec4 p = mix(a, b, ta), q = mix(a, b, tb);
  if (p.w < 0.05 || q.w < 0.05) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 sp = p.xy / p.w * uRes * 0.5, sq = q.xy / q.w * uRes * 0.5, d = sq - sp;
  float largo = length(d);
  vec2 u = largo > 1e-4 ? d / largo : vec2(1.0, 0.0), n = vec2(-u.y, u.x);
  float fin = float(gl_VertexID & 1), lado = float(gl_VertexID >> 1) * 2.0 - 1.0, r = uRadio + 1.0;
  vec4 c = fin > 0.5 ? q : p;
  vec2 s = (fin > 0.5 ? sq + u * r : sp - u * r) + n * lado * r;
  vPx = vec2(fin > 0.5 ? largo + r : -r, lado * r); vLargo = largo;
  float t = mix(ta, tb, fin);
  vP = mix(aA, aB, t); vS = aL + t * distance(aA, aB);
  gl_Position = vec4(s / (uRes * 0.5) * c.w, c.z - 0.0012 * c.w, c.w);
}`;

const FRAGMENTO_LINEA = `#version 300 es
precision highp float;
in vec2 vPx; in float vLargo, vS; in vec3 vP; out vec4 sale;
uniform vec4 uColor; uniform vec3 uMin, uMax; uniform float uRadio, uRelieve; uniform vec2 uTrazo;
void main() {
  if (any(lessThan(vP, uMin)) || any(greaterThan(vP, uMax))) discard;
  float d = length(vec2(vPx.x - clamp(vPx.x, 0.0, vLargo), vPx.y));
  float a = clamp(uRadio - d + 0.5, 0.0, 1.0);
  if (uTrazo.x > 0.0 && fract(vS / uTrazo.x) > uTrazo.y) discard;
  if (a < 0.03) discard;
  float k = min((vLargo > 0.01 ? abs(vPx.y) : d) / uRadio, 1.0);
  vec3 c = uColor.rgb;
  if (uRelieve > 0.5) c = mix(c, vec3(1.0), 0.26 * (1.0 - k)) * (1.0 - 0.26 * k * k);
  sale = vec4(c, 1.0) * uColor.a * a;
}`;

interface Programa { readonly p: WebGLProgram; readonly u: (n: string) => WebGLUniformLocation | null }
export interface RecursoGL { readonly vao: WebGLVertexArrayObject; readonly n: number; readonly borrar: () => void }

function compilar(gl: WebGL2RenderingContext, vertice: string, fragmento: string): Programa {
  const p = gl.createProgram()!;
  for (const [tipo, fuente] of [[gl.VERTEX_SHADER, vertice], [gl.FRAGMENT_SHADER, fragmento]] as const) {
    const s = gl.createShader(tipo)!;
    gl.shaderSource(s, fuente); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
    gl.attachShader(p, s); gl.deleteShader(s);
  }
  gl.linkProgram(p);
  const lugares = new Map<string, WebGLUniformLocation | null>();
  return { p, u: (n) => {
    if (!lugares.has(n)) lugares.set(n, gl.getUniformLocation(p, n));
    return lugares.get(n)!;
  } };
}

export interface MallaGL { readonly recurso: RecursoGL; readonly color: Color; readonly min: Vec3; readonly max: Vec3; readonly ejes: Vec3; readonly uv: boolean; readonly bajo?: Color; readonly alto?: Color; readonly mapa?: boolean; readonly raya?: number }
export interface SombraGL { readonly textura: WebGLTexture; readonly borrar: () => void }
export interface LineaGL {
  readonly recurso: RecursoGL; readonly color: Color; readonly min: Vec3; readonly max: Vec3; readonly radio: number;
  readonly relieve?: boolean; readonly periodo?: number; readonly lleno?: number;
  /** Se intuye aunque lo tape una superficie. */
  readonly asoma?: boolean;
}
export interface CuadroGL {
  readonly ancho: number; readonly alto: number; readonly dpr: number;
  readonly matriz: Float32Array; readonly ojo: Vec3; readonly luz: Vec3; readonly relleno: Vec3;
  readonly escala: Vec3; readonly centro: Vec3; readonly mitad: Vec3; readonly paso: Vec3; readonly tinta: number;
  readonly claro: boolean; readonly rampa: readonly Color[];
  readonly sombra: SombraGL | null; readonly fuerzaSombra: number;
  /** Detrás de todo y sin profundidad: rejilla y aristas de la caja. */
  readonly fondo: readonly LineaGL[];
  /** Sobre la sombra del suelo y bajo todo lo demás. */
  readonly suelo: readonly LineaGL[];
  readonly solidos: readonly MallaGL[];
  readonly superficies: readonly MallaGL[];
  readonly lineas: readonly LineaGL[];
}

const LADO_SOMBRA = 256;
/** Cuánto sobresale la sombra de la caja, para que el desenfoque no se corte en su borde. */
const MARGEN_SOMBRA = 1.3;
/** El recorte por la caja no lo suaviza el MSAA; en pantallas de densidad baja se pinta al doble. */
const sobremuestreo = (dpr: number, enCapas: boolean): number => dpr < 1.75 ? 2 : enCapas ? 1.5 : 1;
/** Lo que haya detrás de la cuarta superficie translúcida ya no se distingue. */
const CAPAS = 4;

interface Capa { readonly marco: WebGLFramebuffer; readonly color: WebGLTexture; readonly hondo: WebGLTexture }

/**
 * Un solo contexto WebGL para todos los bloques: el navegador limita cuántos viven a la vez y
 * descarta el más antiguo. Cada bloque copia el resultado a su lienzo 2D.
 */
export class LienzoGL {
  private readonly malla: Programa;
  private readonly linea: Programa;
  private readonly planta: Programa;
  private readonly lamina: Programa;
  private readonly capa: Programa;
  private capas: { readonly ancho: number; readonly alto: number; readonly lista: readonly Capa[] } | null = null;
  private constructor(readonly canvas: HTMLCanvasElement, private readonly gl: WebGL2RenderingContext) {
    this.malla = compilar(gl, VERTICE_MALLA, FRAGMENTO_MALLA);
    this.linea = compilar(gl, VERTICE_LINEA, FRAGMENTO_LINEA);
    this.planta = compilar(gl, VERTICE_PLANTA, FRAGMENTO_PLANTA);
    this.lamina = compilar(gl, VERTICE_LAMINA, FRAGMENTO_LAMINA);
    this.capa = compilar(gl, VERTICE_CAPA, FRAGMENTO_CAPA);
  }

  private static compartido: LienzoGL | null = null;
  static obtener(): LienzoGL | null {
    if (LienzoGL.compartido && !LienzoGL.compartido.gl.isContextLost()) return LienzoGL.compartido;
    LienzoGL.compartido = null;
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true });
    if (!gl) return null;
    try { return LienzoGL.compartido = new LienzoGL(canvas, gl); } catch (e) { console.error("LMath 3D", e); return null; }
  }
  static cerrar(): void {
    LienzoGL.compartido?.gl.getExtension("WEBGL_lose_context")?.loseContext();
    LienzoGL.compartido = null;
  }

  private recurso(n: number, montar: (buffers: WebGLBuffer[]) => void): RecursoGL {
    const gl = this.gl, vao = gl.createVertexArray()!, buffers: WebGLBuffer[] = [];
    gl.bindVertexArray(vao); montar(buffers); gl.bindVertexArray(null);
    return { vao, n, borrar: () => { gl.deleteVertexArray(vao); buffers.forEach((b) => gl.deleteBuffer(b)); } };
  }
  private cargar(buffers: WebGLBuffer[], destino: number, datos: Float32Array | Uint32Array): void {
    const b = this.gl.createBuffer()!;
    buffers.push(b); this.gl.bindBuffer(destino, b); this.gl.bufferData(destino, datos, this.gl.STATIC_DRAW);
  }
  subirMalla(m: Malla): RecursoGL {
    const gl = this.gl;
    return this.recurso(m.indices.length, (b) => {
      ([[m.posiciones, 3], [m.normales, 3], [m.uv, 2]] as const).forEach(([datos, tam], i) => {
        this.cargar(b, gl.ARRAY_BUFFER, datos);
        gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, tam, gl.FLOAT, false, 0, 0);
      });
      this.cargar(b, gl.ELEMENT_ARRAY_BUFFER, m.indices);
    });
  }
  /** Siete números por tramo: los dos extremos, ya normalizados, y la longitud recorrida. */
  subirTramos(datos: Float32Array): RecursoGL {
    const gl = this.gl;
    return this.recurso(datos.length / 7, (b) => {
      this.cargar(b, gl.ARRAY_BUFFER, datos);
      [[3, 0], [3, 12], [1, 24]].forEach(([tam, en], i) => {
        gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, tam, gl.FLOAT, false, 28, en); gl.vertexAttribDivisor(i, 1);
      });
    });
  }

  /** La escena vista desde arriba, desenfocada: la sombra que deja en el suelo de la caja. */
  subirSombra(mallas: readonly MallaGL[], c: Pick<CuadroGL, "escala" | "centro" | "mitad">): SombraGL {
    const { gl } = this, marcos = [gl.createFramebuffer()!, gl.createFramebuffer()!];
    const texturas = marcos.map((marco) => {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, LADO_SOMBRA, LADO_SOMBRA, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, marco);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      return t;
    });
    gl.viewport(0, 0, LADO_SOMBRA, LADO_SOMBRA);
    gl.colorMask(true, true, true, true);
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendEquation(gl.MAX);
    gl.bindFramebuffer(gl.FRAMEBUFFER, marcos[0]);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    const { p, u } = this.planta;
    gl.useProgram(p);
    gl.uniform3fv(u("uEscala"), c.escala); gl.uniform3fv(u("uCentro"), c.centro); gl.uniform3fv(u("uMitad"), c.mitad);
    gl.uniform1f(u("uMargen"), MARGEN_SOMBRA);
    for (const m of mallas) {
      if (m.recurso.n === 0) continue;
      gl.uniform3fv(u("uMin"), m.min); gl.uniform3fv(u("uMax"), m.max);
      gl.bindVertexArray(m.recurso.vao);
      gl.drawElements(gl.TRIANGLES, m.recurso.n, gl.UNSIGNED_INT, 0);
    }
    gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND);
    for (const [de, a, dx, dy] of [[0, 1, 1, 0], [1, 0, 0, 1], [0, 1, 1, 0], [1, 0, 0, 1]]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, marcos[a]);
      this.pintarLamina(texturas[de], [dx / LADO_SOMBRA, dy / LADO_SOMBRA], 1, null);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindVertexArray(null);
    marcos.forEach((m) => gl.deleteFramebuffer(m)); gl.deleteTexture(texturas[1]);
    return { textura: texturas[0], borrar: () => gl.deleteTexture(texturas[0]) };
  }
  private pintarLamina(textura: WebGLTexture, paso: readonly [number, number], fuerza: number, suelo: CuadroGL | null): void {
    const { gl, lamina: { p, u } } = this;
    gl.useProgram(p); gl.bindVertexArray(null);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, textura); gl.uniform1i(u("uTex"), 0);
    gl.uniform2f(u("uPasoTex"), ...paso); gl.uniform1f(u("uFuerza"), fuerza); gl.uniform1f(u("uSuelo"), suelo ? 1 : 0);
    if (suelo) {
      gl.uniformMatrix4fv(u("uM"), false, suelo.matriz); gl.uniform3fv(u("uMitad"), suelo.mitad);
      gl.uniform1f(u("uMargen"), MARGEN_SOMBRA);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private pintarMallas(c: CuadroGL, mallas: readonly MallaGL[], cara: number): void {
    const { gl, malla: { u } } = this;
    gl.uniform1f(u("uCara"), cara);
    for (const m of mallas) {
      if (m.recurso.n === 0) continue;
      gl.uniform4fv(u("uColor"), m.color);
      gl.uniform3fv(u("uBajo"), (m.bajo ?? m.color).slice(0, 3)); gl.uniform3fv(u("uAlto"), (m.alto ?? m.color).slice(0, 3)); gl.uniform3fv(u("uMin"), m.min); gl.uniform3fv(u("uMax"), m.max);
      gl.uniform3fv(u("uEjes"), m.ejes); gl.uniform1f(u("uUv"), m.uv ? 1 : 0);
      gl.uniform1f(u("uMapa"), m.mapa ? 1 : 0); gl.uniform1f(u("uRaya"), m.raya ?? 0);
      gl.bindVertexArray(m.recurso.vao);
      gl.drawElements(gl.TRIANGLES, m.recurso.n, gl.UNSIGNED_INT, 0);
    }
  }
  private usarMallas(c: CuadroGL): void {
    const { gl, malla: { p, u } } = this;
    gl.useProgram(p);
    gl.uniformMatrix4fv(u("uM"), false, c.matriz);
    for (const [n, v] of [["uEscala", c.escala], ["uCentro", c.centro], ["uOjo", c.ojo], ["uLuz", c.luz],
      ["uRelleno", c.relleno], ["uPaso", c.paso], ["uMitad", c.mitad]] as const) gl.uniform3fv(u(n), v);
    gl.uniform1f(u("uTinta"), c.tinta); gl.uniform1f(u("uClaro"), c.claro ? 1 : 0); gl.uniform1f(u("uPelar"), 0);
    gl.uniform3fv(u("uRampa"), c.rampa.flatMap((t) => t.slice(0, 3)));
    gl.uniform1i(u("uPrevia"), 1);
  }

  private prepararCapas(ancho: number, alto: number): readonly Capa[] {
    if (this.capas && this.capas.ancho >= ancho && this.capas.alto >= alto) return this.capas.lista;
    this.soltarCapas();
    const { gl } = this, textura = (interno: number, formato: number, tipo: number): WebGLTexture => {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, interno, ancho, alto, 0, formato, tipo, null);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      return t;
    };
    const lista = Array.from({ length: CAPAS }, (): Capa => {
      const marco = gl.createFramebuffer()!, color = textura(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE);
      const hondo = textura(gl.DEPTH_COMPONENT32F, gl.DEPTH_COMPONENT, gl.FLOAT);
      gl.bindFramebuffer(gl.FRAMEBUFFER, marco);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, hondo, 0);
      return { marco, color, hondo };
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, null);
    this.capas = { ancho, alto, lista };
    return lista;
  }
  private soltarCapas(): void {
    const { gl } = this;
    for (const c of this.capas?.lista ?? []) { gl.deleteFramebuffer(c.marco); gl.deleteTexture(c.color); gl.deleteTexture(c.hondo); }
    this.capas = null;
  }

  /** Pela la escena capa a capa, de la más cercana a la más lejana, sin depender de cómo se crucen. */
  private pelar(c: CuadroGL, ancho: number, alto: number): readonly Capa[] {
    const { gl } = this, capas = this.prepararCapas(ancho, alto), { u } = this.malla;
    this.usarMallas(c);
    gl.disable(gl.BLEND);
    capas.forEach(({ marco }, i) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, marco);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform1f(u("uPelar"), i > 0 ? 1 : 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, i > 0 ? capas[i - 1].hondo : null); gl.activeTexture(gl.TEXTURE0);
      this.pintarMallas(c, c.superficies, 0);
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0);
    gl.enable(gl.BLEND);
    return capas;
  }
  private componerCapas(capas: readonly Capa[]): void {
    const { gl, capa: { p, u } } = this;
    gl.useProgram(p); gl.bindVertexArray(null);
    gl.uniform1i(u("uTex"), 0); gl.uniform1i(u("uHondo"), 1);
    for (const { color, hondo } of [...capas].reverse()) {
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, hondo);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, color);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);
  }
  private pintarLineas(c: CuadroGL, lineas: readonly LineaGL[]): void {
    const { gl, linea: { p, u } } = this;
    gl.useProgram(p);
    gl.uniformMatrix4fv(u("uM"), false, c.matriz);
    gl.uniform2f(u("uRes"), c.ancho * c.dpr, c.alto * c.dpr);
    for (const l of lineas) {
      if (l.recurso.n === 0) continue;
      gl.uniform4fv(u("uColor"), l.color); gl.uniform3fv(u("uMin"), l.min); gl.uniform3fv(u("uMax"), l.max);
      gl.uniform1f(u("uRadio"), l.radio * c.dpr); gl.uniform1f(u("uRelieve"), l.relieve ? 1 : 0);
      gl.uniform2f(u("uTrazo"), l.periodo ?? 0, l.lleno ?? 1);
      gl.bindVertexArray(l.recurso.vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, l.recurso.n);
    }
  }

  pintar(cuadro: CuadroGL, destino: CanvasRenderingContext2D): void {
    const enCapas = cuadro.superficies.length > 1;
    const c = { ...cuadro, dpr: cuadro.dpr * sobremuestreo(cuadro.dpr, enCapas) };
    const { gl, canvas } = this, w = Math.round(c.ancho * c.dpr), h = Math.round(c.alto * c.dpr);
    if (canvas.width < w) canvas.width = w;
    if (canvas.height < h) canvas.height = h;
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.depthMask(true); gl.colorMask(true, true, true, true);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    const capas = enCapas ? this.pelar(c, canvas.width, canvas.height) : [];
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.depthMask(false);
    if (c.sombra && c.ojo[2] > -c.mitad[2]) this.pintarLamina(c.sombra.textura, [0, 0], c.fuerzaSombra, c);
    this.pintarLineas(c, c.fondo);
    this.pintarLineas(c, c.suelo);
    gl.depthMask(true);
    this.usarMallas(c);
    this.pintarMallas(c, c.solidos, 0);
    // Lo que quede detrás de una superficie se pinta antes para que se transparente, y lo que
    // quede delante se repasa después, ya contra su profundidad.
    gl.depthMask(false);
    this.pintarLineas(c, c.lineas);
    gl.depthMask(true);
    if (enCapas) this.componerCapas(capas);
    else {
      this.usarMallas(c);
      // Primero las caras de espaldas y luego las de frente; en cada pasada solo se colorea lo más
      // cercano, así que el resultado no depende del orden de los triángulos.
      for (const cara of [-1, 1]) {
        gl.colorMask(false, false, false, false);
        this.pintarMallas(c, c.superficies, cara);
        gl.colorMask(true, true, true, true);
        this.pintarMallas(c, c.superficies, cara);
      }
    }
    gl.disable(gl.DEPTH_TEST);
    this.pintarLineas(c, c.lineas.flatMap((l) => l.asoma ? [{ ...l, color: [l.color[0], l.color[1], l.color[2], 0.4] as const, relieve: false }] : []));
    gl.enable(gl.DEPTH_TEST);
    this.pintarLineas(c, c.lineas);
    gl.bindVertexArray(null);
    destino.imageSmoothingQuality = "high";
    // Con Vulkan, `clearRect` no siempre borra un lienzo que recibe imágenes de WebGL: la figura lo reemplaza entero.
    destino.globalCompositeOperation = "copy";
    destino.drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, c.ancho, c.alto);
    destino.globalCompositeOperation = "source-over";
  }
}
