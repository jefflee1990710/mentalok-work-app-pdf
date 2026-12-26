/** @module workpdf/outline — resolve internal destinations only, never follow URLs. */
import type {PDFDocumentProxy} from 'pdfjs-dist';
import type {Entry} from './live.js';
export async function outline(pdf:PDFDocumentProxy,offset:number) {
  type Nodes=NonNullable<Awaited<ReturnType<typeof pdf.getOutline>>>;
  const root=await pdf.getOutline()??[];
  const stack:{nodes:Nodes;index:number}[]=[{nodes:root,index:0}];
  const items:Entry[]=[];
  let count=0;
  while (stack.length && count<5000) {
    const frame=stack[stack.length-1];
    if (frame.index>=frame.nodes.length) {stack.pop();continue;}
    const node=frame.nodes[frame.index++];
    const depth=stack.length-1;
    if (node.items?.length&&depth<32) stack.push({nodes:node.items,index:0});
    if (count++<offset) continue;
    if (items.length===20) return {items,next:offset+20};
    let page=null;
    try {
      const dest=typeof node.dest==='string'?await pdf.getDestination(node.dest):node.dest;
      if (dest?.length) {
        const index=typeof dest[0]==='number'?dest[0]:await pdf.getPageIndex(dest[0]);
        if (Number.isInteger(index)&&index>=0&&index<pdf.numPages) page=index+1;
      }
    } catch { /* Broken destinations remain non-clickable. */ }
    items.push({title:node.title.slice(0,120),page,depth});
  }
  return {items,next:null};
}
