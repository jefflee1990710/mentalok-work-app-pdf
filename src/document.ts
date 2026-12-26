/** @module workpdf/document */
import {files,type FileHandle} from '@mentalok.io/app-sdk/files';
// Register the local handler before getDocument so PDF.js never creates a Worker.
import 'pdfjs-dist/build/pdf.worker.mjs';
import {getDocument,type PDFDocumentProxy} from 'pdfjs-dist';
import type {View} from './live.js';
import {outline} from './outline.js';

export type DocumentView=View & {pdf:PDFDocumentProxy};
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
  const task=getDocument({data:await bytes(file),isEvalSupported:false,useWasm:false,useWorkerFetch:false,enableXfa:false,maxImageSize:16777216});
  try {
    const pdf=await task.promise;
    if (!pdf.numPages) throw Error('empty');
    await pdf.getPage(1);
    return {pdf,id:crypto.randomUUID(),name:file.name,page:1,pages:pdf.numPages,
      marks:[],revision:0,saved:0,saving:false,selection:()=>null,changed(){},review(){},outline:offset=>outline(pdf,offset),
      jump(this:DocumentView,n){this.page=n;show(n);},
      async text(n){
        const page=await pdf.getPage(n);
        const {items}=await page.getTextContent();
        return items.map(i=>'str' in i?i.str+(i.hasEOL?'\n':''):'').join('');
      }};
  } catch(error) {await task.destroy();throw error;}
}
