const matrix=[
 ['Right','Copy','','Space'],['Left','Down','Return','Delete'],['-','Up',':',''],
 ['0','P',';','/'],['9','O','L','.'],['8','I','K',','],['7','U','J','M'],
 ['6','Y','H','N'],['5','T','G','B'],['4','R','F','V'],['3','E','D','C'],
 ['2','W','S','X'],['1','Q','A','Z'],['Esc','Func','Ctrl','Shift']
];
const ink=[0xff000000,0xff0000ff,0xff00ff00,0xff00ffff,0xffff0000,0xffff00ff,0xffffff00,0xffffffff];
const frameTicks=312*128;
class Electron {
 constructor(os,basic){
  this.os=os;this.basic=basic;this.ram=new Uint8Array(32768);this.cpu=new CPU(this);
  this.pixels=new Uint32Array(640*256);this.pal=new Uint32Array(16);
  this.reg=new Uint8Array(16);this.keys=new Uint8Array(14);
  this.time=this.frames=this.line=this.phase=this.enable=this.mode=this.page=0;
  this.status=2;this.start=this.base=0x3000;this.row=0;this.irq=false;
  this.tape=null;this.rx=this.tx=0;this.pixels.fill(ink[0]);this.pal.fill(ink[0]);this.cpu.reset()
 }
 key(k,b){
  for(let i=0;i<14;i++){
   let j=matrix[i].indexOf(k);
   if(j>=0){if(b)this.keys[i]|=1<<j;else this.keys[i]&=~(1<<j);return}
  }
 }
 update(){this.irq=!!(this.enable&this.status&124)}
 clock(a){
  let n=1;
  if(a<32768||(a>=0xfc00&&a<0xff00)||(a<0xc000&&(this.page&14)===8)){
   n=2+(this.phase&1);
   if(a<32768&&this.mode<4&&this.phase<80&&this.line<256&&
     (this.mode!==3||(this.line<250&&this.line%10<8))) n=82-this.phase
  }
  this.time+=n;this.phase+=n;
  if(this.phase>=128){
   this.phase-=128;
   if(this.line<256&&!this.skipDraw)this.draw();
   if(++this.line===312){this.line=0;this.frames++;this.base=this.start;this.row=0}
   if(this.line===100)this.status|=8;
   if(this.line===([3,6,7].includes(this.mode)?250:256))this.status|=4;
   if(this.tx&&this.time>=this.tx){this.tx=0;this.status|=32}
   if(this.tape&&(this.reg[7]&70)===64)this.tape.tick(this);
   this.update()
  }
 }
 read(a){
  this.clock(a);
  if(a<32768)return this.ram[a];
  if(a<0xc000){
   if((this.page&14)===8){
    let bits=0;for(let j=0;j<14;j++)if(!(a&(1<<j)))bits|=this.keys[j];
    return bits
   }
   return (this.page&14)===10?this.basic[a&16383]:255
  }
  if(a<0xfc00||a>=0xff00)return this.os[a&16383];
  if(a<0xfe00)return 255;
  if((a&15)===0){let v=128|this.status|Number(this.irq);this.status&=~2;return v}
  if((a&15)===4){this.status&=~16;this.update();return this.rx}
  return 254
 }
 write(a,v){
  this.clock(a);
  if(a<32768){this.ram[a]=v;return}
  if((a>>8)!==254)return;
  let r=a&15,was=this.reg[r];this.reg[r]=v;
  switch(r){
   case 0:this.enable=v;break;
   case 2:case 3:this.start=((this.reg[2]&224)<<1)|((this.reg[3]&63)<<9);break;
   case 4:this.status&=~32;this.tx=this.time+16667;break;
   case 5:
    if((this.page&12)!==8||(v&8))this.page=v&15;
    this.status&=~(((v&48)>>2)|(v&64));break;
   case 7:
    this.mode=(v>>3)&7;
    if((v&6)===4&&(was&6)!==4)this.status|=48;
    break;
   default:if(r>=8)this.palette(r&14)
  }
  this.update()
 }
 palette(r){
  // Four nonconsecutive colours share each pair of active-low registers.
  const b=255^this.reg[r],a=255^this.reg[r+1],p=[0,4,5,1][(r-8)/2];
  for(let j=0;j<4;j++){
   const red=(a>>j)&1,green=j<2?(a>>(4+j))&1:(b>>j)&1,blue=(b>>(4+j))&1;
   this.pal[p+[0,2,8,10][j]]=ink[red+green*2+blue*4]
  }
 }
 draw(){
  const m=this.mode,spaced=m===3||m>=6,cols=m<4?80:40;
  const size=[20480,20480,20480,16384,10240,10240,8192,8192][m];
  const bpp=m===2?4:m===1||m===5?2:1,scale=bpp*(m<4?1:2);
  let dest=this.line*640;
  if(this.row>=8||(spaced&&this.line>=250))this.pixels.fill(ink[0],dest,dest+640);
  else for(let x=0;x<cols;x++){
   let a=this.base+this.row+x*8;
   let data=this.ram[a>=32768?a-size:a];
   for(let i=0;i<8/bpp;i++,data<<=1){
    let p=(data>>4)&8;
    if(bpp>1)p|=(data>>2)&2;
    if(bpp===4)p|=((data>>3)&4)|((data>>1)&1);
    const colour=this.pal[p];
    for(let j=0;j<scale;j++)this.pixels[dest++]=colour
   }
  }
  if(++this.row===(spaced?10:8)){
   this.row=0;this.base+=cols*8;if(this.base>=32768)this.base-=size
  }
 }
 frame(){const f=this.frames;while(f===this.frames&&!this.cpu.stop)this.cpu.step()}
}
