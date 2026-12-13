// PRISM. A two-ROM 6502 production. This offline assembler draws the artwork,
// builds the lookup tables and emits NMOS code. No host callbacks at playback.
function prismRoms(){
 const seq=(n,f)=>Array.from({length:n},(_,i)=>f(i));
 const sin=x=>Math.sin(x*Math.PI/128),round=Math.round;
 const rom=new Uint8Array(32768),labels={},refs=[];
 let pc=0x8000;
 function data(bytes){
  const start=pc;
  for(const b of bytes)rom[pc++-0x8000]=b;
  return start
 }
 const emit=(...bytes)=>data(bytes),lo=x=>x&255,hi=x=>x>>>8;
 function mark(name){if(name in labels)throw Error(name);labels[name]=pc}
 function op(code,addr){
  if(typeof addr==='string')refs.push([pc+1,addr,false]);
  emit(code,lo(addr),hi(addr))
 }
 function branch(code,label){refs.push([pc+1,label,true]);emit(code,0)}
 const jsr=a=>op(0x20,a),jmp=a=>op(0x4c,a),sta=a=>op(0x8d,a);
 const lda=n=>emit(0xa9,n),set=(a,v)=>{lda(v);sta(a)};
 const zp=(z,v)=>emit(0xa9,v,0x85,z);
 const pointer=(z,a)=>{zp(z,lo(a));zp(z+1,hi(a))};
 const pair=(l,r=l)=>[r,l].reduce((v,c,s)=>v|(((c&1)|((c&2)<<1)|((c&4)<<2)|((c&8)<<3))<<s),0);
 function palette(cols){
  const bytes=Array(8).fill(255);
  cols.forEach((c,k)=>{
   const r=[0,6,0,6,2,4,2,4][k&7],s=(k>>1&1)+(k>>2&2);
   if(c&4)bytes[r]^=16<<s;
   if(c&2)bytes[r+(s<2?1:0)]^=s<2?16<<s:1<<s;
   if(c&1)bytes[r+1]^=1<<s
  });
  return bytes
 }
 function colours(n,f){
  const frames=seq(n,t=>palette(f(t)));
  return seq(8,k=>data(frames.map(row=>row[k])))
 }
 // A literal count or a back reference into the screen under construction.
 function pack(buf){
  const out=[],index=new Map();let literals=[];
  function flush(){if(literals.length)out.push(literals.length,...literals);literals=[]}
  const key=i=>(buf[i]<<16)|(buf[i+1]<<8)|buf[i+2];
  for(let i=0;i<buf.length;){
   let len=0,at=0;
   const list=index.get(key(i))||[],max=Math.min(130,buf.length-i);
   for(let j=list.length-1;j>=Math.max(0,list.length-180)&&len<max;j--){
    let n=0;while(n<max&&buf[list[j]+n]===buf[i+n])n++;
    if(n>len){len=n;at=0x3000+list[j]}
   }
   if(len>=4){flush();out.push(128+len-3,lo(at),hi(at))}
   else{literals.push(buf[i]);if(literals.length===127)flush();len=1}
   for(let n=0;n<len;n++,i++){
    const k=key(i);if(!index.has(k))index.set(k,[]);
    index.get(k).push(i)
   }
  }
  flush();return data([...out,0])
 }
 let seed=1977;
 const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 const page=new Uint8Array(20480);
 function pixel(x,y,c){
  x=round(x);y=round(y);
  if(x<0||x>=160||y<0||y>255)return;
  const j=(y>>3)*640+(y&7)+(x>>1)*8;
  page[j]=(page[j]&(x&1?170:85))|pair(x&1?0:c,x&1?c:0)
 }
 function span(x,u,y,c){for(let i=round(x);i<=round(u);i++)pixel(i,y,c)}
 function stars(n,h){
  for(let j=0;j<n;j++){
   let x=random()*160,y=random()*h,c=9+j%6;
   if(j%13===0){
    span(x-1,x+1,y,c);for(let k=-2;k<=2;k++)pixel(x,y+k,c);
    c=7
   }
   pixel(x,y,c)
  }
 }
 // Custom five-column capitals, MSB at the top.
 const alphabet=['3f4848483f','7f49494936','3e41414122','7f4141221c','7f49494941','7f48484840',
 '3e4149492e','7f0808087f','41417f4141','020141417e','7f08142241','7f01010101','7f2010207f',
 '7f2010087f','3e4141413e','7f48484830','3e4145221d','7f484c4a31','3149494946','40407f4040',
 '7e0101017e','7c0201027c','7f0204027f','6314081463','60100f1060','4345495161'];
 function columns(str){
  return Array.from(str).flatMap(ch=>[...(alphabet[ch.charCodeAt(0)-65]||'0000000000').match(/../g).map(x=>parseInt(x,16)),0])
 }
 function print(str,y,c,space=1){
  let x=80-((str.length*(5+space)-space)>>1);
  for(const letter of str){
   for(const col of columns(letter).slice(0,5)){
    for(let i=0;i<14;i++)if(col&(64>>(i>>1)))pixel(x,y+i,c);
    x++
   }
   x+=space
  }
 }
 // I. Painted gas giant, gold rings and a bevel-cut chrome wordmark.
 stars(145,177);
 for(let y=-65;y<=65;y++){
  const w=Math.sqrt(65*65-y*y)*.47;
  const z=round(y+4*Math.sin(y*.072));
  const c=z<-54?7:z<-43?6:z<-38?4:z<-22?6:z<-18?7:z<1?4:z<8?6:5;
  span(80-w,80+w,80+y,c);
  span(80+w*.48,80+w*.73,80+y,c===7?6:4);
  span(80+w*.73,80+w-1,80+y,0);
  pixel(80+w,80+y,5)
 }
 for(let ring=0;ring<2;ring++)for(let j=0;j<1600;j++){
  const t=j*Math.PI/800,x=Math.cos(t),y=Math.sin(t);
  for(let r=50;r<68;r++){
   if(r===54||r===55||r===65)continue;
   const a=x*r,b=y*r*.26-a*.64;
   if(y<0&&a*a*4.5+b*b<65*65)continue;
   if((y>0)!==!!ring)continue;
   pixel(80+a,80+b,r<53||r===57||r===66?7:r<60?3:r<64?1:5)
  }
 }
 for(let y=171;y<=223;y++){
  const w=(y-171)*.47;
  for(let k=0;k<4;k++){
   let x=80+(random()-.5)*(70+w*3);
   span(x,x+random()*7,y,9+(y+2*k)%6)
  }
  if(y%4===0)span(0,159,y,4)
 }
 for(const side of [0,1]){
  for(let x=0;x<75;x++){
   let top=round(129+x*.54+8*Math.sin(x*.31+side)+random()*6);
   for(let y=top;y<186-x*.17;y++)pixel(side?159-x:x,y,y===top?5:y<top+6?4:0)
  }
 }
 const logo=["11110011111001100111101100011","11011011001101101100001110111","11011011001101101100001111111","11110011111001100111001101011","11000011110001100001101100011","11000011011001100001101100011","11000011001101101111001100011"];
 const mask=new Set();
 for(let y=0;y<56;y++)for(let x=0;x<145;x++)
  if(logo[y>>3][Math.floor(x/5)]==='1')mask.add((y+104)*160+x+14-(y>>2));
 for(const p of mask)for(let k=0;k<=10;k++)
  for(let j=-2;j<=2;j++)pixel(p%160+j-(k>>1),Math.floor(p/160)+k-2,0);
 for(let k=7;k>=0;k--)for(const p of mask){
  const x=p%160,y=Math.floor(p/160),r=y-104;
  let c=r<5?7:r<13?6:r<20?4:r<23?6:r<26?7:r<28?0:r<32?3:r<38?1:r<47?5:r<51?4:6;
  if(!mask.has(p-160)||!mask.has(p-1))c=7;
  else if(!mask.has(p+160)||!mask.has(p+1))c=4;
  else if((x+(r>>1))%39<3)c=15;
  pixel(x-(k>>1),y+k,k?k===7?5:4:c)
 }
 print('ACORN ELECTRON',231,7,4);
 const title=pack(page);
 const intro=colours(16,t=>[0,1,2,3,4,5,6,7,0,...seq(6,k=>[4,6,7,6,4,0][(k+t)%6]),t<4?7:6]);
 // II and IV. A quadrant is stored once, at half vertical resolution.
 // The Electron expands it into four mirrored quadrants in screen order.
 function quadrant(fn){
  return data(seq(2560,i=>{
   let x=(i%40)*2,y=Math.floor(i/40);
   return pair(...[x,x+1].map(u=>fn((79.5-u)/80,(63.5-y)/48)&15))
  }))
 }
 const tunnel=quadrant((x,y)=>{
  const angle=Math.atan2(y,x),d=Math.hypot(x,y);
  const z=15/Math.max(d,.093),a=angle*16/Math.PI+.09*z;
  if(d<.099)return 0;
  if(d<.23&&((round(x*80)^round(y*48))&1))return 0;
  return 1+((Math.floor(z+2*Math.sin(2*a))+(Math.floor(a)&1)*7)%15)
 });
 const plasma=quadrant((x,y)=>round(5*Math.cos(6*x)+6*Math.cos(7*y)+
  6*Math.cos(Math.hypot(x,y)*12)+2*Math.cos(16*x)*Math.cos(10*y)));
 const swap=data(seq(256,i=>(i&85)*2+((i&170)>>1)));
 const flow=colours(30,t=>[0,...seq(15,i=>[0,0,4,4,6,6,7,7,6,4,5,5,1,1,0][(i+30-t)%15])]);
 const heat=colours(16,t=>seq(16,i=>[0,4,4,6,6,7,6,4,4,5,5,1,3,1,5,4][(i+t)&15]));
 // V. Midnight run. Windows, road markings and reflections share six inks.
 page.fill(0);stars(120,116);
 for(let y=0;y<97;y++){
  const w=Math.sqrt(48*48-(y-48)**2)*.49;
  if(y<34||(y%9)>Math.floor((y-33)/12))span(80-w,80+w,18+y,y<13?7:y<39?3:y<64?1:5)
 }
 for(let side=0;side<2;side++){
  for(let x=0;x<76;){
   const w=3+Math.floor(random()*8),top=round(112-(1-x/76)*(45+random()*65));
   for(let y=top;y<119;y++)for(let j=0;j<w;j++){
    let c=0;
    if(y===top||j===w-1)c=side?5:6;
    else if(j===w-2)c=4;
    else if(j%2&&y%5<2&&random()<.48)c=random()>.4?4:9+Math.floor(random()*6);
    pixel(side?159-x-j:x+j,y,c)
   }
   x+=w+1
  }
 }
 for(let y=0;y<137;y++){
  const w=11+y*1.03,z=Math.floor(1780/(y+14)),q=9+z%6;
  span(0,159,119+y,0);
  if(y<2)span(0,159,119+y,6);
  for(const s of [-1,1]){
   const x=80+s*w;
   for(let k=0;k<w*.14;k++)pixel(x+s*k,119+y,q);
   for(let k=-2;k<1;k++)pixel(x+s*k,119+y,5);
   pixel(x-4*s,119+y,4);
   for(let k=0;k<1+w*.045;k++)pixel(80+s*(w*.45+k),119+y,q);
   for(let i=1;i<=7;i++)pixel(x+s*i*w*.24,119+y,4)
  }
  if(z%3===0){
   span(0,80-w*1.15,119+y,4);span(80+w*1.15,159,119+y,4)
  }
 }
 // Hand-shaped rear elevation and louvred glass.
 for(let y=0;y<64;y++){
  let w=round(y<5?17+y:y<28?21+(y-5)*.45:y<36?32+(y-28)*.52:y<48?36:36-(y-48)*.33);
  for(let x=-w;x<=w;x++){
   let a=Math.abs(x),c=0;
   if(y<2)c=7;
   else if(y<7)c=5;
   else if(y<29)c=a>w-4?1:y%5===0?4:0;
   else if(y<35)c=y===29?7:1;
   else if(y<38)c=5;
   else if(y<50)c=a>13&&a<33&&a%5!==0?y<41?3:1:0;
   else if(y<55)c=y===50?5:1;
   else if(a>26)c=0;
   else if(y===57)c=4;
   if(y>41&&y<48&&a<=6)c=a===6||y===42?7:3;
   if(a===w&&y<52)c=6;
   pixel(80+x,y+152,c)
  }
 }
 for(let s of [-1,1])for(let k=0;k<6;k++)span(80+s*32-4,80+s*32+4,171+k,k===0?7:1);
 for(let y=218;y<255;y+=2)for(let s of [-1,1]){
  let x=80+s*(21+random()*9+(y-218)*.3);
  span(x-3,x+3,y,9+(y>>2)%6)
 }
 const road=pack(page);
 const drive=colours(6,t=>[0,1,2,3,4,5,6,7,0,...seq(6,i=>[7,6,4,0,0,0][(i+t)%6]),0]);
 const rows=seq(256,y=>0x3000+(y>>3)*640+(y&7));
 // VI. Project two corners of a cube. Quarter turns give the other six.
 // Only coordinates are stored, all twelve edges are walked on the CPU.
 const paths=[-1,1].map(side=>{
  const points=seq(128,i=>{
   const a=i*Math.PI/64,b=.73*sin(i*8)+.12;
   const x=Math.SQRT2*Math.cos(a),z=Math.SQRT2*Math.sin(a);
   const y=side*Math.cos(b)-z*Math.sin(b),depth=side*Math.sin(b)+z*Math.cos(b);
   const k=18.4/(1+depth*.145);
   return [round(39.5+x*k),round(63+y*k*1.45)]
  });
  if(points.some(([x,y])=>x<0||x>=80||y<0||y>=128))throw Error('Cube clipping');
  return [data(points.map(p=>p[0])),data(points.map(p=>p[1]))]
 });
 const edges=seq(12,i=>[i%8,i<8?(i&4)|((i+1)&3):i-4]);
 const from=data(edges.map(e=>e[0])),to=data(edges.map(e=>e[1]));
 const colL=data(seq(80,x=>lo(x*8))),colH=data(seq(80,x=>hi(x*8)));
 const vecL=data(seq(128,y=>lo(rows[y*2]))),vecH=data(seq(128,y=>hi(rows[y*2])));
 const pens=data([1,2,4,8].map(x=>pair(x)));
 const neon=colours(4,i=>seq(16,k=>{
  for(let j=0;j<4;j++)if(k&(1<<((i-j)&3)))return [7,6,5,4][j];
  return 0
 }));
 // VII. Longitude is the animation phase. A second set of inks makes
 // adjacent latitude bands rotate together, with opposite check colours.
 page.fill(0);
 for(let y=0;y<185;y++)for(let x=0;x<160;x++){
  let u=(x-79.5)/43,v=(y-92)/91,z=1-u*u-v*v;
  if(z<0)continue;
  z=Math.sqrt(z);
  let a=u*.93+v*.367,b=v*.93-u*.367;
  let angle=Math.atan2(a,z)*5/Math.PI;
  let lat=Math.asin(b)*6/Math.PI;
  let c=1+((Math.floor(angle*6)+6*(Math.floor(lat)&1)+60)%12);
  if(z<.24)c=13;
  if((u+.36)**2+(v+.49)**2<.011)c=14;
  pixel(x,y,c)
 }
 for(let y=185;y<205;y++){
  const w=41*Math.sqrt(1-((195-y)/10)**2);
  if(y%2)span(80-w,80+w,y,13)
 }
 const globe=pack(page);
 const check=colours(12,t=>[0,...seq(12,i=>[6,7,7,7,7,6,4,5,5,5,5,4][(i+t)%12]),4,7,7]);
 const bars=colours(32,i=>[[0,0,0,0,4,4,6,7,6,4,0,0,0,0,0,0,0,0,0,0,4,5,1,3,7,3,1,5,4,0,0,0][i],1,2,3,4,5,6,7,0,0,0,0,0,0,0,7]);
 // One ULA voice. Eight 50 Hz ticks per step, interleaving bass, lead,
 // short percussive pitch drops and broken chords. No sampled audio.
 const score=data(seq(1536,i=>{
  const bar=i>>7,beat=i>>3&15,t=i&7;
  const root=[50,46,53,48,50,45,46,48,43,46,50,48][bar];
  const major=[46,48,53].includes(root);
  const arp=[0,major?4:3,7,12];
  const lead=[12,15,19,22,19,15,14,12,10,12,15,14,10,7,10,12];
  let n=root+12+arp[(beat+t)%4];
  if(beat%4===0&&t<3)n=root+[12,2,-6][t];
  else if(beat%4===0||beat%4===3&&t<4)n=root;
  else if(beat%4===2&&t<3)n=beat%8===6?[85,67,59][t]:root+7;
  else if(beat&1&&t<6)n=50+lead[(beat+(bar%4)*3+(bar>=8?4:0))%16]+(bar>=4&&bar<8?12:0);
  else n=root+12+arp[(beat+(t>>1))%4];
  if(t===7&&(beat%4===0||bar<4&&beat&1))return 0;
  if(n<47)n+=12; // keep the bass within the eight-bit divider range
  return Math.min(255,round(31250/(440*2**((n-69)/12)))-1)
 }));
 const wave=data(seq(256,i=>round(127+126*sin(i))));
 const twist=data(seq(256,i=>round(62+55*sin(i))));
 const sway=data(seq(256,i=>round(18+18*sin(i))));
 const ripple=data(seq(256,i=>round(6*sin(i*2)+3*sin(i*4))));
 const tunnelTime=data(seq(256,i=>Math.floor(i*30/128)%30));
 const spin=data(seq(256,i=>Math.floor(i*48/256)%12));
 const wheels=data(seq(256,i=>Math.floor(i*72/256)%6));

 const rowL=data(rows.map(lo)),rowH=data(rows.map(hi));
 const dotInk=data(seq(256,i=>pair([4,6,7,6,4,5,1,3,7,3,1,5][Math.floor(i/12)%12])));
 // The sine writer expands four vertical alignments per glyph column
 // into 24 pages of RAM, so every blit has straight-line addressing.
 const message=columns('  PRISM   PURE MACHINE CODE   LONG LIVE THE ELK   ');
 const glyphs=[...new Set(message)];
 if(glyphs.length>64)throw Error('Font table overflow');
 const font=data(glyphs);
 const text=data(message.concat(message.slice(0,80)).map(v=>glyphs.indexOf(v)*4));
 const bob=data(seq(256,i=>round(1.5+1.49*sin(i*4))));
 const dotPal=data(palette(seq(16,i=>i%8)));
 
 // Zero-page state. Only the interrupt owns music, elapsed time and keys.
 const tick=0,beatPage=1,scene=2,advance=3,held=4,loading=5,elapsed=6,phase=7,
   src=8,dst=10,copy=12,len=14,v=15,w=16,scroll=18,idx=20,mode=21,
   rot=22,angle=23,tmp=24,tail=25;
 pc=Math.max(0xc000,pc);
 const reset=pc;
 emit(0x78,0xd8,0xa2,255,0x9a); // SEI CLD LDX #255 TXS
 set(0xfe05,26);set(0xfe03,24);set(0xfe02,0);
 lda(0);emit(0xa2,31);mark('zero');emit(0x95,0,0xca);branch(0x10,'zero');
 zp(beatPage,hi(score));zp(scene,6);zp(mode,40);
 set(0xfe00,4);emit(0x58);jmp('next');
 const irq=pc;
 emit(0x48,0x8a,0x48,0x98,0x48); // save A X Y
 set(0xfe05,24); // acknowledge display end, page the keyboard
 op(0xad,0xbffe);emit(0x29,8,0xaa,0x45,held,0x86,held);
 branch(0xf0,'noKey');emit(0x8a);branch(0xf0,'noKey');zp(advance,1);
 mark('noKey');set(0xfe05,10);
 emit(0xe6,tick);branch(0xd0,'note');
 emit(0xe6,beatPage,0xa5,beatPage,0xc9,hi(score)+6);branch(0x90,'note');zp(beatPage,hi(score));
 mark('note');zp(26,lo(score));emit(0xa5,beatPage,0x85,27,0xa4,tick,0xb1,26);
 branch(0xf0,'quiet');sta(0xfe06);lda(2);
 mark('quiet');emit(0x05,mode);sta(0xfe07);
 emit(0xe6,elapsed);branch(0xd0,'exitIRQ');emit(0xe6,phase,0xa5,phase,0xc9,2);branch(0x90,'exitIRQ');
 zp(advance,1);
 mark('exitIRQ');emit(0x68,0xa8,0x68,0xaa,0x68,0x40);
 mark('next');
 zp(loading,1);zp(advance,0);zp(mode,40);set(0xfe07,40);
 lda(255);emit(0xa2,7);mark('black');op(0x9d,0xfe08);emit(0xca);branch(0x10,'black');
 emit(0xe6,scene,0xa5,scene,0xc9,7);branch(0x90,'select');zp(scene,0);
 mark('select');emit(0xa5,scene);
 // Initialise the next screen during a low-bandwidth mode.
 function choose(i,name){emit(0xc9,i,0xd0,3);jmp(name)}
 for(let i=0;i<7;i++)choose(i,'init'+i);
 for(const [i,a] of [[0,title],[4,road],[6,globe]]){
  mark('init'+i);pointer(src,a);pointer(dst,0x3000);jsr('unpack');
  if(i===6){jsr('makeFont');pointer(scroll,text)}
  jmp('ready')
 }
 for(const [i,a] of [[1,tunnel],[3,plasma]]){
  mark('init'+i);pointer(src,a);jsr('mirror');jmp('ready')
 }
 mark('init5');mark('init2');lda(0);emit(0xaa);
 mark('wipe');for(let p=0x30;p<128;p++)op(0x9d,p*256);
 for(let p=4;p<12;p++)op(0x9d,p*256);
 emit(0xe8,0xf0,3);jmp('wipe');
 zp(rot,0);zp(angle,0);zp(tail,0);
 mark('ready');zp(mode,16);set(0xfe07,16);zp(elapsed,0);zp(phase,0);zp(loading,0);
 mark('wait');emit(0xa5,tick);mark('sync');emit(0xc5,tick);branch(0xf0,'sync');
 emit(0xa5,advance,0xf0,3);jmp('next');
 emit(0xa5,scene);for(let i=0;i<7;i++)choose(i,'part'+i);
 function loadPal(p){p.forEach((addr,k)=>{op(0xbd,addr);sta(0xfe08+k)})}
 mark('part0');emit(0xa5,elapsed,0x4a,0x4a,0x29,15,0xaa);loadPal(intro);jsr('sky');jmp('wait');
 mark('part1');emit(0xa6,elapsed);op(0xbc,tunnelTime);emit(0x98,0xaa);loadPal(flow);jmp('wait');
 mark('part2');emit(0xa2,7);mark('ink');op(0xbd,dotPal);op(0x9d,0xfe08);emit(0xca);branch(0x10,'ink');
 jsr('dots');jmp('wait');
 mark('part3');jsr('raster');jmp('wait');
 mark('part4');emit(0xa6,elapsed);op(0xbc,wheels);emit(0x98,0xaa);loadPal(drive);jmp('wait');
 mark('part5');jsr('cube');jmp('wait');
 mark('part6');emit(0xa6,elapsed);op(0xbc,spin);emit(0x98,0xaa);loadPal(check);jsr('write');jmp('wait');
 // Literal runs and overlapping screen copies.
 function add(z){emit(0x18,0x65,z,0x85,z,0x90,2,0xe6,z+1)}
 mark('unpack');emit(0xa0,0,0xb1,src);branch(0xf0,'endPic');branch(0x30,'match');
 emit(0x85,len);lda(1);add(src);
 mark('literal');emit(0xb1,src,0x91,dst,0xc8,0xc4,len);branch(0xd0,'literal');
 emit(0x98);add(src);jmp('moved');
 mark('match');emit(0x29,127,0x18,0x69,3,0x85,len,0xc8,0xb1,src,0x85,copy,0xc8,0xb1,src,0x85,copy+1);
 lda(3);add(src);emit(0xa0,0);
 mark('again');emit(0xb1,copy,0x91,dst,0xc8,0xc4,len);branch(0xd0,'again');
 mark('moved');emit(0x98);add(dst);jmp('unpack');
 mark('endPic');emit(0x60);
 // Duplicate each source line and reverse both pixel order and byte order.
 mark('mirror');zp(idx,0);
 for(let k=0;k<4;k++){
  const x=k&1?632:0;
  const base=seq(64,i=>rows[k<2?i*2:254-i*2]+x);
  // Resolve these pointers after emitting the loop.
  labels['addr'+k]=base
 }
 mark('band');emit(0xa6,idx);
 for(let k=0;k<4;k++){
  op(0xbd,'low'+k);emit(0x85,32+2*k);
  op(0xbd,'high'+k);emit(0x85,33+2*k)
 }
 emit(0xa2,0);
 mark('cell');emit(0x8a,0xa8,0xb1,src,0xa0,0);
 function twin(p,q){emit(0x91,p,0x91,q,0xc8,0x91,p,0x91,q)}
 twin(32,36);emit(0xa8);op(0xb9,swap);emit(0xa0,0);twin(34,38);
 for(let k=0;k<4;k++){
  const p=32+k*2;
  emit(0xa5,p);
  if(k&1)emit(0x38,0xe9,8,0x85,p,0xb0,2,0xc6,p+1);
  else emit(0x18,0x69,8,0x85,p,0x90,2,0xe6,p+1)
 }
 emit(0xe8,0xe0,40);branch(0xd0,'cell');lda(40);add(src);
 emit(0xe6,idx,0xa5,idx,0xc9,64,0xf0,3);jmp('band');emit(0x60);
 for(let k=0;k<4;k++){
  mark('low'+k);data(labels['addr'+k].map(lo));
  mark('high'+k);data(labels['addr'+k].map(hi))
 }
 // Two interlaced strands. The sum of two rotating vectors is evaluated
 // for each point. Four banks of old screen addresses leave light trails.
 mark('dots');
 emit(0xe6,rot,0xe6,rot,0xe6,rot,0xc6,angle,0xc6,angle);
 emit(0xa5,rot,0x85,v,0xa5,angle,0x85,w);
 emit(0xa5,tail,0x0a,0x69,4,0x85,src+1,0x69,1,0x85,copy+1);zp(src,0);zp(copy,0);
 emit(0x18,0xa5,tail,0x69,1,0x29,3,0x85,tail,0xa2,0);
 mark('particle');
 emit(0x8a,0xa8,0xb1,src,0x85,dst,0xb1,copy,0x85,dst+1);branch(0xf0,'newPoint');
 emit(0xa0,0,0xa9,0,0x91,dst,0xc8,0x91,dst);
 mark('newPoint');
 emit(0xa4,v);op(0xb9,twist);emit(0x18,0xa4,w);op(0x79,sway);emit(0x4a,0x85,tmp);
 emit(0x4a,0x4a,0x4a,0x4a,0x4a,0x85,dst+1);
 emit(0xa5,w,0x18,0x69,64,0xa8);op(0xb9,wave);emit(0x29,254,0xa8);
 emit(0xa5,tmp,0x0a,0x0a,0x0a,0x18);op(0x79,rowL);emit(0x85,dst,0xa5,dst+1);op(0x79,rowH);emit(0x85,dst+1);
 emit(0x8a,0xa8,0xa5,dst,0x91,src,0xa5,dst+1,0x91,copy);
 op(0xbd,dotInk);emit(0xa0,0,0x91,dst,0xc8,0x91,dst);
 for(const [z,d] of [[v,9],[w,4]])emit(0x18,0xa5,z,0x69,d,0x85,z);
 emit(0xe8,0xe0,128,0xf0,3);jmp('particle');emit(0x60);
 // Build 24 scan lines of indexed columns. One X index combines the
 // five-column typeface with its two-line vertical displacement.
 mark('makeFont');emit(0xa2,0);
 mark('character');emit(0x8a,0x4a,0x4a,0xa8);op(0xb9,font);emit(0x85,v);
 emit(0x8a,0x29,3,0x0a,0x18,0x69,8,0x85,dst+1);zp(dst,0);
 emit(0x8a,0xa8,0xa9,0);
 for(let j=0;j<24;j++)op(0x9d,0x800+256*j);
 emit(0x06,v);
 for(let j=0;j<7;j++){
  emit(0x06,v,0xa9,0,0x90,2,0xa9,pair([7,7,6,6,5,5,1][j]),0x91,dst,0xe6,dst+1,0x91,dst,0xe6,dst+1)
 }
 emit(0xe8,0xe0,glyphs.length*4,0xf0,3);jmp('character');emit(0x60);
 mark('write');
 emit(0xa5,elapsed,0x0a,0x85,w);zp(idx,0);
 for(let block=0;block<3;block++){
  emit(0xa0,0);
  mark('scroll'+block);
  emit(0x84,tmp,0xa4,idx,0xb1,scroll,0x18,0xa4,w);op(0x79,bob);emit(0xaa,0xa4,tmp);
  for(let j=0;j<24;j++){
   op(0xbd,0x800+256*j);op(0x99,rows[216+j]+block*256)
  }
  emit(0xe6,idx,0xe6,w,0x98,0x18,0x69,8,0xa8);
  if(block===2)emit(0xc0,128);
  emit(0xf0,3);jmp('scroll'+block)
 }
 lda(1);add(scroll);
 emit(0xa5,scroll,0xc9,lo(text+message.length));branch(0xd0,'moreText');
 emit(0xa5,scroll+1,0xc9,hi(text+message.length));branch(0xd0,'moreText');
 pointer(scroll,text);mark('moreText');emit(0x60);
 // Raster kernels. A RAM read during the ULA fetch window stalls the
 // processor until horizontal blanking. ROM instructions and table reads
 // then run at full speed. Set a new phase every other scan line.
 for(const sky of [true,false]){
  const name=sky?'sky':'raster';
  mark(name);
  emit(0xa5,elapsed,0x4a,0x4a,0x85,v,0x85,w);
  emit(0xa2,5);mark(name+'delay');emit(0xa0,0);mark(name+'pause');
  emit(0x88);branch(0xd0,name+'pause');emit(0xca);branch(0xd0,name+'delay');
  emit(0xa2,93);mark(name+'pad');emit(0xca);branch(0xd0,name+'pad');
  emit(0xa0,0);mark(name+'line');
  emit(0xa5,w,0x18,0x65,v,0xaa);op(0xbd,ripple);
  emit(0x18,0x65,v,0x29,sky?31:15,0xaa);
  // Align the first palette write with the start of the next scan.
  for(let j=0;j<14;j++)emit(0xea);
  if(sky){
   for(let k=0;k<2;k++){
    op(0xbd,bars[k]);emit(0x09,k?0xee:0xef);sta(0xfe08+k)
   }
   for(let j=0;j<28;j++)emit(0xea)
  }else loadPal(heat);
  for(let j=0;j<18;j++)emit(0xea);
  emit(0xe6,v,0xc8,0xc0,sky?48:128,0xf0,3);jmp(name+'line');
  if(sky){
   emit(0xa5,elapsed,0x4a,0x4a,0x29,15,0xaa);loadPal(intro.slice(0,2))
  }
  emit(0x60)
 }
  // Draw and erase one bitplane at a time, keeping three earlier
 // orientations in the other planes. The ULA assigns the trail colours.
 mark('cube');
 emit(0xa5,rot,0x29,3,0xaa);
 op(0xbd,pens);emit(0x85,28,0x49,255,0x85,29);
 emit(0xa5,tail,0xc9,4);branch(0x90,'firstCubes');
 zp(30,0);emit(0xa5,rot,0x38,0xe9,4);jsr('wire');jmp('front');
 mark('firstCubes');emit(0xe6,tail);
 mark('front');emit(0xa5,28,0x85,30,0xa5,rot);jsr('wire');
 emit(0xa5,rot,0x29,3,0xaa);loadPal(neon);
 emit(0xe6,rot,0x60);
 mark('wire');emit(0x29,127,0xaa);
 const vx=48,vy=56,edge=64,dx=65,dy=66,sx=67,sy=68,error=69;
 for(let i=0;i<4;i++){
  for(let j=0;j<2;j++){
   op(0xbd,paths[j][0]);emit(0x85,vx+i+j*4);
   op(0xbd,paths[j][1]);emit(0x85,vy+i+j*4)
  }
  emit(0x8a,0x18,0x69,32,0x29,127,0xaa)
 }
 zp(edge,11);
 mark('edge');emit(0xa6,edge);op(0xbc,to);op(0xbd,from);emit(0xaa);
 for(const [pos,step,dist] of [[vx,sx,dx],[vy,sy,dy]]){
  zp(step,1);op(0xb9,pos);emit(0x38,0xf5,pos,0xb0,8,0xc6,step,0xc6,step,0x49,255,0x69,1,0x85,dist)
 }
 emit(0xb4,vy,0xb5,vx,0xaa,0xa5,dx,0xc5,dy,0x90,3);jmp('wide');jmp('tall');
 for(const wide of [true,false]){
  const name=wide?'wide':'tall',long=wide?dx:dy,short=wide?dy:dx;
  mark(name);emit(0xa5,long);branch(0xf0,name+'End');
  emit(0x85,len,0x4a,0x85,error);
  mark(name+'Loop');
  op(0xbd,colL);emit(0x18);op(0x79,vecL);emit(0x85,dst);
  op(0xbd,colH);op(0x79,vecH);emit(0x85,dst+1);
  emit(0x84,tmp,0xa0,0,0xb1,dst,0x25,29,0x05,30,0x91,dst,0xc8,0x91,dst,0xa4,tmp);
  const stepX=()=>emit(0x8a,0x18,0x65,sx,0xaa);
  const stepY=()=>emit(0x98,0x18,0x65,sy,0xa8);
  (wide?stepX:stepY)();
  emit(0xa5,error,0x38,0xe5,short);branch(0xb0,name+'Save');
  emit(0x65,long,0x85,error);(wide?stepY:stepX)();jmp(name+'Step');
  mark(name+'Save');emit(0x85,error);
  mark(name+'Step');emit(0xc6,len);branch(0xd0,name+'Loop');
  mark(name+'End');jmp('another')
 }
 mark('another');emit(0xc6,edge,0x30,3);jmp('edge');emit(0x60);
 if(pc>0xfc00)throw Error('PRISM overflow by '+(pc-0xfc00));
 for(const [addr,name,rel] of refs){
  const target=labels[name],delta=target-addr-1;
  if(target===undefined||rel&&(delta< -128||delta>127))throw Error('Bad reference '+name+' '+delta);
  rom[addr-0x8000]=rel?delta:lo(target);
  if(!rel)rom[addr-0x7fff]=hi(target)
 }
 rom.set([lo(reset),hi(reset),lo(reset),hi(reset),lo(irq),hi(irq)],32762);
 return {os:rom.slice(16384),basic:rom.slice(0,16384)}
}
