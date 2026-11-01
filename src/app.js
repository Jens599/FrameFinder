import { createSessionStore } from './storage/session-store.js';
import { createScheduler } from './search/scheduler.js';
import { searchImage } from './search/client.js';
import { compressImage } from './images/compress.js';
import { isAcceptedImage, fingerprint, findDuplicate, imagesFromClipboard } from './images/files.js';
import { orderMatches } from './search/normalize.js';
import { serializeCSV } from './results/export.js';

export function createAppState({ store, urlApi = URL, onStorageFailure = () => {} }) {
  const state = { items: [], preferences: {}, warning: '', interruptedIds: [] };
  const persist = async (operation) => {
    try { await operation(); return true; }
    catch (error) { state.warning = `Session storage unavailable: ${error.message}. Your current session remains in this tab.`; onStorageFailure(state.warning); return false; }
  };
  return {
    state,
    async restore() {
      try {
        const saved = await store.load(); state.preferences = saved.preferences || {}; state.interruptedIds = saved.interruptedIds || [];
        state.items = saved.items.map(record => ({ ...record, file: record.blob, url: urlApi.createObjectURL(record.blob), state: record.state === 'interrupted' ? 'stopped' : record.state, message: record.state === 'interrupted' ? 'Search interrupted by reload · retry available' : record.message }));
      } catch (error) { state.warning = `Session storage unavailable: ${error.message}. This session will remain in memory only.`; onStorageFailure(state.warning); }
      return state;
    },
    async save(item) { await persist(() => store.saveItem(item)); },
    async remove(item) {
      if (!await persist(() => store.deleteItem(item.id))) return false;
      state.items = state.items.filter(value => value.id !== item.id);
      urlApi.revokeObjectURL(item.url);
      return true;
    },
    async clear() {
      if (!await persist(() => store.clear())) return false;
      state.items.forEach(item => urlApi.revokeObjectURL(item.url));
      state.items = []; state.preferences = {}; state.interruptedIds = [];
      return true;
    },
    async preferences(values) { state.preferences = { ...state.preferences, ...values }; await persist(() => store.savePreferences(values)); },
  };
}

export function initializeApp({ documentRef = globalThis.document, windowRef = globalThis.window } = {}) {
  if (!documentRef || !windowRef) return;
  const d = documentRef, w = windowRef, $ = id => d.getElementById(id);
  const store = createSessionStore();
  const app = createAppState({ store, onStorageFailure: message => { $('storage-warning').hidden = false; $('storage-warning').textContent = message; } });
  let running = false, adding = false, restoring = true, scheduler, controllers = new Set();
  const toast = message => { $('toast').textContent = message; $('toast').classList.add('show'); setTimeout(() => $('toast').classList.remove('show'), 2400); };
  const prefs = ['candidates','viewmode','matchmode','nsfw','adultmin','parallel','spacing','maxupload','maxdimension'];
  const safePreview = value => { try { const url = new URL(value); return url.protocol === 'https:' ? url.href : ''; } catch { return ''; } };
  const text = (tag, cls, content) => { const el = d.createElement(tag); if (cls) el.className = cls; el.textContent = content ?? ''; return el; };
  function render() {
    const root = $('results'); root.className = `results ${$('viewmode').value}`; root.replaceChildren(); $('count').textContent = `(${app.state.items.length})`;
    const items = app.state.items;
    const completed=items.filter(i=>['done','error','stopped'].includes(i.state)).length;
    $('done').textContent=String(items.filter(i=>i.state==='done').length); $('found').textContent=String(items.filter(i=>i.matches?.length).length);
    $('active').textContent=String(items.filter(i=>i.state==='searching').length); $('queued').textContent=String(items.filter(i=>i.state==='ready').length);
    const cooldownMs=scheduler?.cooldownRemaining?.()||0; $('cooldown').textContent=cooldownMs?`${Math.ceil(cooldownMs/1000)}s`:'—';
    $('overalllabel').textContent=`${completed}/${items.length} processed`; $('bar').style.width=`${items.length?100*completed/items.length:0}%`;
    if (!items.length) root.append(text('div','empty','Select screenshots to build a frame-by-frame search session.'));
    items.forEach((item, index) => {
      const card = text('article','result'); card.dataset.itemId = item.id;
      const rail = text('div','frame-rail',String(index + 1).padStart(2,'0')); rail.setAttribute('aria-hidden','true');
      const img = d.createElement('img'); img.className='thumb'; img.src=item.url; img.alt=`Screenshot: ${item.name}`; card.append(rail,img);
      const body=text('div','result-body'); body.append(text('div','filename',item.name));
      const matches=orderMatches(item.matches||[],{mode:$('nsfw').value,unique:$('matchmode').value==='unique',adultThreshold:Number($('adultmin').value)});
      body.append(text('h3', '', matches[0]?.title || ({searching:'Searching frame…',error:'Search failed',stopped:'Search stopped'}[item.state] || 'Ready to search')));
      if (matches.length) {
        body.append(text('p','subtle',`${matches.length} candidates returned · showing ${Math.min(matches.length,Number($('candidates').value))}`));
        const list=text('div','alternates'); matches.slice(0,Number($('candidates').value)).forEach((match, rank) => {
          const row=text('div','candidate'); const preview=safePreview(match.preview);
          if(preview){const p=d.createElement('img');p.className='preview';p.src=preview;p.alt='Matched anime frame';p.loading='lazy';row.append(p)} else row.append(text('span','preview-placeholder','No preview'));
          const details=text('div','candidate-main'); details.append(text('div','candidate-title',`${rank+1}. ${match.title}`)); details.append(text('div','meta',`Ep ${match.episode ?? '—'} · ${match.seconds == null ? '—' : `${Math.floor(match.seconds/60)}:${String(Math.floor(match.seconds%60)).padStart(2,'0')}`} · ${(match.similarity*100).toFixed(1)}%`)); row.append(details);
          const copy=text('button','btn small','Copy title'); copy.type='button'; copy.dataset.copy=match.title; row.append(copy); list.append(row);
        }); body.append(list);
      }
      const foot=text('div','resultfoot'); foot.append(text('span',`status ${item.state==='done'?'ok':item.state==='error'?'error':''}`,item.message||item.state));
      const retry=text('button','btn small ghost','Retry'); retry.dataset.retry=item.id; retry.disabled=running||restoring||w.navigator?.onLine===false; foot.append(retry);
      const remove=text('button','btn small ghost','Remove'); remove.dataset.remove=item.id; remove.disabled=running; foot.append(remove); body.append(foot); card.append(body); root.append(card);
    });
    const offline = w.navigator?.onLine === false;
    $('search').disabled=running||adding||restoring||offline||!items.some(i=>['ready','error','stopped'].includes(i.state)); $('stop').disabled=!running;
    $('pick').disabled=running||adding||restoring; $('clear').disabled=running||adding||restoring||!items.length; $('copyall').disabled=!items.some(i=>i.matches?.length); $('copyreturned').disabled=$('copyall').disabled; $('csv').disabled=!items.length;
  }
  function persistPrefs(){const values=Object.fromEntries(prefs.map(id=>[id,$(id).value])); app.preferences(values); render();}
  async function copy(value){try{await w.navigator.clipboard.writeText(value);toast('Copied to clipboard.')}catch{toast('Clipboard access is unavailable here.')}}
  $('results').addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.copy)copy(b.dataset.copy);if(b.dataset.remove){await app.remove(app.state.items.find(i=>i.id===b.dataset.remove));render()}if(b.dataset.retry){const i=app.state.items.find(x=>x.id===b.dataset.retry);if(i){i.state='ready';i.matches=[];await run([i])}}});
  $('pick').onclick=()=> $('files').click(); $('files').onchange=e=>{addFiles(e.target.files);e.target.value=''};
  const drop=$('drop'); drop.addEventListener('dragover',e=>{e.preventDefault();drop.classList.add('drag')}); drop.addEventListener('dragleave',()=>drop.classList.remove('drag')); drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('drag');addFiles(e.dataTransfer.files)});
  d.addEventListener('paste',event=>{const images=imagesFromClipboard(event.clipboardData);if(!images.length)return;event.preventDefault();addFiles(images,{pasted:true})});
  async function addFiles(files,{pasted=false}={}){if(running||adding||restoring)return;adding=true;render();let added=0, skipped=0;for(const file of files){if(!isAcceptedImage(file)){skipped++;continue}try{if(await findDuplicate(file,app.state.items)){skipped++;continue}const id=globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random()}`;const extension={'image/png':'png','image/jpeg':'jpg','image/webp':'webp'}[file.type]||'img';const name=file.name||`${pasted?'Pasted frame':'Screenshot'} ${app.state.items.length+1}.${extension}`;const item={id,file,blob:file,name,type:file.type,size:file.size,hash:await fingerprint(file),url:URL.createObjectURL(file),state:'ready',matches:[],message:'Ready'};app.state.items.push(item);await app.save(item);added++}catch{skipped++}}adding=false;render();toast(`${added} added · ${skipped} skipped`)}
  async function run(target=app.state.items.filter(i=>['ready','error','stopped'].includes(i.state))){
    if(running||adding||restoring||w.navigator?.onLine===false||!target.length)return;
    running=true;controllers.stopped=false;
    if(!scheduler)scheduler=createScheduler({spacingMs:Number($('spacing').value)});
    scheduler.resume();scheduler.setSpacing(Number($('spacing').value));
    const started=Date.now();$('activity').textContent=`Searching ${target.length} frame${target.length===1?'':'s'}…`;render();
    const ticker=setInterval(()=>{
      const cooldownMs=scheduler.cooldownRemaining();$('cooldown').textContent=cooldownMs?`${Math.ceil(cooldownMs/1000)}s`:'—';
      $('elapsed').textContent=`${Math.floor((Date.now()-started)/1000)}s`;
    },500);
    let cursor=0;
    const worker=async()=>{while(cursor<target.length&&!controllers.stopped){
      const item=target[cursor++];item.state='searching';item.message='Preparing image…';await app.save(item);render();
      const ctrl=new AbortController();controllers.add(ctrl);
      try{
        const result=await searchImage(item.blob,{scheduler,signal:ctrl.signal,compress:(blob,{signal}={})=>compressImage(blob,{documentRef:d,maxDimension:Number($('maxdimension').value),maxBytes:Number($('maxupload').value),signal})});
        item.matches=result.matches;item.state='done';item.message=`${result.matches.length} matches · upload ${Math.round(result.uploadBytes/1024)} KB`;
      }catch(error){item.state=error.name==='AbortError'?'stopped':'error';item.message=error.message}
      finally{controllers.delete(ctrl);await app.save(item);render()}
    }};
    try{await Promise.all(Array.from({length:Math.min(Number($('parallel').value),target.length)},worker));}
    finally{
      clearInterval(ticker);running=false;
      const matched=target.filter(item=>item.state==='done').length;
      const retryable=target.filter(item=>['error','stopped','interrupted'].includes(item.state)).length;
      $('activity').textContent=controllers.stopped
        ? `Search stopped. ${matched} matched; unfinished frames can be retried.`
        : `Search finished. ${matched} of ${target.length} frames matched${retryable?`; ${retryable} can be retried`:''}.`;
      render();toast(controllers.stopped?'Search stopped.':'Search complete.');
    }
  }
  $('search').onclick=()=>run(); $('stop').onclick=()=>{controllers.stopped=true;scheduler?.stop();controllers.forEach(c=>c.abort());app.state.items.filter(i=>i.state==='ready').forEach(i=>{i.state='stopped';i.message='Stopped · retry available';app.save(i)});$('activity').textContent='Stopping search…';render()};
    $('clear').onclick=async()=>{if(running||adding||restoring)return;if(w.confirm('Clear this session, including saved screenshots and preferences?')){const cleared=await app.clear();if(cleared)prefs.forEach(id=>{const el=$(id);if(el)el.selectedIndex=0});render()}};
  $('copyall').onclick=()=>copy([...new Set(app.state.items.flatMap(i=>orderMatches(i.matches||[],{mode:$('nsfw').value,unique:$('matchmode').value==='unique',adultThreshold:Number($('adultmin').value)}).slice(0,Number($('candidates').value)).map(m=>m.title)))].join('\n'));
  $('copyreturned').onclick=()=>copy([...new Set(app.state.items.flatMap(i=>(i.matches||[]).map(m=>m.title)))].join('\n'));
   $('csv').onclick=()=>{const rows=[['Filename','API rank','Anime title','AniList ID','Episode','Timestamp seconds','Similarity %','Adult','Status']];app.state.items.forEach(i=>(i.matches?.length?i.matches:[{}]).forEach((m,n)=>rows.push([i.name,n+1,m.title||'',m.anilistId||'',m.episode||'',m.seconds??'',m.similarity==null?'':(m.similarity*100).toFixed(1),m.adult==null?'Unknown':m.adult?'Adult':'Not adult',i.message])));const url=URL.createObjectURL(new Blob([serializeCSV(rows)],{type:'text/csv;charset=utf-8'}));const a=d.createElement('a');a.href=url;a.download='framefinder-results.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)};
  prefs.forEach(id=>$(id).addEventListener('change',persistPrefs));
    const updateNetworkStatus=()=>{
      const offline=w.navigator?.onLine===false;
      $('network-status').textContent=offline?'Offline':'Online';
      $('network-status').setAttribute('aria-label',offline?'Offline. Saved sessions remain readable; searching requires an internet connection.':'Online. Optimized images are sent to trace.moe when you start a search.');
      $('activity').textContent=offline?'Offline · saved sessions remain readable; search requires an internet connection.':'Ready · images are sent to trace.moe only when you start a search.';
    };
    updateNetworkStatus();windowRef.addEventListener('online',()=>{updateNetworkStatus();render()});windowRef.addEventListener('offline',()=>{updateNetworkStatus();render()});
   if(w.navigator?.serviceWorker){const appBase=new URL('./',w.location.href);w.navigator.serviceWorker.register(new URL('./sw.js',appBase),{scope:appBase.href,type:'module'}).catch(()=>{});}
   windowRef.addEventListener('pagehide',()=>{scheduler?.stop();app.state.items.forEach(i=>URL.revokeObjectURL(i.url));store.close()});
   const settings = d.querySelector('.settings');
   const mobile = w.matchMedia?.('(max-width: 700px)');
   if (settings && mobile?.matches) settings.open = false;
   mobile?.addEventListener?.('change', event => { if (settings) settings.open = !event.matches; });
   render();
   app.restore().then(()=>{for(const [id,value] of Object.entries(app.state.preferences))if($(id))$(id).value=value;restoring=false;if(app.state.interruptedIds.length)toast(`${app.state.interruptedIds.length} interrupted search${app.state.interruptedIds.length===1?'':'es'} restored for retry.`);render()});
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') initializeApp();
