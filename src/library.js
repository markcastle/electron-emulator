// Library content is treated only as emulated data, never browser code.
const downloadKey='electron.download.v1.',lib=$('library');
let category='All',loadRequest=null;
const cached=item=>{try{return item.hash&&localStorage.getItem(downloadKey+item.hash)}catch{return null}};
const unpack64=str=>Uint8Array.from(atob(str),c=>c.charCodeAt(0));
function report(text,err=false){
 $('libMsg').classList.toggle('err',err);$('libMsg').textContent=text
}
const pageSize=24;
let libraryPage=0;
function drawLibrary(){
 const visible=libraryMatches(category,$('search').value.trim(),$('archiveFilter').value);
 $('archiveFilter').hidden=category!=='Archive';
 $('collectionInfo').hidden=!['Classics','Archive'].includes(category);
 $('collectionInfo').textContent=category==='Archive'?'Stairway to Hell · Select a release and Run. Some games need specific hardware or loading instructions.':'Run uses your personal tape when available. Use software you have permission to play.';
 $('found').textContent=visible.length+(visible.length===1?' title':' titles');
 const pages=Math.ceil(visible.length/pageSize);
 libraryPage=Math.max(0,Math.min(libraryPage,pages-1));
 $('pager').hidden=pages<=1;
 $('previousPage').disabled=libraryPage===0;
 $('nextPage').disabled=libraryPage+1>=pages;
 const picker=$('pageNumber');picker.replaceChildren();
 for(let n=0;n<pages;n++){
  const first=n*pageSize,last=Math.min(first+pageSize,visible.length)-1;
  const range=visible[first].row.title.slice(0,4)+' – '+visible[last].row.title.slice(0,4);
  picker.add(new Option((n+1)+' / '+pages+'    '+range,n))
 }
 picker.value=String(libraryPage);
 const list=$('titles');list.replaceChildren();
 if(!visible.length)list.textContent='No matches. Try another title or publisher.';
 for(const {row,options} of visible.slice(libraryPage*pageSize,(libraryPage+1)*pageSize)){
  const entry=document.createElement('div');entry.className='entry';
  const mark=document.createElement('div');mark.className='mark'+(row.classic?' classic':row.kind==='Game'?'':' app');
  label(mark,row.kind==='Game'?'pad':'screen','');
  const info=document.createElement('div');info.className='detail';
  const title=document.createElement('b');title.textContent=row.title;
  const p=document.createElement('p'),credit=document.createElement('div');credit.className='credit';
  info.append(title,p,credit);
  const button=document.createElement('button');label(button,'play','Run');
  button.setAttribute('aria-label','Run '+row.title);button.disabled=!!loadRequest;
  let item=archiveChoices.get(row);
  if(!options.includes(item))item=options[0];
  const update=()=>{
   p.textContent=item.hint;p.hidden=!item.hint;
   credit.replaceChildren();
   const personal=ownTape(item);
   const a=document.createElement('a');a.href=item.source;a.target='_blank';a.rel='noopener noreferrer';
   a.textContent=options.length>1&&item.section?'Stairway to Hell':item.by;
   credit.append(item.source?a:item.by);
   const format=item.medium||(/\.uef$/i.test(item.file)?'UEF':'BBC BASIC');
   if(options.length===1)credit.append(' · '+(format==='UEF'?'UEF tape':format)+(item.part?' · '+item.part:''));
   credit.append(personal?' · Local':cached(item)?' · Saved':'');
   if(item.slot){
    const replace=document.createElement('button');replace.className='personal';
    replace.textContent=personal?'Change tape':'Use my tape';replace.disabled=!!loadRequest;
    replace.setAttribute('aria-label',replace.textContent+' for '+item.title);replace.onclick=()=>changeTape(item);credit.append(replace)
   }
  };
  if(options.length>1){
   const choose=document.createElement('select');choose.className='editions';
   choose.setAttribute('aria-label','Edition or part for '+row.title);choose.disabled=!!loadRequest;
   options.forEach((option,i)=>choose.add(new Option(option.edition,i)));
   choose.value=String(options.indexOf(item));
   choose.onchange=()=>{item=options[Number(choose.value)];archiveChoices.set(row,item);update()};
   title.after(choose)
  }
  update();button.onclick=()=>loadProgram(item);
  entry.append(mark,info,button);list.append(entry)
 }
 $('sessionNote').textContent=loaded?'Starting another title replaces this one. Your original BASIC session stays available.':demo?'The first launch will ask you to load the Electron ROMs.':'Your current session is kept in memory until you return to BASIC or close this page.'
}
function browsePage(page){
 libraryPage=page;drawLibrary();$('titles').scrollTop=0;
 if(!loadRequest)report('')
}
$('archiveFilter').onchange=()=>browsePage(0);
$('previousPage').onclick=()=>browsePage(libraryPage-1);
$('nextPage').onclick=()=>browsePage(libraryPage+1);
$('pageNumber').onchange=()=>browsePage(Number($('pageNumber').value));
function tabChange(btn){
 category=btn.textContent.trim();
 for(const b of $('tabs').children)b.setAttribute('aria-pressed',String(btn===b));
 $('import').hidden=category!=='URL or file';$('browse').hidden=!$('import').hidden;
 if(!loadRequest)report('');
 browsePage(0)
}
for(const b of $('tabs').children)b.onclick=()=>tabChange(b);
$('search').oninput=()=>browsePage(0);
$('catalogueButton').onclick=()=>{
 held.clear();latched.clear();pointers.clear();pending=[];sync();
 report('');drawLibrary();lib.showModal();refresh()
};
lib.addEventListener('close',()=>{loadRequest?.abort();loadRequest=null;busy(false);last=performance.now();refresh()});
$('clearCache').onclick=()=>{
 try{
  for(const key of Object.keys(localStorage))if(key.startsWith(downloadKey))localStorage.removeItem(key);
  drawLibrary();report('Saved catalogue files cleared. ROMs are unchanged.')
 }catch{report('Storage is unavailable in this browser.',true)}
};
function programURL(value){
 let url;
 try{url=new URL(value)}catch{throw Error('Enter a full HTTPS file link.')}
 if(url.protocol!=='https:'||url.username||url.password)throw Error('Use an HTTPS file link without credentials.');
 if(url.hostname==='github.com'){
  const match=url.pathname.match(/^\/([^/]+)\/([^/]+)\/(?:blob|raw)\/(.+)$/);
  if(!match)throw Error('Open a file on GitHub and copy its link.');
  url=new URL('https://raw.githubusercontent.com/'+match[1]+'/'+match[2]+'/'+match[3])
 }
 return url
}
async function limited(stream,cap){
 const reader=stream.getReader(),chunks=[];let size=0;
 for(;;){
  const {done,value}=await reader.read();if(done)break;
  if((size+=value.length)>cap){reader.cancel();throw Error('File exceeds the '+cap/1e6+' MB limit.')}
  chunks.push(value)
 }
 return new Uint8Array(await new Blob(chunks).arrayBuffer())
}
async function download(url,signal){
 let response;
 try{response=await fetch(programURL(url),{signal,credentials:'omit',referrerPolicy:'no-referrer'})}
 catch{throw Error('Could not read the link. The server may block browser requests. Try opening a downloaded file under URL or file.')}
 if(!response.ok)throw Error('Download failed (HTTP '+response.status+'). Try the file directly.');
 return limited(response.body,8e6)
}
async function obtain(item,signal){
 const personal=ownTape(item);
 if(personal)return unpack64(personal.payload);
 if(item.builtIn)return unpack64(item.builtIn);
 if(item.local){
  if(item.local.size>8e6)throw Error('Choose a file under 8 MB.');
  return new Uint8Array(await item.local.arrayBuffer())
 }
 const digest=async data=>hex(await crypto.subtle.digest('SHA-256',data));
 const stored=cached(item);
 if(stored){
  try{const b=unpack64(stored);if(await digest(b)===item.hash)return b}catch{}
 }
 const b=await download(item.url,signal);
 if(item.hash){
  if(await digest(b)!==item.hash)throw Error('The published file changed. Check the author link before opening a new copy manually.');
  try{localStorage.setItem(downloadKey+item.hash,btoa(String.fromCharCode(...b)))}catch{}
 }
 return b
}
const inflate=(bytes,format)=>limited(new Blob([bytes]).stream().pipeThrough(new DecompressionStream(format)),16e6);
async function unzipProgram(bytes,item={}){
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.length),u16=i=>v.getUint16(i,true),u32=i=>v.getUint32(i,true);
 let end=bytes.length-22;
 while(end>=Math.max(0,bytes.length-65557)&&u32(end)!==0x06054b50)end--;
 if(end<Math.max(0,bytes.length-65557)||u16(end+10)>2000)throw Error('Invalid or oversized ZIP archive.');
 let ptr=u32(end+16),files=[];
 for(let j=0;j<u16(end+10);j++){
  if(u32(ptr)!==0x02014b50)throw Error('Invalid ZIP directory.');
  const name=new TextDecoder().decode(bytes.subarray(ptr+46,ptr+46+u16(ptr+28)));
  if((!item.member||name===item.member)&&/\.(uef(?:\.gz)?|bas|basic|ssd|adf)$/i.test(name)&&!/(^|\/)(__MACOSX|\.)/.test(name))files.push({name,ptr});
  ptr+=46+u16(ptr+28)+u16(ptr+30)+u16(ptr+32)
 }
 if(files.length!==1)throw Error('Please extract the ZIP and open one tape, disc or BASIC file.');
 const {name,ptr:p}=files[0],at=u32(p+42),start=at+30+u16(at+26)+u16(at+28);
 if(u16(p+8)&1||![0,8].includes(u16(p+10))||u32(at)!==0x04034b50||start+u32(p+20)>bytes.length)throw Error('Unsupported ZIP compression or encryption.');
 let b=bytes.subarray(start,start+u32(p+20));
 if(u16(p+10)===8)b=await inflate(b,'deflate-raw');
 let crc=-1;
 for(let val of b){crc^=val;for(let k=0;k<8;k++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
 if(b.length!==u32(p+24)||(~crc>>>0)!==u32(p+16))throw Error('ZIP checksum failed.');
 return {b,name:name.split('/').pop()}
}
function detectCommand(t){
 for(const s of t.seq){
  if(s.type!=='bytes'||s.data[0]!==42)continue;
  const k=s.data.indexOf(0,1);
  if(k<1||k>11||s.data.length<=k+20)break;
  return s.data[k+20]===13?'CHAIN""':'*RUN'
 }
 return 'CHAIN""'
}
async function prepareProgram(item,b,fast,command){
 let name=item.file;
 if(b[0]===80&&b[1]===75)({b,name}=await unzipProgram(b,item));
 if(b[0]===31&&b[1]===139)b=await inflate(b,'gzip');
 if(/\.(ssd|adf)$/i.test(name))return {item,disc:gameDisc(b,name)};
 if(String.fromCharCode(...b.subarray(0,9))==='UEF File!'){
  const t=new Tape(b,name);
  if(item.section)indexTape(t);
  if(command==='auto')command=detectCommand(t);
  return {item,tape:fast?quickTape(t,item.timing):t,command}
 }
 if(/\.(?:uef|gz|ssd|dsd|adf|rom)$/i.test(name))throw Error('Expected a UEF cassette, SSD or ADF disc, or a BASIC listing.');
 return {item,lines:listingLines(b)}
}
function busy(on){
 for(const el of lib.querySelectorAll('.entry button,.entry select,#openLink button,#pick,#clearCache'))el.disabled=on
}
async function loadProgram(item,custom=false){
 if(loadRequest)return;
 const controller=loadRequest=new AbortController(),timeout=setTimeout(()=>controller.abort(),20000);
 const fast=$('fastLoad').checked,command=custom?$('command').value:ownTape(item)?.command||item.command||'auto';
 busy(true);report('Opening '+item.title+'…');
 try{
  const b=await obtain(item,controller.signal);
  const ready=await prepareProgram(item,b,fast,command);
  if(controller.signal.aborted||!lib.open||loadRequest!==controller)return;
  if(ready.tape&&command==='Insert only'){
   machine.tape=tape=ready.tape;lib.close();refresh();if(demo)show('firmware');else notice('Tape inserted. Use CHAIN"" or *RUN at the prompt.');return
  }
  launchPrepared(ready)
 }catch(e){
  if(controller===loadRequest&&lib.open)report(controller.signal.aborted?'Download timed out. Try a local file.':e.message,true)
 }finally{
  clearTimeout(timeout);
  if(loadRequest===controller){if(controller.signal.aborted&&lib.open)report('Download timed out. Try a local file.',true);loadRequest=null;busy(false)}
 }
}
$('firmware').addEventListener('close',()=>{waiting=null;$('waiting').textContent=''});
$('openLink').onsubmit=ev=>{
 ev.preventDefault();
 try{
  const url=programURL($('url').value.trim());
  const file=decodeURIComponent(url.pathname.split('/').pop())||'Online program';
  loadProgram({url:url.href,file,title:file.slice(0,44),hint:'Loaded from '+url.hostname},true)
 }catch(e){report(e.message,true)}
};
$('pick').onclick=()=>$('softwareFile').click();
$('softwareFile').onchange=()=>{
 const local=$('softwareFile').files[0];$('softwareFile').value='';
 if(local)loadProgram({local,file:local.name,title:local.name.slice(0,44),hint:'Local file · Back to BASIC restores your original session.'},true)
};
function startTitle(ready){
 if(!savedSession)savedSession={machine,tape,paused,auto:[...auto],active:[...active],delay,speed:$('speed').value};
 clearKeys();loaded=ready;
 // A closed dialog restores focus to its opener, which can consume Space.
 if(document.activeElement?.matches('button,select'))document.activeElement.blur();
 machine=new Electron(machine.os,machine.basic);
 machine.tape=tape=ready.tape||null;debt=0;last=performance.now();
 $('speed').value='1';$('return').hidden=false;$('romName').textContent=[ready.item.title,ready.item.part].filter(Boolean).join(' · ');
 if(ready.disc){mountDisc(machine,ready.disc);queue(ready.disc.commands.join('\n')+'\n')}
 else if(tape){queue(ready.command+'\n');machine.runAfterLoad=ready.command==='*LOAD'}
 else{machine.cursor=0;machine.listing=ready.lines;togglePause(false)}
}
$('return').onclick=()=>{
 if(!savedSession)return;
 clearKeys();machine=savedSession.machine;tape=savedSession.tape;$('speed').value=savedSession.speed;
 const wasPaused=savedSession.paused;auto=savedSession.auto;active=savedSession.active;delay=savedSession.delay;sync();savedSession=loaded=null;
 $('return').hidden=true;$('romName').textContent='Electron OS + BASIC';last=performance.now();debt=0;togglePause(wasPaused)
};
$('tapeParts').onchange=()=>{
 const part=tape?.parts?.[Number($('tapeParts').value)];
 if(!part||!loaded)return;
 cueProgram(tape,part);
 startTitle({...loaded,command:part.command});
 $('tapeParts').value='-1'
};
