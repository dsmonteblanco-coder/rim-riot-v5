// Shift the image without rotating the broadcast rail, zooming the lens, or
// moving a thumb target. Coordinates are fractions of the drawn canvas.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function controlBounds(canvas,overlays){
 if(!canvas.width||!canvas.height)return [];
 return overlays.filter(r=>r.width>0&&r.height>0).map(r=>({
  l:(r.left-canvas.left)/canvas.width,r:(r.right-canvas.left)/canvas.width,
  t:(r.top-canvas.top)/canvas.height,b:(r.bottom-canvas.top)/canvas.height
 })).filter(r=>r.r>0&&r.l<1&&r.b>0&&r.t<1);
}

function occlusion(a,x,y,boxes){
 const px=a.x+x,py=a.y+y;
 let total=0;
 for(const b of boxes){
  const d=Math.min(px-(b.l-a.rx),b.r+a.rx-px,py-(b.t-a.ry),b.b+a.ry-py);
  if(d>0)total+=1+d*28;
 }
 return total;
}
const MAX_X=.22,MAX_Y=.155;
function cropCost(a,x,y){
 const px=a.x+x,py=a.y+y;
 // If a basket was already off-screen on a break, don't force it into view.
 const l=a.rim?Math.min(.048,a.x):.048,r=a.rim?Math.max(.952,a.x):.952;
 const t=a.rim?Math.min(.065,a.y):.116,b=a.rim?Math.max(.935,a.y):.95;
 return Math.max(l-px,px-r,t-py,py-b,0);
}
function score(x,y,subjects,hoop,boxes,prior){
 let cost=(x*x+y*y*1.28)*29;
 // Bias equal solutions toward the current direction instead of jumping
 // around a control when a teammate walks past the handler.
 if(prior)cost+=((prior.x-x)**2+(prior.y-y)**2)*8;
 for(const a of subjects){
  cost+=(occlusion(a,x,y,boxes)+cropCost(a,x,y)*54)*a.weight;
 }
 for(const a of hoop)cost+=cropCost(a,x,y)*115;
 return cost;
}
export function courtReadableTarget(subjects,hoop,boxes,prior){
 if(!subjects.length||!boxes.length||
   !subjects.some(a=>occlusion(a,0,0,boxes)>0))return {x:0,y:0};
 let best={x:0,y:0},bestScore=score(0,0,subjects,hoop,boxes,prior);
 const xs=[0],ys=[0];
 const add=(a,v,max)=>{v=clamp(v,-max,max);if(!a.some(k=>Math.abs(v-k)<.017))a.push(v);};
 // First try inexpensive, derived escape rails for the actual rectangles,
 // then the few corners where a diagonal moves both players into the open.
 for(const a of subjects){
  if(a.weight<.65)continue;
  for(const b of boxes){
   const gapX=.012+a.rx,gapY=.014+a.ry;
   if(a.y>=b.t-.05&&a.y<=b.b+.09){add(xs,b.l-a.x-gapX,MAX_X);add(xs,b.r-a.x+gapX,MAX_X);}
   if(a.x>=b.l-.07&&a.x<=b.r+.07){add(ys,b.t-a.y-gapY,MAX_Y);add(ys,b.b-a.y+gapY,MAX_Y);}
  }
 }
 for(const x of xs)for(const y of ys){
  const value=score(x,y,subjects,hoop,boxes,prior);
  if(value<bestScore){best={x,y};bestScore=value;}
 }
 return best;
}
export function followCourtReadable(current,target,dt){
 const active=Math.hypot(target.x,target.y)>.003,step=clamp(dt,0,.05);
 const f=1-Math.exp(-(active?12:4.2)*step),cap=(active?.70:.34)*step;
 return {x:current.x+clamp((target.x-current.x)*f,-cap,cap),
  y:current.y+clamp((target.y-current.y)*f,-cap,cap)};
}
