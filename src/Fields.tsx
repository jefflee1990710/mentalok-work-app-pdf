'use client';
/** @module workpdf/fields */
import {useEffect,useState} from 'react';
import type {DocumentView} from './document.js';
import {fill,sheet,valueOf,type Sheet} from './forms.js';
import {t} from './labels.js';
export function Fields({view,page,zoom}:{view:DocumentView;page:number;zoom:number}){
  const [data,set]=useState<Sheet>();
  const [error,fail]=useState(false);
  useEffect(()=>{void sheet(view,page).then(set).catch(()=>fail(true));},[view,page]);
  if(error)return <span role="alert">{t.failed}</span>;
  if(!data)return null;
  return data.fields.map(f=>{
    const [x,y,r,b]=data.viewport.convertToViewportRectangle(f.rect!);
    const height=Math.abs(b-y)*zoom;
    const props={key:f.id,'data-field':f.id,'aria-label':f.name,disabled:f.locked||view.saving,
      className:'widget',style:{top:Math.min(y,b)*zoom,left:Math.min(x,r)*zoom,width:Math.abs(r-x)*zoom,height,fontSize:Math.min(14*zoom,height*.75)},
      value:valueOf(view,f),maxLength:Math.min(4000,f.max),onChange:(e:React.ChangeEvent<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>)=>{
        const el=e.currentTarget;try{fill(view,page,data.fields,f,f.on?((el as HTMLInputElement).checked?f.on:f.off!):el.value);}catch{view.report(t.invalid);}
      }};
    const {key,...attrs}=props;
    if(f.type==='select')return <select key={key} {...attrs}>{!props.value&&<option disabled value=""/>}{f.options?.map((o,i)=><option key={i} value={o.value}>{o.label}</option>)}</select>;
    if(f.type==='textarea')return <textarea key={key} {...attrs}/>;
    return <input key={key} {...attrs} type={f.type} checked={f.on?props.value===f.on:undefined}/>;
  });
}
