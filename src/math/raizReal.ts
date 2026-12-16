/** Shared numerical real-root convention for curves and the function registry.
 * Undefined children must stay undefined: a negative index must never turn a
 * NaN/complex/infinite radicand into zero. The origin requires a positive index.
 * Negative radicands are admitted only for an odd integer index. */
export function raizReal(valor:unknown,indice:unknown=2):number {
 if(typeof valor!=="number"||typeof indice!=="number"||!Number.isFinite(valor)||!Number.isFinite(indice)||indice===0||valor===0&&indice<0)return NaN;
 if(valor<0)return Number.isInteger(indice)&&Math.abs(indice%2)===1?-Math.pow(-valor,1/indice):NaN;
 return Math.pow(valor,1/indice);
}
