const WORKER_URL='https://cng-player.leandrinho-017.workers.dev';
const memoryStorage={};
function safeGetItem(k){try{return window.localStorage.getItem(k)}catch(e){return Object.prototype.hasOwnProperty.call(memoryStorage,k)?memoryStorage[k]:null}}
function safeSetItem(k,v){const s=String(v);memoryStorage[k]=s;try{window.localStorage.setItem(k,s)}catch(e){}}
function safeRemoveItem(k){delete memoryStorage[k];try{window.localStorage.removeItem(k)}catch(e){}}
function loadWatchProgressMap(){const r=safeGetItem('cng_watch_progress');if(!r)return{};try{const p=JSON.parse(r);return p&&typeof p==='object'?p:{}}catch(e){return{}}}
function saveWatchProgressMap(m){safeSetItem('cng_watch_progress',JSON.stringify(m))}
let watchProgressMap=loadWatchProgressMap();
function getItemTitle(i){return typeof i==='string'?i:i.title}
function loadHistory(){try{const p=JSON.parse(safeGetItem('cng_history')||'[]');return Array.isArray(p)?p:[]}catch(e){return[]}}
function saveHistory(h){safeSetItem('cng_history',JSON.stringify(h.slice(0,200)))}
function recordHistory(item,section){if(!item)return;const url=typeof item==='object'&&item.url?item.url.trim():'';const title=getItemTitle(item);let h=loadHistory().filter(x=>!(x.section===section&&x.title===title&&(x.url||'')===url));h.unshift({title,logo:typeof item==='object'?item.logo||'':'',url,section,updatedAt:Date.now()});saveHistory(h)}
function getHistoryItems(section){return loadHistory().filter(x=>x.section===section)}
function isInHistory(item,section){const title=getItemTitle(item),url=typeof item==='object'&&item.url?item.url.trim():'';return loadHistory().some(x=>x.section===section&&(url?(x.url||'')===url:normalizeSeriesName(x.title)===normalizeSeriesName(title)))}
function removeHistoryItem(item,section){const title=getItemTitle(item),url=typeof item==='object'&&item.url?item.url.trim():'';saveHistory(loadHistory().filter(x=>!(x.section===section&&(url?(x.url||'')===url:normalizeSeriesName(x.title)===normalizeSeriesName(title)))))}
function loadFavorites(){try{const p=JSON.parse(safeGetItem('cng_favorites')||'[]');return Array.isArray(p)?p:[]}catch(e){return[]}}
function saveFavorites(f){safeSetItem('cng_favorites',JSON.stringify(f.slice(0,500)))}
function getFavoriteItems(section){return loadFavorites().filter(x=>x.section===section)}
function isFavorite(item,section){const title=getItemTitle(item),url=typeof item==='object'&&item.url?item.url.trim():'';return loadFavorites().some(x=>x.section===section&&x.title===title&&(x.url||'')===url)}
function toggleFavorite(item,section){const title=getItemTitle(item),url=typeof item==='object'&&item.url?item.url.trim():'';let f=loadFavorites();if(isFavorite(item,section))f=f.filter(x=>!(x.section===section&&x.title===title&&(x.url||'')===url));else f.unshift({title,logo:typeof item==='object'?item.logo||'':'',url,section,_seriesId:typeof item==='object'?item._seriesId||null:null,updatedAt:Date.now()});saveFavorites(f);return isFavorite(item,section)}
function getItemProgressPercent(item){if(currentSectionKey==='live')return 0;const url=typeof item==='object'&&item.url?item.url.trim():'';const e=watchProgressMap[`${currentSectionKey}|${getItemTitle(item).toLowerCase()}|${url}`];if(!e)return 0;if(e.completed)return 100;if(e.duration>0)return Math.max(0,Math.min(100,Math.round(e.currentTime/e.duration*100)));return 0}
function recordPlaybackProgress(item,ct,dur,mark=false){if(!item||playerSectionMode==='live')return;const url=typeof item==='object'&&item.url?item.url.trim():'';const key=`${playerSectionMode}|${getItemTitle(item).toLowerCase()}|${url}`;const cur=ct>0?ct:0;const d=dur>0?dur:0;const completed=Boolean(mark||(d>0&&cur>=d-15));if(cur<=1&&!completed)return;watchProgressMap[key]={currentTime:completed?d:cur,duration:d,completed,updatedAt:Date.now()};const ks=Object.keys(watchProgressMap);if(ks.length>500)ks.sort((a,b)=>(watchProgressMap[a].updatedAt||0)-(watchProgressMap[b].updatedAt||0)).slice(0,ks.length-500).forEach(k=>delete watchProgressMap[k]);saveWatchProgressMap(watchProgressMap)}
function initDeviceIdentity(){let mac=safeGetItem('cng_device_mac'),key=safeGetItem('cng_device_key');if(!mac||!key){const h='0123456789ABCDEF',p=[];for(let i=0;i<6;i++)p.push(h[Math.floor(Math.random()*16)]+h[Math.floor(Math.random()*16)]);mac=p.join(':');key=String(Math.floor(100000+Math.random()*900000));safeSetItem('cng_device_mac',mac);safeSetItem('cng_device_key',key)}const a=document.getElementById('device-mac'),b=document.getElementById('device-key');if(a)a.textContent=mac;if(b)b.textContent=key}
function getDefaultSettings(){const n=new Date(),x=new Date(n.getTime()+30*864e5),f=d=>d.toLocaleDateString('pt-BR');return{status:'Ativo / Teste',registeredAt:f(n),expiresAt:f(x),pin:'0000',adultLocked:true,playlists:[]}}
function loadSettings(){const r=safeGetItem('cng_settings');if(!r){const d=getDefaultSettings();saveSettings(d);return d}try{return{...getDefaultSettings(),...JSON.parse(r)}}catch(e){return getDefaultSettings()}}
function saveSettings(s){safeSetItem('cng_settings',JSON.stringify(s))}
let appSettings=loadSettings(),unlockedAdultSession=false,cachedLightningCanvas=null;
function createLightningPoints(x1,y1,x2,y2,disp,det){if(disp<det)return[{x:x1,y:y1},{x:x2,y:y2}];const mx=(x1+x2)/2+(Math.random()-.5)*disp,my=(y1+y2)/2+(Math.random()-.5)*disp;return createLightningPoints(x1,y1,mx,my,disp/1.85,det).slice(0,-1).concat(createLightningPoints(mx,my,x2,y2,disp/1.85,det))}
function strokeBolt(c,pts,glow,core,w,blur,a){if(pts.length<2)return;c.save();c.globalCompositeOperation='lighter';c.lineCap='round';c.lineJoin='round';[[a*.5,glow,w*2.5,blur],[a,core,w,blur*.6]].forEach(([al,col,lw,bl])=>{c.globalAlpha=al;c.strokeStyle=col;c.shadowColor=glow;c.shadowBlur=bl;c.lineWidth=lw;c.beginPath();c.moveTo(pts[0].x,pts[0].y);for(let i=1;i<pts.length;i++)c.lineTo(pts[i].x,pts[i].y);c.stroke()});c.restore()}
function buildLightningCache(w,h){if(!w||!h)return null;const o=document.createElement('canvas');o.width=w;o.height=h;const c=o.getContext('2d');if(!c)return null;let g=c.createRadialGradient(w*.16,h*.45,10,w*.16,h*.45,w*.34);g.addColorStop(0,'rgba(0,155,235,.18)');g.addColorStop(1,'rgba(0,155,235,0)');c.fillStyle=g;c.fillRect(0,0,w,h);g=c.createRadialGradient(w*.84,h*.45,10,w*.84,h*.45,w*.34);g.addColorStop(0,'rgba(155,30,235,.19)');g.addColorStop(1,'rgba(155,30,235,0)');c.fillStyle=g;c.fillRect(0,0,w,h);const bolts=[[-20,h*.36,w*.48,h*.31,95,1.65,.88,'#00b7ff','#dff8ff',1],[-10,h*.52,w*.42,h*.47,80,1.25,.72,'#00b7ff','#dff8ff',1],[w*.05,h*.24,w*.36,h*.22,65,.95,.52,'#00b7ff','#dff8ff',1],[w+20,h*.34,w*.51,h*.32,95,1.65,.88,'#b429ff','#f7dcff',-1],[w+10,h*.51,w*.56,h*.46,80,1.25,.72,'#b429ff','#f7dcff',-1],[w*.95,h*.22,w*.62,h*.21,65,.95,.52,'#b429ff','#f7dcff',-1]];bolts.forEach(([x1,y1,x2,y2,disp,wd,a,glow,core,dir])=>{const pts=createLightningPoints(x1,y1,x2,y2,disp,5);strokeBolt(c,pts,glow,core,wd,20,a);for(let r=0;r<3;r++){const p=pts[Math.floor(pts.length*(.25+r*.22))];if(p)strokeBolt(c,createLightningPoints(p.x,p.y,p.x+dir*w*(.08+Math.random()*.08),p.y+(Math.random()-.5)*h*.22,45,5),glow,core,wd*.55,13,a*.65)}});return o}
function renderLightning(force=false){const cv=document.getElementById('lightning-canvas');if(!cv)return;const w=innerWidth,h=innerHeight;if(!w||!h)return;cv.width=w;cv.height=h;const c=cv.getContext('2d');if(!c)return;if(!cachedLightningCanvas||force||cachedLightningCanvas.width!==w||cachedLightningCanvas.height!==h)cachedLightningCanvas=buildLightningCache(w,h);if(cachedLightningCanvas){c.clearRect(0,0,w,h);c.drawImage(cachedLightningCanvas,0,0)}}
const defaultCatalogData={live:{badge:'TV ao vivo',categories:[{name:'FAVORITOS',items:[]},{name:'HISTÓRICO',items:[]},{name:'CANAIS | ABERTOS',items:['Globo HD','SBT HD','Record TV','Band HD']}]},movies:{badge:'Filmes',categories:[{name:'FAVORITOS',items:[]},{name:'HISTÓRICO',items:[]},{name:'FILMES | AÇÃO',items:['Operação Dumbo','Rebelião']},{name:'FILMES | ADULTOS (+18)',adult:true,items:['Conteúdo Restrito 01']}]},series:{badge:'Séries',categories:[{name:'FAVORITOS',items:[]},{name:'HISTÓRICO',items:[]},{name:'SÉRIES | EM ALTA',items:['A Fronteira','Cidade Oculta']}]}};
let activeCatalogData=null,lastLoadStats={live:0,movies:0,series:0,sourceName:''},isLoadingPlaylist=false;
let remoteMode=false,deviceInfo=null,remoteSearch=null,remoteLoadingKey='';
let xtreamMode=false,xtream=null,xtreamSearchCache={},xtreamInfo=null;
function updateStatusText(loaded){const s=document.getElementById('status-text');if(!s)return;if(loaded&&activeCatalogData&&xtreamInfo&&xtreamInfo.expDateText)s.textContent='Válido até: '+xtreamInfo.expDateText;else if(loaded&&activeCatalogData)s.textContent='Ativo: '+lastLoadStats.sourceName;else s.textContent='Período de teste encerrado'}
function getCurrentCatalog(){return activeCatalogData||defaultCatalogData}
function isAdultCategory(cat){if(!cat)return false;if(cat.adult)return true;const u=String(cat.name||'').toUpperCase();return u.includes('ADULT')||u.includes('+18')||u.includes('XXX')}
function detectSectionForEntry(group,title,url){const g=String(group||'').toLowerCase(),u=String(url||'').toLowerCase();const ep=/\bs\d{1,2}\s*e\d{1,3}\b/i.test(title)||/\b\d{1,2}\s*x\s*\d{1,3}\b/.test(title);if(u.includes('/series/')||u.includes('/serie/'))return'series';if(u.includes('/movie/')||u.includes('/movies/')||u.includes('/filme/'))return'movies';if(u.includes('/live/'))return'live';if(ep)return'series';if(/(^|[\|\-\s])(séries|series|série|serie|temporadas?)([\|\-\s]|$)/.test(g))return'series';if(/(^|[\|\-\s])(filmes|filme|movies|movie|cinema|lançamentos|lancamentos)([\|\-\s]|$)/.test(g))return'movies';if(/(canais|canal|tv ao vivo|ao vivo|live|abertos|esportes|notícias|noticias|infantil|música|musica)/.test(g))return'live';if(/\.(mp4|mkv|avi|mov)(\?.*)?$/.test(u))return'movies';return'live'}
function yieldToUI(){return new Promise(r=>setTimeout(r,0))}
function getCapacitorHttpPlugin(){try{const cap=window.Capacitor;if(cap&&cap.isNativePlatform&&cap.isNativePlatform()&&cap.Plugins&&cap.Plugins.CapacitorHttp)return cap.Plugins.CapacitorHttp}catch(e){}return null}
async function fetchNativeCapacitorHttp(url,timeoutMs=120000){const p=getCapacitorHttpPlugin();if(!p)return null;const r=await p.get({url,headers:{'User-Agent':'IPTVSmartersPlayer',Accept:'*/*'},connectTimeout:timeoutMs,readTimeout:timeoutMs});if(r&&r.status&&(r.status<200||r.status>=300))throw new Error('HTTP '+r.status);return r&&r.data!=null?String(r.data):''}
function catalogFromSections(s){const b=(badge,m)=>({badge,categories:[{name:'FAVORITOS',items:[]},{name:'HISTÓRICO',items:[]},...Array.from(m.values()).filter(c=>c.name!=='FAVORITOS'&&c.name!=='HISTÓRICO')]});return{live:b('TV ao vivo',s.live),movies:b('Filmes',s.movies),series:b('Séries',s.series)}}
function deviceMac(){return safeGetItem('cng_device_mac')||''}
function deviceKey(){return safeGetItem('cng_device_key')||''}
async function workerJson(path,options,tentativas=3){let ultimoErro=null;for(let i=0;i<tentativas;i++){try{const resp=await fetch(WORKER_URL+path,options);const data=await resp.json().catch(()=>({}));if(!resp.ok||data.ok===false)throw new Error(data.error||('HTTP '+resp.status));return data}catch(err){ultimoErro=err;if(i<tentativas-1)await new Promise(r=>setTimeout(r,800*(i+1)))}}throw ultimoErro}
function workerPostUpload(corpo){return workerJson('/upload-catalog',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mac:deviceMac(),chave:deviceKey(),...corpo})})}
function showSync(etapa,pct,detalhe){const o=document.getElementById('sync-overlay');if(!o)return;o.classList.remove('hidden');const p=Math.max(0,Math.min(100,Math.round(pct||0)));const e1=document.getElementById('sync-stage'),e2=document.getElementById('sync-bar'),e3=document.getElementById('sync-percent'),e4=document.getElementById('sync-detail'),e5=document.getElementById('sync-retry');if(e1)e1.textContent=etapa;if(e2)e2.style.width=p+'%';if(e3)e3.textContent=p+'%';if(e4)e4.textContent=detalhe||'';if(e5)e5.classList.add('hidden')}
function hideSync(){const o=document.getElementById('sync-overlay');if(o)o.classList.add('hidden')}
function syncError(msg){const o=document.getElementById('sync-overlay');if(!o)return;o.classList.remove('hidden');const e1=document.getElementById('sync-stage'),e4=document.getElementById('sync-detail'),e5=document.getElementById('sync-retry');if(e1)e1.textContent=/expirada/i.test(msg||'')?'Lista expirada':'Não foi possível carregar a lista';if(e4)e4.textContent=msg||'Erro desconhecido';if(e5){e5.textContent='Entrar mesmo assim';e5.classList.remove('hidden');e5.onclick=hideSync}}
function abrirBancoLocal(){return new Promise((resolve,reject)=>{try{const req=indexedDB.open('cngplayer',1);req.onupgradeneeded=()=>{req.result.createObjectStore('cache')};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)}catch(e){reject(e)}})}
async function salvarCacheLocal(dados){try{const db=await abrirBancoLocal();await new Promise((resolve,reject)=>{const tx=db.transaction('cache','readwrite');tx.objectStore('cache').put(dados,'catalogo');tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)});db.close()}catch(e){}}
async function lerCacheLocal(){try{const db=await abrirBancoLocal();const dados=await new Promise((resolve,reject)=>{const req=db.transaction('cache').objectStore('cache').get('catalogo');req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>reject(req.error)});db.close();return dados}catch(e){return null}}
function catalogoDoCache(cache){const montar=(badge,cats)=>({badge,categories:[{name:'FAVORITOS',items:[]},{name:'HISTÓRICO',items:[]},...(cats||[])]});return{live:montar('TV ao vivo',cache.secoes.live),movies:montar('Filmes',cache.secoes.movies),series:montar('Séries',cache.secoes.series)}}
function mapRemoteItem(it){return{title:it.titulo||it.title||'Sem título',logo:it.logo||'',url:it.stream_url||it.url||''}}
function parseXtream(url){try{const u=new URL(url);const user=u.searchParams.get('username'),pass=u.searchParams.get('password');if(!user||!pass)return null;const base=u.origin+u.pathname.replace(/\/(get|player_api)\.php$/i,'');return{base,user,pass}}catch(e){return null}}
async function xtreamApi(action,extra=''){
 const url=`${xtream.base}/player_api.php?username=${encodeURIComponent(xtream.user)}&password=${encodeURIComponent(xtream.pass)}${action?'&action='+action:''}${extra}`;
 const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),30000);
 try{const resp=await fetch(url,{signal:ctrl.signal});if(!resp.ok)throw new Error('HTTP '+resp.status);return await resp.json()}
 catch(err){const txt=await fetchNativeCapacitorHttp(url,30000).catch(()=>null);if(txt==null)throw err;return JSON.parse(txt)}
 finally{clearTimeout(timer)}
}
function mapXtreamItem(it,tipo){
 const nome=it.name||it.title||'Sem título';
 if(tipo==='live')return{title:nome,logo:it.stream_icon||'',url:it.direct_source||`${xtream.base}/live/${encodeURIComponent(xtream.user)}/${encodeURIComponent(xtream.pass)}/${it.stream_id}.m3u8`};
 if(tipo==='movies')return{title:nome,logo:it.stream_icon||it.cover||'',url:it.direct_source||`${xtream.base}/movie/${encodeURIComponent(xtream.user)}/${encodeURIComponent(xtream.pass)}/${it.stream_id}.${it.container_extension||'mp4'}`};
 return{title:nome,logo:it.cover||it.stream_icon||'',url:'',_seriesId:it.series_id};
}
async function contarCategoriasBackground(){
 await new Promise(r=>setTimeout(r,2500));
 const acoes={live:'get_live_streams',movies:'get_vod_streams',series:'get_series'};
 for(const tipo of['live','movies','series']){
  if(!xtreamMode||!activeCatalogData)return;
  try{
   const lista=await xtreamApi(acoes[tipo]);
   if(!Array.isArray(lista))continue;
   xtreamSearchCache[tipo]=lista.map(it=>mapXtreamItem(it,tipo));
   const contagem={};
   lista.forEach(it=>{const c=String(it.category_id);contagem[c]=(contagem[c]||0)+1});
   activeCatalogData[tipo].categories.forEach(cat=>{if(cat.xtream&&cat.total==null)cat.total=contagem[String(cat.catId)]||0});
   if(activeScreen==='catalog'&&currentSectionKey===tipo&&!seriesEpisodeView&&!detailView)renderCategories();
  }catch(e){}
  await new Promise(r=>setTimeout(r,800));
 }
}
async function loadXtreamCatalog(playlistObj){
 showSync('Sincronizando catálogo...',15,'Carregando categorias...');
 const [auth,liveCats,movieCats,seriesCats]=await Promise.all([
  xtreamApi('').catch(()=>null),
  xtreamApi('get_live_categories').catch(()=>[]),
  xtreamApi('get_vod_categories').catch(()=>[]),
  xtreamApi('get_series_categories').catch(()=>[])
 ]);
 const info=auth&&auth.user_info?auth.user_info:null;
 if(info){
  const exp=info.exp_date?Number(info.exp_date)*1000:0;
  xtreamInfo={status:info.status||'',expDateText:exp?new Date(exp).toLocaleDateString('pt-BR'):''};
  if(String(info.status||'').toLowerCase()==='expired'||(exp&&exp<Date.now()))throw new Error('Lista expirada. Entre em contato com o seu revendedor para renovar.');
  if(info.auth===0||info.auth==='0')throw new Error('Lista expirada. Entre em contato com o seu revendedor para renovar.');
 }else xtreamInfo=null;
 showSync('Sincronizando catálogo...',80,'Organizando categorias...');
 const montar=(badge,lista,tipo)=>({badge,categories:[{name:'FAVORITOS',items:[]},{name:'HISTÓRICO',items:[]},...(Array.isArray(lista)?lista:[]).map(c=>({name:String(c.category_name||'GERAL').toUpperCase(),catId:c.category_id,tipo,remote:true,xtream:true,items:[],pageLoaded:0,totalPages:1,total:null,adult:isAdultCategory({name:c.category_name})}))]});
 const resultado={live:montar('TV ao vivo',liveCats,'live'),movies:montar('Filmes',movieCats,'movies'),series:montar('Séries',seriesCats,'series')};
 const totalCats=(resultado.live.categories.length-2)+(resultado.movies.categories.length-2)+(resultado.series.categories.length-2);
 if(totalCats===0)throw new Error('Lista expirada. Entre em contato com o seu revendedor para renovar.');
 activeCatalogData=resultado;xtreamMode=true;remoteMode=false;remoteSearch=null;xtreamSearchCache={};
 lastLoadStats={live:resultado.live.categories.length-2,movies:resultado.movies.categories.length-2,series:resultado.series.categories.length-2,sourceName:playlistObj.name};
 showSync('Sincronização concluída!',100,`${lastLoadStats.live} categorias de TV • ${lastLoadStats.movies} de filmes • ${lastLoadStats.series} de séries`);
 setTimeout(hideSync,500);
 contarCategoriasBackground();
 return{ok:true,counts:lastLoadStats,message:`"${playlistObj.name}" sincronizado: ${totalCats} categorias.`};
}
async function ensureXtreamCategory(cat){
 if(!cat||cat.pageLoaded>=1)return false;
 const acoes={live:'get_live_streams',movies:'get_vod_streams',series:'get_series'};
 const lista=await xtreamApi(acoes[cat.tipo],'&category_id='+encodeURIComponent(cat.catId));
 cat.items=(Array.isArray(lista)?lista:[]).map(it=>mapXtreamItem(it,cat.tipo));
 cat.total=cat.items.length;cat.pageLoaded=1;
 return true;
}
async function loadRemoteCatalog(sourceName){
 const secoes={live:'TV ao vivo',movies:'Filmes',series:'Séries'},resultado={},counts={live:0,movies:0,series:0};
 for(const tipo of Object.keys(secoes)){
  const data=await workerJson('/catalog?mac='+encodeURIComponent(deviceMac())+'&tipo='+tipo);
  const cats=(data.categorias||[]).map(c=>({name:c.nome,slug:c.slug,tipo:c.tipo||tipo,total:c.total||0,remote:true,items:[],pageLoaded:0,totalPages:Math.max(1,Math.ceil((c.total||0)/30)),adult:isAdultCategory({name:c.nome})}));
  cats.forEach(c=>counts[tipo]+=c.total);
  resultado[tipo]={badge:secoes[tipo],categories:[{name:'FAVORITOS',items:[]},{name:'HISTÓRICO',items:[]},...cats]};
 }
 activeCatalogData=resultado;remoteMode=true;xtreamMode=false;remoteSearch=null;
 lastLoadStats={...counts,sourceName:sourceName||lastLoadStats.sourceName||'CineGold'};
 return counts;
}
async function ensureRemoteCategoryPage(cat){
 if(!cat||!cat.remote||cat.pageLoaded>=cat.totalPages)return false;
 if(cat.xtream)return ensureXtreamCategory(cat);
 const proxima=cat.pageLoaded+1;
 const data=await workerJson('/catalog?mac='+encodeURIComponent(deviceMac())+'&tipo='+encodeURIComponent(cat.tipo)+'&cat='+encodeURIComponent(cat.name)+'&page='+proxima);
 (data.itens||[]).forEach(it=>cat.items.push(mapRemoteItem(it)));
 cat.pageLoaded=proxima;cat.totalPages=data.total_pages||cat.totalPages;cat.total=data.total_itens!=null?data.total_itens:cat.total;
 return true;
}
async function ensureRemoteCategoryAll(cat){while(cat&&cat.remote&&cat.pageLoaded<cat.totalPages){await ensureRemoteCategoryPage(cat);await yieldToUI()}}
async function loadPlaylistIntoCatalog(playlistObj,onProgress,opcoes={}){
 if(!playlistObj||!playlistObj.url){activeCatalogData=null;remoteMode=false;xtreamMode=false;lastLoadStats={live:0,movies:0,series:0,sourceName:''};return{ok:false,message:'Nenhuma fonte configurada.'}}
 if(isLoadingPlaylist)return{ok:false,message:'Carregamento em andamento...'};
 isLoadingPlaylist=true;
 const silencioso=Boolean(opcoes.silencioso);
 const mostrar=(e,p,d)=>{if(!silencioso)showSync(e,p,d)};
 const parsed=parseXtream(playlistObj.url);
 if(parsed){
  xtream=parsed;
  try{const r=await loadXtreamCatalog(playlistObj);isLoadingPlaylist=false;if(onProgress)onProgress(100,lastLoadStats);return r}
  catch(err){
   if(/expirada/i.test(err.message||'')){isLoadingPlaylist=false;if(!silencioso)syncError(err.message);throw err}
   const cache=await lerCacheLocal();
   if(cache&&cache.url===playlistObj.url&&cache.secoes){activeCatalogData=catalogoDoCache(cache);xtreamMode=false;remoteMode=false;lastLoadStats={...cache.counts,sourceName:playlistObj.name};isLoadingPlaylist=false;if(!silencioso)hideSync();return{ok:true,counts:lastLoadStats,message:'Sem contato com o servidor, usando cópia salva no aparelho.'}}
   isLoadingPlaylist=false;if(!silencioso)syncError('Não foi possível conectar. Verifique a internet e tente de novo.');throw err;
  }
 }
 xtreamMode=false;
 mostrar('Sincronizando catálogo...',0,'Verificando servidor...');
 let uploadId=null,uploadErro=null;
 try{
  const start=await workerPostUpload({acao:'start',forcar:Boolean(opcoes.forcar)});
  if(start.ja_existe){
   try{await loadRemoteCatalog(playlistObj.name);isLoadingPlaylist=false;if(!silencioso)hideSync();return{ok:true,counts:lastLoadStats,message:'Catálogo já estava salvo no servidor.'}}catch(e){}
  }
  uploadId=start.upload_id||null;
 }catch(e){uploadErro=e}
 const sections={live:new Map(),movies:new Map(),series:new Map()},counts={live:0,movies:0,series:0},vistos=new Set();
 let pacote=[],pendingMeta=null,ultimoAviso=0,bytesRecebidos=0,bytesTotal=0,downloadConcluido=false;
 let uploadChain=Promise.resolve(),totalEnviado=0;
 const totalLido=()=>counts.live+counts.movies+counts.series;
 const enfileirarPacote=lista=>{if(!uploadId||!lista.length||uploadErro)return;const copia=lista.slice();uploadChain=uploadChain.then(async()=>{try{const r=await workerPostUpload({acao:'batch',upload_id:uploadId,itens:copia});totalEnviado=r.total_recebido!=null?r.total_recebido:totalEnviado+copia.length;if(downloadConcluido&&totalLido()>0)mostrar('Salvando no servidor...',Math.min(99,totalEnviado/totalLido()*100),`${totalEnviado} de ${totalLido()} itens salvos`)}catch(err){uploadErro=err}})};
 const processarLinha=raw=>{const line=String(raw||'').trim();if(!line)return;
  if(line.startsWith('#EXTINF:')){const gm=line.match(/group-title="([^"]*)"/i),lm=line.match(/tvg-logo="([^"]*)"/i);let ci=line.lastIndexOf('",');const titulo=ci!==-1?line.slice(ci+2).trim():(line.indexOf(',')!==-1?line.slice(line.indexOf(',')+1).trim():'Sem título');pendingMeta={title:titulo||'Sem título',group:((gm&&gm[1])||'').trim()||'GERAL',logo:((lm&&lm[1])||'').trim()}}
  else if(!line.startsWith('#')&&pendingMeta){const sec=detectSectionForEntry(pendingMeta.group,pendingMeta.title,line),gu=pendingMeta.group.toUpperCase(),chave=sec+'|'+line;if(vistos.has(chave)){pendingMeta=null;return}vistos.add(chave);if(!sections[sec].has(gu))sections[sec].set(gu,{name:gu,adult:isAdultCategory({name:gu}),items:[]});const item={title:pendingMeta.title,logo:pendingMeta.logo,url:line};sections[sec].get(gu).items.push(item);counts[sec]++;pacote.push({...item,categoria:gu,tipo:sec});if(pacote.length>=500){enfileirarPacote(pacote);pacote=[]}pendingMeta=null}};
 const avisar=forcar=>{const agora=Date.now();if(!forcar&&agora-ultimoAviso<300)return;ultimoAviso=agora;if(!remoteMode)activeCatalogData=catalogFromSections(sections);lastLoadStats={...counts,sourceName:playlistObj.name};const pct=bytesTotal>0?Math.min(95,bytesRecebidos/bytesTotal*95):Math.min(95,Math.round(100*(1-Math.exp(-totalLido()/15000))));mostrar('Baixando lista...',pct,`${counts.live} TV • ${counts.movies} filmes • ${counts.series} séries`);if(onProgress)onProgress(Math.round(pct),counts)};
 try{
  const resp=await fetch(playlistObj.url);
  if(!resp.ok)throw new Error('HTTP '+resp.status);
  bytesTotal=Number(resp.headers.get('content-length'))||0;
  if(!resp.body||!resp.body.getReader)throw new Error('Sem leitura em fluxo');
  const reader=resp.body.getReader(),decoder=new TextDecoder('utf-8');let buffer='';
  while(true){const{done,value}=await reader.read();if(done)break;bytesRecebidos+=value.byteLength;buffer+=decoder.decode(value,{stream:true});const linhas=buffer.split(/\r?\n/);buffer=linhas.pop()||'';linhas.forEach(processarLinha);avisar(false);await yieldToUI()}
  if(buffer.trim())processarLinha(buffer);
 }catch(err){
  if(totalLido()===0&&!/^HTTP /.test(err.message||'')){const txt=await fetchNativeCapacitorHttp(playlistObj.url,120000);if(txt==null){isLoadingPlaylist=false;if(!silencioso)syncError(err.message);throw err}String(txt).split(/\r?\n/).forEach(processarLinha)}
  else if(totalLido()===0){isLoadingPlaylist=false;if(!silencioso)syncError(err.message);throw err}
 }
 downloadConcluido=true;
 enfileirarPacote(pacote);pacote=[];
 const total=totalLido();
 if(total>0){
  salvarCacheLocal({fonte:playlistObj.name,url:playlistObj.url,atualizadoEm:Date.now(),counts,secoes:{live:[...sections.live.values()],movies:[...sections.movies.values()],series:[...sections.series.values()]}});
  safeSetItem('cng_lista_transferida',playlistObj.url);
 }
 mostrar('Salvando no servidor...',total>0?Math.min(99,totalEnviado/total*100):0,`${totalEnviado} de ${total} itens salvos`);
 await uploadChain;
 let transferiu=false,erroFinal=uploadErro;
 if(uploadId&&total>0&&!uploadErro){
  const esperado=totalEnviado>0?totalEnviado:total;
  try{await workerPostUpload({acao:'finish',upload_id:uploadId,total_esperado:esperado});transferiu=true}
  catch(err){erroFinal=err;try{await workerPostUpload({acao:'finish',upload_id:uploadId,total_esperado:esperado});transferiu=true}catch(e){erroFinal=e}}
 }
 if(uploadId&&!transferiu){try{await workerPostUpload({acao:'abort',upload_id:uploadId})}catch(e){}}
 isLoadingPlaylist=false;
 if(total===0){if(!silencioso)syncError('Nenhuma mídia encontrada na lista.');return{ok:false,message:'Nenhuma mídia encontrada.'}}
 avisar(true);if(onProgress)onProgress(100,counts);
 if(transferiu){mostrar('Sincronização concluída!',100,`${counts.live} TV • ${counts.movies} filmes • ${counts.series} séries`);try{await loadRemoteCatalog(playlistObj.name)}catch(e){remoteMode=false;activeCatalogData=catalogFromSections(sections)}if(!silencioso)setTimeout(hideSync,700)}
 else{remoteMode=false;activeCatalogData=catalogFromSections(sections);if(!silencioso)syncError((erroFinal&&erroFinal.message)||'O servidor não confirmou o salvamento.')}
 return{ok:true,counts:lastLoadStats,message:`"${playlistObj.name}" carregado: ${counts.live} TV, ${counts.movies} filmes e ${counts.series} séries.`+(transferiu?' Salvo no servidor.':' Não foi salvo no servidor.')};
}
async function autoLoadPrimaryPlaylist(){
 try{
  const data=await workerJson('/device?mac='+encodeURIComponent(deviceMac()),null,1);
  deviceInfo=data.usuario||null;
 }catch(e){deviceInfo=null}
 if(deviceInfo&&deviceInfo.lista_m3u8){
  if(deviceInfo.status&&deviceInfo.status!=='ativo'){activeCatalogData=null;remoteMode=false;xtreamMode=false;return false}
  const fonte={name:deviceInfo.nome_cliente||'CineGold',url:deviceInfo.lista_m3u8};
  try{const r=await loadPlaylistIntoCatalog(fonte);return Boolean(r&&r.ok)}catch(e){return false}
 }
 const p=appSettings.playlists[0];
 if(!p||!p.url){activeCatalogData=null;remoteMode=false;xtreamMode=false;lastLoadStats={live:0,movies:0,series:0,sourceName:''};return false}
 try{const r=await loadPlaylistIntoCatalog(p);return Boolean(r&&r.ok)}catch(e){return false}
}
const modalOverlay=document.getElementById('modal-overlay'),modalBox=document.getElementById('modal-box');
function closeModal(){modalOverlay.classList.add('hidden');modalBox.innerHTML=''}
function openConfirmModal(t,m,ok){modalBox.innerHTML=`<h3>${t}</h3><p>${m}</p><div class="modal-actions"><button id="modal-cancel" class="back-btn">Cancelar</button><button id="modal-ok" class="btn-danger">Confirmar</button></div>`;modalOverlay.classList.remove('hidden');document.getElementById('modal-cancel').onclick=closeModal;document.getElementById('modal-ok').onclick=()=>{closeModal();ok()}}
function openPinModal(t,m,ok){modalBox.innerHTML=`<h3>${t}</h3><p>${m}</p><input id="pin-input" class="input-dark" type="password" maxlength="4" inputmode="numeric" placeholder="••••" style="width:100%;letter-spacing:8px;text-align:center"><p id="pin-error" style="color:#ff8a9b;font-size:.82rem;margin-top:8px"></p><div class="modal-actions"><button id="modal-cancel" class="back-btn">Cancelar</button><button id="modal-ok" class="btn-primary">Entrar</button></div>`;modalOverlay.classList.remove('hidden');const input=document.getElementById('pin-input');input.focus();const submit=()=>{if(input.value===appSettings.pin){closeModal();ok()}else{document.getElementById('pin-error').textContent='PIN incorreto. Tente novamente (padrão: 0000).';input.value='';input.focus()}};document.getElementById('modal-cancel').onclick=closeModal;document.getElementById('modal-ok').onclick=submit;input.onkeydown=e=>{if(e.key==='Enter')submit()}}
const playerScreen=document.getElementById('player-screen'),videoPlayerEl=document.getElementById('video-player'),playerOverlayEl=document.getElementById('player-overlay'),playerMessageEl=document.getElementById('player-message'),playerTitleEl=document.getElementById('player-title'),playerTypeBadgeEl=document.getElementById('player-type-badge'),playerSeekRowEl=document.getElementById('player-seek-row'),playerCurrentTimeEl=document.getElementById('player-current-time'),playerDurationEl=document.getElementById('player-duration'),playerProgressEl=document.getElementById('player-progress');
const btnPlayerBackEl=document.getElementById('btn-player-back'),btnPlayerPrevEl=document.getElementById('btn-player-prev'),btnPlayerRewindEl=document.getElementById('btn-player-rewind'),btnPlayerPlayPauseEl=document.getElementById('btn-player-playpause'),btnPlayerForwardEl=document.getElementById('btn-player-forward'),btnPlayerNextEl=document.getElementById('btn-player-next');
let playerQueue=[],playerQueueIndex=0,playerSectionMode='movies',playerControlsTimer=null,resumeTargetSeconds=0,lastProgressSaveTs=0,hlsInstance=null;
function destroyHlsInstance(){if(hlsInstance){try{hlsInstance.destroy()}catch(e){}hlsInstance=null}}
function attachMediaSource(url){destroyHlsInstance();videoPlayerEl.pause();videoPlayerEl.removeAttribute('src');videoPlayerEl.load();const fail=()=>{playerMessageEl.textContent='Não foi possível iniciar a reprodução neste ambiente.';playerMessageEl.classList.remove('hidden');updatePlayPauseButton()};if(/\.m3u8(\?.*)?$/i.test(url)&&window.Hls&&Hls.isSupported()&&!videoPlayerEl.canPlayType('application/vnd.apple.mpegurl')){hlsInstance=new Hls({enableWorker:true});hlsInstance.loadSource(url);hlsInstance.attachMedia(videoPlayerEl);hlsInstance.on(Hls.Events.MANIFEST_PARSED,()=>videoPlayerEl.play().catch(fail));hlsInstance.on(Hls.Events.ERROR,(_e,d)=>{if(d&&d.fatal)fail()});return}videoPlayerEl.src=url;const p=videoPlayerEl.play();if(p&&p.catch)p.catch(fail)}
function normalizeSeriesName(t){return String(t||'').replace(/[\[\(].*?[\]\)]/g,' ').replace(/\bs\d{1,2}\s*e\d{1,3}\b.*$/i,'').replace(/\b\d{1,2}\s*x\s*\d{1,3}\b.*$/i,'').replace(/\b(temporada|season|temp)\s*\d{1,2}.*$/i,'').replace(/\b(ep\.?|epis[oó]dio)\s*\d{1,3}.*$/i,'').replace(/[-–—:|]+$/g,'').replace(/\s+/g,' ').trim().toLowerCase()}
function prettySeriesName(t){return String(t||'').replace(/\bs\d{1,2}\s*e\d{1,3}\b.*$/i,'').replace(/\b\d{1,2}\s*x\s*\d{1,3}\b.*$/i,'').replace(/[-–—:|]+$/g,'').replace(/\s+/g,' ').trim()||t}
function parseSeason(t){const m=String(t||'').match(/\bs(\d{1,2})\s*e\d{1,3}\b/i)||String(t||'').match(/\b(\d{1,2})\s*x\s*\d{1,3}\b/)||String(t||'').match(/\b(?:temporada|season|temp)\s*(\d{1,2})\b/i);return m?Number(m[1]):0}
function seasonLabel(n){return n>0?`Temporada ${n}`:'Outros episódios'}
function episodeOrder(t){const m=String(t||'').match(/\bs(\d{1,2})\s*e(\d{1,3})\b/i)||String(t||'').match(/\b(\d{1,2})\s*x\s*(\d{1,3})\b/);return m?Number(m[1])*1000+Number(m[2]):999999}
function sortEpisodes(list){return[...list].sort((a,b)=>episodeOrder(getItemTitle(a))-episodeOrder(getItemTitle(b))||getItemTitle(a).localeCompare(getItemTitle(b)))}
function groupEpisodesBySeason(list){const map=new Map();sortEpisodes(list).forEach(item=>{const s=parseSeason(getItemTitle(item));if(!map.has(s))map.set(s,[]);map.get(s).push(item)});return new Map([...map.entries()].sort((a,b)=>(a[0]===0?999:a[0])-(b[0]===0?999:b[0])))}
function buildSameSeriesQueue(item,list){if(!Array.isArray(list)||!list.length)return[item];const base=normalizeSeriesName(getItemTitle(item));if(!base)return[item];const same=list.filter(e=>normalizeSeriesName(getItemTitle(e))===base);return same.length?sortEpisodes(same):[item]}
function getAllSectionItems(key){const out=[],seen=new Set();getCurrentCatalog()[key].categories.forEach(cat=>{if(cat.name==='FAVORITOS'||cat.name==='HISTÓRICO')return;cat.items.forEach(item=>{const k=getItemTitle(item).toLowerCase()+'|'+(typeof item==='object'?item.url||'':'');if(!seen.has(k)){seen.add(k);out.push(item)}})});return out}
function groupSeriesItems(list){const map=new Map();list.forEach(item=>{const base=normalizeSeriesName(getItemTitle(item))||getItemTitle(item).toLowerCase();if(!map.has(base))map.set(base,{...(typeof item==='object'?item:{title:item}),title:prettySeriesName(getItemTitle(item)),_isSeriesGroup:true,_episodes:[]});map.get(base)._episodes.push(item)});return Array.from(map.values()).map(g=>({...g,_episodes:sortEpisodes(g._episodes)}))}
function getSavedResumeTime(item){if(playerSectionMode==='live')return 0;const url=typeof item==='object'&&item.url?item.url.trim():'';const e=watchProgressMap[`${playerSectionMode}|${getItemTitle(item).toLowerCase()}|${url}`];return e&&!e.completed&&e.currentTime>3?e.currentTime:0}
function formatPlayerTime(s){if(!isFinite(s)||s<0)return'00:00';s=Math.floor(s);const h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60,p=n=>String(n).padStart(2,'0');return h>0?`${h}:${p(m)}:${p(x)}`:`${p(m)}:${p(x)}`}
function hidePlayerControlsNow(){clearTimeout(playerControlsTimer);playerOverlayEl.classList.add('controls-hidden')}
function showPlayerControlsTemporarily(){playerOverlayEl.classList.remove('controls-hidden');clearTimeout(playerControlsTimer);playerControlsTimer=setTimeout(()=>{if(!videoPlayerEl.paused&&!videoPlayerEl.ended)playerOverlayEl.classList.add('controls-hidden')},3500)}
function updatePlayPauseButton(){btnPlayerPlayPauseEl.innerHTML=videoPlayerEl.paused?'&#9654;':'&#10074;&#10074;'}
function updatePlayerModeControls(){const series=playerSectionMode==='series',live=playerSectionMode==='live';playerTypeBadgeEl.textContent=series?'Série':live?'TV ao vivo':'Filme';btnPlayerPrevEl.classList.toggle('hidden',!(series||live));btnPlayerNextEl.classList.toggle('hidden',!(series||live));if(series||live){btnPlayerPrevEl.innerHTML=series?'&#9198; Episódio Anterior':'&#9198; Canal Anterior';btnPlayerNextEl.innerHTML=series?'Próximo Episódio &#9197;':'Próximo Canal &#9197;';btnPlayerPrevEl.disabled=playerQueueIndex<=0;btnPlayerNextEl.disabled=playerQueueIndex>=playerQueue.length-1;btnPlayerPrevEl.style.opacity=btnPlayerPrevEl.disabled?.45:1;btnPlayerNextEl.style.opacity=btnPlayerNextEl.disabled?.45:1}playerSeekRowEl.classList.toggle('hidden',live);btnPlayerRewindEl.classList.toggle('hidden',live);btnPlayerForwardEl.classList.toggle('hidden',live)}
function loadItemIntoPlayer(index){if(!playerQueue[index])return;playerQueueIndex=index;const item=playerQueue[index],url=typeof item==='object'&&item.url?item.url.trim():'';recordHistory(item,playerSectionMode);resumeTargetSeconds=getSavedResumeTime(item);lastProgressSaveTs=0;playerTitleEl.textContent=getItemTitle(item);playerMessageEl.classList.add('hidden');playerProgressEl.value=0;playerCurrentTimeEl.textContent=formatPlayerTime(resumeTargetSeconds);playerDurationEl.textContent='00:00';updatePlayerModeControls();showPlayerControlsTemporarily();if(!url){destroyHlsInstance();videoPlayerEl.pause();videoPlayerEl.removeAttribute('src');videoPlayerEl.load();playerMessageEl.textContent='Nenhuma mídia encontrada para reprodução.';playerMessageEl.classList.remove('hidden');updatePlayPauseButton();return}attachMediaSource(url)}
function openPlayerWithItem(item,list){playerSectionMode=currentSectionKey;let q=Array.isArray(list)&&list.length?list:[item];if(playerSectionMode==='series'&&!seriesEpisodeView&&!remoteMode&&!xtreamMode)q=buildSameSeriesQueue(item,getAllSectionItems('series'));playerQueue=q;activeScreen='player';playerScreen.classList.remove('hidden');loadItemIntoPlayer(Math.max(0,q.indexOf(item)))}
function closePlayer(){const item=playerQueue[playerQueueIndex];if(item&&playerSectionMode!=='live')recordPlaybackProgress(item,videoPlayerEl.currentTime,videoPlayerEl.duration);clearTimeout(playerControlsTimer);destroyHlsInstance();videoPlayerEl.pause();videoPlayerEl.removeAttribute('src');videoPlayerEl.load();playerMessageEl.classList.add('hidden');playerScreen.classList.add('hidden');activeScreen='catalog';renderCategories();renderCategoryItems(false)}
btnPlayerBackEl.onclick=closePlayer;
btnPlayerPlayPauseEl.onclick=()=>{if(videoPlayerEl.paused)videoPlayerEl.play().catch(()=>{});else videoPlayerEl.pause();updatePlayPauseButton();showPlayerControlsTemporarily()};
btnPlayerRewindEl.onclick=()=>{videoPlayerEl.currentTime=Math.max(0,videoPlayerEl.currentTime-10);showPlayerControlsTemporarily()};
btnPlayerForwardEl.onclick=()=>{videoPlayerEl.currentTime=Math.min(isFinite(videoPlayerEl.duration)?videoPlayerEl.duration:videoPlayerEl.currentTime+10,videoPlayerEl.currentTime+10);showPlayerControlsTemporarily()};
btnPlayerPrevEl.onclick=()=>{if(playerQueueIndex>0)loadItemIntoPlayer(playerQueueIndex-1)};
btnPlayerNextEl.onclick=()=>{if(playerQueueIndex<playerQueue.length-1)loadItemIntoPlayer(playerQueueIndex+1)};
playerProgressEl.oninput=()=>{if(videoPlayerEl.duration>0)videoPlayerEl.currentTime=playerProgressEl.value/100*videoPlayerEl.duration;showPlayerControlsTemporarily()};
videoPlayerEl.addEventListener('loadedmetadata',()=>{if(resumeTargetSeconds>0&&videoPlayerEl.duration>resumeTargetSeconds+2){videoPlayerEl.currentTime=resumeTargetSeconds;resumeTargetSeconds=0}});
videoPlayerEl.addEventListener('playing',()=>{playerMessageEl.classList.add('hidden');updatePlayPauseButton();showPlayerControlsTemporarily()});
videoPlayerEl.addEventListener('play',()=>{updatePlayPauseButton();showPlayerControlsTemporarily()});
videoPlayerEl.addEventListener('pause',()=>{updatePlayPauseButton();playerOverlayEl.classList.remove('controls-hidden');const i=playerQueue[playerQueueIndex];if(i&&playerSectionMode!=='live')recordPlaybackProgress(i,videoPlayerEl.currentTime,videoPlayerEl.duration)});
videoPlayerEl.addEventListener('timeupdate',()=>{playerCurrentTimeEl.textContent=formatPlayerTime(videoPlayerEl.currentTime);if(videoPlayerEl.duration>0){playerDurationEl.textContent=formatPlayerTime(videoPlayerEl.duration);playerProgressEl.value=videoPlayerEl.currentTime/videoPlayerEl.duration*100}const now=Date.now(),i=playerQueue[playerQueueIndex];if(i&&playerSectionMode!=='live'&&now-lastProgressSaveTs>=4000){lastProgressSaveTs=now;recordPlaybackProgress(i,videoPlayerEl.currentTime,videoPlayerEl.duration)}});
videoPlayerEl.addEventListener('ended',()=>{const i=playerQueue[playerQueueIndex];if(i&&playerSectionMode!=='live')recordPlaybackProgress(i,videoPlayerEl.duration,videoPlayerEl.duration,true);if(playerSectionMode==='series'&&playerQueueIndex<playerQueue.length-1)loadItemIntoPlayer(playerQueueIndex+1);else{updatePlayPauseButton();playerOverlayEl.classList.remove('controls-hidden')}});
videoPlayerEl.addEventListener('error',()=>{if(!videoPlayerEl.src&&!hlsInstance)return;playerMessageEl.textContent='Nenhuma mídia encontrada para reprodução.';playerMessageEl.classList.remove('hidden');updatePlayPauseButton()});
playerScreen.addEventListener('click',e=>{if(e.target.closest('button,input'))return;if(playerOverlayEl.classList.contains('controls-hidden'))showPlayerControlsTemporarily();else if(!videoPlayerEl.paused)hidePlayerControlsNow()});
const ITEMS_BATCH_SIZE=30;
let activeScreen='home',currentSectionKey='movies',selectedCategoryIndex=2,currentSearchTerm='',currentSettingsTab='general',visibleItemsCount=ITEMS_BATCH_SIZE,currentMatchedItems=[],currentMatchedTotal=0,isAppendingBatch=false,seriesEpisodeView=null,detailView=null;
const homeScreen=document.getElementById('home-screen'),catalogScreen=document.getElementById('catalog-screen'),settingsScreen=document.getElementById('settings-screen'),categoryListEl=document.getElementById('category-list'),contentAreaEl=document.querySelector('.content-area'),contentGridEl=document.getElementById('content-grid'),categoryTitleEl=document.getElementById('current-category-title'),sectionBadgeEl=document.getElementById('section-badge'),searchInputEl=document.getElementById('search-input');
(function injectLayoutFixes(){const st=document.createElement('style');st.textContent=`
.cng-full .content-area{flex:1!important;width:100%!important;min-width:0!important}
.cng-full #content-grid{width:100%!important;box-sizing:border-box!important;grid-template-columns:repeat(auto-fill,minmax(165px,1fr))!important}
.series-detail{grid-column:1/-1!important;display:flex!important;flex-direction:row!important;gap:22px!important;width:100%!important;box-sizing:border-box!important;align-items:flex-start!important}
.series-detail-info{flex:1!important;min-width:0!important}
.cng-detail-buttons{display:flex!important;flex-direction:row!important;flex-wrap:nowrap!important;gap:10px!important;margin-top:14px!important}
.cng-detail-buttons button{white-space:nowrap!important}
.cng-seasons-bar{grid-column:1/-1!important;display:flex!important;flex-direction:row!important;flex-wrap:wrap!important;gap:8px!important;align-items:center!important;width:100%!important}
.cng-seasons-bar button{white-space:nowrap!important}
.cng-back-bar{grid-column:1/-1!important;width:100%!important;margin-bottom:10px!important}
@media(max-width:700px){.cng-detail-buttons{flex-wrap:wrap!important}.cng-full #content-grid{grid-template-columns:repeat(auto-fill,minmax(120px,1fr))!important}}
`;document.head.appendChild(st)})();
function setCatalogFullscreen(on){const sidebar=categoryListEl.parentElement;if(sidebar)sidebar.style.display=on?'none':'';catalogScreen.classList.toggle('cng-full',Boolean(on));if(contentAreaEl){contentAreaEl.style.flex=on?'1':'';contentAreaEl.style.width=on?'100%':'';contentAreaEl.style.minWidth=on?'0':''}}
function buildBackBar(texto,onClick){const bar=document.createElement('div');bar.className='cng-back-bar';const back=document.createElement('button');back.className='back-btn';back.textContent=texto;back.onclick=onClick;bar.appendChild(back);return bar}
function buildDetailButtons(item,section,onAssistir){
 const bar=document.createElement('div');bar.className='cng-detail-buttons';
 const btnAssistir=document.createElement('button');btnAssistir.className='btn-primary';btnAssistir.textContent='▶ Assistir';btnAssistir.onclick=onAssistir;bar.appendChild(btnAssistir);
 const btnFav=document.createElement('button');btnFav.className='back-btn';
 const pintarFav=()=>{btnFav.textContent=isFavorite(item,section)?'♥ Favorito':'♡ Favorito'};
 pintarFav();btnFav.onclick=()=>{toggleFavorite(item,section);pintarFav();renderCategories()};bar.appendChild(btnFav);
 if(isInHistory(item,section)){const btnHist=document.createElement('button');btnHist.className='back-btn';btnHist.textContent='Remover do histórico';btnHist.onclick=()=>{removeHistoryItem(item,section);renderCategories();renderCategoryItems(false)};bar.appendChild(btnHist)}
 return bar;
}
function getSectionSearchItems(section,q){const seen=new Set(),out=[];section.categories.forEach(cat=>{if(cat.name==='FAVORITOS'||cat.name==='HISTÓRICO')return;if(isAdultCategory(cat)&&appSettings.adultLocked&&!unlockedAdultSession)return;cat.items.forEach(item=>{const t=getItemTitle(item);if(t.toLowerCase().includes(q)){const k=t.toLowerCase()+'|'+(typeof item==='string'?t:item.url||t);if(!seen.has(k)){seen.add(k);out.push(item)}}})});return out}
async function openSeriesEpisodes(groupItem){
 const seriesId=groupItem._seriesId||(groupItem._episodes&&groupItem._episodes[0]&&groupItem._episodes[0]._seriesId);
 if(xtreamMode&&seriesId){
  setCatalogFullscreen(true);
  contentGridEl.innerHTML='<p style="grid-column:1/-1;opacity:.75;padding-top:20px">Carregando episódios...</p>';
  try{
   const data=await xtreamApi('get_series_info','&series_id='+encodeURIComponent(seriesId));
   const epsPorTemporada=data.episodes||{},items=[];
   Object.keys(epsPorTemporada).forEach(temp=>{(epsPorTemporada[temp]||[]).forEach(ep=>{
    const num=ep.episode_num||'';
    items.push({title:`${prettySeriesName(getItemTitle(groupItem))} S${String(temp).padStart(2,'0')}E${String(num).padStart(2,'0')}${ep.title?' - '+ep.title:''}`,logo:(ep.info&&ep.info.movie_image)||groupItem.logo||'',url:`${xtream.base}/series/${encodeURIComponent(xtream.user)}/${encodeURIComponent(xtream.pass)}/${ep.id}.${ep.container_extension||'mp4'}`});
   })});
   const ordenados=sortEpisodes(items),seasons=groupEpisodesBySeason(ordenados);
   seriesEpisodeView={name:prettySeriesName(getItemTitle(groupItem)),logo:groupItem.logo||'',items:ordenados,season:seasons.keys().next().value,sourceItem:{title:prettySeriesName(getItemTitle(groupItem)),logo:groupItem.logo||'',url:'',_seriesId:seriesId}};
   visibleItemsCount=ITEMS_BATCH_SIZE;renderCategoryItems(true);return;
  }catch(e){setCatalogFullscreen(false);contentGridEl.innerHTML='<p style="grid-column:1/-1;opacity:.75;padding-top:20px">Não foi possível carregar os episódios. Toque na série de novo.</p>';return}
 }
 const eps=groupItem._episodes&&groupItem._episodes.length?groupItem._episodes:buildSameSeriesQueue(groupItem,getAllSectionItems('series'));const items=sortEpisodes(eps),seasons=groupEpisodesBySeason(items);seriesEpisodeView={name:prettySeriesName(getItemTitle(groupItem)),logo:(typeof groupItem==='object'&&groupItem.logo)||'',items,season:seasons.keys().next().value,sourceItem:{title:prettySeriesName(getItemTitle(groupItem)),logo:(typeof groupItem==='object'&&groupItem.logo)||'',url:'',_seriesId:seriesId||null}};visibleItemsCount=ITEMS_BATCH_SIZE;renderCategoryItems(true)}
function createMediaCardElement(item){const isGroup=Boolean(item&&item._isSeriesGroup);let title=isGroup?`${getItemTitle(item)} (${item._episodes.length} EP${item._episodes.length>1?'s':''})`:getItemTitle(item);
 if(seriesEpisodeView){const m=title.match(/\bs\d{1,2}e(\d{1,3})\b\s*-?\s*(.*)$/i);if(m)title='Episódio '+m[1]+(m[2]?' - '+m[2]:'')}
 const logo=typeof item==='object'&&item.logo?item.logo:'',pct=isGroup?0:getItemProgressPercent(item),card=document.createElement('div');card.className='media-card';const poster=document.createElement('div');poster.className='media-poster';poster.textContent=title;if(logo){const img=document.createElement('img');img.src=logo;img.alt=title;img.loading='lazy';img.onerror=()=>img.remove();poster.appendChild(img)}if(pct>0){const w=document.createElement('div');w.className='media-progress-wrap';const b=document.createElement('div');b.className='media-progress-bar';b.style.width=pct+'%';w.appendChild(b);poster.appendChild(w)}const td=document.createElement('div');td.className='media-title';td.textContent=title;card.append(poster,td);card.onclick=()=>{document.querySelectorAll('.media-card').forEach(c=>c.classList.remove('active'));card.classList.add('active');
 const catAtual=getCurrentCatalog()[currentSectionKey].categories[selectedCategoryIndex];
 if(seriesEpisodeView){openPlayerWithItem(item,seriesEpisodeView.items);return}
 if(currentSectionKey==='series'){
  if(catAtual&&catAtual.name==='HISTÓRICO'&&item.url&&!item._seriesId){detailView={item,section:'series'};renderCategoryItems(true);return}
  openSeriesEpisodes(item);return;
 }
 if(currentSectionKey==='movies'){detailView={item,section:'movies'};renderCategoryItems(true);return}
 openPlayerWithItem(item,currentMatchedItems)};return card}
function hasMoreRemote(){const q=currentSearchTerm.trim();if(q&&remoteMode&&remoteSearch)return remoteSearch.page<remoteSearch.totalPages;const cat=getCurrentCatalog()[currentSectionKey].categories[selectedCategoryIndex];return Boolean(!q&&cat&&cat.remote&&!cat.xtream&&currentSectionKey!=='series'&&cat.pageLoaded<cat.totalPages)}
function updateBottomLoaderStatus(){const old=document.getElementById('batch-footer-status');if(old)old.remove();if(currentMatchedItems.length<=visibleItemsCount&&!hasMoreRemote())return;const f=document.createElement('div');f.id='batch-footer-status';f.style.cssText='grid-column:1/-1;text-align:center;padding:14px 8px 6px;font-size:.84rem;opacity:.8';f.textContent=`Exibindo ${Math.min(visibleItemsCount,currentMatchedItems.length)} de ${currentMatchedTotal||currentMatchedItems.length} itens • Role até o final para carregar mais...`;contentGridEl.appendChild(f)}
async function appendNextBatchItems(){
 if(isAppendingBatch||activeScreen!=='catalog')return;
 if(visibleItemsCount>=currentMatchedItems.length&&hasMoreRemote()){
  isAppendingBatch=true;
  try{
   const q=currentSearchTerm.trim();
   if(q&&remoteSearch){const data=await workerJson('/search?mac='+encodeURIComponent(deviceMac())+'&tipo='+currentSectionKey+'&q='+encodeURIComponent(q)+'&page='+(remoteSearch.page+1));remoteSearch.page=data.page;remoteSearch.totalPages=(data.itens||[]).length>=30?data.page+1:data.page;(data.itens||[]).forEach(it=>remoteSearch.items.push(mapRemoteItem(it)));currentMatchedItems=currentSectionKey==='series'?groupSeriesItems(remoteSearch.items):remoteSearch.items;currentMatchedTotal=remoteSearch.items.length+(remoteSearch.page<remoteSearch.totalPages?30:0)}
   else{const cat=getCurrentCatalog()[currentSectionKey].categories[selectedCategoryIndex];await ensureRemoteCategoryPage(cat);currentMatchedItems=cat.items;currentMatchedTotal=cat.total}
  }catch(e){}
  isAppendingBatch=false;
 }
 if(visibleItemsCount>=currentMatchedItems.length)return;
 isAppendingBatch=true;const old=document.getElementById('batch-footer-status');if(old)old.remove();
 const slice=currentMatchedItems.slice(visibleItemsCount,visibleItemsCount+ITEMS_BATCH_SIZE),frag=document.createDocumentFragment();
 slice.forEach(i=>frag.appendChild(createMediaCardElement(i)));contentGridEl.appendChild(frag);visibleItemsCount+=slice.length;updateBottomLoaderStatus();isAppendingBatch=false;
}
function renderCategoryItems(reset=false){const section=getCurrentCatalog()[currentSectionKey],category=section.categories[selectedCategoryIndex]||section.categories[0],q=currentSearchTerm.trim().toLowerCase();sectionBadgeEl.textContent=section.badge;contentGridEl.innerHTML='';if(reset&&contentAreaEl)contentAreaEl.scrollTop=0;
 setCatalogFullscreen(Boolean(seriesEpisodeView||detailView));
 if(detailView){
  const item=detailView.item;currentMatchedItems=[];currentMatchedTotal=0;
  categoryTitleEl.textContent=getItemTitle(item).toUpperCase();
  contentGridEl.appendChild(buildBackBar('← Voltar',()=>{detailView=null;visibleItemsCount=ITEMS_BATCH_SIZE;renderCategoryItems(true)}));
  const detalhe=document.createElement('div');detalhe.className='series-detail';
  if(item.logo){const img=document.createElement('img');img.className='series-detail-cover';img.src=item.logo;img.alt=getItemTitle(item);img.onerror=()=>img.remove();detalhe.appendChild(img)}
  const info=document.createElement('div');info.className='series-detail-info';
  const h=document.createElement('h3');h.textContent=getItemTitle(item);info.appendChild(h);
  const pct=getItemProgressPercent(item);
  if(pct>0&&pct<100){const p=document.createElement('p');p.textContent=`Você parou em ${pct}%`;info.appendChild(p)}
  info.appendChild(buildDetailButtons(item,detailView.section,()=>openPlayerWithItem(item,[item])));
  detalhe.appendChild(info);contentGridEl.appendChild(detalhe);return;
 }
 if(seriesEpisodeView){const seasons=groupEpisodesBySeason(seriesEpisodeView.items);if(!seasons.has(seriesEpisodeView.season))seriesEpisodeView.season=seasons.keys().next().value;currentMatchedItems=seasons.get(seriesEpisodeView.season)||[];currentMatchedTotal=currentMatchedItems.length;categoryTitleEl.textContent=`${seriesEpisodeView.name.toUpperCase()} • ${seasonLabel(seriesEpisodeView.season).toUpperCase()}`;
  contentGridEl.appendChild(buildBackBar('← Voltar para as séries',()=>{seriesEpisodeView=null;visibleItemsCount=ITEMS_BATCH_SIZE;renderCategoryItems(true)}));
  const detalhe=document.createElement('div');detalhe.className='series-detail';
  if(seriesEpisodeView.logo){const img=document.createElement('img');img.className='series-detail-cover';img.src=seriesEpisodeView.logo;img.alt=seriesEpisodeView.name;img.onerror=()=>img.remove();detalhe.appendChild(img)}
  const info=document.createElement('div');info.className='series-detail-info';
  const h=document.createElement('h3');h.textContent=seriesEpisodeView.name;info.appendChild(h);
  const p=document.createElement('p');p.textContent=`${seasons.size} temporada${seasons.size>1?'s':''} • ${seriesEpisodeView.items.length} episódio${seriesEpisodeView.items.length>1?'s':''}`;info.appendChild(p);
  info.appendChild(buildDetailButtons(seriesEpisodeView.sourceItem,'series',()=>{const primeiro=(seasons.get(seriesEpisodeView.season)||[])[0];if(primeiro)openPlayerWithItem(primeiro,seriesEpisodeView.items)}));
  detalhe.appendChild(info);contentGridEl.appendChild(detalhe);
  if(seasons.size>1){const bar=document.createElement('div');bar.className='cng-seasons-bar';
  seasons.forEach((eps,season)=>{const btn=document.createElement('button');btn.className=season===seriesEpisodeView.season?'btn-primary':'back-btn';btn.textContent=`${seasonLabel(season)} (${eps.length})`;btn.onclick=()=>{seriesEpisodeView.season=season;visibleItemsCount=ITEMS_BATCH_SIZE;renderCategoryItems(true)};bar.appendChild(btn)});
  contentGridEl.appendChild(bar)}}
 else if(q){
  categoryTitleEl.textContent=`BUSCA EM ${section.badge.toUpperCase()}: "${currentSearchTerm.trim()}"`;
  if(xtreamMode){
   const chave='x|'+currentSectionKey+'|'+q;
   if(!remoteSearch||remoteSearch.chave!==chave){
    if(remoteLoadingKey!==chave){remoteLoadingKey=chave;
     const buscar=async()=>{
      if(!xtreamSearchCache[currentSectionKey]){
       const acoes={live:'get_live_streams',movies:'get_vod_streams',series:'get_series'};
       const lista=await xtreamApi(acoes[currentSectionKey]);
       xtreamSearchCache[currentSectionKey]=(Array.isArray(lista)?lista:[]).map(it=>mapXtreamItem(it,currentSectionKey));
      }
      return xtreamSearchCache[currentSectionKey].filter(it=>it.title.toLowerCase().includes(q));
     };
     buscar().then(items=>{remoteSearch={chave,page:1,totalPages:1,items};remoteLoadingKey='';if(currentSearchTerm.trim().toLowerCase()===q)renderCategoryItems(false)}).catch(()=>{remoteSearch={chave,page:1,totalPages:1,items:[]};remoteLoadingKey='';renderCategoryItems(false)});
    }
    contentGridEl.innerHTML='<p style="grid-column:1/-1;opacity:.75;padding-top:20px">Buscando...</p>';return;
   }
   currentMatchedItems=remoteSearch.items;currentMatchedTotal=remoteSearch.items.length;
  }
  else if(remoteMode){
   const chave=currentSectionKey+'|'+q;
   if(!remoteSearch||remoteSearch.chave!==chave){
    if(remoteLoadingKey!==chave){remoteLoadingKey=chave;workerJson('/search?mac='+encodeURIComponent(deviceMac())+'&tipo='+currentSectionKey+'&q='+encodeURIComponent(currentSearchTerm.trim())+'&page=1').then(data=>{remoteSearch={chave,page:data.page,totalPages:(data.itens||[]).length>=30?2:1,items:(data.itens||[]).map(mapRemoteItem)};remoteLoadingKey='';if(currentSearchTerm.trim().toLowerCase()===q)renderCategoryItems(false)}).catch(()=>{remoteSearch={chave,page:1,totalPages:1,items:[]};remoteLoadingKey='';renderCategoryItems(false)})}
    contentGridEl.innerHTML='<p style="grid-column:1/-1;opacity:.75;padding-top:20px">Buscando...</p>';return;
   }
   currentMatchedItems=currentSectionKey==='series'?groupSeriesItems(remoteSearch.items):remoteSearch.items;
   currentMatchedTotal=remoteSearch.items.length+(remoteSearch.page<remoteSearch.totalPages?30:0);
  }else{
   currentMatchedItems=getSectionSearchItems(section,q);if(currentSectionKey==='series')currentMatchedItems=groupSeriesItems(currentMatchedItems);currentMatchedTotal=currentMatchedItems.length;
  }
  if(!currentMatchedItems.length){contentGridEl.innerHTML=`<p style="grid-column:1/-1;opacity:.75;padding-top:20px">Nenhum resultado encontrado em ${section.badge}.</p>`;return}
 }
 else{categoryTitleEl.textContent=category.name;if(isAdultCategory(category)&&appSettings.adultLocked&&!unlockedAdultSession){currentMatchedItems=[];currentMatchedTotal=0;contentGridEl.innerHTML='<div class="info-card" style="grid-column:1/-1"><h3>Pasta Adulta Protegida</h3><p style="margin-bottom:12px;color:#dce7ff">Esta categoria está bloqueada com PIN (inicial: <strong>0000</strong>).</p><button id="btn-unlock-adult" class="btn-primary">Desbloquear com PIN</button></div>';document.getElementById('btn-unlock-adult').onclick=()=>openPinModal('Desbloquear Conteúdo Adulto','Digite o PIN de 4 dígitos:',()=>{unlockedAdultSession=true;visibleItemsCount=ITEMS_BATCH_SIZE;renderCategories();renderCategoryItems(true)});return}
  if(category.remote&&category.pageLoaded===0){
   const chave='cat|'+currentSectionKey+'|'+category.name;
   if(remoteLoadingKey!==chave){remoteLoadingKey=chave;const carregar=currentSectionKey==='series'&&!category.xtream?ensureRemoteCategoryAll(category):ensureRemoteCategoryPage(category);carregar.then(()=>{remoteLoadingKey='';renderCategories();renderCategoryItems(false)}).catch(()=>{remoteLoadingKey='';category.pageLoaded=1;renderCategoryItems(false)})}
   contentGridEl.innerHTML='<p style="grid-column:1/-1;opacity:.75;padding-top:20px">Carregando...</p>';return;
  }
  currentMatchedItems=category.name==='HISTÓRICO'?getHistoryItems(currentSectionKey):category.name==='FAVORITOS'?getFavoriteItems(currentSectionKey):category.items;
  if(currentSectionKey==='series'&&category.name!=='HISTÓRICO'&&category.name!=='FAVORITOS'&&!xtreamMode)currentMatchedItems=groupSeriesItems(currentMatchedItems);
  currentMatchedTotal=category.remote&&currentSectionKey!=='series'&&category.total!=null?category.total:currentMatchedItems.length;
  if(!currentMatchedItems.length){contentGridEl.innerHTML=`<p style="grid-column:1/-1;opacity:.7;padding-top:20px">${category.name==='HISTÓRICO'?'Nada assistido ainda nesta seção.':category.name==='FAVORITOS'?'Nenhum favorito ainda. Abra um filme ou série e aperte em Favorito.':'Nenhum item nesta categoria no momento.'}</p>`;return}}
 const frag=document.createDocumentFragment();currentMatchedItems.slice(0,visibleItemsCount).forEach(i=>frag.appendChild(createMediaCardElement(i)));contentGridEl.appendChild(frag);updateBottomLoaderStatus()}
if(contentAreaEl)contentAreaEl.addEventListener('scroll',()=>{if(activeScreen==='catalog'&&contentAreaEl.scrollHeight-contentAreaEl.scrollTop-contentAreaEl.clientHeight<=140)appendNextBatchItems()});
function renderCategories(){const section=getCurrentCatalog()[currentSectionKey];categoryListEl.innerHTML='';section.categories.forEach((cat,idx)=>{const li=document.createElement('li');li.className='category-item'+(idx===selectedCategoryIndex?' selected':'');const count=cat.name==='HISTÓRICO'?getHistoryItems(currentSectionKey).length:cat.name==='FAVORITOS'?getFavoriteItems(currentSectionKey).length:(cat.total!=null?cat.total:(cat.xtream?'':cat.items.length));li.innerHTML=`<span>${cat.name}${isAdultCategory(cat)&&appSettings.adultLocked&&!unlockedAdultSession?' 🔒':''}</span><span class="category-count">${count}</span>`;li.onclick=()=>{const select=()=>{selectedCategoryIndex=idx;seriesEpisodeView=null;detailView=null;currentSearchTerm='';searchInputEl.value='';visibleItemsCount=ITEMS_BATCH_SIZE;renderCategories();renderCategoryItems(true)};if(isAdultCategory(cat)&&appSettings.adultLocked&&!unlockedAdultSession)openPinModal('Pasta Bloqueada','Digite o PIN de 4 dígitos (padrão 0000):',()=>{unlockedAdultSession=true;select()});else select()};categoryListEl.appendChild(li)})}
function openCatalog(key){currentSectionKey=key;seriesEpisodeView=null;detailView=null;selectedCategoryIndex=getCurrentCatalog()[key].categories.length>2?2:0;currentSearchTerm='';searchInputEl.value='';visibleItemsCount=ITEMS_BATCH_SIZE;activeScreen='catalog';homeScreen.classList.add('hidden');settingsScreen.classList.add('hidden');catalogScreen.classList.remove('hidden');renderCategories();renderCategoryItems(true)}
const settingsPanelEl=document.getElementById('settings-panel'),settingsTabs=document.querySelectorAll('.settings-tab');
function renderSettingsPanel(){const mac=safeGetItem('cng_device_mac')||'--:--:--:--:--:--',key=safeGetItem('cng_device_key')||'------';
 if(currentSettingsTab==='general'){const active=appSettings.playlists[0];settingsPanelEl.innerHTML=`<h2 class="panel-heading">Informação Geral</h2><div class="info-card"><h3>Informações da Conta</h3><div class="info-row"><span>Status</span><strong>${appSettings.status}</strong></div><div class="info-row"><span>Fonte ativa</span><strong>${lastLoadStats.sourceName||(active?active.name:'Nenhuma fonte adicionada')}</strong></div><div class="info-row"><span>Conteúdo carregado</span><strong>${activeCatalogData?(xtreamMode?`${lastLoadStats.live} cat. TV / ${lastLoadStats.movies} cat. Filmes / ${lastLoadStats.series} cat. Séries`:`${lastLoadStats.live} TV / ${lastLoadStats.movies} Filmes / ${lastLoadStats.series} Séries`):'Catálogo padrão'}</strong></div><div class="info-row"><span>Data de registro</span><strong>${appSettings.registeredAt}</strong></div><div class="info-row"><span>Expira em</span><strong>${xtreamInfo&&xtreamInfo.expDateText?xtreamInfo.expDateText:appSettings.expiresAt}</strong></div></div><div class="info-card"><h3>Informação do Dispositivo</h3><div class="info-row"><span>Endereço MAC</span><strong>${mac}</strong></div><div class="info-row"><span>Chave do dispositivo</span><strong>${key}</strong></div><div class="info-row"><span>Versão do aplicativo</span><strong>1.0.0</strong></div></div>`;return}
 if(currentSettingsTab==='playlists'){settingsPanelEl.innerHTML=`<h2 class="panel-heading">Fontes / Acesso</h2><div class="info-card"><h3>Adicionar e Carregar Fonte</h3><div class="form-grid"><input id="pl-name" class="input-dark" type="text" placeholder="Nome (ex: CineGold)"><input id="pl-url" class="input-dark" type="text" placeholder="URL da fonte (http://... ou https://...)"><button id="btn-add-pl" class="btn-primary">Salvar e Carregar</button></div><p id="pl-feedback" style="font-size:.84rem;color:#8ee0ff"></p></div><div class="info-card"><h3>Fontes Adicionadas</h3>${appSettings.playlists.length?appSettings.playlists.map((pl,i)=>`<div class="playlist-item"><div class="playlist-meta"><span class="playlist-name">${pl.name} ${i===0?'<span class="badge-active">Principal</span>':''}</span><span class="playlist-url">${pl.url}</span></div><div class="playlist-actions"><button class="btn-danger" data-delete-index="${i}">🗑 Apagar</button></div></div>`).join(''):'<p style="opacity:.75">Nenhuma fonte adicionada ainda.</p>'}</div>`;
  document.getElementById('btn-add-pl').onclick=async()=>{const name=document.getElementById('pl-name').value.trim(),url=document.getElementById('pl-url').value.trim(),fb=document.getElementById('pl-feedback');if(!name||!url){fb.style.color='#ff8a9b';fb.textContent='Preencha o nome e a URL.';return}if(!/^https?:\/\//i.test(url)){fb.style.color='#ff8a9b';fb.textContent='Informe uma URL válida.';return}const pl={name,url};appSettings.playlists.unshift(pl);saveSettings(appSettings);fb.textContent='Carregando conteúdo...';try{const res=await loadPlaylistIntoCatalog(pl,(pct,c)=>{const f=document.getElementById('pl-feedback');if(f)f.textContent=`Carregando (${pct}%)...`});renderSettingsPanel();const f=document.getElementById('pl-feedback');if(f){f.style.color=res.ok?'#8ee0ff':'#ffd180';f.textContent=res.message}}catch(err){renderSettingsPanel();const f=document.getElementById('pl-feedback');if(f){f.style.color='#ffd180';f.textContent='Salvo! ('+(err.message||'erro')+')'}}};
  settingsPanelEl.querySelectorAll('[data-delete-index]').forEach(btn=>btn.onclick=()=>{const idx=Number(btn.dataset.deleteIndex);openConfirmModal('Apagar fonte?',`Excluir "<strong>${appSettings.playlists[idx].name}</strong>"?`,async()=>{appSettings.playlists.splice(idx,1);saveSettings(appSettings);await autoLoadPrimaryPlaylist();renderSettingsPanel()})});return}
 if(currentSettingsTab==='adult'){settingsPanelEl.innerHTML=`<h2 class="panel-heading">Bloqueio Adulto (PIN)</h2><div class="info-card"><h3>Proteção de Pasta Adulta</h3><div class="info-row"><span>Bloqueio</span><strong>${appSettings.adultLocked?'Ativado':'Desativado'}</strong></div><div class="info-row"><span>PIN atual</span><strong>${appSettings.pin}</strong></div><div style="margin-top:12px"><button id="btn-toggle-adult" class="btn-primary">${appSettings.adultLocked?'Desbloquear / Alterar Estado':'Ativar Bloqueio'}</button></div></div><div class="info-card"><h3>Alterar PIN</h3><div style="display:flex;gap:10px;flex-wrap:wrap"><input id="new-pin-input" class="input-dark" type="password" maxlength="4" inputmode="numeric" placeholder="Novo PIN" style="max-width:210px"><button id="btn-save-pin" class="btn-primary">Salvar Novo PIN</button></div><p id="pin-msg" style="font-size:.84rem;color:#8ee0ff;margin-top:8px"></p></div>`;
  document.getElementById('btn-toggle-adult').onclick=()=>{if(appSettings.adultLocked)openPinModal('Confirmar PIN','Digite o PIN atual:',()=>{appSettings.adultLocked=false;unlockedAdultSession=true;saveSettings(appSettings);renderSettingsPanel()});else{appSettings.adultLocked=true;unlockedAdultSession=false;saveSettings(appSettings);renderSettingsPanel()}};
  document.getElementById('btn-save-pin').onclick=()=>{const v=document.getElementById('new-pin-input').value.trim(),m=document.getElementById('pin-msg');if(!/^\d{4}$/.test(v)){m.style.color='#ff8a9b';m.textContent='O PIN deve ter 4 números.';return}appSettings.pin=v;saveSettings(appSettings);m.textContent='Novo PIN salvo com sucesso!'};return}
 settingsPanelEl.innerHTML='<h2 class="panel-heading">Limpar Armazenamento</h2><div class="info-card"><h3>Resetar Dados Salvos</h3><p style="font-size:.9rem;color:#dce7ff;margin-bottom:14px">Remove fontes e restaura o PIN <strong>0000</strong>. MAC e Chave são mantidos.</p><button id="btn-clear-storage" class="btn-danger">🗑 Limpar Dados Salvos</button></div>';
 document.getElementById('btn-clear-storage').onclick=()=>openConfirmModal('Limpar armazenamento?','Apagar os dados salvos e voltar o PIN para <strong>0000</strong>?',()=>{safeRemoveItem('cng_settings');safeRemoveItem('cng_watch_progress');safeRemoveItem('cng_history');safeRemoveItem('cng_favorites');safeRemoveItem('cng_cache_leve');safeRemoveItem('cng_lista_transferida');watchProgressMap={};appSettings=loadSettings();activeCatalogData=null;remoteMode=false;xtreamMode=false;lastLoadStats={live:0,movies:0,series:0,sourceName:''};unlockedAdultSession=false;renderSettingsPanel()});
}
function openSettings(){activeScreen='settings';currentSettingsTab='general';homeScreen.classList.add('hidden');catalogScreen.classList.add('hidden');settingsScreen.classList.remove('hidden');settingsTabs.forEach((t,i)=>t.classList.toggle('selected',i===0));renderSettingsPanel()}
function goHome(){activeScreen='home';seriesEpisodeView=null;detailView=null;setCatalogFullscreen(false);catalogScreen.classList.add('hidden');settingsScreen.classList.add('hidden');homeScreen.classList.remove('hidden');requestAnimationFrame(()=>renderLightning(false))}
settingsTabs.forEach(tab=>tab.onclick=()=>{settingsTabs.forEach(t=>t.classList.remove('selected'));tab.classList.add('selected');currentSettingsTab=tab.dataset.tab;renderSettingsPanel()});
document.getElementById('btn-back').onclick=()=>{if(detailView){detailView=null;visibleItemsCount=ITEMS_BATCH_SIZE;renderCategoryItems(true)}else if(seriesEpisodeView){seriesEpisodeView=null;visibleItemsCount=ITEMS_BATCH_SIZE;renderCategoryItems(true)}else goHome()};
document.getElementById('btn-settings-back').onclick=goHome;
const btnHistoryEl=document.getElementById('btn-history');
if(btnHistoryEl)btnHistoryEl.onclick=()=>{selectedCategoryIndex=1;seriesEpisodeView=null;detailView=null;currentSearchTerm='';searchInputEl.value='';visibleItemsCount=ITEMS_BATCH_SIZE;renderCategories();renderCategoryItems(true)};
let searchDebounce=null;
searchInputEl.oninput=e=>{currentSearchTerm=e.target.value;seriesEpisodeView=null;detailView=null;visibleItemsCount=ITEMS_BATCH_SIZE;clearTimeout(searchDebounce);searchDebounce=setTimeout(()=>renderCategoryItems(true),xtreamMode||remoteMode?350:0)};
let currentIndex=0;const focusables=document.querySelectorAll('.focusable');
function updateFocus(i){if(!focusables.length)return;focusables.forEach(el=>el.classList.remove('active'));currentIndex=Math.max(0,Math.min(i,focusables.length-1));focusables[currentIndex].classList.add('active')}
async function handleAction(action){if(action==='reload'){const s=document.getElementById('status-text');if(s)s.textContent='Carregando...';renderLightning(false);const loaded=await autoLoadPrimaryPlaylist();setTimeout(()=>updateStatusText(loaded),600)}else if(['live','movies','series'].includes(action))openCatalog(action);else if(action==='settings')openSettings()}
function isBackKeyEvent(e){return e.key==='Escape'||e.key==='Backspace'||e.keyCode===10009||e.keyCode===461}
document.addEventListener('keydown',e=>{
 if(!modalOverlay.classList.contains('hidden')){if(isBackKeyEvent(e))closeModal();return}
 const syncO=document.getElementById('sync-overlay');
 if(syncO&&!syncO.classList.contains('hidden'))return;
 if(activeScreen==='player'){if(isBackKeyEvent(e))closePlayer();else if(e.key===' '||e.key==='Enter')btnPlayerPlayPauseEl.click();else if(e.key==='ArrowLeft'&&playerSectionMode!=='live')btnPlayerRewindEl.click();else if(e.key==='ArrowRight'&&playerSectionMode!=='live')btnPlayerForwardEl.click();return}
 if(activeScreen==='catalog'||activeScreen==='settings'){if(isBackKeyEvent(e)&&!['INPUT','TEXTAREA'].includes(document.activeElement.tagName)){if(detailView){detailView=null;visibleItemsCount=ITEMS_BATCH_SIZE;renderCategoryItems(true)}else if(seriesEpisodeView){seriesEpisodeView=null;visibleItemsCount=ITEMS_BATCH_SIZE;renderCategoryItems(true)}else goHome()}return}
 if(e.key==='ArrowRight'&&currentIndex<3)updateFocus(currentIndex+1);
 else if(e.key==='ArrowLeft'&&currentIndex>0&&currentIndex<=3)updateFocus(currentIndex-1);
 else if(e.key==='ArrowDown')updateFocus(4);
 else if(e.key==='ArrowUp'&&currentIndex===4)updateFocus(0);
 else if(e.key==='Enter'){const a=focusables[currentIndex]&&focusables[currentIndex].dataset.action;if(a)handleAction(a)}
});
focusables.forEach((el,idx)=>el.onclick=()=>{updateFocus(idx);handleAction(el.dataset.action)});
window.addEventListener('resize',()=>requestAnimationFrame(()=>renderLightning(true)));
initDeviceIdentity();
autoLoadPrimaryPlaylist().then(loaded=>updateStatusText(loaded));
requestAnimationFrame(()=>renderLightning(true));
