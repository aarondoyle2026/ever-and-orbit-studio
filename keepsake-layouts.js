/* Original personal keepsakes. All composition and embedded photos stay local. */
(function(root,factory){
  'use strict';
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.EverOrbitKeepsakeLayouts=api;
})(typeof window!=='undefined'?window:globalThis,function(){
  'use strict';
  const limits=Object.freeze({names:80,date:40,title:80,word:24,pronunciation:60,definition:600,dedication:180,quote:120});
  const defaults=Object.freeze({
    'wedding-wishes':Object.freeze({word:'Mr & Mrs',names:'Emma & Alex',date:'2024-06-14',title:'A lifetime of little yeses.',dedication:'With love for all the days ahead.'}),
    'dad-definition':Object.freeze({word:'DAD',names:'For all our favourite memories',pronunciation:'noun',definition:'A familiar voice, a patient hand and someone who makes the everyday feel like an adventure.',dedication:'For all the moments you made ours.'}),
    'friend-definition':Object.freeze({word:'Best friend',names:'Lily & Sophia',pronunciation:'noun',quote:'The best days are the ones we share.',definition:'The person who knows the stories behind your favourite photos, finds the laughter in an ordinary day, and always leaves room for you.',dedication:'Here’s to every chapter still to come.'}),
    'gra-definition':Object.freeze({word:'grá',names:'Ciara & Seán',pronunciation:'[graw] · Irish',definition:'Love. Found in the smallest gestures, the steady kindness, and the life we choose to share.',dedication:'Our favourite place is together.'})
  });
  const photoCounts=Object.freeze({'wedding-wishes':0,'dad-definition':6,'friend-definition':8,'gra-definition':1});
  const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
  const num=value=>Number(value.toFixed(3));
  function clean(value,key,fallback=''){
    if(value===undefined||value===null)value=fallback;
    if(typeof value!=='string')throw new Error('Your '+key+' must be text.');
    if(value.length>limits[key])throw new Error('Keep '+key+' within '+limits[key]+' characters.');
    if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/u.test(value)||/[\ud800-\udfff]/u.test(value))throw new Error('Remove unsupported characters from '+key+'.');
    return value.replace(/\r\n?/g,'\n').trim().normalize('NFC');
  }
  // Maximum advances across the four regular/italic print fonts, in em units.
  // Extra room covers screen-font differences and italic overhang. Accents use
  // their base letter; uncommon glyphs use a deliberately generous advance.
  const advances=[.278,.334,.42,.557,.557,.89,.778,.214,.334,.334,.5,.675,.278,.334,.278,.278,.557,.557,.557,.557,.557,.557,.557,.557,.557,.557,.334,.334,.675,.675,.675,.557,1.016,.723,.667,.723,.723,.667,.611,.778,.723,.334,.5,.723,.611,.89,.723,.778,.667,.778,.723,.667,.611,.723,.723,.944,.723,.723,.611,.39,.278,.39,.47,.557,.334,.557,.557,.5,.557,.557,.334,.557,.557,.278,.278,.5,.278,.834,.557,.557,.557,.557,.39,.5,.278,.557,.5,.723,.5,.5,.5,.48,.275,.48,.584];
  function measure(value,size){
    let width=0;
    for(const c of value.normalize('NFD')){
      const code=c.codePointAt(0);
      width+=code>=32&&code<=126?advances[code-32]:/[\u0300-\u036f]/u.test(c)?0:/[‘’]/u.test(c)?.334:/[“”]/u.test(c)?.5:c==='—'?1:c==='–'?.6:c==='·'?.334:1.5;
    }
    return (width*1.08+(value ? .18 : 0))*size;
  }
  function wrap(text,width,size){
    const lines=[];
    for(const paragraph of text.split('\n')){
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
        if(line&&measure(line+' '+word,size)>width){lines.push(line);line=word;}else line+=(line?' ':'')+word;
      }
      if(line)lines.push(line);
    }
    return lines;
  }
  function text(text,field,box,theme,options={}){
    if(!text)return '';
    const max=options.max||18,min=options.min||10,leading=options.leading||1.2;
    let size=max,lines=[];
    for(;size>=min-.01;size-=.25){lines=wrap(text,box.width,size);if(lines.length*size*leading<=box.height+.01)break;}
    if(size<min-.01)throw new Error('Shorten '+field.replace(/-/g,' ')+' or remove extra line breaks so every word fits the print.');
    const align=options.align||'left',x=align==='middle'?box.x+box.width/2:box.x;
    const first=box.y+(options.valign==='top'?0:(box.height-lines.length*size*leading)/2)+size*.95;
    return '<text data-keepsake-field="'+field+'" data-keepsake-box="'+[box.x,box.y,box.width,box.height].join(' ')+'" x="'+x+'" text-anchor="'+(align==='middle'?'middle':'start')+'" font-family="'+(options.sans?'Arial,sans-serif':'Georgia,serif')+'" font-size="'+num(size)+'" fill="'+(options.soft?theme.soft:theme.ink)+'"'+(options.italic?' font-style="italic"':'')+(options.tracking?' letter-spacing="'+options.tracking+'"':'')+'>'+lines.map((line,index)=>'<tspan x="'+x+'" y="'+num(first+index*size*leading)+'">'+escape(line)+'</tspan>').join('')+'</text>';
  }
  function date(value){
    if(!value)return '';
    if(!/^\d{4}-\d{2}-\d{2}$/.test(value))throw new Error('Choose a valid calendar date.');
    const d=new Date(value+'T12:00:00Z');
    if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==value)throw new Error('Choose a valid calendar date.');
    return new Intl.DateTimeFormat('en-IE',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(d).toUpperCase();
  }
  function heart(cx,cy,size,theme,filled=false){
    return '<path d="M'+cx+' '+(cy+size*.47)+'C'+(cx-size*.9)+' '+(cy-size*.08)+' '+(cx-size*.52)+' '+(cy-size*.68)+' '+cx+' '+(cy-size*.25)+'C'+(cx+size*.52)+' '+(cy-size*.68)+' '+(cx+size*.9)+' '+(cy-size*.08)+' '+cx+' '+(cy+size*.47)+'Z" fill="'+(filled?theme.line:'none')+'" stroke="'+theme.line+'" stroke-width="'+(size>25?'1.7':'1')+'" stroke-linejoin="round"/>';
  }
  function diamond(x,y,theme,size=3){return '<path d="M'+x+' '+(y-size)+'L'+(x+size)+' '+y+'L'+x+' '+(y+size)+'L'+(x-size)+' '+y+'Z" fill="'+theme.line+'"/>';}
  function weddingSprigs(theme){
    let art='<g fill="none" stroke="'+theme.line+'" stroke-width=".8" stroke-linecap="round"><path d="M240 357C221 331 220 288 244 266M360 357C379 331 380 288 356 266"/>';
    for(const [x,y,a]of [[235,340,-35],[229,323,-65],[230,304,-90],[236,285,-115]]){
      art+='<ellipse cx="'+x+'" cy="'+y+'" rx="4" ry="10" transform="rotate('+a+' '+x+' '+y+')"/><ellipse cx="'+(600-x)+'" cy="'+y+'" rx="4" ry="10" transform="rotate('+(-a)+' '+(600-x)+' '+y+')"/>';
    }
    return art+'</g>';
  }
  function illustration(box,index,theme){
    // Original tonal landscapes make sample spaces feel like a curated gallery.
    // They remain explicitly identified as illustrations, never customer photos.
    const palettes=[['#e7dfcf','#a8b1a1','#677f73'],['#ead9cc','#c4a28f','#986f63'],['#e1dedc','#b0a8b4','#7f798c'],['#dce3e1','#a6b7ba','#718b92']];
    const c=palettes[index%palettes.length],x=box.x,y=box.y,w=box.width,h=box.height;
    const p=(a,b)=>num(x+a*w)+' '+num(y+b*h);
    let art='<g data-keepsake-placeholder="true"><rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+c[0]+'"/><circle cx="'+num(x+w*.72)+'" cy="'+num(y+h*.25)+'" r="'+num(Math.min(w,h)*.105)+'" fill="#f9efda"/><path d="M'+p(0,.63)+'Q'+p(.27,.35)+' '+p(.56,.6)+'T'+p(1.08,.49)+'V'+num(y+h)+'H'+x+'Z" fill="'+c[1]+'"/><path d="M'+p(-.08,.93)+'Q'+p(.33,.57)+' '+p(.66,.85)+'T'+p(1.15,.74)+'V'+num(y+h)+'H'+x+'Z" fill="'+c[2]+'"/>';
    art+='<path d="M'+p(.02,.72)+'Q'+p(.28,.62)+' '+p(.48,.7)+'T'+p(.99,.64)+'M'+p(.08,.78)+'Q'+p(.34,.7)+' '+p(.58,.76)+'" fill="none" stroke="#fbf7ee" stroke-width=".7" opacity=".45"/>';
    if(index%3===0)art+='<g fill="'+c[2]+'"><circle cx="'+num(x+w*.38)+'" cy="'+num(y+h*.54)+'" r="'+num(Math.min(w,h)*.031)+'"/><path d="M'+p(.34,.75)+'L'+p(.35,.59)+'Q'+p(.38,.56)+' '+p(.41,.59)+'L'+p(.43,.75)+'Z"/><circle cx="'+num(x+w*.48)+'" cy="'+num(y+h*.55)+'" r="'+num(Math.min(w,h)*.03)+'"/><path d="M'+p(.44,.75)+'L'+p(.45,.6)+'Q'+p(.48,.57)+' '+p(.51,.6)+'L'+p(.54,.75)+'Z"/></g>';
    return art+'</g>';
  }
  function validatePhoto(item,index){
    if(!item||typeof item!=='object'||Array.isArray(item)||!Number.isSafeInteger(item.width)||!Number.isSafeInteger(item.height)||item.width<=0||item.height<=0)throw new Error('Photo '+(index+1)+' needs a locally opened JPG or PNG image with valid dimensions.');
    const match=typeof item.dataUrl==='string'&&item.dataUrl.match(/^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=\s]+)$/u);
    if(!match)throw new Error('Photo '+(index+1)+' needs a locally opened JPG or PNG image.');
    const encoded=match[2].replace(/\s/g,'');
    if(!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/u.test(encoded)||encoded.length<32)throw new Error('Open photo '+(index+1)+' again as a JPG or PNG image.');
    // Inspect only the signature. The studio supplies decoded, locally opened
    // images; this check also prevents a mislabeled SVG or arbitrary data URI.
    const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/',bytes=[];
    for(let offset=0;offset<16;offset+=4){const value=(alphabet.indexOf(encoded[offset])<<18)|(alphabet.indexOf(encoded[offset+1])<<12)|(alphabet.indexOf(encoded[offset+2])<<6)|alphabet.indexOf(encoded[offset+3]);bytes.push((value>>>16)&255,(value>>>8)&255,value&255);}
    const valid=match[1]==='png'?[137,80,78,71,13,10,26,10].every((value,offset)=>bytes[offset]===value):bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
    if(!valid)throw new Error('Open photo '+(index+1)+' again as a JPG or PNG image.');
  }
  function photo(box,item,index,theme,fit){
    const clip='keepsake-photo-'+index;
    const border='<rect x="'+box.x+'" y="'+box.y+'" width="'+box.width+'" height="'+box.height+'" fill="'+theme.mat+'" stroke="'+theme.line+'" stroke-width=".45"/>';
    let contents;
    if(item!==undefined){
      contents='<image data-keepsake-photo="'+(index+1)+'" x="'+box.x+'" y="'+box.y+'" width="'+box.width+'" height="'+box.height+'" href="'+escape(item.dataUrl)+'" preserveAspectRatio="xMidYMid '+(fit==='cover'?'slice':'meet')+'"/>';
    }else contents=illustration(box,index,theme);
    return '<g data-keepsake-slot="'+(index+1)+'"><defs><clipPath id="'+clip+'"><rect x="'+box.x+'" y="'+box.y+'" width="'+box.width+'" height="'+box.height+'"/></clipPath></defs>'+border+'<g clip-path="url(#'+clip+')">'+contents+'</g></g>';
  }
  function definitionFields(d,theme,wordY=566){
    return text(d.word,'word',{x:54,y:wordY,width:492,height:45},theme,{max:44,min:18})+
      text(d.pronunciation,'pronunciation',{x:56,y:wordY+48,width:488,height:19},theme,{max:11,min:9,sans:true,soft:true})+
      '<path d="M54 '+(wordY+75)+'H546" stroke="'+theme.line+'" stroke-width=".6"/>'+diamond(546,wordY+75,theme,2)+
      text(d.definition,'definition',{x:54,y:wordY+85,width:492,height:88},theme,{max:14,min:9.5,valign:'top'})+
      text(d.dedication,'dedication',{x:54,y:wordY+180,width:492,height:27},theme,{max:12,min:9,italic:true});
  }
  function render(id,options={}){
    if(!Object.hasOwn(defaults,id))throw new Error('Choose a supported keepsake design.');
    if(!options||typeof options!=='object'||Array.isArray(options))throw new Error('Choose your keepsake details.');
    const palette=options.palette||'cream';if(palette!=='cream'&&palette!=='black')throw new Error('Choose a cream or black background.');
    const theme=palette==='black'?{paper:'#080808',ink:'#f7f1e8',soft:'#d7cbbc',line:'#b99f7b',mat:'#191919'}:{paper:'#fbf7ee',ink:'#302b2a',soft:'#776d68',line:'#bda783',mat:'#fffdf8'};
    const d={};for(const key of Object.keys(limits))d[key]=clean(options[key],key,defaults[id][key]||'');
    const photos=options.photos===undefined?[]:options.photos,needed=photoCounts[id];
    if(!Array.isArray(photos))throw new Error('Choose your photos.');
    if(photos.length>needed)throw new Error(needed?'Choose '+needed+' photo'+(needed===1?'':'s')+' for this design.':'This design does not use photos.');
    for(let index=0;index<photos.length;index++)validatePhoto(photos[index],index);
    const fit=options.photoFit||'contain';if(!['contain','cover'].includes(fit))throw new Error('Choose whole-photo or fill framing.');
    let art='';
    if(id==='wedding-wishes'){
      art='<path d="M223 78H284M316 78H377" stroke="'+theme.line+'" stroke-width=".65"/>'+diamond(300,78,theme,4)+
        text(d.names,'names',{x:70,y:105,width:460,height:62},theme,{max:30,min:13,align:'middle'})+
        text(date(d.date),'date',{x:70,y:176,width:460,height:25},theme,{max:11,min:9,align:'middle',sans:true,soft:true,tracking:1.1})+
        weddingSprigs(theme)+heart(300,315,69,theme)+
        text(d.word,'word',{x:75,y:365,width:450,height:110},theme,{max:84,min:28,align:'middle',italic:true})+
        '<path d="M106 490C153 475 191 500 235 489S302 483 347 490S442 480 494 490" fill="none" stroke="'+theme.ink+'" stroke-width="1.05" stroke-linecap="round"/>'+
        text(d.title,'title',{x:65,y:532,width:470,height:69},theme,{max:25,min:12,align:'middle',italic:true})+
        text(d.dedication,'dedication',{x:85,y:635,width:430,height:88},theme,{max:14,min:10,align:'middle',sans:true,soft:true});
    }else if(id==='gra-definition'){
      art=text(d.names,'names',{x:60,y:44,width:480,height:28},theme,{max:13,min:10,align:'middle',soft:true})+
        '<rect x="176" y="82" width="248" height="316" fill="none" stroke="'+theme.line+'" stroke-width=".55"/>'+
        photo({x:184,y:90,width:232,height:300},photos[0],0,theme,fit)+heart(292,409,7,theme,true)+heart(307,413,4,theme,true)+
        text(d.word,'word',{x:64,y:434,width:472,height:71},theme,{max:75,min:25})+
        text(d.pronunciation,'pronunciation',{x:66,y:510,width:468,height:22},theme,{max:13,min:9,sans:true,soft:true})+
        '<path d="M64 543H536" stroke="'+theme.line+'" stroke-width="1"/>'+
        text(d.definition,'definition',{x:64,y:556,width:472,height:125},theme,{max:20,min:11,valign:'top'})+
        text(d.dedication,'dedication',{x:64,y:705,width:472,height:55},theme,{max:14,min:10,italic:true});
    }else{
      art=text(d.names,'names',{x:54,y:43,width:492,height:28},theme,{max:12,min:9,align:'middle',soft:true});
      const step=166,size=158,startX=55,startY=85,letters=[...'DAD'];
      let photoIndex=0;
      for(let row=0;row<3;row++)for(let column=0;column<3;column++){
        const box={x:startX+column*step,y:startY+row*154,width:size,height:146};
        if(id==='dad-definition'&&row===column){
          art+='<rect x="'+box.x+'" y="'+box.y+'" width="'+box.width+'" height="'+box.height+'" fill="'+theme.mat+'"/>'+text(letters[row].toUpperCase(),'letter-'+row,{...box,x:box.x+12,width:box.width-24},theme,{max:109,min:32,align:'middle'});
        }else if(id==='friend-definition'&&row===1&&column===1){
          art+='<rect x="'+box.x+'" y="'+box.y+'" width="'+box.width+'" height="'+box.height+'" fill="'+(palette==='black'?'#2a2327':'#ead9da')+'"/>'+
            '<path d="'+Array.from({length:10},(_,index)=>'M'+(box.x+7+index*16)+' '+box.y+'V'+(box.y+box.height)).join('')+'" stroke="'+theme.paper+'" stroke-width="2" opacity=".32"/>'+
            '<path d="M'+(box.x+15)+' '+(box.y+8)+'V'+(box.y+box.height-8)+'M'+(box.x+box.width-15)+' '+(box.y+8)+'V'+(box.y+box.height-8)+'" stroke="'+theme.line+'" stroke-width=".55" opacity=".6"/>'+text(d.quote,'quote',{x:box.x+22,y:box.y+12,width:box.width-44,height:box.height-24},theme,{max:20,min:9,align:'middle',italic:true});
        }else{art+=photo(box,photos[photoIndex],photoIndex,theme,fit);photoIndex++;}
      }
      art+=definitionFields(d,theme,552);
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800" role="img" aria-label="Personalised '+escape(id.replace(/-/g,' '))+' print" data-keepsake-design="'+id+'" data-keepsake-theme="'+palette+'"><title>'+escape(d.word||d.title||'Your keepsake')+' — '+escape(d.names)+'</title><desc>'+((photos.length<needed)?'Sample photo spaces are illustrations. Add your own photos before downloading.':'A personal keepsake made with your own words and supplied photographs.')+'</desc><rect width="600" height="800" fill="'+theme.paper+'"/><rect x="25" y="25" width="550" height="750" fill="none" stroke="'+theme.line+'" stroke-width=".65"/><path d="M36 66V36H66M534 36H564V66M36 734V764H66M534 764H564V734" fill="none" stroke="'+theme.line+'" stroke-width=".4" opacity=".55"/>'+art+'</svg>';
  }
  return Object.freeze({render,defaults,limits,photoCounts});
});
