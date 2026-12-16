/** Principal real argument in (-pi,pi]. The origin and nonreal/nonfinite
 * operands stay undefined, including signed zeros and complex objects. */
export function atan2Real(y:unknown,x:unknown):number {
  if(typeof y!=="number"||typeof x!=="number"||!Number.isFinite(y)||!Number.isFinite(x)||(y===0&&x===0))return NaN;
  return y===0&&x<0?Math.PI:Math.atan2(y,x);
}
