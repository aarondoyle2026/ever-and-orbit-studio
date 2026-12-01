(function(root,factory){
  'use strict';
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  root.EverOrbitTheme=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const paper='#080808',ink='#f7f1e8',gold='#cfb58c';
  const surfaces={'#e88c61':'#191519','#dce2d3':'#20261f','#e8e7d8':'#20241e','#422e4d':'#24202a'};
  function color(value){
    if(!/^#[\da-f]{3}(?:[\da-f]{3})?$/i.test(value||''))return null;
    let hex=value.slice(1);if(hex.length===3)hex=hex.replace(/./g,x=>x+x);
    return [0,2,4].map(i=>parseInt(hex.slice(i,i+2),16));
  }
  function luminance(rgb){return rgb.map(x=>{x/=255;return x<=.04045?x/12.92:Math.pow((x+.055)/1.055,2.4);}).reduce((v,x,i)=>v+x*[.2126,.7152,.0722][i],0);}
  function readable(value,minimum){
    const rgb=color(value);if(!rgb||luminance(rgb)>=minimum)return value;
    // Lift a dark motif towards ivory while retaining its original hue.
    let low=0,high=1;
    for(let i=0;i<12;i++){const mix=(low+high)/2;if(luminance(rgb.map((x,j)=>x+([247,241,232][j]-x)*mix))<minimum)low=mix;else high=mix;}
    return '#'+rgb.map((x,j)=>Math.ceil(x+([247,241,232][j]-x)*high).toString(16).padStart(2,'0')).join('');
  }
  function protectedNode(node){
    for(let current=node;current?.nodeType===1;current=current.parentNode){
      const name=(current.localName||current.nodeName||'').toLowerCase();
      if(name==='defs'||name==='image'||current.hasAttribute('data-qr')||current.hasAttribute('data-photo-fallback')||current.hasAttribute('data-photo-placeholder'))return true;
    }
    return false;
  }
  function apply(svg,palette){
    if(palette!=='black'||!svg?.querySelectorAll)return svg;
    if(svg.getAttribute('data-artwork-theme')==='black')return svg;
    const viewBox=(svg.getAttribute('viewBox')||'').trim().split(/[\s,]+/).map(Number);
    const width=viewBox.length===4?viewBox[2]:parseFloat(svg.getAttribute('width'))||600;
    const height=viewBox.length===4?viewBox[3]:parseFloat(svg.getAttribute('height'))||800;
    svg.setAttribute('data-artwork-theme','black');
    for(const node of svg.querySelectorAll('*')){
      if(protectedNode(node))continue;
      const name=(node.localName||node.nodeName||'').toLowerCase();
      const fill=node.getAttribute('fill'),stroke=node.getAttribute('stroke');
      if(name==='text'||name==='tspan'){
        node.setAttribute('fill',ink);
      }else if(name==='rect'&&fill&&fill!=='none'&&parseFloat(node.getAttribute('width'))>=width*.8&&parseFloat(node.getAttribute('height'))>=height*.8){
        node.setAttribute('fill',paper);
      }else if(fill&&surfaces[fill.toLowerCase()]){
        node.setAttribute('fill',surfaces[fill.toLowerCase()]);
        if(!stroke||stroke==='none'){
          node.setAttribute('stroke',fill.toLowerCase()==='#e88c61'?'#69544e':'#6e6871');
          node.setAttribute('stroke-width','.7');
        }
      }else if(fill&&fill!=='none'){
        node.setAttribute('fill',readable(fill,.16));
      }
      if(stroke&&stroke!=='none'){
        const frame=name==='rect'&&parseFloat(node.getAttribute('width'))>=width*.8&&parseFloat(node.getAttribute('height'))>=height*.8;
        node.setAttribute('stroke',frame?'#66615b':readable(stroke,.27));
      }
      // The bow is a fine line drawing over the dark scalloped birthday panel.
      if(name==='g'&&stroke?.toLowerCase()==='#ac3542')node.setAttribute('stroke',gold);
    }
    return svg;
  }
  return {apply};
});
