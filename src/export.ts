/** @module workpdf/export — append standard Highlight annotations to a separate in-memory PDF. */
import {PDFDocument,PDFHexString} from 'pdf-lib';
import type {Mark} from './live.js';
export async function annotate(source:Uint8Array,marks:readonly Mark[]) {
  if (!marks.length) return source;
  const doc=await PDFDocument.load(source,{updateMetadata:false});
  for (const {page,rects,note,uid} of marks) {
    const xs=rects.flatMap(([x,,right])=>[x,right]);
    const ys=rects.flatMap(([,y,,top])=>[y,top]);
    const annotation=doc.context.obj({Type:'Annot',Subtype:'Highlight',F:4,C:[1,0.84,0.15],CA:0.45,
      Rect:[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)],
      QuadPoints:rects.flatMap(([x,y,r,t])=>[x,t,r,t,x,y,r,y]),
      NM:PDFHexString.fromText(uid??crypto.randomUUID()),Contents:PDFHexString.fromText(note)});
    doc.getPage(page-1).node.addAnnot(doc.context.register(annotation));
  }
  return doc.save();
}
