import { describe, test, assert, igual, aprox } from "../runner";
import { parsearBloqueVector, dibujoDeBloque } from "../../src/vector/bloqueVector";
import { entradaALatex, rotuloALatex } from "../../src/vector/latexVector";
import { analizarDibujo } from "../../src/vector/analisisVector";
import { racionales } from "../../src/CAS/api";
const opciones = { reloj: () => 0 };
const bloque = (s: string) => parsearBloqueVector(s, opciones);

describe("Vector V1: operaciones escritas entre vectores declarados", () => {
  for (const [operation, x, y] of [["u+v",4,6], ["u-v",-2,-2], ["3u-2v",-3,-2],
    ["-v",-3,-4], ["2(u-v)",-4,-4], ["u/2",0.5,1], ["u-u",0,0]] as const)
    test("componentes y flecha: " + operation, () => {
      const b = bloque(`u=(1,2)\nv=(3,4)\nw=${operation}`), e = b.entradas[2];
      assert(e.tipo === "operacion", "la operación declarada se resuelve");
      if(e.tipo !== "operacion") return;
      igual(e.nombre, "w"); igual(e.par.valor?.[0], x); igual(e.par.valor?.[1], y);
      const d = dibujoDeBloque(b), f = d.flechas[2];
      igual(f.rol,2); igual(f.etiqueta,"w"); igual(f.desde.join(),"0,0"); igual(f.hasta.join(),[x,y].join());
      assert(!!f.componentesExactas, "procedencia racional conservada");
      igual(rotuloALatex(e), String.raw`\vec{w}`);
    });
  test("operación sin nombre: tarjeta, rótulo y resultado escritos", () => {
    const b=bloque("u=(1,2)\nv=(3,4)\nu+v"), e=b.entradas[2];
    assert(e.tipo === "operacion", "consulta resuelta");
    igual(entradaALatex(e).replace(/\s/g,""), String.raw`\vec{u}+\vec{v}=\left(4,\6\right)`);
    igual(rotuloALatex(e)?.replace(/\s/g,""), String.raw`\vec{u}+\vec{v}`);
    igual(dibujoDeBloque(b).flechas.length,3);
  });
  test("fracciones, decimales largos y cancelación anterior a binary64", () => {
    const b=bloque("u=(9007199254740993,0.12345678901234567890123456789)\nv=(-9007199254740992,0)\nw=u+v");
    const e=b.entradas[2];assert(e.tipo === "operacion","resultado exacto");if(e.tipo!=="operacion")return;
    igual(e.par.x,"1"); igual(e.par.y,"12345678901234567890123456789/100000000000000000000000000000");
    igual(dibujoDeBloque(b).flechas[2].componentesExactas?.[0].n,1n);
    assert(entradaALatex(e).includes("12345678901234567890123456789"), "LaTeX no redondea el racional");
  });
  test("referencias adelantadas y combinaciones dependientes", () => {
    const b=bloque("w=2z-u\nz=u+v\nv=(3,4)\nu=(1,2)");
    igual(dibujoDeBloque(b).flechas[0].hasta.join(),"7,10");
    igual(dibujoDeBloque(b).flechas[1].hasta.join(),"4,6");
  });
  test("subíndices, primas y flechas explícitas", () => {
    const b=bloque(String.raw`v_1=(1,2)
u'=(3,4)
\vec{W}=2\vec{v_1}-u'`);
    const e=b.entradas[2];assert(e.tipo==="operacion","nombres del contrato existente");
    if(e.tipo!=="operacion")return;
    igual(e.par.valor?.join(),"-1,0");
    assert(entradaALatex(e).includes(String.raw`\vec{v_1}`),"decoración de la referencia");
    assert(!entradaALatex(e).includes(String.raw`\cdot`),"producto convencional implícito");
  });
  test("el exponente científico no se confunde con el vector llamado e", () => {
    const b=bloque("e=(2,3)\nu=(1000,2000)\nw=1e-3*u");
    const e=b.entradas[2];assert(e.tipo==="operacion","literal científico exacto");
    if(e.tipo==="operacion")igual(e.par.valor?.join(),"1,2");
  });
  test("un nombre de varias letras es una referencia completa", () => {
    const b=bloque("uv=(2,3)\nw=2uv");
    const e=b.entradas[1];assert(e.tipo==="operacion","uv no es u*v");
    if(e.tipo==="operacion")igual(e.par.valor?.join(),"4,6");
  });
  for(const source of ["u=v\nv=u", "u=u+v\nv=(1,2)", "u=(1,2)\nu=(3,4)\nw=u+u",
    "u=(1,2)\nw=u+z", "A=(1,2)\nw=A+A", "F(x,y)=(-y,x)\nw=F+F",
    "u=(1,2)\nw=u*u", "u=(1,2)\nw=u/u", "u=(1,2)\nw=u^0", "u=(1,2)\nw=u+1"])
    test("no inventa un resultado: " + source.replace(/\n/g,";"), () => {
      const b=bloque(source);
      const indice=source==="u=u+v\nv=(1,2)"?0:b.entradas.length-1;
      igual(b.entradas[indice]?.tipo,"libre");
      assert(!!b.incidencias?.length,"rechazo inspeccionable sin mensajes añadidos a la interfaz");
    });
  test("cero por componentes indefinidas no se convierte en vector nulo", () => {
    const b=bloque("u=(1/0,sqrt(-1))\nw=0*u"),d=dibujoDeBloque(b);
    igual(d.flechas.length,0);
    assert(b.entradas[1].tipo==="libre"||b.entradas[1].tipo==="operacion"&&!b.entradas[1].par.valor,"sin coordenadas inventadas");
  });
  test("componentes irracionales conservan expresión y procedencia", () => {
    const b=bloque("u=(sqrt(2),pi)\nw=2u"),d=dibujoDeBloque(b);
    const e=b.entradas[1];assert(e.tipo==="operacion","radical admitido");if(e.tipo!=="operacion")return;
    aprox(e.par.valor?.[0]??NaN,2*Math.SQRT2,1e-12);
    assert(entradaALatex(e).includes(String.raw`\sqrt`),"radical mostrado");
    assert(!d.flechas[1].componentesExactas&&!!d.flechas[1].procedenciaAproximada,"sin reconstrucción racional desde double");
  });
  test("componentes simbólicas se conservan sin flecha ficticia", () => {
    const b=bloque("u=(a,b)\nv=(1,2)\nw=u+v"),e=b.entradas[2];
    assert(e.tipo==="operacion"&&e.par.valor===null,"resultado simbólico");
    igual(dibujoDeBloque(b).flechas.length,1);
  });
  test("la constante phi ya reconocida por el CAS tiene proyección nativa", () => {
    const b=bloque("u=(phi,1)\nw=2u"),e=b.entradas[1];
    assert(e.tipo==="operacion"&&!!e.par.valor,"constante propia proyectable");
    if(e.tipo==="operacion")aprox(e.par.valor?.[0]??NaN,1+Math.sqrt(5),1e-12);
  });
  test("signos anidados se muestran como escalares, no como restas inventadas", () => {
    const b=bloque("u=(1,2)\nw=2(-u)"),e=b.entradas[1];
    assert(e.tipo==="operacion","escala anidada");
    assert(entradaALatex(e).includes(String.raw`-2\vec{u}`),"2(-u) = -2u en la fórmula");
  });
  test("un comando desconocido no captura los símbolos internos de referencias", () => {
    const b=bloque(String.raw`u=(1,2)
w=\LMATHVECTORREFA+u`);
    igual(b.entradas[1].tipo,"libre","sin suplantación de referencias");
  });
  test("la proyección racional conserva subnormales y evita un cero por subdesbordamiento", () => {
    const a=bloque("u=(1e-320,0)\nw=2u").entradas[1];
    assert(a.tipo==="operacion"&&!!a.par.valor&&a.par.valor[0]>0,"subnormal representable");
    const b=bloque("u=(1e-400,0)\nw=2u").entradas[1];
    assert(b.tipo==="operacion"&&b.par.valor===null,"no se dibuja un vector nulo ficticio");
  });
  test("un cero numérico no demuestra la anulación de una componente irracional", () => {
    const b=bloque("u=(exp(-1000),0)\nw=2u"),e=b.entradas[1];
    assert(e.tipo==="libre"||e.tipo==="operacion"&&e.par.valor===null,"subdesborde no convertido en igualdad exacta");
    const c=bloque("u=(sqrt(2),pi)\nw=u-u"),f=c.entradas[1];
    assert(f.tipo==="operacion"&&f.par.valor?.join()==="0,0","anulación demostrada por el CAS existente");
  });
  test("la nueva ruta conserva el análisis del vector nulo y de las medidas", () => {
    const b=bloque("u=(3,4)\nw=u-u"),a=analizarDibujo(dibujoDeBloque(b));
    const f=a?.vectores.find(f=>f.rol===1);assert(!!f,"resultado analizado");
    igual(f!.modulo.exacto,"0"); igual(f!.direccion,null); igual(f!.unitario,null);
  });
  test("corpus reproducible de combinaciones: referencia racional por productos cruzados", () => {
    let seed=20261021;
    const next=()=>seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    for(let i=0;i<64;i++){
      const a=BigInt(next()%101)-50n,b=BigInt(next()%19+1),c=BigInt(next()%101)-50n,d=BigInt(next()%17+1);
      const p=BigInt(next()%31)-15n,q=BigInt(next()%13+1),r=BigInt(next()%31)-15n,s=BigInt(next()%11+1);
      const source=`u=(${a}/${b},${c}/${d})\nv=(${c}/${d},${a}/${b})\nw=(${p}/${q})u+(${r}/${s})v`;
      const f=dibujoDeBloque(bloque(source)).flechas[2];assert(!!f?.componentesExactas,source);
      const [x,y]=f.componentesExactas!;
      igual(x.n*(q*b*s*d),(p*a*s*d+r*c*q*b)*x.d,"x exacta");
      igual(y.n*(q*d*s*b),(p*c*s*b+r*a*q*d)*y.d,"y exacta");
      assert(racionales.aNumero(x)===f.hasta[0],"proyección de la exactitud");
    }
  });
  test("presupuesto, cancelación y ciclos no eliminan las declaraciones independientes", () => {
    for(const opt of [{presupuesto:{operaciones:0}}, {cancelado:()=>true}]) {
      const b=parsearBloqueVector("u=(1,2)\nw=u+u",opt);
      igual(b.entradas[0].tipo,"declaracion"); igual(b.entradas[1].tipo,"libre");
      assert(!!b.incidencias?.length,"estado acotado registrado");
    }
    const b=bloque(Array.from({length:150},(_,i)=>`w${i}=w${i+1}`).join("\n")+"\nu=(1,2)");
    assert(!!b.incidencias?.length,"límite estructural");
    igual(b.entradas[b.entradas.length-1]?.tipo,"declaracion");
  });
});
