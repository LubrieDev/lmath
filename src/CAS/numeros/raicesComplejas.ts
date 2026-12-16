import { esLista } from "../nucleo/lista";
import {type Expresion} from "../nucleo/expresion";
import {type Racional,negado} from "../../math/racional";
import {type Polinomio} from "../../math/polinomio";
import {type PrecisionEvaluacionReal} from "./evaluacionReal";
import {type IntervaloReal,intervalo} from "./intervalosReales";
import {type RectanguloComplejo} from "./aritmeticaCompleja";
import {RecursosExactos,FalloProveedor,bits as bitsEnteros,type OpcionesExactas} from "../transformar/exactos/recursos";
import {PolinomiosExactos,type FactorizacionExacta} from "../transformar/exactos/polinomios";
import {conRecursos,extraerFraccion,type ResultadoExacto} from "../transformar/exactos/proveedores";
import {verificarProveedorExacto} from "../transformar/exactos/verificar";
import {candidatosCuadraticos,probarDiscoCuadratico} from "./cuadraticasComplejas";

/** Polynomial discovery is explicitly complex. Principal branch is retained
 * as a contract, although polynomial zero sets have no branch selection.
 * Enclosures are certified approximations, never exact decimal roots. */
export type PeticionRaicesComplejas=PrecisionEvaluacionReal & {
 readonly dominio:"complejo";readonly rama:"principal";readonly norma:"maximo";
 readonly expresion:Expresion;readonly variable:string;
};
export interface CentroComplejo {readonly real:Racional;readonly imaginaria:Racional}
export interface DiscoRaizCompleja extends RectanguloComplejo {
 readonly factor:number;readonly multiplicidad:number;
 readonly centro:CentroComplejo;readonly radio:Racional;readonly bitsTrabajo:number;
}
export interface RaicesComplejasCertificadas {
 readonly dominio:"complejo";readonly rama:"principal";readonly norma:"maximo";
 readonly metodo:"rouche-polinomico";readonly completitud:"todas-las-raices-complejas";
 readonly factorizacion:FactorizacionExacta;readonly raices:readonly DiscoRaizCompleja[];
}
const cero:Racional=Object.freeze({n:0n,d:1n}),uno:Racional=Object.freeze({n:1n,d:1n});
const abs=(a:Racional)=>a.n<0n?negado(a):a;
const igual=(a:Racional,b:Racional)=>a.n===b.n&&a.d===b.d;
const igualI=(a:IntervaloReal,b:IntervaloReal)=>igual(a.inferior,b.inferior)&&igual(a.superior,b.superior);
const negar=(a:IntervaloReal):IntervaloReal=>({inferior:negado(a.superior),superior:negado(a.inferior)});
function fuente(s:PeticionRaicesComplejas,p:PolinomiosExactos):Polinomio {
 if(!s||s.dominio!=="complejo"||s.rama!=="principal"||s.norma!=="maximo"||!s.expresion||
  typeof s.variable!=="string"||s.variable.length>128||!/^[_\p{L}][_\p{L}\p{N}]*$/u.test(s.variable)||
  ["pi","e","tau","phi","i"].includes(s.variable)||
  (s.bitsAbsolutos===undefined&&s.bitsRelativos===undefined)||
  [s.bitsAbsolutos,s.bitsRelativos].some(b=>b!==undefined&&(!Number.isSafeInteger(b)||b<1||b>1024)))
  throw new FalloProveedor("entrada-invalida","raíces complejas: dominio, rama principal, norma máximo, variable y precisión 1..1024 requeridos");
 const f=extraerFraccion(s.expresion,s.variable,p);
 // Collect original exclusions before admitting the total polynomial. A
 // removable pole remains a hole and cannot be erased by this provider.
 if(f.denominador.length!==1||f.exclusiones.some(e=>e.length!==1))
  throw new FalloProveedor("no-soportado","raíces complejas: polinomio racional total requerido");
 const q=p.escalar(f.numerador,p.r.cociente(uno,f.denominador[0]));
 if(!q.length)throw new FalloProveedor("no-soportado","el polinomio cero tiene todo el plano complejo como ceros");
 if(q.length>17)throw new FalloProveedor("no-soportado","raíces complejas: grado máximo admitido 16");
 return q;
}
/** Forced directed rounding, also on singleton intermediate values. This is
 * crucial: exact Taylor powers must not grow their denominator with degree.
 * Exact source/linear roots remain exact outside this numerical proof layer. */
class Cotas {
 constructor(readonly bits:number,readonly r:RecursosExactos){}
 private entero(q:Racional,arriba:boolean):bigint {
  const n=this.r.multiplicarEnteros(q.n,1n<<BigInt(this.bits)),v=n/q.d,t=n%q.d;
  return v+(arriba&&t>0n?1n:!arriba&&t<0n?-1n:0n);
 }
 private dyadico(n:bigint):Racional {
  const r=this.r;r.paso();r.reservar(2);r.comprobarBits(Math.max(bitsEnteros(n),this.bits+1));
  if(!n)return cero;let k=this.bits;
  // The denominator is known to be a power of two. This proves reduction
  // without a general Euclidean GCD at every interval-arithmetic operation.
  while(k&&!(n&1n)){r.paso();n>>=1n;k--;}
  return {n,d:1n<<BigInt(k)};
 }
 red(a:IntervaloReal):IntervaloReal {
  return {inferior:this.dyadico(this.entero(a.inferior,false)),superior:this.dyadico(this.entero(a.superior,true))};
 }
 mas(a:IntervaloReal,b:IntervaloReal):IntervaloReal {
  return {inferior:this.dyadico(this.entero(a.inferior,false)+this.entero(b.inferior,false)),
   superior:this.dyadico(this.entero(a.superior,true)+this.entero(b.superior,true))};
 }
 por(a:IntervaloReal,b:IntervaloReal):IntervaloReal {
  const al=this.entero(a.inferior,false),ah=this.entero(a.superior,true),bl=this.entero(b.inferior,false),bh=this.entero(b.superior,true),r=this.r;
  r.reservar(4);
  const vals=[r.multiplicarEnteros(al,bl),r.multiplicarEnteros(al,bh),r.multiplicarEnteros(ah,bl),r.multiplicarEnteros(ah,bh)];
  let lo=vals[0],hi=vals[0];for(const v of vals){r.paso();if(v<lo)lo=v;if(v>hi)hi=v;}
  const d=1n<<BigInt(this.bits),a0=lo/d-(lo%d<0n?1n:0n),b0=hi/d+(hi%d>0n?1n:0n);
  return {inferior:this.dyadico(a0),superior:this.dyadico(b0)};
 }
 sumar(a:RectanguloComplejo,b:RectanguloComplejo):RectanguloComplejo {
  return {real:this.mas(a.real,b.real),imaginaria:this.mas(a.imaginaria,b.imaginaria)};
 }
 multiplicar(a:RectanguloComplejo,b:RectanguloComplejo):RectanguloComplejo {
  return {real:this.mas(this.por(a.real,b.real),negar(this.por(a.imaginaria,b.imaginaria))),
   imaginaria:this.mas(this.por(a.real,b.imaginaria),this.por(a.imaginaria,b.real))};
 }
 punto(z:CentroComplejo):RectanguloComplejo{return {real:intervalo(z.real),imaginaria:intervalo(z.imaginaria)};}
 constante(q:Racional):RectanguloComplejo{return this.punto({real:q,imaginaria:cero});}
 taylor(f:Polinomio,c:CentroComplejo):RectanguloComplejo[] {
  const r=this.r;r.reservar(f.length);const z=this.punto(c),a:RectanguloComplejo[]=[];
  // Horner shift: coefficients of f(c+w), with interval inclusion at every
  // step. No numerical derivatives or unverified Taylor metadata are used.
  for(let k=f.length-1;k>=0;k--){r.paso();
   a.push(this.constante(cero));
   for(let j=a.length-1;j>0;j--)a[j]=this.sumar(this.multiplicar(a[j],z),a[j-1]);
   a[0]=this.sumar(this.multiplicar(a[0],z),this.constante(f[k]));
  }
  return a;
 }
 superior(a:IntervaloReal):Racional {const x=abs(a.inferior),y=abs(a.superior);return this.r.comparar(x,y)>0?x:y;}
 inferior(a:IntervaloReal):Racional{return a.inferior.n>0n?a.inferior:a.superior.n<0n?negado(a.superior):cero;}
 l1(z:RectanguloComplejo):Racional{return this.r.suma(this.superior(z.real),this.superior(z.imaginaria));}
}
function caja(c:CentroComplejo,radio:Racional,r:RecursosExactos):RectanguloComplejo {
 const v=(a:Racional)=>({inferior:r.suma(a,negado(radio)),superior:r.suma(a,radio)});
 return {real:v(c.real),imaginaria:v(c.imaginaria)};
}
function precision(s:PeticionRaicesComplejas,v:RectanguloComplejo,r:RecursosExactos):boolean {
 const w1=r.suma(v.real.superior,negado(v.real.inferior)),w2=r.suma(v.imaginaria.superior,negado(v.imaginaria.inferior));
 const w=r.comparar(w1,w2)>0?w1:w2;if(!w.n)return true;
 if(s.bitsAbsolutos!==undefined&&r.comparar(w,r.racional(1n,1n<<BigInt(s.bitsAbsolutos)))<=0)return true;
 const c=new Cotas(1,r),a=c.inferior(v.real),b=c.inferior(v.imaginaria),m=r.comparar(a,b)>0?a:b;
 return s.bitsRelativos!==undefined&&m.n>0n&&r.comparar(w,r.producto(m,r.racional(1n,1n<<BigInt(s.bitsRelativos))))<=0;
}
function probarDisco(f:Polinomio,v:DiscoRaizCompleja,r:RecursosExactos):boolean {
 // An exact point certificate is admitted only for a linear factor. An
 // interval containing zero never proves equality, nor existence at radius 0.
 if(!v.radio.n)return f.length===2&&r.suma(f[0],r.producto(f[1],v.centro.real)).n===0n&&v.centro.imaginaria.n===0n;
 if(f.length===3)return probarDiscoCuadratico(f,v,r);
 const c=new Cotas(v.bitsTrabajo,r),a=c.taylor(f,v.centro);
 const x=c.inferior(a[1].real),y=c.inferior(a[1].imaginaria),pendiente=r.comparar(x,y)>0?x:y;
 if(!pendiente.n)return false;
 let cola=intervalo(cero);
 for(let j=a.length-1;j>=2;j--)cola=c.mas(c.por(cola,intervalo(v.radio)),intervalo(c.l1(a[j])));
 cola=c.por(cola,intervalo(v.radio));
 const error=r.suma(r.cociente(c.l1(a[0]),v.radio),cola.superior);
 // |a0|/rho + sum(j>=2)|aj|rho^(j-1) < |a1|. Rouché against
 // a1*w gives exactly ONE zero in the OPEN disk, counted with multiplicity.
 return r.comparar(error,pendiente)<0;
}
function separados(a:DiscoRaizCompleja,b:DiscoRaizCompleja,r:RecursosExactos):boolean {
 const distancia=r.suma(a.radio,b.radio);
 return r.comparar(abs(r.suma(a.centro.real,negado(b.centro.real))),distancia)>0||
  r.comparar(abs(r.suma(a.centro.imaginaria,negado(b.centro.imaginaria))),distancia)>0;
}
/** Floating proposals only. A finite iteration cannot establish existence,
 * identity, multiplicity or completeness. All proposals are discarded unless
 * the later rational disk checker proves the full degree count. */
function semillas(f:Polinomio,r:RecursosExactos):{x:number;y:number}[] {
 const n=f.length-1,a=f.map(q=>Number(q.n)/Number(q.d)),lead=a[n];
 if(!Number.isFinite(lead)||!lead||a.some(v=>!Number.isFinite(v)))
  throw new FalloProveedor("no-soportado","raíces complejas: coeficientes fuera de la inicialización finita");
 const radio=2*Math.max(1,...a.slice(0,n).map((v,k)=>Math.pow(Math.abs(v/lead),1/(n-k))));
 if(!Number.isFinite(radio))throw new FalloProveedor("no-soportado","raíces complejas: escala inicial no finita");
 const b=a.map((v,k)=>(v/lead)/Math.pow(radio,n-k));
 const z=Array.from({length:n},(_,k)=>({x:.8*Math.cos(2*Math.PI*(k+.23)/n),y:.8*Math.sin(2*Math.PI*(k+.23)/n)}));
 r.reservar(n*2);
 for(let iter=0;iter<256;iter++){
  r.paso();let cambio=0;
  for(let k=0;k<n;k++){
   r.paso(n);const w=z[k];let x=b[n],y=0;
   for(let j=n-1;j>=0;j--){const t=x*w.x-y*w.y+b[j];y=x*w.y+y*w.x;x=t;}
   let dx=1,dy=0;
   for(let j=0;j<n;j++)if(j!==k){const u=w.x-z[j].x,v=w.y-z[j].y,t=dx*u-dy*v;dy=dx*v+dy*u;dx=t;}
   const d=dx*dx+dy*dy,ux=(x*dx+y*dy)/d,uy=(y*dx-x*dy)/d;
   if(!Number.isFinite(ux)||!Number.isFinite(uy))r.limite("raíces complejas: inicialización sin convergencia");
   z[k]={x:w.x-ux,y:w.y-uy};cambio=Math.max(cambio,Math.abs(ux),Math.abs(uy));
  }
  if(cambio<2e-15)return z.map(w=>({x:w.x*radio,y:w.y*radio}));
 }
 return z.map(w=>({x:w.x*radio,y:w.y*radio}));
}
function racionalBinario(x:number,r:RecursosExactos):Racional {
 if(!Number.isFinite(x))throw new FalloProveedor("no-soportado","centro complejo no finito");
 if(!x)return cero;
 const v=new DataView(new ArrayBuffer(8));v.setFloat64(0,x,false);
 const h=v.getUint32(0,false),l=v.getUint32(4,false),e=(h>>>20)&2047;
 let n=(BigInt(h&0xfffff)<<32n)|BigInt(l);if(e)n|=1n<<52n;
 if(h>>>31)n=-n;const k=(e?e-1023:1-1023)-52;
 return k>=0?r.racional(n<<BigInt(k)):r.racional(n,1n<<BigInt(-k));
}
function proponer(f:Polinomio,centro:CentroComplejo,bits:number,r:RecursosExactos):CentroComplejo|undefined {
 const c=new Cotas(bits,r),z=c.punto(centro),medio=(v:IntervaloReal)=>r.cociente(r.suma(v.inferior,v.superior),r.racional(2n));
 let valor=c.constante(f[f.length-1]),derivada=c.constante(cero);
 for(let k=f.length-2;k>=0;k--){r.paso();derivada=c.sumar(c.multiplicar(derivada,z),valor);valor=c.sumar(c.multiplicar(valor,z),c.constante(f[k]));}
 const x=medio(valor.real),y=medio(valor.imaginaria),u=medio(derivada.real),v=medio(derivada.imaginaria);
 const d=r.suma(r.producto(u,u),r.producto(v,v));if(!d.n)return;
 const dx=r.cociente(r.suma(r.producto(x,u),r.producto(y,v)),d),dy=r.cociente(r.suma(r.producto(y,u),negado(r.producto(x,v))),d);
 // Only a proposal: midpoint rounding has no role in the proof.
 const red=(q:Racional)=>c.red(intervalo(q)).inferior;
 return {real:red(r.suma(centro.real,negado(dx))),imaginaria:red(r.suma(centro.imaginaria,negado(dy)))};
}
function generar(s:PeticionRaicesComplejas,p:PolinomiosExactos,bitsMinimos=0):RaicesComplejasCertificadas {
 const f=fuente(s,p),r=p.r,original=p.factorizar(f);
 const factores=original.factores.flatMap(v=>!v.factor[0].n&&v.factor.length>2?
  [{factor:[cero,uno],multiplicidad:v.multiplicidad},{factor:v.factor.slice(1),multiplicidad:v.multiplicidad}]:[v])
  .sort((a,b)=>a.factor.length-b.factor.length)
  .map(a=>{r.reservar(a.factor.length);return {multiplicidad:a.multiplicidad,factor:a.factor.map(q=>({...q}))};});
 const factorizacion={...original,factores},raices:DiscoRaizCompleja[]=[];
 for(let k=0;k<factores.length;k++){
  const v=factores[k];
  if(v.factor.length===2){const centro={real:negado(r.cociente(v.factor[0],v.factor[1])),imaginaria:cero};
   raices.push({factor:k,multiplicidad:v.multiplicidad,centro,radio:cero,bitsTrabajo:32,...caja(centro,cero,r)});continue;}
  if(v.factor.length===3){
   const aceptados:(DiscoRaizCompleja|undefined)[]=[];
   for(const discos of candidatosCuadraticos(v.factor,k,v.multiplicidad,s,r,bitsMinimos,aceptados)){
    discos.forEach((d,j)=>{if(!aceptados[j]&&precision(s,d,r)&&probarDisco(v.factor,d,r)&&raices.every(w=>separados(w,d,r)))aceptados[j]=d;});
    if(aceptados[0]&&aceptados[1]){
     if(separados(aceptados[0],aceptados[1],r)){raices.push(aceptados[0],aceptados[1]);break;}
     aceptados[0]=undefined;aceptados[1]=undefined;
    }
   }
   continue;
  }
  for(const seed of semillas(v.factor,r)){
   let centro={real:racionalBinario(seed.x,r),imaginaria:racionalBinario(seed.y,r)},publicado=false;
   const magnitud=r.comparar(abs(centro.real),abs(centro.imaginaria))>0?abs(centro.real):abs(centro.imaginaria),
    objetivos=[s.bitsAbsolutos===undefined?Infinity:s.bitsAbsolutos+32,
     s.bitsRelativos===undefined?Infinity:s.bitsRelativos+Math.max(0,bitsEnteros(magnitud.d)-bitsEnteros(magnitud.n))+40],
    objetivo=Math.min(2048,Math.max(64,bitsMinimos,Math.min(...objetivos)));
   for(let bits=64;bits<=objetivo&&!publicado;bits=bits===objetivo?objetivo+1:Math.min(objetivo,bits*2,bits<bitsMinimos?bitsMinimos:Infinity)){
    r.paso();
    // One guard pass at each precision catches the last Newton error. More
    // steps are bounded and never enlarge the global resources or deadline.
    for(let iter=0;iter<3;iter++){
     const nuevo=proponer(v.factor,centro,bits,r);if(!nuevo)break;centro=nuevo;
     const radio=r.racional(1n,1n<<BigInt(Math.max(1,bits-16)));
     // A symmetric disk is only a proposal. Its unique root is real by
     // conjugation AFTER the independent Rouché test, never by axis overlap.
     if(r.comparar(abs(centro.imaginaria),radio)<=0){
      const real={...centro,imaginaria:cero},simetrico={factor:k,multiplicidad:v.multiplicidad,centro:real,radio,bitsTrabajo:bits,...caja(real,radio,r)};
      if(probarDisco(v.factor,simetrico,r))centro=real;
     }
     const disco={factor:k,multiplicidad:v.multiplicidad,centro,radio,bitsTrabajo:bits,...caja(centro,radio,r)};
     if(bits>=bitsMinimos&&precision(s,disco,r)&&probarDisco(v.factor,disco,r)&&raices.every(w=>separados(w,disco,r))){raices.push(disco);publicado=true;break;}
     r.paso();
    }
   }
   if(!publicado)r.limite("raíces complejas: disco, separación o precisión no certificados");
  }
 }
 return {dominio:"complejo",rama:"principal",norma:"maximo",metodo:"rouche-polinomico",completitud:"todas-las-raices-complejas",factorizacion,raices};
}
function comprobar(s:PeticionRaicesComplejas,v:RaicesComplejasCertificadas,p:PolinomiosExactos):boolean {
 const f=fuente(s,p),r=p.r;
 if(!v||v.dominio!=="complejo"||v.rama!=="principal"||v.norma!=="maximo"||v.metodo!=="rouche-polinomico"||
  v.completitud!=="todas-las-raices-complejas"||!v.factorizacion||!esLista(v.factorizacion.factores)||!esLista(v.raices)||v.raices.length>16)return false;
 if(v.factorizacion.factores.length>16||v.factorizacion.factores.some(a=>!a||!esLista(a.factor)||a.factor.length<2||a.factor.some((q:Racional)=>!q)))return false;
 if(verificarProveedorExacto({operacion:"factorizar",polinomio:f},{operacion:"factorizar",...v.factorizacion},{recursos:r}).estado!=="demostrada")return false;
 const fs=v.factorizacion.factores,cuentas=Array.from({length:fs.length},()=>0);
 for(let k=0;k<v.raices.length;k++){
  const a=v.raices[k];r.paso();
  if(!a||!a.centro||!Number.isSafeInteger(a.factor)||a.factor<0||a.factor>=fs.length||
   !Number.isSafeInteger(a.bitsTrabajo)||a.bitsTrabajo<1||a.bitsTrabajo>2048||a.multiplicidad!==fs[a.factor].multiplicidad)return false;
  const centro={real:r.entrada(a.centro.real),imaginaria:r.entrada(a.centro.imaginaria)},radio=r.entrada(a.radio);
  if(radio.n<0n||!a.real||!a.imaginaria)return false;
  for(const q of [a.real.inferior,a.real.superior,a.imaginaria.inferior,a.imaginaria.superior])r.entrada(q);
  const b=caja(centro,radio,r);
  if(!igualI(b.real,a.real)||!igualI(b.imaginaria,a.imaginaria)||!precision(s,b,r)||
   !probarDisco(p.entrada(fs[a.factor].factor),{...a,centro,radio},r))return false;
  for(let j=0;j<k;j++)if(!separados(a,v.raices[j],r))return false;
  cuentas[a.factor]++;
 }
 // n pairwise disjoint simple-root disks of each square-free degree-n factor
 // exhaust its roots by the fundamental theorem of algebra. No search/seed,
 // Newton iteration, factor generation or numerical residual is replayed.
 return fs.every((a,k)=>cuentas[k]===a.factor.length-1);
}
export function resolverRaicesComplejas(s:PeticionRaicesComplejas,opciones:OpcionesExactas={}):ResultadoExacto<RaicesComplejasCertificadas> {
 return conRecursos(opciones,p=>{const v=generar(s,p);if(!comprobar(s,v,p)){p.r.paso(0);throw new Error("raíces complejas: certificado generado rechazado");}return v;});
}
/** Candidate owned by a larger checked operation; not part of CAS/api.ts. */
export function construirRaicesComplejasConRecursos(s:PeticionRaicesComplejas,r:RecursosExactos,bitsMinimos=0):RaicesComplejasCertificadas {
 if(!Number.isSafeInteger(bitsMinimos)||bitsMinimos<0||bitsMinimos>2048)
  throw new FalloProveedor("entrada-invalida","precisión interna de raíces complejas");
 return generar(s,new PolinomiosExactos(r),bitsMinimos);
}
export function verificarRaicesComplejas(s:PeticionRaicesComplejas,v:RaicesComplejasCertificadas,opciones:OpcionesExactas={}):boolean {
 const r=conRecursos(opciones,p=>{try{return comprobar(s,v,p);}catch(e){if(e instanceof FalloProveedor&&(e.estado==="entrada-invalida"||e.estado==="no-soportado"))return false;throw e;}});
 return r.estado==="calculado"&&r.valor;
}
