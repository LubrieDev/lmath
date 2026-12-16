const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { createHash } = require('node:crypto');
const fraccionCompuesta = require('../tests/referencia/integrando-fraccion-compuesta.json');
const fraccionFormal = require('../tests/referencia/integrando-fraccion-compuesta-formal.json');

const raiz = path.resolve(__dirname, '..');
const esperar = ms => new Promise(resolve => setTimeout(resolve, ms));
function valorMonomioConA(texto) {
  assert.match(texto, /^-?\d+(\.\d+)?$/);
  const negativo = texto.startsWith('-'), [entero, decimal = ''] = texto.replace(/^-/, '').split('.');
  const d = 10n ** BigInt(decimal.length), a = BigInt(entero + decimal) * (negativo ? -1n : 1n);
  let n = 4n * (8n * d ** 3n - a ** 3n), den = 15n * d ** 3n;
  let x = n < 0n ? -n : n, y = den;
  while (y) [x, y] = [y, x % y];
  n /= x; den /= x; return den === 1n ? String(n) : `\\frac{${n}}{${den}}`;
}
const casos = [
  { id: 'integrando-fraccion-compuesta', modo: 'integral', fuente: fraccionCompuesta.source, fraccionCompuesta: true, fueraDominio: true },
  { id: 'integrando-fraccion-compuesta-real', modo: 'integral', fuente: fraccionCompuesta.source.replace('_{-1}^{1}', '_{1/4}^{1}'), fraccionCompuesta: true },
  { id: 'integrando-fraccion-compuesta-grafica', modo: 'graph', fuente: fraccionCompuesta.integrand, fraccionCompuesta: true },
  {"id":"fraccion-profunda-9-5","modo":"graph","fuente":"\\frac{\\frac{\\frac{\\frac{\\frac{\\frac{7}{3}}{\\frac{14}{9}}}{\\frac{\\frac{5}{2}}{\\frac{15}{8}}}}{\\frac{\\frac{\\frac{11}{6}}{\\frac{22}{15}}}{\\frac{\\frac{9}{4}}{\\frac{27}{16}}}}}{\\frac{\\frac{\\frac{\\sqrt{144}}{\\sqrt{81}}}{\\frac{2^{-3}}{4^{-2}}}}{\\frac{\\frac{3^4}{9^2}}{\\frac{\\sqrt[3]{216}}{\\sqrt{36}}}}}\n}{\\frac{\\frac{\\frac{\\frac{2}{3}}{\\frac{4}{9}}}{\\frac{\\frac{5}{7}}{\\frac{15}{14}}}}{\\frac{\\frac{\\frac{8}{11}}{\\frac{16}{33}}}{\\frac{\\frac{9}{10}}{\\frac{27}{20}}}}}","texEsperado":"f(x)=\\frac{9}{5}"},
  { id: 'quintica-finita', modo: 'integral', fuente: '\\int_{0}^{1} \\frac{1}{x^5+1} \\, dx', raices: true },
  { id: 'cuartica-infinita', modo: 'integral', fuente: '\\int_{-\\infty}^{\\infty} \\frac{1}{x^4+1} \\, dx', raices: true, fase: true, barrow: true, encierroRaices:true },
  { id: 'agujero-removible', modo: 'integral', fuente: '\\int_{0}^{1} \\frac{x-1/2}{(x-1/2)(x^4+x+1)} \\, dx', raices: true, barrow: true },
  { id: 'barrow-general', modo: 'integral', fuente: '\\int_{0}^{1} \\frac{1}{t^5-t+1} \\, dt', raices: true, barrow: true, variable: 't' },
  { id: 'barrow-repetida', modo: 'integral', fuente: '\\int_{0}^{\\infty} \\frac{1}{(x^3+x+1)^2} \\, dx', raices: true, barrow: true },
  { id: 'polo-interior', modo: 'integral', fuente: '\\int_{-2}^{0} \\frac{1}{x^5+1} \\, dx', divergente: true },
  { id: 'trig-cancelacion', modo: 'integral', fuente: '\\int_{0}^{\\pi/2}\\frac{1}{\\csc{2x}-\\cot{2x}}', divergente: true },
  { id: 'derivada-general', modo: 'derivate', fuente: 'exp(sin(x))*ln(1+x^2)', derivada: true },
  { id: 'parametros', modo: 'integral', fuente: 'A=1\nB=2\nC=0.8\nD=2\n\\int_{A}^{B}Cx^{D}\\,dx', parametros: true },
  { id: 'raiz-indice-negativo', modo: 'graph', fuente: String.raw`\sqrt[a]{x^{a}}`+'\na=-2.5', raizParametro: true },
  { id: 'integral-coeficiente-exacto', modo: 'integral', fuente: String.raw`\int_{a}^{b}\frac{c(1-d)}{(b^{1-d}-a^{1-d})x^{d}}`+'\na=3.39\nb=3.84\nc=3\nd=4', decimalExacto: true },
  { id: 'inversa-compuesta', modo: 'graph', fuente: 'y=abs(atan(sqrt(2))-9/10)', inversa: true },
  { id: 'atan2-certificado', modo: 'graph', fuente: 'y=abs(atan2(1,-1)-2)', atan2: true },
  { id: 'raices-exp-certificadas', modo:'graph', fuente:'y=exp(x)-2', raicesInfo:'exp' },
  { id: 'raices-multiplicidad', modo:'graph', fuente:'y=(x-1)^2', raicesInfo:'doble' },
  { id: 'raices-agujero', modo:'graph', fuente:'y=(x-1)^2/(x-1)', raicesInfo:'agujero' },
  { id: 'raices-parametro', modo:'graph', fuente:'y=(x-a)^2\na=1', raicesInfo:'doble', parametroRaices:true },
  { id: 'raices-seno-cuadrado', modo:'graph', fuente:'y=sin(x)^2', raicesInfo:'periodica' },
  { id: 'hiperbolica-compuesta', modo: 'graph', fuente: 'y=abs(asinh(1)-4/5)', hiperbolica: true },
  {id:'acoth-real-certificada',modo:'graph',fuente:'y=abs(acoth(2)-1/2)',reciproca:'acoth'},
  {id:'asech-real-certificada',modo:'graph',fuente:'y=abs(asech(1/2)-1)',reciproca:'asech'},
  {id:'acsch-real-certificada',modo:'graph',fuente:'y=abs(acsch(-1)+4/5)',reciproca:'acsch'},
  {id:'orden-exponentes-radical',modo:'graph',fuente:'y=3x+x\\sqrt{x}',ordenExponentes:true},
  {id:'orden-exponentes-constantes',modo:'graph',fuente:'y=x^2-2\\sqrt{2x}-x^{\\pi}',ordenExponentesConstantes:true},
  { id: 'trigonometrica-compuesta', modo: 'graph', fuente: 'y=abs(sin(ln(2))-1/2)', trigonometrica: true },
  { id: 'raiz-compuesta', modo: 'graph', fuente: 'y=abs(sqrt(pi)-1)', raizCompuesta: true },
  { id: 'logaritmo-compuesto', modo: 'graph', fuente: 'y=abs(ln(pi)-1)', compuesto: true },
  { id: 'logaritmo-constante', modo: 'graph', fuente: 'y=abs(ln(2)-2/3)', logaritmo: true },
  { id: 'asintota', modo: 'graph', fuente: 'y=1/x' },
  { id: 'sistema', modo: 'system', fuente: 'x^2+y^2=1\ny=x' },
  { id: 'sin-limites-aplazado', modo: 'integral', fuente: '\\int \\frac{1}{x^5+1} \\, dx', sinLimites: true },
];

async function conectar(pagina) {
  const socket = new WebSocket(pagina.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  let siguiente = 0; const pendientes = new Map(), excepciones = [];
  socket.addEventListener('message', evento => {
    const mensaje = JSON.parse(evento.data);
    if (mensaje.id) {
      const p = pendientes.get(mensaje.id); if (!p) return;
      clearTimeout(p.timer); pendientes.delete(mensaje.id);
      mensaje.error ? p.reject(new Error(JSON.stringify(mensaje.error))) : p.resolve(mensaje.result);
    } else if (mensaje.method === 'Runtime.exceptionThrown') excepciones.push(mensaje.params.exceptionDetails);
  });
  const enviar = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++siguiente;
    const timer = setTimeout(() => { pendientes.delete(id); reject(new Error('Tiempo agotado: ' + method)); }, 25000);
    pendientes.set(id, { resolve, reject, timer }); socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluar = async expression => {
    const r = await enviar('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
    return r.result.value;
  };
  const cerrar = () => {
    for (const p of pendientes.values()) { clearTimeout(p.timer); p.reject(new Error('Sesión cerrada')); }
    pendientes.clear(); socket.close();
  };
  return { enviar, evaluar, excepciones, cerrar };
}

async function ejecutar(opciones = {}) {
  const hashHarness=async()=>createHash('sha256').update(await fs.readFile(__filename)).digest('hex');
  const harnessSha256=await hashHarness();
  if (process.platform !== 'win32') throw new Error('Este aislamiento nativo está validado únicamente para Windows.');
  const exe = process.env.LMATH_OBSIDIAN_EXE || (process.platform === 'win32' && process.env.LOCALAPPDATA &&
    path.join(process.env.LOCALAPPDATA, 'Programs/Obsidian/Obsidian.exe'));
  if (!exe) throw new Error('Define LMATH_OBSIDIAN_EXE con el ejecutable nativo de Obsidian.');
  await fs.access(exe);
  const carpeta = path.join(raiz, 'tmp/native', 'session-' + Date.now());
  const appdata = path.join(carpeta, 'appdata'), perfil = path.join(appdata, 'obsidian');
  const vault = path.join(carpeta, 'vault'), config = path.join(vault, '.obsidian'), plugin = path.join(config, 'plugins/lmath');
  await fs.mkdir(perfil, { recursive: true }); await fs.mkdir(plugin, { recursive: true });
  for (const archivo of ['main.js', 'manifest.json', 'styles.css']) await fs.copyFile(path.join(raiz, archivo), path.join(plugin, archivo));
  await fs.writeFile(path.join(plugin, 'data.json'), JSON.stringify({ idioma: 'en' }));
  await fs.writeFile(path.join(config, 'community-plugins.json'), JSON.stringify(['lmath']));
  await fs.writeFile(path.join(config, 'core-plugins.json'), '[]');
  await fs.writeFile(path.join(config, 'app.json'), JSON.stringify({ livePreview: false }));
  await fs.writeFile(path.join(perfil, 'obsidian.json'), JSON.stringify({
    vaults: { '1234567890abcdef': { path: vault, ts: Date.now(), open: true } }, updateDisabled: true,
  }));
  await fs.writeFile(path.join(perfil, '1234567890abcdef.json'), JSON.stringify({ width: 1440, height: 1000 }));
  for (const c of casos) await fs.writeFile(path.join(vault, c.id + '.md'), '# ' + c.id + '\n\n```_' + c.modo + '\n' + c.fuente + '\n```\n');
  await fs.writeFile(path.join(vault, 'concurrent.md'), '# Concurrent integrals\n\n' + [2, 3, 4].map(n =>
    '```_integral\n\\int_0^1 '+n+'*x^2 dx\n```\n').join('\n'));
  await fs.writeFile(path.join(vault, 'empty.md'), '# Empty\n');
  await fs.writeFile(path.join(vault, 'bootstrap.md'), '# Math startup\n\n$$x$$\n');
  let navegador, cliente, errorProceso, salida = '';
  try {
    navegador = spawn(exe, ['--user-data-dir=' + perfil, '--remote-debugging-port=0',
      '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'], {
      env: { ...process.env, APPDATA: appdata }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    });
    navegador.on('error', e => errorProceso = e);
    for (const stream of [navegador.stdout, navegador.stderr]) stream.on('data', x => salida += x);
    let puerto;
    for (let i = 0; i < 200 && !puerto; i++) {
      if (errorProceso) throw errorProceso;
      try { puerto = (await fs.readFile(path.join(perfil, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; } catch {}
      if (!puerto) await esperar(100);
    }
    if (!puerto) throw new Error('Obsidian no abrió un puerto aislado: ' + salida);
    let pagina;
    for (let i = 0; i < 100 && !pagina; i++) {
      const lista = await (await fetch('http://127.0.0.1:' + puerto + '/json/list')).json();
      pagina = lista.find(x => x.type === 'page' && x.url.startsWith('app://obsidian.md/'));
      if (!pagina) await esperar(100);
    }
    assert.ok(pagina, 'Falta la página nativa de Obsidian.');
    cliente = await conectar(pagina); const { evaluar, enviar } = cliente;
    await enviar('Runtime.enable'); await enviar('Page.enable');
    let listo = false;
    for (let i = 0; i < 200 && !listo; i++) { listo = await evaluar('!!window.app?.plugins'); if (!listo) await esperar(100); }
    assert.ok(listo, 'El gestor de plugins no terminó de inicializar.');
    // Guard before any mutation: never activate plugins in the user's open vault.
    assert.equal(await evaluar('app.vault.adapter.basePath'), vault, 'La página no pertenece al vault temporal.');
    await evaluar('new Promise(resolve=>app.workspace.onLayoutReady(resolve))');
    await evaluar(`(()=>{
      const observers=new Set(),listeners=[],Original=ResizeObserver;
      const own=()=>/plugin:lmath/.test((new Error().stack||'').split('\\n')[3]||'');
      window.ResizeObserver=class extends Original{
        constructor(callback){super(callback);this.owned=own();this.targets=new Set();}
        observe(target,options){super.observe(target,options);this.targets.add(target);if(this.owned)observers.add(this);}
        unobserve(target){super.unobserve(target);this.targets.delete(target);if(!this.targets.size)observers.delete(this);}
        disconnect(){super.disconnect();this.targets.clear();observers.delete(this);}
      };
      const originalAdd=EventTarget.prototype.addEventListener,originalRemove=EventTarget.prototype.removeEventListener;
      const capture=o=>typeof o==='boolean'?o:!!o?.capture;
      EventTarget.prototype.addEventListener=function(type,fn,options){
        originalAdd.call(this,type,fn,options);
        if((this===document||this===window)&&fn&&own()&&!options?.once&&!options?.signal&&
          !listeners.some(x=>x.target===this&&x.type===type&&x.fn===fn&&x.capture===capture(options)))
          listeners.push({target:this,type,fn,capture:capture(options)});
      };
      EventTarget.prototype.removeEventListener=function(type,fn,options){
        originalRemove.call(this,type,fn,options);
        const i=listeners.findIndex(x=>x.target===this&&x.type===type&&x.fn===fn&&x.capture===capture(options));
        if(i>=0)listeners.splice(i,1);
      };
      const NativeWorker=Worker,workers=new Set(),jobs=[];let maximos=0,creados=0;
      window.Worker=class extends NativeWorker{
        constructor(url,options){super(url,options);this.owned=options?.name==='lmath-cas';
          if(this.owned){workers.add(this);creados++;maximos=Math.max(maximos,workers.size);
            this.addEventListener('message',e=>{const j=jobs.find(j=>j.worker===this&&j.id===e.data?.id);
              if(j){j.estado=e.data.resultado?.estado;j.garantia=e.data.resultado?.vista?.garantia;
                const p=e.data.resultado?.vista?.proyeccionRaices;
                j.proyeccion=p?{estado:p.estado,motivo:p.motivo,texto:p.presentacion?.texto}:undefined;j.motivo=e.data.resultado?.motivo;
                j.respuesta=e.data.resultado?.source;j.fin=performance.now();}});}}
        postMessage(data,...args){if(this.owned)jobs.push({worker:this,id:data.id,source:data.trabajo?.source,inicio:performance.now(),estado:'pendiente'});
          return super.postMessage(data,...args);}
        terminate(){if(this.owned){workers.delete(this);for(const j of jobs)if(j.worker===this&&j.estado==='pendiente')j.estado='terminado-por-host';}
          return super.terminate();}
      };
      window.__nativeWorkerJobs=()=>jobs.map(({worker,...j})=>j);
      window.__nativeResources=()=>({observadores:observers.size,oyentesGlobales:listeners.length,workers:workers.size,workersCreados:creados,workersMaximos:maximos});
    })()`);
    await evaluar(`(async()=>{
      if(typeof app.plugins.setEnable!=='function')throw new Error('Gestor nativo incompatible');
      // First-vault trust is a real modal; accepting our own isolated copy is
      // necessary before pointer tests can reach the plugin below it.
      let accepted=false;
      for(let i=0;i<60;i++){
        const trust=[...document.querySelectorAll('.modal button')].find(b=>/confiar|trust/i.test(b.innerText));
        if(trust){trust.click();accepted=true;break;}await new Promise(r=>setTimeout(r,50));
      }
      // Accepting trust already starts asynchronous plugin loading. Starting a
      // second activation here can create duplicate instances; wait for that one.
      if(accepted){for(let i=0;i<200&&!app.plugins.plugins.lmath;i++)await new Promise(r=>setTimeout(r,50));}
      else if(!app.plugins.plugins.lmath)await app.plugins.setEnable(true);
      app.workspace.leftSplit.collapse();app.workspace.rightSplit.collapse();
    })()`);
    assert.equal(await evaluar('!!app.plugins.plugins.lmath'), true, 'El bundle del plugin no cargó.');
    await evaluar(`window.__nativePulse={muestras:[],frames:0,ultimo:null,id:null};
      const pulse=t=>{const p=__nativePulse;if(app.plugins.plugins.lmath?.estadoCAS().ejecutando>0){
        p.frames++;if(p.ultimo!==null)p.muestras.push(t-p.ultimo);p.ultimo=t;
      }else p.ultimo=null;p.id=requestAnimationFrame(pulse);};__nativePulse.id=requestAnimationFrame(pulse);`);
    const version = await evaluar('process.versions');
    // Activate the isolated Markdown preview explicitly so its real host math
    // renderer runs. The virtual plugin module "obsidian" is not importable
    // from the CDP renderer console; no mocked MathJax or SDK import is used.
    await evaluar(`(async()=>{window.__nativeBootstrap=app.workspace.getLeaf('tab');
      await __nativeBootstrap.openFile(app.vault.getAbstractFileByPath('bootstrap.md'),{state:{mode:'preview'}});
      app.workspace.setActiveLeaf(__nativeBootstrap,{focus:true});})()`);
    const cargaMath='native-markdown-preview-active';
    let mathListo = false;
    for (let i = 0; i < 200 && !mathListo; i++) { mathListo = await evaluar('typeof window.MathJax?.tex2chtml === "function"'); if (!mathListo) await esperar(100); }
    if(!mathListo) {
      const diagnostico=await evaluar(`(()=>({url:location.href,vault:app.vault.adapter.basePath,
        cargaMath:${JSON.stringify(cargaMath)},mathJax:typeof window.MathJax,
        clavesMathJax:Object.keys(window.MathJax||{}),
        bootstrap:{archivo:__nativeBootstrap.view.file?.path,tipo:__nativeBootstrap.view.getViewType(),
          modo:__nativeBootstrap.view.getMode?.(),texto:__nativeBootstrap.view.containerEl.innerText},
        scripts:[...document.scripts].map(s=>s.src).filter(Boolean)}))()`);
      await fs.writeFile(path.join(carpeta,'math-startup-failure.json'),JSON.stringify({diagnostico,excepciones:cliente.excepciones},null,2)+'\n');
      await fs.writeFile(path.join(carpeta,'math-startup-failure.png'),Buffer.from((await enviar('Page.captureScreenshot',{format:'png'})).data,'base64'));
    }
    assert.ok(mathListo, 'MathJax no terminó de cargar: '+cargaMath);
    // Observe actual native input/output, including any nodes later cloned by
    // the host. The original typesetter runs unchanged; only test metadata is added.
    await evaluar(`(()=>{const original=MathJax.tex2chtml;MathJax.tex2chtml=function(tex,...args){
      const node=original.call(this,tex,...args);node.setAttribute('data-native-cas-tex',String(tex));return node;
    };__nativeBootstrap.detach();delete window.__nativeBootstrap;})()`);
    await evaluar(`window.__nativeCAS={leaf:null,snapshot(){
      const root=this.leaf?.view.containerEl,block=root?.querySelector('.lmath-container'),canvas=block?.querySelector('canvas');
      const math=root?[...root.querySelectorAll('mjx-container[display="true"][data-native-cas-tex]')].map(m=>m.getAttribute('data-native-cas-tex')):[];
      const r=block?.getBoundingClientRect();return {bloques:root?.querySelectorAll('.lmath-grafica').length||0,
        math,mathEnLinea:root?[...root.querySelectorAll('mjx-container:not([display="true"])[data-native-cas-tex]')].map(m=>m.getAttribute('data-native-cas-tex')):[],erroresMath:root?.querySelectorAll('mjx-merror,[data-mjx-error]').length||0,
        ancho:r?.width,scroll:document.documentElement.scrollWidth,viewport:innerWidth,
        estrecho:block?.classList.contains('lmath-estrecho'),canvas:canvas?{ancho:canvas.width,alto:canvas.height}:null,
        texto:block?.innerText||'',textoPlano:block?.querySelector('.lmath-grafica')?.innerText||'',oyentes:app.plugins.plugins.lmath?.oyentesAjustes.size,
        recursos:__nativeResources(),cas:app.plugins.plugins.lmath?.estadoCAS(),ocupado:!!block?.querySelector('[aria-busy="true"]'),
        reemplazoCanvas:this.previousCanvas?canvas!==this.previousCanvas:null,
        diagnostico:{connected:root?.isConnected,activa:app.workspace.activeLeaf===this.leaf,tipo:this.leaf?.view.getViewType(),archivo:this.leaf?.view.file?.path,
          montados:document.querySelectorAll('.lmath-container').length,vista:root?.innerText.slice(0,200)}};
    }};`);
    const resultados = [];
    const snapshot = () => evaluar('__nativeCAS.snapshot()');
    const esperarEstado = async (predicado, descripcion) => {
      const fin = Date.now() + 20000; let actual;
      while (Date.now() < fin) { actual = await snapshot(); if (predicado(actual)) return actual; await esperar(80); }
      const dom=await evaluar(`(()=>{const r=__nativeCAS.leaf?.view.containerEl;return {html:r?.innerHTML,scrolls:r?[...r.querySelectorAll('.markdown-preview-view,.markdown-preview-sizer')].map(e=>({clase:e.className,top:e.scrollTop,alto:e.clientHeight,total:e.scrollHeight,caja:e.getBoundingClientRect().toJSON()})):[]};})()`);
      await fs.writeFile(path.join(carpeta,'timeout.json'),JSON.stringify({descripcion,actual,dom},null,2));
      await fs.writeFile(path.join(carpeta,'timeout.png'),Buffer.from((await enviar('Page.captureScreenshot',{format:'png'})).data,'base64'));
      throw new Error(descripcion + ': ' + JSON.stringify({ actual, diagnostico:path.join(carpeta,'timeout.json'), excepciones: cliente.excepciones }));
    };
    const pulsar = async etiqueta => {
      const rect = await evaluar(`(()=>{const e=__nativeCAS.leaf.view.containerEl.querySelector('[aria-label='+CSS.escape(${JSON.stringify(etiqueta)})+']');
        if(!e)return null;const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,hit=document.elementFromPoint(x,y);
        return r.width&&r.height?{x,y,alcanzable:e.contains(hit),hit:hit?.outerHTML.slice(0,250)}:null;})()`);
      assert.ok(rect, 'Control no visible: ' + etiqueta + ': ' + JSON.stringify(await snapshot()));
      assert.ok(rect.alcanzable, 'Control cubierto: ' + etiqueta + ': ' + JSON.stringify(rect));
      const punto = { x: rect.x, y: rect.y };
      await enviar('Input.dispatchMouseEvent', { type: 'mousePressed', ...punto, button: 'left', buttons: 1, clickCount: 1 });
      await enviar('Input.dispatchMouseEvent', { type: 'mouseReleased', ...punto, button: 'left', buttons: 0, clickCount: 1 });
      await esperar(100);
    };
    const formula = async () => {
      const visible = await evaluar(`(()=>{const p=__nativeCAS.leaf.view.containerEl.querySelector('.lmath-latex');return !!p?.offsetHeight;})()`);
      if (!visible) await pulsar('Show the formula');
    };
    const recorrerFormula = async () => {
      const geometria = await evaluar(`(()=>{
        const area=[...__nativeCAS.leaf.view.containerEl.querySelectorAll('.lmath-latex .lmath-latex')]
          .find(e=>e.offsetHeight&&e.querySelector('mjx-container[display="true"]'));
        if(!area)return null;const r=area.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
        const math=area.querySelector('mjx-container[display="true"]').getBoundingClientRect();
        __nativeCAS.scrollArea=area;
        return {x,y,alcanzable:area.contains(document.elementFromPoint(x,y)),
          max:area.scrollWidth-area.clientWidth,ancho:area.clientWidth,alto:area.clientHeight,
          formulaAncho:math.width,formulaAlto:math.height};
      })()`);
      assert.ok(geometria?.alcanzable, 'La fórmula no tiene un área de desplazamiento alcanzable.');
      assert.ok(geometria.formulaAncho > 0 && geometria.formulaAlto > 0, 'MathJax no tiene una caja pintada.');
      assert.ok(geometria.max > 3 && geometria.max < 80000, 'El caso largo no tiene el desbordamiento esperado.');
      // Exercise the actual bounded wheel handler; do not assign scrollLeft.
      for (let i = 0; i < Math.ceil(geometria.max / 40) + 2; i++)
        await enviar('Input.dispatchMouseEvent', {type:'mouseWheel',x:geometria.x,y:geometria.y,deltaX:120,deltaY:0});
      await esperar(100);
      const final = await evaluar(`(()=>{const e=__nativeCAS.scrollArea;return {izquierda:e.scrollLeft,max:e.scrollWidth-e.clientWidth};})()`);
      assert.ok(final.izquierda > 0 && Math.abs(final.izquierda - final.max) <= 1, 'El extremo derecho de la fórmula no es accesible con la rueda.');
      await evaluar('delete __nativeCAS.scrollArea');
      return {...geometria, ...final};
    };
    await enviar('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    for (const c of casos.filter(c => !process.env.LMATH_NATIVE_CASES || process.env.LMATH_NATIVE_CASES.split(',').includes(c.id))) {
      console.log('Fixture nativo: ' + c.id);
      await evaluar(`(async()=>{__nativeCAS.leaf=app.workspace.getLeaf('tab');await __nativeCAS.leaf.openFile(app.vault.getAbstractFileByPath(${JSON.stringify(c.id + '.md')}),{state:{mode:'preview'}});app.workspace.setActiveLeaf(__nativeCAS.leaf,{focus:true});})()`);
      const montado = await esperarEstado(s => s.bloques === 1 && s.canvas?.ancho > 0 && s.math.length > 0, 'Montaje de ' + c.id);
      if(montado.erroresMath){
        await fs.writeFile(path.join(carpeta,c.id+'-math-failure.json'),JSON.stringify({caso:c,montado},null,2));
        await fs.writeFile(path.join(carpeta,c.id+'-math-failure.png'),Buffer.from((await enviar('Page.captureScreenshot',{format:'png'})).data,'base64'));
      }
      assert.equal(montado.erroresMath, 0, c.id);
      assert.equal(montado.diagnostico.activa,true,'La prueba debe mantener activa la vista de '+c.id);
      assert.equal(montado.oyentes, 1, 'El bloque montado debe tener una suscripción viva: ' + c.id);
      assert.ok(montado.recursos.observadores > 0, 'La observación de recursos no alcanzó el bloque.');
      assert.ok(montado.recursos.oyentesGlobales > 0, 'La observación de oyentes no alcanzó el bloque.');
      assert.equal(montado.cas.clientes, c.modo === 'integral' ? 1 : 0);
      assert.equal(montado.cas.ejecutando, 0); assert.equal(montado.cas.pendientes, 0);
      assert.equal(montado.cas.integrales.propietarios, c.modo === 'integral' ? 1 : 0);
      assert.equal(montado.recursos.workers, c.modo === 'integral' ? 1 : 0, 'Worker real del panel: '+c.id);
      if (c.raices || c.derivada || c.parametros || c.decimalExacto) {
        await formula(); await pulsar(c.derivada ? 'Evaluated derivative' : 'Evaluated antiderivative');
        await pulsar(c.derivada ? 'Derivative' : 'Antiderivative');
      }
      const valor = c.raices ? await esperarEstado(s => s.math.some(m => m.includes('\\sum_')), 'Valor exacto de ' + c.id) : await snapshot();
      assert.equal(valor.erroresMath, 0, c.id);
      if(c.fraccionCompuesta){
        const tex=valor.math.find(m=>m.includes(c.modo==='graph'?'f(x)=':'\\int'));
        assert(tex,'Fórmula realmente mostrada: '+JSON.stringify(valor.math));
        assert(tex.includes(fraccionFormal.latex),'La misma forma x^7 y LaTeX formal en gráfica e integral: '+tex);
        assert(!tex.includes('\\cdot')&&!tex.includes('x^{-10}'),'Producto implícito y potencias reducidas: '+tex);
        assert.equal(valor.texto.includes('Out of domain'),!!c.fueraDominio,'Simplificación y diagnóstico de dominio separados');
        assert(!tex.includes('\\approx'),'No presenta la simplificación como una integral evaluada');
        await fs.writeFile(path.join(carpeta,c.id+'.png'),Buffer.from((await enviar('Page.captureScreenshot',{format:'png'})).data,'base64'));
      }
      if(c.texEsperado){
        assert.ok(valor.math.includes(c.texEsperado),"Actual MathJax must retain exact supplied fraction: "+JSON.stringify(valor.math));
        await fs.writeFile(path.join(carpeta,c.id+".png"),Buffer.from((await enviar("Page.captureScreenshot",{format:"png"})).data,"base64"));
      }
      if (c.raices) assert.ok(valor.math.some(m => m.includes('=') && m.includes('\\sum_') && !m.includes('\\approx')), c.id);
      if (c.fase) assert.ok(valor.math.some(m => m.includes('\\pi') && m.includes('\\operatorname{Im}')), c.id);
      if(c.reciproca){
        const inversaTex={acoth:'\\coth^{-1}',asech:'\\mathrm{sech}^{-1}',acsch:'\\mathrm{csch}^{-1}'}[c.reciproca];
        assert.ok(valor.math.some(m=>(m.includes(c.reciproca)||m.includes(inversaTex))&&!m.includes('\\left|')&&!m.includes('\\lvert')&&!m.includes('abs')&&!m.includes('\\approx')),
          'Inversa hiperbólica real exacta y signo certificado: '+JSON.stringify(valor.math));
        await fs.writeFile(path.join(carpeta,c.id+'.png'),Buffer.from((await enviar('Page.captureScreenshot',{format:'png'})).data,'base64'));
      }
      if(c.ordenExponentes){
        assert.ok(valor.math.some(m=>m.includes('\\sqrt')&&m.indexOf('\\sqrt')<m.indexOf('3x')),
          'MathJax debe presentar x sqrt(x) antes de 3x: '+JSON.stringify(valor.math));
        await fs.writeFile(path.join(carpeta,c.id+'.png'),Buffer.from((await enviar('Page.captureScreenshot',{format:'png'})).data,'base64'));
      }
      if(c.ordenExponentesConstantes){
        assert.ok(valor.math.some(m=>m.includes('\\pi')&&m.indexOf('\\pi')<m.indexOf('x^{2}')
          &&m.indexOf('x^{2}')<m.indexOf('\\sqrt')),
        'MathJax debe ordenar exponentes reales cerrados: '+JSON.stringify(valor.math));
        await fs.writeFile(path.join(carpeta,c.id+'.png'),Buffer.from((await enviar('Page.captureScreenshot',{format:'png'})).data,'base64'));
      }
      if(c.encierroRaices){
        const intervalo=m=>m.includes('\\in \\left[2.221441,2.221442\\right]');
        if(!valor.math.some(intervalo)){
          const diagnostico={math:valor.math,cas:valor.cas,ocupado:valor.ocupado,trabajos:await evaluar('__nativeWorkerJobs()')};
          await fs.writeFile(path.join(carpeta,'range-failure.json'),JSON.stringify(diagnostico,(_k,v)=>typeof v==='bigint'?String(v):v,2));
          assert.fail('Intervalo certificado de la integral infinita visible con MathJax: '+JSON.stringify(diagnostico,(_k,v)=>typeof v==='bigint'?String(v):v));
        }
        resultados.push({id:c.id+'-encierro-scroll',...await recorrerFormula()});
        await fs.writeFile(path.join(carpeta,c.id+'-certified-desktop.png'),Buffer.from((await enviar('Page.captureScreenshot',{format:'png'})).data,'base64'));
        await enviar('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
        const estrecho=await esperarEstado(s=>s.estrecho&&s.viewport===390,'Integral certificada estrecha');
        assert.ok(estrecho.scroll<=estrecho.viewport+1,'El intervalo no desborda la ventana');
        await formula();await pulsar('Operator');await pulsar('Evaluated antiderivative');await pulsar('Antiderivative');
        await esperarEstado(s=>s.math.some(intervalo),'Encierro certificado estrecho');
        resultados.push({id:c.id+'-encierro-scroll-estrecho',...await recorrerFormula()});
        resultados.push({id:c.id+'-encierro-estrecho',...await snapshot()});
        await fs.writeFile(path.join(carpeta,c.id+'-certified-narrow.png'),Buffer.from((await enviar('Page.captureScreenshot',{format:'png'})).data,'base64'));
        await enviar('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
      }
      if (c.barrow) assert.ok(valor.math.some(m => m.includes('\\right]') &&
        m.includes('\\operatorname{Log}\\left('+(c.variable||'x')+'-\\alpha\\right)')), 'Primitiva general visible en Barrow: '+c.id);
      if (c.id === 'barrow-general' || c.id === 'barrow-repetida') {
        await fs.writeFile(path.join(carpeta, c.id+'.png'), Buffer.from((await enviar('Page.captureScreenshot', {format:'png'})).data, 'base64'));
        resultados.push({id:c.id+'-scroll', ...await recorrerFormula()});
        await fs.writeFile(path.join(carpeta, c.id+'-end.png'), Buffer.from((await enviar('Page.captureScreenshot', {format:'png'})).data, 'base64'));
      }
      if(c.inversa||c.hiperbolica||c.atan2) {
        assert.ok(valor.math.some(m=>(c.atan2?m.includes('atan2'):c.inversa?m.includes('arctan')&&m.includes('\\sqrt'):m.includes('arcsinh')||m.includes('arsinh')||m.includes('asinh'))&&
          !m.includes('\\left|')&&!m.includes('\\lvert')&&!m.includes('abs')&&!m.includes('\\approx')),
          'Inversa/hiperbólica exacta y sin módulo visible: '+JSON.stringify(valor.math));
        await fs.writeFile(path.join(carpeta,c.id+'.png'),Buffer.from((await enviar('Page.captureScreenshot',{format:'png'})).data,'base64'));
        const forma=await evaluar(`(()=>{
          const area=[...__nativeCAS.leaf.view.containerEl.querySelectorAll('.lmath-latex .lmath-latex')]
            .find(e=>e.offsetHeight&&e.querySelector('mjx-container[display="true"]'));
          if(!area)return null;const r=area.getBoundingClientRect(),m=area.querySelector('mjx-container[display="true"]').getBoundingClientRect();
          return {ancho:r.width,alto:r.height,formulaAncho:m.width,formulaAlto:m.height,max:area.scrollWidth-area.clientWidth,
            alcanzable:area.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};
        })()`);
        assert.ok(forma?.alcanzable&&forma.formulaAncho>0&&forma.formulaAlto>0,'Fórmula nueva pintada y alcanzable');
        resultados.push({id:c.id+'-layout',...forma});
        if(forma.max>3)resultados.push({id:c.id+'-scroll',...await recorrerFormula()});
        else assert.ok(forma.formulaAncho<=forma.ancho+1,'Fórmula corta completa dentro del panel');
        await fs.writeFile(path.join(carpeta,c.id+'-end.png'),Buffer.from((await enviar('Page.captureScreenshot',{format:'png'})).data,'base64'));
      }
      if(c.raicesInfo) {
        await pulsar('Notable points summary');
        const raiz=await esperarEstado(s=>s.texto.includes('Roots in')&&!s.texto.includes('Checking roots')&&
          s.mathEnLinea.some(m=>m.includes('-10,10'))&&
          (c.raicesInfo==='exp'?s.mathEnLinea.some(m=>m.includes('0.693147')):c.raicesInfo==='doble'?s.mathEnLinea.some(m=>m.includes('mult')):
            c.raicesInfo==='periodica'?s.mathEnLinea.filter(m=>m.includes('mult')&&m.includes('=2')).length===7:s.texto.includes('No roots in this interval')),'Raíces certificadas: '+c.id);
        assert.equal(raiz.cas.clientes,1);assert.equal(raiz.cas.workers,1);assert.equal(raiz.recursos.workers,1);assert.equal(raiz.erroresMath,0);
        assert.doesNotMatch(raiz.texto,/No real roots|Roots: infinite/);
        if(c.raicesInfo==='exp')assert(raiz.mathEnLinea.some(m=>m.includes('0.693147')&&m.includes('0.693148')),'Encierro de ln(2) visible');
        if(c.raicesInfo==='doble')assert(raiz.mathEnLinea.some(m=>m.includes('mult')&&m.includes('=2')),'Multiplicidad dos visible');
        if(c.raicesInfo==='agujero')assert.match(raiz.texto,/No roots in this interval/);
        if(c.raicesInfo==='periodica')assert(raiz.mathEnLinea.some(m=>m.includes('3.141592')&&m.includes('3.141593')),'Ceros periódicos con π encerrado y multiplicidad visible');
        await fs.writeFile(path.join(carpeta,c.id+'-info.png'),Buffer.from((await enviar('Page.captureScreenshot',{format:'png'})).data,'base64'));
        resultados.push({id:c.id+'-info',...raiz});
        if(c.raicesInfo==='periodica') {
          const panel=await evaluar(`(()=>{const p=__nativeCAS.leaf.view.containerEl.querySelector('.lmath-info-pop'),r=p.getBoundingClientRect();
            return {x:r.x+r.width/2,y:r.y+r.height/2,alto:r.height,max:p.scrollHeight-p.clientHeight};})()`);
          if(panel.max>1) {
            for(let k=0;k<Math.ceil(panel.max/100)+2;k++)await enviar('Input.dispatchMouseEvent',{type:'mouseWheel',x:panel.x,y:panel.y,deltaX:0,deltaY:100});
            await esperar(100);
            const final=await evaluar(`(()=>{const p=__nativeCAS.leaf.view.containerEl.querySelector('.lmath-info-pop');return {arriba:p.scrollTop,max:p.scrollHeight-p.clientHeight};})()`);
            assert(Math.abs(final.arriba-final.max)<=1,'El final del resumen periódico es alcanzable con la rueda');
            resultados.push({id:c.id+'-scroll',...panel,...final});
            await fs.writeFile(path.join(carpeta,c.id+'-end.png'),Buffer.from((await enviar('Page.captureScreenshot',{format:'png'})).data,'base64'));
          }
        }
        if(c.parametroRaices) {
          await pulsar('Parameter sliders');
          await evaluar(`__nativeCAS.leaf.view.containerEl.querySelector('[role="slider"]').focus()`);
          for(let k=0;k<4;k++)await enviar('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39});
          const parametro=await evaluar(`__nativeCAS.leaf.view.containerEl.querySelector('[role="slider"]').getAttribute('aria-valuenow')`);
          assert.equal(Number(parametro),1.04);
          await pulsar('Parameter sliders');
          if(!(await snapshot()).texto.includes('Roots in'))await pulsar('Notable points summary');
          const actual=await esperarEstado(s=>s.texto.includes('Roots in')&&!s.texto.includes('Checking roots')&&
            s.mathEnLinea.some(m=>m.includes('1.04')&&m.includes('mult')&&m.includes('=2')),'Raíz tras mover a');
          await esperar(500);
          assert((await snapshot()).mathEnLinea.some(m=>m.includes('1.04')&&m.includes('mult')),'Una respuesta anterior no sobrescribe la raíz actual');
          resultados.push({id:c.id+'-cambio',parametro,...actual});
          await fs.writeFile(path.join(carpeta,c.id+'-cambio.png'),Buffer.from((await enviar('Page.captureScreenshot',{format:'png'})).data,'base64'));
        }
        if(c.raicesInfo==='exp') {
          await enviar('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
          const estrecho=await esperarEstado(s=>s.estrecho&&s.viewport===390&&s.texto.includes('Roots in'),'Resumen de raíces estrecho');
          assert(estrecho.scroll<=391,'Resumen de raíces sin desbordar la ventana');
          const panel=await evaluar(`(()=>{const p=__nativeCAS.leaf.view.containerEl.querySelector('.lmath-info-pop');
            if(!p)return null;const r=p.getBoundingClientRect();return {ancho:r.width,alto:r.height,izquierda:r.left,derecha:r.right,scroll:p.scrollWidth,cliente:p.clientWidth};})()`);
          assert(panel&&panel.ancho>0&&panel.izquierda>=0&&panel.derecha<=391,'Resumen de raíces visible en ventana estrecha: '+JSON.stringify(panel));
          resultados.push({id:c.id+'-estrecho',...estrecho,panel});
          await fs.writeFile(path.join(carpeta,c.id+'-estrecho.png'),Buffer.from((await enviar('Page.captureScreenshot',{format:'png'})).data,'base64'));
          await enviar('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
        }
      }
      if(c.trigonometrica) {
        assert.ok(valor.math.some(m=>m.includes('\\sin')&&m.includes('\\ln')&&m.includes('\\frac{1}{2}')&&
          !m.includes('\\left|')&&!m.includes('\\lvert')&&!m.includes('abs')&&!m.includes('\\approx')),
          'Seno compuesto exacto y sin módulo visible: '+JSON.stringify(valor.math));
        await fs.writeFile(path.join(carpeta,c.id+'.png'),Buffer.from((await enviar('Page.captureScreenshot',{format:'png'})).data,'base64'));
        resultados.push({id:c.id+'-scroll',...await recorrerFormula()});
        await fs.writeFile(path.join(carpeta,c.id+'-end.png'),Buffer.from((await enviar('Page.captureScreenshot',{format:'png'})).data,'base64'));
      }
      if(c.raizCompuesta) {
        assert(valor.math.some(m=>m.includes('\\sqrt')&&m.includes('\\pi')&&!m.includes('operatorname{abs}')&&!m.includes('\\left|')),
          'Raíz compuesta exacta y sin módulo visible: '+JSON.stringify(valor.math));
        await fs.writeFile(path.join(carpeta,c.id+'.png'),Buffer.from((await enviar('Page.captureScreenshot',{format:'png'})).data,'base64'));
      }
      if(c.compuesto) {
        assert.ok(valor.math.some(m=>m.includes('\\ln')&&m.includes('\\pi')&&m.includes('-1')&&
          !m.includes('\\left|')&&!m.includes('\\lvert')&&!m.includes('abs')&&!m.includes('\\approx')),
          'Logaritmo compuesto exacto y sin módulo visible: '+JSON.stringify(valor.math));
        await fs.writeFile(path.join(carpeta,c.id+'.png'),Buffer.from((await enviar('Page.captureScreenshot',{format:'png'})).data,'base64'));
      }
      if(c.logaritmo) {
        assert.ok(valor.math.some(m=>m.includes('\\ln')&&m.includes('\\frac{2}{3}')&&
          !m.includes('\\left|')&&!m.includes('\\lvert')&&!m.includes('abs')&&!m.includes('\\approx')),
          'Logaritmo exacto simplificado y sin módulo visible: '+JSON.stringify(valor.math));
        await fs.writeFile(path.join(carpeta,c.id+'.png'),Buffer.from((await enviar('Page.captureScreenshot',{format:'png'})).data,'base64'));
      }
      if (c.divergente) {
        assert.match(valor.textoPlano, /diverg/i, 'Diagnóstico sobre el plano: '+c.id);
        assert.doesNotMatch(valor.texto, /time limit|exced|super[oó]/i, c.id);
      }
      if (c.modo === 'system') {
        const boton = await evaluar(`(()=>{const root=__nativeCAS.leaf.view.containerEl;
          const e=root.querySelector('[aria-label="Original"]'),math=e.querySelector('mjx-container');
          return {alto:e.getBoundingClientRect().height,glifoAlto:math.getBoundingClientRect().height,
            tex:math.getAttribute('data-native-cas-tex')};})()`);
        assert.equal(boton.tex, String.raw`\scriptstyle{\begin{cases}\\\end{cases}}`);
        assert.ok(boton.alto > 0 && boton.glifoAlto > 0, 'La llave no se renderizó: '+JSON.stringify(boton));
        assert.ok(Math.abs(boton.alto-22)<=.1&&Math.abs(boton.glifoAlto-14.4)<=.1, 'La llave debe conservar botón de 22 px y glifo de 14.4 px: '+JSON.stringify(boton));
        resultados.push({id:c.id+'-boton',...boton});
        await fs.writeFile(path.join(carpeta,c.id+'-boton.png'),Buffer.from((await enviar('Page.captureScreenshot',{format:'png'})).data,'base64'));
      }
      if (c.sinLimites) assert.match(valor.texto, /no integral|limits|l[ií]mites|sin integral/i, c.id);
      if (c.derivada) assert.ok(valor.math.some(m => m.includes('=') && m.includes('\\cos') && m.includes('\\sin')), c.id);
      if (c.decimalExacto) {
        const contienePrimitiva=s=>s.math.some(m=>m.includes('425527640064')&&m.includes('1135859375')&&m.replace(/\s/g,'').endsWith('=3')&&!m.includes('\\approx'));
        const exacto=await esperarEstado(contienePrimitiva,'Primitiva decimal exacta');
        await fs.writeFile(path.join(carpeta,c.id+'-primitiva.png'),Buffer.from((await enviar('Page.captureScreenshot',{format:'png'})).data,'base64'));
        resultados.push({id:c.id+'-primitiva-scroll',...await recorrerFormula()});
        await fs.writeFile(path.join(carpeta,c.id+'-primitiva-end.png'),Buffer.from((await enviar('Page.captureScreenshot',{format:'png'})).data,'base64'));
        await pulsar('Operator');
        const operador=await esperarEstado(s=>s.math.some(m=>m.includes('1276582920192')&&m.includes('1135859375')&&!m.includes('11238916967093749')),'Integrando decimal exacto');
        await fs.writeFile(path.join(carpeta,c.id+'-operador.png'),Buffer.from((await enviar('Page.captureScreenshot',{format:'png'})).data,'base64'));
        resultados.push({id:c.id+'-operador-scroll',...await recorrerFormula()});
        await fs.writeFile(path.join(carpeta,c.id+'-operador-end.png'),Buffer.from((await enviar('Page.captureScreenshot',{format:'png'})).data,'base64'));
        await pulsar('Evaluated antiderivative');await pulsar('Antiderivative');
        await pulsar('Parameter sliders');
        const slider=await evaluar(`(()=>{const e=__nativeCAS.leaf.view.containerEl.querySelectorAll('[role="slider"]')[2];e.focus();return {nombre:e.getAttribute('aria-label'),valor:e.getAttribute('aria-valuenow')};})()`);
        assert.equal(Number(slider.valor),3,'Parámetro c inicial');
        await enviar('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39});
        assert.equal((await snapshot()).ocupado,true,'La nueva c invalida el resultado antes del debounce');
        const despues=await evaluar(`__nativeCAS.leaf.view.containerEl.querySelectorAll('[role="slider"]')[2].getAttribute('aria-valuenow')`);
        assert.equal(Number(despues),3.01);
        await pulsar('Parameter sliders');
        const actualizado=await esperarEstado(s=>!s.ocupado&&s.math.some(m=>m.replace(/\s/g,'').endsWith('=\\frac{301}{100}')),'Integral tras mover c');
        await esperar(500);assert.ok((await snapshot()).math.some(m=>m.replace(/\s/g,'').endsWith('=\\frac{301}{100}')),'No sobrescribir con resultado anterior');
        resultados.push({id:c.id+'-exactitud',inicial:exacto.math,operador:operador.math,slider,despues,actualizado:actualizado.math});
        await fs.writeFile(path.join(carpeta,c.id+'-cambio.png'),Buffer.from((await enviar('Page.captureScreenshot',{format:'png'})).data,'base64'));
      }
      if (c.raizParametro) {
        await pulsar('Parameter sliders');
        const leerCurva=()=>evaluar(`(()=>{let izquierda=0,derecha=0;const planos=[];for(const e of __nativeCAS.leaf.view.containerEl.querySelectorAll('.lmath-grafica canvas')){
          const ctx=e.getContext('2d');if(!ctx)continue;const {data}=ctx.getImageData(0,0,e.width,e.height);let iz=0,de=0;
          for(let y=0;y<e.height;y++)for(let x=0;x<e.width;x++){const i=4*(y*e.width+x),r=data[i],g=data[i+1],b=data[i+2];
            if(data[i+3]&&b>170&&g>80&&g<210&&r<130&&b-r>60){if(x<e.width*.45)iz++;if(x>e.width*.55)de++;}}
          izquierda+=iz;derecha+=de;planos.push({ancho:e.width,alto:e.height,izquierda:iz,derecha:de});}
          return {izquierda,derecha,planos,valor:__nativeCAS.leaf.view.containerEl.querySelector('[role="slider"]').getAttribute('aria-valuenow')};})()`);
        const esperarCurva=async(predicado,nombre)=>{const fin=Date.now()+20000;let actual;while(Date.now()<fin){actual=await leerCurva();if(predicado(actual))return actual;await esperar(80);}throw new Error(nombre+': '+JSON.stringify(actual));};
        const negativo=await esperarCurva(s=>Number(s.valor)===-2.5&&s.izquierda===0&&s.derecha>10,'Índice -2.5 sin cero espurio');
        await fs.writeFile(path.join(carpeta,c.id+'.png'),Buffer.from((await enviar('Page.captureScreenshot',{format:'png'})).data,'base64'));
        await evaluar(`__nativeCAS.leaf.view.containerEl.querySelector('[role="slider"]').focus()`);
        for(let i=0;i<50;i++)await enviar('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowLeft',code:'ArrowLeft',windowsVirtualKeyCode:37});
        const impar=await esperarCurva(s=>Number(s.valor)===-3&&s.izquierda>10&&s.derecha>10,'Índice -3 con ambas ramas');
        await fs.writeFile(path.join(carpeta,c.id+'-impar.png'),Buffer.from((await enviar('Page.captureScreenshot',{format:'png'})).data,'base64'));
        for(let i=0;i<50;i++)await enviar('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39});
        const regreso=await esperarCurva(s=>Number(s.valor)===-2.5&&s.izquierda===0&&s.derecha>10,'Restaurar dominio tras mover deslizador');
        resultados.push({id:c.id+'-dominio',negativo,impar,regreso});
      }
      if (c.parametros) {
        await pulsar('Parameter sliders');
        const antes = await evaluar(`__nativeCAS.leaf.view.containerEl.querySelector('[role="slider"]').getAttribute('aria-valuenow')`);
        const slider = await evaluar(`(()=>{const e=__nativeCAS.leaf.view.containerEl.querySelector('[role="slider"]');e.focus();return e.getAttribute('aria-label');})()`);
        for (let i = 0; i < 4; i++) await enviar('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
        const despues = await evaluar(`__nativeCAS.leaf.view.containerEl.querySelector('[role="slider"]').getAttribute('aria-valuenow')`);
        assert.notEqual(antes, despues, 'El deslizador no actualizó el parámetro.');
        assert.equal((await snapshot()).ocupado,true,'El parámetro nuevo debe invalidar la fórmula antes del debounce');
        // The sliders toggle back to the existing result view. That result is
        // already selected, so its menu item correctly cannot be selected twice.
        await pulsar('Parameter sliders');
        const esperado = valorMonomioConA(despues);
        const cambiado = await esperarEstado(s => !s.ocupado && s.math.some(m => m.replace(/\s/g, '').endsWith('=' + esperado)), 'Valor tras cambiar A');
        assert.notDeepEqual(cambiado.math, valor.math, 'La fórmula no sigue al parámetro.');
        await esperar(500);
        assert.ok((await snapshot()).math.some(m => m.replace(/\s/g, '').endsWith('=' + esperado)), 'Un resultado obsoleto reemplazó el último parámetro.');
        resultados.push({ id: c.id + '-cambio', slider, antes, despues, math: cambiado.math });
      }
      if (c.id === 'quintica-finita') {
        resultados.push({ id: c.id + '-scroll-desktop', ...await recorrerFormula() });
        await fs.writeFile(path.join(carpeta, 'desktop.png'), Buffer.from((await enviar('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
        await enviar('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
        const estrecho = await esperarEstado(s => s.estrecho && s.viewport === 390, 'Reparto estrecho');
        assert.ok(estrecho.scroll <= estrecho.viewport + 1, 'Desbordamiento de la ventana estrecha.');
        await formula();
        // A width change retains its scroll position. Return to the original
        // view and choose the result again to test a fresh narrow scroll area.
        await pulsar('Operator'); await pulsar('Evaluated antiderivative'); await pulsar('Antiderivative');
        await esperarEstado(s => s.math.some(m => m.includes('\\sum_')), 'Valor estrecho');
        resultados.push({ id: c.id + '-scroll-estrecho', ...await recorrerFormula() });
        await fs.writeFile(path.join(carpeta, 'narrow.png'), Buffer.from((await enviar('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
        resultados.push({ id: c.id + '-estrecha', ...await snapshot() });
        await enviar('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
        await evaluar(`__nativeCAS.previousCanvas=__nativeCAS.leaf.view.containerEl.querySelector('canvas');app.plugins.plugins.lmath.notificarCambioDeAjustes()`);
        const remontado = await esperarEstado(s => s.reemplazoCanvas && s.bloques === 1 && s.oyentes === 1 && s.math.length > 0, 'Remontaje por ajustes');
        resultados.push({ id: c.id + '-ajustes', ...remontado });
        await evaluar('delete __nativeCAS.previousCanvas');
      }
      if (opciones.alCaso) await opciones.alCaso({ caso: c, evaluar, enviar, pulsar, snapshot, esperarEstado, recorrerFormula, carpeta });
      resultados.push({ id: c.id, ...valor });
      await evaluar('__nativeCAS.leaf.detach()');
      const limpio = await esperarEstado(s => s.oyentes === 0 && s.recursos.observadores === 0 && s.recursos.oyentesGlobales === 0 &&
        s.recursos.workers === 0 && s.cas.clientes === 0 && s.cas.integrales.propietarios === 0, 'Desmontaje de ' + c.id);
      assert.equal(limpio.oyentes, 0);
      resultados.push({ id: c.id + '-desmontaje', recursos: limpio.recursos, oyentes: limpio.oyentes, cas: limpio.cas });
    }
    await evaluar(`(async()=>{__nativeCAS.leaf=app.workspace.getLeaf('tab');await __nativeCAS.leaf.openFile(app.vault.getAbstractFileByPath('concurrent.md'),{state:{mode:'preview'}});app.workspace.setActiveLeaf(__nativeCAS.leaf,{focus:true});})()`);
    const concurrente=await esperarEstado(s=>s.bloques===3&&s.cas.clientes===3&&s.cas.ejecutando===0&&s.cas.pendientes===0,'Tres paneles simultáneos');
    assert.equal(concurrente.recursos.workers,2);assert.equal(concurrente.cas.integrales.propietarios,3);
    assert.equal(concurrente.erroresMath,0);assert.equal(concurrente.math.length,3);
    assert.equal(concurrente.recursos.workersMaximos,2);resultados.push({id:'workers-concurrentes',...concurrente});
    await evaluar('__nativeCAS.leaf.detach()');await esperarEstado(s=>s.oyentes===0&&s.recursos.workers===0&&s.cas.integrales.propietarios===0,'Cerrar paneles concurrentes');

    // Close a real note while its cold browser worker is still calculating.
    await evaluar(`__nativeCAS.leaf=app.workspace.getLeaf('tab');void __nativeCAS.leaf.openFile(app.vault.getAbstractFileByPath('barrow-repetida.md'),{state:{mode:'preview'}});app.workspace.setActiveLeaf(__nativeCAS.leaf,{focus:true});`);
    const pendiente=await esperarEstado(s=>s.cas.ejecutando>0,'Worker pendiente antes de cerrar');
    assert(pendiente.recursos.workers>0);await evaluar('__nativeCAS.leaf.detach()');
    const cerradoPendiente=await esperarEstado(s=>s.cas.clientes===0&&s.recursos.workers===0&&s.cas.integrales.propietarios===0&&s.oyentes===0,'Cerrar mientras calcula');
    await esperar(500);assert.equal((await snapshot()).recursos.observadores,0);
    resultados.push({id:'cierre-durante-calculo',antes:pendiente.cas,despues:cerradoPendiente.cas});
    // Reload in the same native window, then prove that another block can mount.
    await evaluar(`(async()=>{await app.plugins.disablePlugin('lmath');await app.plugins.enablePlugin('lmath');__nativeCAS.leaf=app.workspace.getLeaf('tab');await __nativeCAS.leaf.openFile(app.vault.getAbstractFileByPath('quintica-finita.md'),{state:{mode:'preview'}});app.workspace.setActiveLeaf(__nativeCAS.leaf,{focus:true});})()`);
    await esperarEstado(s => s.bloques === 1 && s.math.length > 0 && s.oyentes === 1 &&
      s.recursos.observadores > 0 && s.recursos.oyentesGlobales > 0 && s.cas.workers === 1 && s.cas.ejecutando === 0, 'Recarga nativa');
    await evaluar('__nativeCAS.leaf.detach()'); await esperarEstado(s => s.oyentes === 0 && s.recursos.observadores === 0 && s.recursos.oyentesGlobales === 0 &&
      s.recursos.workers === 0 && s.cas.clientes === 0 && s.cas.integrales.propietarios === 0, 'Desmontaje tras recarga');
    assert.equal(cliente.excepciones.length, 0, JSON.stringify(cliente.excepciones));
    const pulso=await evaluar(`(()=>{cancelAnimationFrame(__nativePulse.id);const p=__nativePulse,v=[...p.muestras].sort((a,b)=>a-b);
      return {frames:p.frames,muestras:v.length,mediana:v[Math.floor(v.length/2)],p95:v[Math.ceil(v.length*.95)-1],maximo:v.at(-1)};})()`);
    assert(pulso.frames>=4&&pulso.muestras>=2,'La UI debe seguir recibiendo frames mientras el worker calcula');
    const main = await fs.readFile(path.join(plugin, 'main.js'));
    assert.equal(await hashHarness(),harnessSha256,'El harness no cambió durante la ejecución nativa');
    const informe = { fecha: new Date().toISOString(), version, plataforma: process.platform, navegador: await evaluar('navigator.userAgent'),
      bundleSha256: createHash('sha256').update(main).digest('hex'), harnessSha256, casos:casos.filter(c=>!process.env.LMATH_NATIVE_CASES||process.env.LMATH_NATIVE_CASES.split(',').includes(c.id)).map(c=>c.id), mathStartup:cargaMath, carpeta, resultados, excepciones: cliente.excepciones,
      trabajosWorker:await evaluar('__nativeWorkerJobs()'),
      pulsoUIConWorkerActivo:pulso,
      recarga: true, alcance: 'Obsidian Windows real con vault/perfil temporal, controles por CDP, MathJax real, viewport estrecho, parámetros, remontaje y recarga. Worker browser real de integrales, concurrencia limitada a dos, cancelación al cerrar mientras calcula, cero workers/clientes/fuentes remotas tras cerrar. Baja de suscripciones de ajustes, ResizeObservers y oyentes directos de document/window con origen plugin:lmath. No es Obsidian móvil ni una prueba completa de fugas del heap.', estado: 'PASS' };
    await fs.writeFile(path.join(raiz, 'tmp/native/browser.json'), JSON.stringify(informe, null, 2) + '\n');
    console.log(JSON.stringify(informe, null, 2));
  } finally {
    cliente?.cerrar(); navegador?.kill();
    await fs.writeFile(path.join(carpeta, 'process.log'), salida);
  }
}

module.exports = { casos, ejecutar };
if (require.main === module) ejecutar().catch(error => { console.error(error); process.exitCode = 1; });
