import {useEffect,useRef} from '../runtime.js';

export function useChatDrag() {
 const drag=useRef(null);
 const moved=useRef(false);
 const position=useRef(null);
 const element=useRef(null);

 function place(x,y){
  const el=element.current;
  if(!el || !el.offsetWidth)return;
  const left=Math.max(0,Math.min(x,window.innerWidth-el.offsetWidth));
  const top=Math.max(0,Math.min(y,window.innerHeight-el.offsetHeight));
  position.current={left,top};
  Object.assign(el.style,{left:left+'px',top:top+'px',right:'auto',bottom:'auto'});
 }

 useEffect(()=>{
  function fit(){
   const p=position.current;
   if(p)place(p.left,p.top);
  }
  window.addEventListener('resize',fit);
  return ()=>window.removeEventListener('resize',fit);
 },[]);

 return {
  ref(el){
   element.current=el;
   const p=position.current;
   if(el && p)place(p.left,p.top);
  },
  onPointerDown(e){
   if(!e.isPrimary || e.button!==0)return;
   moved.current=false;
   const el=e.currentTarget;
   if(!el.matches('.assistant-launch') && (!e.target.closest('.ai-top') || e.target.closest('button')))return;
   const {left,top}=el.getBoundingClientRect();
   drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,left,top};
   el.setPointerCapture(e.pointerId);
  },
  onPointerMove(e){
   const d=drag.current;
   if(!d || d.id!==e.pointerId)return;
   const dx=e.clientX-d.x,dy=e.clientY-d.y;
   if(!moved.current && Math.hypot(dx,dy)<5)return;
   moved.current=true;
   place(d.left+dx,d.top+dy);
  },
  onLostPointerCapture(e){
   if(drag.current?.id===e.pointerId)drag.current=null;
  },
  onClickCapture(e){
   if(moved.current && e.detail){
    e.preventDefault();
    e.stopPropagation();
   }
   moved.current=false;
  }
 };
}
