const $=id=>document.getElementById(id);
const icons={
 books:'M3 4h4v16H3zM9 4h4v16H9zM15 5l4-1 3 15-4 1z',
 pad:'M7 6h10q3 0 4 4l1 7q0 4-4 1l-3-3H9l-3 3q-4 3-4-1l1-7q1-4 4-4M6 11h4M8 9v4M15 12h.2M18 10h.2',

 help:'M22 12a10 10 0 1 1-20 0a10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2l-2 2v1M12 17v.2',
 power:'M12 2v9M6 5a9 9 0 1 0 12 0',pause:'M7 5h3v14H7zM14 5h3v14h-3z',play:'M6 4l13 8-13 8z',
 reset:'M4 11a8 8 0 1 1 2 7M4 4v7h7',screen:'M3 4h18v13H3zM9 21h6M12 17v4',
 expand:'M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5',mute:'M3 9h4l5-5v16l-5-5H3zM16 10l5 5M16 15l5-5',
 sound:'M3 9h4l5-5v16l-5-5H3zM16 9q3 3 0 6M19 5q6 7 0 14',
 open:'M2 19V5h7l2 3h9v3M2 19l3-8h17l-3 8z',rewind:'M11 5L2 12l9 7zM21 5l-9 7 9 7z',
 eject:'M3 14l9-10 9 10zM3 19h18',code:'M7 6l-5 6 5 6M17 6l5 6-5 6M14 3l-4 18',
 save:'M4 3h13l4 4v14H4zM8 3v6h8V3M8 21v-7h9v7',close:'M5 5l14 14M19 5L5 19'
};
function label(el,icon,str){
 el.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[icon]+'"/></svg>';el.append(str)
}
document.querySelectorAll('[data-icon]').forEach(el=>label(el,el.dataset.icon,el.textContent));
let savedSession=null,loaded=null,waiting=null,prismSession=null;
const prismScenes=[
 ['Ringrise','The planet and chrome logo share one bitmap. Timed palette changes paint bands of light behind the rings as the stars and sea shimmer.'],
 ['Slipstream','The 6502 mirrors a quarter of the tunnel four ways. Cycling the colours makes the walls rush past without redrawing the tunnel.'],
 ['Double helix','Two sine waves steer each point. Four sets of screen addresses let the 6502 erase the oldest dots as new ones leave a trail.'],
 ['Plasma','The 6502 rewrites eight palette registers every two scanlines. The same pattern in memory turns into waves of moving colour.'],
 ['Midnight run','Six colours travel through the road markings, windows and reflections. The gaps between stripes grow towards the car to suggest speed.'],
 ['Afterimage','The 6502 draws all twelve edges of a rotating cube. Each pixel holds four overlapping wireframes, one per bit, for the fading trails.'],
 ['World tour','The checks rotate by changing the palette. The scrolling letters below use four vertical positions to follow a sine wave.']
];
let machine,demo=true,paused=false,tape=null,audioCtx,osc,volume,sound=false,noticeTimer;
let held=new Map(),latched=new Set(),pointers=new Map(),pending=[],auto=[],delay=0,active=[],buttons={};
const ctx=$('screen').getContext('2d',{alpha:false}),frame=ctx.createImageData(640,256),rgba=new Uint32Array(frame.data.buffer);
const cache='electron.roms.v1';
const hex=d=>Array.from(new Uint8Array(d),b=>b.toString(16).padStart(2,'0')).join('');
function notice(message){$('notice').textContent=message;$('notice').hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('notice').hidden=true,4400)}
function show(id){clearKeys();$(id).querySelector('.err')?.replaceChildren();$(id).showModal()}
document.querySelectorAll('.close').forEach(b=>b.onclick=()=>b.closest('dialog').close());
document.querySelectorAll('dialog').forEach(d=>d.onclose=()=>document.activeElement?.blur());
$('rom').onclick=()=>show('firmware');$('help').onclick=()=>show('guide');
function clearKeys(){
 held.clear();latched.clear();pointers.clear();pending=[];active=[];auto=[];delay=0;
 if(machine)sync()
}
function sync(){
 let keys=new Set([...latched,...active,...[...held.values()].flat(),...[...pointers.values()].flat(),...pending.flatMap(p=>p.keys)]);
 machine.keys.fill(0);
 for(let k of keys)machine.key(k,true);
 for(let k in buttons)for(let b of buttons[k])b.classList.toggle('pressed',keys.has(k))
}
function togglePause(p){
 paused=p;label($('pause'),p?'play':'pause',p?'Resume':'Pause');
 $('lamp').classList.toggle('paused',p);refresh()
}
function boot(roms,isDemo=false){
 savedSession=loaded=null;$('return').hidden=true;clearKeys();machine=new Electron(roms.os,roms.basic);demo=isDemo;machine.tape=tape;
 if(isDemo)for(let j=0;j<32;j++)machine.frame();
 $('romName').textContent=demo?'Demo ROM':'Electron OS + BASIC';
 label($('rom'),'power',demo?'Start BASIC':'System ROMs');
 $('firmware').close();togglePause(false);
 const launch=waiting;waiting=null;
 if(!isDemo&&launch)startTitle(launch);
}
function bootFiles(os,basic){
 if(os.length===32768){basic=os.slice(0,16384);os=os.slice(16384)}
 if(os.length!==16384||basic.length!==16384||os[16381]<192)throw Error('Expected a 16 KB Electron OS and BASIC pair, or one 32 KB BASIC + OS image.');
 boot({os,basic});
 try{
  localStorage.removeItem(cache);
  if($('remember').checked)localStorage.setItem(cache,btoa(String.fromCharCode(...basic,...os)))
 }catch{notice('ROMs loaded for this session. Browser storage is unavailable.')}
}
async function getRom(name,hash){
 const answer=await fetch('https://raw.githubusercontent.com/dmcoles/elkjs/master/'+name+'.rom',{referrerPolicy:'no-referrer'});
 if(!answer.ok)throw Error('ROM server returned '+answer.status);
 const b=await answer.arrayBuffer();
 if(hex(await crypto.subtle.digest('SHA-256',b))!==hash)throw Error('Unexpected '+name+' checksum.');
 return new Uint8Array(b)
}
$('fetch').onclick=async()=>{
 const b=$('fetch');b.disabled=true;b.textContent='Verifying ROMs…';
 try{
  const roms=await Promise.all([getRom('os','b63f851d79498f598999d923b7c9f62e2525c34f0b9cd2d4b328b89d622dcda4'),getRom('basic','45bd55dc0f6f0f8f1fe9e2481de7def206565eec8f600ba3068b849ca4132079')]);
  if($('firmware').open)bootFiles(...roms)
 }catch(e){$('firmware').querySelector('.err').textContent=e.message+' Try local ROM files below.';$('local').open=true}
 finally{b.disabled=false;label(b,'power','Fetch ROMs & boot BASIC')}
};
$('boot').onclick=async()=>{
 try{
  const read=async id=>new Uint8Array(await $(id).files[0]?.arrayBuffer());
  bootFiles(await read('os'),await read('basic'))
 }catch(e){$('firmware').querySelector('.err').textContent=e.message}
};
$('demo').onclick=()=>boot(demoRoms(),true);
function prismPanel(on){
 for(const id of ['deckPanel','basicPanel','catalogueButton','rom'])$(id).hidden=on;
 $('sceneCard').hidden=!on;
 $('prism').textContent=on?'Exit PRISM':'Play PRISM';
 $('prism').title=on?'Restore the previous session':'Play a seven-scene 6502 demo with animated patterns';
 last=performance.now();debt=0
}
function togglePrism(){
 if(prismSession){
  clearKeys();
  const state=prismSession;prismSession=null;
  ({machine,demo,tape,loaded,savedSession,active,auto,delay}=state);
  $('romName').textContent=state.name;$('return').hidden=!loaded;
  $('speed').value=state.speed;sync();prismPanel(false);togglePause(state.paused);
  if(location.hash==='#prism')history.replaceState(null,'',location.href.split('#')[0]);
  return
 }
 const roms=prismRoms();
 prismSession={machine,demo,tape,loaded,savedSession,active,auto,delay,paused,
  speed:$('speed').value,name:$('romName').textContent};
 clearKeys();savedSession=loaded=tape=null;demo=true;
 machine=new Electron(roms.os,roms.basic);
 for(let i=0;i<21;i++)machine.frame();
 $('speed').value='1';$('romName').textContent='PRISM · Demo ROM';$('return').hidden=true;
 prismPanel(true);togglePause(false)
}
$('prism').onclick=togglePrism;
$('nextScene').onclick=()=>{
 pending.push({keys:['Space'],life:4});sync();togglePause(false)
};
function showScene(){
 const index=machine.ram[2],scene=prismScenes[index];
 if(!scene)return;
 change($('sceneNumber'),'Scene 0'+(index+1)+' / 07');
 change($('sceneName'),scene[0]);change($('sceneInfo'),scene[1]);
 change($('sceneTip'),sound?'Space to skip · Break to restart':'Switch on sound for the score');
 const age=machine.ram[5]?0:machine.ram[6]+256*machine.ram[7];
 $('sceneBar').firstElementChild.style.transform='scaleX('+Math.min(1,age/512)+')'
}
$('forget').onclick=()=>{try{localStorage.removeItem(cache);$('firmware').querySelector('.err').textContent='Saved ROMs cleared. The running machine is unchanged.'}catch{}};
function breakKey(){
 auto=[];active=[];delay=0;machine.listing=null;machine.runAfterLoad=false;sync();machine.cpu.reset();togglePause(false)
}
$('pause').onclick=()=>togglePause(!paused);$('reset').onclick=breakKey;
$('audio').onclick=async()=>{
 if(!audioCtx){
  audioCtx=new AudioContext();osc=audioCtx.createOscillator();volume=audioCtx.createGain();
  osc.type='square';osc.connect(volume).connect(audioCtx.destination);volume.gain.value=0;osc.start()
 }
 await audioCtx.resume();sound=!sound;label($('audio'),sound?'sound':'mute',sound?'Sound on':'Sound off');refresh()
};
$('scan').onclick=()=>{
 const enabled=$('monitor').classList.toggle('crt');label($('scan'),'screen',enabled?'CRT on':'CRT off')
};
async function full(){
 if(document.fullscreenElement)return document.exitFullscreen();
 if($('tube').classList.contains('expanded'))return $('tube').classList.remove('expanded');
 try{await $('tube').requestFullscreen()}catch{$('tube').classList.add('expanded')}
}
$('full').onclick=$('leave').onclick=full;
function requiresBasic(){if(demo){show('firmware');return true}return false}
$('load').onclick=()=>$('tapeFile').click();
$('tapeFile').onchange=async()=>{
 const f=$('tapeFile').files[0];if(!f)return;
 try{
  if(f.size>8e6)throw Error('Tape is too large.');
  let b=new Uint8Array(await f.arrayBuffer());
  if(b[0]===31&&b[1]===139){
   const stream=f.stream().pipeThrough(new DecompressionStream('gzip'));
   const reader=stream.getReader();let chunks=[],size=0;
   for(;;){let {value,done}=await reader.read();if(done)break;
    if((size+=value.length)>16e6){reader.cancel();throw Error('Tape is too large.')}chunks.push(value)}
   b=new Uint8Array(await new Blob(chunks).arrayBuffer())
  }
  machine.tape=tape=new Tape(b,f.name);refresh();
  if(demo)show('firmware');else notice('Tape inserted. At the BASIC prompt choose CHAIN"" or *RUN.')
 }catch(e){notice(e.message)}
 finally{$('tapeFile').value=''}
};
$('eject').onclick=()=>{machine.tape=tape=null;refresh()};
$('rewind').onclick=()=>{tape.rewind();refresh()};
$('chain').onclick=()=>{if(!requiresBasic())queue('CHAIN""\n')};
$('star').onclick=()=>{if(!requiresBasic())queue('*RUN\n')};
$('save').onclick=()=>{
 if(requiresBasic())return;
 try{
  let bytes=makeTape(basicProgram(machine),'PROGRAM'),a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));a.download='PROGRAM.uef';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2500)
 }catch(e){notice(e.message)}
};
$('type').onclick=()=>{if(!requiresBasic())show('listing')};
$('send').onclick=()=>{
 try{queue($('source').value.trimEnd()+'\n');$('listing').close()}
 catch(e){$('listing').querySelector('.err').textContent=e.message}
};
const shiftChars='!"#$%&\'()@=+*?<>',plain='1234567890-;:/,.';
const special={Enter:'Return',Backspace:'Delete',Delete:'Delete',Tab:'Func',Control:'Ctrl',Alt:'Func',Escape:'Esc',End:'Copy',ArrowUp:'Up',ArrowDown:'Down',ArrowLeft:'Left',ArrowRight:'Right',' ':'Space','\n':'Return'};
function convert(k,listing=false){
 if(k in special)return [special[k]];
 let i=shiftChars.indexOf(k);
 if(i!==-1)return ['Shift',plain[i]];
 if(k.length===1&&/[A-Za-z]/.test(k))return listing&&((k===k.toLowerCase())===!!(machine.reg[7]&128))?['Shift',k.toUpperCase()]:[k.toUpperCase()];
 if(['-',';',':',',','.','/'].includes(k)||/^\d$/.test(k))return [k];
 const other={'^':['Shift','Left'],'`':['Shift','Up'],'£':['Shift','Up'],'_':['Shift','Down'],'|':['Shift','Right'],'[':['Shift','Copy'],']':['Ctrl','Copy'],'~':['Ctrl','Left'],'{':['Ctrl','Up'],'}':['Ctrl','Down'],'\\':['Ctrl','Right']};
 return other[k]||null
}
function queue(text){
 const keys=Array.from(text.replace(/\r\n?/g,'\n').replace(/\t/g,' '),k=>{
  if(!convert(k,true))throw Error('No Electron key for “'+k+'”.');return k
 });
 if(!keys.length)return;
 clearKeys();auto=keys;delay=Math.max(0,80-machine.frames);togglePause(false)
}
function nextFrame(){
 if(pending.length){
  pending=pending.filter(p=>--p.life>0);sync()
 }
 if(delay>0)delay--;
 if(!delay&&(active.length||auto.length)){
  if(active.length){delay=active.includes('Return')?9:2;active=[]}
  else{active=convert(auto.shift(),true);delay=3}
  sync()
 }
 if(machine.listing){
  try{inputFrame(machine)}catch(e){machine.listing=null;notice(e.message);togglePause(true)}
 }else machine.frame()
 if(machine.runAfterLoad&&tape&&tape.pos>0.8*tape.duration&&!(machine.reg[7]&64)){machine.runAfterLoad=false;queue('RUN\n');delay=35}
}
const keymap=[
 ['Esc',...'1234567890-','Left','Right','Break'],
 ['Func',...'QWERTYUIOP','Up','Down','Copy'],
 ['Ctrl',...'ASDFGHJKL;:','Return'],
 ['Shift',...'ZXCVBNM,./','Shift','Delete'],['Space']
];
const legends=['','','LOCAL RESTORE ELSE RUN THEN REPEAT UNTIL INPUT OLD PLOT','AUTO STEP DRAW FOR GOTO DEG RAD CHAIN LIST','END PROC COLOUR VDU RENUMBER NEXT MODE LOAD SAVE PRINT'];
const big={Esc:'ESCAPE',Ctrl:'CTRL',Break:'BREAK',Func:'CAPS LK\nFUNC',Shift:'SHIFT',Return:'RETURN',Delete:'DELETE',Space:''};
const arrows={Left:'^ ~\n←',Right:'| \\\n→',Up:'£ {\n↑',Down:'_ }\n↓',Copy:'[ ]\nCOPY'};
keymap.forEach((row,i)=>{
 const div=document.createElement('div');div.className='keyrow';
 row.forEach((k,j)=>{
  const b=document.createElement('button'),span=document.createElement('span'),em=document.createElement('em');
  const pair=plain.indexOf(k);
  b.className='key '+(k in big?'aux':pair>=0||arrows[k]?'pair':'');
  b.tabIndex=-1;b.setAttribute('aria-label',k);b.title=k;
  span.textContent=big[k]??arrows[k]??(pair>=0?shiftChars[pair]+'\n'+k:k);
  em.textContent=i===0&&j>0&&j<=10?'f'+(j%10):i>=1&&i<=3?legends[i+1].split(' ')[j-1]||'':'';
  if(i===1&&j===0)b.style.flex=1.32;
  if(k==='Return')b.style.flex=1.85;
  if(k==='Shift')b.style.flex=1.56;
  b.append(span,em);div.append(b);(buttons[k]??=[]).push(b);
  b.onpointerdown=ev=>{
   ev.preventDefault();b.setPointerCapture(ev.pointerId);
   if(k==='Break'){breakKey();latched.clear();sync();return}
   if(['Shift','Ctrl','Func'].includes(k)){
    if(latched.has(k))latched.delete(k);else latched.add(k)
   }else{pointers.set(ev.pointerId,[k,...latched]);latched.clear()}
   sync()
  };
  b.onlostpointercapture=ev=>{const keys=pointers.get(ev.pointerId);if(keys){pending.push({keys,life:3});pointers.delete(ev.pointerId)}sync()};
 });
 $(i===4?'space':'keys').append(div)
});
function keyboard(ev,pressed){
 if(document.querySelector('dialog[open]')||ev.metaKey||ev.target.tagName==='SELECT')return;
 if(ev.target.tagName==='BUTTON'&&['Enter',' '].includes(ev.key))return;
 if(ev.key==='Escape'&&$('tube').classList.contains('expanded')){full();return}
 if((ev.ctrlKey||ev.metaKey)&&ev.code==='KeyV')return;
 if(ev.key==='F11'||ev.key==='F12'){
  ev.preventDefault();if(pressed&&!ev.repeat)ev.key==='F11'?full():breakKey();return
 }
 if(!pressed){
  if(held.has(ev.code)){
   const keys=held.get(ev.code);held.delete(ev.code);
   if(keys.length&&(!['Shift','Ctrl','Func'].includes(keys[0])||keys.length>1))pending.push({keys,life:3});
   sync()
  }
  return
 }
 let keys=ev.key==='Shift'?['Shift']:convert(ev.key);
 if(!keys)return;
 ev.preventDefault();if(ev.repeat)return;
 if(ev.key==='Escape'){auto=[];active=[];delay=0;machine.listing=null}
 if(ev.shiftKey&&ev.key.length===1&&/[a-z]/i.test(ev.key))keys=['Shift',...keys];
 if(ev.key!=='Shift'&&ev.shiftKey&&!keys.includes('Shift')&&ev.key.length===1&&!/[a-z]/i.test(ev.key)){
  for(const code of ['ShiftLeft','ShiftRight'])if(held.has(code))held.set(code,[])
 }
 held.set(ev.code,keys);sync()
}
window.addEventListener('keydown',ev=>keyboard(ev,true));window.addEventListener('keyup',ev=>keyboard(ev,false));
window.addEventListener('blur',()=>{held.clear();latched.clear();pointers.clear();pending=[];sync();if(volume)volume.gain.value=0});
window.addEventListener('paste',ev=>{
 if(prismSession||document.querySelector('dialog[open]')||requiresBasic())return;
 ev.preventDefault();try{queue(ev.clipboardData.getData('text/plain'))}catch(e){notice(e.message)}
});
document.addEventListener('click',ev=>{if(ev.target.closest('button'))ev.target.closest('button').blur()});
$('speed').onchange=()=>$('speed').blur();
function stamp(ticks){const n=Math.floor(ticks/2e6);return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')}
function change(el,str){if(el.textContent!==str)el.textContent=str}
let indexedTape;
function refresh(){
 if(indexedTape!==tape){
  indexedTape=tape;
  const picker=$('tapeParts');
  picker.hidden=!loaded||!tape?.parts||tape.parts.length<2;
  picker.replaceChildren();
  if(!picker.hidden){
   picker.add(new Option('Tape contents · Run from…','-1'));
   tape.parts.forEach((part,i)=>picker.add(new Option((i+1)+' · '+part.label,i)))
  }
 }
 rgba.set(machine.pixels);ctx.putImageData(frame,0,0);
 let playing=!!(tape&&!paused&&(machine.reg[7]&70)===64&&tape.pos<tape.duration);
 change($('mode'),'Mode '+machine.mode);
 change($('status'),machine.listing?'Loading '+Math.floor(100*machine.cursor/machine.listing.length)+'%':machine.cpu.stop?'CPU stopped':paused?'Paused':auto.length?'Typing · '+auto.length:playing?'Tape '+Math.floor(100*tape.pos/tape.duration)+'%':'Running');
 if(prismSession)showScene();
 change($('hint'),prismSession?'Space skips a scene. Exit PRISM returns to your previous session.':loaded?loaded.item.hint:demo?'Space changes the colours and plays a note.':auto.length?'Typing listing · Escape cancels':'Paste a listing with ⌘V or Ctrl+V.');
 $('led').classList.toggle('on',!!(machine.reg[7]&128));
 document.querySelector('.cass').classList.toggle('spinning',playing);
 const disc=!tape&&machine.disc;
 change($('mediaType'),disc?'Disc':'Cassette');change($('mediaFormat'),disc?(disc.adfs?'ADFS':'DFS'):'UEF');
 change($('tapeName'),tape?tape.name:disc?disc.name:'No tape');
 change($('tapePos'),disc?'Read-only':stamp(tape?.pos||0)+' / '+stamp(tape?.duration||0));
 $('rewind').disabled=!tape;$('tapeCommand').hidden=!tape;
 if(volume){
  const on=sound&&!paused&&!document.hidden&&!$('library').open&&(machine.reg[7]&6)===2;
  osc.frequency.value=Math.min(20000,31250/(1+machine.reg[6]));
  volume.gain.setTargetAtTime(on?.056:0,audioCtx.currentTime,.003)
 }
}
let last=performance.now(),debt=0;
function simulate(now){
 let dt=Math.min(100,now-last);last=now;
 if(!paused&&!document.hidden&&!machine.cpu.stop&&!$('library').open){
  let count=machine.listing||auto.length?8:Number($('speed').value);
  debt+=dt*2000/frameTicks*count;
  if(debt>=1){
   while(debt>=1&&!paused&&!machine.cpu.stop){nextFrame();debt--}
   if(tape?.fast||machine.listing){
    const until=performance.now()+10;
    while(!paused&&!machine.cpu.stop&&performance.now()<until&&(machine.listing||(tape?.fast&&(machine.reg[7]&70)===64&&tape.pos<tape.duration))){
     machine.skipDraw=true;nextFrame();machine.skipDraw=false
    }
   }
   refresh()
  }
 }
 requestAnimationFrame(simulate)
}
document.addEventListener('visibilitychange',()=>{last=performance.now();refresh()});
try{
 const saved=localStorage.getItem(cache);if(!saved)throw Error();
 bootFiles(Uint8Array.from(atob(saved),k=>k.charCodeAt(0)),new Uint8Array())
}catch{boot(demoRoms(),true)}
function openPrismLink(){if(location.hash==='#prism'&&!prismSession)togglePrism()}
window.addEventListener('hashchange',openPrismLink);openPrismLink();
requestAnimationFrame(simulate);
