/* Static-host adaptation: artwork stays local; listening QR codes use an existing public link. */
(function (root) {
  'use strict';
  const message = 'Paste a permanent public HTTPS recording link below to make a listening QR. New recording uploads are not available in this hosted copy. You can still import audio to create its waveform.';
  function cancelled(signal) {
    if (!signal || !signal.aborted) return;
    const error = typeof root.DOMException === 'function'
      ? new root.DOMException('Recording request cancelled.', 'AbortError')
      : Object.assign(new Error('Recording request cancelled.'), {name: 'AbortError'});
    throw error;
  }
  root.EverOrbitRecordings = Object.freeze({
    async status(options = {}) {
      cancelled(options.signal);
      return {configured: false, publicPlayback: true, maxSizeInBytes: 15 * 1024 * 1024, message};
    },
    async upload(file, options = {}) {
      cancelled(options.signal);
      throw new Error(message);
    }
  });
  const document = root.document;
  if (!document) return;
  const replace = (node, value) => { if (node && node.textContent !== value) node.textContent = value; };
  function hide(node) {
    if (!node) return;
    node.hidden = true;
    if (node.style.display !== 'none') node.style.display = 'none';
  }
  function update() {
    const upload = document.getElementById('shareRecording');
    if (upload) { hide(upload); upload.disabled = true; }
    const consent = document.getElementById('shareRecordingConsent');
    if (consent) {
      hide(consent.closest('label') || consent);
      consent.disabled = true;
      consent.checked = false;
    }
    replace(document.getElementById('recordingShareStatus'), message);
    const linkInput = document.getElementById('recordingUrl');
    const label = linkInput && linkInput.closest('label');
    if (label && label.firstChild && label.firstChild.nodeType === 3 && /Or use an existing shareable recording link/.test(label.firstChild.nodeValue)) {
      label.firstChild.nodeValue = 'Recording playback link';
    }
    for (const paragraph of document.querySelectorAll('#privacy p')) {
      if (paragraph.textContent.includes('If you explicitly choose “Create recording QR link”')) {
        replace(paragraph, 'Saved design text and settings stay in this browser on this device. Photo editing, waveform processing, sky calculations and downloads run on this device. Photos and local audio are cleared when you close the editor and are not stored with saved designs; reattach them to edit later. This copy does not upload recordings. For a listening QR, supply an existing permanent public HTTPS recording link. Anyone with that link or its printed QR can listen. Removing the recording from its original host breaks the QR. Coordinates and recording links may be included in saved designs and downloaded files.');
      }
    }
    for (const paragraph of document.querySelectorAll('.faq-list details p')) {
      const current = paragraph.textContent;
      if (current.includes('explicitly shared audio stays in your connected storage.')) {
        replace(paragraph, current.replace('explicitly shared audio stays in your connected storage.', 'linked audio stays with its original hosting provider.'));
      }
    }
  }
  function start() {
    update();
    if (typeof root.MutationObserver === 'function' && document.body) {
      const observer = new root.MutationObserver(update);
      observer.observe(document.body, {childList: true, subtree: true});
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once: true});
  else start();
})(typeof window !== 'undefined' ? window : globalThis);
