/** @module workpdf/forms — common widget model for the viewer, tools and save verification. */
import {PDFArray,PDFDict,PDFDocument,PDFName,PDFRef,PDFString} from 'pdf-lib';
import {getDocument,XfaLayer,type PDFDocumentProxy,type PDFPageProxy} from 'pdfjs-dist';
import {place,textStamp} from './placement.js';
import type {DocumentView} from './document.js';
import type {Viewport} from './selection.js';
export type Control=HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement;
export type Field={id:string;key:string;name:string;type:string;value:string;locked:boolean;max:number;
  options?:{value:string;label:string}[];rect?:number[];on?:string;off?:string;group?:string};
export type Sheet={fields:Field[];viewport:Viewport};
export async function xfaWritable(pdf:PDFDocumentProxy){
  try {
    const doc=await PDFDocument.load(await pdf.getData(),{updateMetadata:false});
    const form=doc.catalog.lookup(PDFName.of('AcroForm'),PDFDict);
    const packets=form.lookup(PDFName.of('XFA'),PDFArray);
    for(let i=0;i+1<packets.size();i+=2){
      const key=packets.get(i);
      if(key instanceof PDFString&&key.decodeText()==='datasets'&&packets.get(i+1) instanceof PDFRef)return true;
    }
  }catch{/* Unsupported packet or encryption: preview only. */}
  return false;
}
type LinkService=Parameters<typeof XfaLayer.render>[0]['linkService'];
const links:Pick<LinkService,'addLinkAttributes'>={addLinkAttributes(){}};
export async function xfaLayer(page:PDFPageProxy,viewport:Viewport,writable:boolean){
  const html=structuredClone(await page.getXfa());
  if(!html)throw Error('missing XFA');
  // Preserve the storage key that XfaLayer otherwise consumes internally.
  type Node={attributes?:Record<string,string>;children?:Node[]};
  function tag(node:Node){
    if(node.attributes?.dataId)node.attributes['data-storage']=node.attributes.dataId;
    node.children?.forEach(tag);
  }
  tag(html as Node);
  const div=document.createElement('div');
  XfaLayer.render({div,viewport,xfaHtml:html,linkService:links as LinkService});
  const fields:Field[]=[];
  for(const el of div.querySelectorAll<Control>('input,textarea,select,button')){
    const key=el.dataset.storage,group=el.name;
    el.removeAttribute('name');
    const type=el instanceof HTMLSelectElement?'select':el.type;
    if(el.type==='password'){el.value='';el.disabled=true;continue;}
    if(!key||!['text','textarea','select','checkbox','radio','number','date'].includes(type)||el.closest('.xfaPrintOnly')){el.disabled=true;continue;}
    const id=`x${page.pageNumber}-${fields.length}`;
    const on=el.getAttribute('xfaOn')??'1',off=el.getAttribute('xfaOff')??'0';
    const toggle=type==='radio'||type==='checkbox';
    const value=toggle?((el as HTMLInputElement).checked?on:off):el.value;
    const options=el instanceof HTMLSelectElement?Array.from(el.options,o=>({value:o.value,label:o.text})):undefined;
    const locked=!writable||el.disabled||el.hasAttribute('readonly')||!!el.closest('.xfaNonInteractive,.xfaDisabled,.xfaReadOnly')||el.hasAttribute('multiple');
    const name=el.getAttribute('aria-label')||el.title||el.closest('.xfaField')?.textContent?.trim().slice(0,120)||group||id;
    fields.push({id,key,type,name,options,value,locked,max:Number(el.getAttribute('maxlength'))||4000,...(toggle?{on,off,group}:{})});
    el.dataset.field=id;el.disabled=locked;el.setAttribute('aria-label',name);
  }
  return {div,fields};
}
export async function inspect(pdf:PDFDocumentProxy,n:number,writable:boolean):Promise<Sheet>{
  const page=await pdf.getPage(n),viewport=page.getViewport({scale:1,dontFlip:pdf.isPureXfa});
  if(pdf.isPureXfa)return {viewport,fields:(await xfaLayer(page,viewport,writable)).fields};
  const fields:Field[]=[];
  for(const a of await page.getAnnotations({intent:'display'})){
    if(a.subtype!=='Widget'||a.hidden||a.password||a.pushButton||(a.fieldFlags&0x100000)||a.fieldType==='Sig')continue;
    const type=a.checkBox?'checkbox':a.radioButton?'radio':a.fieldType==='Ch'?'select':a.fieldType==='Tx'?(a.multiLine?'textarea':'text'):null;
    if(!type)continue;
    const on=a.checkBox?a.exportValue:a.radioButton?a.buttonValue:undefined;
    const raw=Array.isArray(a.fieldValue)?a.fieldValue[0]:a.fieldValue;
    fields.push({id:a.id,key:a.id,name:a.fieldName||a.id,group:a.fieldName||a.id,type,rect:a.rect,
      locked:!!(a.readOnly||a.multiSelect||!writable),max:a.maxLen||4000,on,off:'Off',value:on?(raw===on?on:'Off'):(raw??''),
      options:a.options?.map((o:{exportValue:string;displayValue:string})=>({value:o.exportValue,label:o.displayValue}))});
  }
  return {viewport,fields};
}
export function sheet(view:DocumentView,n:number){
  let work=view.sheets.get(n);
  if(!work){work=inspect(view.pdf,n,view.writable);view.sheets.set(n,work);}
  return work;
}
export function valueOf(view:DocumentView,f:Field){
  const v=view.values.get(f.key);
  return v===undefined?f.value:f.on&&v!==f.on?f.off!:v;
}
export function fill(view:DocumentView,n:number,fields:Field[],field:Field,value:string){
  if(view.saving||field.locked||typeof value!=='string'||value.length>Math.min(4000,field.max)||value.includes('\0')||
    (field.type!=='textarea'&&/[\r\n]/.test(value))||(field.options&&!field.options.some(o=>o.value===value))||
    (field.on&&value!==field.on&&(field.type==='radio'||value!==field.off)))throw Error('invalid value');
  if(value===valueOf(view,field))return;
  if(['date','number'].includes(field.type)){
    const control=document.createElement('input');control.type=field.type;control.value=value;
    if(control.value!==value)throw Error('invalid value');
  }
  const radio=field.type==='radio';
  for(const f of fields){
    if(f!==field&&(f.locked||!radio||!field.group||f.group!==field.group||f.type!=='radio'||f.key===field.key))continue;
    const v=f===field?value:f.off!;
    view.values.set(f.key,v);
    view.pdf.annotationStorage.setValue(f.key,{value:view.pdf.isPureXfa?v:f.on?v===f.on:f.type==='select'?[v]:v});
  }
  view.edited.add(n);view.revision++;view.changed();
}
export async function formTool(view:DocumentView,op:string,page:number,args:Record<string,unknown>,valid:()=>boolean){
  const {fields,viewport}=await sheet(view,page);
  if(!valid())throw Error('stale revision');
  const {revision,id}=view;
  if(op==='pdf_fields'){
    const offset=Number(args.offset??0);
    if(!Number.isSafeInteger(offset)||offset<0)throw Error('invalid offset');
    const placed=view.placed.filter(p=>p.page===page&&p.text);
    const items=fields.slice(offset,offset+5).map(f=>{
      const value=valueOf(view,f),options=f.options??[];
      return {id:f.id,name:f.name.slice(0,160),type:f.type,locked:f.locked,max:Math.min(4000,f.max),on:f.on?.slice(0,100),off:f.off?.slice(0,100),
        value:value.slice(0,1000),truncated:value.length>1000,options:options.slice(0,12).map(o=>({value:o.value.slice(0,100),label:o.label.slice(0,100)})),optionCount:options.length};
    });
    const extra=placed.slice(Math.max(0,offset-fields.length),Math.max(0,offset+5-fields.length)).map(p=>({id:p.id,x:p.x,y:p.y,type:'placed',value:p.text}));
    return {id,page,revision,format:view.pdf.isPureXfa?'XFA':'PDF',width:viewport.width,height:viewport.height,items:[...items,...extra],next:offset+5<fields.length+placed.length?offset+5:null};
  }
  const old=view.placed.find(p=>p.page===page&&p.text&&p.id===args.field);
  if(op==='pdf_fill'&&(args.field==='+'||old)){
    if(revision!==args.revision||view.saving||args.expected!==(old?.text??''))throw Error('stale revision');
    if(typeof args.value!=='string')throw Error('invalid value');
    const added=place(view,viewport,page,old?.x??Number(args.x),old?.y??Number(args.y),textStamp(args.value),old);
    return {id,page,revision:view.revision,field:added.id,value:added.text,saved:false};
  }
  const f=fields.find(x=>x.id===args.field);
  if(op==='pdf_jump'&&(f||old)){
    view.jump(page);
    for(let i=0;i<60;i++){
      await new Promise<void>(resolve=>setTimeout(resolve,30));
      if(!valid()||view.page!==page)throw Error('stale revision');
      const el=document.querySelector<Control>(`[data-page="${page}"] [data-field="${CSS.escape((f??old)!.id)}"]`);
      if(el){el.scrollIntoView({block:'center'});el.focus();return {id,page,revision,focused:document.activeElement===el};}
    }
    throw Error('unknown field');
  }
  if(!f)throw Error('unknown field');
  if(op!=='pdf_fill'||args.revision!==revision||args.expected!==valueOf(view,f)||view.saving)throw Error('stale revision');
  if(typeof args.value!=='string')throw Error('invalid value');
  fill(view,page,fields,f,args.value);
  return {id,page,revision:view.revision,field:f.id,value:valueOf(view,f),saved:false};
}
export async function verified(view:DocumentView,bytes:Uint8Array){
  if(!view.edited.size)return bytes;
  const task=getDocument({data:bytes.slice(),enableXfa:true,isEvalSupported:false,useWasm:false,useWorkerFetch:false,maxImageSize:16777216});
  try{
    const pdf=await task.promise;
    if(pdf.numPages!==view.pages||pdf.isPureXfa!==view.pdf.isPureXfa)throw Error('form changed');
    const pages=view.pdf.isPureXfa?Array.from({length:view.pages},(_,i)=>i+1):view.edited;
    for(const n of pages){
      const before=await sheet(view,n),after=await inspect(pdf,n,true);
      if(before.fields.length!==after.fields.length||before.fields.some((f,i)=>{
        const other=after.fields[i];return other.id!==f.id||(!pdf.isPureXfa&&other.name!==f.name)||other.type!==f.type||other.value!==valueOf(view,f);
      }))throw Error('form changed');
    }
    return bytes;
  }finally{await task.destroy();}
}
