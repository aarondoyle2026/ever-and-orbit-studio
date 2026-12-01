/* Shared paper colour and physical-page geometry for PDF and browser printing. */
(function(root,factory){
 'use strict';const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 root.EverOrbitPaper=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const MM=72/25.4;
 const formats=Object.freeze({
  a4:Object.freeze({widthMm:210,heightMm:297,marginMm:12}),
  '5x7':Object.freeze({widthMm:127,heightMm:177.8,marginMm:5}),
  'a4-landscape':Object.freeze({widthMm:297,heightMm:210,marginMm:12}),
  'a3-landscape':Object.freeze({widthMm:420,heightMm:297,marginMm:0}),
  'a5-card':Object.freeze({widthMm:297,heightMm:210,marginMm:0})
 });
 function attributes(tag){
  const result={};for(const match of tag.matchAll(/([\w:-]+)\s*=\s*(["'])([\s\S]*?)\2/g))result[match[1].toLowerCase()]=match[3];return result;
 }
 function solidColor(value){
  const color=String(value||'').trim().toLowerCase();
  if(/^#[\da-f]{6}$/.test(color))return color;
  if(/^#[\da-f]{3}$/.test(color))return '#'+color.slice(1).replace(/./g,x=>x+x);
  if(color==='white')return '#ffffff';if(color==='black')return '#000000';
  const rgb=color.match(/^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/);
  return rgb&&rgb.slice(1).every(x=>Number(x)<=255)?'#'+rgb.slice(1).map(x=>Number(x).toString(16).padStart(2,'0')).join(''):null;
 }
 function number(value,fallback=0){return value===undefined?fallback:/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:px|pt)?$/.test(value)?parseFloat(value):NaN;}
 function colorForSvg(svg){
  if(typeof svg!=='string')return '#ffffff';
  const stack=[];let bounds;
  const tags=svg.matchAll(/<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<\/?[\w:-]+\b(?:[^>"']|"[^"]*"|'[^']*')*>/g);
  for(const entry of tags){
   const tag=entry[0];if(tag.startsWith('<!--')||tag.startsWith('<?'))continue;
   const match=tag.match(/^<(\/?)([\w:-]+)/);if(!match)continue;
   const name=match[2].split(':').pop().toLowerCase();
   if(match[1]){stack.pop();continue;}
   const attr=attributes(tag);
   if(name==='svg'&&stack.length===0){
    const box=String(attr.viewbox||'').trim().split(/[\s,]+/).map(Number);
    bounds=box.length===4&&box.every(Number.isFinite)&&box[2]>0&&box[3]>0?box:[0,0,number(attr.width),number(attr.height)];
   }else if(name==='rect'&&stack.length===1&&stack[0]==='svg'&&bounds){
    const style={};for(const pair of String(attr.style||'').split(';')){const colon=pair.indexOf(':');if(colon>0)style[pair.slice(0,colon).trim().toLowerCase()]=pair.slice(colon+1).trim();}
    const color=solidColor(style.fill||attr.fill||'black');
    const x=number(attr.x),y=number(attr.y),width=attr.width==='100%'?bounds[2]:number(attr.width),height=attr.height==='100%'?bounds[3]:number(attr.height);
    const opaque=Number(style.opacity||attr.opacity||1)===1&&Number(style['fill-opacity']||attr['fill-opacity']||1)===1;
    if(color&&opaque&&!attr.transform&&!attr['clip-path']&&!attr.mask&&x<=bounds[0]+1e-6&&y<=bounds[1]+1e-6&&x+width>=bounds[0]+bounds[2]-1e-6&&y+height>=bounds[1]+bounds[3]-1e-6)return color;
   }
   if(!/\/\s*>$/.test(tag))stack.push(name);
  }
  return '#ffffff';
 }
 function pageLayout(options={}){
  const preset=formats[options.format||'a4'];if(!preset)throw new Error('Choose A4, 5 × 7 inches or an A4/A3 landscape card sheet.');
  const marginMm=options.marginMm===undefined?preset.marginMm:Number(options.marginMm);
  if(!Number.isFinite(marginMm)||marginMm<0||marginMm*2>=Math.min(preset.widthMm,preset.heightMm))throw new Error('The PDF margin must leave space for the design.');
  const width=preset.widthMm*MM,height=preset.heightMm*MM,margin=marginMm*MM;
  return {width,height,margin,contentWidth:width-2*margin,contentHeight:height-2*margin};
 }
 function contain(sourceWidth,sourceHeight,page){
  const scale=Math.min(page.contentWidth/sourceWidth,page.contentHeight/sourceHeight),width=sourceWidth*scale,height=sourceHeight*scale;
  return {width,height,x:(page.width-width)/2,y:(page.height-height)/2};
 }
 function wrapSvg(source,options={}){
  const svg=String(source).replace(/^\s*<\?xml[^>]*>\s*/i,'');
  const tag=svg.match(/<svg\b[^>]*>/i);if(!tag)throw new Error('A complete artwork is needed for printing.');
  const attr=attributes(tag[0]),box=String(attr.viewbox||'').trim().split(/[\s,]+/).map(Number);
  const width=box.length===4?box[2]:number(attr.width),height=box.length===4?box[3]:number(attr.height);
  if(!(width>0&&height>0&&Number.isFinite(width)&&Number.isFinite(height)))throw new Error('The artwork needs valid dimensions.');
  const page=pageLayout(options),fit=contain(width,height,page),paper=colorForSvg(svg);
  const nested=svg.replace(/<svg\b([^>]*)>/i,(_,attrs)=>'<svg'+attrs.replace(/\s(?:x|y|width|height|preserveAspectRatio)\s*=\s*(?:"[^"]*"|'[^']*')/gi,'')+` x="${fit.x}" y="${fit.y}" width="${fit.width}" height="${fit.height}" preserveAspectRatio="xMidYMid meet">`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${page.width}pt" height="${page.height}pt" viewBox="0 0 ${page.width} ${page.height}"><rect width="${page.width}" height="${page.height}" fill="${paper}"/>${nested}</svg>`;
 }
 return Object.freeze({formats,colorForSvg,solidColor,pageLayout,contain,wrapSvg});
});
