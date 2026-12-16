import { describe, test, assert, igual, aprox } from "../runner";
import { generarMarcasPi, generarMarcasPiCuadradas } from "../../src/engine/rendering/overlay/graduacionPi";
import { Overlay, generarMarcasAmbos } from "../../src/engine/rendering/overlay/Overlay";
import { crearViewport } from "../../src/engine/scene/viewport-utils";
import { crearMotor, crearMotorSistema } from "../../src/engine/app/composicion";
import { dibujarVectores } from "../../src/vector/renderVector";

function lienzo() {
  const textos: { texto: string; x: number; y: number; eje: string }[] = [];
  const ctx = new Proxy({
    measureText: (s: string) => ({ width: s.length * 7 }),
    fillText: (texto: string, x: number, y: number) => {
      textos.push({ texto, x, y, eje: ctx.textAlign === "center" ? "x" : "y" });
    },
  } as unknown as CanvasRenderingContext2D, {
    get: (obj, clave) => Reflect.get(obj, clave) ?? (() => {}),
  });
  return { ctx, textos };
}

describe("Ejes · Ambos adapta la graduación al zoom", () => {
  const vista = (paso: number, cx = 0, cy = 0) => crearViewport(
    [cx-10*paso,cx+10*paso], [cy-10*paso,cy+10*paso],1300,1300,1);
  test("elige 3 cerca de 3 y π cerca de π, sin confundir sus coordenadas", () => {
    for (const [ideal,unidad,paso] of [[3,'numbers',3],[Math.PI,'pi',Math.PI]] as const) {
      const vp=vista(ideal), marcas=generarMarcasAmbos(vp);
      igual(marcas.unidad,unidad); igual(marcas.paso,paso);
      const marca=marcas.x.find(m=>m.etiqueta===(unidad==='pi'?'π':'3'));
      assert(!!marca,'marca principal'); igual(marca!.valor,paso);
      const c=lienzo(); new Overlay(c.ctx,{unidadEjes:'both'}).dibujar(vp);
      for (const eje of ['x','y']) {
        const textos=c.textos.filter(t=>t.eje===eje);
        assert(textos.length>0,eje);
        assert(textos.every(t=>t.texto.includes('π')===(unidad==='pi')),eje);
      }
    }
  });
  test("compara la cercanía y resuelve el empate a favor de números", () => {
    igual(generarMarcasAmbos(vista(3.03)).unidad,'numbers');
    igual(generarMarcasAmbos(vista(3.12)).unidad,'pi');
    igual(generarMarcasAmbos(vista((3+Math.PI)/2)).unidad,'numbers');
  });
  test("panear mantiene la familia y regresar al zoom recupera las mismas marcas", () => {
    for (const paso of [3,Math.PI]) {
      const vp=vista(paso), original=JSON.stringify(vp), a=generarMarcasAmbos(vp);
      const b=generarMarcasAmbos(vista(paso,0.2*paso,-0.3*paso));
      igual(a.unidad,b.unidad); igual(a.paso,b.paso);
      for(const m of a.x.filter(m=>m.valor>=vp.domX[0]+paso && m.valor<=vp.domX[1]-paso))
        igual(b.x.find(n=>n.etiqueta===m.etiqueta)?.valor,m.valor);
      generarMarcasAmbos(vista(paso/5));
      igual(JSON.stringify(generarMarcasAmbos(vp)),JSON.stringify(a));
      igual(JSON.stringify(vp),original,'no altera la cámara');
    }
  });
  test("los cuadros miden 1:1 en ambos modos, tamaños de pantalla y densidades", () => {
    const modos=new Set<string>();
    for(const [w,h] of [[800,400],[320,600],[1800,200]]) for(const paso of [0.001,3,Math.PI,1000]) for(const dpr of [1,2,3]) {
      const sx=paso*w/130, sy=paso*h/130;
      const vp=crearViewport([-sx,sx],[-sy,sy],w,h,dpr), m=generarMarcasAmbos(vp);
      modos.add(m.unidad);
      assert(m.x.length>1 && m.y.length>1,'marcas en ambos ejes');
      const dx=m.x[1].valor-m.x[0].valor,dy=m.y[1].valor-m.y[0].valor;
      aprox(dx/dy,1,1e-10,'mismo paso');
      aprox((dx*w/(2*sx))/(dy*h/(2*sy)),1,1e-10,'misma escala visual');
    }
    igual(modos.size,2,'ambas familias cubiertas');
  });
  test("zoom extremo y centros grandes conservan marcas finitas, distintas y acotadas", () => {
    for(const [min,max] of [[-1e-12,1e-12],[-1e8,1e8],[1e17-128,1e17+128]]) {
      const m=generarMarcasAmbos(crearViewport([min,max],[min,max],650,650,1));
      for(const marcas of [m.x,m.y]) {
        assert(marcas.length>0 && marcas.length<=514,'cantidad acotada');
        igual(new Set(marcas.map(n=>n.etiqueta)).size,marcas.length,'etiquetas distintas');
        marcas.forEach((n,i)=>{
          assert(Number.isFinite(n.valor) && n.valor>=min && n.valor<=max,'posición real');
          assert(i===0 || n.valor>marcas[i-1].valor,'sin duplicados');
          assert(n.valor===0 || n.etiqueta!=='0','sin redondear a cero');
        });
      }
    }
    for(const limites of [[0,0],[2,1],[NaN,1],[-Infinity,Infinity]])
      igual(generarMarcasAmbos(crearViewport(limites as [number,number],[-1,1],600,400,1)).x.length,0);
  });
  test("Ambos llega a las escenas y al plano vectorial", () => {
    for(const paso of [3,Math.PI]) {
      const vp=vista(paso);
      for(const crear of [crearMotor,crearMotorSistema]) {
        const c=lienzo(), escena=crear(c.ctx,'y=x',{unidadEjes:'both'});
        escena.actualizar(vp,'final'); escena.pintar(vp,null);
        assert(c.textos.some(t=>t.texto===(paso===3?'3':'π')),'marcas de escena');
        aprox(escena.yEnCurva(0.25)!,0.25,1e-12,'función intacta');
      }
      const c=lienzo(); dibujarVectores(c.ctx,vp,{flechas:[],marcas:[]},{unidadEjes:'both'});
      assert(c.textos.some(t=>t.texto===(paso===3?'3':'π')),'marcas vectoriales');
    }
  });
});

describe("Ejes · múltiplos de π", () => {
  test("las etiquetas representan la posición real, incluidas fracciones reducidas y signos", () => {
    const marcas = generarMarcasPi(-2 * Math.PI, 2 * Math.PI, 8);
    igual(marcas.map((m) => m.etiqueta).join(","), "−2π,−3π/2,−π,−π/2,0,π/2,π,3π/2,2π");
    marcas.forEach((m, i) => aprox(m.valor, (i - 4) * Math.PI / 2, 1e-14));
    const tercios = generarMarcasPi(-Math.PI, Math.PI, 6);
    igual(tercios[4].etiqueta, "π/3");
    const cuartos = generarMarcasPi(0, Math.PI, 4);
    igual(cuartos[3].etiqueta, "3π/4");
  });

  test("los ceros y extremos de sin(x) caen sobre marcas exactas del modo π", () => {
    const marcas = generarMarcasPi(-2 * Math.PI, 2 * Math.PI, 8);
    for (let i = 0; i < marcas.length; i++) {
      aprox(Math.sin(marcas[i].valor), [0, 1, 0, -1, 0, 1, 0, -1, 0][i], 1e-14);
    }
  });

  test("el paneo conserva las coordenadas de las marcas compartidas", () => {
    const inicial = generarMarcasPi(-2 * Math.PI, 2 * Math.PI, 8);
    const movida = generarMarcasPi(-1.75 * Math.PI, 2.25 * Math.PI, 8);
    for (const m of inicial.filter((m) => m.valor >= -1.75 * Math.PI)) {
      const otra = movida.find((n) => n.etiqueta === m.etiqueta);
      assert(!!otra, `se perdió ${m.etiqueta}`);
      igual(otra!.valor, m.valor, m.etiqueta);
    }
  });

  test("zoom amplio, pequeño y centros grandes producen listas finitas y ordenadas", () => {
    for (const [min, max] of [[-1e-12, 1e-12], [-1e8, 1e8], [1e17 - 128, 1e17 + 128], [-8, 8]]) {
      const marcas = generarMarcasPi(min, max);
      assert(marcas.length > 0 && marcas.length <= 12, `${min},${max}: cantidad ${marcas.length}`);
      assert(new Set(marcas.map((m) => m.etiqueta)).size === marcas.length, "etiquetas duplicadas");
      marcas.forEach((m, i) => {
        assert(Number.isFinite(m.valor) && m.valor >= min && m.valor <= max, "marca fuera de vista");
        if (i > 0) assert(m.valor > marcas[i - 1].valor, "marca repetida");
        assert(m.valor === 0 || m.etiqueta !== "0", "se redondeó una marca no nula a cero");
      });
    }
  });

  test("rangos inválidos no producen marcas y el presupuesto tiene un límite fijo", () => {
    for (const [min, max] of [[0, 0], [2, 1], [NaN, 1], [-Infinity, Infinity], [-1e308, 1e308]]) {
      igual(generarMarcasPi(min, max).length, 0);
    }
    igual(generarMarcasPi(-1, 1, 0).length, 0);
    igual(generarMarcasPi(-1, 1, Infinity).length, 0);
    assert(generarMarcasPi(-100, 100, 1e9).length <= 514, "cap global");
  });

  test("la configuración por defecto conserva exactamente las etiquetas numéricas", () => {
    const a = lienzo(), b = lienzo();
    const vp = crearViewport([-8, 8], [-4, 4], 800, 400, 1);
    new Overlay(a.ctx).dibujar(vp);
    new Overlay(b.ctx, { unidadEjes: "numbers" }).dibujar(vp);
    igual(JSON.stringify(a.textos), JSON.stringify(b.textos));
    assert(a.textos.length > 0 && a.textos.every((t) => !t.texto.includes("π")), "modo numérico");
  });

  test("un solo ajuste cambia los dos ejes sin modificar el viewport desde el overlay", () => {
    const vp = crearViewport([-4 * Math.PI, 4 * Math.PI], [-2 * Math.PI, 2 * Math.PI], 800, 400, 1);
    const antes = JSON.stringify(vp);
    for (const unidadEjes of ["numbers", "pi"] as const) {
      const c = lienzo();
      new Overlay(c.ctx, { unidadEjes }).dibujar(vp);
      for (const eje of ["x", "y"]) {
        const etiquetas = c.textos.filter((t) => t.eje === eje);
        assert(etiquetas.length > 0, `sin etiquetas en ${eje}`);
        assert(etiquetas.every((t) => t.texto.includes("π") === (unidadEjes === "pi")), `unidad de ${eje}`);
      }
      igual(JSON.stringify(vp), antes);
    }
  });

  test("la rejilla comparte paso y mide 1:1 en vistas anchas, estrechas, desplazadas y con zoom", () => {
    for (const [w, h] of [[556, 327], [800, 400], [320, 600], [1800, 200]]) {
      for (const semiY of [0.001, 7, 1000]) {
        for (const dpr of [1, 2, 3]) {
          const cx = semiY * 2.3, cy = -semiY * 1.1;
          const sx = semiY * w / h;
          const vp = crearViewport([cx - sx, cx + sx], [cy - semiY, cy + semiY], w, h, dpr);
          const marcas = generarMarcasPiCuadradas(vp);
          assert(marcas.x.length > 1 && marcas.y.length > 1, "marcas en ambos ejes");
          const dx = marcas.x[1].valor - marcas.x[0].valor;
          const dy = marcas.y[1].valor - marcas.y[0].valor;
          aprox(dx / dy, 1, 1e-10, "mismo paso de mundo");
          const anchoCelda = dx * w / (2 * sx);
          const altoCelda = dy * h / (2 * semiY);
          aprox(anchoCelda / altoCelda, 1, 1e-10, "cuadro 1:1 en píxeles");
        }
      }
    }
  });

  test("los rótulos X de π caben y no se solapan al desplazar mucho la vista", () => {
    const c = lienzo();
    const vp = crearViewport([1e9, 1e9 + 200], [-5, 5], 600, 200, 1);
    new Overlay(c.ctx, { unidadEjes: "pi" }).dibujar(vp);
    let fin = 0;
    const etiquetas = c.textos.filter((t) => t.eje === "x");
    assert(etiquetas.length > 0, "rótulos visibles");
    for (const t of etiquetas) {
      const mitad = t.texto.length * 7 / 2;
      assert(t.x - mitad >= fin && t.x + mitad <= vp.anchoPx, "solape o recorte");
      fin = t.x + mitad;
    }
  });

  test("las escenas graph y system reciben la preferencia sin cambiar el valor de la función", () => {
    const vp = crearViewport([-2 * Math.PI, 2 * Math.PI], [-2, 2], 800, 400, 1);
    for (const crear of [crearMotor, crearMotorSistema]) {
      const c = lienzo();
      const escena = crear(c.ctx, "y=sin(x)", { unidadEjes: "pi" });
      escena.actualizar(vp, "final");
      escena.pintar(vp, null);
      assert(c.textos.some((t) => t.eje === "x" && t.texto === "π"), "unidad llega a la escena");
      aprox(escena.yEnCurva(0.25)!, Math.sin(0.25), 1e-12, "valor sin convertir");
    }
  });

  test("el plano vectorial recibe las mismas unidades de ejes", () => {
    const c = lienzo();
    const vp = crearViewport([-2 * Math.PI, 2 * Math.PI], [-2, 2], 800, 400, 1);
    dibujarVectores(c.ctx, vp, { flechas: [], marcas: [] }, { unidadEjes: "pi" });
    assert(c.textos.some((t) => t.texto === "π"), "unidad llega al plano vectorial");
  });
});
