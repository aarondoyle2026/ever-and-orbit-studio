/* Local, print-ready PDF creation. No uploads, services, keys or remote fonts. */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory(null, require, __dirname);
  else root.EverOrbitPDF = factory(root, null, null);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root, nodeRequire, nodeDir) {
  'use strict';
  const MM = 72 / 25.4;
  const scriptURL = root && root.document.currentScript && root.document.currentScript.src;
  const baseURL = root ? new URL('.', scriptURL || root.document.baseURI) : null;
  const FORMATS = Object.freeze({
    a4: Object.freeze({ widthMm: 210, heightMm: 297, marginMm: 12 }),
    '5x7': Object.freeze({ widthMm: 127, heightMm: 177.8, marginMm: 5 }),
    'a4-landscape': Object.freeze({ widthMm: 297, heightMm: 210, marginMm: 12 }),
    'a3-landscape': Object.freeze({ widthMm: 420, heightMm: 297, marginMm: 0 }),
    'a5-card': Object.freeze({ widthMm: 297, heightMm: 210, marginMm: 0 })
  });
  const fontCache = new Map();
  let libraries;

  function loadScript(path, globalName) {
    if (root[globalName]) return Promise.resolve(root[globalName]);
    return new Promise((resolve, reject) => {
      const script = root.document.createElement('script');
      script.src = new URL(path, baseURL).href;
      script.onload = () => root[globalName] ? resolve(root[globalName]) : reject(new Error('The PDF library could not start. Reload the page and try again.'));
      script.onerror = () => reject(new Error('The PDF library could not load. Reload the page and try again.'));
      root.document.head.appendChild(script);
    });
  }

  function loadLibraries() {
    if (!libraries) {
      libraries = nodeRequire ? Promise.resolve({
        PDFDocument: nodeRequire('./vendor/pdfkit.standalone.js'),
        SVGtoPDF: nodeRequire('./vendor/svg-to-pdfkit.js')
      }) : Promise.all([
        loadScript('vendor/pdfkit.standalone.js', 'PDFDocument'),
        loadScript('vendor/svg-to-pdfkit.js', 'SVGtoPDF')
      ]).then(([PDFDocument, SVGtoPDF]) => ({ PDFDocument, SVGtoPDF }));
      libraries = libraries.catch(error => { libraries = null; throw error; });
    }
    return libraries;
  }

  function pageLayout(options) {
    const format = options.format || 'a4';
    const preset = FORMATS[format];
    if (!preset) throw new Error('Choose A4, 5 × 7 inches or an A4/A3 landscape card sheet.');
    const marginMm = options.marginMm === undefined ? preset.marginMm : Number(options.marginMm);
    if (!Number.isFinite(marginMm) || marginMm < 0 || marginMm * 2 >= Math.min(preset.widthMm, preset.heightMm)) throw new Error('The PDF margin must leave space for the design.');
    const width = preset.widthMm * MM, height = preset.heightMm * MM, margin = marginMm * MM;
    return { width, height, margin, contentWidth: width - 2 * margin, contentHeight: height - 2 * margin };
  }

  function contain(sourceWidth, sourceHeight, page) {
    const scale = Math.min(page.contentWidth / sourceWidth, page.contentHeight / sourceHeight);
    const width = sourceWidth * scale, height = sourceHeight * scale;
    return { width, height, x: (page.width - width) / 2, y: (page.height - height) / 2 };
  }

  function sourceString(svg) {
    if (svg && typeof svg === 'object' && svg.outerHTML) svg = svg.outerHTML;
    if (typeof svg !== 'string' || !/^\s*(?:<\?xml[^>]*>\s*)?<svg\b/i.test(svg) || !/<\/svg>\s*$/i.test(svg)) throw new Error('A complete SVG design is required for PDF export.');
    if (svg.length > 24 * 1024 * 1024) throw new Error('This design is too large. Use a smaller uploaded photo.');
    if (/<(?:script|foreignObject)\b/i.test(svg) || /\bon\w+\s*=/i.test(svg) || /<!DOCTYPE|<!ENTITY/i.test(svg)) throw new Error('The design contains unsupported active content.');
    for (const match of svg.matchAll(/(?:\b(?:xlink:)?href)\s*=\s*(["'])([\s\S]*?)\1/gi)) {
      if (match[2] && !match[2].startsWith('#') && !/^data:image\/(?:png|jpe?g);base64,[A-Za-z0-9+/=\s]+$/i.test(match[2])) throw new Error('Only images included in the design can be placed in the PDF.');
    }
    return svg;
  }

  function svgDimensions(svg) {
    const tag = svg.match(/<svg\b[^>]*>/i)[0];
    const viewBox = tag.match(/\bviewBox\s*=\s*["']\s*([\d.e+\-]+)[\s,]+([\d.e+\-]+)[\s,]+([\d.e+\-]+)[\s,]+([\d.e+\-]+)\s*["']/i);
    let width, height;
    if (viewBox) { width = Number(viewBox[3]); height = Number(viewBox[4]); }
    else {
      const w = tag.match(/\bwidth\s*=\s*["']([\d.]+)(?:px)?["']/i);
      const h = tag.match(/\bheight\s*=\s*["']([\d.]+)(?:px)?["']/i);
      width = w && Number(w[1]); height = h && Number(h[1]);
    }
    if (!(width > 0 && height > 0 && Number.isFinite(width) && Number.isFinite(height))) throw new Error('The design needs a valid width, height or viewBox.');
    return { width, height };
  }

  function fontName(family, bold, italic) {
    const serif = /Georgia|Times|(?:^|,)\s*serif(?:\s*,|\s*$)/i.test(family || '');
    return 'Liberation' + (serif ? 'Serif' : 'Sans') + '-' + (bold ? (italic ? 'BoldItalic' : 'Bold') : (italic ? 'Italic' : 'Regular'));
  }

  function loadFont(name) {
    if (!fontCache.has(name)) {
      const job = nodeRequire
        ? Promise.resolve(new Uint8Array(nodeRequire('fs').readFileSync(nodeRequire('path').join(nodeDir, 'vendor/fonts', name + '.ttf'))))
        : root.fetch(new URL('vendor/fonts/' + name + '.ttf', baseURL), { credentials: 'same-origin' }).then(response => {
          if (!response.ok) throw new Error('The PDF font could not load. Reload the page and try again.');
          return response.arrayBuffer();
        }).then(buffer => new Uint8Array(buffer));
      fontCache.set(name, job.catch(error => { fontCache.delete(name); throw error; }));
    }
    return fontCache.get(name);
  }

  function plainText(svg) {
    return Array.from(svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/gi), match => match[1].replace(/<[^>]*>/g, '')).join('\n')
      .replace(/&#x([0-9a-f]+);|&#(\d+);|&(amp|lt|gt|quot|apos);/gi, (_, hex, decimal, name) => {
        if (hex || decimal) return String.fromCodePoint(parseInt(hex || decimal, hex ? 16 : 10));
        return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[name.toLowerCase()];
      });
  }

  async function registerFonts(doc, sources) {
    const names = [];
    for (const family of ['Sans', 'Serif']) for (const style of ['Regular', 'Italic', 'Bold', 'BoldItalic']) names.push('Liberation' + family + '-' + style);
    await Promise.all(names.map(async name => doc.registerFont(name, await loadFont(name))));
    // The fonts are embedded and subsetted, so Irish accents and smart punctuation
    // survive printing on machines that do not have the screen fonts installed.
    doc.font('LiberationSans-Regular');
    const font = doc._font.font;
    for (const char of new Set(sources.map(plainText).join(''))) {
      if (/\s/u.test(char)) continue;
      if (!font.hasGlyphForCodePoint(char.codePointAt(0))) throw new Error('The PDF font does not include “' + char + '”. Remove that character or download the PNG/SVG instead.');
    }
  }

  async function rasterSvg(svg, dimensions, box) {
    if (!root || !root.document || !root.Image) throw new Error('This SVG uses image effects. Export its rendered canvas with fromCanvas to preserve those effects.');
    const canvas = root.document.createElement('canvas');
    canvas.width = Math.ceil(box.width / 72 * 300);
    canvas.height = Math.ceil(box.height / 72 * 300);
    const objectURL = root.URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    try {
      const image = await new Promise((resolve, reject) => {
        const img = new root.Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('The design image could not be prepared for PDF. Try downloading again.'));
        img.src = objectURL;
      });
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Your browser could not prepare the printable image.');
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/png');
    } finally { root.URL.revokeObjectURL(objectURL); }
  }

  async function buildPDF(pages, options) {
    const page = pageLayout(options);
    const { PDFDocument, SVGtoPDF } = await loadLibraries();
    const doc = new PDFDocument({ autoFirstPage: false, margin: 0, compress: true, info: {
      Title: String(options.title || 'Ever & Orbit — your personal design').slice(0, 200),
      Author: 'Ever & Orbit', Creator: 'Ever & Orbit digital gift studio', Subject: 'Print at actual size / 100%. Artwork is fitted without cropping.'
    } });
    const chunks = [];
    const complete = new Promise((resolve, reject) => {
      doc.on('data', chunk => chunks.push(chunk));
      doc.on('error', reject);
      doc.on('end', () => resolve(new Blob(chunks, { type: 'application/pdf' })));
    });
    // Register fonts before adding pages; text remains selectable vector text.
    const vectorSources = pages.filter(item => item.svg && !/\bfilter\s*=/i.test(item.svg)).map(item => item.svg);
    try {
      if (vectorSources.length) await registerFonts(doc, vectorSources);
      for (const item of pages) {
        const box = contain(item.width, item.height, page);
        let image = item.image;
        if (item.svg && /\bfilter\s*=/i.test(item.svg)) image = await rasterSvg(item.svg, item, box);
        doc.addPage({ size: [page.width, page.height], margin: 0 });
        // Explicitly clip to the calculated artwork box so a stray SVG element
        // cannot spill into the print margin or the other panel of a card.
        doc.save().rect(box.x, box.y, box.width, box.height).clip();
        if (image) doc.image(image, box.x, box.y, { width: box.width, height: box.height });
        else SVGtoPDF(doc, item.svg, box.x, box.y, {
          width: box.width, height: box.height, preserveAspectRatio: 'xMidYMid meet', assumePt: true, precision: 6,
          fontCallback: fontName,
          imageCallback: link => {
            if (!/^data:image\/(?:png|jpe?g);base64,/i.test(link)) throw new Error('An embedded photo is required for this PDF.');
            return link.replace(/\s+/g, '');
          },
          warningCallback: warning => { throw new Error('The PDF could not preserve this design: ' + warning); }
        });
        doc.restore();
      }
      doc.end();
    } catch (error) {
      // No partial or empty PDF is returned when rendering a page fails.
      complete.catch(() => {});
      throw error;
    }
    return complete;
  }

  async function fromSvgs(sources, options = {}) {
    if (!Array.isArray(sources) || !sources.length || sources.length > 40) throw new Error('Choose between one and forty SVG pages.');
    const pages = sources.map(source => { const svg = sourceString(source); return { svg, ...svgDimensions(svg) }; });
    return buildPDF(pages, options);
  }

  async function fromSvg(source, options = {}) { return fromSvgs([source], options); }

  async function fromCanvas(canvas, options = {}) {
    if (!canvas || !(canvas.width > 0 && canvas.height > 0) || typeof canvas.toDataURL !== 'function') throw new Error('Prepare a design image before exporting its PDF.');
    let image;
    try { image = canvas.toDataURL('image/png'); }
    catch { throw new Error('The browser could not read this image. Upload the photo again and retry.'); }
    if (!/^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/=\s]+$/i.test(image)) throw new Error('The design image could not be encoded. Try a smaller image.');
    return buildPDF([{ image, width: canvas.width, height: canvas.height }], options);
  }

  return Object.freeze({ fromSvg, fromSvgs, fromCanvas, formats: FORMATS });
});
