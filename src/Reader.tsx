'use client';
/** @module workpdf/reader — measure only near the viewport and anchor changes to the visible page. */
import {useLayoutEffect,useRef,useState} from 'react';
import type {DocumentView} from './document.js';
import {Page} from './Page.js';
import {t} from './labels.js';
export function Reader({view,zoom,show}:{view:DocumentView;zoom:number;show:(n:number)=>void}){
  const ref=useRef<HTMLElement>(null);
  const heights=useRef(new Map<number,number>());
  const [range,set]=useState([view.page,view.page]);
  const anchor=useRef({page:view.page,offset:0});
  const [failed,fail]=useState(false);
  const [density,dpr]=useState(devicePixelRatio);
  const [layout,update]=useState(()=>new Float64Array(view.pages+1));
  useLayoutEffect(()=>{
    const el=ref.current!,sizes=heights.current;
    const pending=new Set<number>();
    let stopped=false,frame=0;
    const tops=new Float64Array(view.pages+1);
    const extent=()=>tops[view.pages-1]+Math.max(el.clientHeight,tops[view.pages]-tops[view.pages-1]);
    function measure(){
      for(let i=1;i<=view.pages;i++)tops[i]=tops[i-1]+(sizes.get(i)??sizes.get(1)??792)*zoom+18;
      update(tops.slice());
    }
    function locate(y:number){
      let lo=1,hi=view.pages;
      while(lo<hi){const mid=(lo+hi)>>1;if(tops[mid]<=y)lo=mid+1;else hi=mid;}
      return lo;
    }
    function restore(){
      const {page,offset}=anchor.current;
      el.firstElementChild!.setAttribute('style',`height:${extent()}px`);
      el.scrollTop=tops[page-1]+offset*zoom;
    }
    function refresh(){
      if(stopped)return;
      const y=el.scrollTop,h=el.clientHeight;
      const page=el.scrollHeight>h&&y+h>=el.scrollHeight-1?view.pages:locate(y+Math.min(h*.35,160));
      anchor.current={page,offset:(y-tops[page-1])/zoom};
      if(view.page!==page){view.page=page;show(page);}
      const start=Math.max(1,locate(y)-1),end=Math.min(view.pages,locate(y+h)+1);
      set(old=>old[0]===start&&old[1]===end?old:[start,end]);
      for(let i=start;i<=end;i++){
        if(sizes.has(i)||pending.has(i))continue;
        pending.add(i);
        void view.pdf.getPage(i).then(p=>{
          if(stopped)return;
          const vp=p.getViewport({scale:1});
          if(!(vp.height>0&&vp.width>0))throw Error('size');
          sizes.set(i,vp.height);measure();restore();refresh();
        }).catch(()=>{if(!stopped)fail(true);});
      }
    }
    view.scroll=n=>{
      anchor.current={page:n,offset:0};restore();refresh();
      view.page=n;show(n);
    };
    function schedule(){cancelAnimationFrame(frame);frame=requestAnimationFrame(refresh);}
    const observer=new ResizeObserver(()=>{el.firstElementChild!.setAttribute('style',`height:${extent()}px`);schedule();});observer.observe(el);
    const resize=()=>dpr(devicePixelRatio);
    window.addEventListener('resize',resize);el.addEventListener('scroll',schedule);
    measure();restore();refresh();
    return ()=>{stopped=true;cancelAnimationFrame(frame);observer.disconnect();window.removeEventListener('resize',resize);el.removeEventListener('scroll',schedule);};
  },[view,zoom,show]);
  const top=layout[range[0]-1];
  const height=(n:number)=>(heights.current.get(n)??heights.current.get(1)??792)*zoom+18;

  return <section ref={ref} className="reader" aria-label={t.read} tabIndex={0}>
    <div style={{height:Math.max(layout[view.pages],layout[view.pages-1]+(ref.current?.clientHeight??0))}}>
      <div style={{paddingTop:top,width:'max-content',minWidth:'100%'}}>
        {failed&&<p role="alert">{t.failed}</p>}
        {Array.from({length:range[1]-range[0]+1},(_,i)=>range[0]+i).map(n=><div key={n} data-page={n} style={{height:height(n)}}>
          <Page key={`${zoom}-${density}`} view={view} page={n} zoom={zoom}/>
        </div>)}
      </div>
    </div>
  </section>;
}
