/* Sound recipes taken unchanged from the supplied sintezator-2m.zip. */
window.windowAudio = (() => {
'use strict';
let ctx, master, limiter, timer, resumePromise;
const voices = new Map();
const pitch = () => 1;
const baseVolume = (1 - 0.07) * 0.8;
function initAudio(){
  if(!ctx){
    const Audio = window.AudioContext || window.webkitAudioContext;
    if(!Audio) return false;
    ctx = new Audio();
    master = ctx.createGain(); master.gain.value = baseVolume;
    limiter = ctx.createDynamicsCompressor();
    master.connect(limiter).connect(ctx.destination);
    timer = setInterval(schedule, 50);
  }
  if(ctx.state !== 'running' && !resumePromise){
    resumePromise = ctx.resume().catch(err => console.warn('Audio could not start',err)).finally(() => { resumePromise = null; });
  }
  return true;
}
// одна нота
function tone(out, t, freq, dur, type = 'sine', level = 0.2, attack = 0.01){
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = freq * pitch();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(level, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.05);
}
// шум: вода, шипение, удары
function noise(out, t, freq, dur, level){
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq * pitch(); f.Q.value = 4; g.gain.value = level;
  s.connect(f).connect(g).connect(out); s.start(t);
}
const pick = a => a[Math.random() * a.length | 0];

// 12 окон слева направо, сверху вниз: [название, шаг в секундах, звук]
const SOUNDS = [
  ['Застолье', 1.6, (o,t) => [220,262,330].forEach((f,i) => tone(o, t+i*.05, f, 1.4, 'triangle', .12))],
  ['Поцелуй', 3.2, (o,t) => [659,880].forEach((f,i) => tone(o, t+i*.4, f, 2.4, 'sine', .15, .1))],
  ['Гость у окна', .8, (o,t) => tone(o, t, 110, .5, 'sawtooth', .1)],
  ['Мытьё посуды', .3, (o,t) => { noise(o, t, 1800, .25, .25); if (Math.random() < .3) tone(o, t, pick([1319,1568,1760]), .2, 'sine', .08); }],
  ['Разговор по душам', 2.4, (o,t) => [196,294].forEach(f => tone(o, t, f, 2.8, 'sine', .14, .9))],
  ['Ссора', .25, (o,t) => { if (Math.random() < .7) tone(o, t, pick([233,247,349,370]), .12, 'square', .07); }],
  ['На кухне вдвоём', 2, (o,t) => { tone(o, t, 82, 2.4, 'triangle', .2, .5); tone(o, t+1, 523, .25, 'sine', .08); }],
  ['Вечеринка', .5, (o,t) => { tone(o, t, 65, .2, 'sine', .5); noise(o, t+.25, 6000, .08, .2); }],
  ['Раздумья', 1.2, (o,t) => tone(o, t, pick([220,262,294,330]), 1.5, 'sine', .2, .2)],
  ['Танец', .2, (o,t,n) => tone(o, t, [440,523,659,784,659,523][n % 6], .18, 'triangle', .12)],
  ['Готовим ужин', .15, (o,t,n) => { noise(o, t, 4500, .14, .12); if (n % 8 === 0) tone(o, t, 392, .3, 'triangle', .15); }],
  ['Гирлянда', .6, (o,t) => tone(o, t, pick([880,1047,1319,1568,1760]), 1, 'sine', .09)],
];


function rebalance(){
  if(!ctx) return;
  // Match the source volume for up to twelve windows; protect the mix with 48.
  master.gain.setTargetAtTime(baseVolume * Math.min(1, Math.sqrt(12 / Math.max(1, voices.size))),ctx.currentTime,.04);
}
function schedule(){
  if(!ctx) return;
  const now=ctx.currentTime;
  voices.forEach(v=>{
    v.next=Math.max(v.next,now);
    while(v.next<now+.2){
      SOUNDS[v.sound][2](v.out,v.next,v.n++);
      v.next+=SOUNDS[v.sound][1];
    }
  });
}
function set(id,sound,on){
  if(on){
    if(voices.has(id)) return;
    if(!initAudio()) return;
    const out=ctx.createGain();out.connect(master);
    voices.set(id,{out,sound,next:ctx.currentTime+.03,n:0});
    rebalance();schedule();
  } else {
    const v=voices.get(id);
    if(!v) return;
    voices.delete(id);
    v.out.gain.setTargetAtTime(0,ctx.currentTime,.05);
    setTimeout(()=>v.out.disconnect(),500);
    rebalance();
  }
}
return {set,names:SOUNDS.map(s=>s[0])};
})();
