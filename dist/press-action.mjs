// Leave Shoot and Sprint on their hold/release bindings. Discrete actions
// sample game state on the press and keep a keyboard/AT activation path.
export function bindPressAction(button,ready,act){
 const enabled=()=>ready()&&!button.disabled&&!button.hidden;
 button.addEventListener('pointerdown',e=>{
  if(e.button!==0||!enabled())return;
  e.preventDefault();act();
 });
 button.addEventListener('click',e=>{
  if(e.detail===0&&enabled())act();
 });
}
