// A chart preview never changes the live pin or the order. Map clicks go
// through the same buttons as keyboard, touch and controller selections.
export function bindMap(canvas,draw) {
  const root=canvas.closest('.map-layout');
  const label=root.querySelector('.map-stop');
  const buttons=new Map(Array.from(root.querySelectorAll('[data-pin]'),el=>[el.dataset.pin,el]));
  let previous, markers;
  function preview(id) {
    if(markers && id===previous)return;
    buttons.get(previous)?.classList.remove('preview');
    buttons.get(id)?.classList.add('preview');
    previous=id;
    const view=draw(canvas,true,null,id);
    markers=view.markers;
    label.hidden=!view.dest;
    if(view.dest)label.textContent=view.dest.name+'  ·  '+Math.round(view.distance)+' m';
  }
  preview();
  function hit(e){
    const box=canvas.getBoundingClientRect();
    const x=(e.clientX-box.left)/box.width*canvas.width;
    const y=(e.clientY-box.top)/box.height*canvas.height;
    let id,best=Math.max(26,canvas.width/box.width*17);
    for(const mark of markers) {
      const d=Math.hypot(x-mark.x,y-mark.y);
      if(d<best){id=mark.id;best=d;}
    }
    return id;
  }
  canvas.addEventListener('pointermove',e=>{
    if(e.pointerType==='touch')return;
    const id=hit(e);
    canvas.style.cursor=id?'pointer':'';
    preview(id);
  });
  canvas.addEventListener('pointerleave',()=>preview());
  canvas.addEventListener('click',e=>buttons.get(hit(e))?.click());
  for(const [id,el] of buttons){
    el.addEventListener('focus',()=>preview(id));
    el.addEventListener('blur',()=>preview());
    el.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch')preview(id);});
    el.addEventListener('pointerleave',()=>preview());
  }
}
