// Group editions by title. Keep each release's exact ZIP path and digest.
// Only the chosen ZIP is fetched, even for compilations and multi-part games.
const archiveRoot='https://bbc.xania.org/archive/sth/electron/';
const searchKey=s=>s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g,'');
const titleSort=new Intl.Collator('en',{numeric:true,sensitivity:'base'});
function addArchive(){
 const rows=new Map(catalogue.map(i=>[searchKey(i.title),i]));
 const begin=catalogue.length;
 for(const [title,by,path,hash,members=[],timing=0] of [...sthGames,...sthExtras]){
  const medium=path.startsWith('dfs/')?'DFS':path.startsWith('adfs/')?'ADFS':'UEF';
  const magazine=path.includes('/magtapes/');
  const section=magazine?'Magazines':/\/(educ|leisure)\//.test(path)?'Learning & leisure':'Games';
  const source='https://www.stairwaytohell.com/electron/'+(medium==='UEF'?'homepage.html':medium.toLowerCase()+'/homepage.html');
  const url=archiveRoot+path.split('/').map(encodeURIComponent).join('/');
  let row=rows.get(searchKey(title));
  for(const [member,part] of members.length?members:[[null,'']]){
   const file=member||path.split('/').pop().replace(/\.zip$/i,medium==='UEF'?'.uef':medium==='DFS'?'.ssd':'.adf');
   const command=/STARLOAD_RUN/.test(file)?'*LOAD':/_RUN_|^(FootballManager|Millionaire)_/.test(file)?'*RUN':'auto';
   const disc=medium!=='UEF';
   let hint=disc?'Read-only '+medium+' disc · Automatic boot':magazine?'Cover tape · Select a program with Tape contents':'';
   if(/Bugged/i.test(path))hint='The archive identifies this version as faulty.';
   if(/SphinxAdventure|LemmingSyndrome|CrownJewels|BusinessGames|Maths-CheshireCat|NumberGulper/.test(path))hint='This loader may report a BASIC error. Try normal tape speed.';
   if(disc&&/Repton2?-elk|Wetzone-elk/.test(path))hint='This DFS edition may stall. Choose the UEF tape for best results.';
   if(/Plus3GamesDisc/.test(path))hint='Requires direct Plus 3 hardware access and may stall at startup.';
   if(command==='*LOAD')hint='The emulator types RUN once the tape loads.';
   const item={title:row?.title||title,by,kind:magazine?'Collection':'Game',source,hash,url,member,part,medium,section,file,command,timing,hint};
   if(!row){
    row={...item,editions:[item]};rows.set(searchKey(title),row);catalogue.push(row)
   }else{
    if(!row.editions)row.editions=[{...row,medium:'UEF'}];
    const same=row.editions.find(i=>i.url===url&&i.member==member);
    if(same)Object.assign(same,{section,medium});
    else row.editions.push(item)
   }
  }
 }
 const added=catalogue.splice(begin);
 catalogue.push(...added.sort((a,b)=>titleSort.compare(a.title,b.title)));
 for(const row of catalogue){
  if(!row.editions)continue;
  for(const item of row.editions){
   item.edition=[item.part,item.medium,item.by].filter(Boolean).join(' · ');
   if(row.editions.some(other=>other!==item&&other.medium===item.medium&&other.by===item.by&&other.part===item.part))
    item.edition+=' · '+(item.file.includes('_BE.')?'BBC/Electron':item.file.replace(/\.uef$/i,''))
  }
 }
}
addArchive();
const archiveChoices=new Map();
function libraryMatches(category,query,filter='All releases'){
 const q=searchKey(query),result=[];
 for(const row of catalogue){
  if(category==='Classics'&&!row.classic)continue;
  if((category==='Games'||category==='Apps')&&category!==row.kind+'s')continue;
  const options=(row.editions||[row]).filter(i=>{
   if(category==='Archive'&&(!i.section||filter!=='All releases'&&i.section!==filter&&i.medium!==filter))return false;
   if(!q)return true;
   return searchKey([row.title,i.by,i.part,i.file,i.medium,i.section,i.kind,row.classic?'1980s classic':''].join(' ')).includes(q)
  });
  if(options.length)result.push({row,options})
 }
 if(category==='Archive')result.sort((a,b)=>titleSort.compare(a.row.title,b.row.title));
 return result
}
