'use client';
/** @module workpdf/thumbnail */
import {retina} from './retina.js';
import {XfaPage} from './XfaPage.js';
import {useEffect,useRef} from 'react';
import type {PDFDocumentProxy,RenderTask} from 'pdfjs-dist';
export function Thumbnail({pdf,page}:{pdf:PDFDocumentProxy;page:number}) {
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    if (pdf.isPureXfa) return;
    let stopped=false,task:RenderTask|undefined;
    void pdf.getPage(page).then(source=>{
      if (stopped) return;
      const canvas=ref.current!,base=source.getViewport({scale:1});
      const viewport=source.getViewport({scale:Math.min(114/base.width,160/base.height)});
      const transform=retina(canvas,viewport);
      task=source.render({canvas,viewport,transform});return task.promise;
    }).catch(()=>{});
    return ()=>{stopped=true;task?.cancel();};
  },[pdf,page]);
  if (pdf.isPureXfa) return <XfaPage pdf={pdf} page={page}/>;
  return <canvas ref={ref} width={114} height={150}/>;
}
