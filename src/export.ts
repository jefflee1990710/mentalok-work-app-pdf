/** @module workpdf/export — append standard Highlight annotations to a separate in-memory PDF. */
import type {Placed} from './placement.js';
import {degrees,PDFDocument,PDFHexString} from 'pdf-lib';
import type {Mark} from './live.js';
export async function annotate(source:Uint8Array,marks:readonly Mark[],placed:readonly Placed[]=[]) {
  if (!marks.length&&!placed.length) return source;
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
  for(const item of placed){
    const {viewport,x,y,width,height}=item;
    const [left,bottom]=viewport.convertToPdfPoint(x,y+height);
    const png=await doc.embedPng(item.image.toDataURL('image/png'));
    doc.getPage(item.page-1).drawImage(png,{x:left,y:bottom,width:width/viewport.userUnit,height:height/viewport.userUnit,rotate:degrees(viewport.rotation)});
  }
  return doc.save({updateFieldAppearances:false});
}
