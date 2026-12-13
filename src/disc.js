// Read-only filing system for ordinary DFS and old-map ADFS game releases.
// Service MOS file calls in the emulated machine. No host files or devices.
function gameDisc(bytes,name){
 const b=new DataView(bytes.buffer,bytes.byteOffset,bytes.length),word=i=>b.getUint16(i,true);
 const tri=i=>word(i)+bytes[i+2]*65536;
 const str=(i,n)=>Array.from(bytes.subarray(i,i+n),x=>String.fromCharCode(x&127)).join('').split(/[\x00\r]/)[0].trim();
 const adfs=/\.adf$/i.test(name),files=new Map(),seen=new Set();
 const invalid=()=>{throw Error('Invalid or unsupported Electron disc image.')};
 function add(path,start,size,load,exec){
  if(!Number.isSafeInteger(start+size)||start+size>bytes.length||!path)invalid();
  files.set(path.toUpperCase(),{load,exec,data:bytes.subarray(start,start+size)})
 }
 function directory(start,base,depth){
  if(depth>8||seen.has(start)||start+1280>bytes.length||str(start+1,4)!=='Hugo')invalid();
  seen.add(start);
  for(let i=start+5;i<start+1227&&bytes[i];i+=26){
   const path=base+str(i,10),at=tri(i+22)*256;
   if(bytes[i+3]&128)directory(at,path+'.',depth+1);
   else add(path,at,b.getUint32(i+18,true),word(i+10),word(i+14))
  }
 }
 if(bytes.length<512)invalid();
 if(adfs)directory(512,'',0);
 else{
  if(bytes[261]%8)invalid();
  for(let i=8;i<=bytes[261];i+=8){
   const k=256+i,hi=bytes[k+6],dir=str(i+7,1);
   add((dir==='$'?'':dir+'.')+str(i,7),256*(bytes[k+7]+256*(hi&3)),word(k+4)+(hi&48)*4096,word(k),word(k+2))
  }
 }
 const boot=files.get('!BOOT'),option=adfs?bytes[509]:(bytes[262]>>4)&3;
 if(!boot)throw Error('This disc has no startup file.');
 const commands=option===2&&boot.exec<32768?['*RUN !BOOT']:new TextDecoder().decode(boot.data).split(/[\r\n]+/).map(x=>x.trim()).filter(x=>x&&!/^\*B(?:ASIC|\.)$/i.test(x));
 if(!commands.length||commands.length>32||commands.some(x=>x.length>238||/[^ -~]/.test(x)))invalid();
 return {files,commands,name,adfs}
}
function mountDisc(e,disc){
 const cpu=e.cpu,ram=e.ram,view=new DataView(ram.buffer),step=cpu.step;
 let dir='',handle=0;
 const open=new Map();
 const line=addr=>{
  let s='';
  for(let i=0;i<255&&addr<32768&&ram[addr]>=32;i++)s+=String.fromCharCode(ram[addr++]);
  return s.trim().toUpperCase()
 };
 const find=path=>{
  const key=path.replace(/"/g,'').replace(/^:[0-9]\.?/,'').replace(/^\$\./,'');
  return disc.files.get(dir+key)||disc.files.get(key)
 };
 function copy(file,at){
  if(at>=32768||file.data.length>32768-at)return false;
  ram.set(file.data,at);return true
 }
 function done(a){
  if(a!==undefined)cpu.a=a;
  cpu.pc=((cpu.pop()|cpu.pop()<<8)+1)&65535
 }
 function service(){
  const xy=cpu.x+256*cpu.y;
  switch(cpu.pc){
   case 0xfff7:{
    const cmd=line(xy).replace(/^\*+\s*/,''),args=cmd.split(/\s+/);
    if(/^(DIR|DIR\.|DI\.)$/.test(args[0])){
     const d=(args[1]||'$').replace(/^\$\.?/,'');dir=d?d+'.':'';return done()
    }
    if(/^(DISC|DISK|ADFS|DRIVE|LIB|MOUNT|D\.)$/.test(args[0]))return done();
    const load=/^(LOAD|L\.|LO\.|LOA\.)\s*/.exec(cmd);
    const rest=cmd.slice(load?load[0].length:0).replace(/^(RUN(?=\s|")|R\.|\/)\s*/,'');
    const [name,address]=rest.split(/[:\s]+/);
    const file=find(name);
    if(!file)break;
    const at=load&&address&&/^&?[0-9A-F]{1,4}$/.test(address)?parseInt(address.replace('&',''),16):file.load;
    if(!copy(file,at))return done(0);
    if(load||file.exec>=32768)return done();
    cpu.pc=file.exec;return
   }
   case 0xffdd:{
    if(xy>32750||![255,5].includes(cpu.a))return done(0);
    const file=find(line(view.getUint16(xy,true)));
    if(!file)return done(0);
    const at=ram[xy+6]?file.load:view.getUint16(xy+2,true);
    if(cpu.a===255&&!copy(file,at))return done(0);
    for(const [i,n] of [file.load,file.exec,file.data.length,1].entries())view.setUint32(xy+2+4*i,n,true);
    return done(1)
   }
   case 0xffce:{
    if(cpu.a===0){if(cpu.y)open.delete(cpu.y);else open.clear();return done(0)}
    const f=find(line(xy));if(!f||cpu.a!==64)return done(0);
    handle=handle%127+1;open.set(handle,{bytes:f.data,pos:0});return done(handle)
   }
   case 0xffd7:{
    const f=open.get(cpu.y);
    if(!f||f.pos>=f.bytes.length){cpu.p|=1;return done(0)}
    cpu.p&=~1;return done(f.bytes[f.pos++])
   }
   case 0xffda:{
    if(!cpu.y&&cpu.a===0)return done(disc.adfs?8:4);
    const f=open.get(cpu.y);
    if(!f||cpu.x>252)break;
    if(cpu.a===1)f.pos=view.getUint32(cpu.x,true);
    else if(cpu.a===0||cpu.a===2)view.setUint32(cpu.x,cpu.a===2?f.bytes.length:f.pos,true);
    return done(0)
   }
  }
  return step.call(cpu)
 }
 cpu.step=function(){if(this.pc>=0xffce&&!this.irq&&!this.nmi)return service();return step.call(this)};
 e.disc=disc
}
