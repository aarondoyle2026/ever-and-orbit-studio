/* A local, printable text frame. The source words are partitioned by offsets so
 * every character remains either on the artwork or in the continuation text. */
(function(root,factory){
  'use strict';
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.EverOrbitLyricsFrame=api;
})(typeof window!=='undefined'?window:globalThis,function(){
  'use strict';
  const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[char]));
  const themes={
    midnight:{paper:'#fbf7ee',ink:'#302e2a',soft:'#71685d',line:'#b6a17e',photo:'#e5ddd1'},
    rose:{paper:'#faf1ee',ink:'#593e43',soft:'#88656b',line:'#c3a6a3',photo:'#e7d5d0'},
    sage:{paper:'#f4f4e9',ink:'#334c42',soft:'#63725d',line:'#a4ad91',photo:'#dce2d2'},
    black:{paper:'#080808',ink:'#f7f1e8',soft:'#e2d7c8',line:'#a18e75',photo:'#242320'}
  };
  function widthOf(text,size){
    return [...text].reduce((width,char)=>width+(/[MW@%]/u.test(char)?1.03:/[mw]/u.test(char)?.9:/[I!]/u.test(char)?.4:/[il.,:;'’| ]/u.test(char)?.32:/[A-Z]/u.test(char)?.75:/[^\u0000-\u024f]/u.test(char)?1:.59),0)*size;
  }
  function string(value,limit,label){
    const result=String(value??'');
    if(result.length>limit)throw new Error(`${label} must be within ${limit.toLocaleString('en-IE')} characters.`);
    // XML 1.0 has no representation for these control characters.
    if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(result))throw new Error(`${label} contains an unsupported control character.`);
    return result;
  }
  function newlineAt(text,index){return text[index]==='\r'?(text[index+1]==='\n'?2:1):text[index]==='\n'?1:0;}
  function takeLine(text,start,width,size){
    let index=start,used=0,lastSpace=-1,lastSpaceEnd=-1;
    while(index<text.length){
      const newline=newlineAt(text,index);
      if(newline)return {text:text.slice(start,index).trim(),end:index+newline};
      const char=String.fromCodePoint(text.codePointAt(index)),length=char.length;
      if(used+widthOf(char,size)>width&&index>start){
        if(lastSpace>start){
          let end=lastSpaceEnd;
          while(end<text.length&&!newlineAt(text,end)&&/\s/u.test(text[end]))end++;
          return {text:text.slice(start,lastSpace).trim(),end};
        }
        return {text:text.slice(start,index).trim(),end:index};
      }
      used+=widthOf(char,size);
      if(/\s/u.test(char)){lastSpace=index;lastSpaceEnd=index+length;}
      index+=length;
    }
    return {text:text.slice(start,index).trim(),end:index};
  }
  function flow(text,size,regions){
    let cursor=0;
    const lines=[],leading=size*1.38;
    for(const region of regions){
      const count=Math.max(0,Math.floor((region.height-size*1.22)/leading)+1);
      for(let row=0;row<count&&cursor<text.length;row++){
        const start=cursor,next=takeLine(text,start,region.width,size);
        if(next.end<=cursor)throw new Error('The words could not be laid out.');
        cursor=next.end;
        lines.push({text:next.text,sourceStart:start,sourceEnd:cursor,region:region.name,x:region.x,y:region.y+size+row*leading,width:region.width,fontSize:size});
      }
    }
    if(!text.slice(cursor).trim())cursor=text.length;
    return {cursor,lines};
  }
  function textBlock(text,box,maximum,minimum,label){
    const region={...box,name:label};
    for(let size=maximum;size>=minimum-.01;size-=.5){
      const result=flow(text,size,[region]);
      if(result.cursor===text.length)return {size,lines:result.lines};
    }
    throw new Error(`Shorten ${label} so it remains readable on the print.`);
  }
  function drawBlock(block,theme,attributes=''){
    return block.lines.filter(line=>line.text).map(line=>`<text x="300" y="${line.y.toFixed(2)}" text-anchor="middle" font-family="Georgia,serif" font-size="${block.size}" fill="${theme}" ${attributes}>${escape(line.text)}</text>`).join('');
  }
  function qrMarkup(source,box){
    if(!source)return '';
    if(typeof source!=='string'||!/^\s*<svg\b/u.test(source)||!source.includes('data-qr="true"')||/<(?:script|foreignObject)\b|\bon\w+\s*=|<!DOCTYPE|<!ENTITY/iu.test(source)||/\b(?:xlink:)?href\s*=/iu.test(source))throw new Error('The song QR code is not valid.');
    const svg=source.replace(/<svg\b([^>]*)>/iu,(_,attributes)=>'<svg'+attributes.replace(/\s(?:x|y|width|height)\s*=\s*(?:"[^"]*"|'[^']*')/giu,'')+` x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}">`);
    return `<g data-song-qr="true" data-qr-x="${box.x}" data-qr-y="${box.y}" data-qr-size="${box.width}">${svg}</g>`;
  }
  const point=(cx,cy,radius,angle)=>({x:cx+radius*Math.cos(angle),y:cy+radius*Math.sin(angle)});
  const rounded=value=>Number(value.toFixed(3));
  function circleArc(cx,cy,radius,side){
    const degrees=Math.PI/180,upper=side==='top';
    const start=point(cx,cy,radius,(upper?-174:174)*degrees),end=point(cx,cy,radius,(upper?-6:6)*degrees);
    return {d:'M'+rounded(start.x)+' '+rounded(start.y)+' A'+rounded(radius)+' '+rounded(radius)+' 0 0 '+(upper?1:0)+' '+rounded(end.x)+' '+rounded(end.y),length:radius*168*degrees};
  }
  function circularFlow(text,size,circle,well){
    const inner=well.radius+size+14,outer=circle.radius-size-2,step=size*1.43+1;
    const lines=[],regions=[],continuous=text.replace(/[\r\n]/g,' ');let cursor=0,ring=0;
    for(let radius=inner;radius<=outer+.01;radius+=step,ring++){
      for(const side of ['top','bottom']){
        const arc=circleArc(circle.cx,circle.cy,radius,side),name='ring-'+ring+'-'+side,id='eo-lyrics-'+name;
        regions.push({name,id,side,ring,radius,arcLength:arc.length,width:arc.length*.9,path:arc.d});
        if(cursor>=text.length)continue;
        const start=cursor;
        let lineWidth=arc.length*.9;
        // A short verse reads as a balanced pair of upper/lower arcs instead of
        // gathering all its words on one side of the photograph. Do not split
        // a complete word just to create this visual balance.
        const remaining=continuous.slice(start).trim(),remainingWidth=widthOf(remaining,size);
        if(side==='top'&&remainingWidth<=lineWidth&&/\s/u.test(remaining)){
          const widestWord=Math.max(...remaining.split(/\s+/u).map(word=>widthOf(word,size)));
          lineWidth=Math.min(lineWidth,Math.max(remainingWidth/2+size*.35,widestWord+size*.1));
        }
        const next=takeLine(continuous,start,lineWidth,size);
        if(next.end<=start)throw new Error('The words could not be laid out.');
        cursor=next.end;
        lines.push({text:text.slice(start,cursor).trim().replace(/\s+/g,' '),sourceStart:start,sourceEnd:cursor,region:name,id,side,ring,radius,fontSize:size,width:lineWidth,path:arc.d,arcLength:arc.length});
      }
    }
    if(!text.slice(cursor).trim())cursor=text.length;
    return {cursor,lines,regions};
  }
  function photoPlaceholder(well,theme,clipId){
    const x=well.cx,y=well.cy,r=well.radius;
    const point=(a,b)=>rounded(x+a*r)+' '+rounded(y+b*r);
    return '<g data-photo-fallback="true" clip-path="url(#'+clipId+')">'+
      '<circle data-photo-placeholder="true" cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+theme.photo+'"/>'+
      '<circle cx="'+rounded(x+r*.42)+'" cy="'+rounded(y-r*.43)+'" r="'+rounded(r*.16)+'" fill="'+theme.paper+'" opacity=".85"/>'+
      '<path d="M'+point(-1,.6)+'Q'+point(-.3,-.08)+' '+point(.4,.48)+'T'+point(1,.4)+'V'+rounded(y+r)+'H'+rounded(x-r)+'Z" fill="'+theme.line+'" opacity=".3"/>'+
      '<path d="M'+point(-1,.83)+'Q'+point(.12,.24)+' '+point(1,.79)+'V'+rounded(y+r)+'H'+rounded(x-r)+'Z" fill="'+theme.line+'" opacity=".3"/>'+
      '<text x="300" y="'+rounded(y+6)+'" text-anchor="middle" font-family="Georgia,serif" font-size="13" fill="'+theme.soft+'" font-style="italic">your photograph</text></g>';
  }
  function compose(options={}){
    const lyrics=string(options.lyrics,6000,'Lyrics'),song=string(options.song||'Our First Dance',100,'Song title'),artist=string(options.artist,100,'Artist'),names=string(options.names,80,'Names'),date=string(options.date,100,'Date'),message=string(options.message,240,'Message');
    const theme=themes[options.palette]||themes.midnight,size=options.qrSize===undefined?100:Number(options.qrSize);
    if(!Number.isFinite(size)||size<80||size>180)throw new Error('Use a shorter song link so its QR fits beneath the photograph.');
    const qrSize=Math.ceil(size),qr={x:300-qrSize/2,y:660-qrSize,width:qrSize,height:qrSize};
    const circleTop=158,circleBottom=qr.y-20,radius=(circleBottom-circleTop)/2;
    const circle={cx:300,cy:circleTop+radius,radius,x:300-radius,y:circleTop,width:radius*2,height:radius*2};
    // Keep the photo geometry stable as the words change. A slightly larger
    // portrait makes the picture the focal point without covering the lyrics.
    const photoWell={cx:circle.cx,cy:circle.cy,radius:Math.min(104,circle.radius*.55)};
    let fontSize=12,result;
    for(;fontSize>=9;fontSize-=.5){result=circularFlow(lyrics,fontSize,circle,photoWell);if(result.cursor===lyrics.length||fontSize===9)break;}
    const placedLyrics=lyrics.slice(0,result.cursor),overflowLyrics=lyrics.slice(result.cursor);
    const titleBlock=textBlock(song,{x:48,y:61,width:504,height:57},32,14,'the song title');
    const artistBlock=textBlock(artist,{x:48,y:125,width:504,height:24},10.5,8,'the artist');
    const namesBlock=textBlock(names,{x:48,y:680,width:504,height:32},24,10,'the names');
    const messageBlock=textBlock(message,{x:48,y:731,width:504,height:44},11.5,7.5,'the message');
    const photoData=options.photoData||'';
    if(photoData&&!/^data:image\/(?:jpeg|jpg|png);base64,[A-Za-z0-9+/=\s]+$/iu.test(photoData))throw new Error('Choose a supported photo before creating the print.');
    let width=photoWell.radius*Math.SQRT2,height=width;
    const sourceWidth=Number(options.photoWidth),sourceHeight=Number(options.photoHeight);
    if(options.photoFit==='cover'){width=height=photoWell.radius*2;}
    else if(sourceWidth>0&&sourceHeight>0&&Number.isFinite(sourceWidth)&&Number.isFinite(sourceHeight)){
      const scale=photoWell.radius*2/Math.hypot(sourceWidth,sourceHeight);width=sourceWidth*scale;height=sourceHeight*scale;
    }
    const photo={x:rounded(photoWell.cx-width/2),y:rounded(photoWell.cy-height/2),width:rounded(width),height:rounded(height)};
    const clipId='eo-lyrics-photo-clip';
    const image=photoData?'<image data-lyrics-photo="true" data-photo="true" x="'+photo.x+'" y="'+photo.y+'" width="'+photo.width+'" height="'+photo.height+'" href="'+escape(photoData)+'" preserveAspectRatio="'+(options.photoFit==='cover'?'xMidYMid slice':'xMidYMid meet')+'" clip-path="url(#'+clipId+')"/>':photoPlaceholder(photoWell,theme,clipId);
    const qrArt=qrMarkup(options.qrSvg,qr)||'<rect x="'+qr.x+'" y="'+qr.y+'" width="'+qr.width+'" height="'+qr.height+'" fill="'+theme.paper+'" stroke="'+theme.line+'" stroke-width=".6"/><text x="300" y="'+(qr.y+qr.height/2-3)+'" text-anchor="middle" font-family="Arial,sans-serif" font-size="8" fill="'+theme.soft+'">ADD YOUR</text><text x="300" y="'+(qr.y+qr.height/2+10)+'" text-anchor="middle" font-family="Arial,sans-serif" font-size="8" fill="'+theme.soft+'">SONG LINK</text>';
    const paths=result.regions.map(region=>'<path id="'+region.id+'" d="'+region.path+'"/>').join('');
    const words=result.lines.filter(line=>line.text).map(line=>'<text data-lyrics-line="true" data-lyrics-region="'+line.region+'" data-lyrics-ring="'+line.ring+'" data-lyrics-side="'+line.side+'" data-source-start="'+line.sourceStart+'" data-source-end="'+line.sourceEnd+'" text-anchor="middle" font-family="Georgia,serif" font-size="'+fontSize+'" fill="'+theme.soft+'"><textPath data-lyrics-arc="true" href="#'+line.id+'" startOffset="50%">'+escape(line.text)+'</textPath></text>').join('');
    const defs='<defs><clipPath id="'+clipId+'"><circle cx="'+photoWell.cx+'" cy="'+photoWell.cy+'" r="'+photoWell.radius+'"/></clipPath>'+paths+'</defs>';
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800" role="img" aria-label="Circular first-dance lyrics around your photograph" data-artwork-polish="2026-11"'+(options.palette==='black'?' data-artwork-theme="black"':'')+'><title>'+escape(song)+' — '+escape(names)+'</title><desc>Lyrics curve around the photograph in paired upper and lower semicircles, reading from the centre outwards. The song QR is below the entire circle.'+(overflowLyrics?' Remaining words continue on the accompanying PDF pages.':'')+'</desc><rect width="600" height="800" fill="'+theme.paper+'"/><rect x="30" y="24" width="540" height="752" fill="none" stroke="'+theme.line+'" stroke-width=".65"/><text x="300" y="47" text-anchor="middle" font-family="Arial,sans-serif" font-size="8" letter-spacing="2.8" fill="'+theme.soft+'">THE WORDS. THE MOMENT. OUR SONG.</text>'+drawBlock(titleBlock,theme.ink,'font-style="italic" data-field="song"')+drawBlock(artistBlock,theme.soft,'data-field="artist"')+defs+'<circle data-lyrics-outer-rule="true" cx="'+circle.cx+'" cy="'+circle.cy+'" r="'+rounded(circle.radius+.75)+'" fill="none" stroke="'+theme.line+'" stroke-width=".4" opacity=".55"/><g data-lyrics-circle="true" data-circle-cx="'+circle.cx+'" data-circle-cy="'+circle.cy+'" data-circle-radius="'+circle.radius+'">'+words+'</g><circle cx="'+photoWell.cx+'" cy="'+photoWell.cy+'" r="'+rounded(photoWell.radius+7)+'" fill="none" stroke="'+theme.line+'" stroke-width=".4"/><circle cx="'+photoWell.cx+'" cy="'+photoWell.cy+'" r="'+rounded(photoWell.radius+3)+'" fill="none" stroke="'+theme.line+'" stroke-width=".65"/><circle cx="'+photoWell.cx+'" cy="'+photoWell.cy+'" r="'+photoWell.radius+'" fill="'+theme.photo+'"/>'+image+qrArt+'<text x="300" y="673" text-anchor="middle" font-family="Arial,sans-serif" font-size="8.5" letter-spacing="1.25" fill="'+theme.soft+'">'+(options.qrSvg?'SCAN TO PLAY OUR SONG':'YOUR SONG, READY TO REPLAY')+'</text>'+drawBlock(namesBlock,theme.ink,'data-field="names"')+'<text x="300" y="725" text-anchor="middle" font-family="Arial,sans-serif" font-size="8.5" letter-spacing="1.3" fill="'+theme.soft+'" data-field="date">'+escape(date)+'</text>'+drawBlock(messageBlock,theme.soft,'font-style="italic" data-field="message"')+'</svg>';
    return {svg,overflowLyrics,placedLyrics,fontSize,regions:result.regions,photo,qr,lines:result.lines,circle,lyricCircle:circle,photoWell};
  }
  return Object.freeze({compose,widthOf});
});
