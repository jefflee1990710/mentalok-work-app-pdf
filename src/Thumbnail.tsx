'use client';
/** @module workpdf/thumbnail */
import {useEffect,useRef} from 'react';
import type {PDFDocumentProxy,RenderTask} from 'pdfjs-dist';
export function Thumbnail({pdf,page}:{pdf:PDFDocumentProxy;page:number}) {
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    let stopped=false,task:RenderTask|undefined;
    void pdf.getPage(page).then(source=>{
      if (stopped) return;
      const canvas=ref.current!,base=source.getViewport({scale:1});
      const viewport=source.getViewport({scale:Math.min(114/base.width,160/base.height)});
      canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
      task=source.render({canvas,viewport});return task.promise;
    }).catch(()=>{});
    return ()=>{stopped=true;task?.cancel();};
  },[pdf,page]);
  return <canvas ref={ref} width={114} height={150}/>;
}
