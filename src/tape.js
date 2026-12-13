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
  const tone=n=>add('tone',n*2e6/2400);
  const data=b=>add('bytes',b.length*2e7/1200,b);
  let count=0;
  for(let i=12;i<bytes.length;){
   if(bytes.length-i<6&&bytes.subarray(i).every(v=>v===0))break;
   let id=d.getUint16(i,true),n=d.getUint32(i+2,true);i+=6;
   if(i+n>bytes.length||++count>100000)throw Error('Truncated or oversized UEF.');
   let word=n>=2?d.getUint16(i,true):0;
   switch(id){
    case 0x100:data(bytes.subarray(i,i+n));break;
    case 0x104:
     if(n<3||bytes[i]!==8||bytes[i+1]!==78||bytes[i+2]!==1)throw Error('This tape uses nonstandard serial framing.');
     data(bytes.subarray(i+3,i+n));break;
    case 0x110:tone(word);break;
    case 0x111:tone(word);data([85]);tone(d.getUint16(i+2,true));break;
    case 0x112:add('gap',word*2e6/2400);break;
    case 0x116:add('gap',d.getFloat32(i,true)*2e6);break;
    case 0x113:if(d.getFloat32(i,true)!==1200)throw Error('Requires a 1200 Hz base frequency.');break;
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
