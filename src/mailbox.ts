/** @module workpdf/mailbox — a readable workflow snapshot alone never authorizes execution. */
import {workflow} from '@mentalok.io/app-sdk/workflow';
import {onLifecycle} from '@mentalok.io/app-sdk/web';
import {execute,type View} from './live.js';
type Request={id:string;token:string;until:number;op:string;args:Record<string,unknown>;claimed?:boolean};
type Lease={owner?:boolean;token?:string;until:number};

export function listen(view:View,current:()=>View|null) {
  const token=view.id;
  let stopped=false,hidden=false,epoch=0,lease=0;
  let timer:number;
  const visible=()=>!stopped&&!hidden&&!document.hidden&&current()===view;
  const leave=()=>workflow.run({operation:'leave',input:{token}}).catch(()=>{});
  async function poll(turn:number) {
    const live=()=>visible()&&turn===epoch;
    if (!live()) return;
    try {
      if (lease<Date.now()+5000) {
        const reply=await workflow.run({operation:'register',input:{token}}) as Lease|null;
        if (!live()) {if (!visible()) void leave();return;}
        // Read-only views receive {readonly:true} from the host, even if they can read state.
        if (reply?.owner!==true||reply.token!==token||!(reply.until>Date.now())) {lease=0;return;}
        lease=reply.until;
      }
      const snapshot=await workflow.state() as {request?:Request}|null;
      const request=snapshot?.request;
      if (!live()||!request||request.claimed||request.token!==token||request.until<=Date.now()) return;
      const {id,op,args}=request;
      const claim=await workflow.run({operation:'claim',input:{token,id}}) as {claimed?:boolean;token?:string;id?:string;until:number}|null;
      if (!live()||claim?.claimed!==true||claim.token!==token||claim.id!==id||!(claim.until>Date.now())) return;
      const selected=()=>live()&&claim.until>Date.now()?view:null;
      const result=await execute(selected,op,args).catch(e=>({error:['invalid position','invalid value','unknown field','invalid page','invalid offset','invalid query','stale document','stale selection','stale revision','annotation limit','duplicate annotation'].includes(e?.message)?e.message:'PDF read failed'}));
      if (selected()) await workflow.run({operation:'answer',input:{token,id,result}});
    } catch {lease=0;}
    finally {if (live()) timer=window.setTimeout(()=>void poll(turn),lease?250:2000);}
  }
  function refresh() {
    clearTimeout(timer);epoch++;lease=0;
    if (visible()) void poll(epoch); else void leave();
  }
  function stop() {
    if (stopped) return;
    stopped=true;refresh();unsubscribe();
    document.removeEventListener('visibilitychange',refresh);
    window.removeEventListener('pagehide',stop);
  }
  let unsubscribe=()=>{};
  try {
    unsubscribe=onLifecycle(state=>{
      if (state==='disposed') {stop();return;}
      if (hidden!==(state==='hidden')) {hidden=state==='hidden';refresh();}
    });
  } catch {return ()=>{};}
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('pagehide',stop);
  refresh();
  return stop;
}
