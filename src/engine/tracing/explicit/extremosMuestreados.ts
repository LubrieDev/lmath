export interface AnclaExtremo { x: number; y: number }

/** Refinado local acotado. Un candidato solo se emite si mejora la geometría
 * visible y converge, para no convertir una divergencia en un máximo finito. */
export function buscarExtremoMuestreado(
  evalX: (x: number) => number, x: number, dx: number,
  a: number, b: number, c: number, domY: readonly [number,number],
  escalaY: number, toleranciaPx: number
): AnclaExtremo | null {
  if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c)) return null;
  const minimo = b<a && b<c, maximo = b>a && b>c;
  if (!minimo && !maximo) return null;
  // Los cambios de signo ya activan el refinado de tramos y pueden encerrar
  // polos. Un extremo dirigido fuera de pantalla tampoco añade detalle visible.
  if ((maximo && b>domY[1]) || (minimo && b<domY[0]) || a*b<0 || b*c<0) return null;
  let lo=x-dx, hi=x+dx, mejorX=x, mejorY=b, yAnterior=b;
  for (let k=0; k<48; k++) {
    const x1=lo+(hi-lo)/3, x2=hi-(hi-lo)/3;
    const y1=evalX(x1), y2=evalX(x2);
    if (!Number.isFinite(y1) || !Number.isFinite(y2)) return null;
    if (minimo ? y1<mejorY : y1>mejorY) { mejorX=x1; mejorY=y1; }
    if (minimo ? y2<mejorY : y2>mejorY) { mejorX=x2; mejorY=y2; }
    if (minimo ? y1<y2 : y1>y2) hi=x2;
    else lo=x1;
    if (k===7 && Math.abs(mejorY-b)*escalaY<=toleranciaPx) return null;
    if (k===39) yAnterior=mejorY;
  }
  return Math.abs(mejorY-yAnterior)*escalaY<=toleranciaPx && Math.abs(mejorY-b)*escalaY>toleranciaPx
    ? { x: mejorX, y: mejorY } : null;
}
