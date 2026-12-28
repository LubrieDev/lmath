import { exprALatex } from "../../CAS/api-legado";
import { COMPARADOR, grupoFinal, HAY_COMPARADOR, sentidoDe } from "../../engine/parsing/restriccionDominio";
import { partirComas } from "../../espacio/combinacion";
import type { NombreSolido } from "../../espacio/contratos";
import { leerTerna } from "../../espacio/lectura";
import { leerOrden, type Orden, type OrdenLeida } from "../../espacio/ordenes";
import { t } from "../../i18n";
import { noTras } from "../../algebra/patronAislado";

const FLECHA = /\\(?:to|rightarrow)(?![a-zA-Z])|->|→/;
const NOMBRE = /^\s*(\\vec\s*\{?\s*\w+\s*\}?|[a-zA-Z])\s*$/;
const LLAMADA = /^\s*([a-zA-Z]|\\rho)\s*(?:\\left)?\(([^()]*?)(?:\\right)?\)\s*$/;
const TERNA_AL_FINAL = /(?:\\left\s*)?\((?:[^()]|\([^()]*\))*\)\s*$/;
const FRACCION = /^\s*\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}\s*$/;
const GRIEGAS: Readonly<Record<string, string>> = { "θ": "\\theta ", "ρ": "\\rho ", "φ": "\\phi ", "ϕ": "\\phi " };

/** El CAS ordena las sumas por las potencias de `x`; con más variables ese orden no dice nada y se deja el escrito. */
function expresionLatex(expr: string): string {
  const letras = new Set(expr.match(noTras(/[a-zA-Z\\]/, /[xyzr](?![a-zA-Z])/g)) ?? []), sumandos: string[] = [""];
  if (letras.size < 2) return exprALatex(expr);
  let hondura = 0;
  for (const c of expr) {
    if ("({[".includes(c)) hondura++; else if (")}]".includes(c)) hondura--;
    const previo = sumandos[sumandos.length - 1].trim();
    if (hondura === 0 && (c === "+" || c === "-") && previo && !/[-+*/^]$|\\cdot$/.test(previo)) sumandos.push(c); else sumandos[sumandos.length - 1] += c;
  }
  if (sumandos.length < 2 || hondura !== 0) return exprALatex(expr);
  return sumandos.map((t, i) => { const [, signo, cuerpo] = /^\s*([+-]?)([\s\S]*)$/.exec(t)!; return `${signo === "-" || i > 0 ? signo : ""}${exprALatex(cuerpo)}`; }).join("");
}

function ladoLatex(lado: string): string {
  const terna = leerTerna(lado);
  if (terna) return `\\left(${terna.map((c) => expresionLatex(c)).join(",\\;")}\\right)`;
  const llamada = LLAMADA.exec(lado);
  if (llamada && /^(?:[\sa-z,]|\\theta|\\phi|\\rho)+$/.test(llamada[2])) return `${llamada[1]}\\left(${llamada[2].split(",").map((s) => s.trim()).join(",")}\\right)`;
  if (NOMBRE.test(lado)) return lado.trim();
  return combinacionLatex(lado) ?? expresionLatex(lado);
}

/** `A + t(1,0,2)`: un sumando por terna o por letra, tal como está escrito. */
function combinacionLatex(texto: string): string | null {
  const m = TERNA_AL_FINAL.exec(texto), terna = m && leerTerna(m[0]);
  if (!m || !terna) return null;
  const antes = texto.slice(0, m.index).trim(), fin = ladoLatex(m[0]), corte = /^(.*?)([+-])([^+()-]*)$/.exec(antes);
  if (!antes) return fin;
  if (!corte) return /[+()-]/.test(antes) ? null : `${expresionLatex(antes)}${fin}`;
  const [, previo, signo, k] = corte;
  return `${previo.trim() ? ladoLatex(previo) : ""}${signo}${k.trim() ? expresionLatex(k) : ""}${fin}`;
}

const cadenaLatex = (texto: string): string => texto.split(COMPARADOR).map((s, i) =>
  i % 2 === 0 ? ladoLatex(s) : { le: s.trim() === "<" ? "<" : "\\le ", ge: s.trim() === ">" ? ">" : "\\ge " }[sentidoDe(s)]).join("");

const SOLIDOS: Partial<Record<Orden, readonly [NombreSolido, string]>> = {
  sphere: ["esfera", "\\odot"], cylinder: ["cilindro", "\\bigcirc"], cone: ["cono", "\\triangle"], frustum: ["tronco", "\\triangle"], prism: ["prisma", "\\square"], pyramid: ["piramide", "\\triangle"],
  box: ["caja", "\\square"], tetrahedron: ["tetraedro", "\\triangle"], cube: ["cubo", "\\square"], octahedron: ["octaedro", "\\Diamond"], dodecahedron: ["dodecaedro", "\\Diamond"], icosahedron: ["icosaedro", "\\Diamond"],
};
const SOBRE: Partial<Record<Orden, string>> = { line: "\\overleftrightarrow", segment: "\\overline", ray: "\\overrightarrow" };

function ordenLatex({ orden, antes, datos, sueltos }: OrdenLeida): string {
  const args = sueltos.length ? sueltos : antes, sobre = SOBRE[orden], figura = SOLIDOS[orden];
  const nombre = sueltos.length && antes.length && !figura ? `${ladoLatex(antes[0])}:\\ ` : "", lista = (l: readonly string[]): string => l.map(puntosLatex).join(",\\;");
  if (sobre) return `${nombre}${args.length === 1 ? `${sobre}{${args[0].replace(/\s+/g, "")}}` : args.every((a) => /^[A-Z]\w*'*$/.test(a)) ? `${sobre}{${args.join("")}}` : lista(args)}`;
  const tras = [...sueltos.map(puntosLatex), ...[...datos].map(([k, v]) => `${k}=${expresionLatex(v)}`)].join(",\\;");
  if (!figura) return `${nombre}\\text{${t().espacio.cuadricas.plano}}\\ ${lista(args)}`;
  return `\\text{${t().espacio.solidos[figura[0]]}}${antes.length ? `\\ ${lista(antes)}` : ""}${tras ? `${antes.length ? ":" : ""}\\; ${tras}` : ""}`;
}
const puntosLatex = (s: string): string => /^[A-Z\s\d_{}']+$/.test(s) ? s.replace(/\s+/g, "") : ladoLatex(s);

const CALCULO = /^\s*(integral|revolve|gradient|constraint|frame)(?=[\s:(\\])\s*:?\s*(.+)$/, FUNCION_ESCRITA = /^\s*(?:[xy]|[a-zA-Z]\s*\(\s*[xy]\s*\))\s*=/;
/** `integral`, `revolve`, `gradient`, `constraint` y `frame` con la notación de siempre; `null` si la línea es otra cosa. */
function calculoLatex(expr: string, condiciones: readonly string[]): string | null {
  const [, orden, texto] = CALCULO.exec(expr) ?? [];
  if (!orden) return null;
  if (orden === "integral") {
    const triple = condiciones.some((c) => /\\rho|\\phi/.test(c) || noTras(/[a-zA-Z\\]/, /z(?![a-zA-Z])/).test(c)), f = expresionLatex(texto), suma = /[+-]/.test(f.replace(/\{[^{}]*\}|\([^()]*\)/g, ""));
    return `${triple ? "\\iiint_{E}" : "\\iint_{D}"} ${f.trim() === "1" ? "" : suma ? `\\left(${f}\\right)` : f}\\,d${triple ? "V" : "A"}`;
  }
  if (orden === "revolve") {
    const [funciones, eje] = texto.split(":"), libre = noTras(/[a-zA-Z\\]/, /y(?![a-zA-Z])/).test(funciones.replace(FUNCION_ESCRITA, "")) ? "x" : "y";
    return `${partirComas(funciones).map((f) => FUNCION_ESCRITA.test(f) ? cadenaDeIguales(f) : `${libre}=${expresionLatex(f)}`).join(",\\;")},\\quad \\text{${t().espacio.nombres.eje}:}\\ ${eje ? cadenaDeIguales(eje) : libre === "y" ? "x" : "y"}`;
  }
  if (orden === "gradient") {
    const partes = partirComas(texto), direccion = partes.length === 3 ? leerPar(partes[2]) : null;
    return `\\nabla f\\left(${partes.slice(0, 2).map((p) => expresionLatex(p)).join(",\\;")}\\right)${direccion ? `,\\quad \\vec{v}=\\left(${direccion.map((p) => expresionLatex(p)).join(",\\;")}\\right)` : ""}`;
  }
  return orden === "frame" ? `t=${expresionLatex(texto)}` : cadenaDeIguales(texto);
}
const cadenaDeIguales = (s: string): string => s.split("=").map((l) => expresionLatex(l)).join("=");
const leerPar = (s: string): string[] | null => { const m = /^\s*(?:\\left\s*)?\((.*?)(?:\\right\s*)?\)\s*$/.exec(s), p = m && partirComas(m[1]); return p?.length === 2 ? p : null; };

/** Una línea de `_graph3d` tal como se escribió. */
export function lineaEspacioALatex(linea: string): string {
  let expr = linea.trim().replace(/[θρφϕ]/g, (c) => GRIEGAS[c]);
  const condiciones: string[] = [];
  for (let g = grupoFinal(expr); g && HAY_COMPARADOR.test(g.interior); g = grupoFinal(expr)) { condiciones.unshift(cadenaLatex(g.interior)); expr = g.antes.trim(); }
  return [calculoLatex(expr, condiciones) ?? cuerpoLatex(expr), ...condiciones].join(",\\quad ");
}
function cuerpoLatex(expr: string): string {
  const orden = leerOrden(expr);
  if (orden) return ordenLatex(orden);
  if (HAY_COMPARADOR.test(expr) && !FLECHA.test(expr)) return cadenaLatex(expr);
  const partes = partirComas(expr);
  if (partes.length > 1 && partes.every((p) => p.includes("="))) return partes.map(cuerpoLatex).join(",\\;");
  const lados = expr.split("=").map((lado, _, todos) => {
    const f = todos.length > 2 ? FRACCION.exec(lado) : null;
    return f ? `\\frac{${ladoLatex(f[1])}}{${ladoLatex(f[2])}}` : lado.split(FLECHA).map(ladoLatex).join(" \\to ");
  });
  if (lados.length > 1) return lados.join("=");
  if (leerTerna(expr) || combinacionLatex(expr) || FLECHA.test(expr)) return lados[0];
  return noTras(/[a-zA-Z\\]/, /z(?![a-zA-Z])/).test(expr) ? `${lados[0]}=0` : `z=${lados[0]}`;
}

const esCampo = (expr: string): boolean => { const letras = expr.match(noTras(/[a-zA-Z\\]/, /[a-z](?![a-zA-Z])/g)) ?? []; return letras.length > 0 && letras.every((l) => "xyz".includes(l)); };
/** Lo que cabe en el botón que elige la fórmula: su nombre, su figura o su lado izquierdo. */
export function glifoEspacio(linea: string): string {
  let expr = linea.trim().replace(/[θρφϕ]/g, (c) => GRIEGAS[c]);
  for (let g = grupoFinal(expr); g && HAY_COMPARADOR.test(g.interior); g = grupoFinal(expr)) expr = g.antes.trim();
  const calculo = CALCULO.exec(expr)?.[1];
  if (calculo) return { integral: "\\int", revolve: "\\circlearrowleft", gradient: "\\nabla f", constraint: "\\lambda", frame: "\\vec{T}" }[calculo]!;
  const orden = leerOrden(expr);
  if (orden) {
    const figura = SOLIDOS[orden.orden], args = orden.sueltos.length ? orden.sueltos : orden.antes;
    return figura ? figura[1] : orden.sueltos.length && orden.antes.length ? ladoLatex(orden.antes[0]) : SOBRE[orden.orden] && args.length ? `${SOBRE[orden.orden]}{${args[0].startsWith("(") ? "\\ell" : args[0].replace(/\s+/g, "")}}` : "\\pi";
  }
  if (HAY_COMPARADOR.test(expr) && !FLECHA.test(expr)) return "\\le";
  const lados = expr.split("=");
  if (lados.length > 2) return "\\ell";
  if (lados.length !== 2) return leerTerna(expr) ? esCampo(expr) ? "\\vec{F}" : "\\vec{r}" : combinacionLatex(expr) ? "\\vec{r}" : "z";
  if (leerTerna(lados[0])) return "\\ell";
  const nombre = lados.find((lado) => NOMBRE.test(lado) || LLAMADA.test(lado) || /^\s*\\(?:theta|rho|phi)\s*$/.test(lado));
  return nombre ? ladoLatex(nombre) : "F";
}
