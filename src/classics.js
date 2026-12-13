// The deployed site contains catalogue metadata. External files are requested
// on Run. User-selected tapes are kept on the device, separate from downloads.
const introSource='https://github.com/bondandpollard/bbc-basic/tree/main/BASIC/electron-intro';
// These are Electron cassette archives, separate from the BBC Micro tapes.
const electronArchive='https://bbc.xania.org/archive/sth/electron/uefarchive/';
function introTitle(id,title,hint,hash){
 return {title,kind:'Game',classic:true,by:'Acorn introductory cassette',hint:'Press Y for motor control · '+hint,
  file:id+'.bas',url:'https://raw.githubusercontent.com/bondandpollard/bbc-basic/main/BASIC/electron-intro/'+id+'.bas',
  source:introSource,hash}
}
catalogue.find(item=>item.title==='Asteroid Storm').classic=true;
catalogue.unshift(
 {title:'Elite',kind:'Game',classic:true,by:'Acornsoft · 1984',file:'Elite.uef',hint:'Original Electron edition · Press N at the commander prompt to start fresh',
  source:'https://elite.bbcelite.com/electron/releases.html',command:'CHAIN"ELITE"',
  url:'https://raw.githubusercontent.com/markmoxon/elite-source-code-acorn-electron/HEAD/5-compiled-game-discs/elite-electron-ib-acornsoft.uef',
  hash:'361ee76b490a686d8c74a75934bc182d91c4991570a4a4330733805448231cfe'},
 {title:'Chuckie Egg',kind:'Game',classic:true,by:'A&F Software · 1984',file:'Chuckie Egg.uef',
  source:'https://www.stairwaytohell.com/electron/c.html',slot:'chuckie-egg',
  url:electronArchive+'AnF/ChuckieEgg_E.zip',
  hash:'1a65efaac54202f352d0488bc3ee7ec513c143f50644e033db5669c9ad88310d',
  hint:'Press S to start, then 1 for one player · K changes the controls'},
 {title:'Repton',kind:'Game',classic:true,by:'Superior Software · 1985',file:'Repton.uef',
  source:'https://www.stairwaytohell.com/electron/r.html',slot:'repton',
  url:electronArchive+'Superior/Repton_E.zip',
  hash:'f0ddfca1585c69f03171886e9cb9ce2e31b1bf85c2b4db211971ad920ffdb79d',
  hint:'Wait for the Space prompt · Z and X move sideways, * and ? move up and down'},
 introTitle('marslander','Mars Lander','Z and X rotate · Space gives thrust','b4d97531f7131c88a2087c06354275d9316e188734a34c7a0bfacae7a9f45592'),
 introTitle('bugzap','Bugzap','Z and X move · Space fires','4f24eafe1b13c5a90b496402ac56fac8f7586ea8c4e1031df25a52f2fcbe2197'),
 introTitle('gomoku','Gomoku','Space continues · Return places a stone','78d8cb2426a4a951c38d2319e6bb70e5df722a20e1247b5eae3afd0edf95b305')
);
const tapeStore='electron.personal.v1.',sessionTapes=new Map();
function ownTape(item){
 if(!item.slot)return;
 if(sessionTapes.has(item.slot))return sessionTapes.get(item.slot);
 try{
  const stored=localStorage.getItem(tapeStore+item.slot);
  if(stored){
   const rec=JSON.parse(stored);
   if(!['auto','CHAIN""','*RUN'].includes(rec.command)||typeof rec.payload!=='string'||rec.payload.length>11000000)return;
   sessionTapes.set(item.slot,rec);return rec
  }
 }catch{}
}
function storePersonal(item,data,command,save){
 const entry={command,payload:''};
 for(let i=0;i<data.length;i+=24576)entry.payload+=btoa(String.fromCharCode(...data.subarray(i,i+24576)));
 sessionTapes.set(item.slot,entry);
 try{
  localStorage.removeItem(tapeStore+item.slot);
  if(save)localStorage.setItem(tapeStore+item.slot,JSON.stringify(entry))
 }catch{if(save)notice('Storage unavailable. This tape is available until the tab closes.')}
}
function changeTape(item){
 const d=$('attachTape');
 $('attachTitle').textContent=item.title;
 $('attachInfo').textContent='Choose your own Electron cassette for '+item.title+'. The file stays on this device. Use a UEF, a gzipped UEF, or a ZIP with one UEF.';
 const rec=ownTape(item);
 $('ownFile').value='';$('ownCommand').value=rec?.command||'auto';
 $('rememberTape').checked=true;$('removeTape').hidden=!rec;
 $('attachMsg').textContent='';
 $('removeTape').onclick=()=>{
  sessionTapes.delete(item.slot);
  try{localStorage.removeItem(tapeStore+item.slot)}catch{}
  d.close();drawLibrary();report('Personal tape removed. Run now uses the online edition of '+item.title+'.')
 };
 $('attachForm').onsubmit=async ev=>{
  ev.preventDefault();
  const file=$('ownFile').files[0];if(!file)return;
  const action=$('ownCommand').value,save=$('rememberTape').checked;
  $('attachRun').disabled=true;
  try{
   const data=await obtain({local:file});
   const ticket=await prepareProgram(item,data,$('fastLoad').checked,action);
   if(!ticket.tape)throw Error('Choose an Electron cassette image.');
   if(!d.open||$('ownFile').files[0]!==file)return;
   storePersonal(item,data,action,save);
   d.close();drawLibrary();launchPrepared(ticket)
  }catch(e){$('attachMsg').textContent=e.message}
  finally{$('attachRun').disabled=false}
 };
 d.showModal()
}
function launchPrepared(ready){
 lib.close();
 if(demo){
  waiting=ready;$('waiting').textContent='Ready to run '+ready.item.title+' after boot.';show('firmware')
 }else startTitle(ready)
}
