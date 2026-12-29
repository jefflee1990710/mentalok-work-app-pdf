'use client';
import {agentActions} from '@mentalok.io/app-sdk/agent';
/** @module workpdf/app */
import {useCallback,useEffect,useRef,useState} from 'react';
import {files,type FileHandle} from '@mentalok.io/app-sdk/files';
import {getInfo} from '@mentalok.io/app-sdk/web';
import {system} from '@mentalok.io/app-sdk/system';
import {load,type DocumentView} from './document.js';
import {listen} from './mailbox.js';
import {Page} from './Page.js';
import {Sidebar,type Panel} from './Sidebar.js';
import {saveCopy} from './save.js';
import {execute} from './live.js';
import {t} from './labels.js';

export function App() {
  const active=useRef<DocumentView|null>(null);
  const generation=useRef(0);
  const stopTools=useRef<()=>void>(()=>{});
  const picker=useRef<HTMLInputElement>(null);
  const [status,setStatus]=useState('');
  const [page,setPage]=useState(1);
  const [zoom,setZoom]=useState(100);
  const [panel,setPanel]=useState<Panel>();
  const [,redraw]=useState(0);
  const [note,setNote]=useState('');
  const view=active.current;
  const open=useCallback(async(file:FileHandle|File)=>{
    const token=++generation.current;
    const previous=active.current;
    if (previous?.saving) throw Error('busy');
    if (previous&&previous.revision!==previous.saved) {
      const revision=previous.revision;
      const discard=await system.confirm(t.discard).catch(e=>e?.code==='SDK_UNAVAILABLE'&&window.confirm(t.discard));
      if (!discard||token!==generation.current||previous.revision!==revision||previous.saving) throw Error('cancelled');
    }
    active.current=null;stopTools.current();
    setStatus(t.loading);setNote('');setPanel(undefined);
    void previous?.pdf.destroy().catch(()=>{});
    void system.setUnsaved(false).catch(()=>{});
    try {
      const next=await load(file,setPage);
      if (generation.current!==token) {await next.pdf.destroy();throw Error('stale');}
      next.changed=()=>{
        if (active.current!==next) return;
        redraw(n=>n+1);setStatus('');
        void system.setUnsaved(next.saved!==next.revision).catch(()=>{});
      };
      next.review=()=>setStatus(t.review);
      active.current=next;setPage(1);setZoom(100);setStatus('');
      if (!import.meta.env.DEV) stopTools.current=listen(next,()=>active.current);
    } catch (error) {
      if (generation.current===token) setStatus(t.error);
      throw error;
    }
  },[]);
  useEffect(()=>{
    const unsubscribe=files.onOpen(open);
    function protect(event:BeforeUnloadEvent){
      const doc=active.current;
      if (doc&&doc.saved!==doc.revision) {event.preventDefault();event.returnValue=true;}
    }
    window.addEventListener('beforeunload',protect);
    return ()=>{window.removeEventListener('beforeunload',protect);unsubscribe();stopTools.current();generation.current++;void active.current?.pdf.destroy();};
  },[open]);
  async function pick(){
    try {await getInfo();} catch(e){
      if ((e as {code?:string}).code==='SDK_UNAVAILABLE') picker.current?.click();
      else setStatus(t.error);
      return;
    }
    const file=await files.pickOpen();
    if (!file) return;
    try {await open(file);} finally {await files.close(file);}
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
    } catch {setStatus(t.saveError);}
    finally {view.saving=false;redraw(n=>n+1);}
  }
  function highlight(){
    const selection=view?.selection();
    if (!view||!selection) {setStatus(t.select);return;}
    void execute(()=>active.current,'pdf_highlight',{id:view.id,page,revision:view.revision,selection:selection.key,note}).then(()=>{
      setNote('');window.getSelection()?.removeAllRanges();setPanel('notes');
    }).catch(()=>setStatus(t.select));
  }
  return <main>
    <header><strong>WorkPDF</strong><span title={view?.name}>{view?.name}</span>
      {view&&view.saved!==view.revision&&<small>{t.dirty}</small>}
      {view&&'mentalokWeb' in window&&<>
        <button onMouseDown={e=>e.preventDefault()} onClick={()=>void share(page,page,true).catch(()=>setStatus(t.error))}>AI · {page}</button>
        <details key={view.name+view.pages}><summary>AI · 1–{view.pages}</summary><form onSubmit={e=>{
          e.preventDefault();const data=new FormData(e.currentTarget);void share(Number(data.get('from')),Number(data.get('to'))).catch(()=>setStatus(t.error));
        }}>{['from','to'].map(key=><input key={key} aria-label={key} name={key} type="number" min={1} max={view.pages} defaultValue={key==='from'?1:view.pages} required/>)}<button>AI</button></form></details>
      </>}
      {view&&<button disabled={view.saving} onClick={save}>{t.copy}</button>}
      <button className="primary" disabled={view?.saving} onClick={()=>void pick().catch(e=>{if(e?.message!=='cancelled')setStatus(t.error);})}>{t.open}</button>
      <input hidden type="file" accept=".pdf,application/pdf" ref={picker} onChange={event=>{
        const file=event.target.files?.[0]; event.target.value='';
        if (file) void open(file).catch(()=>{});
      }}/>
    </header>
    {view&&<nav>
      {(['pages','outline','notes'] as const).map(key=><button key={key} aria-pressed={panel===key} onClick={()=>setPanel(panel===key?undefined:key)}>{t[key]}</button>)}
      <button aria-label={t.prev} disabled={page<=1} onClick={()=>view.jump(page-1)}>‹</button>
      <form key={page} onSubmit={event=>{event.preventDefault();view.jump(Number(new FormData(event.currentTarget).get('page')));}}>
        <input aria-label={t.page} name="page" required type="number" min="1" max={view.pages} defaultValue={page}/> / {view.pages}
      </form>
      <button aria-label={t.next} disabled={page>=view.pages} onClick={()=>view.jump(page+1)}>›</button>
      <button aria-label={t.out} disabled={zoom<=50} onClick={()=>setZoom(zoom-25)}>−</button>{zoom}%
      <button aria-label={t.in} disabled={zoom>=300} onClick={()=>setZoom(zoom+25)}>+</button>
      <input className="note" maxLength={500} disabled={view.saving} aria-label={t.add} placeholder={t.add} value={note} onChange={e=>setNote(e.target.value)}/>
      <button disabled={view.saving} onMouseDown={event=>event.preventDefault()} onClick={highlight}>{t.highlight}</button>
    </nav>}
    {status&&<p role="status">{status} {status===t.review&&<button onClick={()=>setStatus('')}>{t.cancel}</button>}</p>}
    <div className="workspace">
      {view&&panel&&<Sidebar key={view.id+panel} view={view} panel={panel}/>}
      <section key={`${view?.id}-${page}-${zoom}`}>
        {view?<Page view={view} page={page} zoom={zoom/100}/>:!status&&<div className="welcome"><b>{t.read}</b><p>{t.intro}</p></div>}
      </section>
    </div>
  </main>;
}
