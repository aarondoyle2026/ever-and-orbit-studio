/* Automatic photo collages. Every photo and print file stays in this browser. */
(function (global) {
  'use strict';
  let dialog, form, photos = [], session = 0, uploadSerial = 0, exportSerial = 0;
  let reading = false, exporting = false, currentSvg = '', trigger, previousOverflow = '', selectedPhoto = -1;
  const decoding = new Set(), temporaryUrls = new Set();
  const $ = id => dialog.querySelector('#' + id);
  function status(message, error) { $('collageStatus').textContent = message; $('collageStatus').classList.toggle('error', !!error); }
  function release(url) { if (url) { global.URL.revokeObjectURL(url); temporaryUrls.delete(url); } }
  function temporary(blob) { const url = global.URL.createObjectURL(blob); temporaryUrls.add(url); return url; }
  function cancelDecoding() { for (const image of decoding) image.src = ''; decoding.clear(); for (const url of temporaryUrls) global.URL.revokeObjectURL(url); temporaryUrls.clear(); }
  function cleanUp() {
    session++; uploadSerial++; exportSerial++; reading = exporting = false; photos = []; currentSvg = ''; selectedPhoto = -1;
    cancelDecoding(); if (dialog) { $('collageFiles').value = ''; $('collagePreview').replaceChildren(); $('collagePhotos').replaceChildren(); sync(); }
  }
  function restorePage() {
    if (!global.document.querySelector('dialog[open]')) { global.document.body.style.overflow = previousOverflow; if (trigger?.isConnected) trigger.focus(); }
  }
  function close() { if (!dialog?.open) return; cleanUp(); dialog.close(); restorePage(); }
  function options() {
    return { photos, title: $('collageTitle').value.trim(), names: $('collageNames').value.trim(), date: $('collageDate').value,
      message: $('collageMessage').value.trim(), palette: $('collagePalette').value, layout: $('collageLayout').value, fit: $('collageFit').value };
  }
  function sync() {
    if (!dialog) return;
    const blocked = reading || exporting || photos.length < 4 || !currentSvg || !form.checkValidity();
    for (const id of ['collageDownloadPng', 'collageDownloadPdf', 'collagePrint']) $(id).disabled = blocked;
    $('collageFiles').disabled = reading || exporting || photos.length >= 12;
    for (const control of form.querySelectorAll('input:not([type="file"]),select,textarea')) control.disabled = exporting;
    for (const button of $('collagePhotos').querySelectorAll('button')) button.disabled = reading || exporting || button.dataset.unavailable === 'true';
    syncInspector();
    $('collageCount').textContent = `${photos.length} of 12 photos · ${photos.length < 4 ? 'add ' + (4 - photos.length) + ' more to download' : 'ready to arrange'}`;
    $('collageFilesHelp').textContent = photos.length >= 12 ? 'All 12 photo spaces are filled. Remove a photo to add another.' : 'Choose several photos at once, or add more later. JPG, PNG or WebP, up to 15 MB and 24 megapixels each.';
  }
  function frames() {
    const engine = global.EverOrbitCollageLayout;
    return engine.placement ? engine.placement(photos, $('collageLayout').value) : engine.layout(photos.length, $('collageLayout').value);
  }
  function bounds(rect) {
    const area = global.EverOrbitCollageLayout.AREA || { x: 54, y: 190, width: 492, height: 422 };
    return { minX: area.x, minY: area.y, maxX: area.x + area.width - rect.width, maxY: area.y + area.height - rect.height };
  }
  function syncInspector() {
    const photo = photos[selectedPhoto], blocked = !photo || reading || exporting;
    $('collageSelectionTitle').textContent = photo ? 'Shape and position · photo ' + (selectedPhoto + 1) : 'Choose a photo to shape and position';
    for (const id of ['collagePhotoShape', 'collagePositionX', 'collagePositionY', 'collageResetPosition']) $(id).disabled = blocked;
    if (!photo) { $('collagePhotoShape').value = 'rectangle'; $('collagePositionX').value = $('collagePositionY').value = '0'; return; }
    $('collagePhotoShape').value = photo.shape || 'rectangle';
    const rect = frames()[selectedPhoto], bound = bounds(rect);
    $('collagePositionX').value = String(bound.maxX > bound.minX ? (rect.x - bound.minX) / (bound.maxX - bound.minX) * 100 : 0);
    $('collagePositionY').value = String(bound.maxY > bound.minY ? (rect.y - bound.minY) / (bound.maxY - bound.minY) * 100 : 0);
  }
  function editControl(event) {
    const id = event.target.id;
    if (id === 'collageFiles' || exporting) return;
    if (id === 'collageLayout') {
      for (const photo of photos) delete photo.position;
      render(); status('Photos arranged in your selected layout. You can adjust each photo below.'); return;
    }
    if (['collagePhotoShape', 'collagePositionX', 'collagePositionY'].includes(id)) {
      const photo = photos[selectedPhoto]; if (!photo || reading) return;
      if (id === 'collagePhotoShape') photo.shape = event.target.value;
      else {
        const rect = frames()[selectedPhoto], bound = bounds(rect), ratio = Math.max(0, Math.min(100, Number(event.target.value))) / 100;
        if (!Number.isFinite(ratio)) return;
        photo.position = { x: id === 'collagePositionX' ? bound.minX + (bound.maxX - bound.minX) * ratio : rect.x,
          y: id === 'collagePositionY' ? bound.minY + (bound.maxY - bound.minY) * ratio : rect.y };
      }
      render(); status('Photo ' + (selectedPhoto + 1) + ' updated. Your download will use this exact arrangement.'); return;
    }
    render();
  }
  function thumbnails() {
    const list = $('collagePhotos'); list.replaceChildren();
    photos.forEach((photo, index) => {
      const card = global.document.createElement('li'); card.className = 'collage-photo' + (index === selectedPhoto ? ' is-selected' : ''); card.setAttribute('data-collage-photo', String(index));
      const image = global.document.createElement('img'); image.src = photo.dataUrl; image.alt = `Photo ${index + 1}: ${photo.name}`;
      const name = global.document.createElement('span'); name.textContent = `${index + 1}. ${photo.name}`; name.title = photo.name;
      const actions = global.document.createElement('div'); actions.className = 'collage-photo-actions';
      for (const [action, label, text, unavailable] of [['select', `Choose shape and position for photo ${index + 1}`, 'Shape & place', false], ['earlier', `Move photo ${index + 1} earlier`, '←', index === 0], ['later', `Move photo ${index + 1} later`, '→', index === photos.length - 1], ['remove', `Remove photo ${index + 1}`, 'Remove', false]]) {
        const button = global.document.createElement('button'); button.type = 'button'; button.textContent = text; button.setAttribute('aria-label', label); button.dataset.action = action; button.dataset.index = String(index); button.dataset.unavailable = String(unavailable); if (action === 'select') button.setAttribute('aria-pressed', String(index === selectedPhoto)); actions.append(button);
      }
      card.append(image, name, actions); list.append(card);
    });
  }
  function render() {
    try {
      if (!global.EverOrbitCollageLayout?.render) throw new Error('The collage tools could not load. Refresh the page and try again.');
      currentSvg = global.EverOrbitCollageLayout.render(options()); $('collagePreview').innerHTML = currentSvg;
      $('collagePreviewNote').textContent = photos.length ? 'YOUR LIVE COLLAGE · YOUR ORIGINAL PHOTOS' : 'LAYOUT PREVIEW · ADD YOUR OWN PHOTOS';
    } catch (error) { currentSvg = ''; $('collagePreview').textContent = error.message || 'Check your collage details.'; status(error.message || 'The preview could not finish.', true); }
    sync();
  }
  async function decodePhoto(file, current) {
    if (!file || file.size > 15 * 1024 * 1024) throw new Error('Choose a photo under 15 MB.');
    const head = new Uint8Array(await file.slice(0, 16).arrayBuffer()); if (!current()) return null;
    const valid = (head[0] === 255 && head[1] === 216 && head[2] === 255) || (head[0] === 137 && head[1] === 80 && head[2] === 78 && head[3] === 71) || (String.fromCharCode(...head.slice(0, 4)) === 'RIFF' && String.fromCharCode(...head.slice(8, 12)) === 'WEBP');
    if (!valid) throw new Error('Use a JPG, PNG or WebP photo. For an iPhone HEIC image, export it as JPEG first.');
    let url, image, canvas;
    try {
      url = temporary(file); image = new global.Image(); decoding.add(image); image.src = url; await image.decode(); if (!current()) return null;
      const width = image.naturalWidth, height = image.naturalHeight;
      if (Math.min(width, height) < 100 || width * height > 24000000 || Math.max(width, height) > 12000) throw new Error('Use a photo at least 100 px per edge and no more than 24 megapixels.');
      canvas = global.document.createElement('canvas'); const scale = Math.min(1, 1200 / Math.max(width, height)); canvas.width = Math.max(1, Math.round(width * scale)); canvas.height = Math.max(1, Math.round(height * scale));
      const context = canvas.getContext('2d'); if (!context) throw new Error('This browser could not open the photo.');
      context.fillStyle = '#fbf7ee'; context.fillRect(0, 0, canvas.width, canvas.height); context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', .92); if (!/^data:image\/jpeg;base64,/.test(dataUrl)) throw new Error('The photo could not be prepared.');
      return { dataUrl, width: canvas.width, height: canvas.height, sourceWidth: width, sourceHeight: height, name: String(file.name || 'Your photo').slice(0, 120) };
    } finally { if (image) { decoding.delete(image); image.src = ''; } release(url); if (canvas) { canvas.width = canvas.height = 1; } }
  }
  async function addFiles(files) {
    if (!dialog?.open || exporting) return;
    const chosen = Array.from(files || []); $('collageFiles').value = ''; if (!chosen.length) return;
    const active = session, job = ++uploadSerial; cancelDecoding(); reading = true; sync();
    const current = () => dialog.open && active === session && job === uploadSerial;
    const errors = []; let added = 0, small = 0;
    const available = 12 - photos.length;
    if (chosen.length > available) errors.push(`Only ${available} more photo${available === 1 ? '' : 's'} can be added; the remaining files were not opened.`);
    try {
      for (const file of chosen.slice(0, available)) {
        if (!current()) return;
        status(`Opening photo ${added + errors.length + 1}: ${String(file.name || 'your photo').slice(0, 120)}…`);
        try { const photo = await decodePhoto(file, current); if (!current()) return; if (photo) { photos.push(photo); if (selectedPhoto < 0) selectedPhoto = 0; added++; if (Math.min(photo.sourceWidth, photo.sourceHeight) < 600) small++; thumbnails(); render(); } }
        catch (error) { if (!current()) return; errors.push(`${String(file.name || 'Photo').slice(0, 80)}: ${error.message || 'could not be opened'}`); }
      }
    } finally {
      if (current()) { reading = false; render(); status(`${added ? `Added ${added} photo${added === 1 ? '' : 's'}. ` : ''}${errors.join(' ')}${small ? ' Some source photos are small and may look soft when printed.' : ''}${!errors.length && !small ? 'Your photos are arranged automatically. Change the layout, order or message below.' : ''}`.trim(), !!errors.length); }
    }
  }
  function save(blob, filename) {
    const url = global.URL.createObjectURL(blob), link = global.document.createElement('a'); link.href = url; link.download = filename; global.document.body.append(link); link.click(); link.remove(); global.setTimeout(() => global.URL.revokeObjectURL(url), 15000);
  }
  function ready() {
    if (reading || exporting) { status('Please wait for the current photos or download to finish.', true); return null; }
    if (photos.length < 4 || photos.length > 12) { status('Add between 4 and 12 photos before downloading your collage.', true); return null; }
    if (!form.reportValidity()) return null;
    render(); if (!currentSvg) return null;
    return currentSvg;
  }
  async function download(kind) {
    const svg = ready(); if (!svg) return;
    const active = session, job = ++exportSerial, current = () => dialog.open && active === session && job === exportSerial;
    exporting = true; sync(); status(kind === 'pdf' ? 'Building your print-ready PDF…' : 'Preparing your 2400 × 3200 PNG…');
    let url, image, canvas;
    try {
      let blob;
      if (kind === 'pdf') {
        if (!global.EverOrbitPDF?.fromSvg) throw new Error('The PDF tools could not load. Refresh and try again.');
        blob = await global.EverOrbitPDF.fromSvg(svg, { format: $('collageFormat').value, title: $('collageTitle').value.trim() || 'Our Favourite Moments' });
      } else {
        url = temporary(new global.Blob([svg], { type: 'image/svg+xml;charset=utf-8' })); image = new global.Image(); decoding.add(image); image.src = url; await image.decode(); if (!current()) return;
        canvas = global.document.createElement('canvas'); canvas.width = 2400; canvas.height = 3200; const context = canvas.getContext('2d'); if (!context) throw new Error('PNG export is unavailable. Please try the PDF download.'); context.drawImage(image, 0, 0, 2400, 3200);
        blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      }
      if (!current()) return; if (!blob) throw new Error('The download could not be created. Please try again.');
      save(blob, `ever-and-orbit-our-favourite-moments.${kind}`); status(kind === 'pdf' ? 'Your PDF is ready. Print at Actual size (100%).' : 'Your 2400 × 3200 PNG collage is ready.');
    } catch (error) { if (current()) status(error.message || 'The download could not finish. Please try again.', true); }
    finally { if (image) { decoding.delete(image); image.src = ''; } release(url); if (canvas) canvas.width = canvas.height = 1; if (current()) { exporting = false; sync(); } }
  }
  function print() {
    const svg = ready(); if (!svg) return;
    try {
      if (!global.EverOrbitPrint?.open) throw new Error('The print tools could not load. Use Download PDF instead.');
      const active = session, view = global.EverOrbitPrint.open({ title: $('collageTitle').value.trim() || 'Our Favourite Moments', svgs: [svg], format: $('collageFormat').value, instructions: 'Print your collage at Actual size (100%). For best results use the selected paper size and include background colours.' });
      if (!view) throw new Error('Your browser blocked the print window. Download the PDF, then open it to print.');
      status('Your print view is open. Choose your printer or Save as PDF.');
      Promise.resolve(view.ready).then(ok => { if (!ok && dialog.open && active === session) status('The print view could not finish. Download the PDF to print your collage.', true); });
    } catch (error) { status(error.message || 'Use Download PDF to print your collage.', true); }
  }
  function ensureDialog() {
    if (dialog) return;
    dialog = global.document.createElement('dialog'); dialog.id = 'collageStudio'; dialog.className = 'collage-studio'; dialog.setAttribute('aria-labelledby', 'collageHeading');
    dialog.innerHTML = `<div class="collage-header"><div><p class="eyebrow">ALL YOUR FAVOURITE LITTLE MOMENTS</p><h2 id="collageHeading">Our Favourite <em>Moments.</em></h2></div><button type="button" id="collageClose" class="icon-button" aria-label="Close collage studio">×</button></div><p class="collage-intro">Choose 4–12 photos and your collage comes together automatically. Add your names, a special date and a few words, then download or print it. Your original photos stay on this device.</p><div class="collage-workspace"><div class="collage-preview-panel"><div id="collagePreview"></div><p id="collagePreviewNote"></p></div><form id="collageForm"><label class="collage-upload-label" for="collageFiles">Your favourite photos</label><input id="collageFiles" type="file" accept="image/jpeg,image/png,image/webp" multiple aria-describedby="collageFilesHelp collageCount"><p id="collageFilesHelp" class="field-help"></p><p id="collageCount" class="collage-count" aria-live="polite"></p><ol id="collagePhotos" class="collage-photos" aria-label="Your photos in print order"></ol><fieldset class="collage-inspector"><legend id="collageSelectionTitle">Choose a photo to shape and position</legend><label>Photo shape<select id="collagePhotoShape"><option value="rectangle">Rectangle</option><option value="rounded">Rounded rectangle</option><option value="circle">Circle</option><option value="heart">Heart</option></select></label><label>Left ↔ right<input id="collagePositionX" type="range" min="0" max="100" step="0.1" value="0"></label><label>Up ↕ down<input id="collagePositionY" type="range" min="0" max="100" step="0.1" value="0"></label><button id="collageResetPosition" type="button" class="text-button">Reset this photo’s position</button><p class="field-help">Choose “Shape &amp; place” on a photo, then use these controls. Circle and heart frames crop the corners. Changing the layout returns photos to the preset positions.</p></fieldset><label>Print title<input id="collageTitle" type="text" maxlength="80" value="Our Favourite Moments" required></label><label>Names or dedication<input id="collageNames" type="text" maxlength="80"></label><div class="collage-row"><label>Special date (optional)<input id="collageDate" type="date"></label><label>Background<select id="collagePalette"><option value="cream">Cream</option><option value="black">Black & cream</option></select></label></div><label>Your message<textarea id="collageMessage" maxlength="240" rows="3"></textarea></label><div class="collage-row"><label>Layout<select id="collageLayout"><option value="grid">Memory grid</option><option value="strips">Photo strips</option><option value="gallery">Gallery arrangement</option><option value="heart">Heart arrangement</option></select></label><label>Photo framing<select id="collageFit"><option value="contain">Show whole photos</option><option value="cover">Fill frames (centre crop)</option></select></label></div><p class="field-help">Whole-photo framing keeps every edge in rectangular frames. Fill frames and shaped frames crop the picture; check faces in your preview.</p><label>PDF / print paper<select id="collageFormat"><option value="a4">A4 art print</option><option value="5x7">5 × 7 inch art print</option></select></label><div class="collage-downloads"><button id="collageDownloadPdf" type="button" class="button primary full">Download print-ready PDF ↓</button><button id="collageDownloadPng" type="button" class="button secondary full">Download PNG ↓</button><button id="collagePrint" type="button" class="text-button">Print this collage ⎙</button></div><p id="collageStatus" class="collage-status" role="status" aria-live="polite"></p><p class="collage-local-note">Made personal · No AI credits · Photos are cleared when you close this studio. Download your finished collage before leaving.</p></form></div>`;
    global.document.body.append(dialog); form = $('collageForm');
    $('collageClose').addEventListener('click', close);
    dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
    dialog.addEventListener('close', () => { if (!dialog.open) { cleanUp(); restorePage(); } });
    dialog.addEventListener('click', event => { if (event.target === dialog) { const bounds = dialog.getBoundingClientRect(); if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) close(); } });
    $('collageFiles').addEventListener('change', event => addFiles(event.target.files));
    form.addEventListener('submit', event => event.preventDefault());
    form.addEventListener('input', editControl);
    form.addEventListener('change', editControl);
    $('collageResetPosition').addEventListener('click', () => { if (!photos[selectedPhoto] || reading || exporting) return; delete photos[selectedPhoto].position; render(); status('The selected photo is back in its layout position.'); });
    $('collagePhotos').addEventListener('click', event => {
      const button = event.target.closest('button[data-action]'); if (!button || reading || exporting) return;
      const index = Number(button.dataset.index); if (!Number.isInteger(index) || !photos[index]) return;
      if (button.dataset.action === 'select') { selectedPhoto = index; thumbnails(); sync(); status('Photo ' + (index + 1) + ' selected. Choose its shape and position below.'); return; }
      const selected = photos[selectedPhoto];
      if (button.dataset.action === 'remove') photos.splice(index, 1);
      else { const target = index + (button.dataset.action === 'earlier' ? -1 : 1); if (target < 0 || target >= photos.length) return; [photos[index], photos[target]] = [photos[target], photos[index]]; }
      selectedPhoto = selected && photos.includes(selected) ? photos.indexOf(selected) : photos.length ? Math.min(index, photos.length - 1) : -1;
      thumbnails(); render(); status(photos.length < 4 ? 'Add at least 4 photos to download your collage.' : 'Photo order updated. Your preview is ready.');
    });
    $('collageDownloadPng').addEventListener('click', () => download('png')); $('collageDownloadPdf').addEventListener('click', () => download('pdf')); $('collagePrint').addEventListener('click', print);
  }
  function open(details = {}) {
    ensureDialog(); if (dialog.open) { dialog.focus(); return; }
    cleanUp(); trigger = global.document.activeElement; previousOverflow = global.document.body.style.overflow || '';
    $('collageTitle').value = String(details.title || 'Our Favourite Moments').slice(0, 80); $('collageNames').value = String(details.names || '').slice(0, 80); $('collageDate').value = /^\d{4}-\d{2}-\d{2}$/.test(details.date || '') ? details.date : '';
    $('collageMessage').value = String(details.message || '').slice(0, 240); $('collagePalette').value = details.palette === 'black' ? 'black' : 'cream'; $('collageLayout').value = 'grid'; $('collageFit').value = 'contain'; $('collageFormat').value = 'a4';
    dialog.showModal(); global.document.body.style.overflow = 'hidden'; thumbnails(); render(); status('Add 4–12 favourite photos to start your collage.');
  }
  global.EverOrbitCollage = Object.freeze({ open, close });
})(typeof window !== 'undefined' ? window : globalThis);
