import type { Geometria, ProveedorGeometria, Rama, Tolerancia, Viewport } from '../contracts';
import type { CerosTrigAfines } from '../analysis/cerosTrigAfines';

/** Cada componente es una recta; dos extremos bastan para dibujarla completa.
 * No depende de cambios de signo ni del gradiente del campo repetido. */
export class ProveedorCerosTrigAfines implements ProveedorGeometria {
  private anterior: ProveedorGeometria | undefined;
  constructor(public readonly objetoId: string, private readonly familia: CerosTrigAfines,
    private readonly fallback: () => ProveedorGeometria) {}

  geometria(vp: Viewport, tolerancia: Tolerancia): Geometria {
    const vacia: Geometria={ramas:[],singularidades:[],puntosNotables:[],asintotas:[]};
    let [xmin,xmax]=vp.domX, [ymin,ymax]=vp.domY;
    const {a,b,c,desfase,restriccion:r}=this.familia;
    if (r) {
      if (r.variable==='x') { xmin=Math.max(xmin,r.min); xmax=Math.min(xmax,r.max); }
      else { ymin=Math.max(ymin,r.min); ymax=Math.min(ymax,r.max); }
    }
    if (![xmin,xmax,ymin,ymax].every(Number.isFinite) || xmin>xmax || ymin>ymax) return vacia;
    const minimo=Math.min(a*xmin,a*xmax)+Math.min(b*ymin,b*ymax)+c;
    const maximo=Math.max(a*xmin,a*xmax)+Math.max(b*ymin,b*ymax)+c;
    const primero=Math.ceil((minimo-desfase)/(2*Math.PI));
    const ultimo=Math.floor((maximo-desfase)/(2*Math.PI));
    // Acotar tanto la cantidad como la representabilidad de los índices. No se
    // emite una familia truncada ni se entra en un bucle k++ que no avance.
    if (!Number.isSafeInteger(primero) || !Number.isSafeInteger(ultimo) || ultimo-primero+1>4096) {
      this.anterior ??= this.fallback();
      return this.anterior.geometria(vp,tolerancia);
    }
    const ramas: Rama[]=[];
    for (let k=primero; k<=ultimo; k++) {
      const nivel=desfase+2*Math.PI*k-c;
      if (Math.abs(b)>=Math.abs(a)) {
        const m=-a/b, q=nivel/b;
        let lo=xmin, hi=xmax;
        if (m===0) { if (q<ymin || q>ymax) continue; }
        else { const u=(ymin-q)/m, v=(ymax-q)/m; lo=Math.max(lo,Math.min(u,v)); hi=Math.min(hi,Math.max(u,v)); }
        if (lo<=hi) ramas.push({puntos:new Float64Array([lo,Math.max(ymin,Math.min(ymax,m*lo+q)),hi,Math.max(ymin,Math.min(ymax,m*hi+q))]),cerrada:false,calidad:'exacta',objetoId:this.objetoId});
      } else {
        const m=-b/a, q=nivel/a;
        let lo=ymin, hi=ymax;
        if (m===0) { if (q<xmin || q>xmax) continue; }
        else { const u=(xmin-q)/m, v=(xmax-q)/m; lo=Math.max(lo,Math.min(u,v)); hi=Math.min(hi,Math.max(u,v)); }
        if (lo<=hi) ramas.push({puntos:new Float64Array([Math.max(xmin,Math.min(xmax,m*lo+q)),lo,Math.max(xmin,Math.min(xmax,m*hi+q)),hi]),cerrada:false,calidad:'exacta',objetoId:this.objetoId});
      }
    }
    return {...vacia,ramas};
  }
}
