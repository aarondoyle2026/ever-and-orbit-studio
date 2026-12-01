/* Real, keyless OpenStreetMap geometry. Only area queries leave the browser; print wording stays local. */
(function(root,factory){
  'use strict';
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.EverOrbitMemoryMap=api;
})(typeof window!=='undefined'?window:globalThis,function(){
  'use strict';
  const REGIONAL_ENDPOINT='https://overpass.atownsend.org.uk/api/interpreter';
  const ENDPOINTS=Object.freeze([REGIONAL_ENDPOINT,'https://overpass.private.coffee/api/interpreter','https://overpass-api.de/api/interpreter']);
  const COPYRIGHT='https://www.openstreetmap.org/copyright';
  const MAX_BYTES=3000000,MAX_WAYS=6000,MAX_POINTS=80000,CACHE_SIZE=4,CACHE_MS=30*60*1000,TIMEOUT_MS=18000;
  const transports=new WeakMap();
  const limits=Object.freeze({names:80,title:80,occasion:80,date:10,location:100});
  const defaults=Object.freeze({names:'Emma & Alex',title:'Our place in the world',occasion:'WHERE OUR STORY BEGAN',date:'',location:'',radiusKm:2,palette:'cream'});
  const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
  const round=value=>Number(value.toFixed(3));
  const radians=value=>value*Math.PI/180;
  const mercator=lat=>Math.log(Math.tan(Math.PI/4+radians(lat)/2));
  function error(code,message){const result=new Error(message);result.code=code;return result;}
  function aborted(){const result=error('MAP_ABORTED','Map loading was cancelled.');result.name='AbortError';return result;}
  function numeric(value,label){
    if((typeof value!=='number'&&typeof value!=='string')||(typeof value==='string'&&!value.trim())||!Number.isFinite(Number(value)))throw error('MAP_COORDINATES','Enter a valid '+label+'.');
    return Number(value);
  }
  function coordinates(options){
    if(!options||typeof options!=='object'||Array.isArray(options))throw error('MAP_COORDINATES','Enter the latitude, longitude and map radius.');
    const lat=numeric(options.latitude,'latitude'),lon=numeric(options.longitude,'longitude'),radiusKm=options.radiusKm===undefined?2:numeric(options.radiusKm,'map radius');
    if(Math.abs(lat)>85)throw error('MAP_COORDINATES','Latitude must be between −85 and 85 degrees.');
    if(Math.abs(lon)>180)throw error('MAP_COORDINATES','Longitude must be between −180 and 180 degrees.');
    if(radiusKm<.35||radiusKm>5)throw error('MAP_RADIUS','Choose a map radius from 0.35 to 5 kilometres.');
    const latDelta=radiusKm/6371*180/Math.PI;
    const lonDelta=Math.asin(Math.sin(radiusKm/6371)/Math.cos(radians(lat)))*180/Math.PI;
    const bbox={south:lat-latDelta,west:lon-lonDelta,north:lat+latDelta,east:lon+lonDelta};
    if(bbox.west< -180||bbox.east>180)throw error('MAP_DATELINE','This map crosses the date line. Choose a smaller radius or another centre.');
    if(bbox.south< -85||bbox.north>85)throw error('MAP_COORDINATES','This map extends beyond 85 degrees latitude. Choose a smaller radius or another centre.');
    return {latitude:lat,longitude:lon,radiusKm,bbox};
  }
  function queryFor(options){
    const {bbox:b}=coordinates(options),box=[b.south,b.west,b.north,b.east].map(value=>value.toFixed(7)).join(',');
    return '[out:json][timeout:15][maxsize:3000000];(way["highway"]('+box+');way["waterway"]('+box+'););out tags geom;';
  }
  function matches(data,options){
    try{
      const c=coordinates(options);
      return !!data&&data.center?.lat===c.latitude&&data.center?.lon===c.longitude&&data.radiusKm===c.radiusKm&&
        ['south','west','north','east'].every(key=>data.bbox?.[key]===c.bbox[key]);
    }catch{return false;}
  }
  function cacheFor(transport){
    let state=transports.get(transport);
    if(!state){state={cache:new Map(),pending:new Map()};transports.set(transport,state);}
    return state;
  }
  function point(value){
    if(!value||typeof value.lat!=='number'||typeof value.lon!=='number'||!Number.isFinite(value.lat)||!Number.isFinite(value.lon)||Math.abs(value.lat)>85||Math.abs(value.lon)>180)throw error('MAP_PROVIDER_ERROR','The map provider returned invalid street geometry. Please try again.');
    return Object.freeze({lat:value.lat,lon:value.lon});
  }
  function canonical(payload,c,endpoint){
    if(!payload||!Array.isArray(payload.elements)||payload.remark)throw error('MAP_PROVIDER_ERROR','The map provider could not complete this area. Try again or choose a smaller radius.');
    if(payload.elements.length>MAX_WAYS)throw error('MAP_TOO_DENSE','This area has too many streets. Choose a smaller map radius.');
    const roads=[],water=[];let points=0;
    for(const item of payload.elements){
      if(item?.type!=='way'||!item.tags||(!item.tags.highway&&!item.tags.waterway))continue;
      if(!Array.isArray(item.geometry)||item.geometry.length<2)continue;
      points+=item.geometry.length;
      if(points>MAX_POINTS)throw error('MAP_TOO_DENSE','This area has too much map detail. Choose a smaller radius.');
      const feature=Object.freeze({points:Object.freeze(item.geometry.map(point)),kind:String(item.tags.highway||item.tags.waterway).slice(0,80),name:typeof item.tags.name==='string'?item.tags.name.slice(0,200):''});
      (item.tags.highway?roads:water).push(feature);
    }
    if(!roads.length)throw error('MAP_EMPTY','No mapped streets were found here. Check the coordinates or increase the radius.');
    return Object.freeze({center:Object.freeze({lat:c.latitude,lon:c.longitude}),radiusKm:c.radiusKm,bbox:Object.freeze({...c.bbox}),roads:Object.freeze(roads),water:Object.freeze(water),
      source:Object.freeze({name:'OpenStreetMap',attribution:'© OpenStreetMap contributors',copyrightUrl:COPYRIGHT,endpoint,retrievedAt:new Date().toISOString()})});
  }
  async function boundedJson(response,signal){
    const stated=Number(response.headers?.get?.('content-length'));
    if(stated>MAX_BYTES)throw error('MAP_TOO_DENSE','The map response is too large. Choose a smaller radius.');
    let source='';
    if(response.body?.getReader&&typeof TextDecoder!=='undefined'){
      const reader=response.body.getReader(),decoder=new TextDecoder();let size=0,complete=false;
      try{
        while(true){
          if(signal.aborted)throw aborted();
          const {done,value}=await reader.read();if(done)break;
          size+=value.byteLength;
          if(size>MAX_BYTES)throw error('MAP_TOO_DENSE','The map response is too large. Choose a smaller radius.');
          source+=decoder.decode(value,{stream:true});
        }
        source+=decoder.decode();complete=true;
      }finally{if(!complete)reader.cancel().catch(()=>{});reader.releaseLock();}
    }else{
      source=await response.text();
      if(source.length>MAX_BYTES||(typeof TextEncoder!=='undefined'&&new TextEncoder().encode(source).byteLength>MAX_BYTES))throw error('MAP_TOO_DENSE','The map response is too large. Choose a smaller radius.');
    }
    try{return JSON.parse(source);}catch{throw error('MAP_PROVIDER_ERROR','The map provider returned an unreadable response. Please try again.');}
  }
  async function request(endpoint,c,transport,signal){
    const controller=new AbortController();let timedOut=false,rejectAbort;
    const abortPromise=new Promise((resolve,reject)=>{rejectAbort=reject;});
    const onAbort=()=>{controller.abort();rejectAbort(aborted());};
    signal.addEventListener('abort',onAbort,{once:true});
    const timer=setTimeout(()=>{timedOut=true;controller.abort();rejectAbort(error('MAP_TIMEOUT','The map provider took too long. Please try again.'));},TIMEOUT_MS);
    try{
      if(signal.aborted)throw aborted();
      const operation=(async()=>{
        const response=await transport(endpoint+'?data='+encodeURIComponent(queryFor(c)),{method:'GET',mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal,headers:{Accept:'application/json'}});
        if(!response||!response.ok)throw error('MAP_PROVIDER_ERROR','The map provider is busy'+(response?.status?' (HTTP '+response.status+')':'')+'. Please try again.');
        return canonical(await boundedJson(response,controller.signal),c,endpoint);
      })();
      return await Promise.race([operation,abortPromise]);
    }catch(reason){
      controller.abort();
      if(signal.aborted)throw aborted();
      if(timedOut)throw error('MAP_TIMEOUT','The map provider took too long. Please try again.');
      if(reason?.code)throw reason;
      throw error('MAP_NETWORK','The map could not be loaded. Check your connection and try again.');
    }finally{clearTimeout(timer);signal.removeEventListener('abort',onAbort);}
  }
  async function providers(c,transport,signal){
    const b=c.bbox,regional=b.south>=49.8&&b.north<=61.5&&b.west>=-11&&b.east<=2.5;
    const endpoints=regional?ENDPOINTS:ENDPOINTS.slice(1);let last;
    for(const endpoint of endpoints){
      try{return await request(endpoint,c,transport,signal);}catch(reason){
        if(signal.aborted||reason.name==='AbortError'||reason.code==='MAP_TOO_DENSE'||(reason.code==='MAP_EMPTY'&&endpoint!==REGIONAL_ENDPOINT))throw reason;
        last=reason;
      }
    }
    throw error(last?.code||'MAP_NETWORK',(last?.message||'The map could not be loaded.')+' The map providers are unavailable; please try again later.');
  }
  function consume(record,signal){
    record.users++;
    return new Promise((resolve,reject)=>{
      let done=false;
      const finish=(fn,value)=>{
        if(done)return;done=true;signal?.removeEventListener('abort',onAbort);record.users--;
        if(!record.users&&!record.settled)record.controller.abort();
        fn(value);
      };
      const onAbort=()=>finish(reject,aborted());
      record.promise.then(data=>finish(resolve,data),reason=>finish(reject,reason));
      if(signal?.aborted){onAbort();return;}
      signal?.addEventListener('abort',onAbort,{once:true});
    });
  }
  async function load(options,settings={}){
    const c=coordinates(options),transport=settings.fetch||(typeof fetch==='function'?fetch:null),signal=settings.signal;
    if(signal?.aborted)throw aborted();
    if(typeof transport!=='function')throw error('MAP_NETWORK','This browser cannot load the map. Try a current browser.');
    const state=cacheFor(transport),key=[c.latitude,c.longitude,c.radiusKm].join('|'),now=Date.now();
    for(const [id,item]of state.cache)if(now-item.time>CACHE_MS)state.cache.delete(id);
    if(state.cache.has(key)){
      const item=state.cache.get(key);state.cache.delete(key);state.cache.set(key,item);return item.data;
    }
    let record=state.pending.get(key);
    if(record?.controller.signal.aborted){state.pending.delete(key);record=null;}
    if(!record){
      record={controller:new AbortController(),users:0,settled:false,promise:null};
      state.pending.set(key,record);
      record.promise=providers(c,transport,record.controller.signal).then(data=>{
        record.settled=true;if(state.pending.get(key)===record)state.pending.delete(key);
        if(!record.controller.signal.aborted){state.cache.set(key,{data,time:Date.now()});while(state.cache.size>CACHE_SIZE)state.cache.delete(state.cache.keys().next().value);}
        return data;
      },reason=>{record.settled=true;if(state.pending.get(key)===record)state.pending.delete(key);throw reason;});
    }
    return consume(record,signal);
  }
  function project(value,options,box={x:64,y:110,width:472,height:472}){
    const c=coordinates(options),p=point(value),b=c.bbox;
    const spanX=radians(b.east-b.west),spanY=mercator(b.north)-mercator(b.south),scale=Math.max(box.width/spanX,box.height/spanY);
    return {x:box.x+box.width/2+radians(p.lon-c.longitude)*scale,y:box.y+box.height/2-(mercator(p.lat)-mercator(c.latitude))*scale};
  }
  function clean(value,key){
    if(value===undefined||value===null)value=defaults[key]||'';
    if(typeof value!=='string'||value.length>limits[key])throw error('MAP_TEXT','Keep '+key+' within '+limits[key]+' characters.');
    if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udfff]/u.test(value))throw error('MAP_TEXT','Remove unsupported characters from '+key+'.');
    return value.trim().replace(/\s+/gu,' ');
  }
  function measure(text,size){return [...text].reduce((sum,ch)=>sum+(/[MW@%]/u.test(ch)?1.05:/[mw]/u.test(ch)?.9:/[ilI.,'’!|:; ]/u.test(ch)?.34:/[A-Z]/u.test(ch)?.75:/[^\u0000-\u024f]/u.test(ch)?1:.6),0)*size;}
  function label(value,field,y,max,min,colour,options={}){
    if(!value)return '';
    const tracking=options.tracking||0,spacing=Math.max(0,[...value].length-1)*tracking;
    let size=max;while(size>min&&measure(value,size)+spacing>480)size-=.25;
    if(measure(value,size)+spacing>480)throw error('MAP_TEXT','Shorten '+field+' so it fits the print.');
    return '<text data-map-field="'+field+'" x="300" y="'+y+'" text-anchor="middle" font-family="'+(options.sans?'Arial,sans-serif':'Georgia,serif')+'" font-size="'+round(size)+'" fill="'+colour+'"'+(tracking?' letter-spacing="'+tracking+'"':'')+(options.italic?' font-style="italic"':'')+'>'+escape(value)+'</text>';
  }
  function formatDate(value){
    if(!value)return '';
    if(!/^\d{4}-\d{2}-\d{2}$/.test(value))throw error('MAP_TEXT','Choose a valid calendar date.');
    const date=new Date(value+'T12:00:00Z');
    if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==value)throw error('MAP_TEXT','Choose a valid calendar date.');
    return new Intl.DateTimeFormat('en-IE',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(date).toUpperCase();
  }
  function render(options={}){
    const c=coordinates(options),data=options.mapData;
    if(!data)throw error('MAP_DATA_REQUIRED','Load the real street map before previewing or downloading this print.');
    if(!matches(data,c))throw error('MAP_DATA_STALE','The location or radius changed. Load the map again before previewing or downloading.');
    if(data.source?.name!=='OpenStreetMap'||data.source?.copyrightUrl!==COPYRIGHT||!Array.isArray(data.roads)||!data.roads.length||data.roads.length+(data.water?.length||0)>MAX_WAYS)throw error('MAP_DATA_REQUIRED','Load a valid OpenStreetMap street map before downloading.');
    const palette=options.palette||'cream';if(!['cream','black'].includes(palette))throw error('MAP_PALETTE','Choose a cream or black background.');
    const theme=palette==='black'?{paper:'#080808',ink:'#f7f1e8',soft:'#c9c0b6',map:'#202323',road:'#b4b4ae',minor:'#777d7b',water:'#719db3',line:'#8e7b64'}:{paper:'#fbf7ee',ink:'#302b2a',soft:'#756b64',map:'#f0eee7',road:'#8c9090',minor:'#b1b4b1',water:'#8cb5c7',line:'#bda783'};
    const d={};for(const key of Object.keys(limits))d[key]=clean(options[key],key);
    const heart='M300 562C264 527 64 398 64 264C64 154 192 124 250 176L300 222L350 176C408 124 536 154 536 264C536 398 336 527 300 562Z';
    let count=0;
    function geometry(features,isWater){
      return features.map(feature=>{
        if(!Array.isArray(feature.points)||feature.points.length<2)throw error('MAP_PROVIDER_ERROR','The street map contains invalid geometry. Load it again.');
        count+=feature.points.length;if(count>MAX_POINTS)throw error('MAP_TOO_DENSE','This area has too much map detail. Choose a smaller radius.');
        const points=feature.points.map(p=>project(p,c));
        // Keep full way segments, with the SVG heart clipping their actual geographic geometry.
        const path=points.map((p,i)=>(i?'L':'M')+round(p.x)+' '+round(p.y)).join('');
        const major=/^(motorway|trunk|primary|secondary|tertiary)(?:_link)?$/.test(feature.kind);
        const width=isWater?(/^(river|canal)$/.test(feature.kind)?4.2:1.7):(major?1.9:/^(footway|path|cycleway|steps)$/.test(feature.kind)?.65:1.05);
        return '<path data-map-'+(isWater?'water':'road')+'="true" d="'+path+'" fill="none" stroke="'+(isWater?theme.water:major?theme.road:theme.minor)+'" stroke-width="'+width+'" stroke-linecap="round" stroke-linejoin="round"/>';
      }).join('');
    }
    const water=geometry(data.water||[],true),roads=geometry(data.roads,false),center=project(data.center,c);
    const marker='<circle data-map-marker-halo="true" cx="'+round(center.x)+'" cy="'+round(center.y)+'" r="14" fill="'+theme.paper+'" opacity=".94"/><path data-map-marker="true" data-latitude="'+c.latitude+'" data-longitude="'+c.longitude+'" transform="translate('+round(center.x)+' '+round(center.y)+')" d="M0 7C-3 4-11-1-9-6C-7-11-2-10 0-6C2-10 7-11 9-6C11-1 3 4 0 7Z" fill="#bc3f43" stroke="'+theme.paper+'" stroke-width="1.6"/>';
    const position=Math.abs(c.latitude).toFixed(4)+'° '+(c.latitude<0?'S':'N')+'  ·  '+Math.abs(c.longitude).toFixed(4)+'° '+(c.longitude<0?'W':'E');
    const ornament='<g data-map-ornament="true" fill="none" stroke="'+theme.line+'" stroke-width=".65"><path d="M276 55H290M310 55H324M278 590H291M309 590H322"/><path d="M300 51L303 55L300 59L297 55ZM300 587L302.5 590L300 593L297.5 590Z"/></g>';
    return '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800" role="img" aria-label="Personalised heart street map" data-memory-map="true" data-memory-map-theme="'+palette+'"><title>'+escape(d.title+' — '+d.names)+'</title><desc>Actual OpenStreetMap streets around '+escape(d.location||position)+'. The red heart marks the supplied coordinates. Map data © OpenStreetMap contributors, https://www.openstreetmap.org/copyright.</desc><defs><clipPath id="eo-memory-heart"><path d="'+heart+'"/></clipPath></defs><rect width="600" height="800" fill="'+theme.paper+'"/><rect x="25" y="25" width="550" height="750" fill="none" stroke="'+theme.line+'" stroke-width=".65"/><rect data-map-inner-frame="true" x="31" y="31" width="538" height="738" fill="none" stroke="'+theme.line+'" stroke-width=".35" opacity=".5"/>'+ornament+label(d.occasion,'occasion',83,10,8,theme.soft,{sans:true,tracking:1.4})+label(d.title,'title',119,32,13,theme.ink,{italic:true})+'<g clip-path="url(#eo-memory-heart)"><path d="'+heart+'" fill="'+theme.map+'"/>'+water+roads+marker+'</g><path d="'+heart+'" fill="none" stroke="'+theme.line+'" stroke-width="1"/>'+label(d.names,'names',627,34,12,theme.ink)+label(d.location,'location',658,15,9,theme.soft)+label(formatDate(d.date),'date',687,10,8,theme.soft,{sans:true,tracking:1.1})+label(position,'coordinates',716,9,8,theme.soft,{sans:true,tracking:.35})+'<text data-map-attribution="true" x="300" y="750" text-anchor="middle" font-family="Arial,sans-serif" font-size="7.5" fill="'+theme.soft+'">© OpenStreetMap contributors · openstreetmap.org/copyright</text></svg>';
  }
  return Object.freeze({load,render,matches,coordinates,queryFor,project,defaults,limits,endpoints:ENDPOINTS});
});
