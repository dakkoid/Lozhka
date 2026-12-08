const byId = id => document.getElementById(id);
const ingredients = [
  { name: 'Какао-порошок', target: 8, scoop: 5 },
  { name: 'Сахар', target: 4, scoop: 3 }
];
const state = { step: 0, weight: 0, temperature: 72, measured: false };
const buttons = { scoop: byId('scoop'), tilt: byId('tilt'), add: byId('add') };
const grams = value => Number(value.toFixed(1)).toLocaleString('ru-RU');
const steps = [...byId('steps').children];
let scene;
let transferTimer;

function render(message) {
  const ingredient = ingredients[state.step];
  const onTarget = ingredient && state.weight === ingredient.target;
  byId('mode').textContent = ingredient?.name ?? 'Какао с молоком';
  byId('step-count').textContent = 'Шаг ' + (state.step + 1) + ' из 3';
  byId('meter-label').textContent = ingredient ? 'Вес порции' : 'Температура';
  byId('reading').textContent = ingredient ? grams(state.weight) + ' г' : state.measured ? state.temperature + ' °C' : '— °C';
  steps.forEach((item, index) => {
    item.classList.toggle('done', index < state.step || (index === 2 && state.measured && state.temperature <= 55));
    item.classList.toggle('active', index === state.step);
    if (index === state.step) item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
  });
  buttons.scoop.hidden = Boolean(onTarget);
  buttons.scoop.textContent = ingredient ? 'Зачерпнуть' : 'Перемешать';
  buttons.tilt.textContent = ingredient ? 'Отсыпать' : 'Остудить';
  buttons.tilt.disabled = ingredient ? state.weight === 0 : !state.measured || state.temperature <= 38;
  buttons.add.hidden = !onTarget;
  byId('hint').textContent = message;
  scene?.update({ ...state });
}
function weightHint() {
  const difference = ingredients[state.step].target - state.weight;
  if (difference === 0) return 'Точно по рецепту. Добавьте порцию в чашку.';
  if (difference > 0) return 'Ещё ' + grams(difference) + ' г до нужного веса. Зачерпните ещё раз.';
  return 'Сверх рецепта: ' + grams(Math.abs(difference)) + ' г. Наклоните ложку влево или нажмите «Отсыпать».';
}
function weigh(value) {
  if (transferTimer || state.step >= 2) return;
  const next = Math.round(Math.max(0, Math.min(16, value)) * 10) / 10;
  if (next === state.weight) return;
  state.weight = next;
  render(weightHint());
}
function scoop() {
  if(transferTimer)return;
  const ingredient = ingredients[state.step];
  if (!ingredient) return stir();
  if (state.weight === ingredient.target) return;
  state.weight = Math.min(ingredient.target, Math.round((state.weight + ingredient.scoop) * 10) / 10);
  scene?.act('scoop');
  render(weightHint());
}
function tilt() {
  if (transferTimer || state.step === 2 || !state.weight) return;
  state.weight = Math.max(0, Math.round((state.weight - Math.min(1, state.weight > ingredients[state.step].target ? state.weight - ingredients[state.step].target : 1)) * 10) / 10);
  scene?.act('tilt');
  render(weightHint());
}
function add() {
  if (transferTimer || state.weight !== ingredients[state.step]?.target) return;
  const duration=scene?.act('pour') ?? 0;
  state.weight = 0;
  state.step++;
  render(state.step === 1 ? 'Какао в чашке. Теперь отмерьте 4 г сахара.' : 'Обе порции в чашке. Перемешайте напиток ложкой.');
  if(duration){
    buttons.scoop.disabled=true;buttons.tilt.disabled=true;
    transferTimer=setTimeout(()=>{transferTimer=undefined;buttons.scoop.disabled=false;render(byId('hint').textContent);},duration);
  }
}
function temperatureHint() {
  return state.temperature > 55 ? 'Ободок красный. Остудите напиток и посмотрите, как изменится цвет.' : 'Ободок сменил цвет. Какао готово!';
}
function stir() {
  if (transferTimer || state.step !== 2) return;
  state.measured = true;
  scene?.act('stir');
  render(temperatureHint());
}
function cool() {
  if (!state.measured || state.temperature <= 38) return;
  state.temperature = Math.max(38, state.temperature - 9);
  scene?.act('cool');
  render(temperatureHint());
}
function reset() {
  clearTimeout(transferTimer);transferTimer=undefined;buttons.scoop.disabled=false;
  Object.assign(state, { step: 0, weight: 0, temperature: 72, measured: false });
  scene?.act('reset');
  render('Ведите ложку вниз через какао. Глубина движения задаёт вес. Наклон влево отсыпает лишнее.');
}
buttons.scoop.addEventListener('click', scoop);
buttons.tilt.addEventListener('click', () => state.step < 2 ? tilt() : cool());
buttons.add.addEventListener('click', add);
byId('reset').addEventListener('click', reset);
reset();

async function loadScene() {
  try {
    const { initScene } = await import('./scene.js?v=4');
    scene = await initScene(byId('stage'), { onScoop: scoop, onWeigh: weigh, onStir: stir });
    scene?.update({ ...state });
  } catch (error) {
    console.warn('Трёхмерная сцена недоступна.', error);
    byId('hint').textContent = 'Для рецепта используйте кнопки под изображением.';
  }
}
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) {
      observer.disconnect();
      loadScene();
    }
  }, { rootMargin: '350px' });
  observer.observe(byId('stage'));
} else {
  loadScene();
}
