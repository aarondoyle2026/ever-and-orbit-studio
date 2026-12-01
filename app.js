'use strict';
const PRODUCTS = window.EverOrbitProducts;
const $ = selector => document.querySelector(selector);
const STORAGE_KEY='ever-orbit-gift-bag-v1';
const templateCache=new Map();
let selectedProduct=null, filter='all', occasion=null, editorSerial=0, toastTimeout;
let astroEditor=null, uploadState={photoData:null,photoName:'',photoWidth:0,photoHeight:0,audioSamples:null,audioName:'',audioFile:null};
let lyricsFrameError='';
let recordingUpload=null,recordingRequest=0,recordingPending=false;
let photoRequest=0,audioRequest=0,pngRequest=0,pdfRequest=0,editorReady=false,pngPending=false,pdfPending=false;
const mediaPending={photo:false,audio:false};
const FIELD_LIMITS={names:80,message:240,date:40,location:100,palette:20,cardOccasion:30,firstDate:40,secondDate:40,title:100,song:100,artist:100,lyrics:6000,songUrl:512,recordingUrl:512,frontMessage:450,vowLeft:240,vowRight:240,latitude:40,longitude:40,elevation:40,time:40,timezone:100,timeZone:100,utcOffset:40,offset:40,disambiguation:40,dateUtc:100,utc:100,utcDate:100,eventTime:40,timeMode:40,confirmSky:8,photoName:40,audioName:40,printFormat:30,insideMessage:700,photoFit:20,photoX:10,photoY:10,photoZoom:10,planetView:10,planetTarget:12,planetZoom:12};
const assetFor=p=>p.asset||p.id;
function qrLink(value){const url=window.EverOrbitQR.validateUrl(value);if(window.location?.origin&&new URL(url).origin===window.location.origin)throw new Error('Use a public media link that opens without signing into your private studio.');return url;}
const cleanDetails=details=>Object.fromEntries(Object.entries(details).filter(([k,v])=>Object.hasOwn(FIELD_LIMITS,k)&&typeof v==='string').map(([k,v])=>[k,v.slice(0,FIELD_LIMITS[k])]));
const dialogTriggers=new WeakMap();
let storageAvailable=true;
let giftBag=[];
try {
  const saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||'[]');
  if(Array.isArray(saved))giftBag=saved.filter(item=>item&&typeof item==='object'&&PRODUCTS.some(p=>p.id===item.productId)&&typeof item.key==='string'&&item.details&&typeof item.details==='object'&&!Array.isArray(item.details)).slice(0,40).map(item=>({key:item.key.slice(0,100),productId:item.productId,details:cleanDetails(item.details)}));
}catch {storageAvailable=false;}

function toast(message){$('#toast').textContent=message;$('#toast').classList.add('visible');clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>$('#toast').classList.remove('visible'),3000);}
function persist(){try{localStorage.setItem(STORAGE_KEY,JSON.stringify(giftBag));}catch{storageAvailable=false;toast('Saved for this visit. Browser storage is unavailable.');}updateBag();}
function updateBag(){
  $('#bagCount').textContent=giftBag.length;
  const list=$('#bagItems');list.replaceChildren();
  if(!giftBag.length){const empty=document.createElement('div');empty.className='empty-bag';empty.innerHTML='<span>♡</span>Your next thoughtful gift starts here.';list.append(empty);}
  giftBag.forEach(item=>{
    const product=PRODUCTS.find(p=>p.id===item.productId);
    const row=document.createElement('article');row.className='bag-item';
    const img=document.createElement('img');img.src=`assets/${assetFor(product)}.svg`;img.alt=product.name;
    const info=document.createElement('div');const heading=document.createElement('h3');heading.textContent=product.name;
    const detail=document.createElement('p');detail.textContent=item.details.names||'Your personal design';
    const edit=document.createElement('button');edit.textContent='Edit details';edit.addEventListener('click',()=>{closeDialog($('#bag'));openEditor(product.id,item.details,item.key);});
    info.append(heading,detail,edit);
    if(product.photo||product.audio){const note=document.createElement('p');note.className='upload-note';note.textContent=product.photo?'Photo stays on your device; reattach when editing.':item.details.recordingUrl?'Recording QR link saved; reattach audio to edit its waveform.':'Audio stays on your device; reattach when editing.';info.append(note);}
    const actions=document.createElement('div');actions.className='bag-item-price';const remove=document.createElement('button');remove.textContent='Remove';remove.setAttribute('aria-label',`Remove ${product.name}`);remove.addEventListener('click',()=>{giftBag=giftBag.filter(x=>x.key!==item.key);persist();});actions.append(remove);
    row.append(img,info,actions);list.append(row);
  });
  $('#bagSummary').replaceChildren();
  if(giftBag.length){const summary=document.createElement('p');summary.className='muted';summary.textContent=`${giftBag.length} ${giftBag.length===1?'design':'designs'} saved on this device.`;$('#bagSummary').append(summary);}
  $('#exportBag').disabled=!giftBag.length;
}
function renderProducts(){
  const search=($('#productSearch')?.value||'').trim().toLocaleLowerCase();
  let visible=PRODUCTS.filter(p=>(filter==='all'||p.categories.includes(filter))&&(!occasion||p.occasions.includes(occasion))&&(!search||`${p.name} ${p.type} ${p.desc} ${p.categories.join(' ')} ${p.occasions.join(' ')}`.toLocaleLowerCase().includes(search)));
  const sort=$('#sort').value;if(sort==='low')visible.sort((a,b)=>a.name.localeCompare(b.name));if(sort==='high')visible.sort((a,b)=>b.name.localeCompare(a.name));
  $('#productGrid').innerHTML=visible.map(p=>`<article class="product-card"><div class="product-visual ${p.id}"><span class="product-tag">${p.tag}</span><button class="save-icon" data-open="${p.id}" aria-label="${p.keepsakeStudio||p.collage?'Create':'Personalise and save'} ${p.name}">♡</button><a href="#personalise-${p.id}" data-open="${p.id}" aria-label="Create ${p.name}"><img src="assets/${assetFor(p)}.svg" alt="${p.name} digital design" loading="lazy" width="600" height="800"></a></div><div class="product-info"><div class="product-type">${p.type}</div><div class="product-title-row"><h3><a href="#personalise-${p.id}" data-open="${p.id}">${p.name}</a></h3></div><p>${p.desc}</p><button class="product-action" data-open="${p.id}">Make it yours <span>↗</span></button></div></article>`).join('')||'<p class="empty-results">No designs match yet. Try another word or choose “All the lovely things”.</p>';
  $('#resultStatus').textContent=`${visible.length} designs shown`;
  if($('#productCount'))$('#productCount').textContent=String(PRODUCTS.length);
  document.querySelectorAll('[data-filter]').forEach(button=>{const active=button.dataset.filter===filter&&!occasion;button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));});
}
function setFilter(category){filter=category;occasion=null;renderProducts();}
function showDialog(dialog){if(dialog.open)return;dialogTriggers.set(dialog,document.activeElement);dialog.showModal();document.body.style.overflow='hidden';}
function closeDialog(dialog){dialog.close();}
function syncEditorActions(){
  const loading=!editorReady||mediaPending.photo||mediaPending.audio||pdfPending||recordingPending||!!astroEditor?.isPending?.()||!!(selectedProduct?.lyricsFrame&&lyricsFrameError);
  $('#downloadSvg').disabled=loading||pngPending;$('#downloadPng').disabled=loading||pngPending;if($('#printDesign'))$('#printDesign').disabled=loading||pngPending;if($('#downloadPdf'))$('#downloadPdf').disabled=loading||pngPending;
  const save=$('#personaliseForm button[type="submit"]');if(save)save.disabled=loading;
}
function cancelRecordingUpload(){recordingRequest++;recordingUpload?.abort();recordingUpload=null;recordingPending=false;if($('#shareRecording'))$('#shareRecording').disabled=false;}
function clearEditorMedia(){photoRequest++;audioRequest++;pngRequest++;pdfRequest++;cancelRecordingUpload();editorReady=false;pngPending=false;pdfPending=false;mediaPending.photo=mediaPending.audio=false;uploadState={photoData:null,photoName:'',photoWidth:0,photoHeight:0,audioSamples:null,audioName:'',audioFile:null};syncEditorActions();}
function removeEditorPhoto(){photoRequest++;mediaPending.photo=false;uploadState.photoData=null;uploadState.photoName='';uploadState.photoWidth=uploadState.photoHeight=0;const input=$('#customerPhoto');if(input)input.value='';renderPreview();syncEditorActions();}

document.querySelectorAll('dialog').forEach(dialog=>{
  dialog.addEventListener('close',()=>{if(dialog.id==='editor'&&!dialog.open){editorSerial++;clearEditorMedia();astroEditor?.destroy?.();astroEditor=null;}const anotherOpen=document.querySelector('dialog[open]');document.body.style.overflow=anotherOpen?'hidden':'';if(!anotherOpen){const trigger=dialogTriggers.get(dialog);if(trigger?.isConnected)trigger.focus();}});
  dialog.addEventListener('click',event=>{if(event.target===dialog){const rect=dialog.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)dialog.close();}});
});
function setExtraFields(product,details){
  $('#extraFields')?.remove();
  const fields=document.createElement('div');fields.id='extraFields';fields.className='extra-fields';$('#dateLabel').parentElement.before(fields);
  function field(key,label,type='text',max=100){const wrapper=document.createElement('label');wrapper.textContent=label;const input=document.createElement(type==='textarea'?'textarea':'input');input.id=key;if(type!=='textarea')input.type=type;else input.rows=4;input.maxLength=max;input.value=details[key]||'';wrapper.append(input);fields.append(wrapper);return input;}
  function help(text){const note=document.createElement('p');note.className='field-help';note.textContent=text;fields.append(note);return note;}
  function linkedField(key,label){const input=field(key,label,'url',512);input.placeholder='https://';input.autocomplete='off';const link=document.createElement('a');link.className='text-button media-test-link';link.target='_blank';link.rel='noopener noreferrer';link.textContent=key==='songUrl'?'Test song link ↗':'Test recording link ↗';link.hidden=true;fields.append(link);const update=()=>{try{link.href=qrLink(input.value.trim());link.hidden=false;}catch{link.removeAttribute('href');link.hidden=true;}};input.addEventListener('input',update);update();return input;}
  if(details.title!==undefined)field('title','Print title','text',80);
  if(product.id==='story'){
    const first=field('firstDate','First hello','date');first.value=details.firstDate||'2020-06-14';first.required=true;const second=field('secondDate','Next chapter','date');second.value=details.secondDate||'2022-09-21';second.required=true;
  }else if(product.id==='occasion'){
    const label=document.createElement('label');label.textContent='Occasion';const select=document.createElement('select');select.id='cardOccasion';select.innerHTML='<option value="thankyou">A little thank you</option><option value="congratulations">A big congratulations</option><option value="birthday">A happy birthday</option>';label.append(select);fields.append(label);if(details.cardOccasion)select.value=details.cardOccasion;
  }
  if(product.photo){
    const fitLabel=document.createElement('label');fitLabel.textContent='Photo framing';const fit=document.createElement('select');fit.id='photoFit';fit.innerHTML=product.lyricsFrame?'<option value="contain">Whole photo inside the circle</option><option value="cover">Fill the circle (centre crop)</option>':'<option value="contain">Show the whole photo</option><option value="cover">Fill the frame (centre crop)</option>';fit.value=details.photoFit||'contain';fitLabel.append(fit);fields.append(fitLabel);
    if(product.photoCard){field('frontMessage','Your message on the front','textarea',450);help('Add your own picture and up to 450 characters on the front. You can also write a separate message inside the folded card.');}
    else{
    field('song','Your song title','text',100);field('artist','Artist','text',100);linkedField('songUrl','Link to your selected song');
    help('Paste the song’s share link from Spotify, Apple Music, YouTube or another music service. The printed QR opens that exact link. Check it with “Test song link”; playback depends on the service and may require sign-in.');
    const lyrics=field('lyrics',product.lyricsFrame?'Paste your song lyrics or your own words':'Your own or permitted words (optional)','textarea',6000);lyrics.rows=product.lyricsFrame?10:6;lyrics.required=!!product.lyricsFrame;lyrics.placeholder=product.lyricsFrame?'Paste the words you want around your photograph…':'';
    help(product.lyricsFrame?'Paste up to 6,000 characters. The words circle your photograph in curved lines, with the song QR underneath. Any words that do not fit legibly continue on extra PDF pages. Use your own writing or lyrics you have permission to reproduce.':'Up to 6,000 characters. Short text appears on the photo print; longer words print in full on accompanying PDF pages. Use your own writing or words cleared for this use.');
    const label=document.createElement('label');label.className='rights-check';const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.id='lyricsPermission';checkbox.checked=false;label.append(checkbox,document.createTextNode('I own these words or have permission for their use. This declaration does not grant a copyright licence.'));fields.append(label);
    }
    const file=field('customerPhoto','Your photo','file');file.accept='image/jpeg,image/png,image/webp';file.value='';file.removeAttribute('maxlength');file.addEventListener('change',event=>loadEditorPhoto(event.target.files[0]));
    help('JPG, PNG or WebP, up to 15 MB and 24 megapixels. Choose whole-photo framing to preserve the entire picture, or fill the frame for a centred crop. Inspect the print preview before downloading. Your photo stays on this device and is cleared on close.');
    if(details.photoName)help(`Previously selected: ${details.photoName}. Reattach your photo; it was not stored.`);
    const remove=document.createElement('button');remove.type='button';remove.className='text-button';remove.textContent='Remove photo';remove.addEventListener('click',removeEditorPhoto);fields.append(remove);
  }
  if(product.card){const inside=field('insideMessage','Inside message for your folded card','textarea',650);inside.rows=5;const label=document.createElement('label');label.textContent='Card preview';const view=document.createElement('select');view.id='cardView';view.innerHTML='<option value="front">Artwork front</option><option value="outside">Outside print sheet</option><option value="inside">Inside print sheet</option>';label.append(view);fields.append(label);help('Fold A4 paper for an A5 card, or A3 paper for an A4 card. The PDF contains outside and inside sheets. Print two-sided at Actual size, flip on the short edge, then fold down the centre.');}
  if(product.id==='vows'){field('vowLeft','Your first promise','textarea',240);field('vowRight','Your second promise','textarea',240);help('Each promise is wrapped into five readable lines. Shorten the words if the preview reports too many lines.');}
  if(product.coordinates){const lat=field('latitude','Latitude (−90 to 90)','number',40);lat.min='-90';lat.max='90';lat.step='any';lat.required=true;const lon=field('longitude','Longitude (−180 to 180)','number',40);lon.min='-180';lon.max='180';lon.step='any';lon.required=true;help('Enter the event’s decimal coordinates. Positive latitude is north; positive longitude is east. This is coordinate typography, not a street map.');}
  if(product.audio){const file=field('customerAudio','Your own voice note or recording','file');file.accept='.mp3,.wav,.m4a,.ogg,audio/mpeg,audio/wav,audio/mp4,audio/ogg';file.value='';file.removeAttribute('maxlength');file.addEventListener('change',event=>loadEditorAudio(event.target.files[0]));help('MP3, WAV, M4A or Ogg, up to 15 MB and three minutes; browser codec support varies. First select your recording to calculate its waveform.');if(details.audioName)help(`Previously selected: ${details.audioName}. Reattach your recording to edit the waveform.`);
    const label=document.createElement('label');label.className='rights-check';const consent=document.createElement('input');consent.type='checkbox';consent.id='shareRecordingConsent';label.append(consent,document.createTextNode('Share this recording so anyone with its QR link can listen. I have permission to share it.'));fields.append(label);
    const share=document.createElement('button');share.id='shareRecording';share.type='button';share.className='button secondary full';share.textContent='Create recording QR link';share.addEventListener('click',shareEditorRecording);fields.append(share);
    const status=help('Choose “Create recording QR link” to upload the selected audio for listening from another phone.');status.id='recordingShareStatus';status.setAttribute('role','status');
    linkedField('recordingUrl','Or use an existing shareable recording link');help('Use a permanent HTTPS link that plays without access to this studio. Test it on another phone before printing. Keep the hosted recording: removing it will stop the printed QR from working.');
  }
}
let editingKey=null;
async function openEditor(id,details={},key=null){
  const product=PRODUCTS.find(p=>p.id===id);if(!product)return;
  if(product.keepsakeStudio){if($('#editor').open)closeDialog($('#editor'));if(window.EverOrbitKeepsake)window.EverOrbitKeepsake.open(product.id,{...product.defaults,...details});else toast('The keepsake studio could not load. Refresh the page and try again.');return;}
  if(product.collage){if($('#editor').open)closeDialog($('#editor'));if(window.EverOrbitCollage)window.EverOrbitCollage.open({...product.defaults,...details});else toast('The collage studio could not load. Refresh the page and try again.');return;}
  astroEditor?.destroy?.();astroEditor=null;clearEditorMedia();
  selectedProduct=product;editingKey=key;const serial=++editorSerial;
  const values={...product.defaults,palette:product.id==='love'?'rose':product.id==='occasion'?'sage':'midnight',...details};
  $('#downloadSvg').textContent=product.card?'↓ Front artwork SVG':'↓ Artwork SVG';$('#downloadPng').textContent=product.card?'↓ Front artwork PNG':'↓ Artwork PNG';
  $('#editorTitle').textContent=product.name;$('#editorType').textContent=product.type;$('#editorDescription').textContent=product.desc;$('#editorPrice').textContent='';
  for(const field of ['names','message','date','location','palette'])$('#'+field).value=values[field]||'';
  $('#dateLabel').hidden=!!product.card||!!product.undated;$('#date').required=!product.card&&!product.undated;$('#locationLabel').hidden=product.defaults.location===undefined;
  $('#locationLabel').firstChild.textContent=product.star?'City / place and country':'Place';$('#location').placeholder=product.star?'e.g. London, England':'';
  $('#dateLabel').firstChild.textContent=product.id==='story'?'Your forever date':'Your special date';
  $('#namesLabel').firstChild.textContent=product.card?'Name or sign-off':'Your names';
  $('#names').required=!product.photoCard;$('#message').required=!product.photoCard;
  $('#editorNotice').textContent=product.star?'Calculated from the entered event coordinates and time. Confirm the resolved UTC instant before downloading; model and input accuracy have limits.':product.audio?'The initial waveform is decorative. Upload your own recording to create and download an actual audio-derived waveform.':product.photo?'The sample picture is an illustration. Upload your own photograph and check any words you choose to include before downloading.':product.coordinates?'Coordinates show the decimal numbers you enter. The globe motif is decorative; this is not a street map.':product.id==='occasion'?'Choose a thank-you, congratulations or birthday heading, then add your own words.':'Personalise your design and download it as SVG or PNG. For personal use.';
  $('#editorStatus').textContent='';$('#liveArt').textContent='Preparing your preview…';
  $('#printFormat').innerHTML='<option value="a4">A4 art print</option><option value="5x7">5 × 7 inch art print</option>'+(product.card?'<option value="folded-a5">A4 sheet folded → A5 card</option><option value="folded-a4">A3 sheet folded → A4 card</option>':'');$('#printFormat').value=values.printFormat||(product.card?'folded-a5':'a4');
  setExtraFields(product,values);
  $('#downloadSvg').disabled=true;$('#downloadPng').disabled=true;if($('#printDesign'))$('#printDesign').disabled=true;if($('#downloadPdf'))$('#downloadPdf').disabled=true;
  showDialog($('#editor'));
  try{
    if(product.star){if(!window.EverOrbitAstro?.mount)throw new Error('Sky editor unavailable');astroEditor=window.EverOrbitAstro.mount($('#personaliseForm'),values,product,renderPreview);await astroEditor.ready;}
    else if(!templateCache.has(product.id)){
      const response=await fetch(`assets/${assetFor(product)}.svg`);if(!response.ok)throw new Error('Design unavailable');
      templateCache.set(product.id,await response.text());
    }
    if(serial!==editorSerial)return;
    editorReady=true;renderPreview();syncEditorActions();
  }catch{if(serial!==editorSerial)return;$('#liveArt').textContent='This design could not load. Please close the editor and try again.';$('#editorStatus').textContent='Preview unavailable.';}
}
function formDetails(){
  const details={};for(const field of Object.keys(FIELD_LIMITS)){const input=$('#'+field);if(input)details[field]=input.type==='checkbox'?String(input.checked):input.value.trim();}
  if(astroEditor?.details)Object.assign(details,Object.fromEntries(Object.entries(astroEditor.details()).map(([key,value])=>[key,String(value)])));
  if(uploadState.photoName)details.photoName=uploadState.photoName.slice(0,40);if(uploadState.audioName)details.audioName=uploadState.audioName.slice(0,40);
  return cleanDetails(details);
}
async function loadEditorPhoto(file){
  if(!file)return;const serial=editorSerial,request=++photoRequest;
  const current=()=>serial===editorSerial&&request===photoRequest&&$('#editor').open;
  uploadState.photoData=null;uploadState.photoName='';uploadState.photoWidth=uploadState.photoHeight=0;mediaPending.photo=true;renderPreview();syncEditorActions();
  if($('#lyricsPermission')){$('#lyricsPermission').checked=false;$('#lyricsPermission').setCustomValidity('');}
  let url;
  try{
    $('#editorStatus').textContent='Reading your photo locally…';
    if(file.size>15*1024*1024)throw new Error('Choose a photo under 15 MB.');
    const head=new Uint8Array(await file.slice(0,16).arrayBuffer());if(!current())return;
    const valid=(head[0]===255&&head[1]===216&&head[2]===255)||(head[0]===137&&head[1]===80&&head[2]===78&&head[3]===71)||(String.fromCharCode(...head.slice(0,4))==='RIFF'&&String.fromCharCode(...head.slice(8,12))==='WEBP');
    if(!valid)throw new Error('Use a valid JPG, PNG or WebP photo.');
    url=URL.createObjectURL(file);const image=new Image();image.src=url;await image.decode();
    if(!current())return;
    if(image.naturalWidth<100||image.naturalHeight<100||image.naturalWidth*image.naturalHeight>24000000||Math.max(image.naturalWidth,image.naturalHeight)>12000)throw new Error('Choose a photo at least 100 px per edge and no more than 24 megapixels.');
    const canvas=document.createElement('canvas');const scale=Math.min(1,2400/Math.max(image.naturalWidth,image.naturalHeight));canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#fbf7ee';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
    uploadState.photoData=canvas.toDataURL('image/jpeg',.91);uploadState.photoName=file.name.slice(0,40);uploadState.photoWidth=canvas.width;uploadState.photoHeight=canvas.height;renderPreview();$('#editorStatus').textContent=Math.min(image.naturalWidth,image.naturalHeight)<1000?'Photo added. This is a small source image; it may look soft on a large print. Use a higher-resolution original if available.':'Photo added locally. Check the whole-photo or crop option before downloading.';
  }catch(error){if(current())$('#editorStatus').textContent=error.message||'This photo could not be read. Try a valid JPG, PNG or WebP.';}finally{if(url)URL.revokeObjectURL(url);if(current()){mediaPending.photo=false;syncEditorActions();}}
}
async function loadEditorAudio(file){
  if(!file)return;const serial=editorSerial,request=++audioRequest;
  const current=()=>serial===editorSerial&&request===audioRequest&&$('#editor').open;
  cancelRecordingUpload();if(uploadState.audioFile&&$('#recordingUrl')){$('#recordingUrl').value='';$('#recordingUrl').dispatchEvent(new Event('input',{bubbles:true}));}if($('#shareRecordingConsent'))$('#shareRecordingConsent').checked=false;
  uploadState.audioSamples=null;uploadState.audioName='';uploadState.audioFile=null;mediaPending.audio=true;renderPreview();syncEditorActions();
  let context;
  try{
    $('#editorStatus').textContent='Reading your recording locally…';
    if(file.size>15*1024*1024)throw new Error('Choose an audio file under 15 MB.');
    const AudioCtx=window.AudioContext||window.webkitAudioContext;if(!AudioCtx)throw new Error('Audio decoding is unavailable in this browser.');
    const bytes=await file.arrayBuffer();if(!current())return;context=new AudioCtx();const buffer=await context.decodeAudioData(bytes);
    if(!current())return;
    if(!Number.isFinite(buffer.duration)||buffer.duration>180||buffer.duration<=0||buffer.numberOfChannels>8)throw new Error('Choose a recording no longer than three minutes.');
    const bins=108,values=[];let maximum=0;const channels=[];for(let channel=0;channel<buffer.numberOfChannels;channel++)channels.push(buffer.getChannelData(channel));
    for(let bin=0;bin<bins;bin++){
      const from=Math.floor(bin*buffer.length/bins),to=Math.floor((bin+1)*buffer.length/bins),stride=Math.max(1,Math.floor((to-from)/5000));let squares=0,peak=0,count=0;
      for(let index=from;index<to;index+=stride)for(const channel of channels){const value=channel[index]||0;squares+=value*value;peak=Math.max(peak,Math.abs(value));count++;}
      const amplitude=Math.sqrt(squares/Math.max(1,count))*.75+peak*.25;values.push(amplitude);maximum=Math.max(maximum,amplitude);
    }
    uploadState.audioSamples=values.map(value=>maximum?value/maximum:0);uploadState.audioName=file.name.slice(0,40);uploadState.audioFile=file;renderPreview();$('#editorNotice').textContent='This waveform was calculated from your recording. Create a shareable QR link, or add an existing permanent recording link, before printing.';$('#editorStatus').textContent=`Actual waveform ready from ${Math.round(buffer.duration)} seconds of audio.`;
  }catch(error){if(current())$('#editorStatus').textContent=error.message||'This recording could not be decoded. Try MP3 or WAV; M4A support varies by browser.';}finally{if(current()){mediaPending.audio=false;syncEditorActions();}if(context)await context.close().catch(()=>{});}
}

async function shareEditorRecording(){
  if(recordingPending)return;
  const status=$('#recordingShareStatus');
  if(!uploadState.audioFile||mediaPending.audio){status.textContent='Select a recording and wait for its waveform to finish first.';return;}
  if(!$('#shareRecordingConsent')?.checked){status.textContent='Tick the sharing permission above to create a link anyone with the QR can listen to.';return;}
  if(!window.EverOrbitRecordings){status.textContent='Recording sharing could not load. Please refresh and try again.';return;}
  const serial=editorSerial,request=++recordingRequest,file=uploadState.audioFile;
  recordingUpload=new AbortController();recordingPending=true;syncEditorActions();
  const current=()=>serial===editorSerial&&request===recordingRequest&&$('#editor').open&&uploadState.audioFile===file;
  status.textContent='Checking recording storage…';$('#shareRecording').disabled=true;
  try{
    const storage=await window.EverOrbitRecordings.status();if(!current())return;
    if(!storage.configured)throw new Error('Connect a Public Blob store in your Vercel project’s Storage tab, then redeploy. You can also use an existing permanent recording link below.');
    status.textContent='Uploading your recording for anyone with its QR link to hear…';
    const result=await window.EverOrbitRecordings.upload(file,{signal:recordingUpload.signal,onProgress:progress=>{if(current()){const percent=typeof progress==='number'?progress:progress?.percentage;if(Number.isFinite(percent))status.textContent=`Uploading recording: ${Math.round(percent)}%`;}}});
    if(!current())return;
    const url=qrLink(result.url);$('#recordingUrl').value=url;$('#recordingUrl').dispatchEvent(new Event('input',{bubbles:true}));
    status.textContent='Recording QR ready. Anyone with this link can listen. Test the link on another phone before printing.';
    $('#editorStatus').textContent='Your print now includes the recording QR code.';
  }catch(error){if(current())status.textContent=error.message||'The upload could not finish. Please try again.';}
  finally{if(current()){recordingPending=false;recordingUpload=null;$('#shareRecording').disabled=false;syncEditorActions();}}
}

function wrapWords(value,maxChars=52){
  const lines=[];for(const paragraph of String(value||'').split(/\r?\n/)){
    if(!paragraph.trim()){if(lines.length)lines.push('');continue;}
    let line='';for(let word of paragraph.trim().split(/\s+/)){
      while(word.length>maxChars){if(line){lines.push(line);line='';}lines.push(word.slice(0,maxChars));word=word.slice(maxChars);}
      if(!word)continue;if(line&&line.length+1+word.length>maxChars){lines.push(line);line=word;}else line+=(line?' ':'')+word;
    }if(line)lines.push(line);
  }while(lines.length&&lines[lines.length-1]==='')lines.pop();return lines;
}
function validateEditor(report=true,requireMedia=false){
  if(!selectedProduct)return false;const form=$('#personaliseForm');
  if(selectedProduct.lyricsFrame&&lyricsFrameError){$('#editorStatus').textContent=lyricsFrameError;return false;}
  if(!editorReady||mediaPending.photo||mediaPending.audio||recordingPending){$('#editorStatus').textContent='Please wait for your design and selected file to finish loading.';return false;}
  if($('#lyrics')){const lines=wrapWords($('#lyrics').value,52);$('#lyrics').setCustomValidity($('#lyrics').value.length>6000?'Please keep the complete words within 6,000 characters.':'');const check=$('#lyricsPermission');check.required=!!$('#lyrics').value.trim();check.setCustomValidity(check.required&&!check.checked?'Confirm that you own these words or have permission for this use.':'');}
  for(const field of ['vowLeft','vowRight'])if($('#'+field))$('#'+field).setCustomValidity(wrapWords($('#'+field).value,31).length>5?'Please shorten this promise to five readable lines (about 150 characters).':'');
  if($('#insideMessage'))$('#insideMessage').setCustomValidity(window.EverOrbitLayouts.wrap($('#insideMessage').value,38).length>18?'Please shorten the inside message to 18 lines so it fits the card.':'');
  if($('#frontMessage'))$('#frontMessage').setCustomValidity(wrapWords($('#frontMessage').value,48).length>14?'Please keep the front message within 14 lines so it stays readable. You can put more words inside the card.':'');
  for(const key of ['songUrl','recordingUrl'])if($('#'+key)){const input=$('#'+key);let error='';try{if(input.value.trim()||requireMedia)qrLink(input.value.trim());}catch{error=key==='songUrl'?'Add a permanent HTTPS link to your selected song so the printed QR can open it.':'Add a permanent public HTTPS recording link before printing.';}input.setCustomValidity(error);}
  const valid=report?form.reportValidity():form.checkValidity();if(!valid)return false;
  if(selectedProduct.star&&!astroEditor?.validate?.())return false;
  if(requireMedia&&selectedProduct.photo&&!uploadState.photoData){$('#editorStatus').textContent='Upload your own photo before downloading this personalised print.';return false;}
  if(requireMedia&&selectedProduct.audio&&!uploadState.audioSamples){$('#editorStatus').textContent='Upload your recording to download an actual waveform. The initial illustration is decorative.';return false;}
  return true;
}
function formatDate(value,short=false){if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return 'YOUR SPECIAL DATE';const date=new Date(value+'T12:00:00Z');if(Number.isNaN(date.getTime()))return 'YOUR SPECIAL DATE';if(short)return `${value.slice(8,10)}.${value.slice(5,7)}.${value.slice(0,4)}`;return new Intl.DateTimeFormat('en-IE',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(date).toUpperCase();}
function lyricsFrameComposition(){
  const d=formDetails();let qrSvg='',qrSize=100;
  try{const url=qrLink(d.songUrl);qrSize=window.EverOrbitQR.details(url).recommendedSize;qrSvg=window.EverOrbitQR.svg(url,{size:qrSize,label:'Open your selected song'});}catch{}
  try{const composition=window.EverOrbitLyricsFrame.compose({...d,date:formatDate(d.date),photoData:uploadState.photoData,photoWidth:uploadState.photoWidth,photoHeight:uploadState.photoHeight,qrSvg,qrSize});lyricsFrameError='';return composition;}
  catch(error){lyricsFrameError=error.message||'Check your words to finish the lyric print.';return null;}
}
function previewSvg(){
  if(selectedProduct?.lyricsFrame)return lyricsFrameComposition()?.svg||null;
  if(selectedProduct?.star)return astroEditor?.render?.(formDetails())||null;
  if(!selectedProduct||!templateCache.has(selectedProduct.id))return null;
  const d=formDetails(), p=selectedProduct;const doc=new DOMParser().parseFromString(templateCache.get(p.id),'image/svg+xml');const svg=doc.documentElement;
  const estimatedWidth=(text,size)=>[...String(text||'')].reduce((sum,char)=>sum+(/[MW@%]/.test(char)?1:/[il.,'’! ]/.test(char)?.32:/[A-Z]/.test(char)?.75:/[^\u0000-\u024f]/.test(char)?1:.6),0)*size;
  const textAt=(y,text)=>{const node=svg.querySelector(`text[y="${y}"]`);if(!node)return;node.textContent=text;const size=parseFloat(node.getAttribute('font-size')||12);if(estimatedWidth(text,size)>480){node.setAttribute('textLength','480');node.setAttribute('lengthAdjust','spacingAndGlyphs');}};
  const names=d.names||(p.photoCard?'':'Your names'),message=d.message||(p.photoCard?'':'Your special words');
  const setField=(field,value,maxWidth=470)=>{const node=svg.querySelector(`[data-field="${field}"]`);if(!node)return;node.textContent=value||'';const size=parseFloat(node.getAttribute('font-size')||12);if(estimatedWidth(value,size)>maxWidth){node.setAttribute('textLength',String(maxWidth));node.setAttribute('lengthAdjust','spacingAndGlyphs');}};
  for(const field of ['names','message','title','song','artist','location'])if(d[field]!==undefined)setField(field,d[field]);
  if(d.date)setField('date',formatDate(d.date));
  if(p.photo){
    const node=svg.querySelector('[data-field="lyrics"]');if(node){node.replaceChildren();(wrapWords(d.lyrics||'',52).length>(d.songUrl?2:5)?['Our words, kept together.','Included in full on the accompanying print.']:wrapWords(d.lyrics||'',52)).forEach((line,index)=>{const span=doc.createElementNS('http://www.w3.org/2000/svg','tspan');span.setAttribute('x','300');span.setAttribute('dy',index?'19':'0');span.textContent=line;node.append(span);});}
    if(p.photoCard){const front=svg.querySelector('[data-field="front-message"]');if(front){const lines=wrapWords(d.frontMessage||'',48),lineHeight=Math.min(19,108/Math.max(1,lines.length-1)),size=Math.min(18,lineHeight*.9);front.replaceChildren();front.setAttribute('font-size',String(size));lines.forEach((line,index)=>{const span=doc.createElementNS('http://www.w3.org/2000/svg','tspan');span.setAttribute('x','300');span.setAttribute('dy',index?String(lineHeight):'0');if(estimatedWidth(line,size)>450){span.setAttribute('textLength','450');span.setAttribute('lengthAdjust','spacingAndGlyphs');}span.textContent=line;front.append(span);});}}
    if(uploadState.photoData){const placeholder=svg.querySelector('[data-photo-placeholder]');if(placeholder){const image=doc.createElementNS('http://www.w3.org/2000/svg','image');for(const field of ['x','y','width','height'])image.setAttribute(field,placeholder.getAttribute(field));image.setAttribute('href',uploadState.photoData);image.setAttribute('preserveAspectRatio',d.photoFit==='cover'?'xMidYMid slice':'xMidYMid meet');placeholder.replaceWith(image);}svg.querySelector('[data-photo-fallback]')?.remove();}
  }
  if(p.id==='vows'){for(const [field,prefix]of[['vowLeft','vow-left-'],['vowRight','vow-right-']]){const lines=wrapWords(d[field]||'',31);for(let index=0;index<5;index++){setField(prefix+(index+1),lines[index]||'',220);const node=svg.querySelector(`[data-field="${prefix}${index+1}"]`);node?.setAttribute('font-size','14');}}}
  if(p.coordinates){const latitude=Number(d.latitude),longitude=Number(d.longitude);if(Number.isFinite(latitude)&&Number.isFinite(longitude))setField('coordinates',`${Math.abs(latitude).toFixed(6)}° ${latitude<0?'S':'N'} · ${Math.abs(longitude).toFixed(6)}° ${longitude<0?'W':'E'}`);setField('names',`${names} · ${formatDate(d.date)}`);}
  if(p.audio&&uploadState.audioSamples){const bars=[...svg.querySelectorAll('line')].filter(line=>Number(line.getAttribute('x1'))>=86&&Number(line.getAttribute('x1'))<=514);bars.forEach((bar,index)=>{const sample=uploadState.audioSamples[Math.min(uploadState.audioSamples.length-1,Math.floor(index*uploadState.audioSamples.length/bars.length))];const amplitude=sample*105;bar.setAttribute('y1',String(348-amplitude));bar.setAttribute('y2',String(348+amplitude));});const notice=[...svg.querySelectorAll('text')].find(node=>node.textContent.includes('DECORATIVE WAVEFORM'));if(notice)notice.textContent='WAVEFORM CALCULATED FROM YOUR RECORDING · AUDIO NOT EMBEDDED';}
  if(p.id==='night'){textAt(73,message.toUpperCase());textAt(679,names.toUpperCase());textAt(707,`${d.location||'Your special place'} · ${formatDate(d.date,true)}`);}
  if(p.id==='wedding'){textAt(608,message);textAt(656,names.toUpperCase());textAt(687,`${formatDate(d.date)} · ${d.location||'Your special place'}`.toUpperCase());}
  if(p.id==='story'){textAt(222,names);textAt(315,formatDate(d.firstDate,true));textAt(450,formatDate(d.secondDate,true));textAt(585,formatDate(d.date,true));textAt(704,message);}
  if(p.id==='birthday'){textAt(591,`HAPPY BIRTHDAY, ${names.toUpperCase()}`);textAt(642,message);}
  if(p.id==='love'){textAt(602,message);textAt(704,`LOVE, ${names.toUpperCase()}`);}
  if(p.id==='occasion'){
    const headings={thankyou:['a little','thank you'],congratulations:['a very big','congratulations'],birthday:['wishing you a','happy birthday']};const heading=headings[d.cardOccasion]||headings.thankyou;
    textAt(452,heading[0]);textAt(520,heading[1]);textAt(595,message);textAt(698,`WITH LOVE, ${names.toUpperCase()}`);
  }
  const palettes={midnight:{background:'#fbf7ee',dark:'#242b42',text:'#625a65'},rose:{background:'#faf1ee',dark:'#59384e',text:'#8d4e65'},sage:{background:'#f4f4e9',dark:'#2e4d44',text:'#536851'}};
  const palette=palettes[d.palette]||palettes.midnight;
  if(p.star){const background=svg.querySelector('rect');background?.setAttribute('fill',palette.background);const circle=svg.querySelector('circle[r="206"]');if(p.id==='night')circle?.setAttribute('fill',palette.dark);else if(p.id==='wedding'){svg.querySelectorAll('[stroke]').forEach(el=>el.setAttribute('stroke',palette.text));svg.querySelectorAll('circle[fill]').forEach(el=>{if(el.getAttribute('fill')!=='none')el.setAttribute('fill',palette.dark);});}svg.querySelectorAll('text').forEach(el=>el.setAttribute('fill',palette.text));}
  else{
    if(p.id==='birthday'){
      const alternate=d.palette==='rose'?{'#f6e8bd':'#f7dfe3','#e88c61':'#d4adc0'}:d.palette==='sage'?{'#f6e8bd':'#e1e8d3','#e88c61':'#a7b598'}:{};
      svg.querySelectorAll('[fill]').forEach(el=>{const fill=el.getAttribute('fill');if(alternate[fill])el.setAttribute('fill',alternate[fill]);});
      svg.querySelectorAll('text').forEach(el=>el.setAttribute('fill',palette.dark));
      // A palette border makes the chosen colour visible on every birthday design.
      const border=doc.createElementNS('http://www.w3.org/2000/svg','rect');Object.entries({x:'25',y:'25',width:'550',height:'750',fill:'none',stroke:palette.text,'stroke-width':'.7'}).forEach(([key,value])=>border.setAttribute(key,value));svg.append(border);
    }else{const rects=svg.querySelectorAll('rect');if(rects[1])rects[1].setAttribute('fill',palette.background);else rects[0]?.setAttribute('fill',palette.background);svg.querySelectorAll('text').forEach(el=>el.setAttribute('fill',palette.text));}
  }
  window.EverOrbitTheme?.apply(svg,d.palette);
  if(p.audio||p.id==='first-dance'){
    let url;try{url=qrLink(p.audio?d.recordingUrl:d.songUrl);}catch{}
    if(url){
      const size=window.EverOrbitQR.details(url).recommendedSize;
      const top=730-size;
      if(p.audio){setField('names',names);svg.querySelector('[data-field="names"]')?.setAttribute('y','550');svg.querySelector('[data-field="date"]')?.setAttribute('y','572');svg.querySelectorAll('path').forEach(node=>{if(node.getAttribute('d')==='M285 686L285 662L309 674Z')node.remove();});svg.querySelectorAll('text').forEach(node=>{if(node.textContent.includes('WAVEFORM')||node.textContent.includes('DECORATIVE PREVIEW')||node.textContent.trim()==='EVER & ORBIT')node.remove();});}
      else{
        svg.querySelector('[data-field="message"]')?.setAttribute('y','747');
        svg.querySelector('[data-field="names"]')?.setAttribute('y','490');svg.querySelector('[data-field="date"]')?.setAttribute('y','520');
        svg.querySelectorAll('path').forEach(node=>{if(node.getAttribute('d')==='M240 563H360')node.setAttribute('d','M240 537H360');});
        const lyrics=svg.querySelector('[data-field="lyrics"]');if(lyrics)lyrics.setAttribute('y','550');
        svg.querySelectorAll('text').forEach(node=>{if(node.textContent.trim()==='EVER & ORBIT')node.remove();});
      }
      window.EverOrbitQR.append(svg,{url,x:300-size/2,y:top,size,label:p.audio?'Play your recording':'Open your selected song'});
      const caption=doc.createElementNS('http://www.w3.org/2000/svg','text');Object.entries({x:'300',y:p.audio?'753':'766','text-anchor':'middle','font-family':'Arial,sans-serif','font-size':'9',fill:d.palette==='black'?'#f8f2e6':palette.text}).forEach(([key,value])=>caption.setAttribute(key,value));caption.textContent=p.audio?'SCAN TO HEAR YOUR RECORDING':'SCAN TO PLAY OUR SONG';svg.append(caption);
    }
  }
  svg.setAttribute('role','img');svg.setAttribute('aria-label',`Personalised ${p.name} design`);
  return new XMLSerializer().serializeToString(svg);
}
function printDocument(svg){
  const d=formDetails(),framed=selectedProduct.lyricsFrame?lyricsFrameComposition():null;
  if(selectedProduct.lyricsFrame&&!framed)throw new Error(lyricsFrameError);
  return window.EverOrbitLayouts.make(svg,{format:d.printFormat||(selectedProduct.card?'folded-a5':'a4'),insideMessage:d.insideMessage||'',title:selectedProduct.name,photo:!!selectedProduct.photo&&!selectedProduct.photoCard,compactLyrics:!!d.songUrl,lyrics:framed?framed.overflowLyrics:(d.lyrics||''),lyricsContinuation:!!framed,song:d.song||'',artist:d.artist||'',names:d.names||'',palette:d.palette});
}
function renderPreview(){
  const svg=previewSvg();
  if(svg){
    let shown=svg;const details=formDetails();
    try{
      const document=printDocument(svg);$('#printHelp').textContent=document.instructions;
      if(selectedProduct.card&&details.printFormat?.startsWith('folded-')&&$('#cardView')&&$('#cardView').value!=='front'){
        shown=document.pages[$('#cardView').value==='inside'?1:0];$('#previewDisclaimer').textContent=$('#cardView').value==='inside'?'INSIDE PRINT SHEET':'OUTSIDE PRINT SHEET';
      }else $('#previewDisclaimer').textContent='YOUR ARTWORK';
    }catch(error){$('#printHelp').textContent=error.message;}
    $('#liveArt').innerHTML=shown;
  }else if(selectedProduct?.star){$('#liveArt').textContent=astroEditor?.isPending?.()?'Choose or confirm the matching place to update your sky.':'Check your event details to calculate this sky.';}
  else if(selectedProduct?.lyricsFrame){$('#liveArt').textContent=lyricsFrameError;$('#printHelp').textContent='Check the words above before downloading.';}
  if($('#lyrics')){const check=$('#lyricsPermission');check.required=!!$('#lyrics').value.trim();if(selectedProduct?.lyricsFrame){const frame=lyricsFrameComposition();$('#editorStatus').textContent=!frame?lyricsFrameError:frame.overflowLyrics.trim()?'Your lyrics circle the photo. The remaining words are included on extra PDF pages. Download the PDF to keep all the words.':($('#lyrics').value.trim()?'Your lyrics fit around the circle. Add your photo and selected song link to finish your print.':'Paste the words you want around your photograph.');}else if(wrapWords($('#lyrics').value,52).length>($('#songUrl')?.value?2:5))$('#editorStatus').textContent='Your full words will print on accompanying PDF pages. The photo artwork keeps a short note.';}
  if(selectedProduct?.id==='vows'&&['vowLeft','vowRight'].some(field=>wrapWords($('#'+field).value,31).length>5))$('#editorStatus').textContent='One promise needs more than five lines. Please shorten it to keep the text readable.';
  syncEditorActions();
}

function saveBlob(blob,filename){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),15000);}
function printDesign(){
  if(!validateEditor(true,true))return;const svg=previewSvg();if(!svg)return;
  const serial=editorSerial;
  try{
    const document=printDocument(svg);const view=window.EverOrbitPrint.open({title:selectedProduct.name,svgs:document.pages,format:document.format,marginMm:document.marginMm,instructions:document.instructions});
    if(!view){$('#editorStatus').textContent='Your browser blocked the print window. Use Download print-ready PDF, then open and print that file.';return;}
    $('#editorStatus').textContent='Print view opened. Choose your printer or Save as PDF.';
    view.ready.then(ok=>{if(!ok&&serial===editorSerial&&$('#editor').open)$('#editorStatus').textContent='The print view could not load. Download the print-ready PDF and print that file instead.';});
  }catch(error){$('#editorStatus').textContent=error.message||'Use Download print-ready PDF to print from your PDF viewer.';}
}
async function downloadPrintPdf(){
  if(pdfPending||!validateEditor(true,true))return;const svg=previewSvg();if(!svg)return;
  let document;try{document=printDocument(svg);}catch(error){$('#editorStatus').textContent=error.message;return;}
  const serial=editorSerial,request=++pdfRequest,id=selectedProduct.id;
  const current=()=>serial===editorSerial&&request===pdfRequest&&$('#editor').open;
  pdfPending=true;syncEditorActions();$('#editorStatus').textContent='Building your print-ready PDF…';
  try{
    const blob=await window.EverOrbitPDF.fromSvgs(document.pages,{format:document.format,marginMm:document.marginMm,title:document.title});
    if(!current())return;
    saveBlob(blob,`ever-and-orbit-${id}-${document.pages.length>1?'folded-card':document.format}.pdf`);
    $('#editorStatus').textContent=`PDF ready: ${document.pages.length} ${document.pages.length===1?'page':'pages'}. Open the PDF and print at Actual size (100%).`;
  }catch(error){if(current())$('#editorStatus').textContent='PDF export could not finish. '+(error.message||'Please try again.');}
  finally{if(current()){pdfPending=false;syncEditorActions();}}
}

function downloadSvg(){if(!validateEditor(true,true))return;const svg=previewSvg();if(!svg)return;saveBlob(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}),`ever-and-orbit-${selectedProduct.id}.svg`);$('#editorStatus').textContent='Your editable SVG download is ready.';}
async function downloadPng(){
  if(pngPending||!validateEditor(true,true))return;const svg=previewSvg();if(!svg)return;
  const serial=editorSerial,request=++pngRequest,id=selectedProduct.id;
  const current=()=>serial===editorSerial&&request===pngRequest&&$('#editor').open;
  pngPending=true;syncEditorActions();const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));
  try{
    const image=new Image();image.src=url;await image.decode();if(!current())return;
    const canvas=document.createElement('canvas');canvas.width=2400;canvas.height=3200;canvas.getContext('2d').drawImage(image,0,0,2400,3200);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!current())return;
    if(!blob)throw new Error('Export unavailable');saveBlob(blob,`ever-and-orbit-${id}.png`);$('#editorStatus').textContent='Your 2400 × 3200 PNG artwork download is ready.';
  }catch{if(current())$('#editorStatus').textContent='PNG export is unavailable in this browser. Please use the SVG download.';}finally{URL.revokeObjectURL(url);if(current()){pngPending=false;syncEditorActions();}}
}

document.addEventListener('click',event=>{
  const open=event.target.closest('[data-open]');if(open){event.preventDefault();openEditor(open.dataset.open);return;}
  const close=event.target.closest('[data-close]');if(close){closeDialog(document.getElementById(close.dataset.close));return;}
  const category=event.target.closest('[data-category]');if(category){setFilter(category.dataset.category);return;}
  const filterButton=event.target.closest('[data-filter]');if(filterButton){setFilter(filterButton.dataset.filter);return;}
  const occasionButton=event.target.closest('[data-occasion]');if(occasionButton){occasion=occasionButton.dataset.occasion;filter='all';renderProducts();$('#collection').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});toast('A few lovely things for this occasion.');}
});
$('#sort').addEventListener('change',renderProducts);
$('#productSearch')?.addEventListener('input',renderProducts);
$('#personaliseForm').addEventListener('input',event=>{if(event.target.id==='insideMessage'&&$('#cardView')){$('#cardView').value='inside';if(!$('#printFormat').value.startsWith('folded-'))$('#printFormat').value='folded-a5';}if(!(event.target.id==='location'&&selectedProduct?.star))event.target.setCustomValidity?.('');if(event.target.id==='lyrics'&&$('#lyricsPermission')){$('#lyricsPermission').checked=false;$('#lyricsPermission').setCustomValidity('');}renderPreview();});
$('#personaliseForm').addEventListener('change',renderPreview);
$('#personaliseForm').addEventListener('submit',event=>{
  event.preventDefault();if(!selectedProduct||!validateEditor(true,false))return;
  const details=formDetails();const existing=editingKey&&giftBag.find(x=>x.key===editingKey);
  if(existing)existing.details=details;
  else if(giftBag.length>=40){$('#editorStatus').textContent='You have 40 saved designs. Remove one to save another.';return;}
  else giftBag.push({key:typeof crypto.randomUUID==='function'?crypto.randomUUID():`${Date.now()}-${Math.random()}`,productId:selectedProduct.id,details});
  persist();closeDialog($('#editor'));toast(storageAvailable?'Your design is saved on this device.':'Saved for this visit. Browser storage is unavailable.');
});
$('#downloadPdf').addEventListener('click',downloadPrintPdf);$('#printDesign').addEventListener('click',printDesign);$('#downloadSvg').addEventListener('click',downloadSvg);$('#downloadPng').addEventListener('click',downloadPng);
$('#bagButton').addEventListener('click',()=>{updateBag();showDialog($('#bag'));});
$('#privacyButton').addEventListener('click',()=>showDialog($('#privacy')));
$('#clearBag').addEventListener('click',()=>{giftBag=[];try{localStorage.removeItem(STORAGE_KEY);}catch{}updateBag();$('#privacyStatus').textContent='Saved gifts have been cleared from this browser.';});
$('#exportBag').addEventListener('click',()=>{
  const lines=['EVER & ORBIT — MY SAVED DESIGNS','Personalised digital designs for personal use.','Photos and local audio data are not saved; reattach them to edit. Explicitly shared recordings remain at their QR links.',''];
  giftBag.forEach((item,index)=>{
    const p=PRODUCTS.find(x=>x.id===item.productId),d=item.details;
    lines.push(`${index+1}. ${p.name}`,`Names: ${d.names||''}`,`Message: ${d.message||''}`);
    if(d.title)lines.push(`Title: ${d.title}`);if(!p.card&&!p.undated&&d.date)lines.push(`Date: ${d.date}`);if(d.location)lines.push(`Place: ${d.location}`);
    if(p.star)lines.push(`Event coordinates: ${d.latitude||''}, ${d.longitude||''}`,`Event time: ${d.time||''}`,`Time zone: ${d.timeZone||d.timezone||''}`,`Clock-change choice: ${d.disambiguation||''}`,`Resolved UTC: ${d.dateUtc||''}`,`Elevation (m): ${d.elevation||'0'}`,'Sky results depend on the entered coordinates, instant and documented model limits. Reconfirm the resolved UTC instant before production.');
    if(p.coordinates)lines.push(`Printed coordinates: ${d.latitude||''}, ${d.longitude||''}`);
    if(p.id==='story')lines.push(`First hello: ${d.firstDate||''}`,`Next chapter: ${d.secondDate||''}`);
    if(p.card)lines.push(`Print format: ${d.printFormat||'folded-a5'}`,`Inside message: ${d.insideMessage||''}`);
    if(p.id==='occasion')lines.push(`Occasion: ${d.cardOccasion||'thankyou'}`);
    if(p.photo){lines.push(`Photo: ${d.photoName||'not attached'}`,'Reattach your photo when editing. Photo data is not saved.');if(p.photoCard)lines.push(`Front message: ${d.frontMessage||''}`);else lines.push(`Song: ${d.song||''}`,`Artist: ${d.artist||''}`,`Song QR link: ${d.songUrl||''}`,`Your own/permitted words: ${d.lyrics||''}`,'Only include words you wrote or have permission to reproduce.');}
    if(p.audio)lines.push(`Recording: ${d.audioName||'not attached'}`,`Recording QR link: ${d.recordingUrl||''}`,'Reattach audio when editing; waveform data is not saved. Shared recordings remain hosted until you delete them from storage.');
    if(p.id==='vows')lines.push(`First promise: ${d.vowLeft||''}`,`Second promise: ${d.vowRight||''}`);
    lines.push(`Palette: ${d.palette||'midnight'}`,'');
  });
  saveBlob(new Blob([lines.join('\n')],{type:'text/plain;charset=utf-8'}),'ever-and-orbit-saved-designs.txt');toast('Your design notes are ready to keep.');
});
$('#year').textContent=new Date().getFullYear();renderProducts();updateBag();
