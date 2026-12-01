/* Printable photo collages. Composition is local, deterministic and preserves the
 * supplied photos. No image generation, remote images or network calls. */
(function(root,factory){
  'use strict';
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.EverOrbitCollageLayout=api;
})(typeof window!=='undefined'?window:globalThis,function(){
  'use strict';
  const AREA=Object.freeze({x:54,y:190,width:492,height:422});
  const escape=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[char]));
  const number=value=>Number(value.toFixed(3));
  function textValue(value,fallback,limit,label){
    if(value===undefined||value===null)value=fallback;
    if(typeof value!=='string')throw new Error(label+' must be text.');
    if(value.length>limit)throw new Error('Keep '+label.toLowerCase()+' within '+limit+' characters.');
    if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/u.test(value)||/[\ud800-\udfff]/u.test(value))throw new Error('Remove unsupported characters from '+label.toLowerCase()+'.');
    return value.replace(/\r\n?/g,'\n').trim();
  }
  function measure(value,size){
    return [...value].reduce((sum,char)=>sum+(/[MW@%]/u.test(char)?1.05:/[ilI.,'’!|:; ]/u.test(char)?.34:/[A-Z]/u.test(char)?.75:/[^\u0000-\u024f]/u.test(char)?1:.6),0)*size;
  }
  function wrap(value,width,size){
    if(!value)return [];
    const lines=[];
    for(const paragraph of value.split('\n')){
      if(!paragraph.trim()){lines.push('');continue;}
      let line='';
      for(let word of paragraph.trim().split(/\s+/u)){
        while(measure(word,size)>width){
          if(line){lines.push(line);line='';}
          const chars=[...word];let end=1;
          while(end<chars.length&&measure(chars.slice(0,end+1).join(''),size)<=width)end++;
          lines.push(chars.slice(0,end).join(''));word=chars.slice(end).join('');
        }
        if(!word)continue;
        if(line&&measure(line+' '+word,size)>width){lines.push(line);line=word;}
        else line+=(line?' ':'')+word;
      }
      if(line)lines.push(line);
    }
    return lines;
  }
  function textBlock(value,options){
    if(!value)return '';
    const {field,x,y,width,height,maxSize,minSize,font,fill,italic}=options;
    let size=maxSize,lines=[];
    for(;size>=minSize;size-=.25){
      lines=wrap(value,width,size);
      if(lines.length*size*1.15<=height+.01)break;
    }
    if(size<minSize)throw new Error('Shorten '+field.replace(/-/g,' ')+' or remove extra line breaks so every word fits the print.');
    const leading=size*1.15,baseline=y+(height-lines.length*leading)/2+size;
    return `<text data-collage-field="${field}" x="${x+width/2}" text-anchor="middle" font-family="${font}" font-size="${number(size)}" fill="${fill}"${italic?' font-style="italic"':''}>`+lines.map((line,index)=>`<tspan x="${x+width/2}" y="${number(baseline+index*leading)}">${escape(line)}</tspan>`).join('')+'</text>';
  }
  function layout(count,mode='grid'){
    if(!Number.isInteger(count)||count<0||count>12)throw new Error('Choose up to 12 photos.');
    if(!['grid','strips','gallery','heart'].includes(mode))throw new Error('Choose a grid, photo strips, gallery or heart layout.');
    const total=count||4,rects=[];
    const add=(x,y,width,height)=>rects.push({x:number(x),y:number(y),width:number(width),height:number(height)});
    if(mode==='gallery'&&total>1){
      const gap=12,heroWidth=AREA.width*.55,sideX=AREA.x+heroWidth+gap,sideWidth=AREA.width-heroWidth-gap;
      add(AREA.x,AREA.y,heroWidth,AREA.height);
      const remaining=total-1,columns=remaining>3?2:1,rows=Math.ceil(remaining/columns);
      const width=(sideWidth-(columns-1)*gap)/columns,height=(AREA.height-(rows-1)*gap)/rows;
      for(let index=0;index<remaining;index++){
        const row=Math.floor(index/columns),column=index%columns,inRow=Math.min(columns,remaining-row*columns);
        add(sideX+(columns-inRow)*(width+gap)/2+column*(width+gap),AREA.y+row*(height+gap),width,height);
      }
    }else if(mode==='heart'&&total>1){
      const patterns={2:[2],3:[2,1],4:[2,1,1],5:[2,2,1],6:[2,3,1],7:[2,3,1,1],8:[2,3,2,1],9:[2,3,3,1],10:[2,4,3,1],11:[2,4,3,1,1],12:[2,4,3,2,1]};
      const rows=patterns[total],columns=Math.max(...rows),cellWidth=AREA.width/columns,cellHeight=AREA.height/rows.length,size=Math.min(cellWidth,cellHeight)-12;
      rows.forEach((inRow,row)=>{
        for(let column=0;column<inRow;column++){
          const centreX=row===0&&inRow===2?AREA.x+AREA.width*(column ? .75 : .25):AREA.x+AREA.width/2+(column-(inRow-1)/2)*cellWidth;
          add(centreX-size/2,AREA.y+(row+.5)*cellHeight-size/2,size,size);
        }
      });
    }else if(mode==='strips'){
      const columns=total===1?1:2,rows=Math.ceil(total/columns),columnGap=22,rowGap=10;
      const width=(AREA.width-columnGap*(columns-1))/columns,height=(AREA.height-rowGap*(rows-1))/rows;
      for(let index=0;index<total;index++){
        const column=Math.floor(index/rows),row=index%rows,inColumn=Math.min(rows,total-column*rows),offset=(rows-inColumn)*(height+rowGap)/2;
        add(AREA.x+column*(width+columnGap),AREA.y+offset+row*(height+rowGap),width,height);
      }
    }else{
      const columns=total===1?1:total<=6?2:3,rows=Math.ceil(total/columns),gap=10;
      const width=(AREA.width-(columns-1)*gap)/columns,height=(AREA.height-(rows-1)*gap)/rows;
      for(let index=0;index<total;index++){
        const row=Math.floor(index/columns),column=index%columns,inRow=Math.min(columns,total-row*columns),offset=(columns-inRow)*(width+gap)/2;
        add(AREA.x+offset+column*(width+gap),AREA.y+row*(height+gap),width,height);
      }
    }
    return rects;
  }
  function placement(photos,mode='grid'){
    if(!Array.isArray(photos)||photos.length>12)throw new Error('Choose up to 12 photos.');
    const rects=layout(photos.length,mode);
    return rects.map((baseRect,index)=>{
      let rect={...baseRect};
      if(['circle','heart'].includes(photoShape(photos[index]?.shape))){
        const size=Math.min(rect.width,rect.height);
        rect={x:number(rect.x+(rect.width-size)/2),y:number(rect.y+(rect.height-size)/2),width:size,height:size};
      }
      const position=photos[index]?.position;
      if(position===undefined)return {...rect};
      if(!position||typeof position!=='object'||Array.isArray(position)||!Number.isFinite(position.x)||!Number.isFinite(position.y))throw new Error('Choose a valid position for photo '+(index+1)+'.');
      return {...rect,x:number(Math.max(AREA.x,Math.min(AREA.x+AREA.width-rect.width,position.x))),y:number(Math.max(AREA.y,Math.min(AREA.y+AREA.height-rect.height,position.y)))};
    });
  }
  function photoShape(value){
    const shape=value===undefined?'rectangle':value;
    if(!['rectangle','rounded','circle','heart'].includes(shape))throw new Error('Choose a rectangular, rounded, circular or heart-shaped photo frame.');
    return shape;
  }
  function shapeMarkup(rect,shape,attributes=''){
    if(shape==='circle')return '<circle cx="'+number(rect.x+rect.width/2)+'" cy="'+number(rect.y+rect.height/2)+'" r="'+number(Math.min(rect.width,rect.height)/2)+'" '+attributes+'/>';
    if(shape==='heart'){
      const size=Math.min(rect.width,rect.height),x=rect.x+(rect.width-size)/2,y=rect.y+(rect.height-size)/2;
      const point=(a,b)=>number(x+a*size)+' '+number(y+b*size);
      return '<path d="M'+point(.5,.23)+'C'+point(.31,-.015)+' '+point(0,.07)+' '+point(0,.35)+'C'+point(0,.59)+' '+point(.26,.8)+' '+point(.5,1)+'C'+point(.74,.8)+' '+point(1,.59)+' '+point(1,.35)+'C'+point(1,.07)+' '+point(.69,-.015)+' '+point(.5,.23)+'Z" '+attributes+'/>';
    }
    return '<rect x="'+rect.x+'" y="'+rect.y+'" width="'+rect.width+'" height="'+rect.height+'"'+(shape==='rounded'?' rx="'+number(Math.min(rect.width,rect.height)*.16)+'"':'')+' '+attributes+'/>';
  }
  function dateText(value){
    const date=textValue(value,'',40,'Date');if(!date)return '';
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw new Error('Choose a valid calendar date.');
    const parsed=new Date(date+'T12:00:00Z');
    if(!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==date)throw new Error('Choose a valid calendar date.');
    return new Intl.DateTimeFormat('en-IE',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(parsed).toUpperCase();
  }
  function photoValue(photo,index){
    if(!photo||typeof photo!=='object'||!/^data:image\/(?:jpeg|png);base64,[A-Za-z0-9+/=\s]+$/u.test(photo.dataUrl||''))throw new Error('Photo '+(index+1)+' needs a locally decoded JPG or PNG image.');
    if(!Number.isFinite(photo.width)||!Number.isFinite(photo.height)||photo.width<=0||photo.height<=0)throw new Error('Photo '+(index+1)+' needs valid image dimensions.');
    return photo;
  }
  function placeholder(rect,index,black){
    // Original illustrated sample spaces; never substitute these for an upload.
    const scene=index%4,x=value=>number(rect.x+rect.width*value),y=value=>number(rect.y+rect.height*value);
    const colors=black?['#798b80','#b79b91','#b7aa88','#7c9198']:['#cdd6c8','#dfc8bf','#e7d9b9','#bfced0'];
    const sun=`<circle cx="${x(.72)}" cy="${y(.24)}" r="${number(Math.min(rect.width,rect.height)*.095)}" fill="#faf0d7"/>`;
    let landscape;
    if(scene===1){
      landscape=`<path d="M${x(.18)} ${y(1)}V${y(.48)}A${number(rect.width*.32)} ${number(rect.height*.31)} 0 0 1 ${x(.82)} ${y(.48)}V${y(1)}Z" fill="${black?'#6c5552':'#b29489'}"/><path d="M${x(.29)} ${y(1)}V${y(.52)}A${number(rect.width*.21)} ${number(rect.height*.22)} 0 0 1 ${x(.71)} ${y(.52)}V${y(1)}Z" fill="${black?'#393d39':'#d6cbb4'}"/><path d="M${x(.29)} ${y(.84)}Q${x(.5)} ${y(.68)} ${x(.71)} ${y(.8)}V${y(1)}H${x(.29)}Z" fill="${black?'#62756a':'#8f9f8a'}"/>`;
    }else if(scene===2){
      landscape=`<path d="M${x(0)} ${y(.48)}Q${x(.45)} ${y(.43)} ${x(1)} ${y(.51)}V${y(1)}H${x(0)}Z" fill="${black?'#657e82':'#9fb6b7'}"/><path d="M${x(0)} ${y(.65)}Q${x(.5)} ${y(.55)} ${x(1)} ${y(.66)}M${x(0)} ${y(.78)}Q${x(.45)} ${y(.69)} ${x(1)} ${y(.79)}" fill="none" stroke="#f6eeda" stroke-width="${number(Math.min(rect.width,rect.height)*.012)}" opacity=".65"/><path d="M${x(0)} ${y(.9)}Q${x(.35)} ${y(.7)} ${x(1)} ${y(.86)}V${y(1)}H${x(0)}Z" fill="${black?'#9a886d':'#c6b08a'}"/>`;
    }else if(scene===3){
      landscape=`<path d="M${x(-.1)} ${y(1)}L${x(.38)} ${y(.35)}L${x(.88)} ${y(1)}Z" fill="${black?'#607475':'#92aaa6'}"/><path d="M${x(.29)} ${y(.47)}L${x(.38)} ${y(.35)}L${x(.48)} ${y(.49)}L${x(.4)} ${y(.46)}Z" fill="#f4edde"/><path d="M${x(.2)} ${y(1)}L${x(.77)} ${y(.48)}L${x(1.2)} ${y(1)}Z" fill="${black?'#3d5758':'#6b8983'}"/>`;
    }else{
      landscape=`<path d="M${x(0)} ${y(.82)}Q${x(.24)} ${y(.29)} ${x(.59)} ${y(.7)}T${x(1.2)} ${y(.64)}V${y(1)}H${x(0)}Z" fill="${black?'#526b5d':'#a2b29a'}"/><path d="M${x(0)} ${y(.95)}Q${x(.47)} ${y(.54)} ${x(1)} ${y(.84)}V${y(1)}H${x(0)}Z" fill="${black?'#354e45':'#718d7a'}"/><path d="M${x(.04)} ${y(.9)}Q${x(.39)} ${y(.61)} ${x(.78)} ${y(.82)}" fill="none" stroke="#e6dec9" stroke-width="${number(Math.min(rect.width,rect.height)*.009)}" opacity=".65"/>`;
    }
    return `<g data-collage-placeholder="true" clip-path="url(#eo-collage-clip-${index})"><rect x="${rect.x}" y="${rect.y}" width="${rect.width}" height="${rect.height}" fill="${colors[scene]}"/>${sun}${landscape}</g>`;
  }
  function render(options={}){
    if(!options||typeof options!=='object'||Array.isArray(options))throw new Error('Choose your collage details.');
    const photos=options.photos===undefined?[]:options.photos;
    if(!Array.isArray(photos)||photos.length>12)throw new Error('Choose up to 12 photos.');
    const palette=options.palette||'cream',mode=options.layout||'grid',fit=options.fit||'contain';
    if(palette!=='cream'&&palette!=='black')throw new Error('Choose a cream or black background.');
    if(fit!=='contain'&&fit!=='cover')throw new Error('Choose whole photos or fill the frames.');
    const title=textValue(options.title,'Our Favourite Moments',80,'Title');
    const names=textValue(options.names,'Emma & Alex',80,'Names');
    const message=textValue(options.message,'A little collection of everything we love.',240,'Message');
    const date=dateText(options.date),black=palette==='black';
    const paper=black?'#080808':'#fbf7ee',ink=black?'#f7f1e8':'#302e2a',muted=black?'#cfc5b7':'#746c61',line=black?'#807465':'#b6a17e',mat=black?'#171717':'#fffdf8';
    const rects=placement(photos,mode);
    const clipped=rects.map((frame,index)=>{
      const inset=mode==='strips'?7:3;
      const shape=photoShape(photos.length?photos[index]?.shape:['rectangle','circle','rounded','heart'][index%4]);
      let rect={x:number(frame.x+inset),y:number(frame.y+inset),width:number(frame.width-inset*2),height:number(frame.height-inset*2)};
      if(shape==='circle'||shape==='heart'){
        const size=Math.min(rect.width,rect.height);
        rect={x:number(rect.x+(rect.width-size)/2),y:number(rect.y+(rect.height-size)/2),width:size,height:size};
      }
      const image=photos.length?photoValue(photos[index],index):null;
      return {frame,rect,image,index,shape};
    });
    const defs='<defs>'+clipped.map(({rect,index,shape})=>'<clipPath id="eo-collage-clip-'+index+'" clipPathUnits="userSpaceOnUse">'+shapeMarkup(rect,shape)+'</clipPath>').join('')+'</defs>';
    const images=clipped.map(({frame,rect,image,index,shape})=>'<g data-collage-slot="'+(index+1)+'" data-collage-photo-index="'+index+'" data-collage-shape="'+shape+'">'+shapeMarkup(frame,shape,'data-collage-frame="true" fill="'+mat+'" stroke="'+(black?'#35312f':'#e2d9ce')+'" stroke-width=".6"')+(image?'<image data-collage-photo="'+(index+1)+'" x="'+rect.x+'" y="'+rect.y+'" width="'+rect.width+'" height="'+rect.height+'" href="'+escape(image.dataUrl)+'" preserveAspectRatio="xMidYMid '+(fit==='cover'?'slice':'meet')+'" clip-path="url(#eo-collage-clip-'+index+')"/>':placeholder(rect,index,black))+'</g>').join('');
    const titleArt=textBlock(title,{field:'title',x:55,y:75,width:490,height:69,maxSize:38,minSize:17,font:'Georgia,serif',fill:ink});
    const namesArt=textBlock(names,{field:'names',x:60,y:149,width:480,height:31,maxSize:14,minSize:11,font:'Arial,sans-serif',fill:muted});
    const messageArt=textBlock(message,{field:'message',x:70,y:629,width:460,height:82,maxSize:17,minSize:10,font:'Georgia,serif',fill:ink,italic:true});
    return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800" role="img" aria-label="Personalised photo collage" data-collage-layout="${mode}" data-collage-photo-count="${photos.length}" data-collage-theme="${palette}" data-artwork-polish="2026-11"><title>${escape(title||'Your photo collage')}</title><desc>${photos.length?'A photo collage made from your supplied pictures.':'Sample collage preview. Upload at least four of your own photos before downloading.'}</desc><rect width="600" height="800" fill="${paper}"/><rect x="30" y="30" width="540" height="740" fill="none" stroke="${line}" stroke-width=".65"/><text x="300" y="59" text-anchor="middle" font-family="Arial,sans-serif" font-size="8.2" fill="${muted}" letter-spacing="2.3">THE LITTLE MOMENTS. ALL TOGETHER.</text>${titleArt}${namesArt}<path d="M54 183H546" fill="none" stroke="${line}" stroke-width=".45" opacity=".5"/>${defs}${images}${messageArt}<path d="M243 721H286M314 721H357" fill="none" stroke="${line}" stroke-width=".65"/><path d="M300 717L304 721L300 725L296 721Z" fill="${line}"/>${date?`<text data-collage-field="date" x="300" y="744" text-anchor="middle" font-family="Arial,sans-serif" font-size="9.5" fill="${muted}" letter-spacing="1.3">${escape(date)}</text>`:''}</svg>`;
  }
  return Object.freeze({render,layout,placement,AREA,area:AREA});
});
