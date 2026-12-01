/* Private, client-only print views. A downloadable PDF is available separately. */
(function(global){
 'use strict';
 const paper=typeof module==='object'&&module.exports?require('./paper.js'):global.EverOrbitPaper;
 if(!paper)throw new Error('The paper layout tools could not load. Reload the page.');
 function stylesFor(format='a4',margin){
  const key=format||'a4',preset=paper.formats[key];if(!preset)throw new Error('Unsupported paper format.');
  paper.pageLayout({format:key,marginMm:margin});
  const width=preset.widthMm,height=preset.heightMm;
  return `*{box-sizing:border-box}body{margin:0;background:#ede9e6;color:#422e4d;font:14px/1.6 Arial,sans-serif}.toolbar{max-width:740px;margin:24px auto;padding:0 20px}.toolbar h1{font:30px Georgia,serif;margin:0 0 8px}.toolbar p{margin:8px 0;color:#6e6470}.actions{display:flex;gap:10px;margin:14px 0}button{font:inherit;border:1px solid #422e4d;padding:10px 20px;background:#422e4d;color:white;cursor:pointer}button.secondary{background:transparent;color:#422e4d}button:disabled{opacity:.5;cursor:default}.sheet{width:${width}mm;max-width:calc(100vw - 32px);aspect-ratio:${width}/${height};margin:20px auto;box-shadow:0 3px 20px #36253722;display:flex;align-items:center;justify-content:center}.art{display:block;width:100%;height:auto}.art[hidden]{display:none}@page{size:${width}mm ${height}mm;margin:0}@media print{html,body{margin:0!important;padding:0!important;width:auto;background:white}.toolbar{display:none!important}.sheet{width:${width}mm;height:${height}mm;max-width:none;aspect-ratio:auto;margin:0;box-shadow:none;break-inside:avoid;page-break-inside:avoid;break-after:page;page-break-after:always}.sheet:last-child{break-after:auto;page-break-after:auto}.art{width:100%;height:100%;object-fit:contain;print-color-adjust:exact;-webkit-print-color-adjust:exact}}`;
 }
 const printStyles=stylesFor();
 function open(options={}){
  const sources=Array.isArray(options.svgs)?options.svgs:typeof options.svg==='string'?[options.svg]:null;
  if(sources&&(!sources.length||sources.length>10||sources.some(svg=>typeof svg!=='string')))throw new Error('Choose a valid print document.');
  if(!sources&&typeof options.createCanvas!=='function')throw new Error('A design is needed before printing.');
  const css=stylesFor(options.format,options.marginMm);
  const popup=global.open('about:blank','_blank');if(!popup)return null;
  popup.opener=null;const doc=popup.document;
  doc.open();doc.write('<!doctype html><html lang="en-IE"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title></title></head><body></body></html>');doc.close();
  doc.title=String(options.title||'Ever & Orbit — print your design');
  const style=doc.createElement('style');style.textContent=css;doc.head.append(style);
  const toolbar=doc.createElement('header');toolbar.className='toolbar';
  const heading=doc.createElement('h1');heading.textContent=String(options.title||'Your design');
  const help=doc.createElement('p');help.textContent=(options.instructions||'Print at Actual size (100%) using the selected paper size.')+' The background colour fills the paper. Select borderless printing if your printer supports it; a standard printer may leave an unprintable edge.';
  const actions=doc.createElement('div');actions.className='actions';
  const print=doc.createElement('button');print.type='button';print.textContent='Print / Save as PDF';print.disabled=true;
  const close=doc.createElement('button');close.type='button';close.className='secondary';close.textContent='Close';close.addEventListener('click',()=>popup.close());
  const status=doc.createElement('p');status.setAttribute('role','status');status.textContent='Preparing your design…';
  actions.append(print,close);toolbar.append(heading,help,actions,status);doc.body.append(toolbar);
  const images=Array.from({length:sources?sources.length:1},()=>{
   const sheet=doc.createElement('main');sheet.className='sheet';
   const image=doc.createElement('img');image.className='art';image.alt=String(options.title||'Your personalised design');image.hidden=true;sheet.append(image);doc.body.append(sheet);return image;
  });
  const urls=[];let settled=false,loaded=0,resolveReady;
  const ready=new Promise(resolve=>{resolveReady=resolve;});
  function cleanup(){while(urls.length)global.URL.revokeObjectURL(urls.pop());if(!settled){settled=true;resolveReady(false);}}
  popup.addEventListener('pagehide',cleanup,{once:true});
  function fail(message){if(settled)return;settled=true;status.textContent=message;resolveReady(false);cleanup();}
  function runPrint(){if(popup.closed||print.disabled)return;try{popup.focus();popup.print();}catch{status.textContent='Use your browser’s Print command, or return to the studio and download the print-ready PDF.';}}
  print.addEventListener('click',runPrint);
  for(const image of images){
   image.onload=()=>{
    if(settled||popup.closed)return;image.hidden=false;loaded++;
    if(loaded!==images.length)return;
    settled=true;print.disabled=false;status.textContent='Ready to print. If no dialog opens, press Print / Save as PDF above.';resolveReady(true);
    if(options.autoPrint!==false)global.setTimeout(runPrint,150);
   };
   image.onerror=()=>fail('This print view could not load. Return to the studio and download the print-ready PDF or PNG.');
  }
  Promise.resolve().then(()=>{
   if(popup.closed){cleanup();return;}
   if(sources){sources.forEach((svg,index)=>{const page=paper.wrapSvg(svg,{format:options.format||'a4',marginMm:options.marginMm});images[index].parentNode.style.backgroundColor=paper.colorForSvg(svg);const url=global.URL.createObjectURL(new global.Blob([page],{type:'image/svg+xml;charset=utf-8'}));urls.push(url);images[index].src=url;});}
   else{const canvas=options.createCanvas();if(!canvas||!canvas.width||!canvas.height||typeof canvas.toDataURL!=='function')throw new Error('The printable image is not ready.');const background=paper.solidColor(options.backgroundColor)||'#ffffff';const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${canvas.width}" height="${canvas.height}" viewBox="0 0 ${canvas.width} ${canvas.height}"><rect width="${canvas.width}" height="${canvas.height}" fill="${background}"/><image width="${canvas.width}" height="${canvas.height}" href="${canvas.toDataURL('image/png')}"/></svg>`;const page=paper.wrapSvg(svg,{format:options.format||'a4',marginMm:options.marginMm});const url=global.URL.createObjectURL(new global.Blob([page],{type:'image/svg+xml;charset=utf-8'}));urls.push(url);images[0].parentNode.style.backgroundColor=background;images[0].src=url;}
  }).catch(()=>{if(!popup.closed)fail('The print view could not be prepared. Return to the studio and try Download PDF or PNG.');});
  return {window:popup,ready,close:()=>{cleanup();popup.close();}};
 }
 global.EverOrbitPrint={open};if(typeof module==='object'&&module.exports)module.exports={open,printStyles,stylesFor};
})(typeof window!=='undefined'?window:globalThis);
