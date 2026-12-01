(function(){
 'use strict';
 const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const defaults={latitude:'53.349805',longitude:'-6.260310',elevation:'0',time:'22:00:00',timeZone:'Europe/Dublin',disambiguation:'reject'};
 function mount(container,saved={},onChange=()=>{},options={}){
  const d={...defaults,...saved};
  container.innerHTML=`<fieldset class="sky-fields"><legend>The exact place. The exact moment.</legend><p class="field-help">Change the city and country above to find its coordinates and time zone. A city result uses its centre; enter the venue’s coordinates below for a more precise event location.</p><div class="place-search"><button type="button" class="text-button" id="findPlace">Find this place</button><p class="field-help" id="placeSearchStatus" role="status">Your current coordinates calculate this sky. Changing the place starts a city lookup.</p><div id="placeMatches" class="place-matches" aria-label="Matching places"></div><p class="field-help">City data: <a href="https://www.geonames.org/" target="_blank" rel="noopener noreferrer">GeoNames</a> via <a href="https://open-meteo.com/en/docs/geocoding-api" target="_blank" rel="noopener noreferrer">Open-Meteo</a>.</p><button type="button" class="text-button" id="useManualCoordinates" hidden>Use the coordinates entered below</button></div><div class="form-row"><label>Latitude (north + / south −)<input id="latitude" name="latitude" type="number" min="-90" max="90" step="any" value="${escape(d.latitude)}" required></label><label>Longitude (east + / west −)<input id="longitude" name="longitude" type="number" min="-180" max="180" step="any" value="${escape(d.longitude)}" required></label></div><div class="gps-actions"><button type="button" class="text-button" id="useGps">⌖ Use this device’s location</button><a id="checkCoordinates" target="_blank" rel="noopener noreferrer">Check point on map ↗</a></div><p class="field-help" id="gpsStatus" role="status">Check the map point against your event location.</p><div class="form-row"><label>Event time (24-hour)<input id="time" name="time" type="time" value="${escape(d.time)}" step="1" required></label><label>Elevation (metres)<input id="elevation" name="elevation" type="number" min="-500" max="9000" value="${escape(d.elevation)}" step="any" required></label></div><label>Event time zone<input id="timeZone" name="timeZone" list="timeZones" value="${escape(d.timeZone)}" placeholder="e.g. Europe/Dublin" required autocomplete="off"><datalist id="timeZones"></datalist></label><label>Repeated daylight-saving time<select id="disambiguation"><option value="reject">Ask me if the clock time is ambiguous</option><option value="earlier">First occurrence of a repeated time</option><option value="later">Second occurrence of a repeated time</option></select></label><p class="field-help">City lookup sets the location’s time zone. For manually entered or GPS coordinates, check the event’s time zone yourself. Missing clock times during daylight-saving changes are rejected.</p><label class="check-label"><input type="checkbox" id="confirmSky" ${d.confirmSky==='yes'?'checked':''} required><span>I confirm these are the event’s coordinates, local date, time and time zone.</span></label><p id="skyCalculationStatus" class="sky-calculation-status" role="status"></p></fieldset>`;
  const q=id=>container.querySelector('#'+id),locationInput=options.locationInput||null;
  q('disambiguation').value=d.disambiguation;
  try{const zones=Intl.supportedValuesOf('timeZone');q('timeZones').innerHTML=['UTC',...zones].map(zone=>`<option value="${escape(zone)}"></option>`).join('');}catch{q('timeZones').innerHTML='<option value="Europe/Dublin"></option><option value="UTC"></option>';}
  let active=true,revision=0,gpsRevision=0,timer=null,controller=null,state='ready',problem='',lastQuery=locationInput?.value.trim()||'';
  const previousTemporal={time:d.time,timeZone:d.timeZone};
  const query=()=>locationInput?.value.trim()||'';
  const ready=()=>state==='ready'||state==='manual';
  function clearValidity(){locationInput?.setCustomValidity?.('');}
  function cancelLookup(){revision++;gpsRevision++;clearTimeout(timer);timer=null;controller?.abort();controller=null;q('useGps').disabled=false;}
  function updateLink(){const lat=Number(q('latitude').value),lon=Number(q('longitude').value);const valid=ready()&&q('latitude').value!==''&&q('longitude').value!==''&&Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180;const link=q('checkCoordinates');if(valid){link.href=`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=16/${lat}/${lon}`;link.removeAttribute('aria-disabled');}else{link.removeAttribute('href');link.setAttribute('aria-disabled','true');}}
  function unresolved(message,next='unresolved'){
   state=next;problem=message;q('confirmSky').checked=false;q('placeMatches').replaceChildren();q('placeSearchStatus').textContent=message;q('useManualCoordinates').hidden=false;
   locationInput?.setCustomValidity?.('Choose the event location or explicitly use the entered coordinates.');updateLink();
  }
  function useManual(notify=true){
   cancelLookup();state='manual';problem='';lastQuery=query();clearValidity();q('confirmSky').checked=false;q('placeMatches').replaceChildren();q('useManualCoordinates').hidden=true;q('placeSearchStatus').textContent='Using the coordinates entered below. Check the map point and event time zone before confirming.';updateLink();if(notify)onChange();
  }
  function validPlace(place){
   if(!place||typeof place.label!=='string'||!place.label.trim()||!Number.isFinite(place.latitude)||Math.abs(place.latitude)>90||!Number.isFinite(place.longitude)||Math.abs(place.longitude)>180||typeof place.timeZone!=='string')return false;
   try{new Intl.DateTimeFormat('en',{timeZone:place.timeZone});return true;}catch{return false;}
  }
  function applyPlace(place,token){
   if(!active||token!==revision||!validPlace(place))return;
   const previousZone=q('timeZone').value;
   q('latitude').value=String(place.latitude);q('longitude').value=String(place.longitude);q('elevation').value=Number.isFinite(place.elevation)&&place.elevation>=-500&&place.elevation<=9000?String(place.elevation):'0';q('timeZone').value=place.timeZone;
   if(previousZone!==place.timeZone)q('disambiguation').value='reject';previousTemporal.timeZone=place.timeZone;
   if(locationInput)locationInput.value=place.label.slice(0,100);
   lastQuery=query();state='ready';problem='';controller=null;clearValidity();q('confirmSky').checked=false;q('placeMatches').replaceChildren();q('useManualCoordinates').hidden=true;
   q('placeSearchStatus').textContent=`Using ${place.label} · ${place.timeZone}. City-centre coordinates; adjust them for the exact venue if needed.`;
   q('gpsStatus').textContent='Coordinates and time zone updated together. Your chosen date and local time were kept.';updateLink();onChange();
  }
  async function search(){
   if(!active||!locationInput)return;
   const text=query();if(controller&&lastQuery===text)return;
   cancelLookup();lastQuery=text;
   if(text.length<2){unresolved('Enter a city and country, or use the event’s coordinates below.');onChange();return;}
   controller=new AbortController();const token=revision,request=controller;
   unresolved('Finding coordinates and time zone for this place…','searching');onChange();
   try{
    if(!window.EverOrbitPlaces?.find)throw new Error('City lookup could not load. Enter coordinates and the event time zone manually.');
    const found=await window.EverOrbitPlaces.find(text,{signal:request.signal});
    if(!active||token!==revision||request.signal.aborted||query()!==text)return;
    controller=null;
    const matches=Array.isArray(found)?found.filter(validPlace):[];
    if(matches.length===1&&matches[0].exactName===true&&!matches[0].requiresChoice){applyPlace(matches[0],token);return;}
    if(!matches.length){unresolved('No matching city found. Check the city and country, or enter the event’s coordinates below.');onChange();return;}
    unresolved('Choose the matching place below to update the coordinates, time zone and sky.','ambiguous');
    for(const place of matches){const button=document.createElement('button');button.type='button';button.className='place-choice';button.textContent=place.label;button.addEventListener('click',()=>applyPlace(place,token));q('placeMatches').append(button);}onChange();
   }catch(error){if(active&&token===revision&&!request.signal.aborted){controller=null;unresolved(error.message||'City lookup is unavailable. Retry or enter the event coordinates and time zone manually.');onChange();}}
  }
  function placeEdited(){
   if(!active||!locationInput)return;
   if(query()===lastQuery&&state==='searching')return;
   cancelLookup();lastQuery=query();unresolved('Place changed. Finding its coordinates and time zone…','pending');onChange();
   timer=setTimeout(()=>{timer=null;search();},450);
  }
  function placeChanged(){if(!active)return;if(query()!==lastQuery)placeEdited();if(timer){clearTimeout(timer);timer=null;search();}}
  locationInput?.addEventListener('input',placeEdited);locationInput?.addEventListener('change',placeChanged);
  q('findPlace').disabled=!locationInput;q('findPlace').addEventListener('click',()=>search());q('useManualCoordinates').addEventListener('click',()=>useManual());
  function changed(event){
   if(!active)return;
   if(['latitude','longitude'].includes(event.target.id))useManual(false);
   if(['time','timeZone'].includes(event.target.id)&&q(event.target.id).value!==previousTemporal[event.target.id]){q('disambiguation').value='reject';previousTemporal[event.target.id]=q(event.target.id).value;}
   if(event.target.id!=='confirmSky')q('confirmSky').checked=false;updateLink();onChange();
  }
  container.addEventListener('input',changed);container.addEventListener('change',changed);
  q('useGps').addEventListener('click',()=>{
   if(!navigator.geolocation){q('gpsStatus').textContent='This browser cannot provide location. Enter event coordinates manually.';return;}
   cancelLookup();const token=gpsRevision;unresolved('Waiting for your device location…','gps');q('gpsStatus').textContent='Waiting for your location permission…';q('useGps').disabled=true;onChange();
   navigator.geolocation.getCurrentPosition(position=>{
    if(!active||token!==gpsRevision)return;
    if(!Number.isFinite(position.coords.latitude)||Math.abs(position.coords.latitude)>90||!Number.isFinite(position.coords.longitude)||Math.abs(position.coords.longitude)>180){q('useGps').disabled=false;unresolved('The device did not return valid coordinates. Enter your event coordinates manually.');onChange();return;}
    q('latitude').value=position.coords.latitude.toFixed(7);q('longitude').value=position.coords.longitude.toFixed(7);
    const hasAltitude=Number.isFinite(position.coords.altitude)&&position.coords.altitude>=-500&&position.coords.altitude<=9000;q('elevation').value=hasAltitude?position.coords.altitude.toFixed(1):'0';
    if(locationInput)locationInput.value='Device location';lastQuery=query();state='manual';problem='';clearValidity();q('confirmSky').checked=false;q('useGps').disabled=false;q('useManualCoordinates').hidden=true;
    q('placeSearchStatus').textContent='Using this device’s coordinates. Set the correct event time zone below.';
    q('gpsStatus').textContent=`Current device position, reported accuracy ±${Math.ceil(position.coords.accuracy)} m. ${hasAltitude?'Elevation supplied by device.':'Altitude unavailable; sea level (0 m) assumed. Edit it if known.'} Use only if this is the event location; check the map and event time zone.`;updateLink();onChange();
   },()=>{if(!active||token!==gpsRevision)return;q('useGps').disabled=false;unresolved('Location unavailable or permission declined. Enter the event’s coordinates manually.');q('gpsStatus').textContent='Location unavailable or permission declined.';onChange();},{enableHighAccuracy:true,timeout:15000,maximumAge:0});
  });
  updateLink();
  return {
   details(){const out={};for(const key of Object.keys(defaults))out[key]=q(key).value.trim();out.confirmSky=q('confirmSky').checked?'yes':'no';return out;},
   options(date){if(!ready())throw new Error(problem||'Choose the event location before calculating this sky.');const x=this.details();if(!x.latitude||!x.longitude||!x.elevation)throw new Error('Enter latitude, longitude and elevation.');const latitude=Number(x.latitude),longitude=Number(x.longitude),elevation=Number(x.elevation);if(!Number.isFinite(latitude)||Math.abs(latitude)>90||!Number.isFinite(longitude)||Math.abs(longitude)>180||!Number.isFinite(elevation)||elevation< -500||elevation>9000)throw new Error('Check the coordinate and elevation ranges.');if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<'1900-01-01'||date>'2100-12-31')throw new Error('Choose an event date between 1900 and 2100.');return {latitude,longitude,elevation,date,localTime:x.time,timeZone:x.timeZone,disambiguation:x.disambiguation};},
   setStatus(text,error=false){q('skyCalculationStatus').textContent=text;q('skyCalculationStatus').classList.toggle('error',error);},
   revokeConfirmation(){q('confirmSky').checked=false;},
   locationReady:ready,
   destroy(){active=false;cancelLookup();clearValidity();locationInput?.removeEventListener('input',placeEdited);locationInput?.removeEventListener('change',placeChanged);container.removeEventListener('input',changed);container.removeEventListener('change',changed);}
  };
 }
 window.EverOrbitSkyControls={mount};
})();
