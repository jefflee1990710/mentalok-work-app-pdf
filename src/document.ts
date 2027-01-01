/** @module workpdf/document */
import {files,type FileHandle} from '@mentalok.io/app-sdk/files';
// Register the local handler before getDocument so PDF.js never creates a Worker.
import 'pdfjs-dist/build/pdf.worker.mjs';
import {getDocument,type PDFDocumentProxy} from 'pdfjs-dist';
import type {Placed,Stamp} from './placement.js';
import type {View} from './live.js';
import {formTool,xfaWritable,type Sheet} from './forms.js';
import {outline} from './outline.js';

export type DocumentView=View & {pdf:PDFDocumentProxy;scroll(n:number):void;readers:Map<number,View['selection']>;
  viewports:Map<number,Sheet['viewport']>;placed:Placed[];undo:Placed[][];redo:Placed[][];stamp?:Stamp;selected?:string;report(s:string):void;
  sheets:Map<number,Promise<Sheet>>;values:Map<string,string>;edited:Set<number>;writable:boolean};
const max=64*1024*1024;
async function bytes(file:File|FileHandle) {
  if (!/\.pdf$/i.test(file.name)) throw Error('extension');
  if (file instanceof File) {
    if (file.size>max) throw Error('size');
    return new Uint8Array(await file.arrayBuffer());
  }
  const chunks=[]; let size=0;
  for await (const chunk of files.readStream(file)) {
    size+=chunk.length;
    if (size>max) throw Error('size');
    chunks.push(chunk);
  }
  const data=new Uint8Array(size); let offset=0;
  for (const chunk of chunks) {data.set(chunk,offset);offset+=chunk.length;}
  return data;
}
export async function load(file:File|FileHandle,show:(n:number)=>void):Promise<DocumentView> {
  const task=getDocument({data:await bytes(file),isEvalSupported:false,useWasm:false,useWorkerFetch:false,enableXfa:true,maxImageSize:16777216});
  try {
    const pdf=await task.promise;
    if (!pdf.numPages) throw Error('empty');
    await pdf.getPage(1);
    const {info}=await pdf.getMetadata();
    // Hybrid forms and signed or restricted documents need a different save path.
    const writable=!("IsSignaturesPresent" in info&&info.IsSignaturesPresent)&&!(await pdf.getPermissions())&&
      (pdf.isPureXfa?await xfaWritable(pdf):!("IsXFAPresent" in info&&info.IsXFAPresent));
    const readers=new Map<number,View['selection']>();
    return {forms(this:DocumentView,...params){return formTool(this,...params);},pdf,writable,readers,placed:[],undo:[],redo:[],viewports:new Map(),report(){},scroll(){},sheets:new Map(),values:new Map(),edited:new Set(),id:crypto.randomUUID(),name:file.name,page:1,pages:pdf.numPages,
      marks:[],revision:0,saved:0,saving:false,selection:()=>{for(const read of readers.values()){const s=read();if(s)return s;}return null;},changed(){},review(){},outline:offset=>outline(pdf,offset),
      jump(this:DocumentView,n){if(Number.isInteger(n)&&n>=1&&n<=pdf.numPages){this.page=n;show(n);this.scroll(n);}},
      async text(n){
        const page=await pdf.getPage(n);
        const {items}=await page.getTextContent();
        return items.map(i=>'str' in i?i.str+(i.hasEOL?'\n':''):'').join('');
      }};
  } catch(error) {await task.destroy();throw error;}
}
