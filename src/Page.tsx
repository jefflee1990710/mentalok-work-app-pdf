'use client';
/** @module workpdf/page */
import {useEffect,useRef,useState} from 'react';
import {TextLayer,type RenderTask} from 'pdfjs-dist';
import type {DocumentView} from './document.js';
import {selectionReader,type Viewport} from './selection.js';
import {t} from './labels.js';
export function Page({view,page,zoom}:{view:DocumentView;page:number;zoom:number}) {
  const ref=useRef<HTMLCanvasElement>(null);
  const layer=useRef<HTMLDivElement>(null);
  const [vp,setViewport]=useState<Viewport>();
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    const canvas=ref.current!,container=layer.current!;
    let stopped=false,task:RenderTask|undefined,text:TextLayer|undefined;
    void view.pdf.getPage(page).then(async source=>{
      if (stopped) return;
      const base=source.getViewport({scale:1});
      const scale=Math.min(zoom,8000/Math.max(base.width,base.height),Math.sqrt(12e6/(base.width*base.height)));
      const viewport=source.getViewport({scale});
      canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
      task=source.render({canvas,viewport});
      await task.promise;
      if (stopped) return;
      setViewport(viewport);canvas.dataset.ready=String(page);
      container.style.setProperty('--total-scale-factor',String(scale*source.userUnit));
      text=new TextLayer({textContentSource:source.streamTextContent(),container,viewport});
      await text.render();
      if (!stopped) view.selection=selectionReader(container,viewport,page);
    }).catch(()=>{if (!stopped&&!canvas.dataset.ready) setFailed(true);});
    return ()=>{stopped=true;task?.cancel();text?.cancel();view.selection=()=>null;};
  },[view,page,zoom]);
  return failed?<p role="alert">{t.failed}</p>:<article>
    <canvas ref={ref} aria-label={`${t.page} ${page}`}/><div className="textLayer" ref={layer}/>
    {vp&&view.marks.filter(mark=>mark.page===page).flatMap(mark=>mark.rects.map((rect,i)=>{
      const [x,y,r,b]=vp.convertToViewportRectangle(rect);
      return <mark key={`${mark.uid}-${i}`} style={{left:Math.min(x,r),top:Math.min(y,b),width:Math.abs(r-x),height:Math.abs(b-y)}}/>;
    }))}
  </article>;
}
