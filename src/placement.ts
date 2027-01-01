/** @module workpdf/placement — visual coordinates at 100%, origin at page top left. */
import type {DocumentView} from './document.js';
import type {Viewport} from './selection.js';
export type Stamp={image:HTMLCanvasElement;text?:string;width:number;height:number};
export type Placed=Stamp & {id:string;page:number;x:number;y:number;viewport:Viewport};
export function textStamp(text:string):Stamp{
  if(!text.trim()||text.length>240||/[\r\n\0]/.test(text))throw Error('invalid value');
  const image=document.createElement('canvas'),ctx=image.getContext('2d')!;
  const font='16px sans-serif';ctx.font=font;
  const width=Math.ceil(ctx.measureText(text).width)+6,height=24;
  if(width>2400)throw Error('invalid value');
  image.width=width*3;image.height=height*3;ctx.scale(3,3);ctx.font=font;ctx.fillStyle='#121e35';ctx.fillText(text,3,18);
  return {image,text,width,height};
}
export function change(view:DocumentView,next:Placed[]){
  if(view.saving||!view.writable||view.pdf.isPureXfa||next.length>100||next.reduce((sum,p)=>sum+p.image.width*p.image.height,0)>12e6)throw Error('annotation limit');
  view.undo.push(view.placed);if(view.undo.length>30)view.undo.shift();view.redo=[];
  view.placed=next;view.revision++;view.changed();
}
export function history(view:DocumentView,redo:boolean){
  if(view.saving)return;
  const next=(redo?view.redo:view.undo).pop();if(!next)return;
  (redo?view.undo:view.redo).push(view.placed);view.placed=next;view.revision++;view.changed();
}
export function place(view:DocumentView,viewport:Viewport,page:number,x:number,y:number,stamp:Stamp,old?:Placed){
  if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x+stamp.width>viewport.width||y+stamp.height>viewport.height)throw Error('invalid position');
  const item={...stamp,viewport,page,x,y,id:old?.id??`p${crypto.randomUUID()}`};
  change(view,old?view.placed.map(p=>p===old?item:p):[...view.placed,item]);
  return item;
}
