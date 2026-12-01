/* Original birthday newspaper artwork. All dates use UTC Gregorian calendar
 * dates; a 29 February birthday advances on 1 March in a non-leap year.
 * Birth-year history uses the bundled, source-linked historical archive. */
(function(root,factory){
  'use strict';
  const history=typeof module==='object'&&module.exports?require('./birthday-facts.js'):root.EverOrbitBirthdayFacts;
  const api=factory(history);
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.EverOrbitBirthdayPaper=api;
})(typeof window!=='undefined'?window:globalThis,function(history){
  'use strict';
  const DAY=86400000;
  const weekdays=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const months=['January','February','March','April','May','June','July','August','September','October','November','December'];
  const serif='Times New Roman,Times,serif';
  const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[char]));
  const round=value=>Number(value.toFixed(3));
  const limits=Object.freeze({names:80,title:80,headline:110,story1Title:60,story1:700,story2Title:60,story2:700,yearFacts:1100,dedication:220});
  const defaults=Object.freeze({names:'Aoife Murphy',birthDate:'1986-10-01',celebrationDate:'2026-10-01',title:'The Birthday Gazette',story1Title:'The moments that made a life',story1:'The kitchen-table conversations. The adventures. The little kindnesses. Today, we celebrate every story that makes you, you.',story2Title:'A new chapter, with love',story2:'Here is to good company, fresh adventures and many more reasons to gather around the table.',dedication:'With all our love, today and for every chapter still to come.'});
  const palettes={cream:{paper:'#faf7ef',ink:'#282722',muted:'#686255',rule:'#635d50',photo:'#e5dfd1'},black:{paper:'#111210',ink:'#f6efdd',muted:'#d2c9b5',rule:'#b8aa90',photo:'#252720'}};
  // Times-compatible advance widths from the local Liberation Serif fonts.
  // Three percent extra space also accommodates screen font substitution.
  const regular=[.25,.333,.4082,.5,.5,.833,.7778,.1802,.333,.333,.5,.564,.25,.333,.25,.2778,.5,.5,.5,.5,.5,.5,.5,.5,.5,.5,.2778,.2778,.564,.564,.564,.4438,.9209,.7222,.667,.667,.7222,.6108,.5562,.7222,.7222,.333,.3892,.7222,.6108,.8892,.7222,.7222,.5562,.7222,.667,.5562,.6108,.7222,.7222,.9438,.7222,.7222,.6108,.333,.2778,.333,.4692,.5,.333,.4438,.5,.4438,.5,.4438,.333,.5,.5,.2778,.2778,.5,.2778,.7778,.5,.5,.5,.5,.333,.3892,.2778,.5,.5,.7222,.5,.5,.4438,.48,.2002,.48,.541];
  const bold=[.25,.333,.5552,.5,.5,1,.833,.2778,.333,.333,.5,.5698,.25,.333,.25,.2778,.5,.5,.5,.5,.5,.5,.5,.5,.5,.5,.333,.333,.5698,.5698,.5698,.5,.9302,.7222,.667,.7222,.7222,.667,.6108,.7778,.7778,.3892,.5,.7778,.667,.9438,.7222,.7778,.6108,.7778,.7222,.5562,.667,.7222,.7222,1,.7222,.7222,.667,.333,.2778,.333,.5811,.5,.333,.5,.5562,.4438,.5562,.4438,.333,.5,.5562,.2778,.333,.5562,.2778,.833,.5562,.5,.5562,.5562,.4438,.3892,.333,.5562,.5,.7222,.5,.5,.4438,.394,.2202,.394,.52];
  const punctuation={'‘':.333,'’':.333,'“':.5,'”':.5,'–':.5,'—':1,'…':1,'•':.3501,'\u00a0':.25,'œ':.7222,'Œ':1,'ß':.5562,'æ':.7222,'Æ':1};
  function widthOf(value,size,weight='normal'){
    if(weight==='labelled'){
      const colon=String(value).indexOf(':');
      if(colon>=0)return widthOf(String(value).slice(0,colon+1),size,'bold')+widthOf(String(value).slice(colon+1),size,'normal');
    }
    const table=weight==='bold'?bold:regular;
    let units=0;
    for(const char of String(value)){
      if(/\p{Mark}/u.test(char))continue;
      const base=char.normalize('NFD')[0],code=base.codePointAt(0);
      units+=Object.prototype.hasOwnProperty.call(punctuation,char)?punctuation[char]:code>=32&&code<=126?table[code-32]:1.3;
    }
    return units*size*1.03;
  }
  function string(value,maximum,label){
    const result=String(value??'');
    if(result.length>maximum)throw new Error(`${label} must be within ${maximum} characters.`);
    if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/u.test(result)||/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/u.test(result))throw new Error(`${label} contains an unsupported character.`);
    return result;
  }
  function date(value,label){
    if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/u.test(value))throw new Error(`${label} must be a valid date in YYYY-MM-DD format.`);
    const [year,month,day]=value.split('-').map(Number),result=new Date(Date.UTC(year,month-1,day));
    if(year<1800||year>2200||result.getUTCFullYear()!==year||result.getUTCMonth()!==month-1||result.getUTCDate()!==day)throw new Error(`${label} must be a real calendar date between 1800 and 2200.`);
    return result;
  }
  function dates(options={}){
    const birth=date(options.birthDate===undefined?defaults.birthDate:options.birthDate,'Birth date');
    const celebration=date(options.celebrationDate===undefined?defaults.celebrationDate:options.celebrationDate,'Celebration date');
    const now=new Date(),today=Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate());
    if(birth.getTime()>today)throw new Error('Birth date cannot be in the future.');
    if(celebration<birth)throw new Error('Celebration date cannot be before the birth date.');
    return {birth,celebration};
  }
  function info(options={}){
    const {birth,celebration}=dates(options);
    // Calendar comparison intentionally treats 29 February as 1 March in
    // non-leap years, rather than silently switching policies with timezone.
    let age=celebration.getUTCFullYear()-birth.getUTCFullYear();
    if(celebration.getUTCMonth()<birth.getUTCMonth()||(celebration.getUTCMonth()===birth.getUTCMonth()&&celebration.getUTCDate()<birth.getUTCDate()))age--;
    return {age,birthYear:birth.getUTCFullYear(),dayOfWeek:weekdays[birth.getUTCDay()],daysAlive:Math.round((celebration-birth)/DAY)};
  }
  function factsForYear(value){
    if(!history?.forYear)throw new Error('The birth-year records could not load. Refresh and try again.');
    return history.forYear(value);
  }
  function ordinal(value){
    const last=value%100;
    return String(value)+(last>=11&&last<=13?'TH':value%10===1?'ST':value%10===2?'ND':value%10===3?'RD':'TH');
  }
  function fullDate(value,withWeekday=false){return (withWeekday?weekdays[value.getUTCDay()]+', ':'')+value.getUTCDate()+' '+months[value.getUTCMonth()]+' '+value.getUTCFullYear();}
  function linesFor(value,width,size,weight){
    const lines=[];
    for(const paragraph of value.replace(/\r\n?/gu,'\n').split('\n')){
      if(!paragraph.trim()){lines.push('');continue;}
      let line='';
      for(const word of paragraph.trim().split(/\s+/u)){
        if(line&&widthOf(line+' '+word,size,weight)<=width){line+=' '+word;continue;}
        if(line){lines.push(line);line='';}
        let part='';
        for(const char of word){
          if(widthOf(part+char,size,weight)>width){
            if(!part)return null;
            lines.push(part);part='';
          }
          part+=char;
        }
        line=part;
      }
      if(line)lines.push(line);
    }
    return lines;
  }
  function fit(value,box,maximum,minimum,label,options={}){
    const weight=options.labelled?'labelled':options.bold?'bold':'normal',leading=options.leading||1.24;
    for(let size=maximum;size>=minimum-.001;size-=.25){
      const lines=linesFor(value,box.width,size,weight);
      const used=lines?size*1.24+Math.max(0,lines.length-1)*size*leading:Infinity;
      if(lines&&used<=box.height+.001){
        const top=box.y+(options.centerY?(box.height-used)/2:0);
        return {box,size,weight,leading,lines:lines.map((text,index)=>({text,x:options.center?box.x+box.width/2:box.x,y:round(top+size+index*size*leading)}))};
      }
    }
    throw new Error(`Shorten ${label} so every word fits at a readable size.`);
  }
  function draw(block,ink,field,options={}){
    const region=`data-field="${field}" data-region-x="${block.box.x}" data-region-y="${block.box.y}" data-region-width="${block.box.width}" data-region-height="${block.box.height}"`;
    return `<g ${region}>`+block.lines.filter(line=>line.text).map(line=>{
      const colon=block.weight==='labelled'?line.text.indexOf(':'):-1;
      // Position the value explicitly: SVG engines differ in how they collapse
      // whitespace between adjacent text spans with different font weights.
      const prefix=colon>=0?line.text.slice(0,colon+1):'';
      const valueX=colon>=0?round(line.x+widthOf(prefix+' ',block.size,'bold')):line.x;
      const content=colon>=0?`<tspan font-weight="bold">${escape(prefix)}\u00a0</tspan><tspan x="${valueX}">${escape(line.text.slice(colon+1).replace(/^ /u,''))}</tspan>`:escape(line.text);
      return `<text data-birthday-line="true"${colon>=0?' data-birthday-label="true"':''} x="${line.x}" y="${line.y}" font-family="${serif}" font-size="${block.size}" font-weight="${block.weight==='labelled'?'normal':block.weight}" text-anchor="${options.center?'middle':'start'}" fill="${ink}">${content}</text>`;
    }).join('')+'</g>';
  }
  function render(options={}){
    const computed=info(options),{birth,celebration}=dates(options),yearRecord=factsForYear(computed.birthYear);
    const text={};
    for(const key of Object.keys(limits)){
      const fallback=key==='headline'?`HAPPY ${ordinal(computed.age)} BIRTHDAY`:key==='yearFacts'?yearRecord.facts:defaults[key]||'';
      text[key]=string(options[key]===undefined?fallback:options[key],limits[key],key.replace(/([A-Z])/gu,' $1').replace(/^./u,char=>char.toUpperCase()));
    }
    const theme=palettes[options.palette]||palettes.cream;
    const photos=options.photos===undefined?[]:options.photos;
    if(!Array.isArray(photos)||photos.length>1)throw new Error('Choose one photograph for the birthday newspaper.');
    const photo=photos[0];
    if(photo&&(!photo.dataUrl||typeof photo.dataUrl!=='string'||!/^data:image\/(?:png|jpe?g);base64,[A-Za-z0-9+/=\s]+$/iu.test(photo.dataUrl)))throw new Error('Choose a supported PNG or JPEG photograph for the birthday newspaper.');
    if(photo&&(photo.width!==undefined||photo.height!==undefined)&&!(Number.isFinite(Number(photo.width))&&Number(photo.width)>0&&Number.isFinite(Number(photo.height))&&Number(photo.height)>0))throw new Error('The photograph needs valid width and height.');
    const blocks={
      title:fit(text.title,{x:34,y:30,width:532,height:46},39,19,'the newspaper title',{center:true,centerY:true,bold:true,leading:1.08}),
      headline:fit(text.headline,{x:34,y:116,width:532,height:102},51,23,'the birthday headline',{center:true,centerY:true,bold:true,leading:1.03}),
      names:fit(text.names,{x:34,y:223,width:532,height:28},20,11,'the name',{center:true,centerY:true,bold:true,leading:1.08}),
      yearFacts:fit(text.yearFacts,{x:306,y:351,width:256,height:309},11.5,9.5,'the year facts',{leading:1.29,labelled:true}),
      story1Title:fit(text.story1Title,{x:34,y:533,width:250,height:35},19,11,'the first story title',{bold:true,leading:1.08}),
      story1:fit(text.story1,{x:34,y:573,width:250,height:49},11,9.5,'the first story',{leading:1.24}),
      story2Title:fit(text.story2Title,{x:34,y:630,width:250,height:31},18,11,'the second story title',{bold:true,leading:1.08}),
      story2:fit(text.story2,{x:34,y:665,width:250,height:34},11,9.5,'the second story',{leading:1.15}),
      dedication:fit(text.dedication,{x:42,y:718,width:516,height:37},12.5,9.5,'the dedication',{center:true,centerY:true,leading:1.22})
    };
    const sourceLabel=text.yearFacts===yearRecord.facts?yearRecord.sourceLabel:'Your personal year notes';
    const source=fit(sourceLabel,{x:306,y:670,width:256,height:29},8,7.5,'the source note',{leading:1.2});
    const rule=(y,strong=false)=>`<path d="M34 ${y}H566" fill="none" stroke="${theme.rule}" stroke-width="${strong?1.8:.65}"/>`;
    const small=(value,x,y,anchor='start',size=8)=>`<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="${serif}" font-size="${size}" fill="${theme.muted}">${escape(value)}</text>`;
    const photoMarkup=photo?`<image data-birthday-photo="true" data-photo="true" x="34" y="266" width="250" height="234" href="${escape(photo.dataUrl)}" preserveAspectRatio="${options.photoFit==='cover'?'xMidYMid slice':'xMidYMid meet'}" clip-path="url(#eo-birthday-photo)"/>`:`<g data-photo-placeholder="true" clip-path="url(#eo-birthday-photo)"><rect x="34" y="266" width="250" height="234" fill="${theme.photo}"/><circle cx="221" cy="315" r="23" fill="${theme.paper}" opacity=".8"/><path d="M34 433Q94 361 159 416T284 399V500H34Z" fill="${theme.rule}" opacity=".13"/><path d="M34 477Q104 405 172 453T284 438V500H34Z" fill="${theme.rule}" opacity=".2"/><path d="M58 451Q118 421 178 439T267 430" fill="none" stroke="${theme.paper}" stroke-width="1" opacity=".65"/><rect x="56" y="347" width="206" height="69" fill="${theme.paper}" opacity=".9"/><text x="159" y="375" text-anchor="middle" font-family="${serif}" font-size="16" fill="${theme.muted}">Your favourite photograph</text><text x="159" y="397" text-anchor="middle" font-family="${serif}" font-size="9" fill="${theme.muted}">A face. A moment. A story to keep.</text></g>`;
    const birthCaption=fit('BORN '+fullDate(birth,true).toUpperCase(),{x:34,y:506,width:250,height:15},8.5,7.5,'the birth date',{center:true,leading:1});
    const lifeline=`${computed.daysAlive.toLocaleString('en-IE')} DAYS OF STORIES · ${computed.age} YEARS TO CELEBRATE`;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800" role="img" aria-label="Personal birthday newspaper for ${escape(text.names)}" data-birthday-paper="true" data-birth-year="${computed.birthYear}" data-age="${computed.age}" data-days-alive="${computed.daysAlive}"${options.palette==='black'?' data-artwork-theme="black"':''}><title>${escape(text.title)} — ${escape(text.names)}</title><desc>An original birthday edition with your photograph, personal stories and ${computed.birthYear} year notes. Age and lifetime are calculated to ${escape(fullDate(celebration))}. A leap-day birthday advances on 1 March in non-leap years.</desc><defs><clipPath id="eo-birthday-photo"><rect x="34" y="266" width="250" height="234"/></clipPath></defs><rect width="600" height="800" fill="${theme.paper}"/><rect x="22" y="20" width="556" height="760" fill="none" stroke="${theme.rule}" stroke-width=".6"/><path d="M28 53V26H55M545 26H572V53M28 747V774H55M545 774H572V747" fill="none" stroke="${theme.rule}" stroke-width=".35"/>${draw(blocks.title,theme.ink,'title',{center:true})}${rule(82,true)}${rule(86)}${small('EST. '+computed.birthYear,34,101)}${small(fullDate(celebration,true).toUpperCase(),300,101,'middle',8)}${small('BIRTHDAY EDITION',566,101,'end')}${rule(108)}${draw(blocks.headline,theme.ink,'headline',{center:true})}${draw(blocks.names,theme.ink,'names',{center:true})}${rule(258,true)}<rect x="30" y="262" width="258" height="242" fill="none" stroke="${theme.rule}" stroke-width=".35"/><rect x="34" y="266" width="250" height="234" fill="${theme.photo}"/>${photoMarkup}<rect x="34" y="266" width="250" height="234" fill="none" stroke="${theme.rule}" stroke-width=".65"/>${draw(birthCaption,theme.muted,'birthDate',{center:true})}<path d="M295 266V699" stroke="${theme.rule}" stroke-width=".65"/>${small('THE YEAR WAS',434,281,'middle',10)}<text data-field="birthYear" x="434" y="331" text-anchor="middle" font-family="${serif}" font-size="49" font-weight="bold" fill="${theme.ink}">${computed.birthYear}</text><path d="M306 340H562" stroke="${theme.rule}" stroke-width=".65"/>${draw(blocks.yearFacts,theme.ink,'yearFacts')}${draw(source,theme.muted,'sources')}<path d="M34 527H284M34 530H284" stroke="${theme.rule}" stroke-width=".5"/>${draw(blocks.story1Title,theme.ink,'story1Title')}${draw(blocks.story1,theme.ink,'story1')}<path d="M34 626H284" stroke="${theme.rule}" stroke-width=".65"/>${draw(blocks.story2Title,theme.ink,'story2Title')}${draw(blocks.story2,theme.ink,'story2')}${rule(708)}${draw(blocks.dedication,theme.ink,'dedication',{center:true})}${rule(762,true)}${small(lifeline,300,773,'middle',8)}</svg>`;
  }
  return Object.freeze({render,info,factsForYear,limits,defaults,widthOf});
});
