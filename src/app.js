import { createSessionStore } from './storage/session-store.js';
import { createScheduler } from './search/scheduler.js';
import { searchPreparedImage } from './search/client.js';
import { runSearchPipeline } from './search/pipeline.js';
import { compressImage } from './images/compress.js';
import { isAcceptedImage, fingerprint, findDuplicate, imagesFromClipboard } from './images/files.js';
import { orderMatches } from './search/normalize.js';
import { serializeCSV } from './results/export.js';
import { adjacentResultId, parseResultHash, resultHash } from './results/navigation.js';
import { uploadLimitAt, uploadLimitIndex, formatSpacing, formatUploadLimit } from './settings.js';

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
  const settingValue = id => d.querySelector(`input[type="radio"][name="${id}"]:checked`)?.value ?? $(id)?.value;
  const store = createSessionStore();
  const app = createAppState({ store, onStorageFailure: message => { $('storage-warning').hidden = false; $('storage-warning').textContent = message; } });
  let running = false, adding = false, restoring = true, scheduler, runController = null;
  let pipelineProgress = { preparation: 0, search: 0, total: 0 };
  let focusResults = false, lastRoute = null, focusBeforeDetail = false;
  const toast = message => { $('toast').textContent = message; $('toast').classList.add('show'); setTimeout(() => $('toast').classList.remove('show'), 2400); };
  const prefs = ['candidates','viewmode','matchmode','nsfw','adultmin','noAdultThreshold','parallel','spacing','maxupload','maxdimension'];
  const threshold = () => $('noAdultThreshold').checked ? 0 : Number($('adultmin').value);
  function updateSettingOutputs() {
    $('parallel-output').value = `${$('parallel').value} ${$('parallel').value === '1' ? 'worker' : 'workers'}`;
    $('spacing-output').value = formatSpacing($('spacing').value);
    $('adultmin-output').value = `${Math.round(Number($('adultmin').value) * 100)}%`;
    $('adultmin').disabled = $('noAdultThreshold').checked;
    $('maxupload-output').value = formatUploadLimit(uploadLimitAt($('maxupload').value));
    $('maxdimension-output').value = `${$('maxdimension').value} px`;
    const spacing = Number($('spacing').value), workers = Number($('parallel').value);
    $('rate-caution').textContent = `Rate-limit guidance: ${workers} worker${workers === 1 ? '' : 's'} with a ${formatSpacing(spacing)} minimum between requests. Shorter spacing or more workers can increase rate-limit cooldowns; 10 seconds and 1 worker is the cautious setting.`;
  }
  const safePreview = value => { try { const url = new URL(value); return url.protocol === 'https:' ? url.href : ''; } catch { return ''; } };
  const text = (tag, cls, content) => { const el = d.createElement(tag); if (cls) el.className = cls; el.textContent = content ?? ''; return el; };
  function render() {
    const workspace = $('workspace');
    workspace.classList.toggle('focus-mode', focusResults);
    $('focus-results').textContent = focusResults ? 'Show setup' : 'Focus results';
    $('focus-results').setAttribute('aria-pressed', String(focusResults));
    const root = $('results'); root.className = `results ${settingValue('viewmode')}`; root.replaceChildren(); $('count').textContent = `(${app.state.items.length})`;
    const items = app.state.items;
    const completed=items.filter(i=>['done','error','stopped'].includes(i.state)).length;
    $('done').textContent=String(items.filter(i=>i.state==='done').length); $('found').textContent=String(items.filter(i=>i.matches?.length).length);
    $('active').textContent=String(items.filter(i=>i.state==='searching').length); $('queued').textContent=String(items.filter(i=>['ready','preparing','prepared'].includes(i.state)).length);
    const cooldownMs=scheduler?.cooldownRemaining?.()||0; $('cooldown').textContent=cooldownMs?`${Math.ceil(cooldownMs/1000)}s`:'—';
    const prepPercent=pipelineProgress.total?Math.round(100*pipelineProgress.preparation/pipelineProgress.total):0;
    const searchPercent=pipelineProgress.total?Math.round(100*pipelineProgress.search/pipelineProgress.total):0;
    $('prepare-progress-label').textContent=`Preparation ${pipelineProgress.preparation}/${pipelineProgress.total}`;
    $('prepare-progress-bar').style.width=`${prepPercent}%`;
    $('prepare-progress-bar').parentElement.setAttribute('aria-valuenow',String(prepPercent));
    $('search-progress-label').textContent=`API queue ${pipelineProgress.search}/${pipelineProgress.total}`;
    $('bar').style.width=`${searchPercent}%`;
    $('bar').parentElement.setAttribute('aria-valuenow',String(searchPercent));
    if (!items.length) root.append(text('div','empty','Select screenshots to build a frame-by-frame search session.'));
    items.forEach((item, index) => {
      const card = text('article','result'); card.dataset.itemId = item.id;
      const rail = text('div','frame-rail',String(index + 1).padStart(2,'0')); rail.setAttribute('aria-hidden','true');
      const link=d.createElement('a'); link.className='result-link'; link.href=resultHash(item.id); link.setAttribute('aria-label',`Open details for ${item.name}`);
      const img = d.createElement('img'); img.className='thumb'; img.src=item.url; img.alt='Screenshot preview'; link.append(img);
      const body=text('div','result-body'); body.append(text('div','filename',item.name));
       const matches=orderMatches(item.matches||[],{mode:settingValue('nsfw'),unique:settingValue('matchmode')==='unique',adultThreshold:threshold()});
       body.append(text('h3', '', matches[0]?.title || ({preparing:'Preparing image…',prepared:'Prepared · waiting to search',searching:'Searching frame…',error:'Search failed',stopped:'Search stopped'}[item.state] || 'Ready to search')));
      if (matches.length) {
       body.append(text('p','subtle',`${matches.length} candidates returned · showing ${Math.min(matches.length,Number(settingValue('candidates')))}`));
         const list=text('div','alternates'); matches.slice(0,Number(settingValue('candidates'))).forEach((match, rank) => {
          const row=text('div','candidate'); const preview=safePreview(match.preview);
          if(preview){const p=d.createElement('img');p.className='preview';p.src=preview;p.alt='Matched anime frame';p.loading='lazy';row.append(p)} else row.append(text('span','preview-placeholder','No preview'));
          const details=text('div','candidate-main'); details.append(text('div','candidate-title',`${rank+1}. ${match.title}`)); details.append(text('div','meta',`Ep ${match.episode ?? '—'} · ${match.seconds == null ? '—' : `${Math.floor(match.seconds/60)}:${String(Math.floor(match.seconds%60)).padStart(2,'0')}`} · ${(match.similarity*100).toFixed(1)}%`)); row.append(details);
          const copy=text('button','btn small','Copy title'); copy.type='button'; copy.dataset.copy=match.title; row.append(copy); list.append(row);
        });
        if(['compact','gallery'].includes(settingValue('viewmode'))){const more=text('details','compact-more');more.append(text('summary','',`Show ${Math.min(matches.length,Number(settingValue('candidates')))} matches`),list);body.append(more)}else body.append(list);
      }
      const foot=text('div','resultfoot'); foot.append(text('span',`status ${item.state==='done'?'ok':item.state==='error'?'error':''}`,item.message||item.state));
      const retry=text('button','btn small ghost','Retry'); retry.dataset.retry=item.id; retry.disabled=running||restoring||w.navigator?.onLine===false; foot.append(retry);
       const remove=text('button','btn small ghost','Remove'); remove.dataset.remove=item.id; remove.disabled=running; foot.append(remove); body.append(foot); card.append(rail,link,body); root.append(card);
    });
    const route=parseResultHash(w.location.hash);
    if(route){
      const item=items.find(value=>value.id===route);
      d.title=restoring?'Restoring result · FrameFinder':item?`${item.name} · FrameFinder`:'Result unavailable · FrameFinder';
      const panel=text('section','detail-view'); panel.setAttribute('aria-labelledby','detail-heading');
      if(restoring){const heading=text('h2','','Restoring local session…');heading.id='detail-heading';heading.tabIndex=-1;panel.append(heading,text('p','empty','Loading this saved result from this browser.'));}
      else if(!item){const heading=text('h2','','Screenshot unavailable');heading.id='detail-heading';heading.tabIndex=-1;panel.append(heading,text('p','','This result is not available in this browser’s saved session.'),Object.assign(d.createElement('a'),{href:'#',className:'detail-back',textContent:'Return to results'}));}
      else {
        const back=d.createElement('a');back.href='#';back.className='detail-back';back.textContent='← Back to results';panel.append(back);
        const heading=text('h2','','');heading.id='detail-heading';heading.tabIndex=-1;heading.append(text('span','detail-filename',item.name));panel.append(heading);
        const image=d.createElement('img');image.className='detail-image';image.src=item.url;image.alt=`Screenshot: ${item.name}`;panel.append(image);
        const matches=orderMatches(item.matches||[],{mode:settingValue('nsfw'),unique:false,adultThreshold:threshold()});
        panel.append(text('h3','detail-matches-heading',`${matches.length} scene matches`));
        if(!matches.length)panel.append(text('p','empty','No scene matches are available for this frame yet. Retry the search to try again.'));
        matches.forEach((match,index)=>{const row=text('article','candidate detail-candidate');row.append(text('strong','candidate-title',`${index+1}. ${match.title}`),text('p','meta',`AniList ${match.anilistId??'—'} · Episode ${match.episode??'—'} · ${match.seconds==null?'—':`${Math.floor(match.seconds/60)}:${String(Math.floor(match.seconds%60)).padStart(2,'0')}`} · ${match.similarity==null?'—':(match.similarity*100).toFixed(1)+'%'} · Adult: ${match.adult==null?'Unknown':match.adult?'Yes':'No'}`));const preview=safePreview(match.preview);if(preview){const p=d.createElement('img');p.src=preview;p.alt='Matched anime preview';p.className='preview';p.loading='lazy';row.append(p)}const copy=text('button','btn small','Copy title');copy.type='button';copy.dataset.copy=match.title;row.append(copy);panel.append(row)});
        const itemActions=text('div','detail-actions');itemActions.append(text('span','status',item.message||item.state));const retry=text('button','btn small','Retry search');retry.type='button';retry.dataset.retry=item.id;retry.disabled=running||restoring||w.navigator?.onLine===false;itemActions.append(retry);const remove=text('button','btn small ghost','Remove frame');remove.type='button';remove.dataset.remove=item.id;remove.disabled=running;itemActions.append(remove);panel.append(itemActions);
        const nav=text('nav','detail-nav');nav.setAttribute('aria-label','Navigate screenshot results');for(const [label,dir] of [['← Previous',-1],['Next →',1]]){const id=adjacentResultId(items,item.id,dir);if(id){const a=d.createElement('a');a.className='btn';a.href=resultHash(id);a.textContent=label;nav.append(a)}else{const b=text('span','btn disabled',label);b.setAttribute('aria-disabled','true');nav.append(b)}}panel.append(nav);
      }
      root.replaceChildren(panel);
    } else d.title='FrameFinder — Scene search desk';
    const offline = w.navigator?.onLine === false;
    $('search').disabled=running||adding||restoring||offline||!items.some(i=>['ready','error','stopped'].includes(i.state)); $('stop').disabled=!running;
    $('pick').disabled=running||adding||restoring; $('clear').disabled=running||adding||restoring||!items.length; $('copyall').disabled=!items.some(i=>i.matches?.length); $('copyreturned').disabled=$('copyall').disabled; $('copy-separate').disabled=$('copyall').disabled; $('csv').disabled=!items.length;
  }
  function persistPrefs(){const values=Object.fromEntries(prefs.map(id=>[id,id==='noAdultThreshold'?$(id).checked:id==='maxupload'?uploadLimitAt($(id).value):settingValue(id)])); app.preferences(values); render();}
  async function copy(value,message='Copied to clipboard.'){try{await w.navigator.clipboard.writeText(value);toast(message);return true}catch{toast('Clipboard access is unavailable here.');return false}}
  $('results').addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.copy)copy(b.dataset.copy);if(b.dataset.remove){const id=b.dataset.remove;const removed=await app.remove(app.state.items.find(i=>i.id===id));if(removed&&parseResultHash(w.location.hash)===id)w.location.hash='#';else render()}if(b.dataset.retry){const i=app.state.items.find(x=>x.id===b.dataset.retry);if(i){i.state='ready';i.matches=[];await run([i])}}});
  $('pick').onclick=()=> $('files').click(); $('files').onchange=e=>{addFiles(e.target.files);e.target.value=''};
  const drop=$('drop'); drop.addEventListener('dragover',e=>{e.preventDefault();drop.classList.add('drag')}); drop.addEventListener('dragleave',()=>drop.classList.remove('drag')); drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('drag');addFiles(e.dataTransfer.files)});
  d.addEventListener('paste',event=>{const images=imagesFromClipboard(event.clipboardData);if(!images.length)return;event.preventDefault();addFiles(images,{pasted:true})});
  async function addFiles(files,{pasted=false}={}){if(running||adding||restoring)return;adding=true;render();let added=0, skipped=0;for(const file of files){if(!isAcceptedImage(file)){skipped++;continue}try{if(await findDuplicate(file,app.state.items)){skipped++;continue}const id=globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random()}`;const extension={'image/png':'png','image/jpeg':'jpg','image/webp':'webp'}[file.type]||'img';const name=file.name||`${pasted?'Pasted frame':'Screenshot'} ${app.state.items.length+1}.${extension}`;const item={id,file,blob:file,name,type:file.type,size:file.size,hash:await fingerprint(file),url:URL.createObjectURL(file),state:'ready',matches:[],message:'Ready'};app.state.items.push(item);await app.save(item);added++}catch{skipped++}}adding=false;render();toast(`${added} added · ${skipped} skipped`)}
  async function run(target=app.state.items.filter(i=>['ready','error','stopped'].includes(i.state))){
    if(running||adding||restoring||w.navigator?.onLine===false||!target.length)return;
    running=true;
    const controller = new AbortController();
    runController = controller;
    pipelineProgress = { preparation: 0, search: 0, total: target.length };
    if(!scheduler)scheduler=createScheduler({spacingMs:Number($('spacing').value)});
    scheduler.resume();scheduler.setSpacing(Number($('spacing').value));
    const workerCount=Number($('parallel').value);
    const maxDimension=Number($('maxdimension').value);
    const maxBytes=uploadLimitAt($('maxupload').value);
    const started=Date.now();$('activity').textContent=`Searching ${target.length} frame${target.length===1?'':'s'}…`;render();
    const ticker=setInterval(()=>{
      const cooldownMs=scheduler.cooldownRemaining();$('cooldown').textContent=cooldownMs?`${Math.ceil(cooldownMs/1000)}s`:'—';
      $('elapsed').textContent=`${Math.floor((Date.now()-started)/1000)}s`;
    },500);
    let pipelineError;
    try{
      await runSearchPipeline(target,{
        workerCount,
        signal:controller.signal,
        prepare:(item,{signal})=>compressImage(item.blob??item.file,{documentRef:d,maxDimension,maxBytes,signal}),
        search:(item,blob,{signal})=>searchPreparedImage(blob,{scheduler,signal}),
        onState:async(item,state,message)=>{item.state=state;item.message=message;await app.save(item);render()},
        onResult:(item,result)=>{item.matches=result.matches;item.message=`${result.matches.length} matches · upload ${Math.round(result.uploadBytes/1024)} KB`},
        onPrepareSettled:()=>{pipelineProgress.preparation+=1;render()},
        onSearchSettled:()=>{pipelineProgress.search+=1;render()},
      });
    }catch(error){pipelineError=error}
    finally{
      clearInterval(ticker);running=false;
      runController=null;
      const matched=target.filter(item=>item.state==='done').length;
      const retryable=target.filter(item=>['error','stopped','interrupted'].includes(item.state)).length;
      $('activity').textContent=controller.signal.aborted
        ? `Search stopped. ${matched} matched; unfinished frames can be retried.`
        : pipelineError
          ? `Search ended unexpectedly: ${pipelineError.message}`
          : `Search finished. ${matched} of ${target.length} frames matched${retryable?`; ${retryable} can be retried`:''}.`;
      render();toast(controller.signal.aborted?'Search stopped.':pipelineError?'Search failed.':'Search complete.');
    }
  }
  $('search').onclick=()=>run(); $('stop').onclick=()=>{if(!runController)return;runController.abort();scheduler?.stop();$('activity').textContent='Stopping search…';render()};
  $('focus-results').onclick=()=>{focusResults=!focusResults;render();(focusResults?$('results-heading'):$('search')).focus()};
     $('clear').onclick=async()=>{if(running||adding||restoring)return;if(w.confirm('Clear this session, including saved screenshots and preferences?')){const cleared=await app.clear();if(cleared){const defaults={candidates:'3',viewmode:'list',matchmode:'scenes',nsfw:'similarity',adultmin:'0.85',parallel:'1',spacing:'10000',maxupload:'1',maxdimension:'1280'};for(const id of prefs){if(id==='noAdultThreshold'){$(id).checked=false;continue}const el=$(id);if(el.type==='radio')d.querySelector(`input[name="${id}"][value="${defaults[id]}"]`).checked=true;else el.value=defaults[id]}updateSettingOutputs()}render()}};
   $('copyall').onclick=()=>copy([...new Set(app.state.items.flatMap(i=>orderMatches(i.matches||[],{mode:settingValue('nsfw'),unique:settingValue('matchmode')==='unique',adultThreshold:threshold()}).slice(0,Number(settingValue('candidates'))).map(m=>m.title)))].join('\n'));
   $('copyreturned').onclick=()=>copy([...new Set(app.state.items.flatMap(i=>(i.matches||[]).map(m=>m.title)))].join('\n'));
   $('copy-separate').onclick=async()=>{
     const titles=[...new Set(app.state.items.flatMap(item=>(item.matches||[]).map(match=>match.title)))];
     if(!titles.length)return;
     try{
       if(!w.navigator.clipboard?.write||!w.ClipboardItem)throw new Error('Multiple clipboard items are unavailable');
       await w.navigator.clipboard.write(titles.map(title=>new w.ClipboardItem({'text/plain':new Blob([title],{type:'text/plain'})})));
       toast(`Copied ${titles.length} titles as separate clipboard items.`);
     }catch{
       try{await w.navigator.clipboard.writeText(titles.join('\n'));toast('Separate clipboard items are unavailable; copied one title per line.')}
       catch{toast('Clipboard access is unavailable here.')}
     }
   };
   $('csv').onclick=()=>{const rows=[['Filename','API rank','Anime title','AniList ID','Episode','Timestamp seconds','Similarity %','Adult','Status']];app.state.items.forEach(i=>(i.matches?.length?i.matches:[{}]).forEach((m,n)=>rows.push([i.name,n+1,m.title||'',m.anilistId||'',m.episode||'',m.seconds??'',m.similarity==null?'':(m.similarity*100).toFixed(1),m.adult==null?'Unknown':m.adult?'Adult':'Not adult',i.message])));const url=URL.createObjectURL(new Blob([serializeCSV(rows)],{type:'text/csv;charset=utf-8'}));const a=d.createElement('a');a.href=url;a.download='framefinder-results.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)};
   prefs.forEach(id=>{if(id==='noAdultThreshold')$(id).addEventListener('change',()=>{updateSettingOutputs();persistPrefs()});else if(['candidates','viewmode','matchmode','nsfw'].includes(id))d.querySelectorAll(`input[name="${id}"]`).forEach(input=>input.addEventListener('change',persistPrefs));else $(id).addEventListener('input',()=>{updateSettingOutputs();persistPrefs()})});
    const updateNetworkStatus=()=>{
      const offline=w.navigator?.onLine===false;
      $('network-status').textContent=offline?'Offline':'Online';
      $('network-status').setAttribute('aria-label',offline?'Offline. Saved sessions remain readable; searching requires an internet connection.':'Online. Optimized images are sent to trace.moe when you start a search.');
      $('activity').textContent=offline?'Offline · saved sessions remain readable; search requires an internet connection.':'Ready · images are sent to trace.moe only when you start a search.';
    };
     updateNetworkStatus();windowRef.addEventListener('online',()=>{updateNetworkStatus();render()});windowRef.addEventListener('offline',()=>{updateNetworkStatus();render()});
    const handleHashChange=()=>{
      const route=parseResultHash(w.location.hash);
      if(route){if(!lastRoute)focusBeforeDetail=focusResults;focusResults=true}
      else if(lastRoute){focusResults=focusBeforeDetail}
      lastRoute=route;render();
      if(route)d.querySelector('#detail-heading')?.focus();
    };
    windowRef.addEventListener('hashchange',handleHashChange);
   if(w.navigator?.serviceWorker){const appBase=new URL('./',w.location.href);w.navigator.serviceWorker.register(new URL('./sw.js',appBase),{scope:appBase.href,type:'module'}).catch(()=>{});}
  windowRef.addEventListener('pagehide',()=>{runController?.abort();scheduler?.stop();app.state.items.forEach(i=>URL.revokeObjectURL(i.url));store.close()});
   const settings = d.querySelector('.settings');
    const mobile = w.matchMedia?.('(max-width: 600px)');
   if (settings && mobile?.matches) settings.open = false;
   mobile?.addEventListener?.('change', event => { if (settings) settings.open = !event.matches; });
    updateSettingOutputs();render();
      app.restore().then(()=>{for(const [id,value] of Object.entries(app.state.preferences)){if(id==='noAdultThreshold'){$(id).checked=Boolean(value);continue}if(id==='maxupload'){$(id).value=uploadLimitIndex(value);continue}if(id==='adultmin'&&Number(value)===0){$('noAdultThreshold').checked=true;continue}if(['candidates','viewmode','matchmode','nsfw'].includes(id)){const input=d.querySelector(`input[name="${id}"][value="${value}"]`);if(input)input.checked=true}else if($(id))$(id).value=value}updateSettingOutputs();restoring=false;const route=parseResultHash(w.location.hash);if(route){focusBeforeDetail=false;focusResults=true;lastRoute=route}if(app.state.interruptedIds.length)toast(`${app.state.interruptedIds.length} interrupted search${app.state.interruptedIds.length===1?'':'es'} restored for retry.`);render();if(route)d.querySelector('#detail-heading')?.focus()});
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') initializeApp();
