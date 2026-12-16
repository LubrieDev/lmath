import { describe, test, assert, igual } from "../runner";
import { RecursosExactos, FalloProveedor } from "../../src/CAS/transformar/exactos/recursos";
import { factorizarRacional, verificarFactorizacionRacional, MotorTrabajosSimbolicos, racionales,
  leerEntradaSimbolica, reducirHermiteRacional, verificarReduccionHermiteRacional } from "../../src/CAS/api";
const reloj = () => 0;
function agotado(f: () => void): void { let e: unknown; try { f(); } catch (x) { e = x; } assert(e instanceof FalloProveedor && e.estado === "presupuesto", "agotamiento explícito"); }
describe("Recursos exactos: sesión de cálculo y comprobación", () => {
  test("alterar constantes compartidas de un certificado no contamina la aritmética posterior",()=>{
    const e=leerEntradaSimbolica("x^2","matematico")!.expresion,h=reducirHermiteRacional(e,"x",{reloj});
    assert(h.estado==="calculado","certificado Hermite");if(h.estado!=="calculado")return;
    for(const q of [racionales.CERO,racionales.UNO,h.valor.polinomio[0],h.valor.racional.denominador[0]]){
      try{(q as {n:bigint}).n=99n;}catch(error){assert(error instanceof TypeError,"rechazo de mutación de identidad compartida");}
    }
    igual(racionales.suma(racionales.CERO,racionales.UNO).n,1n);
    const fresco=reducirHermiteRacional(e,"x",{reloj});assert(fresco.estado==="calculado","aritmética posterior disponible");
    if(fresco.estado==="calculado")assert(verificarReduccionHermiteRacional(e,"x",fresco.valor,{reloj}),"identidad matemática posterior conservada");
  });
  test("los proveedores hijos no reinician operaciones ni reservas", () => {
    const a = new RecursosExactos({ reloj, presupuesto: { operaciones: 10, celdas: 4 } });
    a.paso(4); a.reservar(2);
    const b = new RecursosExactos({ recursos: a }); b.paso(3); b.reservar(2);
    igual(a.estadisticas.operaciones, 9); igual(b.estadisticas.celdas, 4);
    agotado(() => b.reservar(1)); agotado(() => a.paso(0));
  });
  test("pedir más bits u operaciones no amplía la sesión padre", () => {
    const a = new RecursosExactos({ reloj, presupuesto: { bits: 8, operaciones: 5 } });
    const b = new RecursosExactos({ recursos: a, presupuesto: { bits: 32, operaciones: 100 } });
    igual(b.p.bits, 8); igual(b.p.operaciones, 5); agotado(() => b.multiplicarEnteros(128n, 128n));
  });
  test("el tiempo comienza en el padre y el reloj no se sustituye", () => {
    let t = 0; const clock = () => t;
    const a = new RecursosExactos({ reloj: clock, presupuesto: { milisegundos: 100 } }); t = 90;
    const b = new RecursosExactos({ recursos: a }); t = 101; agotado(() => b.paso());
    let fallo = false; try { new RecursosExactos({ recursos: a, reloj }); } catch { fallo = true; } assert(fallo, "reloj ajeno rechazado");
  });
  test("una cancelación alcanza también los nietos", () => {
    let cancelar = false; const a = new RecursosExactos({ reloj, cancelado: () => cancelar });
    const b = new RecursosExactos({ recursos: a }), c = new RecursosExactos({ recursos: b }); cancelar = true;
    let e: unknown; try { c.paso(); } catch (x) { e = x; } assert(e instanceof FalloProveedor && e.estado === "cancelado", "cancelación heredada");
  });
  test("el reloj es monótono entre todas las ramas y su fallo permanece en la sesión", () => {
    for (const retroceso of [15, NaN, Infinity]) {
      let tiempo = 10, lecturas = 0;
      const padre = new RecursosExactos({ reloj: () => { lecturas++; return tiempo; } });
      const hijo = new RecursosExactos({ recursos: padre }), hermano = new RecursosExactos({ recursos: padre });
      tiempo = 20; hijo.paso(); tiempo = retroceso;
      let visto: unknown; try { hermano.paso(); } catch (e) { visto = e; }
      assert(visto instanceof FalloProveedor && visto.estado === "entrada-invalida", "rechaza retroceso respecto a la última lectura, incluso sobre el inicio");
      igual(padre.falloSesion, visto, "fallo compartido");
      tiempo = 25; const antes = lecturas;
      for (const continuar of [() => padre.paso(), () => hijo.paso(), () => new RecursosExactos({ recursos: padre })]) {
        let error: unknown; try { continuar(); } catch (e) { error = e; } igual(error, visto, "no revive al normalizarse el reloj");
      }
      igual(lecturas, antes, "no vuelve a consultar un reloj de sesión terminada");
    }
  });
  test("una señal breve de cancelación en un nieto termina también padres y hermanos", () => {
    const padre = new RecursosExactos({ reloj }), hermano = new RecursosExactos({ recursos: padre });
    let pulso = false, llamadas = 0;
    const hijo = new RecursosExactos({ recursos: padre, cancelado: () => { llamadas++; const valor = pulso; pulso = false; return valor; } });
    const nieto = new RecursosExactos({ recursos: hijo }); pulso = true;
    let visto: unknown; try { nieto.paso(); } catch (e) { visto = e; }
    assert(visto instanceof FalloProveedor && visto.estado === "cancelado", "captura el pulso");
    igual(padre.falloSesion, visto); const antes = llamadas;
    for (const continuar of [() => padre.paso(), () => hermano.paso(), () => hijo.paso(), () => new RecursosExactos({ recursos: padre })]) {
      let error: unknown; try { continuar(); } catch (e) { error = e; } igual(error, visto, "cancelación persistente en todas las ramas");
    }
    igual(llamadas, antes, "no depende de un segundo pulso");
  });
  test("un verificador booleano no absorbe la cancelación ni permite otro cálculo en esa sesión", () => {
    const e = leerEntradaSimbolica("1/(x^3+x+1)^2", "matematico")!.expresion;
    let pulso = false;
    const recursos = new RecursosExactos({ reloj, cancelado: () => { const valor = pulso; pulso = false; return valor; } });
    const r = reducirHermiteRacional(e, "x", { recursos }); assert(r.estado === "calculado", "candidato generado"); if (r.estado !== "calculado") return;
    pulso = true; assert(!verificarReduccionHermiteRacional(e, "x", r.valor, { recursos }), "comprobación inconclusa");
    igual(recursos.falloSesion?.estado, "cancelado", "conserva el motivo aunque la API devuelva false");
    const antes = { ...recursos.estadisticas }, repetido = reducirHermiteRacional(e, "x", { recursos });
    igual(repetido.estado, "cancelado", "otro proveedor no convierte cancelación en resultado");
    igual(JSON.stringify(recursos.estadisticas), JSON.stringify(antes), "no consume operaciones tras el cierre");
    assert(reducirHermiteRacional(e, "x", { reloj }).estado === "calculado", "otra sesión independiente sigue utilizable");
  });
  test("las excepciones inesperadas de callbacks se propagan sin disfrazarse de cancelación", () => {
    for (const origen of ["reloj", "cancelado"]) {
      const error = new Error(`callback ${origen}`); let romper = false;
      const recursos = new RecursosExactos({ reloj: () => { if (romper && origen === "reloj") throw error; return 0; },
        cancelado: () => { if (romper && origen === "cancelado") throw error; return false; } });
      romper = true; let visto: unknown; try { recursos.paso(); } catch (e) { visto = e; }
      igual(visto, error, "conserva la excepción original"); igual(recursos.falloSesion, undefined, "no inventa un fallo declarado");
    }
  });
  test("un conteo inválido no puede reducir operaciones o reservas usadas", () => {
    const a = new RecursosExactos({ reloj }); a.paso(3); a.reservar(2);
    for (const n of [-1, NaN, Infinity, 0.5]) for (const f of [() => a.paso(n), () => a.reservar(n)]) {
      let e: unknown; try { f(); } catch (x) { e = x; } assert(e instanceof FalloProveedor && e.estado === "entrada-invalida", "conteo rechazado");
    }
    igual(a.estadisticas.operaciones, 4); igual(a.estadisticas.celdas, 2);
  });
  test("el verificador consume el saldo y un presupuesto insuficiente no entra en caché", () => {
    const polinomio = [-1, 0, 0, 0, 1].map(n => racionales.rac(BigInt(n)));
    const recursos = new RecursosExactos({ reloj });
    const a = factorizarRacional(polinomio, { recursos }); assert(a.estado === "calculado", "factorización"); if (a.estado !== "calculado") return;
    const generacion = recursos.estadisticas.operaciones;
    assert(verificarFactorizacionRacional(polinomio, a.valor, { recursos }), "comprobación independiente");
    const total = recursos.estadisticas.operaciones, comprobacion = total - generacion;
    assert(comprobacion > 0, "coste del verificador contabilizado");
    const motor = new MotorTrabajosSimbolicos();
    const r = motor.ejecutar({ tipo: "factor-racional", polinomio, presupuesto: { operaciones: Math.max(generacion, comprobacion), milisegundos: 1000 } });
    assert(r.estado === "presupuesto", "ambos pases no caben aunque por separado sí"); igual(motor.estadisticasCache().entradas, 0);
  });
});
