/** @module workpdf/live — never reuse extracted text across tool calls. */
export type Rect=[number,number,number,number];
export type Selection={key:string;page:number;text:string;rects:Rect[]};
export type Mark=Selection & {note:string;uid:string};
export type Entry={title:string;page:number|null;depth:number};
export interface View {
  writable?:boolean;revision:number; saved:number; marks:Mark[]; saving:boolean;
  forms(op:string,page:number,args:Record<string,unknown>,valid:()=>boolean):Promise<unknown>;
  selection():Selection|null; changed():void; review():void;
  outline(offset:number):Promise<{items:Entry[];next:number|null}>;
  id:string; name:string; page:number; pages:number;
  text(page:number):Promise<string>; jump(page:number):void;
}
export async function execute(current:()=>View|null, op:string, args:Record<string,unknown>) {
  const view=current();
  if (!view) throw Error('no open PDF');
  const {id,name,page:visible,pages}=view;
  const {revision}=view;
  if (op==='pdf_state') return {id,name,page:visible,pages,revision,marks:view.marks?.length,unsaved:revision!==view.saved};
  if (args.id!==id) throw Error('stale document');
  if (op==='pdf_selection') {
    const s=view.selection();
    return {id,page:s?.page??visible,revision,selection:s?.key??null,text:s?.text??''};
  }
  if (op==='pdf_marks'||op==='pdf_outline') {
    const offset=args.offset??0;
    if (typeof offset!=='number'||!Number.isSafeInteger(offset)||offset<0) throw Error('invalid offset');
    if (op==='pdf_marks') return {id,revision,items:view.marks.slice(offset,offset+5).map(({uid,page,text,note})=>({uid,page,text:text.slice(0,150),note})),next:offset+5<view.marks.length?offset+5:null};
    const result=await view.outline(offset);
    if (current()!==view) throw Error('stale document');
    return {id,...result};
  }
  if (op==='pdf_highlight'||op==='pdf_save_copy') {
    if (view.writable===false||view.saving||args.revision!==revision) throw Error('stale revision');
    if (op==='pdf_save_copy') {view.review();return {status:'awaiting user',revision};}
    const s=view.selection();
    if (!s||s.key!==args.selection||args.page!==s.page) throw Error('stale selection');
    const note=args.note??'';
    if (typeof note!=='string'||note.length>500||view.marks.length>=500) throw Error('annotation limit');
    if (view.marks.some(m=>m.page===s.page&&m.key===s.key&&m.note===note)) throw Error('duplicate annotation');
    const uid=crypto.randomUUID();
    view.marks.push({...s,uid,note});view.revision++;view.changed();
    if (current()!==view||view.marks.at(-1)?.uid!==uid) throw Error('stale document');
    return {id,uid,revision:view.revision};
  }
  const page=args.page;
  if (typeof page!=='number'||!Number.isInteger(page)||page<1||page>pages) throw Error('invalid page');
  if (['pdf_fields','pdf_fill'].includes(op)||(op==='pdf_jump'&&args.field!==undefined))return view.forms(op,page,args,()=>current()===view&&view.revision===revision);
  if (op==='pdf_jump') {
    view.jump(page);
    if (current()!==view || view.page!==page) throw Error('stale document');
    return {id,page};
  }
  async function read(n:number) {
    const text=await view!.text(n);
    if (current()!==view) throw Error('stale document');
    return text;
  }
  if (op==='pdf_text') {
    const offset=args.offset??0;
    if (typeof offset!=='number'||!Number.isSafeInteger(offset)||offset<0) throw Error('invalid offset');
    const text=await read(page);
    return {id,page,text:text.slice(offset,offset+1000),next:text.length>offset+1000?offset+1000:null};
  }
  const query=args.query;
  if (op!=='pdf_search'||typeof query!=='string'||!query.trim()||query.length>80) throw Error('invalid query');
  const matches=[];
  const end=Math.min(page+5,pages+1);
  for (let n=page;n<end;n++) {
    const text=await read(n);
    const at=text.toLowerCase().indexOf(query.toLowerCase());
    if (at>=0) matches.push({page:n,snippet:text.slice(Math.max(0,at-40),at+query.length+40)});
  }
  return {id,matches,next:end<=pages?end:null};
}
