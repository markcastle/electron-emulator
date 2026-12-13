// Accelerate data delivery while the OS still processes every byte.
function quickTape(tape,profile=0){
 // Some loaders need more time to move each block or redraw a loading screen.
 const [byteTicks,leadLimit]=[[3600,180000],[5800,460000],[8500,850000]][profile];
 for(const s of tape.seq)s.t=s.type==='bytes'?s.data.length*byteTicks:Math.min(s.t,leadLimit);
 tape.duration=tape.seq.reduce((n,s)=>n+s.t,0);
 tape.fast=true;return tape
}
// Feed a BASIC listing at the MOS line-input boundary. The unmodified
// language ROM tokenises each line into its own workspace.
function listingLines(bytes){
 const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes).replace(/[£]/g,'`').replace(/\t/g,' ');
 if(/[^\x20-\x7E\r\n]/.test(text)||/^\s*</.test(text))throw Error('Expected a UEF tape or plain BBC BASIC listing.');
 const lines=text.split(/\r\n?|\n/).map(s=>s.trim()).filter(Boolean);
 if(!lines.length||lines.length>3500||text.length>100000)throw Error('Missing or oversized BASIC listing.');
 const numbered=/^\d+/.test(lines[0]);
 if(!numbered&&!/^(?:REM|FOR|INPUT|PRINT|MODE|CLS|REPEAT|VDU|LET|DIM|DEF|ON|[a-zA-Z][\w%$]*\s*=)/i.test(lines[0]))throw Error('This does not look like BBC BASIC.');
 return lines.map((s,i)=>{
  if(numbered&&!/^\d+/.test(s))throw Error('Expected line numbers throughout the BASIC file.');
  let line=numbered?s:(i+1)*10+' '+s;
  if(parseInt(line)>32767||line.length>238)throw Error('Line '+(i+1)+' exceeds the BASIC II limits.');
  return line
 }).concat('CLS:RUN')
}
function feedLine(e){
 const cpu=e.cpu;
 if(cpu.pc!==0xfff1||cpu.a!==0||cpu.irq||cpu.nmi)return;
 const p=cpu.x+cpu.y*256,buf=e.ram[p]+256*e.ram[p+1],line=e.listing[e.cursor];
 if(!buf||buf+line.length>=32768||line.length>e.ram[p+2])throw Error('The ROM rejected line '+(e.cursor+1)+'.');
 for(let i=0;i<line.length;i++)e.ram[buf+i]=line.charCodeAt(i);
 e.ram[buf+line.length]=13;cpu.y=line.length;cpu.p&=~1;
 cpu.pc=((cpu.pop()|(cpu.pop()<<8))+1)&65535;
 if(++e.cursor===e.listing.length)e.listing=null
}
function inputFrame(e){
 const f=e.frames;
 while(e.frames===f&&!e.cpu.stop){
  if(e.listing)feedLine(e);
  e.cpu.step()
 }
 if(e.listing&&e.frames>1500)throw Error('Timed out waiting for BBC BASIC.')
}
