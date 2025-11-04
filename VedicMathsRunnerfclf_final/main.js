
/* main.js - final VedicMathsRunner game (canvas 2D) */
/* Reads selected character and technique from localStorage keys: vmr_char, vmr_tech */

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
let W = window.innerWidth, H = window.innerHeight;
canvas.width = W; canvas.height = H;

const assets = {
  chars: ['assets/characters/char1.png','assets/characters/char2.png','assets/characters/char3.png'],
  sky: 'assets/env/sky1.jpg',
  rock: 'assets/obstacles/rock.png',
  spike: 'assets/obstacles/spike.png'
};

let images = {};
let toLoad = [...assets.chars, assets.sky, assets.rock, assets.spike];
let loaded = 0;
toLoad.forEach(u=>{ const img=new Image(); img.onload=()=>{ loaded++; if(loaded>=toLoad.length) ready(); }; img.src=u; images[u]=img; });

// UI elements
const hud = document.getElementById('hud');
const scoreEl = document.getElementById('score');
const livesEl = document.getElementById('lives');
const blocksEl = document.getElementById('blocks');
const backBtn = document.getElementById('back');
const qmodal = document.getElementById('qmodal');
const qtext = document.getElementById('qtext');
const optsDiv = document.getElementById('opts');
const hintText = document.getElementById('hintText');
const stepsBox = document.getElementById('stepsBox');
const stepText = document.getElementById('stepText');
const prevStep = document.getElementById('prevStep');
const nextStep = document.getElementById('nextStep');

backBtn.onclick = ()=>{ window.location='menu.html'; };

let selectedChar = Number(localStorage.getItem('vmr_char') || 0);
let selectedTech = localStorage.getItem('vmr_tech') || 'All Techniques Mix';

let questions = null;
fetch('vedic_questions.json').then(r=>r.json()).then(j=>{ questions=j; });

// game state
let state = 'loading'; // loading, playing, question, gameover
let player = {x:140, y:0, w:96, h:120, vy:0, isJump:false};
let groundY = H - 160;
player.y = groundY - player.h;
let obstacles = [];
let spawnTimer = 0;
let blockCount = 0;
let blocksSinceLastQuestion = 0;
let score = 0;
let lives = 3;
let pauseForQuestion = false;
let currentQ = null;
let stepIndex = 0;

function ready(){ state='menu-ready'; hud.style.display='flex'; drawIntro(); }

function drawIntro(){
  // simple background while waiting
  ctx.fillStyle='#87ceeb'; ctx.fillRect(0,0,W,H);
  const img = images[assets.sky]; if(img) ctx.drawImage(img,0,0,W,H);
  ctx.fillStyle='#5fb969'; ctx.fillRect(0,groundY,W,H-groundY);
  ctx.font='28px Arial'; ctx.fillStyle='#fff'; ctx.fillText('Get ready!', 50,80);
}

// input - fixed: only attach once, and ignore when not playing
window.addEventListener('keydown', (e)=>{
  if(e.code==='Space'){ e.preventDefault(); if(state==='playing') jump(); }
});
canvas.addEventListener('touchstart', (e)=>{ e.preventDefault(); if(state==='playing') jump(); }, {passive:false});

function jump(){ if(player.isJump || pauseForQuestion) return; player.vy = -18; player.isJump = true; }

function startGame(){
  state='playing'; score=0; lives=3; blockCount=0; blocksSinceLastQuestion=0; obstacles=[]; spawnTimer=0;
  player.y = groundY - player.h; player.vy=0; player.isJump=false; updateHUD(); last=0; requestAnimationFrame(loop);
}

function updateHUD(){ scoreEl.innerText='Score:'+score; livesEl.innerText='Lives:'+lives; blocksEl.innerText='Blocks:'+blockCount; }

function spawnObstacle(){ const types=['rock','spike']; const t=types[Math.floor(Math.random()*types.length)]; obstacles.push({x:W+120, y:groundY-90, w:120, h:80, type:t}); }

let last = 0;
function loop(ts){
  if(state!=='playing') return;
  if(!last) last = ts;
  const dt = (ts-last)/1000; last = ts;
  // clear
  ctx.clearRect(0,0,W,H);
  // background
  const sky = images[assets.sky]; if(sky) ctx.drawImage(sky,0,0,W,H);
  ctx.fillStyle='#5fb969'; ctx.fillRect(0,groundY,W,H-groundY);
  // player
  const pimg = images[assets.chars[selectedChar]];
  ctx.drawImage(pimg, player.x, player.y, player.w, player.h);
  // gravity
  player.vy += 38*dt; player.y += player.vy;
  if(player.y >= groundY - player.h){ player.y = groundY - player.h; player.vy = 0; player.isJump=false; }
  // obstacles
  spawnTimer += dt*1000;
  if(spawnTimer > 1300){ spawnTimer = 0; spawnObstacle(); }
  for(let i=obstacles.length-1;i>=0;i--){
    const o = obstacles[i]; o.x -= 320*dt;
    const img = images[assets[o.type]];
    if(img) ctx.drawImage(img, o.x, o.y, o.w, o.h); else { ctx.fillStyle='brown'; ctx.fillRect(o.x,o.y,o.w,o.h); }
    // collision check
    if(intersect(player.x, player.y, player.w, player.h, o.x, o.y, o.w, o.h)){
      // collision: remove obstacle and trigger question (requires correct answer)
      obstacles.splice(i,1);
      blockCount++; blocksSinceLastQuestion++; updateHUD();
      triggerQuestion();
    } else if(o.x + o.w < 0){
      obstacles.splice(i,1);
      blockCount++; blocksSinceLastQuestion++; updateHUD();
      if(blocksSinceLastQuestion >= 10){
        blocksSinceLastQuestion = 0;
        triggerQuestion();
      }
    }
  }
  requestAnimationFrame(loop);
}

function intersect(x1,y1,w1,h1,x2,y2,w2,h2){ return !(x1+w1 < x2 || x1 > x2+w2 || y1+h1 < y2 || y1 > y2+h2); }

function triggerQuestion(){
  if(!questions) { console.warn('Questions not loaded'); return; }
  pauseForQuestion = true;
  state='question';
  // pick from selectedTech; if empty, use mix
  let arr = questions[selectedTech] && questions[selectedTech].length ? questions[selectedTech] : questions['All Techniques Mix'];
  if(!arr || arr.length===0){ // nothing -> resume
    resumeAfterDelay();
    return;
  }
  currentQ = arr.shift();
  // populate modal
  qtext.innerText = currentQ.q;
  hintText.innerText = currentQ.clue || '';
  stepsBox.style.display = (currentQ.steps && currentQ.steps.length>0) ? 'block' : 'none';
  stepText.innerText = currentQ.steps && currentQ.steps[0] ? currentQ.steps[0] : '';
  stepIndex = 0;
  optsDiv.innerHTML='';
  currentQ.options.forEach(opt=>{
    const b = document.createElement('div'); b.className='option'; b.innerText = opt;
    b.onclick = ()=>{ checkAnswer(opt); };
    optsDiv.appendChild(b);
  });
  qmodal.style.display='flex';
}

function checkAnswer(val){
  if(!currentQ) return;
  if(Number(val) === Number(currentQ.answer)){
    // correct
    score += 100; updateHUD();
    qmodal.style.display='none';
    currentQ = null;
    // small delay, then resume
    setTimeout(()=>{ resumeAfterDelay(); }, 400);
  } else {
    // wrong: reduce life, show tip; require correct to continue
    lives -= 1; updateHUD();
    if(lives <= 0){ gameOver(); return; }
    alert('Wrong answer. Hint: ' + (currentQ.clue || 'Use steps to help.'));
  }
}

function resumeAfterDelay(){ pauseForQuestion=false; state='playing'; last=0; requestAnimationFrame(loop); }

function gameOver(){ qmodal.style.display='none'; alert('Game Over. Score: '+score); window.location='menu.html'; }

// navigation - start when DOM ready and user presses start
window.addEventListener('DOMContentLoaded', ()=>{
  // read choices - if not present, go to menu
  if(localStorage.getItem('vmr_char')===null || localStorage.getItem('vmr_tech')===null){ window.location='menu.html'; return; }
  selectedChar = Number(localStorage.getItem('vmr_char')||0);
  selectedTech = localStorage.getItem('vmr_tech')||selectedTech;
  // show HUD and start
  hud.style.display='flex';
  document.getElementById('score').innerText='Score:0';
  document.getElementById('lives').innerText='Lives:3';
  document.getElementById('blocks').innerText='Blocks:0';
  // Add Start button overlay to begin play (prevent accidental jump)
  const startOverlay = document.createElement('div'); startOverlay.style.position='fixed'; startOverlay.style.left='0'; startOverlay.style.top='0'; startOverlay.style.right='0'; startOverlay.style.bottom='0'; startOverlay.style.display='flex'; startOverlay.style.alignItems='center'; startOverlay.style.justifyContent='center'; startOverlay.style.zIndex='40';
  const btn = document.createElement('button'); btn.innerText='Start Run'; btn.className='big'; btn.style.padding='16px 28px'; btn.onclick = ()=>{ document.body.removeChild(startOverlay); startGame(); };
  startOverlay.appendChild(btn); document.body.appendChild(startOverlay);
});

// step navigation
prevStep.onclick = ()=>{ if(!currentQ || !currentQ.steps) return; stepIndex = Math.max(0, stepIndex-1); stepText.innerText = currentQ.steps[stepIndex]; }
nextStep.onclick = ()=>{ if(!currentQ || !currentQ.steps) return; stepIndex = Math.min(currentQ.steps.length-1, stepIndex+1); stepText.innerText = currentQ.steps[stepIndex]; }

// responsive
window.addEventListener('resize', ()=>{ W = window.innerWidth; H = window.innerHeight; canvas.width=W; canvas.height=H; groundY = H-160; player.y = Math.min(player.y, groundY-player.h); });
