'use client';
import {agentActions} from '@mentalok.io/app-sdk/agent';
/** @module workpdf/app */
import {useCallback,useEffect,useRef,useState} from 'react';
import {files,type FileHandle} from '@mentalok.io/app-sdk/files';
import {getInfo} from '@mentalok.io/app-sdk/web';
import {system} from '@mentalok.io/app-sdk/system';
import {load,type DocumentView} from './document.js';
import {listen} from './mailbox.js';
import {FillTools} from './FillTools.js';
import {Reader} from './Reader.js';
import {Sidebar,type Panel} from './Sidebar.js';
import {saveCopy} from './save.js';
import {execute} from './live.js';
import {Icon} from './Icon.js';
import {t} from './labels.js';

type Tab={doc:DocumentView;zoom:number;note:string};
const dirty=({doc}:Tab)=>doc.saved!==doc.revision;

export function App() {
  const tabs=useRef<Tab[]>([]);
  const watched=useRef<Tab|null>(null);
  const active=useRef<DocumentView|null>(null);
  const generation=useRef(0);
  const stopTools=useRef<()=>void>(()=>{});
  const stopWatch=useRef<()=>void>(()=>{});
  const picker=useRef<HTMLInputElement>(null);
  const [status,setStatus]=useState('');
  const [page,setPage]=useState(1);
  const [panel,setPanel]=useState<Panel>();
  const [,redraw]=useState(0);
  const [tools,toggle]=useState(false);
  const view=active.current;
  const current=tabs.current.find(tab=>tab.doc===view);
  const {zoom=100,note=''}=current??{};
  function setZoom(value:number){if(current){current.zoom=value;redraw(n=>n+1);}}
  function setNote(value:string){if(current){current.note=value;redraw(n=>n+1);}}
  const update=useCallback(()=>{
    redraw(n=>n+1);
    void system.setUnsaved(tabs.current.some(dirty)).catch(()=>{});
  },[]);
  const display=useCallback((doc:DocumentView|null)=>{
    stopTools.current();
    active.current=doc;
    setPanel(undefined);toggle(false);setStatus('');setPage(doc?.page??1);
    if(doc){
      doc.stamp=undefined;
      doc.changed=()=>{if(active.current===doc)setStatus('');update();};
      doc.report=message=>{if(active.current===doc)setStatus(message);};
      doc.review=()=>doc.report(t.review);
      if(!import.meta.env.DEV)stopTools.current=listen(doc,()=>active.current);
    }
    update();
  },[update]);
  async function close(tab:Tab){
    const {doc}=tab,revision=doc.revision;
    if(dirty(tab)&&!await system.confirm(t.discard).catch(e=>e?.code==='SDK_UNAVAILABLE'&&window.confirm(t.discard)))return;
    const index=tabs.current.indexOf(tab);
    if(index<0||tab.doc!==doc||doc.saving||doc.revision!==revision)return;
    if(watched.current===tab){stopWatch.current();stopWatch.current=()=>{};watched.current=null;}
    tabs.current.splice(index,1);
    if(doc===active.current)display((tabs.current[index]??tabs.current[index-1])?.doc??null);
    else update();
    void doc.pdf.destroy().catch(()=>{});
  }
  const open=useCallback(async(file:FileHandle|File)=>{
    if(active.current?.saving)throw Error('busy');
    const token=++generation.current;
    setStatus(t.loading);
    let timer:number|undefined,version=0,stop:(()=>void)|undefined;
    let tab:Tab|undefined;
    const clean=(old:DocumentView)=>watched.current===tab && tab?.doc===old && active.current===old && !old.saving;
    async function refresh(expected:number){
      const old=tab?.doc;
      if(!tab||!old||!clean(old))return;
      try {
        const revision=old.revision;
        if(dirty(tab) && !await system.confirm(t.discard).catch(()=>false))return;
        if(!clean(old)||revision!==old.revision||expected!==version)return;
        const next=await load(file,setPage);
        if(!clean(old)||revision!==old.revision||expected!==version){await next.pdf.destroy();return;}
        next.page=Math.min(old.page,next.pages);
        tab.doc=next;display(next);
        void old.pdf.destroy().catch(()=>{});
      }catch{if(clean(old)&&expected===version)setStatus(t.error);}
    }
    try {
      if(!(file instanceof File))stop=await files.watch(file,()=>{
        clearTimeout(timer);
        const expected=++version;
        timer=window.setTimeout(()=>void refresh(expected),450);
      }).catch(()=>undefined);
      const doc=await load(file,setPage);
      if(generation.current!==token||active.current?.saving){await doc.pdf.destroy();throw Error('stale');}
      // The host revokes the previous workspace read handle after acknowledgement.
      stopWatch.current();
      stopWatch.current=()=>{
        clearTimeout(timer);stop?.();
        if(!(file instanceof File))void files.close(file).catch(()=>{});
      };
      tab={doc,zoom:100,note:''};
      watched.current=tab;tabs.current.push(tab);display(doc);
    }catch(error){
      clearTimeout(timer);stop?.();
      if(generation.current===token)setStatus(t.error);
      throw error;
    }
  },[display]);
  useEffect(()=>{
    const unsubscribe=files.onOpen(open);
    function protect(event:BeforeUnloadEvent){
      if (tabs.current.some(dirty)) {event.preventDefault();event.returnValue=true;}
    }
    window.addEventListener('beforeunload',protect);
    return ()=>{window.removeEventListener('beforeunload',protect);unsubscribe();stopWatch.current();stopTools.current();generation.current++;for(const tab of tabs.current)void tab.doc.pdf.destroy();};
  },[open]);
  async function pick(){
    try {await getInfo();} catch(e){
      if ((e as {code?:string}).code==='SDK_UNAVAILABLE') picker.current?.click();
      else setStatus(t.error);
      return;
    }
    const file=await files.pickOpen();
    if (!file) return;
    try {
      await open(file);
    } catch(error){await files.close(file);throw error;}
  }
  async function share(from:number,to:number,selected=false){
    if(!view||!Number.isInteger(from)||!Number.isInteger(to)||from<1||to>view.pages||to<from)return setStatus(t.error);
    const selection=selected?view.selection():null;
    let text=selection?.text??'';
    if(!selection)for(let n=from;n<=to;n++){
      const content=await view.text(n);
      if(content.trim())text+=`[p. ${n}]\n${content}\n`;
      if(view!==active.current)return;
      if(text.length>65536)break;
    }
    agentActions({context:[{type:'selection',title:view.name,range:selection?`p. ${selection.page}`:`pp. ${from}–${to}`,text}],
      actions:['Summarize and cite page numbers','Explain this passage','Translate','Extract a table','Review contract clauses and flag risks','Compare with other supplied documents','Prepare a WorkDoc report','Prepare a WorkSheets data table']});
  }
  async function save(){
    if (!view||view.saving||view!==active.current) return;
    view.saving=true;setStatus(t.saving);
    try {
      if (await saveCopy(view,()=>active.current)) view.saved=view.revision;
      view.changed();
    } catch (e){setStatus(e instanceof Error&&e.message==='form changed'?t.verify:t.saveError);}
    finally {view.saving=false;redraw(n=>n+1);}
  }
  function highlight(){
    const selection=view?.selection();
    if (!view||!selection) {setStatus(t.select);return;}
    void execute(()=>active.current,'pdf_highlight',{id:view.id,page:selection.page,revision:view.revision,selection:selection.key,note}).then(()=>{
      setNote('');window.getSelection()?.removeAllRanges();setPanel('notes');
    }).catch(()=>setStatus(t.select));
  }
  return <main>
    <header><strong>WorkPDF</strong><span/>
      {view&&view.saved!==view.revision&&<small>{t.dirty}</small>}
      {view&&'mentalokWeb' in window&&<>
        <button onMouseDown={e=>e.preventDefault()} onClick={()=>void share(page,page,true).catch(()=>setStatus(t.error))} title={`AI · ${t.page} ${page}`} aria-label={`AI · ${t.page} ${page}`}><Icon name="ai"/></button>
        <details key={view.id}><summary title={`AI · ${t.page} 1–${view.pages}`} aria-label={`AI · ${t.page} 1–${view.pages}`}><Icon name="range"/></summary><form onSubmit={e=>{
          e.preventDefault();const data=new FormData(e.currentTarget);void share(Number(data.get('from')),Number(data.get('to'))).catch(()=>setStatus(t.error));
        }}>{['from','to'].map(key=><input key={key} aria-label={key} name={key} type="number" min={1} max={view.pages} defaultValue={key==='from'?1:view.pages} required/>)}<button title={`AI · ${t.page}`} aria-label={`AI · ${t.page}`}><Icon name="send"/></button></form></details>
      </>}
      {view&&<button disabled={view.saving} onClick={save} title={t.copy} aria-label={t.copy}><Icon name="copy"/></button>}
      <button className="primary" disabled={view?.saving} onClick={()=>void pick().catch(e=>{if(e?.message!=='cancelled')setStatus(t.error);})} title={t.open} aria-label={t.open}><Icon name="open"/></button>
      <input hidden type="file" accept=".pdf,application/pdf" ref={picker} onChange={event=>{
        const file=event.target.files?.[0]; event.target.value='';
        if (file) void open(file).catch(()=>{});
      }}/>
    </header>
    {view&&<div className="documents">
      {tabs.current.map(tab=><div key={tab.doc.id}>
        <button aria-pressed={view===tab.doc} title={tab.doc.name} disabled={view.saving}
          ref={el=>{if(el&&tab.doc===view)el.scrollIntoView({block:'nearest',inline:'nearest'});}}
          onClick={()=>{if(view!==tab.doc)display(tab.doc);}}>{tab.doc.name}{dirty(tab)?' •':''}</button>
        <button className="close" aria-label={`${t.close} ${tab.doc.name}`} disabled={tab.doc.saving} onClick={()=>void close(tab)}>×</button>
      </div>)}
    </div>}
    {view&&<nav>
      {(['pages','outline','notes'] as const).map(key=><button key={key} aria-label={t[key]} title={t[key]} aria-pressed={panel===key} onClick={()=>setPanel(panel===key?undefined:key)}><Icon name={key}/></button>)}
      <button aria-label={t.prev} title={t.prev} disabled={page<=1} onClick={()=>view.jump(page-1)}><Icon name="previous"/></button>
      <form key={page} onSubmit={event=>{event.preventDefault();view.jump(Number(new FormData(event.currentTarget).get('page')));}}>
        <input aria-label={t.page} name="page" required type="number" min="1" max={view.pages} defaultValue={page}/> / {view.pages}
      </form>
      <button disabled={page>=view.pages} onClick={()=>view.jump(page+1)} title={t.next} aria-label={t.next}><Icon name="next"/></button>
      <button disabled={zoom<=50} onClick={()=>setZoom(zoom-25)} title={t.out} aria-label={t.out}><Icon name="out"/></button>{zoom}%
      <button disabled={zoom>=300} onClick={()=>setZoom(zoom+25)} title={t.in} aria-label={t.in}><Icon name="in"/></button>
      {view.pdf.isPureXfa||!view.writable?<span>{view.pdf.isPureXfa?'XFA': 'PDF'}{!view.writable&&` · ${t.readOnly}`}</span>:<>
      <input className="note" maxLength={500} disabled={view.saving} aria-label={t.add} placeholder={t.add} value={note} onChange={e=>setNote(e.target.value)}/>
      <button disabled={view.saving} onMouseDown={event=>event.preventDefault()} onClick={highlight} title={t.highlight} aria-label={t.highlight}><Icon name="highlight"/></button>
      <button disabled={view.saving||!view.writable} aria-pressed={tools} onClick={()=>{view.stamp=undefined;toggle(!tools);}} title={t.fill} aria-label={t.fill}><Icon name="fill"/></button>
      {tools&&<FillTools key={view.id} view={view}/>}</>}
    </nav>}
    {status&&<p role="status">{status} {status===t.review&&<button onClick={()=>setStatus('')}>{t.cancel}</button>}</p>}
    <div className="workspace">
      {view&&panel&&<Sidebar key={view.id+panel} view={view} panel={panel}/>}
      {view?<Reader key={view.id} view={view} zoom={zoom/100} show={setPage}/>:!status&&<section><div className="welcome"><b>{t.read}</b><p>{t.intro}</p></div></section>}
    </div>
  </main>;
}
