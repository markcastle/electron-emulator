// Standard Acorn 1200 baud tapes. Each segment advances only under motor
// control. The ROM must recognise leaders, assemble blocks and verify CRCs.
class Tape {
 constructor(bytes,name){
  const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
  if(bytes.length<12||String.fromCharCode(...bytes.slice(0,10))!=='UEF File!\0')throw Error('Choose a UEF cassette file.');
  this.name=name;this.seq=[];this.duration=0;
  const add=(type,t,data=null)=>{
   if(!Number.isFinite(t)||t<0)throw Error('Invalid UEF timing.');
   if(t>0){this.seq.push({type,t,data});this.duration+=t}
  };
  let frequency=1200;
  const tone=n=>add('tone',n*1e6/frequency);
  const data=(b,bits=10)=>add('bytes',b.length*bits*2e6/frequency,b);
  let count=0;
  for(let i=12;i<bytes.length;){
   if(bytes.length-i<6&&bytes.subarray(i).every(v=>v===0))break;
   let id=d.getUint16(i,true),n=d.getUint32(i+2,true);i+=6;
   if(i+n>bytes.length||++count>100000)throw Error('Truncated or oversized UEF.');
   let word=n>=2?d.getUint16(i,true):0;
   switch(id){
    case 0x100:data(bytes.subarray(i,i+n));break;
    case 0x104:
     if(n<3||bytes[i]!==8||bytes[i+1]!==78||![1,2].includes(bytes[i+2]))throw Error('This tape uses nonstandard serial framing.');
     data(bytes.subarray(i+3,i+n),9+bytes[i+2]);break;
    case 0x110:tone(word);break;
    case 0x111:tone(word);data([85]);tone(d.getUint16(i+2,true));break;
    case 0x112:add('gap',word*1e6/frequency);break;
    case 0x116:add('gap',d.getFloat32(i,true)*2e6);break;
    case 0x113:
     frequency=n===4?d.getFloat32(i,true):0;
     if(!(frequency>=900&&frequency<=1600))throw Error('Unsupported UEF base frequency.');
     break;
    case 0x114:{
     // Preserve the duration of recorded non-serial pulses between data blocks.
     const cycles=word+65536*bytes[i+2];
     if(n<5||cycles>8*(n-5))throw Error('Truncated UEF cycle data.');
     let ticks=0;
     for(let j=0;j<cycles;j++)ticks+=bytes[i+5+(j>>3)]&(128>>(j&7))?1:2;
     add('gap',ticks*1e6/frequency);break
    }
    case 0x117:if(word!==1200)throw Error('Only 1200 baud playback is supported.');break;
    case 0x115:break;
    default:if(id>=256&&id<512)throw Error('Unsupported UEF chunk &'+id.toString(16));
   }
   i+=n
  }
  if(!this.seq.some(s=>s.type==='bytes'))throw Error('No cassette data found.');
  this.rewind()
 }
 rewind(){this.pos=this.elapsed=this.index=this.byte=0}
 tick(e){
  const s=this.seq[this.index];if(!s)return;
  if(this.fast&&s.type==="bytes"&&(e.status&16))return;
  this.elapsed+=128;this.pos+=128;
  if(s.type==='tone'&&this.elapsed>=16667&&!this.byte){e.status|=64;this.byte=1}
  if(s.type==='bytes'&&this.elapsed>=(this.byte+1)*s.t/s.data.length-0.00001&&this.byte<s.data.length){
   e.rx=s.data[this.byte++];e.status|=16
  }
  if(this.elapsed>=s.t){this.elapsed-=s.t;this.index++;this.byte=0}
 }
}
function makeTape(program,name){
 const le=n=>[n&255,(n>>8)&255];
 function crc(bytes){
  let c=0;
  for(let b of bytes){c^=b<<8;for(let j=0;j<8;j++)c=((c<<1)^((c&32768)?0x1021:0))&65535}
  return le(c).reverse()
 }
 const out=[...new TextEncoder().encode('UEF File!\0'),10,0];
 const chunk=(id,data)=>out.push(...le(id),...le(data.length),0,0,...data);
 chunk(0x111,[...le(1200),...le(3600)]);
 for(let i=0;i<program.length;i+=256){
  let block=program.slice(i,i+256);
  if(i)chunk(0x110,le(1440));
  let h=[...new TextEncoder().encode(name),0,0,14,255,255,35,128,255,255,...le(i/256),...le(block.length),i+256>=program.length?128:0,0,0,0,0];
  chunk(0x100,[42,...h,...crc(h),...block,...crc(block)])
 }
 chunk(0x110,le(1200));return new Uint8Array(out)
}
function basicProgram(e){
 let p=0xe00;
 while(p<32766&&e.ram[p]===13){
  if(e.ram[p+1]===255&&p>0xe00)return e.ram.slice(0xe00,p+2);
  let length=e.ram[p+3];if(!(length>=4))break;p+=length
 }
 throw Error('No BASIC program found at &0E00. Enter numbered lines first.')
}

// Tape indexes are derived from the received Acorn block headers. Keep the
// leader for each program so the OS can still synchronise after a cue.
function indexTape(t){
 t.parts=[];
 for(let j=0;j<t.seq.length;j++){
  const seg=t.seq[j];
  if(seg.type!=='bytes'||seg.data[0]!==42)continue;
  const k=seg.data.indexOf(0,1),b=seg.data;
  if(k<2||k>11||b.length<=k+20||b[k+9]||b[k+10])continue;
  const label=String.fromCharCode(...b.slice(1,k)).replace(/[^ -~]/g,'').trim();
  if(!label)continue;
  let start=j;
  while(start>0&&t.seq[start-1].type!=='bytes')start--;
  t.parts.push({label,start,command:b[k+20]===13?'CHAIN""':'*RUN'})
 }
}
function cueProgram(t,part){
 t.rewind();
 t.index=part.start;
 for(let i=0;i<t.index;i++)t.pos+=t.seq[i].t
}
