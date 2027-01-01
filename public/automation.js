/** @module workpdf/automation — QuickJS runs each transition under the host writer lock. */
function run({operation,input,state,runId}) {
  const now=Date.now();
  const views=state?.views?.filter(v=>v.until>now)??[];
  const token=views.length===1?views[0].token:null;
  const next={views};
  for (const key of ['request','response']) {
    const value=state?.[key];
    if (token && value?.token===token && value.until>now) next[key]=value;
  }
  const send=output=>({output,state:next});
  const error=message=>send(JSON.stringify({error:message}));
  if (operation==='register') {
    if (typeof input?.token!=='string'||!input.token||input.token.length>64||
        (views.length && input.token!==token)) return send({owner:false});
    const until=now+8000;
    next.views=[{token:input.token,until}];
    return send({owner:true,token:input.token,until});
  }
  if (operation==='leave') {
    if (token && token===input?.token) return {output:true,state:{views:[]}};
    return send(false);
  }
  const request=next.request;
  const matches=token && input?.token===token && request && request.id===input.id;
  if (operation==='claim') {
    if (!matches || request.claimed) return send({claimed:false});
    request.claimed=true;
    return send({claimed:true,token,id:request.id,until:Math.min(request.until,views[0].until)});
  }
  if (operation==='answer') {
    if (!matches || !request.claimed) return send(false);
    const output=JSON.stringify({...input.result,token,ticket:request.id});
    next.response={id:request.id,token,until:now+10000,output};
    delete next.request;
    return send(true);
  }
  if (!token) return error('stale');
  if (input==='') {
    if (operation!=='pdf_state') return send(JSON.stringify({token}));
  } else {
    try {input=JSON.parse(input);} catch {return error('invalid JSON');}
    if (input?.token!==token) return error('stale');
  }
  if (operation==='pdf_result') {
    if (next.response?.id && next.response.id===input.ticket) return send(next.response.output);
    return error(request && request.id===input.ticket?'pending':'expired');
  }
  if (!['pdf_fields','pdf_fill','pdf_state','pdf_text','pdf_search','pdf_jump','pdf_selection','pdf_highlight','pdf_marks','pdf_outline','pdf_save_copy'].includes(operation)) return error('unknown operation');
  if (next.response?.id===runId) return send(next.response.output);
  if (request && request.id!==runId) return error('busy');
  if (!request) {
    const {page,offset,query}=input;
    if (['pdf_fields','pdf_fill','pdf_text','pdf_search','pdf_jump','pdf_highlight'].includes(operation) && (!Number.isSafeInteger(page)||page<1)) return error('invalid page');
    const edit={};
    if(operation==='pdf_fill'||(operation==='pdf_jump'&&input.field!==undefined)){
      if(typeof input.field!=='string'||!input.field||input.field.length>128)return error('unknown field');
      edit.field=input.field;
      if(operation==='pdf_fill'){
        if(!Number.isSafeInteger(input.revision)||input.revision<0)return error('invalid revision');
        if([input.value,input.expected].some(v=>typeof v!=='string'||v.length>1000))return error('invalid value');
        if(input.field==='+'){
          if(!Number.isFinite(input.x)||!Number.isFinite(input.y))return error('invalid position');
          edit.x=input.x;edit.y=input.y;
        }
        edit.revision=input.revision;edit.expected=input.expected;edit.value=input.value;
      }
    }
    if (operation==='pdf_highlight'||operation==='pdf_save_copy') {
      if (!Number.isSafeInteger(input.revision)||input.revision<0) return error('invalid revision');
      edit.revision=input.revision;
      if (operation==='pdf_highlight') {
        if (typeof input.selection!=='string'||input.selection.length>64||typeof (input.note??'')!=='string'||input.note?.length>500) return error('invalid annotation');
        edit.selection=input.selection;edit.note=input.note;
      }
    }
    if (offset!==undefined && (!Number.isSafeInteger(offset)||offset<0)) return error('invalid offset');
    if (operation==='pdf_search' && (typeof query!=='string'||!query.trim()||query.length>80)) return error('invalid query');
    next.request={id:runId,token,op:operation,until:now+25000,args:{...edit,id:token,page:Number.isSafeInteger(page)?page:undefined,offset,query:operation==='pdf_search'?query:undefined}};
  }
  return send({awaitEditor:runId});
}
