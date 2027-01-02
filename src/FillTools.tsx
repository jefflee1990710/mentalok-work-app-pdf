import {Icon} from './Icon.js';
'use client';
/** @module workpdf/fill-tools — signatures are placed only by the local user. */
import {useRef,useState} from 'react';
import type {DocumentView} from './document.js';
import {change,history,place,textStamp,type Placed,type Stamp} from './placement.js';
import {t} from './labels.js';
function signature(source:CanvasImageSource,w:number,h:number):Stamp{
  const scale=Math.min(1,960/w,480/h),image=document.createElement('canvas');
  image.width=Math.max(1,Math.round(w*scale));image.height=Math.max(1,Math.round(h*scale));
  image.getContext('2d')!.drawImage(source,0,0,image.width,image.height);
  const ratio=Math.min(180/w,90/h);
  return {image,width:w*ratio,height:h*ratio};
}
export function FillTools({view}:{view:DocumentView}){
  const [text,set]=useState(''),[error,fail]=useState(false);
  const dialog=useRef<HTMLDialogElement>(null),pad=useRef<HTMLCanvasElement>(null),file=useRef<HTMLInputElement>(null);
  const drawn=useRef(false);
  function choose(stamp?:Stamp){view.stamp=stamp;view.selected=undefined;view.changed();fail(false);}
  async function upload(f:File){
    try{
      if(!['image/png','image/jpeg'].includes(f.type)||f.size>5*1024*1024)throw Error();
      const bitmap=await createImageBitmap(f);
      try{if(bitmap.width*bitmap.height>16e6)throw Error();choose(signature(bitmap,bitmap.width,bitmap.height));}finally{bitmap.close();}
    }catch{fail(true);}
  }
  function clear(){pad.current!.getContext('2d')!.clearRect(0,0,960,360);drawn.current=false;}
  const selected=view.placed.find(p=>p.id===view.selected);
  return <fieldset disabled={view.saving} className="fill-tools">
    <input aria-label={t.text} placeholder={t.text} value={text} maxLength={240} onChange={e=>set(e.target.value)}/>
    <button disabled={!text.trim()} onClick={()=>{try{choose(textStamp(text));}catch{fail(true);}}} title={t.text} aria-label={t.text}><Icon name="text"/></button>
    {['✓','✕'].map(c=><button key={c} onClick={()=>choose(textStamp(c))} title={c} aria-label={c}><Icon name={c==='✓'?'check':'cancel'}/></button>)}
    <button onClick={()=>choose(textStamp(new Date().toLocaleDateString()))} title={t.date} aria-label={t.date}><Icon name="date"/></button>
    <button onClick={()=>{clear();dialog.current!.showModal();}} title={t.draw} aria-label={t.draw}><Icon name="draw"/></button>
    <button onClick={()=>file.current?.click()} title={t.image} aria-label={t.image}><Icon name="image"/></button>
    <input hidden ref={file} type="file" accept="image/png,image/jpeg" onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void upload(f);}}/>
    <button disabled={!view.undo.length} onClick={()=>history(view,false)} title={t.undo} aria-label={t.undo}><Icon name="undo"/></button>
    <button disabled={!view.redo.length} onClick={()=>history(view,true)} title={t.redo} aria-label={t.redo}><Icon name="redo"/></button>
    {selected&&<button onClick={()=>change(view,view.placed.filter(p=>p!==selected))} title={t.remove} aria-label={t.remove}><Icon name="remove"/></button>}
    {view.stamp&&<><span role="status">{t.place}</span><button onClick={()=>choose()} title={t.cancel} aria-label={t.cancel}><Icon name="cancel"/></button></>}
    {error&&<span role="alert">{t.invalid}</span>}
    <dialog ref={dialog} aria-label={t.draw}>
      <canvas ref={pad} width={960} height={360} aria-label={t.draw} onPointerDown={e=>{
        const c=e.currentTarget,ctx=c.getContext('2d')!;c.setPointerCapture(e.pointerId);
        ctx.beginPath();ctx.lineWidth=4;ctx.lineCap='round';ctx.strokeStyle='#111b3a';ctx.moveTo(e.nativeEvent.offsetX*960/c.clientWidth,e.nativeEvent.offsetY*360/c.clientHeight);
      }} onPointerMove={e=>{
        const c=e.currentTarget;if(!c.hasPointerCapture(e.pointerId))return;
        const ctx=c.getContext('2d')!;ctx.lineTo(e.nativeEvent.offsetX*960/c.clientWidth,e.nativeEvent.offsetY*360/c.clientHeight);ctx.stroke();drawn.current=true;
      }}/>
      <button onClick={clear}>{t.remove}</button><button onClick={()=>dialog.current!.close()}>{t.cancel}</button>
      <button className="primary" onClick={()=>{if(drawn.current){choose(signature(pad.current!,960,360));dialog.current!.close();}}}>{t.use}</button>
    </dialog>
  </fieldset>;
}
export function Overlays({view,page,zoom}:{view:DocumentView;page:number;zoom:number}){
  const drag=useRef<{p:Placed;x:number;y:number}|undefined>(undefined);
  const vp=view.viewports.get(page);
  if(!vp)return null;
  function apply(x:number,y:number,stamp:Stamp,p?:Placed){
    if(view.saving)return;
    try{
      const left=Math.max(0,Math.min(vp!.width-stamp.width,x)),top=Math.max(0,Math.min(vp!.height-stamp.height,y));
      view.selected=place(view,vp!,page,left,top,stamp,p).id;view.stamp=undefined;
    }catch{view.report(t.invalid);}
  }
  return <>{view.placed.filter(p=>p.page===page).map(p=><button key={p.id} className="placed" disabled={view.saving} aria-label={p.text??t.draw} aria-pressed={view.selected===p.id}
    data-field={p.id} style={{left:p.x*zoom,top:p.y*zoom,width:p.width*zoom,height:p.height*zoom}}
    onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag.current={p,x:e.clientX,y:e.clientY};view.selected=p.id;view.changed();}}
    onPointerMove={e=>{const d=drag.current;if(d?.p===p)e.currentTarget.style.transform=`translate(${e.clientX-d.x}px,${e.clientY-d.y}px)`;}}
    onPointerCancel={e=>{drag.current=undefined;e.currentTarget.style.transform='';}}
    onPointerUp={e=>{const d=drag.current;drag.current=undefined;e.currentTarget.style.transform='';if(d?.p===p&&(d.x!==e.clientX||d.y!==e.clientY))apply(p.x+(e.clientX-d.x)/zoom,p.y+(e.clientY-d.y)/zoom,p,p);}}
    onKeyDown={e=>{
      if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();change(view,view.placed.filter(item=>item!==p));}
      if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
        e.preventDefault();apply(p.x+Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft'),p.y+Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp'),p,p);
      }
    }}>
    <canvas width={p.image.width} height={p.image.height} ref={c=>{if(c){const ctx=c.getContext('2d')!;ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(p.image,0,0);}}}/>
  </button>)}
  {view.stamp&&<button aria-label={t.place} className="target" disabled={view.saving} onClick={e=>{
    const box=e.currentTarget.getBoundingClientRect();if(view.stamp)apply(e.detail?(e.clientX-box.left)/zoom:0,e.detail?(e.clientY-box.top)/zoom:0,view.stamp);
  }}/>}
  </>;
}
