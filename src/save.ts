/** @module workpdf/save — only user clicks may enter the file picker. */
import {files} from '@mentalok.io/app-sdk/files';
import {getInfo} from '@mentalok.io/app-sdk/web';
import type {DocumentView} from './document.js';
import {verified} from './forms.js';
import {annotate} from './export.js';
export async function saveCopy(view:DocumentView,current:()=>DocumentView|null) {
  const revision=view.revision;
  const valid=()=>view===current()&&revision===view.revision;
  const name=view.name.replace(/\.pdf$/i,'')+'-copy.pdf';
  const source=view.edited.size?await view.pdf.saveDocument():await view.pdf.getData();
  const bytes=await verified(view,await annotate(source,view.marks,view.placed));
  if (!valid()) throw Error('stale');
  try {await getInfo();} catch(e) {
    if ((e as {code?:string}).code!=='SDK_UNAVAILABLE'||!valid()) throw e;
    const link=document.createElement('a');link.download=name;
    link.href=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:'application/pdf'}));
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    return true;
  }
  const file=await files.pickSave(name);
  if (!file) return false;
  try {
    if (!valid()||file.name.toLowerCase()===view.name.toLowerCase()||!file.name.toLowerCase().endsWith('.pdf')) throw Error('not a copy');
    await files.writeStream(file,[bytes]);
    return true;
  } finally {await files.close(file);}
}
