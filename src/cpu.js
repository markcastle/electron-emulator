// NMOS 6502. Each bus operation accounts for one CPU cycle, including
// dummy reads, page corrections and the two writes of an RMW instruction.
const C=1,Z=2,I=4,D=8,B=16,U=32,V=64,N=128;
const ops=(`
BRK ORA JAM SLO NOP ORA ASL SLO PHP ORA ASL ANC NOP ORA ASL SLO
BPL ORA JAM SLO NOP ORA ASL SLO CLC ORA NOP SLO NOP ORA ASL SLO
JSR AND JAM RLA BIT AND ROL RLA PLP AND ROL ANC BIT AND ROL RLA
BMI AND JAM RLA NOP AND ROL RLA SEC AND NOP RLA NOP AND ROL RLA
RTI EOR JAM SRE NOP EOR LSR SRE PHA EOR LSR ALR JMP EOR LSR SRE
BVC EOR JAM SRE NOP EOR LSR SRE CLI EOR NOP SRE NOP EOR LSR SRE
RTS ADC JAM RRA NOP ADC ROR RRA PLA ADC ROR ARR JMP ADC ROR RRA
BVS ADC JAM RRA NOP ADC ROR RRA SEI ADC NOP RRA NOP ADC ROR RRA
NOP STA NOP SAX STY STA STX SAX DEY NOP TXA XAA STY STA STX SAX
BCC STA JAM AHX STY STA STX SAX TYA STA TXS TAS SHY STA SHX AHX
LDY LDA LDX LAX LDY LDA LDX LAX TAY LDA TAX LAX LDY LDA LDX LAX
BCS LDA JAM LAX LDY LDA LDX LAX CLV LDA TSX LAS LDY LDA LDX LAX
CPY CMP NOP DCP CPY CMP DEC DCP INY CMP DEX AXS CPY CMP DEC DCP
BNE CMP JAM DCP NOP CMP DEC DCP CLD CMP NOP DCP NOP CMP DEC DCP
CPX SBC NOP ISC CPX SBC INC ISC INX SBC NOP SBC CPX SBC INC ISC
BEQ SBC JAM ISC NOP SBC INC ISC SED SBC NOP ISC NOP SBC INC ISC
`).trim().split(/\s+/);
const addr=[
'ipip zzzz imAm aaaa','rqiq xxxx iyiy XXXX',
'spip zzzz imAm aaaa','rqiq xxxx iyiy XXXX',
'ipip zzzz imAm aaaa','rqiq xxxx iyiy XXXX',
'ipip zzzz imAm daaa','rqiq xxxx iyiy XXXX',
'mpmp zzzz imim aaaa','rqiq xxww iyiy XXYY',
'mpmp zzzz imim aaaa','rqiq xxww iyiy XXYY',
'mpmp zzzz imim aaaa','rqiq xxxx iyiy XXXX',
'mpmp zzzz imim aaaa','rqiq xxxx iyiy XXXX'
].join('').replace(/ /g,'');
const kind=ops.map(o=>['STA','STX','STY','SAX','AHX','SHX','SHY','TAS'].includes(o)?1:
 ['ASL','ROL','LSR','ROR','INC','DEC','SLO','RLA','SRE','RRA','DCP','ISC'].includes(o)?2:0);
class CPU {
 constructor(bus){this.bus=bus;this.a=this.x=this.y=this.s=this.pc=0;this.p=U|I;this.stop=false;this.irq=false;this.nmi=false}
 read(a){return this.bus.read(a&65535)}
 write(a,v){this.bus.write(a&65535,v&255)}
 word(a){return this.read(a)|(this.read(a+1)<<8)}
 next(){let a=this.pc; this.pc=(a+1)&65535; return this.read(a)}
 push(v){this.write(256+this.s,v);this.s=(this.s-1)&255}
 pop(){this.s=(this.s+1)&255;return this.read(256+this.s)}
 reset(){
  this.stop=this.irq=this.nmi=false;this.p|=I;
  this.read(this.pc);this.read(this.pc);
  for(let j=0;j<3;j++){this.read(256+this.s);this.s=(this.s-1)&255}
  this.pc=this.word(0xfffc)
 }
 flag(f,b){this.p=b?this.p|f:this.p&~f}
 nz(t){t&=255;this.p=(this.p&~(N|Z))|(t&N)|(t?0:Z);return t}
 cmp(r,t){this.flag(C,r>=t);this.nz(r-t)}
 adc(t){
  let a=this.a,c=this.p&C,v=a+t+c;
  if(this.p&D){
   let lo=(a&15)+(t&15)+c;
   if(lo>=10)lo=((lo+6)&15)+16;
   let h=(a&240)+(t&240)+lo;
   this.flag(Z,(v&255)===0);this.flag(N,h&128);
   this.flag(V,~(a^t)&(a^h)&128);
   if(h>=160)h+=96;
   this.flag(C,h>255);this.a=h&255
  }else{
   this.flag(V,~(a^t)&(a^v)&128);this.flag(C,v>255);this.a=this.nz(v)
  }
 }
 sbc(t){
  let a=this.a,b=1-(this.p&C),v=a-t-b;
  this.flag(V,(a^t)&(a^v)&128);this.flag(C,v>=0);this.a=this.nz(v);
  if(this.p&D){
   let l=(a&15)-(t&15)-b;
   if(l<0)l=((l-6)&15)-16;
   let h=(a&240)-(t&240)+l;
   this.a=(h<0?h-96:h)&255
  }
 }
 vector(addr,brk){
  this.push(this.pc>>8);this.push(this.pc);this.push(this.p|(brk?B:0));this.p|=I;
  this.pc=this.word(addr);this.irq=false
 }
 step(){
  if(this.stop)return;
  if(this.nmi||this.irq){
   this.read(this.pc);this.read(this.pc);
   this.vector(this.nmi?0xfffa:0xfffe,false);this.nmi=false;return
  }
  const op=this.next(),name=ops[op],mode=addr[op],k=kind[op],old=this.p;
  let a=0,v=0,l=0,h=0,base=0;
  switch(mode){
   case 'i':this.read(this.pc);break;
   case 'A':this.read(this.pc);v=this.a;break;
   case 'm':v=this.next();break;
   case 'r':
    l=this.next();
    if(!!(this.p&[N,V,C,Z][op>>6])===!!(op&32)){
     this.read(this.pc);a=(this.pc+((l<<24)>>24))&65535;
     if((a^this.pc)&0xff00)this.read((this.pc&0xff00)|(a&255));
     this.pc=a
    }break;
   case 's':
    l=this.next();this.read(256+this.s);this.push(this.pc>>8);this.push(this.pc);
    this.pc=l|(this.next()<<8);break;
   case 'z':a=this.next();break;
   case 'x': case 'w':
    l=this.next();this.read(l);a=(l+(mode==='x'?this.x:this.y))&255;break;
   case 'p':
    l=this.next();this.read(l);l=(l+this.x)&255;a=this.read(l)|(this.read((l+1)&255)<<8);break;
   case 'a':a=this.next()|(this.next()<<8);break;
   case 'd':
    base=this.next()|(this.next()<<8);
    a=this.read(base)|(this.read((base&0xff00)|((base+1)&255))<<8);break;
   default:
    if(mode==='q'){l=this.next();base=this.read(l)|(this.read((l+1)&255)<<8)}
    else base=this.next()|(this.next()<<8);
    a=(base+(mode==='X'?this.x:this.y))&65535;
    if(k||((a^base)&0xff00))this.read((base&0xff00)|(a&255));
  }
  if(!'iAmrs'.includes(mode)&&name!=='JMP'&&k!==1){
   v=this.read(a);if(k===2)this.write(a,v)
  }
  switch(name){
   case 'BRK':this.pc=(this.pc+1)&65535;this.vector(0xfffe,true);return;
   case 'JAM':this.stop=true;return;
   case 'JMP':this.pc=a;break;
   case 'RTS':this.read(256+this.s);this.pc=this.pop()|(this.pop()<<8);this.next();break;
   case 'RTI':this.read(256+this.s);this.p=(this.pop()&~B)|U;this.pc=this.pop()|(this.pop()<<8);break;
   case 'PHA':this.push(this.a);break;
   case 'PHP':this.push(this.p|B);break;
   case 'PLP':this.read(256+this.s);this.p=(this.pop()&~B)|U;break;
   case 'PLA':this.read(256+this.s);this.a=this.nz(this.pop());break;
   case 'CLC':this.p&=~C;break;case 'SEC':this.p|=C;break;
   case 'CLI':this.p&=~I;break;case 'SEI':this.p|=I;break;
   case 'CLD':this.p&=~D;break;case 'SED':this.p|=D;break;
   case 'CLV':this.p&=~V;break;
   case 'INX':this.x=this.nz(this.x+1);break;case 'DEX':this.x=this.nz(this.x-1);break;
   case 'INY':this.y=this.nz(this.y+1);break;case 'DEY':this.y=this.nz(this.y-1);break;
   case 'TAX':this.x=this.nz(this.a);break;case 'TAY':this.y=this.nz(this.a);break;
   case 'TXA':this.a=this.nz(this.x);break;case 'TYA':this.a=this.nz(this.y);break;
   case 'TSX':this.x=this.nz(this.s);break;case 'TXS':this.s=this.x;break;
   case 'LDA':this.a=this.nz(v);break;case 'LDX':this.x=this.nz(v);break;case 'LDY':this.y=this.nz(v);break;
   case 'LAX':this.a=this.x=this.nz(v);break;case 'LAS':this.s=this.x=this.a=this.nz(v&this.s);break;
   case 'STA':v=this.a;break;case 'STY':v=this.y;break;case 'STX':v=this.x;break;
   case 'SAX':v=this.x&this.a;break;
   case 'TAS':case 'AHX':case 'SHX':case 'SHY':
    if(name==='TAS')this.s=this.a&this.x;
    v=((base>>8)+1)&(name==='SHY'?this.y:name==='SHX'?this.x:this.a&this.x);
    if((base^a)&0xff00)a=(v<<8)|(a&255);break;
   case 'CMP':this.cmp(this.a,v);break;case 'CPX':this.cmp(this.x,v);break;case 'CPY':this.cmp(this.y,v);break;
   case 'BIT':this.flag(Z,!(this.a&v));this.p=(this.p&63)|(v&192);break;
   case 'ORA':this.a=this.nz(this.a|v);break;case 'AND':this.a=this.nz(this.a&v);break;
   case 'EOR':this.a=this.nz(this.a^v);break;
   case 'ADC':this.adc(v);break;case 'SBC':this.sbc(v);break;
   case 'INC':case 'ISC':v=this.nz(v+1);if(name==='ISC')this.sbc(v);break;
   case 'DEC':case 'DCP':v=this.nz(v-1);if(name==='DCP')this.cmp(this.a,v);break;
   case 'ASL':case 'ROL':case 'RLA':case 'SLO':
    l=op&32?this.p&C:0;this.flag(C,v&128);v=this.nz((v<<1)|l);
    if(name==='RLA')this.a=this.nz(this.a&v);
    if(name==='SLO')this.a=this.nz(this.a|v);break;
   case 'LSR':case 'ROR':case 'RRA':case 'SRE':
    h=op&32?(this.p&C)<<7:0;this.flag(C,v&1);v=this.nz((v>>1)|h);
    if(name==='RRA')this.adc(v);
    if(name==='SRE')this.a=this.nz(this.a^v);break;
   case 'ANC':this.a=this.nz(this.a&v);this.flag(C,this.a&128);break;
   case 'ALR':v&=this.a;this.flag(C,v&1);this.a=this.nz(v>>1);break;
   case 'XAA':this.a=this.nz(this.x&v);break;
   case 'AXS':v=(this.x&this.a)-v;this.flag(C,v>=0);this.x=this.nz(v);break;
   case 'ARR':
    v&=this.a;this.a=this.nz((v>>1)|((this.p&C)<<7));this.flag(V,(this.a^(this.a<<1))&64);
    if(this.p&D){
     if((v&15)+(v&1)>5)this.a=(this.a&240)|((this.a+6)&15);
     this.flag(C,(v&240)+(v&16)>80);if(this.p&C)this.a=(this.a+96)&255
    }else this.flag(C,this.a&64);
  }
  if(mode==='A')this.a=v;else if(k)this.write(a,v);
  this.irq=!!this.bus.irq&&!((op===0x58||op===0x78||op===0x28?old:this.p)&I)
 }
}
