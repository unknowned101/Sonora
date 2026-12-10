// Small stack of back-button handlers. Overlays (sheets, the full player)
// push a handler while open, so Android's hardware back closes the topmost
// overlay instead of leaving the app.
type Handler=()=>void;
const stack:Handler[]=[];

export function pushBack(handler:Handler){
 stack.push(handler);
 return ()=>{
  for(let i=stack.length-1;i>=0;i--){
   if(stack[i]===handler){stack.splice(i,1);break}
  }
 };
}

export function runBack():boolean{
 const handler=stack[stack.length-1];
 if(!handler)return false;
 handler();
 return true;
}

export function hasBack():boolean{return stack.length>0}
