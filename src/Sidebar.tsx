'use client';
/** @module workpdf/sidebar — bounded batches avoid rendering an entire document. */
import {useEffect,useState} from 'react';
import type {DocumentView} from './document.js';
import type {Entry} from './live.js';
import {Thumbnail} from './Thumbnail.js';
import {t} from './labels.js';
export type Panel='pages'|'outline'|'notes';
export function Sidebar({view,panel}:{view:DocumentView;panel:Panel}) {
  const size=panel==='pages'?6:20;
  const [offset,setOffset]=useState(panel==='pages'?Math.floor((view.page-1)/size)*size:0);
  useEffect(()=>{if(panel==='pages')setOffset(Math.floor((view.page-1)/size)*size);},[panel,view.page,size]);
  const [outline,setOutline]=useState<{items:Entry[];next:number|null}>();
  useEffect(()=>{
    if (panel!=='outline') return;
    let stale=false;setOutline(undefined);
    void view.outline(offset).then(data=>{if (!stale) setOutline(data);}).catch(()=>{if (!stale) setOutline({items:[],next:null});});
    return ()=>{stale=true;};
  },[view,panel,offset]);
  const total=panel==='pages'?view.pages:view.marks.length;
  const more=panel==='outline'?!!outline?.next:offset+size<total;
  return <aside>
    <div><button aria-label={t.prev} disabled={!offset} onClick={()=>setOffset(offset-size)}>‹</button> {t[panel]} <button aria-label={t.next} disabled={!more} onClick={()=>setOffset(offset+size)}>›</button></div>
    {panel==='pages'&&Array.from({length:Math.min(size,total-offset)},(_,i)=>offset+i+1).map(n=><button className="thumb" key={n} aria-current={n===view.page} onClick={()=>view.jump(n)}><Thumbnail pdf={view.pdf} page={n}/>{n}</button>)}
    {panel==='outline'&&(!outline?t.loading:!outline.items.length?t.empty:outline.items.map(({title,depth,page},i)=><button key={i} style={{paddingLeft:8+Math.min(depth,5)*10}} disabled={!page} onClick={()=>page&&view.jump(page)}>{title} {page}</button>))}
    {panel==='notes'&&(!total?t.empty:view.marks.slice(offset,offset+size).map(m=><div key={m.uid} className="entry"><button onClick={()=>view.jump(m.page)}>{m.page} · {m.text}</button><p>{m.note}</p><button disabled={view.saving} onClick={()=>{
      const index=view.marks.indexOf(m);if(index<0||view.saving)return;
      view.marks.splice(index,1);view.revision++;view.changed();if (index===offset&&offset&&offset===view.marks.length) setOffset(offset-size);
    }}>{t.remove}</button></div>))}
  </aside>;
}
