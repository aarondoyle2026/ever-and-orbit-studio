/* Personal print studio. Photos are decoded locally and cleared on close. */
(function (global) {
  'use strict';
  const configs = {
    'wedding-wishes': { title: 'Wedding wishes', fields: ['names', 'date', 'word', 'title', 'dedication'], min: 0, max: 0 },
    'dad-definition': { title: 'Dad, in our own words', fields: ['names', 'word', 'pronunciation', 'definition', 'dedication'], min: 6, max: 6 },
    'friend-definition': { title: 'The definition of friendship', fields: ['names', 'word', 'pronunciation', 'quote', 'definition', 'dedication'], min: 8, max: 8 },
    'gra-definition': { title: 'Grá · a little love', fields: ['names', 'word', 'pronunciation', 'definition', 'dedication'], min: 1, max: 1 },
    'birthday-news': { title: 'The birthday newspaper', fields: ['names', 'title', 'birthDate', 'celebrationDate', 'headline', 'story1Title', 'story1', 'story2Title', 'story2', 'yearFacts', 'dedication'], min: 1, max: 1 },
    'record-mosaic': { title: 'Our greatest hits', fields: ['names', 'title', 'word', 'estYear', 'date', 'quote', 'definition', 'dedication'], min: 8, max: 36 },
    'heart-map': { title: 'A place close to our hearts', fields: ['names', 'location', 'occasion', 'date'], min: 0, max: 0 }
  };
  const ownDefaults = {
    'birthday-news': { names: 'Aoife Murphy', title: 'The Birthday Gazette', birthDate: '1986-10-01', celebrationDate: '2026-10-01', headline: '', story1Title: 'A life full of good company', story1: 'Today we celebrate the person behind so many happy memories. Here is to the adventures, laughter and little everyday kindnesses.', story2Title: 'The next chapter starts here', story2: 'The forecast: favourite people, a generous helping of cake and plenty more stories to tell.', dedication: 'With love from all your favourite people.' },
    'record-mosaic': { names: 'Lily & Sophia', title: 'Our greatest hits', word: 'best friend', estYear: '2026', date: '', quote: 'The good days sound like us.', definition: 'A collection of ordinary moments that became our favourite memories.', dedication: 'Here’s to every track still to come.' },
    'heart-map': { names: 'Our place', location: 'Dublin, Ireland', occasion: 'Where our story began', date: '2026-06-20', latitude: 53.3498, longitude: -6.2603, radiusKm: 0.6 }
  };
  const baseLimits = { names: 80, date: 40, title: 80, word: 24, pronunciation: 60, definition: 600, dedication: 180, quote: 120, location: 100, occasion: 100, headline: 110, story1Title: 60, story2Title: 60, story1: 700, story2: 700, yearFacts: 700, estYear: 4 };
  const labels = { names: 'Names or words across the top', date: 'Special date (optional)', title: 'Print title', word: 'Main word or lettering', pronunciation: 'Pronunciation or word type', definition: 'Your definition', dedication: 'Dedication', quote: 'A favourite line', birthDate: 'Date of birth', celebrationDate: 'Birthday being celebrated', headline: 'Birthday headline', story1Title: 'First story heading', story1: 'First birthday story', story2Title: 'Second story heading', story2: 'Second birthday story', yearFacts: 'Facts about the birth year', estYear: 'Together since (year)', location: 'City and country', occasion: 'Why this place matters' };
  let dialog, form, design, config, photos = [], session = 0, uploadSerial = 0, exportSerial = 0, mapSerial = 0, placeSerial = 0;
  let reading = false, exporting = false, mapLoading = false, placeLoading = false, currentSvg = '', mapData = null, placeResolved = true, mapController, placeController, trigger, previousOverflow = '', birthYear = '', automaticHeadline = true, birthdayFactsAvailable = false;
  const decoding = new Set(), temporaryUrls = new Set();
  const $ = id => dialog.querySelector('#' + id);
  const fieldId = key => 'ks' + key[0].toUpperCase() + key.slice(1);
  const escape = value => String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
  function status(message, error = false) { $('ksStatus').textContent = message; $('ksStatus').classList.toggle('error', error); }
  function release(url) { if (url && temporaryUrls.delete(url)) global.URL.revokeObjectURL(url); }
  function temporary(blob) { const url = global.URL.createObjectURL(blob); temporaryUrls.add(url); return url; }
  function cancelDecoding() { for (const image of decoding) image.src = ''; decoding.clear(); for (const url of temporaryUrls) global.URL.revokeObjectURL(url); temporaryUrls.clear(); }
  function abortMap() { mapSerial++; mapController?.abort(); mapController = null; mapLoading = false; }
  function abortPlace() { placeSerial++; placeController?.abort(); placeController = null; placeLoading = false; }
  function cleanUp() {
    session++; uploadSerial++; exportSerial++; abortMap(); abortPlace(); reading = exporting = false; birthdayFactsAvailable = false; photos = []; currentSvg = ''; mapData = null; cancelDecoding();
    if (dialog) { $('ksFiles').value = ''; $('ksPreview').replaceChildren(); $('ksPhotos').replaceChildren(); $('ksPlaceMatches').replaceChildren(); sync(); }
  }
  function restorePage() { if (!global.document.querySelector('dialog[open]')) { global.document.body.style.overflow = previousOverflow; if (trigger?.isConnected) trigger.focus(); } }
  function close() { if (!dialog?.open) return; cleanUp(); dialog.close(); restorePage(); }
  function limits() {
    if (design === 'record-mosaic') return { ...baseLimits, word: 30, definition: 500, dedication: 140, title: 60, quote: 100 };
    if (design === 'birthday-news') return { ...baseLimits, dedication: 220, ...(global.EverOrbitBirthdayPaper?.limits || {}) };
    if (design === 'heart-map') return { ...baseLimits, ...(global.EverOrbitMemoryMap?.limits || {}) };
    return { ...baseLimits, ...(global.EverOrbitKeepsakeLayouts?.limits || {}) };
  }
  function options() {
    const result = { photos, palette: $('ksPalette').value, photoFit: $('ksPhotoFit').value };
    for (const key of config.fields) result[key] = $(fieldId(key)).value;
    if (design === 'birthday-news' && automaticHeadline) delete result.headline;
    if (design === 'heart-map') Object.assign(result, coordinates(), { mapData });
    return result;
  }
  function coordinates() { return { latitude: $('ksLatitude').value.trim() === '' ? NaN : Number($('ksLatitude').value), longitude: $('ksLongitude').value.trim() === '' ? NaN : Number($('ksLongitude').value), radiusKm: $('ksRadiusKm').value.trim() === '' ? NaN : Number($('ksRadiusKm').value) }; }
  function mapReady() { return design !== 'heart-map' || !!(placeResolved && mapData && global.EverOrbitMemoryMap?.matches?.(mapData, coordinates())); }
  function photoReady() { return photos.length >= config.min && photos.length <= config.max; }
  function sync() {
    if (!dialog || !config) return;
    const busy = reading || exporting, blocked = busy || mapLoading || placeLoading || !currentSvg || !photoReady() || !mapReady() || !form.checkValidity();
    for (const id of ['ksDownloadPng', 'ksDownloadPdf', 'ksPrint']) $(id).disabled = blocked;
    $('ksFiles').disabled = busy || photos.length >= config.max;
    for (const control of form.querySelectorAll('input:not([type="file"]),select,textarea')) control.disabled = exporting;
    for (const button of $('ksPhotos').querySelectorAll('button')) button.disabled = busy || button.dataset.unavailable === 'true';
    $('ksRestoreFacts').disabled = busy || !birthdayFactsAvailable;
    $('ksFindPlace').disabled = exporting || placeLoading; $('ksLoadMap').disabled = exporting || mapLoading || placeLoading || !placeResolved;
    const remaining = Math.max(0, config.min - photos.length);
    $('ksCount').textContent = config.max ? `${photos.length} ${photos.length === 1 ? 'photo' : 'photos'} added · ${remaining ? 'add ' + remaining + ' more to download' : 'ready to download'}` : '';
    $('ksFilesHelp').textContent = photos.length >= config.max ? 'All photo spaces are filled. Remove a photo to add another.' : `Choose ${config.min === config.max ? config.min : config.min + '–' + config.max} photos. JPG, PNG or WebP, up to 15 MB and 24 megapixels each. Your photos stay on this device.${design === 'record-mosaic' ? ' Photos repeat to fill the circle; each original has a complete photo space too.' : ''}`;
  }
  function birthdayFacts() {
    if (design !== 'birthday-news') return;
    const value = $('ksBirthDate').value, nextYear = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value.slice(0, 4) : '';
    if (nextYear !== birthYear) {
      birthYear = nextYear; $('ksYearFacts').value = '';
      try { if (nextYear && global.EverOrbitBirthdayPaper?.factsForYear) $('ksYearFacts').value = global.EverOrbitBirthdayPaper.factsForYear(Number(nextYear)).facts; } catch (_) { /* Invalid years keep historical facts cleared. */ }
    }
    birthdayFactsAvailable = false; $('ksYearInfo').textContent = ''; $('ksFactsSources').replaceChildren(); $('ksFactsCoverage').textContent = '';
    try {
      const info = global.EverOrbitBirthdayPaper.info(options());
      $('ksYearInfo').textContent = `${info.age} years old on this celebration date · Born on a ${info.dayOfWeek} · ${Number(info.daysAlive).toLocaleString('en-IE')} days lived.`;
      if (automaticHeadline) $('ksHeadline').value = 'HAPPY ' + info.age + (info.age % 100 >= 11 && info.age % 100 <= 13 ? 'TH' : ({ 1: 'ST', 2: 'ND', 3: 'RD' }[info.age % 10] || 'TH')) + ' BIRTHDAY';
      const suggested = global.EverOrbitBirthdayPaper.factsForYear(info.birthYear);
      birthdayFactsAvailable = true;
      const originalFacts = $('ksYearFacts').value === suggested.facts;
      const sources = originalFacts ? suggested.sources || [] : [];
      const coverage = typeof suggested.coverage === 'string' ? suggested.coverage : suggested.coverage?.notice || suggested.coverage?.message;
      $('ksFactsCoverage').textContent = originalFacts ? coverage || 'Facts use the selected birth year. Categories without a verified record are labelled or omitted.' : 'Your edited year notes will be printed. Restore birth-year facts to return to the sourced version.';
      for (const source of sources) { if (!/^https:\/\//.test(source.url || '')) continue; const link = global.document.createElement('a'); link.href = source.url; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = source.title; $('ksFactsSources').append(link); }
    } catch (_) { $('ksYearInfo').textContent = 'Choose valid birth and celebration dates to calculate the age.'; }
  }
  function restoreBirthdayFacts() {
    if (design !== 'birthday-news' || reading || exporting || !birthdayFactsAvailable) return;
    try {
      const info = global.EverOrbitBirthdayPaper.info(options());
      $('ksYearFacts').value = global.EverOrbitBirthdayPaper.factsForYear(info.birthYear).facts;
      birthdayFacts(); render();
      if (currentSvg) status('Birth-year facts restored. Your own stories are unchanged.');
    } catch (error) { status(error.message || 'Choose a valid birth date to restore its facts.', true); }
  }
  function render() {
    currentSvg = '';
    if (!form.checkValidity()) { $('ksPreview').textContent = 'Complete the required details and check the dates or coordinates to see your print.'; status('Complete the required details and check your dates or coordinates.', true); sync(); return; }
    if (design === 'heart-map' && !mapReady()) { $('ksPreview').textContent = 'Find a place or enter its coordinates, then choose “Load map” to preview your real street map.'; $('ksPreviewNote').textContent = 'REAL MAP DATA LOADS ONLY WHEN YOU ASK'; sync(); return; }
    try {
      const data = options(); let svg;
      if (design === 'birthday-news') { if (!global.EverOrbitBirthdayPaper?.render) throw new Error('The birthday tools could not load. Refresh and try again.'); svg = global.EverOrbitBirthdayPaper.render(data); }
      else if (design === 'record-mosaic') { if (!global.EverOrbitRecordMosaic?.render) throw new Error('The record tools could not load. Refresh and try again.'); svg = global.EverOrbitRecordMosaic.render({ ...data, photos: photos.length < config.min ? [] : photos }); }
      else if (design === 'heart-map') { if (!global.EverOrbitMemoryMap?.render) throw new Error('The map tools could not load. Refresh and try again.'); svg = global.EverOrbitMemoryMap.render(data); }
      else { if (!global.EverOrbitKeepsakeLayouts?.render) throw new Error('The print tools could not load. Refresh and try again.'); svg = global.EverOrbitKeepsakeLayouts.render(design, data); }
      if (typeof svg !== 'string' || !/^<svg\b/.test(svg)) throw new Error('The print preview could not be created.');
      currentSvg = svg; $('ksPreview').innerHTML = svg;
      $('ksPreviewNote').textContent = config.max && !photoReady() ? 'SAMPLE SPACES · ADD YOUR OWN PHOTOS BEFORE DOWNLOADING' : 'YOUR LIVE PRINT · DOWNLOAD THIS EXACT DESIGN';
    } catch (error) { $('ksPreview').textContent = error.message || 'Check your print details.'; status(error.message || 'The preview could not finish.', true); }
    sync();
  }
  function thumbnails() {
    const list = $('ksPhotos'); list.replaceChildren();
    photos.forEach((photo, index) => {
      const item = global.document.createElement('li'); item.className = 'ks-photo';
      const image = global.document.createElement('img'); image.src = photo.dataUrl; image.alt = 'Photo ' + (index + 1) + ': ' + photo.name;
      const name = global.document.createElement('span'); name.textContent = (index + 1) + '. ' + photo.name; name.title = photo.name;
      const actions = global.document.createElement('div'); actions.className = 'ks-photo-actions';
      for (const [action, text, unavailable] of [['earlier', 'Move earlier', index === 0], ['later', 'Move later', index === photos.length - 1], ['remove', 'Remove', false]]) {
        const button = global.document.createElement('button'); button.type = 'button'; button.textContent = text; button.setAttribute('aria-label', text + ' · photo ' + (index + 1)); button.dataset.action = action; button.dataset.index = String(index); button.dataset.unavailable = String(unavailable); actions.append(button);
      }
      item.append(image, name, actions); list.append(item);
    });
  }
  async function decodePhoto(file, current) {
    if (!file || !Number.isFinite(file.size) || file.size < 1 || file.size > 15 * 1024 * 1024) throw new Error('Choose a photo under 15 MB.');
    const head = new Uint8Array(await file.slice(0, 16).arrayBuffer()); if (!current()) return null;
    const jpeg = head[0] === 255 && head[1] === 216 && head[2] === 255, png = [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => head[index] === byte), webp = String.fromCharCode(...head.slice(0, 4)) === 'RIFF' && String.fromCharCode(...head.slice(8, 12)) === 'WEBP';
    if (!jpeg && !png && !webp) throw new Error('Use a JPG, PNG or WebP image. Export HEIC photos as JPEG first.');
    let url, image, canvas;
    try {
      url = temporary(file); image = new global.Image(); decoding.add(image); image.src = url; await image.decode(); if (!current()) return null;
      const width = image.naturalWidth, height = image.naturalHeight;
      if (!Number.isFinite(width) || !Number.isFinite(height) || Math.min(width, height) < 100 || width * height > 24000000 || Math.max(width, height) > 12000) throw new Error('Use photos at least 100 px on each edge, no larger than 24 megapixels or 12,000 px per edge.');
      canvas = global.document.createElement('canvas'); const scale = Math.min(1, (design === 'record-mosaic' ? 800 : 1200) / Math.max(width, height)); canvas.width = Math.max(1, Math.round(width * scale)); canvas.height = Math.max(1, Math.round(height * scale));
      const context = canvas.getContext('2d'); if (!context) throw new Error('This browser could not open the photo.');
      context.fillStyle = '#fbf7ee'; context.fillRect(0, 0, canvas.width, canvas.height); context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', .92); if (!/^data:image\/jpeg;base64,/.test(dataUrl)) throw new Error('The photo could not be prepared.');
      return { dataUrl, width: canvas.width, height: canvas.height, name: String(file.name || 'Your photo').slice(0, 120), sourceWidth: width, sourceHeight: height };
    } finally { if (image) { decoding.delete(image); image.src = ''; } release(url); if (canvas) canvas.width = canvas.height = 1; }
  }
  async function addFiles(files) {
    if (!dialog?.open || reading || exporting || !config.max) return;
    const chosen = Array.from(files || []); $('ksFiles').value = ''; if (!chosen.length) return;
    const active = session, job = ++uploadSerial; reading = true; sync();
    const current = () => dialog.open && session === active && uploadSerial === job, available = config.max - photos.length, errors = [];
    let added = 0, small = 0;
    if (chosen.length > available) errors.push(`Only ${available} more photo${available === 1 ? '' : 's'} can be added; the remaining files were not opened.`);
    try {
      for (const [index, file] of chosen.slice(0, available).entries()) {
        if (!current()) return; status('Opening photo ' + (index + 1) + ' of ' + Math.min(chosen.length, available) + '…');
        try { const photo = await decodePhoto(file, current); if (!current()) return; if (photo) { photos.push(photo); added++; if (Math.min(photo.sourceWidth, photo.sourceHeight) < 600) small++; thumbnails(); render(); } }
        catch (error) { if (!current()) return; errors.push(String(file.name || 'Photo').slice(0, 80) + ': ' + (error.message || 'could not be opened')); }
      }
    } finally { if (current()) { reading = false; render(); if (currentSvg) status(`${added} photo${added === 1 ? '' : 's'} added. ${errors.join(' ')}${small ? ' Some small photos may look soft in print.' : ''}${!errors.length ? ' Check the preview, then download before closing.' : ''}`, !!errors.length); } }
  }
  function dirtyMap(message) { abortMap(); mapData = null; currentSvg = ''; $('ksMapStatus').textContent = message; render(); }
  function choosePlace(place) {
    abortPlace(); placeResolved = true; $('ksLocation').value = place.label || place.name; $('ksLatitude').value = String(place.latitude); $('ksLongitude').value = String(place.longitude); $('ksPlaceMatches').replaceChildren();
    dirtyMap('Coordinates selected. Choose “Load map” to fetch the streets for this place.'); status('Place selected. Load the map when you are ready.');
  }
  async function findPlace() {
    if (design !== 'heart-map' || exporting) return;
    abortPlace(); dirtyMap('Find the matching place, then load its map.'); placeResolved = false; const query = $('ksLocation').value.trim();
    if (query.length < 2) { status('Enter a city and country, or enter coordinates manually.', true); sync(); return; }
    const active = session, job = ++placeSerial; placeController = new (global.AbortController || AbortController)(); const controller = placeController;
    const current = () => dialog.open && session === active && placeSerial === job;
    placeLoading = true; $('ksPlaceMatches').replaceChildren(); status('Finding matching places…'); sync();
    try {
      if (!global.EverOrbitPlaces?.find) throw new Error('Place search is unavailable. Enter latitude and longitude manually.');
      const found = await global.EverOrbitPlaces.find(query, { signal: controller.signal }); if (!current()) return;
      if (!found.length) throw new Error('No matching place found. Try a city and country, or enter coordinates manually.');
      if (found.length === 1 && found[0].exactName && !found[0].requiresChoice) { choosePlace(found[0]); return; }
      for (const place of found) { const button = global.document.createElement('button'); button.type = 'button'; button.textContent = place.label; button.addEventListener('click', () => choosePlace(place)); $('ksPlaceMatches').append(button); }
      status('Choose the matching place from the results below.');
    } catch (error) { if (current()) status(error.message || 'Place search failed. Enter coordinates manually.', true); }
    finally { if (current()) { placeLoading = false; placeController = null; sync(); } }
  }
  async function loadMap() {
    if (design !== 'heart-map' || exporting || !placeResolved) return;
    if (!form.reportValidity()) return;
    abortMap(); mapData = null; currentSvg = ''; const coords = coordinates(), active = session, job = ++mapSerial;
    mapController = new (global.AbortController || AbortController)(); const controller = mapController, current = () => dialog.open && session === active && mapSerial === job;
    mapLoading = true; render(); status('Loading real OpenStreetMap streets…'); $('ksMapStatus').textContent = 'Loading map data…'; sync();
    try {
      if (!global.EverOrbitMemoryMap?.load) throw new Error('The map tools could not load. Refresh and try again.');
      const loaded = await global.EverOrbitMemoryMap.load(coords, { signal: controller.signal }); if (!current()) return;
      if (!global.EverOrbitMemoryMap.matches(loaded, coordinates())) throw new Error('The map no longer matches these coordinates. Load it again.');
      mapData = loaded; $('ksMapStatus').textContent = 'Real street map loaded. Check the location and road detail in your preview.'; render(); if (currentSvg) status('Your real street map is ready to download.');
    } catch (error) { if (current()) { mapData = null; render(); $('ksMapStatus').textContent = 'Map unavailable. Check the coordinates and choose “Load map” to try again.'; status(error.message || 'The map could not load. Try again.', true); } }
    finally { if (current()) { mapLoading = false; mapController = null; sync(); } }
  }
  function editControl(event) {
    if (event.target.id === 'ksFiles' || exporting) return;
    status(''); currentSvg = '';
    if (design === 'heart-map') {
      if (['ksLocation', 'ksLatitude', 'ksLongitude', 'ksRadiusKm'].includes(event.target.id)) {
        abortPlace(); $('ksPlaceMatches').replaceChildren();
        if (event.target.id === 'ksLocation') placeResolved = false;
        if (event.target.id === 'ksLatitude' || event.target.id === 'ksLongitude') placeResolved = true;
        dirtyMap(placeResolved ? 'Coordinates or radius changed. Choose “Load map” to update the streets.' : 'Place changed. Find and select the place, or enter coordinates manually, then load its map.'); return;
      }
    }
    if (design === 'birthday-news') { if (event.target.id === 'ksHeadline') automaticHeadline = false; birthdayFacts(); }
    render();
  }
  function ready() {
    if (reading || exporting || mapLoading || placeLoading) { status('Wait for the current photos, map or download to finish.', true); return null; }
    if (!photoReady()) { status('Add ' + (config.min === config.max ? 'exactly ' + config.min : config.min + '–' + config.max) + ' photos before downloading.', true); return null; }
    if (!mapReady()) { status('The place, coordinates or radius changed. Resolve the place and load its map before downloading.', true); return null; }
    if (!form.reportValidity()) { status('Check your details before downloading.', true); return null; }
    if (!currentSvg) { render(); if (!currentSvg) return null; }
    return currentSvg;
  }
  function save(blob, extension) {
    const url = temporary(blob), link = global.document.createElement('a'); link.href = url; link.download = 'ever-and-orbit-' + design + '.' + extension; global.document.body.append(link); link.click(); link.remove(); global.setTimeout(() => release(url), 15000);
  }
  async function download(kind) {
    const svg = ready(); if (!svg) return;
    const active = session, job = ++exportSerial, current = () => dialog.open && session === active && exportSerial === job;
    exporting = true; sync(); status(kind === 'pdf' ? 'Building your print-ready PDF…' : 'Preparing your 2400 × 3200 PNG…');
    let url, image, canvas;
    try {
      let blob;
      if (kind === 'pdf') { if (!global.EverOrbitPDF?.fromSvg) throw new Error('The PDF tools could not load. Refresh and try again.'); blob = await global.EverOrbitPDF.fromSvg(svg, { format: $('ksFormat').value, title: options().title || config.title }); }
      else {
        url = temporary(new global.Blob([svg], { type: 'image/svg+xml;charset=utf-8' })); image = new global.Image(); decoding.add(image); image.src = url; await image.decode(); if (!current()) return;
        canvas = global.document.createElement('canvas'); canvas.width = 2400; canvas.height = 3200; const context = canvas.getContext('2d'); if (!context) throw new Error('PNG export is unavailable. Try the PDF download.'); context.drawImage(image, 0, 0, 2400, 3200); blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      }
      if (!current()) return; if (!blob) throw new Error('The download could not be created. Try again.'); save(blob, kind); status(kind === 'pdf' ? 'Your PDF is ready. Print at Actual size (100%). Download before closing.' : 'Your 2400 × 3200 PNG is ready. Download before closing.');
    } catch (error) { if (current()) status(error.message || 'The download could not finish. Try again.', true); }
    finally { if (image) { decoding.delete(image); image.src = ''; } release(url); if (canvas) canvas.width = canvas.height = 1; if (current()) { exporting = false; sync(); } }
  }
  function print() {
    const svg = ready(); if (!svg) return;
    try {
      if (!global.EverOrbitPrint?.open) throw new Error('The print tools could not load. Use Download PDF instead.');
      const active = session, view = global.EverOrbitPrint.open({ title: options().title || config.title, svgs: [svg], format: $('ksFormat').value, instructions: 'Print at Actual size (100%) using the selected paper size. Include background colours. Check the preview and download before closing the studio.' });
      if (!view) throw new Error('Your browser blocked the print window. Download the PDF and open it to print.');
      status('Your print view is open. Choose your printer or Save as PDF.'); Promise.resolve(view.ready).then(ok => { if (!ok && dialog.open && session === active) status('The print view could not finish. Download the PDF instead.', true); });
    } catch (error) { status(error.message || 'Use Download PDF to print your design.', true); }
  }
  function ensureDialog() {
    if (dialog) return;
    dialog = global.document.createElement('dialog'); dialog.id = 'keepsakeStudio'; dialog.className = 'ks-studio'; dialog.setAttribute('aria-labelledby', 'ksHeading');
    dialog.innerHTML = `<div class="ks-header"><div><p class="eyebrow">MADE FROM YOUR OWN LITTLE MOMENTS</p><h2 id="ksHeading"></h2></div><button type="button" id="ksClose" aria-label="Close print studio">×</button></div><p class="ks-intro">Make it yours with the words and memories that matter. Check your live preview, then download your finished print before closing.</p><div class="ks-workspace"><div class="ks-preview-panel"><div id="ksPreview" aria-label="Your print preview"></div><p id="ksPreviewNote"></p></div><form id="ksForm"><div id="ksUpload" class="ks-upload"><label for="ksFiles">Your photos</label><input id="ksFiles" type="file" accept="image/jpeg,image/png,image/webp" multiple aria-describedby="ksFilesHelp ksCount"><p id="ksFilesHelp" class="ks-help"></p><p id="ksCount" class="ks-count" aria-live="polite"></p><ol id="ksPhotos" class="ks-photos" aria-label="Your photos in print order"></ol></div><div id="ksFields" class="ks-fields"></div><div id="ksBirthdayFacts"><p id="ksYearInfo" class="ks-help"></p><p id="ksBirthdayFactsHelp" class="ks-help">Birth-year facts include Ireland’s population and presidents, the UK Christmas number one, English football champions, the men’s World Cup, films and world events. Football seasons use the year they ended; film years refer to release years. Edit the facts to make this edition your own.</p><button type="button" id="ksRestoreFacts">Restore birth-year facts</button><p id="ksFactsCoverage" class="ks-help" aria-live="polite"></p><div id="ksFactsSources" class="ks-facts-sources" aria-label="Sources for the birth-year facts"></div></div><fieldset id="ksMapFields"><legend>Your place on the map</legend><div class="ks-place-row"><button type="button" id="ksFindPlace">Find place</button></div><div id="ksPlaceMatches" class="ks-place-results" aria-label="Matching places"></div><p class="ks-help">Choose a matching city, or enter latitude and longitude for the exact spot. Place search shares your typed place with Open-Meteo. “Load map” shares these coordinates with a public Overpass service for OpenStreetMap data.</p><div class="ks-row"><label>Latitude<input id="ksLatitude" type="number" min="-85" max="85" step="any" required></label><label>Longitude<input id="ksLongitude" type="number" min="-180" max="180" step="any" required></label></div><label>Map radius in kilometres<input id="ksRadiusKm" type="number" min="0.35" max="5" step="0.05" required></label><button type="button" id="ksLoadMap">Load map</button><p id="ksMapStatus" class="ks-help" aria-live="polite"></p></fieldset><div class="ks-row"><label>Background<select id="ksPalette"><option value="cream">Cream</option><option value="black">Black &amp; cream</option></select></label><label id="ksPhotoFitLabel">Photo framing<select id="ksPhotoFit"><option value="contain">Show whole photos</option><option value="cover">Fill frames (centre crop)</option></select></label></div><p id="ksPhotoFitHelp" class="ks-help">Show whole photos keeps every edge. Fill frames crops to the centre; check faces in your preview.</p><label>PDF / print paper<select id="ksFormat"><option value="a4">A4 art print</option><option value="5x7">5 × 7 inch art print</option></select></label><div class="ks-downloads"><button id="ksDownloadPdf" type="button" class="button primary">Download print-ready PDF ↓</button><button id="ksDownloadPng" type="button" class="button secondary">Download PNG ↓</button><button id="ksPrint" type="button">Print this design ⎙</button></div><p id="ksStatus" class="ks-status" role="status" aria-live="polite"></p><p class="ks-local-note">Made personal · No AI credits · Photos are cleared when you close this studio. Download your finished print before leaving.</p></form></div>`;
    global.document.body.append(dialog); form = $('ksForm');
    $('ksClose').addEventListener('click', close); dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
    dialog.addEventListener('close', () => { if (!dialog.open) { cleanUp(); restorePage(); } });
    dialog.addEventListener('click', event => { if (event.target !== dialog) return; const bounds = dialog.getBoundingClientRect(); if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) close(); });
    form.addEventListener('submit', event => event.preventDefault()); form.addEventListener('input', editControl); form.addEventListener('change', editControl);
    $('ksRestoreFacts').addEventListener('click', restoreBirthdayFacts);
    $('ksFiles').addEventListener('change', event => addFiles(event.target.files)); $('ksFindPlace').addEventListener('click', findPlace); $('ksLoadMap').addEventListener('click', loadMap);
    $('ksDownloadPng').addEventListener('click', () => download('png')); $('ksDownloadPdf').addEventListener('click', () => download('pdf')); $('ksPrint').addEventListener('click', print);
    $('ksPhotos').addEventListener('click', event => {
      const button = event.target.closest('button[data-action]'); if (!button || reading || exporting) return;
      const index = Number(button.dataset.index); if (!Number.isInteger(index) || !photos[index]) return;
      if (button.dataset.action === 'remove') photos.splice(index, 1);
      else { const next = index + (button.dataset.action === 'earlier' ? -1 : 1); if (next < 0 || next >= photos.length) return; [photos[index], photos[next]] = [photos[next], photos[index]]; }
      thumbnails(); status('Photo order updated. Check your preview before downloading.'); render();
    });
  }
  function open(id, details = {}) {
    if (!Object.hasOwn(configs, id)) throw new Error('Choose a supported keepsake design.');
    if (!details || typeof details !== 'object' || Array.isArray(details)) throw new Error('Choose your print details.');
    ensureDialog(); if (dialog.open) close(); cleanUp(); design = id; config = configs[id];
    trigger = global.document.activeElement; previousOverflow = global.document.body.style.overflow || '';
    const defaults = { ...(global.EverOrbitKeepsakeLayouts?.defaults?.[id] || ownDefaults[id] || {}), palette: 'cream', photoFit: 'contain', ...details }, fieldLimits = limits();
    $('ksHeading').textContent = config.title;
    $('ksFields').innerHTML = config.fields.map(key => {
      const type = ['birthDate', 'celebrationDate', 'date'].includes(key) ? 'date' : 'text', value = defaults[key] == null ? '' : String(defaults[key]);
      const required = ['birthDate', 'celebrationDate', 'location'].includes(key) ? ' required' : '';
      const control = ['definition', 'dedication', 'quote', 'story1', 'story2', 'yearFacts'].includes(key) ? `<textarea id="${fieldId(key)}" maxlength="${fieldLimits[key]}" rows="${key === 'yearFacts' ? 10 : key.startsWith('story') ? 5 : 3}"${key === 'yearFacts' ? ' aria-describedby="ksBirthdayFactsHelp ksFactsCoverage"' : ''}>${escape(value)}</textarea>` : `<input id="${fieldId(key)}" type="${type}"${fieldLimits[key] ? ' maxlength="' + fieldLimits[key] + '"' : ''}${key === 'estYear' ? ' inputmode="numeric" pattern="[0-9]{4}"' : ''} value="${escape(value)}"${required}>`;
      return `<label>${escape(labels[key])}${control}</label>`;
    }).join('');
    const isMap = id === 'heart-map', isBirthday = id === 'birthday-news';
    $('ksUpload').hidden = !config.max; $('ksMapFields').hidden = !isMap; $('ksMapFields').disabled = !isMap;
    for (const control of $('ksMapFields').querySelectorAll('input')) { control.required = isMap; control.disabled = !isMap; }
    $('ksBirthdayFacts').hidden = !isBirthday;
    $('ksPhotoFitLabel').hidden = $('ksPhotoFitHelp').hidden = !config.max;
    $('ksPalette').value = defaults.palette; $('ksPhotoFit').value = defaults.photoFit; $('ksFormat').value = details.format || 'a4';
    placeResolved = true; if (isMap) for (const key of ['latitude', 'longitude', 'radiusKm']) $(fieldId(key)).value = String(defaults[key]);
    birthYear = isBirthday ? String(defaults.birthDate).slice(0, 4) : ''; automaticHeadline = !details.headline;
    if (isBirthday) {
      if (details.yearFacts === undefined) { try { $('ksYearFacts').value = global.EverOrbitBirthdayPaper?.factsForYear?.(Number(birthYear)).facts || ''; } catch (_) { $('ksYearFacts').value = ''; } }
      birthdayFacts();
    }
    $('ksMapStatus').textContent = 'Find a place or check the coordinates, then choose “Load map”.';
    dialog.showModal(); global.document.body.style.overflow = 'hidden'; thumbnails(); render(); if (currentSvg || isMap) status(config.max ? 'Add your own photos, check the preview and download before closing.' : isMap ? 'Load a real map for your chosen place to begin.' : 'Personalise your words, then download your finished print.');
  }
  global.EverOrbitKeepsake = Object.freeze({ open, close });
})(typeof window !== 'undefined' ? window : globalThis);
