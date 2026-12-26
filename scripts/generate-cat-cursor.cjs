// Original Momoyu chibi rig. Rebuild with the optional art tool only:
// npm i --prefix .cache/cursor-art --no-audit --no-fund @resvg/resvg-js@2.6.2
// NODE_PATH=.cache/cursor-art/node_modules node scripts/generate-cat-cursor.cjs
const { Resvg } = require('@resvg/resvg-js');
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');
const coats = [
  ['#343142', '#4a4358', '#201e2b', '#facc54', '#fff8ed'],
  ['#fff6e7', '#f29940', '#403341', '#82bc78', '#392737'],
  ['#fff8ee', '#a38c83', '#816860', '#52b7ff', '#412b3a'],
];
// A stroke font keeps the volume indicator legible without a font dependency.
const letters = 'M0 7V0L3 4 6 0V7M14 0H9V7H14M9 3.4H13M18 0H21Q23 0 23 2V5Q23 7 21 7H18Q16 7 16 5V2Q16 0 18 0M25 0L27 7L30 3 32 7 34 0';
const ink = '#372839';
const hot = 'M3 3L16 8 10 10 8 16Z';
const path = (d, fill, stroke=ink, w=1.35) => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`;
const line = (d, stroke=ink, w=1.5) => path(d,'none',stroke,w);
const oval = (x,y,rx,ry,fill,stroke='none',w=1.2) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`;
const group = (tf, content) => `<g transform="${tf}">${content}</g>`;
function frame(row, n) {
  const [fur, cap, tip, iris, mouth]=coats[row];
  const left=n>=40, m=left?n-38:n;
  const walk=m>=2&&m<10, run=walk&&m>=6, step=walk?(m-2)%4:0;
  const swipe=m>=10&&m<=12, drag=m===13, roll=m>=14&&m<=19;
  const turn=m>=20&&m<=23, dizzy=m>=24&&m<=26, nap=m===29||m===30;
  const meow=m>=36, low=nap||m===28||m===26, busy=m>=32&&m<36;
  const wave=[0,1,0,-1][step], bounce=walk?Math.abs(wave)*(run?3:1.6):0;
  const dir=walk?1:turn?[1,0,-1,0][m-20]:0;
  const bodyY=low?50:drag?46:45-bounce;
  const h=low?7:drag?13:walk?9:m===27?13:11;
  const stretch=drag?1.12:run?1.06:1;
  const ear=nap?4:0;
  const headY=low?(m===30?44:43):meow?32:drag?29:m===31?26:30-bounce;
  const spin=roll?(m-13)*60:m===26?-68:dizzy?(m===24?19:-24):0;
  const tailY=low?54:walk?35+[5,0,-6,2][step]:m===1?32:25;
  const tail=`M-7 ${bodyY}Q-22 ${bodyY+8} -21 ${tailY+6}q0 -4 3 -6`;
  let cat=line(tail,ink,8)+line(tail,cap,5.4)+oval(-18,tailY,2.8,3,tip);
  if(walk) for(const s of [-1,1]) cat+=oval(-7+s*(run?9:6)*wave,53-bounce+(s*wave>0?-2:1),4,3,cap,ink);
  cat+=oval(0,bodyY,(walk?14:11)*stretch,h,fur,ink,1.6);
  if(row) cat+=oval(-6,bodyY+1,3.5,h*.56,cap);
  const eyes = [-1,1].map(s=>{
    const x=7.1*s+dir*2;
    if(dizzy)return line(`M${x-3} -3l6 6m0 -6l-6 6`,mouth,2);
    if(m===1||nap||turn||meow) return line(`M${x-3.4} 0q3.4 ${nap?4:-5} 6.8 0`,mouth,2);
    return oval(x,0,5.3,5.9,iris,'#342438',1)+oval(x+dir*.8,-.25,3.65,m===31?5:4.55,'#1d1b29')+oval(x-1.2,-2.3,1.45,1.45,'white');
  }).join('');
  let face=path(`M-15 -4Q-17 ${-20+ear} -12 ${-15+ear}L-6 -10Q0 -12 6 -10L12 ${-15+ear}Q17 ${-20+ear} 15 -4Q20 10 0 11Q-20 10 -15 -4Z`,fur,ink,1.65);
  if(row===2)face+=path('M-14 -4L-13 -13 -6 -9Q0 -11 6 -9L13 -13 14 -4Q15 6 6 6L0 -3 -6 6Q-15 6 -14 -4Z',cap,'none');
  if(row===1)face+=path('M-14 -4L-13 -13 -5 -9Q5 -10 -3 -2Q-15 10 -14 -4Z',cap,'none')+path('M6 -9L13 -13 14 -4Q16 4 7 1Q0 -3 6 -9Z',tip,'none');
  for(const s of [-1,1]){
    face+=group(`scale(${s} 1)`,path(`M9 -8L13 ${-12+ear} 13 -6Z`,'#ff9caa','none')+line('M13 3l5 -1m-5 3l5 1',mouth,1.05));
    face+=oval(10*s,5,2.8,1.2,'#fa9298');
  }
  face+=eyes+group(`translate(${dir*2} ${meow?-1.8:0})`, (meow||m===31?oval(0,6,3.7,3.8,'#6c3048',mouth)+oval(0,7.3,2.7,1.55,'#ff8999'):line('M-3 4q1.6 2.5 3 0q1.6 2.5 3 0',mouth,1.4))+path('M-2 1.5Q0 0 2 1.5L0 3.6Z','#f7788b','none'));
  cat+=group(`translate(${walk?6:dir*3} ${headY}) rotate(${meow?-9:turn?dir*14:swipe?(m===10?-8:8):0})`,face);
  for(const s of [-1,1]){
    let x=walk?9+(run?9:5)*s*wave:6*s,y=walk?53-bounce+(s*wave<0?-4:0):low?54:53;
    const up=swipe&&(m===12||m===10&&s<0||m===11&&s>0);
    if(up){ x=s*15;y=35; }
    if(drag){x=s*6;y=43;}
    cat+=line(`M${walk?8:s*7} ${bodyY}L${x} ${y}`,ink,7.6)+line(`M${walk?8:s*7} ${bodyY}L${x} ${y}`,fur,5.1)+oval(x,y,up?5:3.7,up?5.4:3.1,fur,ink);
    if(up)cat+=oval(x,y+1,2.6,2,'#fc8392')+[-2,0,2].map(i=>oval(x+i,y-1.7,0.79,1,'#fc8392')).join('');
  }
  cat=group(`translate(35 ${spin?-4:0}) rotate(${spin} 0 36) scale(${left?-1:1} 1)`,cat);
  if(drag)cat+=line('M7 7Q8 48 33 44','#f87273',2.1)+oval(35,43,7,7,'#f8767a',ink)+line('M29 42Q34 38 40 41M31 48Q35 40 40 40M35 49Q37 44 41 43','#ffd7bd',1.4);
  if(meow){
    const scale=.76+.15*(m-36);
    cat+=group(`translate(40 8.5) scale(${scale}) translate(-17 -3.5)`,path('M0 -2H34Q37 -2 37 1V6Q37 9 34 9H12L8 12V9H0Q-3 9 -3 5V1Q-3 -2 0 -2Z','#ffce64')+line(letters,ink,1.6));
  }
  if(nap) cat+=line(m===29?'M38 23h6l-6 6h6M49 9h10L49 19h10':'M38 18h6l-6 6h6M49 5h10L49 15h10','#718bcc',2.7);
  if(dizzy)cat+=line('M24 11Q35 4 50 10','#ffb840',2)+[22,39,53].map(x=>path(`M${x} 5l1.6 4 3 1 -3 1 -1.6 4 -1.5 -4 -3 -1 3 -1Z`,'#ffc64c',ink,.8)).join('');
  if(turn)cat+=line('M46 10Q42 3 49 4Q52 0 55 4Q58 8 48 13Z','#ee6382',3);
  if(busy)cat+=group(`rotate(${(m-32)*90} 54 10)`,oval(54,10,6,6,'#fff6da',ink,2)+line('M48 10A6 6 0 0 1 60 10','#ff745d',4));
  // Contact point is separate from pose, facing and squash.
  return cat+path(hot,'#ff745d','white',4)+path(hot,swipe?'#ffce64':'#ff8268',ink,1.55);
}
const tiles=Array.from({length:144},(_,i)=>`<svg x="${i%8*64}" y="${Math.floor(i/8)*64}" width="64" height="64" viewBox="0 0 64 64">${frame(Math.floor(i/48),i%48)}</svg>`).join('');
const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="2304" viewBox="0 0 512 1152" stroke-linecap="round" stroke-linejoin="round">${tiles}</svg>`;
writeFileSync(join(__dirname,'../src/plugins/catCursor/cats.png'),new Resvg(svg).render().asPng());
