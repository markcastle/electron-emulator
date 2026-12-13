// Original power-on cartridge. Build a MODE 2 bitmap in ROM. Only 6502
// instructions transfer the picture to RAM, scan SPACE and play the tones.
function demoRoms(){
 const screen=new Uint8Array(20480);
 function dot(x,y,c){
  x=Math.floor(x);y=Math.floor(y);if(x<0||x>159||y<0||y>255)return;
  const i=(y>>3)*640+(x>>1)*8+(y&7),s=1-(x&1);
  screen[i]=(screen[i]&~(85<<s))|(((c&1)|((c&2)<<1)|((c&4)<<2))<<s)
 }
 function line(x,y,u,v,c){
  const n=Math.max(1,Math.abs(x-u),Math.abs(y-v));
  for(let i=0;i<=n;i++)dot(x+(u-x)*i/n,y+(v-y)*i/n,c)
 }
 const font={
  A:[14,17,17,31,17,17,17],C:[15,16,16,16,16,16,15],O:[14,17,17,17,17,17,14],
  R:[30,17,17,30,20,18,17],N:[17,25,25,21,19,19,17],E:[31,16,16,30,16,16,31],
  L:[16,16,16,16,16,16,31],T:[31,4,4,4,4,4,4],P:[30,17,17,30,16,16,16],
  S:[15,16,16,14,1,1,30],U:[17,17,17,17,17,17,14],I:[31,4,4,4,4,4,31]
 };
 function letters(str,y,sx,sy,gap,col,lean=0,offset=0){
  let x=(160-str.length*(5*sx+gap)+gap)/2+offset;
  for(let letter of str){
   if(font[letter])for(let r=0;r<7*sy;r++)for(let b=0;b<5*sx;b++){
    if(font[letter][Math.floor(r/sy)]&(16>>Math.floor(b/sx)))
     dot(x+b+lean-Math.floor(r*lean*2/(7*sy)),y+r,typeof col==='function'?col(r):col)
   }
   x+=5*sx+gap
  }
 }
 let seed=992;
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(let i=0;i<156;i++){let x=rand()*160,y=rand()*154;
  dot(x,y,i%3?4:7);if(i%14===0){line(x-1,y,x+1,y,6);line(x,y-2,x,y+2,6);dot(x,y,7)}
 }
 letters('ACORN',16,1,2,4,7);
 for(let j=0;j<3;j++)for(let i=0;i<2;i++)line(15,18+j*4+i,48,18+j*4+i,[6,4,5][j]),line(111,18+j*4+i,144,18+j*4+i,[6,4,5][j]);
 for(let j=6;j>=1;j--)letters('ELECTRON',40+j,3,5,3,4,3,-Math.floor(j/2));
 letters('ELECTRON',40,3,5,3,r=>r<17?7:r===17?4:6,3);
 for(let y=-46;y<=32;y++){
  let w=Math.round(29*Math.sqrt(1-y*y/(46*46)));
  if(y<-12||((y+12)%7)>Math.floor((y+12)/11))
   line(80-w,141+y,80+w,141+y,y<-13?3:y<6?1:5)
 }
 for(let side=0;side<2;side++){
  let last=126;
  for(let x=0;x<=80;x++){
   let top=Math.round(113+x*.66+7*Math.sin(x*.29+side)+5*Math.sin(x*.53+side*2)+rand()*4);
   let px=side?159-x:x;
   line(px,top,px,173,0);line(px,last,px,top,side?5:6);
   for(let i=top+1;i<173;i++)if(rand()<(1-(i-top)/30)*.7)dot(px,i,4);
   if(last-top>2)line(px,top,px+(side?5:-5),top+12,side?5:6);
   last=top
  }
 }
 line(0,173,159,173,6);
 for(let i=-9;i<=9;i++)line(80+i*7,174,80+i*39,255,4);
 for(let y of [175,178,183,191,204,224,254])line(0,y,159,y,4);
 for(let i=0;i<40;i++){
  let y=175+rand()*25,x=80+(rand()-.5)*(y-140);line(x,y,x+rand()*6,y,i%3?5:1)
 }
 for(let i=0;i<26;i++)line(29,210+i,130,210+i,0);
 letters('SPACE  COLOUR',216,1,2,2,7);
 line(74,222,80,222,6);line(78,219,80,222,6);line(78,225,80,222,6);
 const os=new Uint8Array(16384),basic=screen.slice(0,16384);
 os.set(screen.slice(16384),0x1000);
 const code=[],emit=(...a)=>code.push(...a),set=(r,v)=>emit(0xa9,v,0x8d,r,254);
 emit(0x78,0xd8,0xa2,255,0x9a);set(5,10);set(7,0x10);set(3,24);set(2,0);
 emit(0xa2,0);let loop=code.length;
 // Interleave sixteen pages at a time so the loop branch fits.
 for(let group=0;group<5;group++){
  loop=code.length;
  for(let j=group*16;j<group*16+16;j++)emit(0xbd,0,j<64?128+j:208+j-64,0x9d,0,48+j);
  emit(0xe8,0xd0,(loop-code.length-3)&255)
 }
 set(5,8);emit(0xa2,0);
 const palette=code.length;
 for(let j=0;j<8;j++)emit(0xbd,j,0xc3,0x8d,8+j,254);
 emit(0xad,0xfe,0xbf,0x29,8,0xd0,249);
 set(7,16);
 emit(0xad,0xfe,0xbf,0x29,8,0xf0,249);
 emit(0x8a,0x18,0x69,8,0x29,24,0xaa,0x69,39,0x8d,6,254);
 set(7,18);emit(0x4c,palette&255,192+(palette>>8));
 os.set(code);os.set([0,192,0,192,0,192],16378);
 const schemes=[[0,1,2,3,4,5,6,7],[0,5,4,6,1,3,7,7],[0,2,3,7,4,6,2,7],[0,1,2,7,5,3,6,3]];
 schemes.forEach((scheme,i)=>{
  const arr=new Uint8Array(8).fill(255);
  for(let j=0;j<8;j++){
   let pair=[0,6,0,6,2,4,2,4][j],bit=(j>>1)&1,col=scheme[j];
   arr[pair]&=~(((col>>2)&1)<<(4+bit));
   arr[pair+1]&=~(((col&1)|((col&2)<<3))<<bit)
  }
  os.set(arr,0x300+i*8)
 });
 return {os,basic}
}
