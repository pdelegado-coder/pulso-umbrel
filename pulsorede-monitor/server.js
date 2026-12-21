const fs=require('node:fs'), http=require('node:http');
const root=process.env.PULSO_DIR||'/data';
const read=f=>fs.readFileSync(f,'utf8');
function sample(routes,dev){
 const route=routes.trim().split(/\r?\n/).map(s=>s.trim().split(/\s+/)).filter(r=>r[1]==='00000000'&&r[7]==='00000000'&&(Number.parseInt(r[3],16)&1)).sort((a,b)=>a[6]-b[6])[0];
 if(!route)throw Error('Sem rota IPv4 padrão');
 const line=dev.split('\n').find(l=>l.trim().startsWith(route[0]+':'));
 if(!line)throw Error('Interface ausente');
 const v=line.split(':').pop().trim().split(/\s+/).map(Number);
 if(!Number.isFinite(v[0]+v[8]))throw Error('Contadores inválidos');
 return {nic:route[0],rx:v[0],tx:v[8]};
}
let totals={date:'',day:0,month:0},prev=null,points=[],error='',dirty=false;
const file=root+'/consumo.json';
if(fs.existsSync(file))totals=JSON.parse(read(file));
function roll(){const now=new Date().toISOString().slice(0,10);if(now.slice(0,7)!==totals.date.slice(0,7))totals.month=0;if(now!==totals.date)totals.day=0;totals.date=now}
function update(s,ms,date){
 if(totals.date.slice(0,7)!==date.slice(0,7))totals.month=0;
 if(totals.date!==date)totals.day=0;
 totals.date=date;
 const p=prev;prev={...s,ms};
 if(!p||s.nic!==p.nic||s.rx<p.rx||s.tx<p.tx||ms<=p.ms||ms-p.ms>5000){points=[];return}
 const a=s.rx-p.rx,b=s.tx-p.tx;
 totals.day+=a+b;totals.month+=a+b;dirty=true;
 points.push([a*1000/(ms-p.ms),b*1000/(ms-p.ms)]);
 if(points.length>60)points.shift();
}
let active=false,timer=null;
function toggle(){
 if(require.main===module){
 try{if(active)fs.rmSync(root+'/collecting',{force:true});else fs.writeFileSync(root+'/collecting','on')}
 catch{error='Falha de escrita na pasta de dados';return false}
 }
 active=!active;prev=null;points=[];error='';
 if(active){tick();timer=setInterval(tick,1000)}
 else{clearInterval(timer);timer=null;save()}
 return active
}
function tick(){
 try{if(Date.now()-fs.statSync(root+'/dev').mtimeMs>4000)throw Error('offline');update(sample(read(root+'/route'),read(root+'/dev')),performance.now(),new Date().toISOString().slice(0,10));error=''}
 catch(e){error='Não foi possível ler a interface IPv4 do servidor.';prev=null;points=[]}
}
function save(){
 if(!dirty)return;
 try{fs.writeFileSync(file+'.tmp',JSON.stringify(totals));fs.renameSync(file+'.tmp',file);dirty=false}
 catch(e){console.error('Falha ao gravar totais',e.code)}
}
const page=String.raw`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pulso</title><link id="ico" rel="icon" href="data:,">
<style>
*{box-sizing:border-box}body{margin:0;background:#080e15;color:white;font:13px system-ui;overflow:hidden}button,input,select{font:inherit}button,select{cursor:pointer}button{background:#145793;color:white;border:0;padding:7px 12px;border-radius:6px}button:hover{filter:brightness(1.2)}#launch{position:absolute;inset:0;display:grid;place-content:center;text-align:center;justify-items:center;background:radial-gradient(ellipse at top,#254561,#061421)}[hidden]{display:none!important}#launch p{max-width:380px;line-height:1.5;padding:0 15px}#launch button{background:#5ce1be;color:#06281f;font-weight:600;padding:11px 17px}canvas{display:block;width:100vw;height:100vh}#gear{position:fixed;right:18px;bottom:0;padding:1px 6px;background:transparent;color:#bfd7ee;height:22px;opacity:.65}#gear:hover{opacity:1}dialog{color:#19293d;background:#f3f6f9;border:1px solid #a8bace;border-radius:10px;width:min(520px,98vw);max-width:100vw;max-height:97vh;padding:10px;overflow:auto}dialog::backdrop{background:#0006}header,footer,nav,label{display:flex;align-items:center;gap:6px}header,footer{justify-content:space-between}nav{margin:9px 0;flex-wrap:wrap}nav button,#cancel,#reset{background:#dfe8f1;color:#19293d;padding:5px 8px}nav .chosen{color:#fff;background:#165984}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(172px,1fr));gap:6px 12px;padding:9px;background:white;border:1px solid #d3dee8;border-radius:6px}label{min-height:26px}input[type=number]{width:67px}input,select{accent-color:#0961a4}footer{margin-top:9px;justify-content:flex-end}small{color:#587188}#note{color:#91c0e5}
</style>
<div id="launch" hidden><b>PULSO · REDE</b><p id="message">Conectando ao Umbrel…</p><button id="open" hidden>Abrir janela flutuante</button><p id="note"></p></div>
<canvas id="graph" aria-label="Tráfego de rede"></canvas><button id="gear" title="Opções (botão direito)" aria-label="Opções">•••</button>
<dialog id="prefs"><form id="form"><header><b>Opções do Pulso</b><button id="reset" type="button">Centralizar janela</button></header>
<nav><button type="button" class="chosen">Gráfico</button><button type="button">Cores</button><button type="button">Exibição</button><button type="button">Uso</button></nav>
<section>
<label>Tipo<select id="type"><option>Histograma</option><option>Linhas</option><option>Numérico</option></select></label>
<label>Unidade<select id="unit"><option>Bits/s</option><option>Bytes/s</option></select></label>
<label><input type="checkbox" id="grid">Grade e eixos</label><label><input type="checkbox" id="reverse">Esquerda para direita</label>
<label><input type="checkbox" id="marks">Marcadores de minutos</label><label><input type="checkbox" id="meters">Barras laterais</label>
<label><input type="checkbox" id="fixed">Escala fixa no eixo Y</label><label>Máx. <input id="max" type="number" min="0.001" step="any" required> Mbps</label>
<label>Mín. <input id="min" type="number" min="0" step="any" required> Mbps</label>
<label><input type="checkbox" id="summary">Resumo de consumo</label>
</section>
<section hidden><label>Download <input type="color" id="down"></label><label>Upload <input type="color" id="up"></label><label>Fundo superior <input type="color" id="top"></label><label>Fundo inferior <input type="color" id="bottom"></label><label>Grade <input type="color" id="lines"></label><label>Opacidade do gráfico <input id="alpha" type="number" min="1" max="100" required> %</label><small>A opacidade afeta o desenho dentro da janela.</small></section>
<section hidden><label><input type="checkbox" id="favicon">Gráfico no ícone da aba</label><label><input type="checkbox" id="title">Título interno</label><label><input type="checkbox" id="remember">Lembrar posição e tamanho</label><label><input type="checkbox" id="notify">Aviso de desconexão</label><label>Resumo<select id="period"><option>Hoje</option><option>Mês</option><option>Ambos</option></select></label><small>Arraste pela barra do navegador. Clique direito para ajustar.</small></section>
<section hidden><p id="stats"></p><p>Download + upload em UTC, incluindo rede local. O ícone do Umbrel liga e desliga a coleta.</p></section>
<footer><button type="button" id="cancel">Cancelar</button><button type="button" id="apply">Aplicar</button><button>OK</button></footer></form></dialog>
<script>
const $=id=>document.getElementById(id),cv=$('graph'),ctx=cv.getContext('2d'),box=$('prefs');
const defaults={type:'Histograma',unit:'Bits/s',grid:true,reverse:false,marks:true,meters:true,fixed:false,max:25,min:0,summary:false,down:'#00dd86',up:'#08b6e4',top:'#50769b',bottom:'#030609',lines:'#aabbcc',alpha:100,favicon:true,title:false,remember:true,notify:true,period:'Hoje'};
function read(k){try{return JSON.parse(localStorage.getItem(k))||{}}catch{return {}}}
function save(k,o){try{localStorage.setItem(k,JSON.stringify(o))}catch{}}
let cfg={...defaults,...read('pulso2')},data,offline=false;
const mini=location.pathname==='/mini',fmt=(v,n=1)=>v.toLocaleString('pt-BR',{maximumFractionDigits:n});
const tabs=[...document.querySelectorAll('nav button')],sections=[...document.querySelectorAll('section')];
tabs.forEach((b,i)=>b.onclick=()=>sections.forEach((s,j)=>{s.hidden=i!==j;tabs[j].classList.toggle('chosen',i===j)}));
function options(){
 for(const k in defaults){const input=$(k);if(input.type==='checkbox')input.checked=cfg[k];else input.value=cfg[k]}
 box.showModal()
}
function apply(){
 for(const k in defaults){const input=$(k);if(!input.validity.valid){tabs[sections.indexOf(input.closest('section'))].click();input.reportValidity();return false}
 }
 for(const k in defaults){const input=$(k);cfg[k]=input.type==='checkbox'?input.checked:input.type==='number'?input.valueAsNumber:input.value}
 save('pulso2',cfg);render();return true
}
$('form').noValidate=true;$('form').onsubmit=e=>{e.preventDefault();if(apply())box.close()};
$('apply').onclick=apply;$('cancel').onclick=()=>box.close();$('gear').onclick=options;
cv.oncontextmenu=e=>{e.preventDefault();options()};$('reset').onclick=()=>window.moveTo(Math.round((screen.availWidth-outerWidth)/2),Math.round((screen.availHeight-outerHeight)/2));
function render(){
 if(!mini)return;
 let w=innerWidth,h=innerHeight,d=devicePixelRatio;
 if(!w||!h)return;
 cv.width=w*d;cv.height=h*d;cv.style.opacity=cfg.alpha/100;ctx.scale(d,d);
 const a=data?.points||[],v=a.at(-1)||[0,0],mult=cfg.unit==='Bits/s'?8:1;
 const speed=n=>{n*=mult;return n>=1e6?fmt(n/1e6,2)+' M':n>=1e3?fmt(n/1e3,0)+' K':fmt(n,0)+' '+(mult===8?'b':'B')};
 let peak=cfg.fixed?cfg.max*125000:Math.max(125,cfg.min*125000,...a.flat());
 if(!cfg.fixed)peak=Math.ceil(peak/10**Math.floor(Math.log10(peak))*5)*10**Math.floor(Math.log10(peak))/5;
 const x=cfg.grid?44:2,y=cfg.title||cfg.summary?22:4,b=h-23,r=w-(cfg.meters?32:3),H=Math.max(1,b-y),W=Math.max(1,r-x),step=W/60;
 let grad=ctx.createLinearGradient(0,0,0,b);grad.addColorStop(0,cfg.top);grad.addColorStop(1,cfg.bottom);ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
 ctx.fillStyle=cfg.bottom;ctx.fillRect(0,b,w,24);ctx.font='12px Segoe UI, sans-serif';ctx.textAlign='right';
 function line(x1,y1,x2,y2){ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke()}
 if(cfg.grid){
 ctx.strokeStyle=cfg.lines;ctx.fillStyle='#d3e3f4';ctx.setLineDash([1,4]);
 const rows=Math.max(2,Math.min(10,Math.floor(H/21)));
 for(let j=0;j<=rows;j++){const yy=y+H*j/rows;line(x,yy,r,yy);const n=peak*mult*(1-j/rows),scale=peak*mult>=1e6?1e6:1e3;ctx.fillText(fmt(n/scale)+(scale===1e6?' M':' K'),x-4,Math.min(b-1,Math.max(y+10,yy+4)),38)}
 for(let j=0;j<=6;j++)line(x+W*j/6,y,x+W*j/6,b);
 ctx.setLineDash([]);ctx.strokeStyle='#152737';ctx.strokeRect(x,y,W,H)
 }
 if(cfg.marks){const sec=new Date().getSeconds(),xx=x+step*(cfg.reverse?sec:60-sec);ctx.strokeStyle='#c4e1ff70';ctx.setLineDash([3,5]);line(xx,y,xx,b);ctx.setLineDash([])}
 const icon=document.createElement('canvas');icon.width=icon.height=24;const g=icon.getContext('2d');g.fillStyle='#101e2d';g.fillRect(0,0,24,24);
 ctx.textAlign='center';
 for(let k=0;k<2;k++){
 const color=k?cfg.up:cfg.down;ctx.strokeStyle=ctx.fillStyle=g.fillStyle=color;ctx.beginPath();
 a.forEach((pair,i)=>{const col=cfg.reverse?a.length-1-i:60-a.length+i;let xx=x+col*step,height=Math.min(1,pair[k]/peak)*H;
 if(cfg.type==='Histograma')ctx.fillRect(xx+step*(.1+k*.4),b-height,step*.32,height);
 if(cfg.type==='Linhas')ctx.lineTo(xx+step/2,b-height)});
 if(cfg.type==='Linhas'){ctx.lineWidth=1.6;ctx.stroke();ctx.lineWidth=1}
 const ratio=Math.min(1,v[k]/peak);
 if(cfg.meters)ctx.fillRect(w-16+8*k,h-ratio*h,7,ratio*h);
 g.fillRect(3+10*k,21-18*ratio,8,2+18*ratio);
 const text=(k?'U: ':'D: ')+speed(v[k]);
 ctx.font='bold 12px Segoe UI,sans-serif';ctx.fillText(text,w*(k?.69:.29),h-7,w*.36);
 if(cfg.type==='Numérico'){ctx.font='bold '+Math.max(14,Math.min(H/4,36))+'px Segoe UI';ctx.fillText(text,x+W/2,y+H*(k?.71:.39),W*.9)}
 }
 $('ico').href=cfg.favicon?icon.toDataURL():'data:,';
 const totals=data?.totals||{},day='Hoje '+fmt((totals.day||0)/1e9,3)+' GB',month='Mês '+fmt((totals.month||0)/1e9,3)+' GB';
 $('stats').textContent=day+' · '+month+' · '+(data?.nic||'');
 ctx.font='12px Segoe UI,sans-serif';ctx.fillStyle='#fff';
 if(cfg.summary||cfg.title)ctx.fillText([cfg.title?'Pulso · '+(data?.nic||''):'',cfg.summary?(cfg.period==='Hoje'?day:cfg.period==='Mês'?month:day+' · '+month):''].filter(Boolean).join('    '),w/2,15,w-24);
 const msg=offline?'Sem conexão':data?.error||(!data?.active?'Coleta desligada':!a.length?'Iniciando…':'');
 if(msg){ctx.fillStyle='#102031ed';ctx.fillRect(x,y+H/2-15,W,30);ctx.fillStyle='white';ctx.fillText(msg,x+W/2,y+H/2+4,W-12)}
 cv.title=(data?.nic||'Pulso')+' · '+cfg.unit+' · Botão direito para opções';
 document.title=offline&&cfg.notify?'Sem conexão · Pulso':'Pulso · '+speed(v[0])+' ↓  '+speed(v[1])+' ↑';
}
async function refresh(){
 try{const res=await fetch('/dados',{cache:'no-store',signal:AbortSignal.timeout(4000)});data=await res.json();offline=false;if(!data.active&&!data.error&&!box.open){window.close()}}
 catch{offline=true}
 render();
 if(cfg.remember&&innerWidth>150&&innerHeight>80)save('position',{width:innerWidth,height:innerHeight,left:screenX,top:screenY});
 setTimeout(refresh,1000)
}
function popup(){
 const p=cfg.remember?read('position'):{},width=p.width||460,height=p.height||222;
 const win=window.open('/mini','PulsoMonitor','popup=yes,resizable=yes,width='+width+',height='+height+',left='+(p.left??Math.max(0,screen.availWidth-width-58))+',top='+(p.top??90));
 if(win){win.focus();$('message').textContent='Monitor aberto. Pode fechar esta aba.';window.close()}
 else{$('message').textContent='O navegador bloqueou a janela automática.';$('note').textContent='Permita pop-ups para este endereço para abrir pelo ícone com um clique.'}
}
async function launch(){
 if(mini){onresize=render;refresh();return}
 cv.hidden=$('gear').hidden=true;$('launch').hidden=false;$('open').onclick=popup;
 const action=location.pathname.replace(/\/$/,'')==='/acionar'&&performance.getEntriesByType('navigation')[0]?.type==='navigate'&&window.top===window.self&&!document.prerendering;
 try{
 if(action){history.replaceState(null,'','/');const r=await fetch('/alternar',{method:'POST',headers:{'X-Pulso':'icon'}});if(!r.ok)throw Error()}
 const state=await(await fetch('/dados',{cache:'no-store'})).json();
 if(!state.active){$('message').textContent=state.error||'Coleta desligada. Clique no ícone do Umbrel para iniciar.';if(action&&!state.error)window.close();return}
 $('open').hidden=false;$('message').textContent='Coleta ligada.';if(action)popup()
 }catch{$('message').textContent='Não foi possível acessar o monitor. Confira sua sessão no Umbrel.'}
}
launch()
</script></html>
`;
function serve(req,res){
 if(req.url==='/alternar'){
 if(req.method!=='POST'||req.headers['x-pulso']!=='icon'||(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')){res.writeHead(403);res.end();return}
 toggle();res.writeHead(204);res.end();return
 }
 if(req.method!=='GET'||!['/','/mini','/acionar','/acionar/','/dados'].includes(req.url.split('?')[0])){res.writeHead(404);res.end();return}
 roll();
 const api=req.url==='/dados';
 res.writeHead(200,{'Content-Type':(api?'application/json':'text/html')+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
 res.end(api?JSON.stringify({active,totals,points,nic:prev?.nic||'',error}):page)
}
module.exports={sample,update,serve,save,totals,points:()=>points,page};
if(require.main===module){
 fs.rmSync(root+'/collecting',{force:true}); setInterval(save,15000);
 process.on('SIGTERM',()=>{fs.rmSync(root+'/collecting',{force:true});save();process.exit()});
 http.createServer(serve).listen(3000,'0.0.0.0')
}





