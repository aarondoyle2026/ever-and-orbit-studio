(function(){
 'use strict';
 function mount(form,values,product,onChange){
  let alive=true,loaded=false,lastError='',record=null;
  const wrapper=document.createElement('div');wrapper.id='astroFields';
  const controlsHost=document.createElement('div');wrapper.append(controlsHost);
  let planetFields=null;
  if(product.planet){
   planetFields=document.createElement('fieldset');planetFields.className='planet-view-fields';planetFields.id='planetViewFields';
   planetFields.innerHTML='<legend>A closer look at your planets</legend><label>Sky view<select id="planetView"><option value="full">Full sky</option><option value="focus">Planet focus</option></select></label><div id="planetFocusOptions"><label>Centre the crop on<select id="planetTarget"><option value="auto">Choose a visible planet automatically</option></select></label><label for="planetZoom">Zoom <output id="planetZoomValue" for="planetZoom">2×</output></label><input id="planetZoom" type="range" min="1" max="4" step="0.25" value="2" aria-label="Planet sky crop zoom"></div><p class="field-help">Planet focus crops the same calculated sky. Planet symbols are enlarged illustrations so they print clearly; they are not telescope images or physical sizes. Only bodies above your event’s horizon can appear. A cropped edge is not the horizon.</p><p id="planetViewStatus" class="field-help" role="status"></p>';
   wrapper.append(planetFields);
   planetFields.querySelector('#planetView').value=values.planetView==='focus'?'focus':'full';
   const zoom=Number(values.planetZoom);planetFields.querySelector('#planetZoom').value=Number.isFinite(zoom)&&zoom>=1&&zoom<=4?String(zoom):'2';
   const initialTarget=values.planetTarget||'auto';
   for(const body of ['Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune','Sun','Moon']){const option=document.createElement('option');option.value=option.textContent=body;planetFields.querySelector('#planetTarget').append(option);}
   planetFields.querySelector('#planetTarget').value=initialTarget;
   if(!planetFields.querySelector('#planetTarget').value)planetFields.querySelector('#planetTarget').value='auto';
  }
  const about=document.createElement('details');about.className='method-note';about.innerHTML='<summary>About map accuracy <span>+</span></summary><p>The map uses astronomical calculations and catalogue stars at your entered location and UTC moment. The circular edge is an ideal level horizon; north is at the top and east is to the left, as on a chart viewed looking up.</p><p>Coordinates and device GPS have measurement limits. Cloud, buildings, terrain, light pollution and weather are not modelled. Near-horizon appearance also depends on atmospheric conditions. A calculated chart cannot promise 100% physical accuracy or that a star was visible.</p><p id="astroMethodDetails">Loading the calculation method…</p><p><a href="https://github.com/cosinekitty/astronomy" target="_blank" rel="noopener noreferrer">Astronomy Engine methods ↗</a> · <a id="starCatalogueSource" href="https://github.com/ofrohn/d3-celestial" target="_blank" rel="noopener noreferrer">Star catalogue source ↗</a></p>';
  if(product.planet)about.querySelector('p').textContent='The full-sky map uses astronomical calculations at your entered location and UTC moment. Its circular edge is the ideal level horizon; north is at the top and east at the left. Planet focus crops that same projection around the selected above-horizon body. Its circular crop edge is not the horizon.';
  wrapper.append(about);form.querySelector('#editorNotice').before(wrapper);
  const controls=window.EverOrbitSkyControls.mount(controlsHost,{...values,confirmSky:'no'},onChange,{locationInput:form.querySelector('#location')});
  function planetOptions(){
   if(!planetFields)return {};
   return {planetView:planetFields.querySelector('#planetView').value,planetTarget:planetFields.querySelector('#planetTarget').value,planetZoom:planetFields.querySelector('#planetZoom').value};
  }
  function refreshPlanetControls(){
   if(!planetFields)return;
   const full=planetFields.querySelector('#planetView').value==='full';
   planetFields.querySelector('#planetFocusOptions').hidden=full;
   planetFields.querySelector('#planetZoomValue').textContent=Number(planetFields.querySelector('#planetZoom').value).toLocaleString('en-IE',{maximumFractionDigits:2})+'×';
  }
  function focusChanged(){
   if(!alive)return;
   record=null;lastError='';refreshPlanetControls();onChange();
  }
  planetFields?.addEventListener('input',focusChanged);planetFields?.addEventListener('change',focusChanged);refreshPlanetControls();
  function showPlanetChoices(view){
   if(!planetFields)return;
   const select=planetFields.querySelector('#planetTarget'),selected=select.value||'auto',available=new Set(view.availableBodies.map(body=>body.body));
   for(const option of select.querySelectorAll('option'))if(option.value!=='auto'){option.disabled=!available.has(option.value);option.textContent=option.value+(option.disabled?' — below the horizon':'');}
   select.value=selected;
  }
  const ready=(async()=>{
   if(!window.EverOrbitSky)throw new Error('The astronomy engine could not load.');
   await window.EverOrbitSky.init();
   if(!alive)return;
   loaded=true;
   const metadata=window.EverOrbitSky.getMetadata?.()||{};
   if(metadata.starSource&&/^https:\/\//.test(metadata.starSource))about.querySelector('#starCatalogueSource').href=metadata.starSource;
   about.querySelector('#astroMethodDetails').textContent=metadata.accuracyNote||metadata.accuracy||'Positions are calculated using Astronomy Engine. This is a finite-precision model, with stars limited to the included catalogue and planets above the ideal horizon. Supported event dates: 1900–2100.';
  })();
  function render(details){
   if(!loaded||!alive)return null;
   try{
    const input=controls.options(details.date);
    const resolved=window.EverOrbitSky.resolveLocalDateTime(input.date,input.localTime,input.timeZone,input.disambiguation);
    const dateUtc=resolved instanceof Date?resolved.toISOString():typeof resolved==='string'?resolved:resolved.dateUtc||resolved.utc||resolved.instant;
    if(!dateUtc)throw new Error('The event time could not be resolved.');
    const focus=planetOptions();
    const options={latitude:input.latitude,longitude:input.longitude,elevation:input.elevation,dateUtc,timeZone:input.timeZone,displayDate:details.date,names:details.names||'Your names',message:details.message||'Your moment, kept forever.',place:details.location||'Your special place',palette:details.palette||'midnight',title:product.planet?'Our little universe':product.id==='wedding'?'Our wedding sky':'The night we met',...focus};
    let planetScene=null;
    if(product.planet){
     showPlanetChoices(window.EverOrbitSky.getPlanetView({...options,planetView:'full',planetTarget:'auto'}));
     planetScene=window.EverOrbitSky.getPlanetView(options);
    }
    const output=product.planet?window.EverOrbitSky.renderPlanetMap(options):window.EverOrbitSky.renderStarMap(options);
    if(typeof output!=='string')throw new Error('The map could not be rendered.');
    record={...input,dateUtc,...focus};lastError='';
    if(planetScene){
     const actualPlanets=planetScene.availableBodies.filter(body=>body.isPlanet).map(body=>body.body),names=planetScene.shownBodies.map(body=>body.body);
     const availability=actualPlanets.length?`${actualPlanets.length} planet${actualPlanets.length===1?' is':'s are'} above this event’s horizon: ${actualPlanets.join(', ')}.`:'No planets are above this event’s horizon. The Sun and Moon are shown only if they are above it.';
     planetFields.querySelector('#planetViewStatus').textContent=availability+(planetScene.mode==='focus'?` Focused on ${planetScene.target} at ${planetScene.zoom}×; this crop includes ${names.join(', ')}.`:' Choose Planet focus to crop and enlarge the symbols.');
    }
    controls.setStatus(`Calculated for ${input.latitude.toFixed(6)}°, ${input.longitude.toFixed(6)}° · ${new Date(dateUtc).toISOString().replace('T',' ').replace('.000Z',' UTC')} · ${input.timeZone}. Confirm the event details to download.`);
    return output;
   }catch(error){record=null;lastError=error.message||'Check the event details.';if(planetFields)planetFields.querySelector('#planetViewStatus').textContent=lastError;controls.setStatus(lastError,true);return null;}
  }
  const coordinateKeys=['date','time','timeZone','disambiguation','latitude','longitude','elevation','location'];
  function revoke(event){if(coordinateKeys.includes(event.target.id))controls.revokeConfirmation();}
  form.addEventListener('input',revoke);
  form.addEventListener('change',revoke);
  const dateInput=form.querySelector('#date');
  function dateChanged(){if(!alive)return;controls.revokeConfirmation();record=null;onChange();}
  dateInput?.addEventListener('input',dateChanged);
  dateInput?.addEventListener('change',dateChanged);
  return {
   ready,
   isPending(){return !controls.locationReady()||!!(product.planet&&loaded&&!record&&lastError);},
   render,
   details(){return {...controls.details(),...planetOptions(),...(record?{dateUtc:record.dateUtc}:{})};},
   validate(){if(!loaded||!record||lastError||!controls.locationReady()){controls.setStatus(lastError||'Choose the event location and wait for a valid sky calculation before downloading.',true);return false;}let current;try{current={...controls.options(dateInput?.value||record.date),...planetOptions()};}catch(error){controls.setStatus(error.message,true);return false;}if(['date','localTime','timeZone','disambiguation','latitude','longitude','elevation',...(product.planet?['planetView','planetTarget','planetZoom']:[])].some(key=>current[key]!==record[key])){controls.setStatus('The event or crop changed. Recalculate the sky before downloading.',true);return false;}if(controls.details().confirmSky!=='yes'){controls.setStatus('Confirm that these coordinates and this local date, time and time zone match your event.',true);controlsHost.querySelector('#confirmSky').focus();return false;}return true;},
   destroy(){alive=false;controls.destroy();form.removeEventListener('input',revoke);form.removeEventListener('change',revoke);planetFields?.removeEventListener('input',focusChanged);planetFields?.removeEventListener('change',focusChanged);dateInput?.removeEventListener('input',dateChanged);dateInput?.removeEventListener('change',dateChanged);wrapper.remove();}
  };
 }
 window.EverOrbitAstro={mount};
})();
