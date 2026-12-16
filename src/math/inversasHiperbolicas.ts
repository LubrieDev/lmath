/** Principal REAL inverse reciprocals. Nonfinite inputs and excluded endpoints
 * are unavailable, never complex or infinite curve values. Stable logarithmic
 * forms avoid 1/x overflow at nonzero subnormal x. */
export function acothReal(x:number):number {
 if(!Number.isFinite(x)||Math.abs(x)<=1)return NaN;
 const a=Math.abs(x),v=.5*Math.log1p(2/(a-1));return x<0?-v:v;
}
export function asechReal(x:number):number {
 if(!Number.isFinite(x)||x<=0||x>1)return NaN;
 return Math.log1p(Math.sqrt((1-x)*(1+x)))-Math.log(x);
}
export function acschReal(x:number):number {
 if(!Number.isFinite(x)||x===0)return NaN;
 const a=Math.abs(x);
 if(a>=1)return Math.asinh(1/x);
 const v=Math.log1p(Math.sqrt(1+a*a))-Math.log(a);return x<0?-v:v;
}
