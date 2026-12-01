(function(global){
 'use strict';
 const paperTools=typeof module==='object'&&module.exports?require('./paper.js'):global.EverOrbitPaper;
 const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
 function wrap(value,width=38){
  const lines=[];
  for(const paragraph of String(value||'').split(/\r?\n/)){
   if(!paragraph.trim()){lines.push('');continue;}
   let line='';
   for(let word of paragraph.trim().split(/\s+/)){
    while(word.length>width){if(line){lines.push(line);line='';}lines.push(word.slice(0,width));word=word.slice(width);}
    if(!word)continue;if(line&&line.length+word.length+1>width){lines.push(line);line=word;}else line+=(line?' ':'')+word;
   }
   if(line)lines.push(line);
  }
  return lines;
 }
 function nested(svg,x,y,width,height){
  return String(svg).replace(/<\?xml[^>]*\?>/g,'').replace(/<svg\b([^>]*)>/i,(_,attributes)=>'<svg'+attributes.replace(/\s(?:x|y|width|height)\s*=\s*(?:"[^"]*"|'[^']*')/g,'')+` x="${x}" y="${y}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid meet">`);
 }
 const pageStart=(title,description,paper='#fff')=>`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="848" viewBox="0 0 1200 848"><title>${escape(title)}</title><desc>${escape(description)}</desc><rect width="1200" height="848" fill="${paper}"/>`;
 function make(svg,options={}){
  if(typeof svg!=='string'||!/<svg\b/i.test(svg))throw new Error('Your artwork is not ready to print.');
  const format=options.format||'a4';
  const black=options.palette==='black',ink=black?'#f7f1e8':'#422e4d',muted=black?'#f7f1e8':'#77677b';
  if(format==='a4'||format==='5x7'){
   const pages=[svg],words=wrap(options.lyrics||'',64);
   if(options.photo&&(options.lyricsContinuation?words.some(line=>line.trim()):wrap(options.lyrics||'',52).length>(options.compactLyrics?2:5))){
    for(let index=0;index<words.length;index+=34){
     const rows=words.slice(index,index+34);
     const text=rows.map((line,row)=>`<text x="300" y="${155+row*17}" text-anchor="middle" font-family="Georgia,serif" font-size="13" fill="${ink}">${escape(line)}</text>`).join('');
     pages.push(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800"><rect width="600" height="800" fill="${black?'#080808':'#fbf7ee'}"/><rect x="25" y="25" width="550" height="750" fill="none" stroke="${black?'#66615b':'#c5aa84'}" stroke-width=".7"/><text x="300" y="72" text-anchor="middle" font-family="Georgia,serif" font-size="${Math.min(24,480/(Math.max(1,String(options.song||'The words we kept').length)*.55)).toFixed(2)}" fill="${ink}">${escape(String(options.song||'The words we kept').slice(0,100))}</text><text x="300" y="102" text-anchor="middle" font-family="Arial,sans-serif" font-size="11" fill="${muted}">${escape(String(options.artist||'').slice(0,100))}</text><text x="300" y="126" text-anchor="middle" font-family="Georgia,serif" font-size="13" fill="${muted}">${escape(String(options.names||'').slice(0,50))}</text>${text}<text x="300" y="752" text-anchor="middle" font-family="Arial,sans-serif" font-size="8" fill="${muted}">YOUR OWN OR PERMITTED WORDS · ${Math.floor(index/34)+1}</text></svg>`);
    }
   }
   return {pages,format,marginMm:format==='a4'?12:5,title:options.title||'Your design',instructions:(format==='a4'?'A4 portrait. Print the PDF at Actual size (100%).':'5 × 7 inch paper. Print at Actual size, or centre on a larger sheet.')+(pages.length>1?(options.lyricsContinuation?' The remaining words continue on the accompanying pages.':' The complete words are included on the accompanying pages.'):'')};
  }
  if(format!=='folded-a5'&&format!=='folded-a4')throw new Error('Choose a supported print format.');
  const largeCard=format==='folded-a4',paperSize=largeCard?'A3':'A4';
  const lines=wrap(options.insideMessage||'',38);
  if(lines.length>18)throw new Error('Shorten the inside message to 18 lines so it fits the card.');
  const paper=black?'#080808':paperTools.colorForSvg(svg),fold=black?'#66615b':'#bcb3bb';
  const outside=pageStart(options.title||'Your folded card','Outside sheet. Back on the left, front on the right. Fold on the vertical centre.',paper)+
   `<path d="M600 10v14M600 824v14" stroke="${fold}" stroke-width="1"/>`+
   `<text x="300" y="424" text-anchor="middle" font-family="Georgia,serif" font-size="20" fill="${black?ink:'#735f77'}">made especially for you</text><text x="300" y="458" text-anchor="middle" font-family="Arial,sans-serif" font-size="9" letter-spacing="2" fill="${black?ink:'#8f7c92'}">EVER &amp; ORBIT</text>`+
   nested(svg,624,28,552,792)+'</svg>';
  const startY=Math.max(130,424-(lines.length-1)*16);
  const message=lines.map((line,index)=>`<text x="900" y="${startY+index*32}" text-anchor="middle" font-family="Georgia,serif" font-size="23" fill="${ink}">${escape(line)}</text>`).join('');
  const inside=pageStart('Inside of '+(options.title||'your card'),'Inside sheet. Your message on the right. Blank space on the left for a handwritten note.',paper)+`<path d="M600 10v14M600 824v14" stroke="${fold}" stroke-width="1"/>`+message+'</svg>';
  return {pages:[outside,inside],format:largeCard?'a3-landscape':'a4-landscape',marginMm:0,title:options.title||'Your folded card',instructions:`Two ${paperSize} landscape pages. Use ${paperSize} paper to make an ${largeCard?'A4':'A5'} folded card. Print at Actual size (100%), double-sided with flip on short edge, then fold down the centre. Check your printer’s two-sided settings first.`};
 }
 const api={make,wrap};global.EverOrbitLayouts=api;
 if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
