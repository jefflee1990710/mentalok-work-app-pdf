/** @module workpdf/selection — bind a live DOM range to its exact page and PDF coordinates. */
import type {PDFPageProxy} from 'pdfjs-dist';
import type {Rect,Selection} from './live.js';
export type Viewport=ReturnType<PDFPageProxy['getViewport']>;
export function selectionReader(layer:HTMLElement,viewport:Viewport,page:number) {
  let key='',fingerprint='';
  return ():Selection|null=>{
    const selected=window.getSelection();
    if (!selected||selected.isCollapsed||selected.rangeCount!==1||!layer.isConnected) return null;
    const range=selected.getRangeAt(0);
    if (!layer.contains(range.commonAncestorContainer)) return null;
    const text=selected.toString().trim();
    if (!text||text.length>1000) return null;
    const bounds=layer.getBoundingClientRect();
    const rects:Rect[]=[];
    for (const rect of range.getClientRects()) {
      const left=Math.max(bounds.left,rect.left),right=Math.min(bounds.right,rect.right);
      const top=Math.max(bounds.top,rect.top),bottom=Math.min(bounds.bottom,rect.bottom);
      if (left>=right||top>=bottom) continue;
      const [x,y]=viewport.convertToPdfPoint(left-bounds.left,top-bounds.top);
      const [r,b]=viewport.convertToPdfPoint(right-bounds.left,bottom-bounds.top);
      rects.push([Math.min(x,r),Math.min(y,b),Math.max(x,r),Math.max(y,b)]);
      if (rects.length>128) return null;
    }
    if (!rects.length) return null;
    const next=JSON.stringify([text,rects]);
    if (next!==fingerprint) {key=crypto.randomUUID();fingerprint=next;}
    return {key,text,page,rects};
  };
}
