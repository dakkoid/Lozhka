const el = id => document.getElementById(id);
const recipe = [{name:'Какао-порошок', goal:8, scoop:5},{name:'Сахар', goal:4, scoop:3}];
let step, weight, temperature, measured;
const progress = [...el('steps').children];
function show(message) {
  const weighing = step < recipe.length;
  progress.forEach((item, i) => {item.classList.toggle('active',i===step);item.classList.toggle('done',i<step || (i===2 && measured));});
  el('mode').textContent = weighing ? recipe[step].name : 'Какао с молоком';
  el('stage').classList.toggle('sugar', step===1);
  el('reading').textContent = weighing ? weight+' г' : measured ? temperature+'°' : '— °';
  el('spoon').style.setProperty('--fill',weighing ? Math.min(weight/6,1) : 0);
  el('spoon').style.setProperty('--lamp',weighing ? (weight===recipe[step].goal?'#b3e7a5':'#d7ada7') : measured ? (temperature>55?'#ff705d':'#b3e7a5') : '#d7ada7');
  el('scoop').textContent = weighing ? 'Зачерпнуть' : 'Перемешать';
  el('tilt').textContent = weighing ? 'Отсыпать 1 г' : 'Остудить';
  el('tilt').disabled = weighing ? weight===0 : !measured || temperature<=38;
  el('add').hidden = !weighing;
  el('add').disabled = weighing && weight!==recipe[step].goal;
  el('hint').textContent = message;
}
function reset(){step=0;weight=0;temperature=72;measured=false;show('Зачерпните какао движением вниз или кнопкой. Нужно 8 г.');}
function animate(tilt=false){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  el('spoon').animate([{transform:'translate(4%,-12%) rotate(-24deg)'},{transform:tilt?'translate(0,8%) rotate(-46deg)':'translate(-7%,28%) rotate(-10deg)'},{transform:'translate(4%,-12%) rotate(-24deg)'}],{duration:490});
}
function updateWeight(){
  const delta=recipe[step].goal-weight;
  show(delta===0?'Ровно по рецепту! Добавьте порцию в чашку.':delta>0?'До нужного веса ещё '+delta+' г. Зачерпните ещё.':'Лишних граммов: '+(-delta)+'. Наклоните ложку влево или нажмите «Отсыпать».');
}
function scoop(){
  animate();
  if(step<2){weight=Math.min(20,weight+recipe[step].scoop);updateWeight();return;}
  measured=true;show(temperature>55?'Напиток горячий. Остудите его и проверьте индикатор.':'Рецепт готов. Какао и сахар отмерены, напиток остыл.');
}
function tilt(){
  if(el('tilt').disabled)return;
  animate(true);
  if(step<2){weight--;updateWeight();return;}
  temperature=Math.max(38,temperature-9);scoop();
}
el('add').onclick=()=>{if(step>=2 || weight!==recipe[step].goal)return;step++;weight=0;animate(true);show(step===1?'Какао добавлено. Теперь отмерьте 4 г сахара.':'Оба ингредиента в чашке. Перемешайте какао, чтобы измерить температуру.');};
el('scoop').onclick=scoop;el('tilt').onclick=tilt;el('reset').onclick=reset;
let start;
const spoon=el('spoon');
spoon.onpointerdown=e=>{if(!e.isPrimary)return;start=[e.clientX,e.clientY];spoon.setPointerCapture(e.pointerId);};
spoon.onpointermove=e=>{if(!e.isPrimary||!start)return;const dx=e.clientX-start[0],dy=e.clientY-start[1];spoon.style.transform='translate('+Math.max(-45,Math.min(45,dx))+'px,'+Math.max(-35,Math.min(45,dy))+'px) rotate('+(-24+Math.max(-24,Math.min(24,dx/2)))+'deg)';};
spoon.onpointerup=e=>{if(!e.isPrimary||!start)return;const dx=e.clientX-start[0],dy=e.clientY-start[1];start=null;spoon.style.transform='';if(dx < -22 && Math.abs(dx)>Math.abs(dy))tilt();else if(dy>14||step===2)scoop();};
spoon.onpointercancel=()=>{start=null;spoon.style.transform='';};
reset();
