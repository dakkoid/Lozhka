// Distances use the same scene units as the ceramic profile in scene.js.
// The spoon pivots at the centre of its bowl. The opening of the mug is at y = 1.103.
export const mug = Object.freeze({ x: -.47, z: -.57, lip: 1.103 });
const rest = [-1.07, .54, 1.1, 0, .36, .105];
const overDish = [-1.07, 1.64, 1.1, 0, .36, .105];
const overCup = [mug.x, 1.64, mug.z, 0, .12, .17];
const tipped = [mug.x, 1.64, mug.z, -1.05, .12, .17];
const poised = [mug.x, 1.32, mug.z, 0, .12, .57];
const raised = [mug.x, 1.64, mug.z, 0, .12, .57];
const returnToDish = [[0,rest],[.20,overDish],[.39,overCup],[.48,tipped],[.57,tipped],[.66,overCup],[.83,overDish],[1,rest]];
const enterCup = [[0,rest],[.22,overDish],[.45,overCup],[.55,tipped],[.65,tipped],[.77,raised],[1,poised]];
const tau = Math.PI * 2;
const ease = x => x*x*(3-2*x);
function along(points,t) {
  const end = points.findIndex(([at]) => at>=t);
  if (end<=0) return [...points[end===0?0:points.length-1][1]];
  const [a,first]=points[end-1], [b,last]=points[end];
  const f=ease((t-a)/(b-a));
  return first.map((value,k)=>value+(last[k]-value)*f);
}
export function spoonPose(step,action,t,dragX=0,dragY=0,dragZ=0) {
  if(action==='pour') return along(step===2?enterCup:returnToDish,t);
  const p=Math.sin(Math.PI*t), pose=[...(step===2?poised:rest)];
  if(action==='scoop'){pose[1]-=.17*p;pose[2]-=.045*p;pose[5]-=.10*p;}
  if(action==='tilt'){pose[1]+=.16*p;pose[3]+=.87*p;}
  if(action==='stir'){
    // First lower through the opening, then stir within the inner wall, then lift.
    const phase=Math.min(1,Math.max(0,(t-.23)/.54));
    const dip=ease(Math.min(1,t/.23,(1-t)/.23));
    const radius=.072*Math.sin(Math.PI*phase)**2;
    pose[0]+=radius*Math.cos(tau*phase*1.7);
    pose[2]+=radius*Math.sin(tau*phase*1.7);
    pose[1]-=.35*dip;
    pose[5]+=.10*dip;
  }
  if(action==='cool')pose[1]+=.035*p;
  const scale=step===2?.12:.48;
  pose[0]+=dragX*scale;pose[1]+=dragY*scale;pose[2]+=dragZ*scale;
  pose[3]+=dragX*scale*.32;
  return pose;
}
