'use client';
/** @module workpdf/page */
import {retina} from './retina.js';
import {XfaPage} from './XfaPage.js';
import {useEffect,useRef,useState} from 'react';
import {Overlays} from './FillTools.js';
import {Fields} from './Fields.js';
import {AnnotationMode,TextLayer,type RenderTask} from 'pdfjs-dist';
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
    if (view.pdf.isPureXfa) return;
    let stopped=false,task:RenderTask|undefined,text:TextLayer|undefined;
    void view.pdf.getPage(page).then(async source=>{
      if (stopped) return;
      const scale=zoom;
      const viewport=source.getViewport({scale});
      const transform=retina(canvas,viewport);
      task=source.render({canvas,viewport,transform,annotationMode:AnnotationMode.ENABLE_FORMS});
      await task.promise;
      if (stopped) return;
      view.viewports.set(page,source.getViewport({scale:1}));
      setViewport(viewport);canvas.dataset.ready=String(page);
      container.style.setProperty('--total-scale-factor',String(scale*source.userUnit));
      text=new TextLayer({textContentSource:source.streamTextContent(),container,viewport});
      await text.render();
      if (!stopped) view.readers.set(page,selectionReader(container,viewport,page));
    }).catch(()=>{if (!stopped&&!canvas.dataset.ready) setFailed(true);});
    return ()=>{stopped=true;task?.cancel();text?.cancel();view.readers.delete(page);view.viewports.delete(page);
      if(!view.edited.has(page))view.sheets.delete(page);
      canvas.width=canvas.height=0;};
  },[view,page,zoom]);
  if (view.pdf.isPureXfa) return <article><XfaPage view={view} pdf={view.pdf} page={page} zoom={zoom}/></article>;
  return failed?<p role="alert">{t.failed}</p>:<article>
    <canvas ref={ref} aria-label={`${t.page} ${page}`}/><div className="textLayer" ref={layer}/>
    <Fields view={view} page={page} zoom={zoom}/>
    {vp&&view.marks.filter(mark=>mark.page===page).flatMap(mark=>mark.rects.map((rect,i)=>{
      const [x,y,r,b]=vp.convertToViewportRectangle(rect);
      return <mark key={`${mark.uid}-${i}`} style={{left:Math.min(x,r),top:Math.min(y,b),width:Math.abs(r-x),height:Math.abs(b-y)}}/>;
    }))}
    {vp&&<Overlays view={view} page={page} zoom={zoom}/>}
  </article>;
}
