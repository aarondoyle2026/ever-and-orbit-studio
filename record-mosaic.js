/* Original, local photo-record artwork. Images are embedded once and reused by
 * native SVG <use> elements; no photo pixels are altered or sent anywhere. */
(function(root,factory){
  'use strict';
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.EverOrbitRecordMosaic=api;
})(typeof window!=='undefined'?window:globalThis,function(){
  'use strict';
  const MAX_PHOTO_BYTES=1572864,MAX_TOTAL_BYTES=15*1024*1024;
  const circle=Object.freeze({cx:300,cy:300,radius:250,labelRadius:96});
  const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[char]));
  const round=value=>Number(value.toFixed(3));
  const themes={cream:{paper:'#f8f4ea',ink:'#292724',muted:'#746c61',line:'#c5b69e',tile:'#f1eadf'},black:{paper:'#111310',ink:'#f6f0e5',muted:'#d1c6b5',line:'#96907e',tile:'#20231e'}};
  function field(value,limit,label,fallback=''){
    const text=String(value===undefined?fallback:value??'');
    if(text.length>limit)throw new Error(label+' must be within '+limit+' characters.');
    if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/u.test(text))throw new Error(label+' contains an unsupported control character.');
    for(let i=0;i<text.length;i++){
      const code=text.charCodeAt(i);
      if(code>=0xd800&&code<=0xdbff){if(i+1>=text.length||text.charCodeAt(++i)<0xdc00||text.charCodeAt(i)>0xdfff)throw new Error(label+' contains an unsupported character.');}
      else if(code>=0xdc00&&code<=0xdfff)throw new Error(label+' contains an unsupported character.');
    }
    return text.replace(/\s+/gu,' ').trim();
  }
  function widthOf(text,size){
    return [...text].reduce((sum,char)=>sum+(/[MW@%]/u.test(char)?1.03:/[mw]/u.test(char)?.9:/[I!]/u.test(char)?.42:/[il.,:;'’| ]/u.test(char)?.34:/[A-Z]/u.test(char)?.76:/[^\u0000-\u024f]/u.test(char)?1.1:.61),0)*size;
  }
  function linesFor(text,width,size){
    if(!text)return [];
    const lines=[];let remaining=text;
    while(remaining){
      let used=0,end=0,space=-1;
      for(const char of remaining){
        const next=used+widthOf(char,size);
        if(next>width&&end)break;
        used=next;end+=char.length;if(char===' ')space=end-1;
      }
      if(end<remaining.length&&space>0)end=space;
      if(!end)throw new Error('The text could not be laid out.');
      lines.push(remaining.slice(0,end).trim());remaining=remaining.slice(end).trimStart();
    }
    return lines;
  }
  function textBlock(text,box,maximum,minimum,label,color,extra=''){
    if(!text)return '';
    for(let size=maximum;size>=minimum-.01;size-=.5){
      const lines=linesFor(text,box.width,size),leading=size*1.24;
      if(lines.length*leading>box.height+.01)continue;
      const top=box.y+(box.height-lines.length*leading)/2;
      return '<g data-field="'+label+'" data-font-size="'+size+'">'+lines.map((line,index)=>'<text x="300" y="'+round(top+size+index*leading)+'" text-anchor="middle" font-family="Georgia,serif" font-size="'+size+'" fill="'+color+'" '+extra+'>'+escape(line)+'</text>').join('')+'</g>';
    }
    throw new Error('Shorten the '+label+' so every word remains readable on the print.');
  }
  function isoDate(value){
    const date=field(value,10,'Date');
    if(!date)return '';
    if(!/^\d{4}-\d{2}-\d{2}$/u.test(date))throw new Error('Use a valid date in YYYY-MM-DD format.');
    const parsed=new Date(date+'T12:00:00Z');
    if(!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==date)throw new Error('Choose a valid calendar date.');
    return String(Number(date.slice(8)))+' '+['JANUARY','FEBRUARY','MARCH','APRIL','MAY','JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER'][Number(date.slice(5,7))-1]+' '+date.slice(0,4);
  }
  function dimensions(binary,type){
    const byte=index=>binary.charCodeAt(index),u32=index=>byte(index)*16777216+byte(index+1)*65536+byte(index+2)*256+byte(index+3);
    if(type==='png'){
      if(binary.length<33||![137,80,78,71,13,10,26,10].every((value,index)=>byte(index)===value)||binary.slice(12,16)!=='IHDR')throw new Error('A photo is not a valid PNG image.');
      return {width:u32(16),height:u32(20)};
    }
    if(binary.length<4||byte(0)!==255||byte(1)!==216||byte(binary.length-2)!==255||byte(binary.length-1)!==217)throw new Error('A photo is not a valid JPEG image.');
    let offset=2;
    while(offset+3<binary.length){
      if(byte(offset++)!==255)throw new Error('A photo has an invalid JPEG header.');
      while(byte(offset)===255)offset++;
      const marker=byte(offset++);
      if(marker===217||marker===218)break;
      if(marker===0||marker===1||(marker>=208&&marker<=215))continue;
      const length=byte(offset)*256+byte(offset+1);
      if(length<2||offset+length>binary.length)break;
      if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker))return {width:byte(offset+5)*256+byte(offset+6),height:byte(offset+3)*256+byte(offset+4)};
      offset+=length;
    }
    throw new Error('A photo has no supported JPEG dimensions.');
  }
  function photosFor(options){
    const input=options.photos===undefined?[]:options.photos;
    if(!Array.isArray(input)||input.length>36||(input.length>0&&input.length<8))throw new Error('Choose 8–36 photos to fill your record.');
    let total=0;
    return input.map((photo,index)=>{
      if(!photo||typeof photo.dataUrl!=='string')throw new Error('Photo '+(index+1)+' needs an embedded JPEG or PNG image.');
      const match=photo.dataUrl.match(/^data:image\/(png|jpe?g);base64,([A-Za-z0-9+/=]+)$/iu);
      if(!match||! /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/u.test(match[2]))throw new Error('Choose local JPEG or PNG photos; remote images are not supported.');
      const bytes=match[2].length*3/4-(match[2].endsWith('==')?2:match[2].endsWith('=')?1:0);
      total+=bytes;
      if(bytes>MAX_PHOTO_BYTES)throw new Error('Photo '+(index+1)+' is too large. Use a prepared photo under 1.5 MB.');
      if(total>MAX_TOTAL_BYTES)throw new Error('These photos are too large together. Use smaller photos under 15 MB in total.');
      const width=Number(photo.width),height=Number(photo.height);
      if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>12000||height>12000||width*height>24000000)throw new Error('Photo '+(index+1)+' needs valid dimensions within 24 megapixels.');
      const binary=typeof atob==='function'?atob(match[2]):typeof Buffer!=='undefined'?Buffer.from(match[2],'base64').toString('binary'):null;
      if(binary===null)throw new Error('This browser cannot prepare embedded photos.');
      const actual=dimensions(binary,match[1].toLowerCase()==='png'?'png':'jpeg');
      if(actual.width!==width||actual.height!==height)throw new Error('Photo '+(index+1)+' dimensions do not match its image. Add that photo again.');
      return {dataUrl:photo.dataUrl,width,height,name:field(photo.name,200,'Photo name')};
    });
  }
  function layout(){
    const safe=[],edges=[];
    for(let row=0;row<10;row++)for(let column=0;column<10;column++){
      const x=50+column*50,y=50+row*50;
      const near=Math.hypot(Math.max(x,Math.min(300,x+50))-300,Math.max(y,Math.min(300,y+50))-300);
      const far=Math.max(...[x,x+50].flatMap(px=>[y,y+50].map(py=>Math.hypot(px-300,py-300))));
      if(near>=circle.radius||far<=circle.labelRadius)continue;
      const tile={x:x+.35,y:y+.35,width:49.3,height:49.3,safe:far<=circle.radius&&near>=circle.labelRadius,angle:Math.atan2(y+25-300,x+25-300)};
      (tile.safe?safe:edges).push(tile);
    }
    safe.sort((a,b)=>a.angle-b.angle||a.x-b.x||a.y-b.y);
    return safe.concat(edges);
  }
  const tiles=layout();
  function info(options={}){
    const count=photosFor(options).length;
    return {photoCount:count,tileCount:tiles.length,repeats:count?tiles.length-count:0};
  }
  // Original tiny vector scenes make the catalogue preview; none are photographs.
  function sample(index){
    const colors=[['#d8d7c6','#66715e','#e3c6a9'],['#d6c3bd','#8a655d','#efd4b9'],['#e1d6bd','#9c8962','#ddbaa1'],['#c9d6d1','#5e7d75','#e7c5a4'],['#dbcbbd','#937663','#e7cbb1'],['#d4cec5','#7c7567','#efd4b9'],['#d5d9ca','#75816b','#ddbaa1'],['#ded1bf','#8b795d','#e7c5a4']][index%8];
    const [sky,ink,skin]=colors;
    const scene=index%4;
    const background='<rect width="128" height="128" fill="'+sky+'"/><circle cx="101" cy="24" r="14" fill="#faf0d2"/><path d="M0 83Q32 53 65 84T128 70V128H0Z" fill="'+ink+'" opacity=".3"/>';
    const people='<path d="M22 128Q24 75 48 75Q68 77 69 128M61 128Q61 81 85 79Q108 80 114 128" fill="'+ink+'"/><circle cx="47" cy="58" r="18" fill="'+skin+'"/><circle cx="85" cy="63" r="17" fill="'+skin+'"/><path d="M29 58Q23 31 47 35Q70 34 65 61L57 46Q42 55 29 58M69 61Q61 39 84 42Q106 40 103 70L94 52Q78 62 69 61" fill="#4a413b"/><path d="M54 94Q65 83 77 94" fill="none" stroke="'+skin+'" stroke-width="10" stroke-linecap="round"/>';
    const mountains='<path d="M0 108L39 47L69 86L91 57L128 111V128H0Z" fill="'+ink+'"/><path d="M26 67L39 47L53 66L44 63L38 68L33 62Z" fill="#faf3e4"/><path d="M0 115Q60 98 128 117V128H0Z" fill="#bca37c"/>';
    const mugs='<rect x="20" y="57" width="35" height="45" rx="5" fill="#faf3e4"/><path d="M55 65Q78 65 67 89H55M21 59H54" fill="none" stroke="#faf3e4" stroke-width="7"/><rect x="77" y="70" width="30" height="37" rx="4" fill="'+ink+'"/><path d="M108 77Q123 76 119 94H108M28 41Q23 32 29 24M42 43Q50 33 44 23M85 58Q93 49 87 41" fill="none" stroke="'+ink+'" stroke-width="4" stroke-linecap="round"/><path d="M10 111H118" stroke="'+ink+'" stroke-width="3"/>';
    const flowers='<path d="M38 128Q47 78 40 55M77 128Q79 92 94 63M62 128Q63 58 72 38" fill="none" stroke="'+ink+'" stroke-width="5"/><path d="M43 93Q16 72 18 98Q28 110 43 107M80 104Q108 86 107 109Q95 119 80 116" fill="'+ink+'"/>'+[[40,51],[94,62],[72,36]].map(([x,y])=>'<g fill="#faf3e4"><circle cx="'+(x-9)+'" cy="'+y+'" r="10"/><circle cx="'+(x+9)+'" cy="'+y+'" r="10"/><circle cx="'+x+'" cy="'+(y-9)+'" r="10"/><circle cx="'+x+'" cy="'+(y+9)+'" r="10"/><circle cx="'+x+'" cy="'+y+'" r="6" fill="#c29259"/></g>').join('');
    return '<g id="eo-record-sample-'+index+'">'+background+[people,mountains,mugs,flowers][scene]+'</g>';
  }
  function render(options={}){
    if(!options||typeof options!=='object')throw new Error('Choose your record details first.');
    const photos=photosFor(options),samplePreview=photos.length===0;
    if(options.palette!==undefined&&!Object.hasOwn(themes,options.palette))throw new Error('Choose a cream or black background.');
    if(options.photoFit!==undefined&&!['contain','cover'].includes(options.photoFit))throw new Error('Choose whole-photo or fill-frame photo fitting.');
    const theme=themes[options.palette||'cream'],fit=options.photoFit||'contain';
    const title=field(options.title,60,'Title','Best Friends'),names=field(options.names,80,'Names'),word=field(options.word,30,'Word','best friend'),quote=field(options.quote,100,'Quote'),definition=field(options.definition,500,'Definition','The person who turns ordinary days into favourite memories. A familiar laugh, a place to belong, and a thousand little moments that become a lifetime.'),dedication=field(options.dedication,140,'Dedication');
    const estYear=field(options.estYear,4,'Established year');
    if(estYear&&!/^\d{4}$/u.test(estYear))throw new Error('Established year must contain four digits.');
    const date=isoDate(options.date),sourceCount=photos.length||8;
    let defs='<clipPath id="eo-record-circle"><circle cx="300" cy="300" r="250"/></clipPath>';
    if(samplePreview)defs+=Array.from({length:8},(_,index)=>sample(index)).join('');
    else defs+=photos.map((photo,index)=>'<image id="eo-record-source-'+index+'" data-photo="true" data-source-index="'+index+'" data-photo-name="'+escape(photo.name)+'" width="'+photo.width+'" height="'+photo.height+'" href="'+escape(photo.dataUrl)+'" preserveAspectRatio="none"/>').join('');
    const mosaic=tiles.map((tile,index)=>{
      const sourceIndex=index%sourceCount,photo=photos[sourceIndex]||{width:128,height:128};
      const factor=fit==='cover'?Math.max(tile.width/photo.width,tile.height/photo.height):Math.min(tile.width/photo.width,tile.height/photo.height);
      const x=tile.x+(tile.width-photo.width*factor)/2,y=tile.y+(tile.height-photo.height*factor)/2,clipId='eo-record-tile-'+index;
      defs+='<clipPath id="'+clipId+'"><rect x="'+tile.x+'" y="'+tile.y+'" width="'+tile.width+'" height="'+tile.height+'"/></clipPath>';
      return '<g data-mosaic-tile="true" data-source-index="'+sourceIndex+'" data-primary="'+(index<sourceCount)+'" data-safe-cell="'+tile.safe+'" data-whole-photo="'+(tile.safe&&fit==='contain')+'" data-tile-x="'+tile.x+'" data-tile-y="'+tile.y+'" data-tile-width="'+tile.width+'" data-tile-height="'+tile.height+'" clip-path="url(#'+clipId+')"><rect x="'+tile.x+'" y="'+tile.y+'" width="'+tile.width+'" height="'+tile.height+'" fill="'+theme.tile+'"/><use href="#eo-record-'+(samplePreview?'sample-':'source-')+sourceIndex+'" transform="translate('+round(x)+' '+round(y)+') scale('+factor.toPrecision(12)+')"/></g>';
    }).join('');
    const centerInk='#38352e',centerMuted='#736a5b';
    const label='<circle data-center-label="true" cx="300" cy="300" r="96" fill="#f8f4ea"/><circle cx="300" cy="300" r="90" fill="none" stroke="#c5b69e" stroke-width=".65"/><circle data-record-label-rule="true" cx="300" cy="300" r="87" fill="none" stroke="#c5b69e" stroke-width=".3"/>'+
      (estYear?'<text data-field="estYear" x="300" y="247" text-anchor="middle" font-family="Arial,sans-serif" font-size="8" letter-spacing="2" fill="'+centerMuted+'">EST. '+escape(estYear)+'</text>':'')+
      textBlock(title,{y:257,width:156,height:72},27,10,'title',centerInk,'font-weight="bold"')+
      textBlock(names,{y:335,width:130,height:34},13,7.5,'names',centerInk)+
      '<path d="M279 377H291M309 377H321" stroke="#bba98c" stroke-width=".65"/><path data-record-label-heart="true" d="M300 379C297 377 292 374 294 371C296 368 299 370 300 372C301 370 304 368 306 371C308 374 303 377 300 379Z" fill="#9e695c"/>';
    const footer=textBlock(word,{y:568,width:500,height:43},32,16,'word',theme.ink,'font-style="italic"')+
      textBlock(definition,{y:622,width:486,height:76},13,9.5,'definition',theme.ink)+
      textBlock(quote,{y:704,width:480,height:28},12,9,'quote',theme.muted,'font-style="italic"')+
      textBlock(dedication,{y:737,width:480,height:23},10,8,'dedication',theme.muted)+
      (date?'<text data-field="date" x="300" y="773" text-anchor="middle" font-family="Arial,sans-serif" font-size="7.5" letter-spacing="1.5" fill="'+theme.muted+'">'+escape(date)+'</text>':'');
    return '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800" role="img" aria-label="A circular record of your friendship photographs" data-record-mosaic="true" data-photo-count="'+photos.length+'" data-tile-count="'+tiles.length+'" data-repeats="'+(photos.length?tiles.length-photos.length:0)+'" data-sample-preview="'+samplePreview+'"'+(options.palette==='black'?' data-artwork-theme="black"':'')+'><title>'+escape(title)+(names?' — '+escape(names):'')+'</title><desc>'+(samplePreview?'Original sample illustrations show the layout. Add your own photos before downloading.':'Every chosen photograph appears in a complete tile outside the centre label. Photographs repeat to fill the circle; the outer edge and centre crop some repeated tiles.')+'</desc><defs>'+defs+'</defs><rect width="600" height="800" fill="'+theme.paper+'"/><rect data-record-frame="true" x="25" y="25" width="550" height="755" fill="none" stroke="'+theme.line+'" stroke-width=".65"/><circle cx="300" cy="300" r="256" fill="none" stroke="'+theme.line+'" stroke-width=".65"/><circle cx="300" cy="300" r="251" fill="'+theme.ink+'"/><g data-record-circle="true" data-circle-cx="300" data-circle-cy="300" data-circle-radius="250" clip-path="url(#eo-record-circle)">'+mosaic+'</g><circle cx="300" cy="300" r="249.5" fill="none" stroke="'+theme.ink+'" stroke-width="1"/>'+label+'<path d="M278 558H292M308 558H322" stroke="'+theme.line+'" stroke-width=".65"/><path d="M300 555L302.5 558L300 561L297.5 558Z" fill="'+theme.line+'"/>'+footer+'</svg>';
  }
  return Object.freeze({render,info});
});
