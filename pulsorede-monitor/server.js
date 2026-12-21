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
const page=String.raw`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pulso • Rede</title>
<style>
*{box-sizing:border-box}body{background:#091422;color:#eef6ff;font:15px system-ui;margin:0}main{max-width:940px;margin:6vh auto;padding:20px}header,section,footer{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}h1{font-size:24px;margin:0}button{background:#19334a;color:white;padding:10px 14px;border:none;border-radius:10px;cursor:pointer}section{margin:26px 0 18px}strong{font-size:clamp(19px,4vw,38px);display:block;font-variant-numeric:tabular-nums}small,footer,p{color:#acc3d9}canvas{width:100%;height:38vh;min-height:150px;background:linear-gradient(#163951,#0b1b2a);border-radius:14px}footer{margin:14px 0}article{flex:1;min-width:130px}#down{color:#4ee7b6}#up{color:#52bdff}#status{font-size:13px}hr{border:0;border-top:1px solid #284056}
</style><main><header><h1>Pulso</h1><div><button id="mode">Barras</button> <button id="unit">Mbps</button></div></header>
<p id="status">Conectando…</p><section><article>↓ Download<strong id="down">—</strong></article><article>↑ Upload<strong id="up">—</strong></article></section>
<canvas id="graph" aria-label="Últimas 60 amostras de tráfego"></canvas><footer><span>Últimos 60 s</span><span>Agora</span></footer><hr>
<section><article>Hoje<strong id="day">—</strong></article><article>Este mês<strong id="month">—</strong></article></section><small>Download + upload · Rede local e internet · Períodos de coleta em UTC</small></main>
<script>
const el=id=>document.getElementById(id),fmt=n=>n.toLocaleString('pt-BR',{maximumFractionDigits:3});
let data,bits=true,bars=true;
function render(){
 if(!data)return;
 const a=data.points,last=a.at(-1),factor=(bits?8:1)/1e6,c=el('graph'),g=c.getContext('2d'),w=c.clientWidth,h=c.clientHeight,d=devicePixelRatio;
 c.width=w*d;c.height=h*d;g.scale(d,d);
 const top=Math.max(.01,...a.flat().map(v=>v*factor))*1.08;
 g.fillStyle='#c7dbeb';g.strokeStyle='#94bddd55';g.setLineDash([2,4]);
 for(let j=0;j<5;j++){let y=15+j*(h-20)/5;g.fillText(fmt(top*(5-j)/5),7,y);g.beginPath();g.moveTo(55,y);g.lineTo(w,y);g.stroke()}
 g.setLineDash([]);
 ['down','up'].forEach((id,k)=>{
 el(id).textContent=last?fmt(last[k]*factor)+' '+el('unit').textContent:'—';
 g.fillStyle=g.strokeStyle=k?'#52bdff':'#4ee7b6';g.lineWidth=2;g.beginPath();
 const step=(w-62)/60;
 a.forEach((p,i)=>{let x=55+(60-a.length+i)*step,y=h-p[k]*factor/top*(h-15);if(bars)g.fillRect(x+k*step/2,y,step*.42,h-y);else g.lineTo(x,y)});
 if(!bars)g.stroke()
 });
 for(const id of ['day','month'])el(id).textContent=fmt(data.totals[id]/1e9)+' GB';
 el('status').textContent=!data.active?'Coleta desligada · Abra novamente pelo ícone do Umbrel para iniciar.':data.error||data.nic+' · '+(last?'Ao vivo':'Aguardando amostra');
}
el('unit').onclick=()=>{bits=!bits;el('unit').textContent=bits?'Mbps':'MB/s';render()};
el('mode').onclick=()=>{bars=!bars;el('mode').textContent=bars?'Barras':'Linhas';render()};
onresize=render;
async function refresh(){try{const r=await fetch('/dados',{cache:'no-store',signal:AbortSignal.timeout(4000)});data=await r.json();render()}catch{data=null;el('status').textContent='Sem conexão · dados anteriores';}setTimeout(refresh,1000)}
async function openMonitor(){
 const nav=performance.getEntriesByType('navigation')[0];
 const from=document.referrer?new URL(document.referrer):null;
 const dashboard=from && from.hostname===location.hostname && from.origin!==location.origin && from.pathname==='/';
 if(dashboard && nav?.type==='navigate' && window.top===window.self && !document.prerendering){
 try{
 const r=await fetch('/alternar',{method:'POST',headers:{'X-Pulso':'icon'},cache:'no-store'});
 if(!r.ok)throw Error()
 }catch{el('status').textContent='Não foi possível alternar a coleta. Verifique a sessão do Umbrel.';return}
 }
 refresh()
}
openMonitor()
</script></html>`;
function serve(req,res){
 if(req.url==='/alternar'){
 if(req.method!=='POST'||req.headers['x-pulso']!=='icon'||(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')){res.writeHead(403);res.end();return}
 toggle();res.writeHead(204);res.end();return
 }
 if(req.method!=='GET'||!['/','/dados'].includes(req.url.split('?')[0])){res.writeHead(404);res.end();return}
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



