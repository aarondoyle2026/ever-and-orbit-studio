(function(root,factory){
  'use strict';
  const api=factory(root.Astronomy||(typeof module==='object'&&module.exports?require('./vendor/astronomy.browser.min.js'):null),root);
  if(typeof module==='object'&&module.exports)module.exports=api;
  root.EverOrbitSky=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(A,root){
  'use strict';
  const D2R=Math.PI/180,AS2R=D2R/3600,MS_YEAR=365.25*86400000,J2000=Date.UTC(2000,0,1,12);
  const scriptUrl=root.document?.currentScript?.src;
  const starUrl=scriptUrl?new URL('vendor/stars.json',scriptUrl).href:'vendor/stars.json';
  const palettes={midnight:{paper:'#fbf7ee',sky:'#242b42',ink:'#625a65',star:'#f7eddb',gold:'#c6aa75'},rose:{paper:'#faf1ee',sky:'#59384e',ink:'#8d4e65',star:'#fff2e0',gold:'#d4b5a2'},sage:{paper:'#f4f4e9',sky:'#2e4d44',ink:'#536851',star:'#f7f5d8',gold:'#b7c39d'},black:{paper:'#080808',sky:'#111111',ink:'#f7f1e8',star:'#ffffff',gold:'#c4ac7d',border:'#57524c'}};
  const bodies=['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune'];
  let catalog=null,initializing=null,catalogInfo={};
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
  function normalizeStar(star){
    if(Array.isArray(star))return {id:star[0],ra:star[1],dec:star[2],mag:star[3],pmra:star[4]||0,pmdec:star[5]||0,name:star[6]||''};
    return {id:star.id??star.hip??star.hr,ra:star.ra,dec:star.dec,mag:star.mag,pmra:star.pmra??0,pmdec:star.pmdec??0,name:star.name??star.proper??''};
  }
  async function init(options={}){
    if(!A)throw new Error('The local Astronomy Engine library could not load.');
    if(catalog&&!options.catalogData)return getMetadata();
    if(initializing&&!options.catalogData)return initializing;
    const load=async()=>{
      let data=options.catalogData;
      if(!data){const response=await (options.fetch||root.fetch)(starUrl);if(!response.ok)throw new Error('The local star catalogue could not load. Please try again.');data=await response.json();}
      catalogInfo=data.metadata||{};
      const rows=Array.isArray(data)?data:data.stars;
      if(!Array.isArray(rows)||!rows.length)throw new Error('The star catalogue is empty.');
      const normalized=rows.map(normalizeStar);
      if(normalized.some(s=>![s.ra,s.dec,s.mag,s.pmra,s.pmdec].every(Number.isFinite)||s.ra<0||s.ra>=24||Math.abs(s.dec)>90))throw new Error('The star catalogue contains invalid coordinates.');
      catalog=normalized;return getMetadata();
    };
    initializing=load().catch(error=>{initializing=null;throw error;});return initializing;
  }
  function validate(options){
    const {latitude,longitude,elevation=0,dateUtc}=options||{};
    if(!Number.isFinite(latitude)||latitude< -90||latitude>90)throw new Error('Latitude must be a number from −90 to 90 degrees.');
    if(!Number.isFinite(longitude)||longitude< -180||longitude>180)throw new Error('Longitude must be a number from −180 to 180 degrees.');
    if(!Number.isFinite(elevation)||elevation< -500||elevation>9000)throw new Error('Elevation must be between −500 and 9000 metres above mean sea level.');
    if(typeof dateUtc!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?Z$/.test(dateUtc))throw new Error('Provide the event instant explicitly in UTC, ending in Z.');
    const date=new Date(dateUtc);
    if(!Number.isFinite(date.getTime())||date.getUTCFullYear()<1900||date.getUTCFullYear()>2100)throw new Error('Choose a valid event instant from 1900 through 2100.');
    if(date.toISOString().slice(0,10)!==dateUtc.slice(0,10))throw new Error('The event calendar date is invalid.');
    return {...options,elevation,date,dateUtc:date.toISOString()};
  }
  const formatterCache=new Map();
  function formatter(zone){
    let value=formatterCache.get(zone);if(!value){try{value=new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});value.format(new Date());}catch{throw new Error('Enter a valid IANA time zone, for example Europe/Dublin or America/New_York.');}formatterCache.set(zone,value);}return value;
  }
  function partsAt(ms,fmt){const result={};for(const p of fmt.formatToParts(new Date(ms)))if(p.type!=='literal')result[p.type]=Number(p.value);return result;}
  function wallValue(parts){return Date.UTC(parts.year,parts.month-1,parts.day,parts.hour===24?0:parts.hour,parts.minute,parts.second);}
  function resolveLocalDateTime(date,time,timeZone,disambiguation='reject'){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^\d{2}:\d{2}(?::\d{2})?$/.test(time))throw new Error('Enter an event date and a 24-hour time, with optional seconds.');
    const [year,month,day]=date.split('-').map(Number),[hour,minute,second=0]=time.split(':').map(Number);
    const wall=Date.UTC(year,month-1,day,hour,minute,second),check=new Date(wall);
    if(year<1900||year>2100||month<1||month>12||day<1||hour>23||minute>59||second>59||check.toISOString().slice(0,10)!==date)throw new Error('Choose a real calendar date from 1900 through 2100 and a valid time.');
    if(!['reject','earlier','later'].includes(disambiguation))throw new Error('Choose how to handle a repeated daylight-saving time.');
    const fmt=formatter(String(timeZone||'').trim()),offsets=new Set();
    // Gather actual timezone offsets around the target, including either side of a DST transition.
    // Using seconds preserves historical offsets such as Dublin Mean Time before 1916.
    for(let h=-48;h<=48;h+=6){const candidate=wall+h*3600000;offsets.add(wallValue(partsAt(candidate,fmt))-candidate);}
    const candidates=[...offsets].map(offset=>wall-offset).filter(instant=>wallValue(partsAt(instant,fmt))===wall).sort((a,b)=>a-b);
    const unique=[...new Set(candidates)];
    if(!unique.length)throw new Error('That local clock time did not exist because the clocks moved forward. Choose the actual event time.');
    if(unique.length>1&&disambiguation==='reject')throw new Error('That clock time happened twice when the clocks moved back. Choose its first or second occurrence.');
    const chosen=disambiguation==='later'?unique[unique.length-1]:unique[0];
    const dateUtc=new Date(chosen).toISOString();
    if(new Date(chosen).getUTCFullYear()<1900||new Date(chosen).getUTCFullYear()>2100)throw new Error('The resolved UTC event must be between 1900 and 2100.');
    return {dateUtc,timeZone:String(timeZone).trim(),offsetMinutes:(wall-chosen)/60000,ambiguous:unique.length>1};
  }
  function observerFor(v){return new A.Observer(v.latitude,v.longitude,v.elevation);}
  function project(altitude,azimuth){
    // Stereographic projection: horizon radius 206, zenith at the centre.
    // Mirrored azimuth matches a chart held overhead: north top, east left.
    const radius=206*Math.tan((90-altitude)*D2R/2),az=azimuth*D2R;
    return {x:300-radius*Math.sin(az),y:310-radius*Math.cos(az)};
  }
  function starHorizontal(star,date,rotation,earthVelocity){
    const ra=star.ra*15*D2R,dec=star.dec*D2R,years=(date.getTime()-J2000)/MS_YEAR;
    const cosDec=Math.cos(dec),sinDec=Math.sin(dec),cosRa=Math.cos(ra),sinRa=Math.sin(ra);
    // Catalogue pmra is mu_alpha*cos(delta), in milliarcsec/year. Apply it as a
    // tangent-vector shift, avoiding division by cos(delta) at the celestial poles.
    const dx=(-sinRa*star.pmra-sinDec*cosRa*star.pmdec)*AS2R/1000*years;
    const dy=(cosRa*star.pmra-sinDec*sinRa*star.pmdec)*AS2R/1000*years;
    const dz=cosDec*star.pmdec*AS2R/1000*years;
    let x=cosDec*cosRa+dx,y=cosDec*sinRa+dy,z=sinDec+dz;
    const length=Math.hypot(x,y,z);x/=length;y/=length;z/=length;
    // First-order annual aberration (up to about 20 arcseconds). The transverse
    // Earth-velocity component changes the apparent direction towards its motion.
    const beta={x:earthVelocity.vx/A.C_AUDAY,y:earthVelocity.vy/A.C_AUDAY,z:earthVelocity.vz/A.C_AUDAY};
    const dot=x*beta.x+y*beta.y+z*beta.z;
    const vector=new A.Vector(x+beta.x-dot*x,y+beta.y-dot*y,z+beta.z-dot*z,date);
    const horizontal=A.HorizonFromVector(A.RotateVector(rotation,vector),null);
    return {altitude:horizontal.lat,azimuth:horizontal.lon};
  }
  function calculate(options){
    if(!A||!catalog)throw new Error('Wait for the astronomy library and star catalogue to load.');
    const v=validate(options),observer=observerFor(v),rotation=A.Rotation_EQJ_HOR(v.date,observer),earthVelocity=A.BaryState('Earth',v.date);
    const stars=catalog.map(star=>({...star,...starHorizontal(star,v.date,rotation,earthVelocity)})).filter(s=>s.altitude>=0);
    const planets=planetPositions(v,observer);
    return {...v,stars,planets,sunAltitude:planets[0].altitude};
  }
  function planetPositions(v,observer=observerFor(v)){
    return bodies.map(body=>{
      const eq=A.Equator(body,v.date,observer,true,true),hor=A.Horizon(v.date,observer,eq.ra,eq.dec,null);
      return {body,altitude:hor.altitude,azimuth:hor.azimuth,ra:eq.ra,dec:eq.dec,distanceAu:eq.dist};
    });
  }
  function planetView(options,data){
    const mode=options.planetView===undefined?'full':String(options.planetView);
    const requestedTarget=options.planetTarget===undefined?'auto':String(options.planetTarget);
    const requestedZoom=options.planetZoom===undefined?2:options.planetZoom;
    if(!['full','focus'].includes(mode))throw new Error('Choose Full sky or Planet focus.');
    if(requestedTarget!=='auto'&&!bodies.includes(requestedTarget))throw new Error('Choose a planet, the Sun, the Moon or automatic focus.');
    if(!['number','string'].includes(typeof requestedZoom)||String(requestedZoom).trim()==='')throw new Error('Choose a planet zoom between 1 and 4.');
    const zoom=Number(requestedZoom);
    if(!Number.isFinite(zoom)||zoom<1||zoom>4)throw new Error('Choose a planet zoom between 1 and 4.');
    const available=data.planets.filter(body=>body.altitude>=0);
    let selected=null;
    if(mode==='focus'){
      if(requestedTarget==='auto'){
        const actualPlanets=available.filter(body=>!['Sun','Moon'].includes(body.body));
        // Prefer a bright planet well above the horizon so the automatic crop
        // has room around it. Moon/Sun are explicit fallbacks, never called planets.
        const wellPlaced=actualPlanets.filter(body=>body.altitude>=40);
        selected=(wellPlaced.length?wellPlaced:actualPlanets).sort((left,right)=>A.Illumination(left.body,data.date).mag-A.Illumination(right.body,data.date).mag)[0]
          ||available.find(body=>body.body==='Moon')||available.find(body=>body.body==='Sun');
        if(!selected)throw new Error('None of these planets, the Sun or the Moon is above the horizon at this moment. Choose Full sky or another event time.');
      }else{
        selected=available.find(body=>body.body===requestedTarget);
        if(!selected)throw new Error(`${requestedTarget} is below the horizon at this event. Choose an available body or Full sky.`);
      }
    }
    const center=selected?project(selected.altitude,selected.azimuth):{x:300,y:310};
    const scale=mode==='focus'?zoom:1;
    const projectView=(altitude,azimuth)=>{
      const original=project(altitude,azimuth);
      return {x:300+(original.x-center.x)*scale,y:310+(original.y-center.y)*scale,sourceX:original.x,sourceY:original.y};
    };
    return {mode,requestedTarget,target:selected?.body||null,zoom:scale,center:{x:center.x,y:center.y},
      available:available.map(body=>({...body,...projectView(body.altitude,body.azimuth)})),
      shown:available.map(body=>({...body,...projectView(body.altitude,body.azimuth)})).filter(body=>Math.hypot(body.x-300,body.y-310)<=206+.001),
      project:projectView};
  }
  function getPlanetView(options){
    if(!A)throw new Error('The local astronomy library could not load.');
    const data=validate(options),view=planetView(options,{...data,planets:planetPositions(data)});
    return {mode:view.mode,target:view.target,requestedTarget:view.requestedTarget,zoom:view.zoom,center:view.center,
      availableBodies:view.available.map(({body,altitude,azimuth})=>({body,altitude,azimuth,isPlanet:!['Sun','Moon'].includes(body)})),
      shownBodies:view.shown.map(({body,altitude,azimuth,x,y,sourceX,sourceY})=>({body,altitude,azimuth,x,y,sourceX,sourceY})),cropEdgeIsHorizon:view.mode==='full'};
  }
  function getMetadata(){return {engine:'Astronomy Engine',version:'2.1.19',engineSource:'https://github.com/cosinekitty/astronomy',starSource:catalogInfo.source||'https://github.com/ofrohn/d3-celestial',starLicense:catalogInfo.license||'',catalogCount:catalog?.length||0,dateRange:'1900–2100',projection:'Stereographic; north up, east left; ideal unrefracted horizon',accuracyNote:'Calculated sky positions, not decorative stars. Astronomy Engine targets ±1 arcminute for solar-system positions; catalogue and Earth-rotation/time-input limits also apply. Stars use J2000 catalogue directions with precession, nutation and annual aberration. '+(catalogInfo.properMotionIncluded?'Measured proper motions are applied where available. ':'This catalogue subset omits proper motion, so historical/future stellar positions can drift, especially high-motion stars. ')+'No atmospheric refraction, terrain, clouds or daylight-visibility modelling. A map cannot promise 100% physical accuracy.',catalog:catalogInfo};}
  function txt(x,y,size,fill,content,extra=''){return `<text x="${x}" y="${y}" text-anchor="middle" ${extra.includes('font-family=')?'':'font-family="Georgia,serif"'} font-size="${size}" fill="${fill}" ${extra}>${esc(content)}</text>`;}
  function small(y,content,color,size=10){return txt(300,y,size,color,content,`font-family="Arial,sans-serif" letter-spacing="1" ${fit(content,size,500)}`);}
  function fit(content,size,max=500){return String(content).length*size*.56>max?`textLength="${max}" lengthAdjust="spacingAndGlyphs"`:'';}
  function calendarDate(options,data){
    // The chosen local calendar date can differ from the UTC date at midnight.
    // This label is independent of the exact UTC instant used for every position.
    const value=options.displayDate;
    if(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)){
      const date=new Date(value+'T12:00:00Z');
      if(Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value)return value;
    }
    return data.dateUtc.slice(0,10);
  }
  function friendlyDate(date){return new Intl.DateTimeFormat('en-IE',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));}
  const planetColours={Sun:'#edd99b',Moon:'#f0e9d8',Mercury:'#b9b5ae',Venus:'#e3c693',Mars:'#c8876f',Jupiter:'#e3c9ad',Saturn:'#d9c69b',Uranus:'#a6c6c5',Neptune:'#7e9bbb'};
  const planetRadii={Sun:8,Moon:7,Mercury:4.7,Venus:6.5,Mars:5.7,Jupiter:9,Saturn:7.5,Uranus:6,Neptune:5.8};
  function planetSymbol(body,p,scale){
    const radius=planetRadii[body.body],colour=planetColours[body.body];
    let art='';
    if(body.body==='Sun')for(let angle=0;angle<360;angle+=45){const a=angle*D2R;art+=`<path d="M${(Math.cos(a)*10.5).toFixed(3)} ${(Math.sin(a)*10.5).toFixed(3)}L${(Math.cos(a)*13).toFixed(3)} ${(Math.sin(a)*13).toFixed(3)}" stroke="${colour}" stroke-width=".75" stroke-linecap="round"/>`;}
    if(body.body==='Saturn')art+=`<ellipse rx="13.3" ry="4.1" transform="rotate(-25)" fill="none" stroke="${colour}" stroke-width="1.8" opacity=".75"/>`;
    art+=`<circle r="${radius}" fill="${colour}" stroke="${p.sky}" stroke-width=".7"/>`;
    if(body.body==='Jupiter')art+=`<path d="M-7.6-4.2Q0-2.5 7.6-4.2M-8.8-.5Q0 1.1 8.8-.5M-7.9 3.7Q0 5 7.9 3.7" fill="none" stroke="#aa866c" stroke-width="1.5"/><ellipse cx="3.9" cy="2.9" rx="2.1" ry="1.1" fill="#b68166"/>`;
    if(body.body==='Saturn')art+=`<path d="M-12.1 5.6Q-1.8 5.7 11.6-5.4" fill="none" stroke="${colour}" stroke-width="1.35"/><path d="M-5-3Q0-1.8 5-3M-6 .3Q0 1.4 6 .3" fill="none" stroke="#b39b71" stroke-width=".8" opacity=".65"/>`;
    if(['Moon','Mercury','Mars'].includes(body.body))art+=`<circle cx="${(-radius*.28).toFixed(2)}" cy="${(-radius*.28).toFixed(2)}" r="${(radius*.18).toFixed(2)}" fill="${p.sky}" opacity=".17"/><circle cx="${(radius*.35).toFixed(2)}" cy="${(radius*.22).toFixed(2)}" r="${(radius*.24).toFixed(2)}" fill="${p.sky}" opacity=".12"/>`;
    if(['Venus','Uranus','Neptune'].includes(body.body))art+=`<path d="M${(-radius*.65).toFixed(2)} ${(-radius*.27).toFixed(2)}Q0 ${(-radius*.48).toFixed(2)} ${(radius*.65).toFixed(2)} ${(-radius*.27).toFixed(2)}" fill="none" stroke="#ffffff" stroke-width=".85" opacity=".48"/>`;
    return `<g data-planet-body="${body.body}" data-planet-x="${body.x.toFixed(4)}" data-planet-y="${body.y.toFixed(4)}" data-source-x="${body.sourceX.toFixed(4)}" data-source-y="${body.sourceY.toFixed(4)}" data-altitude="${body.altitude.toFixed(6)}" data-azimuth="${body.azimuth.toFixed(6)}" transform="translate(${body.x.toFixed(4)} ${body.y.toFixed(4)})"><g data-planet-symbol="true" transform="scale(${scale})">${art}</g></g>`;
  }
  function labelsFor(markers,scale){
    const labels=[],fontSize=9.5,margin=8;
    const inside=box=>[[box.x,box.y],[box.x+box.width,box.y],[box.x,box.y+box.height],[box.x+box.width,box.y+box.height]].every(([x,y])=>Math.hypot(x-300,y-310)<=198);
    const overlap=(a,b)=>a.x<b.x+b.width+3&&a.x+a.width+3>b.x&&a.y<b.y+b.height+3&&a.y+a.height+3>b.y;
    for(const body of markers){
      const width=Math.ceil(body.body.length*fontSize*.61+2),height=12,radius=(body.body==='Saturn'?14:planetRadii[body.body])*scale;
      const candidates=[];
      for(const [dx,dy] of [[radius+margin,-height/2],[-radius-margin-width,-height/2],[-width/2,radius+margin],[-width/2,-radius-margin-height],[radius+margin,-radius-height],[-radius-margin-width,-radius-height],[radius+margin,radius],[-radius-margin-width,radius]])candidates.push({x:body.x+dx,y:body.y+dy,width,height});
      // Crowded conjunctions and near-edge bodies receive a leader to the
      // nearest available space inside the circular crop, rather than a clipped name.
      for(let y=124;y<496;y+=15)for(let x=109;x<490-width;x+=18)candidates.push({x,y,width,height});
      const valid=candidates.filter(box=>inside(box)&&!labels.some(label=>overlap(box,label))&&!markers.some(marker=>{
        const r=(marker.body==='Saturn'?14:planetRadii[marker.body])*scale+3;
        return Math.hypot(Math.max(box.x-marker.x,0,marker.x-box.x-box.width),Math.max(box.y-marker.y,0,marker.y-box.y-box.height))<r;
      }));
      valid.sort((a,b)=>Math.hypot(a.x+a.width/2-body.x,a.y+a.height/2-body.y)-Math.hypot(b.x+b.width/2-body.x,b.y+b.height/2-body.y));
      if(!valid.length)throw new Error('This cropped sky is too crowded for readable planet names. Reduce the zoom or choose another focus.');
      labels.push({...valid[0],body:body.body,markerX:body.x,markerY:body.y});
    }
    return labels;
  }
  function render(options,planetMode){
    const data=calculate(options),p=palettes[options.palette]||palettes.midnight;
    const title=options.title||(planetMode?'Our little universe':'The night we met');
    const displayDate=calendarDate(options,data);
    const view=planetMode?planetView(options,data):{mode:'full',zoom:1,center:{x:300,y:310},project:(altitude,azimuth)=>project(altitude,azimuth)};
    const description=`Calculated sky above ${data.latitude}, ${data.longitude}, elevation ${data.elevation} m at ${data.dateUtc}. ${view.mode==='focus'?`Crop centred on ${view.target}; its circular edge is a crop boundary, not the horizon. Orientation is inherited from the full north-up, east-left chart.`:'North at top; east at left. The circular edge is the ideal level horizon.'} No atmospheric refraction. Planet symbols are enlarged illustrations, not telescope appearances or physical sizes.`;
    const provenance={dateUtc:data.dateUtc,displayDate,timeZone:options.timeZone,latitude:data.latitude,longitude:data.longitude,elevation:data.elevation,engine:'Astronomy Engine 2.1.19',starCatalog:catalogInfo.source,starLicense:catalogInfo.license,projection:'stereographic',refraction:false,starsAboveHorizon:data.stars.length,sunAltitude:data.sunAltitude,planets:data.planets.map(({body,altitude,azimuth,distanceAu})=>({body,altitude,azimuth,distanceAu}))};
    if(planetMode){provenance.planetView=view.mode;provenance.planetTarget=view.target;provenance.planetZoom=view.zoom;provenance.skyCrop={sourceCenterX:view.center.x,sourceCenterY:view.center.y,centerX:300,centerY:310,radius:206,scale:view.zoom,cropEdgeIsHorizon:view.mode==='full'};provenance.shownBodies=view.shown.map(body=>body.body);provenance.planetSymbols='Enlarged illustrative icons; physical size, surface markings, phase and ring tilt are not modelled by the icons.';}
    let svg=`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800" role="img" aria-label="${esc(title)}" data-sky-view="${view.mode}"><title>${esc(title)}</title><desc>${esc(description)}</desc><metadata>${esc(JSON.stringify(provenance))}</metadata><defs><clipPath id="skyClip"><circle cx="300" cy="310" r="206"/></clipPath><radialGradient id="skyGlow"><stop offset="0" stop-color="${p.star}" stop-opacity=".065"/><stop offset="1" stop-color="${p.star}" stop-opacity="0"/></radialGradient></defs><rect width="600" height="800" fill="${p.paper}"/><rect x="25" y="25" width="550" height="750" fill="none" stroke="${p.border||p.gold}" stroke-width=".7"/><rect x="34" y="34" width="532" height="732" fill="none" stroke="${p.border||p.gold}" stroke-width=".3" opacity=".42"/>`;
    svg+=txt(300,65,8.5,p.ink,planetMode?(view.mode==='focus'?'A CLOSER LOOK AT YOUR UNIVERSE':'THE PLANETS, AT YOUR MOMENT'):'A MOMENT, WRITTEN IN THE STARS','font-family="Arial,sans-serif" letter-spacing="2.1"');
    svg+=`<circle cx="300" cy="310" r="213" fill="none" stroke="${p.border||p.gold}" stroke-width=".65" opacity=".7"/><circle cx="300" cy="310" r="206" fill="${view.mode==='focus'?p.paper:p.sky}"/><g clip-path="url(#skyClip)">`;
    const sourceCenter=view.project(90,0);
    if(view.mode==='focus')svg+=`<circle data-ideal-horizon="true" cx="${sourceCenter.x.toFixed(3)}" cy="${sourceCenter.y.toFixed(3)}" r="${206*view.zoom}" fill="${p.sky}" stroke="${p.gold}" stroke-width=".7"/><circle cx="${sourceCenter.x.toFixed(3)}" cy="${sourceCenter.y.toFixed(3)}" r="${206*view.zoom}" fill="url(#skyGlow)"/>`;
    else svg+=`<circle cx="300" cy="310" r="206" fill="url(#skyGlow)"/>`;
    // Rings are real altitude guides (30° and 60°); radial lines mark cardinal directions.
    for(const alt of [30,60])svg+=`<circle cx="${sourceCenter.x.toFixed(3)}" cy="${sourceCenter.y.toFixed(3)}" r="${(206*Math.tan((90-alt)*D2R/2)*view.zoom).toFixed(2)}" fill="none" stroke="${p.star}" stroke-width=".35" opacity=".13"/>`;
    const north=view.project(0,0),south=view.project(0,180),east=view.project(0,90),west=view.project(0,270);
    svg+=`<path d="M${east.x.toFixed(2)} ${east.y.toFixed(2)}L${west.x.toFixed(2)} ${west.y.toFixed(2)}M${north.x.toFixed(2)} ${north.y.toFixed(2)}L${south.x.toFixed(2)} ${south.y.toFixed(2)}" stroke="${p.star}" stroke-width=".3" opacity=".1"/>`;
    for(const s of data.stars){const xy=view.project(s.altitude,s.azimuth),r=Math.max(.32,1.9-.23*s.mag),opacity=planetMode?Math.max(.13,.42-.035*s.mag):Math.max(.3,.98-.095*s.mag);svg+=`<circle data-catalogue-star="${esc(s.id)}" cx="${xy.x.toFixed(2)}" cy="${xy.y.toFixed(2)}" r="${r.toFixed(2)}" fill="${p.star}" opacity="${opacity.toFixed(3)}"/>`;}
    if(planetMode){
      const scale=view.mode==='focus'?1.25+.4*(view.zoom-1):1;
      for(const body of view.shown)svg+=planetSymbol(body,p,scale);
      for(const label of labelsFor(view.shown,scale)){
        const center=label.x+label.width/2,y=label.y+9.5,endY=label.markerY< label.y?label.y-2:label.y+label.height+2;
        svg+=`<path d="M${label.markerX.toFixed(3)} ${label.markerY.toFixed(3)}L${center.toFixed(3)} ${endY.toFixed(3)}" fill="none" stroke="${p.gold}" stroke-width=".45" opacity=".7"/><text data-planet-label="${label.body}" data-label-left="${label.x.toFixed(3)}" data-label-top="${label.y.toFixed(3)}" data-label-width="${label.width}" data-label-height="${label.height}" x="${center.toFixed(3)}" y="${y.toFixed(3)}" font-family="Arial,sans-serif" font-size="9.5" text-anchor="middle" fill="${p.star}">${label.body}</text>`;
      }
    }
    svg+='</g>';
    if(view.mode==='full'){svg+=txt(300,89,8,p.ink,'N','font-family="Arial,sans-serif"');svg+=txt(78,313,8,p.ink,'E','font-family="Arial,sans-serif"');svg+=txt(522,313,8,p.ink,'W','font-family="Arial,sans-serif"');svg+=txt(300,539,8,p.ink,'S','font-family="Arial,sans-serif"');}
    else svg+=txt(300,546,8.5,p.ink,`${view.target.toUpperCase()} · A LITTLE CLOSER`,'font-family="Arial,sans-serif" letter-spacing="1.5"');
    svg+=txt(300,587,39,p.ink,title,fit(title,39));svg+=txt(300,621,16,p.ink,options.message||'Your moment, kept forever.',`font-style="italic" ${fit(options.message||'',16)}`);
    svg+=`<path d="M282 640H318" stroke="${p.border||p.gold}" stroke-width=".65"/>`;
    svg+=small(667,String(options.names||'Your names').toUpperCase(),p.ink,12);
    svg+=small(692,options.place||'Your special place',p.ink,10);
    svg+=small(719,friendlyDate(displayDate),p.ink,10);
    return svg+'</svg>';
  }
  return {init,validate,resolveLocalDateTime,getMetadata,calculate,project,getPlanetView,renderStarMap:options=>render(options,false),renderPlanetMap:options=>render(options,true)};
});
