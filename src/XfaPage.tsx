'use client';
/** @module workpdf/xfa-page */
import {useEffect,useRef,useState} from 'react';
import type {PDFDocumentProxy} from 'pdfjs-dist';
import {valueOf,fill,xfaLayer,type Control} from './forms.js';
import type {DocumentView} from './document.js';
import {t} from './labels.js';
import './xfa.css';
export function XfaPage({pdf,page,zoom,view}:{pdf:PDFDocumentProxy;page:number;zoom?:number;view?:DocumentView}) {
  const ref=useRef<HTMLDivElement>(null),sync=useRef(()=>{});
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    const host=ref.current!;
    let stopped=false;
    void pdf.getPage(page).then(async source=>{
      const {width,height}=source.getViewport({scale:1});
      const scale=zoom??Math.min(114/width,160/height);
      const viewport=source.getViewport({scale,dontFlip:true});
      const {div,fields}=await xfaLayer(source,viewport,!!view?.writable);
      if(stopped)return;
      const controls=Array.from(div.querySelectorAll<Control>('[data-field]'));
      if(view){
        sync.current=()=>controls.forEach((el,i)=>{
          const f=fields[i],v=valueOf(view,f);el.disabled=view.saving||f.locked;
          if(f.on)(el as HTMLInputElement).checked=v===f.on;
          else if(el.value!==v)el.value=v;
        });
        controls.forEach((el,i)=>{
          const f=fields[i];
          if('maxLength' in el)el.maxLength=Math.min(4000,f.max);
          el.oninput=()=>{
            try{fill(view,page,fields,f,f.on?((el as HTMLInputElement).checked?f.on:f.off!):el.value);}catch{view.report(t.invalid);}finally{sync.current();}
          };
        });
        sync.current();
      }
      host.style.width=`${viewport.width}px`;host.style.height=`${viewport.height}px`;host.replaceChildren(div);
    }).catch(()=>{if(!stopped)setFailed(true);});
    return ()=>{stopped=true;sync.current=()=>{};host.replaceChildren();};
  },[pdf,page,zoom,view]);
  useEffect(()=>sync.current());
  return failed?<span role="alert">{t.failed}</span>:<div className="xfa-sheet" ref={ref} aria-hidden={zoom===undefined}/>;
}
