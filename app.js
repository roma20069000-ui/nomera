/* Номерная — генератор стартовых номеров. Без серверной обработки данных. */
(() => {
  'use strict';

  const W = 909;
  const H = 600;
  const RATIO = W / H;
  const A4_DPI = 300;
  const A4_W = Math.round(210 / 25.4 * A4_DPI);
  const A4_H = Math.round(297 / 25.4 * A4_DPI);
  const PREVIEW_A4_W = 1240;
  const PREVIEW_A4_H = 1754;
  const STORE_KEY = 'nomernaya-draft-v2';
  const $ = (id) => document.getElementById(id);
  const assets = {};
  const state = {
    mode: 'double',
    single: {number: '3544', surname: 'Белоножкина', name: 'Валерия'},
    doubleTop: {number: '3544', surname: 'Белоножкина', name: 'Валерия'},
    doubleBottom: {number: '4650', surname: 'Пинчук', name: 'Максим'},
    rows: [{number: '', surname: '', name: ''}], selectedRow: 0,
    fontFamily: 'Impact, Anton, "Roboto Condensed", "DejaVu Sans Condensed", sans-serif', fontWeight: 'normal', customFont: false,
    busy: false, cancel: false, cachedPreview: null
  };
  let previewQueued = false;
  let toastTimer = 0;
  let saveTimer = 0;

  function toast(message, error = false) {
    const node = $('toast');
    node.textContent = message;
    node.classList.toggle('error', error);
    node.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => node.classList.remove('show'), 4200);
  }

  function normalize(s) { return String(s ?? '').replace(/\s+/g, ' ').trim(); }
  function displayName(person) { return normalize(`${person.surname || ''} ${person.name || ''}`).toLocaleUpperCase('ru-RU'); }
  function isComplete(row) { return Boolean(normalize(row.number) && (normalize(row.surname) || normalize(row.name))); }
  function cleanPerson(p) { return {number: normalize(p.number), surname: normalize(p.surname), name: normalize(p.name)}; }
  function mirrorEnabled() { return Boolean($('mirrorToggle')?.checked); }
  function doublePersons() { return [cleanPerson(state.doubleTop), cleanPerson(state.doubleBottom)]; }
  function currentBatchPair() {
    const rows = state.rows.map(cleanPerson).filter(isComplete);
    const start = Math.floor(state.selectedRow / 2) * 2;
    const first = rows[start] || rows[0] || {number:'', surname:'', name:''};
    const second = rows[start + 1] || {number:'', surname:'', name:''};
    return [first, second, start];
  }
  function loadAsset(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Не удалось загрузить ' + src));
      img.src = src;
    });
  }

  // В браузере не каждого устройства есть Impact. Определяем доступное
  // семейство и подставляем жирный узкий шрифт, а не тонкий обычный sans-serif.
  function fontIsAvailable(fontName) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const probe = 'WWii1234567890АБВДЯ';
    ctx.font = '100px monospace';
    const base = ctx.measureText(probe).width;
    ctx.font = `100px "${fontName}", monospace`;
    return Math.abs(ctx.measureText(probe).width - base) > 1;
  }
  function chooseBestFont() {
    if (state.customFont) return;
    if (fontIsAvailable('Impact')) {
      state.fontFamily = 'Impact, sans-serif';
      state.fontWeight = 'normal';
    } else if (fontIsAvailable('Anton')) {
      state.fontFamily = 'Anton, sans-serif';
      state.fontWeight = 'normal';
    } else {
      state.fontFamily = '"Roboto Condensed", "DejaVu Sans Condensed", "Arial Narrow", sans-serif';
      state.fontWeight = '900';
    }
  }

  function getMetrics(ctx, value, size) {
    ctx.font = `${state.fontWeight} ${size}px ${state.fontFamily}`;
    ctx.textBaseline = 'alphabetic';
    const m = ctx.measureText(value);
    const left = Number.isFinite(m.actualBoundingBoxLeft) ? m.actualBoundingBoxLeft : 0;
    const right = Number.isFinite(m.actualBoundingBoxRight) ? m.actualBoundingBoxRight : m.width;
    const ascent = m.actualBoundingBoxAscent || size * .72;
    const descent = m.actualBoundingBoxDescent || 0;
    return {left, right, ascent, descent, width: Math.max(1, left + right), height: Math.max(1, ascent + descent)};
  }

  /* Подгоняем не высоту, а ширину надписи: её визуальная высота остаётся
     равной 62 px, как в исходном PSD. У цифр сохраняем высоту 353 px. */
  function drawFittedInk(ctx, value, rect, size, color) {
    if (!value) return;
    ctx.save();
    const m = getMetrics(ctx, value, size);
    const yscale = rect.h / m.height;
    const naturalWidth = m.width * yscale;
    const xscale = yscale * Math.min(1, rect.w / Math.max(1, naturalWidth));
    ctx.fillStyle = color;
    ctx.translate(rect.x + rect.w / 2, rect.y);
    ctx.scale(xscale, yscale);
    ctx.fillText(value, (m.left - m.right) / 2, m.ascent);
    ctx.restore();
  }

  function drawBadge(ctx, person, x, y, width, height) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(width / W, height / H);
    if (assets.background) ctx.drawImage(assets.background, 0, 0, W, H);
    else { ctx.fillStyle = 'white'; ctx.fillRect(0, 0, W, H); }
    const number = normalize(person.number);
    const fullName = displayName(person);
    // Для исходного примера сохраняем пиксели именно Photoshop-слоёв.
    if (number === '3544' && assets.originalNumber && !state.customFont) {
      ctx.drawImage(assets.originalNumber, 46, 20, 827, 353);
    } else {
      drawFittedInk(ctx, number, {x: 46, y: 20, w: 827, h: 353}, 510, '#090854');
    }
    if (fullName === 'БЕЛОНОЖКИНА ВАЛЕРИЯ' && assets.originalName && !state.customFont) {
      ctx.drawImage(assets.originalName, 65, 477, 786, 62);
    } else {
      drawFittedInk(ctx, fullName, {x: 65, y: 477, w: 786, h: 62}, 120, '#ffffff');
    }
    ctx.restore();
  }

  function createBadgeCanvas(person, width, height) {
    const c = document.createElement('canvas');
    c.width = width; c.height = height;
    const ctx = c.getContext('2d', {alpha: false});
    if (!ctx) throw new Error('В браузере недоступен Canvas 2D.');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    drawBadge(ctx, person, 0, 0, width, height);
    return c;
  }

  function createPrintCanvas(person, copies = 2) {
    if (copies === 2) return createA4Canvas(person, person);
    const c = document.createElement('canvas');
    c.width = A4_W; c.height = A4_H;
    const ctx = c.getContext('2d', {alpha:false});
    if (!ctx) throw new Error('В браузере недоступен Canvas 2D.');
    ctx.fillStyle = '#fff'; ctx.fillRect(0,0,A4_W,A4_H);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const badgeWidth = Math.round(A4_W * 186 / 210);
    const badgeHeight = badgeWidth * H / W;
    drawBadge(ctx,person,(A4_W-badgeWidth)/2,(A4_H-badgeHeight)/2,badgeWidth,badgeHeight);
    return c;
  }

  function a4LayoutMode() {
    return $('a4LayoutMode')?.value || 'duplicate';
  }

  function createA4Canvas(topPerson, bottomPerson = topPerson) {
    const c = document.createElement('canvas');
    c.width = A4_W; c.height = A4_H;
    const ctx = c.getContext('2d', {alpha: false});
    if (!ctx) throw new Error('В браузере недоступен Canvas 2D.');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, A4_W, A4_H);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const badgeWidth = Math.round(A4_W * 186 / 210);
    const badgeHeight = badgeWidth * H / W;
    const gap = (A4_H - 2 * badgeHeight) / 3;
    const xx = (A4_W - badgeWidth) / 2;
    drawBadge(ctx, topPerson, xx, gap, badgeWidth, badgeHeight);
    drawBadge(ctx, bottomPerson || topPerson, xx, 2 * gap + badgeHeight, badgeWidth, badgeHeight);
    return c;
  }

  function queuePreview() {
    if (previewQueued) return;
    previewQueued = true;
    requestAnimationFrame(() => { previewQueued = false; renderPreview(); });
  }

  function renderPreview() {
    const c = $('previewCanvas');
    if (!c) return;
    const showSheet = state.mode !== 'single';
    c.width = showSheet ? PREVIEW_A4_W : W;
    c.height = showSheet ? PREVIEW_A4_H : H;
    c.style.aspectRatio = `${c.width} / ${c.height}`;
    const ctx = c.getContext('2d', {alpha: false});
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    const paint = () => {
      if (state.mode === 'single') {
        drawBadge(ctx, cleanPerson(state.single), 0, 0, W, H);
      } else if (state.mode === 'double') {
        const [top, bottom] = doublePersons();
        const sheet = createA4Canvas(top, bottom);
        ctx.drawImage(sheet, 0, 0, c.width, c.height);
      } else {
        const [top, bottom] = currentBatchPair();
        const sheet = createA4Canvas(top, isComplete(bottom) ? bottom : {number:'',surname:'',name:''});
        ctx.drawImage(sheet, 0, 0, c.width, c.height);
      }
    };
    if (mirrorEnabled()) {
      ctx.save();
      ctx.translate(c.width, 0);
      ctx.scale(-1, 1);
      paint();
      ctx.restore();
    } else paint();
    $('previewLabel').textContent = state.mode === 'double' ? 'Два номера' : (state.mode === 'batch' ? 'Список · лист А4' : 'Одиночный');
    $('previewEntryInfo').hidden = state.mode !== 'batch';
    $('previewRowNumber').textContent = state.mode === 'batch' ? String(Math.floor(state.selectedRow / 2) * 2 + 1) : String(state.selectedRow + 1);
    $('prevRow').disabled = state.selectedRow <= 0;
    $('nextRow').disabled = state.selectedRow >= Math.max(0, state.rows.length - 1);
  }

  function modeChange(mode) {
    if (state.busy) return;
    state.mode = mode;
    const isDouble = mode === 'double';
    const isBatch = mode === 'batch';
    const isSingle = mode === 'single';
    $('doublePanel').hidden = !isDouble;
    $('batchPanel').hidden = !isBatch;
    $('singlePanel').hidden = !isSingle;
    $('doubleTab').classList.toggle('active', isDouble);
    $('batchTab').classList.toggle('active', isBatch);
    $('singleTab').classList.toggle('active', isSingle);
    $('doubleTab').setAttribute('aria-selected', String(isDouble));
    $('batchTab').setAttribute('aria-selected', String(isBatch));
    $('singleTab').setAttribute('aria-selected', String(isSingle));
    $('downloadMainText').textContent = isBatch ? 'Скачать ZIP · листы А4' : (isDouble ? 'Скачать PNG · А4' : 'Скачать PNG');
    $('singleSizeControls').hidden = !isSingle;
    $('sheetModeNote').hidden = isSingle;
    updateDimensions();
    queuePreview();
    scheduleSave();
  }

  function updateRowsCount() {
    const valid = state.rows.filter(isComplete).length;
    $('rowsCount').textContent = String(valid);
    $('rowBadge').textContent = String(valid);
    $('batchTotal').textContent = `${valid} ${plural(valid, 'строка', 'строки', 'строк')}`;
  }

  function plural(num, one, few, many) { const n = Math.abs(num) % 100; const d = n % 10; return n > 10 && n < 20 ? many : d > 1 && d < 5 ? few : d === 1 ? one : many; }

  function drawRows() {
    const tbody = $('entriesBody');
    tbody.replaceChildren();
    state.rows.forEach((row, i) => {
      const tr = document.createElement('tr');
      if (state.selectedRow === i) tr.classList.add('selected');
      const no = document.createElement('td'); no.className = 'index'; no.textContent = String(i + 1); tr.appendChild(no);
      for (const key of ['number','surname','name']) {
        const td = document.createElement('td');
        const input = document.createElement('input');
        input.type = 'text'; input.value = row[key] || '';
        input.autocomplete = 'off'; input.spellcheck = false;
        input.setAttribute('aria-label', ({number:'Номер',surname:'Фамилия',name:'Имя'})[key] + ' строки ' + (i + 1));
        if (key === 'number') input.inputMode = 'numeric';
        input.addEventListener('focus', () => selectRow(i, false));
        input.addEventListener('input', () => {
          state.rows[i][key] = input.value;
          updateRowsCount();
          if (state.selectedRow === i) queuePreview();
          scheduleSave();
        });
        td.appendChild(input); tr.appendChild(td);
      }
      const deleteTd = document.createElement('td'); deleteTd.className = 'delete-cell';
      const del = document.createElement('button'); del.type = 'button'; del.className = 'remove-row';
      del.title = 'Удалить строку ' + (i + 1); del.setAttribute('aria-label', del.title);
      del.innerHTML = '<svg class="icon"><use href="#i-trash"/></svg>';
      del.addEventListener('click', () => {
        state.rows.splice(i, 1);
        if (state.rows.length === 0) state.rows = [{number:'',surname:'',name:''}];
        state.selectedRow = Math.max(0, Math.min(state.selectedRow, state.rows.length - 1));
        drawRows(); queuePreview(); scheduleSave();
      });
      deleteTd.appendChild(del); tr.appendChild(deleteTd);
      tr.addEventListener('click', (e) => { if (!e.target.closest('.remove-row')) selectRow(i, false); });
      tbody.appendChild(tr);
    });
    updateRowsCount();
  }

  function selectRow(index, redraw = false) {
    state.selectedRow = Math.max(0, Math.min(index, state.rows.length - 1));
    if (redraw) drawRows();
    else [...$('entriesBody').rows].forEach((row, i) => row.classList.toggle('selected', i === state.selectedRow));
    queuePreview();
  }

  function addRows(rows) {
    const good = rows.map(cleanPerson).filter(p => p.number || p.surname || p.name);
    if (!good.length) { toast('В файле не найдено строк с данными.', true); return; }
    if (state.rows.length === 1 && !Object.values(state.rows[0]).some(Boolean)) state.rows = [];
    state.rows.push(...good);
    state.selectedRow = Math.max(0, state.rows.length - good.length);
    drawRows(); queuePreview(); scheduleSave(); modeChange('batch');
    toast(`Добавлено ${good.length} ${plural(good.length,'участник','участника','участников')}.`);
  }

  function parseCSV(text, forcedDelimiter = '') {
    const sampleLines = text.split(/\r?\n/).slice(0, 8);
    const options = forcedDelimiter ? [forcedDelimiter] : [';', '\t', ','];
    const countDelimited = (s, sep) => {
      let q = false, cnt = 0;
      for (let i=0; i<s.length; i++) {
        if (s[i] === '"') q = s[i+1] === '"' ? q : !q;
        if (s[i] === sep && !q) cnt++;
      }
      return cnt;
    };
    const delimiter = options.map(d => ({d, n: sampleLines.reduce((sum,s)=>sum+countDelimited(s,d),0)})).sort((a,b)=>b.n-a.n)[0];
    if (!delimiter || !delimiter.n) {
      // TXT без разделителей: первый токен номер, затем фамилия и имя.
      return text.split(/\r?\n/).map(x => x.trim()).filter(Boolean).map(line => {
        const parts = line.split(/\s+/); return [parts.shift() || '', parts.shift() || '', parts.join(' ')];
      });
    }
    const out = []; let line = [], token = '', quoted = false;
    for (let i=0; i<text.length; i++) {
      const c = text[i];
      if (c === '"') {
        if (quoted && text[i+1] === '"') { token += '"'; i++; }
        else quoted = !quoted;
      } else if (c === delimiter.d && !quoted) {
        line.push(token); token = '';
      } else if ((c === '\r' || c === '\n') && !quoted) {
        if (c === '\r' && text[i+1] === '\n') i++;
        line.push(token); out.push(line); token = ''; line = [];
      } else token += c;
    }
    if (token !== '' || line.length) { line.push(token); out.push(line); }
    return out.filter(row => row.some(c => normalize(c)));
  }

  function normalizeHeader(s) { return normalize(s).toLowerCase().replace(/[^a-zа-яё0-9№]/g,''); }
  function classifyHeader(text) {
    const k = normalizeHeader(text);
    if (/^(№|n|no|id|номер|номеp|стартовыйномер|номеручастника|number|bib|bibnumber)$/.test(k)) return 'number';
    if (/^(фамилия|фам|surname|lastname|last|фамилияучастника)$/.test(k)) return 'surname';
    if (/^(имя|firstname|first|имяучастника)$/.test(k)) return 'name';
    if (/^(фио|фамилияимя|fullname|полноеимя|участник|спортсмен|participant)$/.test(k)) return 'full';
    return '';
  }
  function splitFullName(value) {
    const words = normalize(value).split(' ').filter(Boolean);
    return {surname: words.shift() || '', name: words.join(' ')};
  }
  function mapImportedRows(input) {
    const nonempty = input.map(row => row.map(v => normalize(v))).filter(row => row.some(Boolean));
    if (!nonempty.length) return [];
    const first = nonempty[0]; const headers = first.map(classifyHeader);
    const hasHeader = headers.some(Boolean);
    const offsets = {};
    if (hasHeader) headers.forEach((h,i) => { if (h && offsets[h] === undefined) offsets[h] = i; });
    const value = (row, key) => offsets[key] === undefined ? '' : (row[offsets[key]] || '');
    const mapped = (hasHeader ? nonempty.slice(1) : nonempty).map(row => {
      if (hasHeader) {
        const full = splitFullName(value(row,'full'));
        return {number: value(row,'number'), surname: value(row,'surname') || full.surname, name: value(row,'name') || full.name};
      }
      if (row.length === 1) {
        const match = row[0].match(/^([^\s]+)\s+([^\s]+)\s*(.*)$/);
        return match ? {number:match[1],surname:match[2],name:match[3]} : {number:row[0],surname:'',name:''};
      }
      if (row.length === 2) { const full = splitFullName(row[1]); return {number: row[0] || '', ...full}; }
      return {number:row[0] || '',surname:row[1] || '',name:row.slice(2).filter(Boolean).join(' ')};
    });
    return mapped.filter(row => row.number || row.surname || row.name);
  }

  function firstLocal(node, tag) {
    return [...node.getElementsByTagName('*')].find(x => x.localName === tag) || null;
  }
  function childrenLocal(node, tag) {
    return [...node.children].filter(x => x.localName === tag);
  }
  function parseXML(xml, path) {
    const parsed = new DOMParser().parseFromString(xml, 'application/xml');
    if (parsed.getElementsByTagName('parsererror').length) throw new Error('Повреждён XML в Excel: ' + path);
    return parsed;
  }
  async function parseXLSX(arrayBuffer) {
    if (typeof JSZip === 'undefined') throw new Error('Не загружена библиотека чтения Excel.');
    const zip = await JSZip.loadAsync(arrayBuffer);
    const readXml = async path => {
      const file = zip.file(path);
      return file ? parseXML(await file.async('string'), path) : null;
    };
    const wb = await readXml('xl/workbook.xml');
    if (!wb) throw new Error('Файл Excel не содержит книги xl/workbook.xml.');
    const ss = await readXml('xl/sharedStrings.xml');
    const shared = [];
    if (ss) {
      for (const si of [...ss.getElementsByTagName('*')].filter(n => n.localName === 'si')) {
        shared.push([...si.getElementsByTagName('*')].filter(n => n.localName === 't').map(n => n.textContent).join(''));
      }
    }
    const relDoc = await readXml('xl/_rels/workbook.xml.rels');
    const rels = new Map();
    if (relDoc) {
      for (const rel of [...relDoc.getElementsByTagName('*')].filter(n => n.localName === 'Relationship')) {
        const dest = rel.getAttribute('Target') || '';
        if (dest) {
          const normalized = dest.startsWith('/') ? dest.slice(1) : (dest.startsWith('xl/') ? dest : 'xl/' + dest);
          rels.set(rel.getAttribute('Id'), normalized.replace(/\/\.\//g,'/'));
        }
      }
    }
    const sheets = [...wb.getElementsByTagName('*')].filter(n => n.localName === 'sheet');
    const paths = sheets.map((sheet, i) => rels.get(sheet.getAttribute('r:id') || sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')) || `xl/worksheets/sheet${i+1}.xml`);
    if (!paths.length) paths.push('xl/worksheets/sheet1.xml');
    const colIdx = str => [...str].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0)-1;
    for (const path of paths) {
      const doc = await readXml(path);
      if (!doc) continue;
      const all = [];
      for (const row of [...doc.getElementsByTagName('*')].filter(n => n.localName === 'row')) {
        const cols = []; let nextCol = 0;
        for (const cell of childrenLocal(row,'c')) {
          const ref = cell.getAttribute('r') || '';
          const letters = ref.match(/^[A-Z]+/i);
          const idx = letters ? colIdx(letters[0].toUpperCase()) : nextCol;
          nextCol = idx + 1;
          let text = '';
          const typ = cell.getAttribute('t');
          if (typ === 'inlineStr') {
            text = [...cell.getElementsByTagName('*')].filter(n => n.localName === 't').map(n => n.textContent).join('');
          } else {
            const v = firstLocal(cell, 'v'); text = v ? v.textContent : '';
            if (typ === 's') text = shared[Number(text)] ?? '';
          }
          if (idx >= 0 && idx < 100) cols[idx] = text;
        }
        if (cols.some(x => normalize(x))) all.push(cols);
      }
      if (all.length) return all;
    }
    return [];
  }

  async function importFile(file) {
    if (!file) return;
    const name = file.name.toLowerCase();
    if (!/\.(xlsx|csv|tsv|txt)$/.test(name)) { toast('Поддерживаются только файлы .xlsx, .csv, .tsv и .txt.', true); return; }
    if (file.size > 20 * 1024 * 1024) { toast('Файл больше 20 МБ. Разделите его на несколько списков.', true); return; }
    try {
      const buf = await file.arrayBuffer();
      let table;
      if (name.endsWith('.xlsx')) table = await parseXLSX(buf);
      else {
        let txt;
        try { txt = new TextDecoder('utf-8', {fatal:true}).decode(buf); }
        catch { txt = new TextDecoder('windows-1251').decode(buf); }
        table = parseCSV(txt.replace(/^\uFEFF/, ''), name.endsWith('.tsv') ? '\t' : '');
      }
      addRows(mapImportedRows(table));
    } catch (e) { console.error(e); toast('Не удалось прочитать файл: ' + e.message, true); }
    finally { $('fileInput').value = ''; }
  }

  function sizeSettings() {
    const p = $('sizePreset').value;
    const dpi = Number($('dpiSelect').value) || 300;
    let width, height, imageDpi;
    if (p === 'original') { width = W; height = H; imageDpi = dpi; }
    else if (p === 'double') { width = 2*W; height = 2*H; imageDpi = dpi; }
    else if (p === 'print100' || p === 'print150') {
      width = Math.round((p === 'print100' ? 100 : 150) / 25.4 * dpi);
      height = Math.round(width / RATIO);
      imageDpi = dpi;
    } else {
      const a = Number($('customWidth').value);
      const b = Number($('customHeight').value);
      if (!Number.isFinite(a) || !Number.isFinite(b) || a <= 0 || b <= 0) throw new Error('Укажите положительные ширину и высоту.');
      if ($('customUnit').value === 'mm') {
        width = Math.round(a / 25.4 * dpi);
        height = Math.round(b / 25.4 * dpi);
      } else { width = Math.round(a); height = Math.round(b); }
      imageDpi = dpi;
    }
    if (width < 1 || height < 1 || width > 15000 || height > 15000 || width * height > 60_000_000) throw new Error('Слишком большой PNG. Допустимо не более 60 млн пикселей и 15 000 px на сторону.');
    return {width,height,dpi:imageDpi};
  }

  function updateDimensions() {
    const isSingle = state.mode === 'single';
    const custom = $('sizePreset').value === 'custom';
    $('customControls').hidden = !isSingle || !custom;
    if (!isSingle) {
      $('outputDimension').textContent = `${A4_W.toLocaleString('ru-RU')} × ${A4_H.toLocaleString('ru-RU')} px`;
      $('outputDimension').title = 'Лист А4, 300 DPI';
      $('outputDimension').style.color = '';
      scheduleSave();
      return;
    }
    try {
      const {width,height,dpi} = sizeSettings();
      $('outputDimension').textContent = `${width.toLocaleString('ru-RU')} × ${height.toLocaleString('ru-RU')} px`;
      $('outputDimension').title = `Физическое разрешение PNG: ${dpi} DPI`;
      $('outputDimension').style.color = '';
    } catch (e) {
      $('outputDimension').textContent = 'Проверьте размер';
      $('outputDimension').title = e.message;
      $('outputDimension').style.color = '#ce485a';
    }
    scheduleSave();
  }

  function changeCustomDimension(changed) {
    if (!$('lockRatio').checked) { updateDimensions(); return; }
    const multiplier = changed === 'customWidth' ? 1/RATIO : RATIO;
    const other = changed === 'customWidth' ? $('customHeight') : $('customWidth');
    const val = Number($(changed).value);
    if (val > 0) other.value = $('customUnit').value === 'mm' ? String(Math.round(val * multiplier * 100) / 100) : String(Math.round(val * multiplier));
    updateDimensions();
  }

  function changeUnits() {
    const previous = $('customUnit').dataset.previous || 'mm';
    const next = $('customUnit').value;
    if (previous !== next) {
      const dpi = Number($('dpiSelect').value) || 300;
      const factor = next === 'px' ? dpi / 25.4 : 25.4 / dpi;
      for (const id of ['customWidth','customHeight']) {
        const val = Number($(id).value);
        if (val > 0) $(id).value = String(next === 'px' ? Math.round(val * factor) : Math.round(val * factor * 100) / 100);
      }
    }
    $('customUnit').dataset.previous = next;
    updateDimensions();
  }

  // Вставляем pHYs с фактическим DPI. Canvas обычно сохраняет PNG как 96 DPI,
  // поэтому одной лишь ширины в пикселях для точного размера печати недостаточно.
  const crcTable = (() => {
    const table = new Uint32Array(256);
    for (let n=0; n<256; n++) {
      let c = n;
      for (let k=0; k<8; k++) c = c & 1 ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      table[n] = c >>> 0;
    }
    return table;
  })();
  function crc32(arr) {
    let crc = 0xffffffff;
    for (const byte of arr) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  }
  function pngWithDpi(data, dpi) {
    const original = new Uint8Array(data);
    const view = new DataView(original.buffer, original.byteOffset, original.byteLength);
    if (original.length < 33 || String.fromCharCode(...original.slice(1,4)) !== 'PNG') throw new Error('Ошибка сохранения PNG.');
    const ppm = Math.round(dpi / .0254);
    const chunk = new Uint8Array(21);
    const dv = new DataView(chunk.buffer);
    dv.setUint32(0,9); chunk.set([112,72,89,115],4); // pHYs
    dv.setUint32(8,ppm); dv.setUint32(12,ppm); chunk[16] = 1;
    dv.setUint32(17,crc32(chunk.subarray(4,17)));
    const pieces = [original.subarray(0,8)];
    let at = 8; let inserted = false;
    while (at + 12 <= original.length) {
      const len = view.getUint32(at);
      const end = at + 12 + len;
      if (end > original.length) throw new Error('Неверная структура PNG.');
      const type = String.fromCharCode(...original.subarray(at+4,at+8));
      if (type !== 'pHYs') pieces.push(original.subarray(at,end));
      if (type === 'IHDR') { pieces.push(chunk); inserted = true; }
      at = end;
      if (type === 'IEND') break;
    }
    if (!inserted) throw new Error('Нет обязательного блока IHDR в PNG.');
    return new Blob(pieces, {type:'image/png'});
  }
  async function canvasToPng(canvas, dpi) {
    const blob = await new Promise((resolve,reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('Не удалось создать PNG.')), 'image/png'));
    return pngWithDpi(await blob.arrayBuffer(), dpi);
  }
  function safePart(value) {
    return normalize(value)
      .replace(/[\/:*?"<>|\u0000-\u001f]/g,'_').replace(/\s+/g,'_').replace(/_+/g,'_').replace(/[. ]+$/g,'').slice(0,70) || 'номер';
  }
  function filename(person, suffix = '') {
    const str = `${normalize(person.number) || 'без-номера'}_${normalize(person.surname)}_${normalize(person.name)}`;
    return `${safePart(str)}${suffix}.png`;
  }
  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    a.style.display = 'none'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  function applyMirrorIfNeeded(sourceCanvas) {
    if (!mirrorEnabled()) return sourceCanvas;
    const c = document.createElement('canvas');
    c.width = sourceCanvas.width;
    c.height = sourceCanvas.height;
    const ctx = c.getContext('2d', {alpha:false});
    if (!ctx) throw new Error('В браузере недоступен Canvas 2D.');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0,0,c.width,c.height);
    ctx.translate(c.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(sourceCanvas, 0, 0);
    return c;
  }
  function remindMirrorIfNeeded(savedWhat = 'Файл сохранён') {
    if (!mirrorEnabled()) toast(`${savedWhat}. Внимание: сохранено без зеркалирования.`, true);
    else toast(savedWhat + '.');
  }

  function setBusy(busy) {
    state.busy = busy;
    $('downloadMain').disabled = busy;
    $('progressWrap').hidden = !busy;
    $('progressFill').style.width = '0%';
    $('progressLabel').textContent = 'Создание PNG…';
    $('progressDetail').textContent = '';
  }
  function progress(fraction, title, detail) {
    $('progressFill').style.width = Math.max(0,Math.min(100,fraction*100)).toFixed(1) + '%';
    if (title) $('progressLabel').textContent = title;
    if (detail) $('progressDetail').textContent = detail;
  }

  async function exportSingle() {
    const person = cleanPerson(state.single);
    if (!isComplete(person)) { toast('Заполните стартовый номер и фамилию или имя.', true); return; }
    try {
      setBusy(true);
      await document.fonts.ready;
      const dim = sizeSettings();
      progress(.25, 'Создание PNG…', `${dim.width} × ${dim.height} px`);
      const canvas = applyMirrorIfNeeded(createBadgeCanvas(person, dim.width, dim.height));
      const blob = await canvasToPng(canvas, dim.dpi);
      downloadBlob(blob, filename(person));
      progress(1, 'Готово', 'PNG сохранён');
      remindMirrorIfNeeded('PNG сохранён');
    } catch (e) { console.error(e); toast(e.message, true); }
    finally { setBusy(false); }
  }

  async function exportDouble() {
    const [top, bottom] = doublePersons();
    if (!isComplete(top) || !isComplete(bottom)) { toast('Заполните данные для двух участников.', true); return; }
    try {
      setBusy(true);
      await document.fonts.ready;
      progress(.25, 'Создание PNG…', 'Лист А4 · 300 DPI');
      const canvas = applyMirrorIfNeeded(createA4Canvas(top, bottom));
      const blob = await canvasToPng(canvas, A4_DPI);
      downloadBlob(blob, `A4_${safePart(top.number)}-${safePart(bottom.number)}.png`);
      progress(1, 'Готово', 'PNG сохранён');
      remindMirrorIfNeeded('PNG листа А4 сохранён');
    } catch (e) { console.error(e); toast(e.message, true); }
    finally { setBusy(false); }
  }

  async function exportBatch() {
    if (typeof JSZip === 'undefined') { toast('Не загружена встроенная библиотека ZIP.',true); return; }
    const rows = state.rows.map(cleanPerson).filter(isComplete);
    if (!rows.length) { toast('Заполните таблицу: нужны номер и фамилия или имя.',true); return; }
    try {
      state.cancel = false; setBusy(true);
      await document.fonts.ready;
      const zip = new JSZip();
      const totalSheets = Math.ceil(rows.length / 2);
      for (let i=0; i<totalSheets; i++) {
        if (state.cancel) { toast('Создание архива отменено.'); return; }
        const top = rows[i * 2];
        const bottom = rows[i * 2 + 1];
        const canvas = applyMirrorIfNeeded(createA4Canvas(top, bottom || {number:'',surname:'',name:''}));
        const blob = await canvasToPng(canvas, A4_DPI);
        const topMark = safePart(normalize(top.number) || String(i * 2 + 1));
        const bottomMark = bottom ? safePart(normalize(bottom.number) || String(i * 2 + 2)) : 'single';
        zip.file(`A4_${String(i + 1).padStart(3,'0')}_${topMark}-${bottomMark}.png`, blob, {binary:true});
        const done = i + 1;
        progress(done/totalSheets*.88,'Создание PNG…',`${done} из ${totalSheets} листов А4`);
        if (i%2 === 0) await new Promise(resolve => setTimeout(resolve,0));
      }
      if (state.cancel) { toast('Создание архива отменено.'); return; }
      const zipBlob = await zip.generateAsync({type:'blob',compression:'STORE',streamFiles:true}, metadata => {
        progress(.88+metadata.percent*.0012,'Упаковка ZIP…',`${totalSheets} ${plural(totalSheets,'лист','листа','листов')}`);
      });
      if (state.cancel) { toast('Создание архива отменено.'); return; }
      downloadBlob(zipBlob, `НОМЕРА_А4_ПО_2_НА_ЛИСТЕ_${totalSheets}.zip`);
      remindMirrorIfNeeded(`Скачан ZIP: ${totalSheets} ${plural(totalSheets,'лист','листа','листов')} А4`);
    } catch (e) { console.error(e); toast('Ошибка создания архива: '+e.message,true); }
    finally { state.cancel = false; setBusy(false); }
  }

  async function exportCurrent() {
    if (state.mode === 'single') return exportSingle();
    if (state.mode === 'double') return exportDouble();
    return exportBatch();
  }

  function scheduleSave() {
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      try {
        localStorage.setItem(STORE_KEY, JSON.stringify({
          single:state.single,
          doubleTop:state.doubleTop,
          doubleBottom:state.doubleBottom,
          rows:state.rows.slice(0,3000),
          selectedRow:state.selectedRow,
          sizePreset:$('sizePreset').value,
          customWidth:$('customWidth').value,
          customHeight:$('customHeight').value,
          customUnit:$('customUnit').value,
          lockRatio:$('lockRatio').checked,
          dpi:$('dpiSelect').value,
          mirror:mirrorEnabled()
        }));
      } catch (_) { }
    }, 350);
  }
  function restoreDraft() {
    try {
      const draft = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      if (!draft || typeof draft !== 'object') return;
      if (draft.single && typeof draft.single === 'object') {
        Object.assign(state.single, cleanPerson(draft.single));
        $('singleNumber').value = state.single.number;
        $('singleSurname').value = state.single.surname;
        $('singleName').value = state.single.name;
      }
      if (draft.doubleTop && typeof draft.doubleTop === 'object') {
        Object.assign(state.doubleTop, cleanPerson(draft.doubleTop));
        $('double1Number').value = state.doubleTop.number;
        $('double1Surname').value = state.doubleTop.surname;
        $('double1Name').value = state.doubleTop.name;
      }
      if (draft.doubleBottom && typeof draft.doubleBottom === 'object') {
        Object.assign(state.doubleBottom, cleanPerson(draft.doubleBottom));
        $('double2Number').value = state.doubleBottom.number;
        $('double2Surname').value = state.doubleBottom.surname;
        $('double2Name').value = state.doubleBottom.name;
      }
      if (Array.isArray(draft.rows) && draft.rows.length) state.rows = draft.rows.slice(0,3000).map(cleanPerson);
      state.selectedRow = Math.max(0, Math.min(Number(draft.selectedRow) || 0,state.rows.length-1));
      if (['original','double','print100','print150','custom'].includes(draft.sizePreset)) $('sizePreset').value = draft.sizePreset;
      for (const id of ['customWidth','customHeight']) if (draft[id] !== undefined) $(id).value = draft[id];
      if (['mm','px'].includes(draft.customUnit)) $('customUnit').value = draft.customUnit;
      if (draft.lockRatio !== undefined) $('lockRatio').checked = Boolean(draft.lockRatio);
      if (['150','240','300','600'].includes(draft.dpi)) $('dpiSelect').value = draft.dpi;
      if (draft.mirror !== undefined) $('mirrorToggle').checked = Boolean(draft.mirror);
    } catch (_) { }
  }

  function wireEvents() {
    for (const [id,key] of [['singleNumber','number'],['singleSurname','surname'],['singleName','name']]) {
      $(id).addEventListener('input', e => { state.single[key] = e.target.value; queuePreview(); scheduleSave(); });
    }
    for (const [id,target,key] of [['double1Number','doubleTop','number'],['double1Surname','doubleTop','surname'],['double1Name','doubleTop','name'],['double2Number','doubleBottom','number'],['double2Surname','doubleBottom','surname'],['double2Name','doubleBottom','name']]) {
      $(id).addEventListener('input', e => { state[target][key] = e.target.value; queuePreview(); scheduleSave(); });
    }
    $('doubleTab').addEventListener('click', () => modeChange('double'));
    $('singleTab').addEventListener('click', () => modeChange('single'));
    $('batchTab').addEventListener('click', () => modeChange('batch'));
    $('fileInput').addEventListener('change', e => importFile(e.target.files[0]));
    const drop = $('fileDrop');
    for (const ev of ['dragenter','dragover']) drop.addEventListener(ev,e => {e.preventDefault();drop.classList.add('drag-over');});
    for (const ev of ['dragleave','drop']) drop.addEventListener(ev,e => {e.preventDefault();drop.classList.remove('drag-over');});
    drop.addEventListener('drop',e => { if(e.dataTransfer?.files?.length) importFile(e.dataTransfer.files[0]); });
    $('pasteToggle').addEventListener('click',()=> { $('pastePanel').hidden = !$('pastePanel').hidden; if (!$('pastePanel').hidden) $('pasteText').focus(); });
    $('pasteCancel').addEventListener('click',()=> $('pastePanel').hidden = true);
    $('pasteApply').addEventListener('click',()=> {
      const raw = $('pasteText').value.trim();
      if (!raw) { toast('Вставьте хотя бы одну строку.',true); return; }
      addRows(mapImportedRows(parseCSV(raw)));
      $('pasteText').value = ''; $('pastePanel').hidden = true;
    });
    $('addRow').addEventListener('click',()=> {state.rows.push({number:'',surname:'',name:''});state.selectedRow=state.rows.length-1;drawRows();queuePreview();scheduleSave();const inputs=$('entriesBody').lastElementChild?.querySelectorAll('input');inputs?.[0]?.focus();});
    $('clearRows').addEventListener('click',()=> {state.rows=[{number:'',surname:'',name:''}];state.selectedRow=0;drawRows();queuePreview();scheduleSave();toast('Таблица очищена.');});
    $('prevRow').addEventListener('click',()=> selectRow(state.selectedRow-1,true));
    $('nextRow').addEventListener('click',()=> selectRow(state.selectedRow+1,true));
    $('sizePreset').addEventListener('change',updateDimensions);
    $('dpiSelect').addEventListener('change',updateDimensions);
    $('customWidth').addEventListener('input',()=>changeCustomDimension('customWidth'));
    $('customHeight').addEventListener('input',()=>changeCustomDimension('customHeight'));
    $('customUnit').addEventListener('change',changeUnits);
    $('lockRatio').addEventListener('change',updateDimensions);
    $('mirrorToggle').addEventListener('change',()=>{queuePreview();scheduleSave();});
    $('downloadMain').addEventListener('click',exportCurrent);
    $('cancelBatch').addEventListener('click',()=>{state.cancel = true;$('progressLabel').textContent='Отмена…';});
    $('showHelp').addEventListener('click',()=> $('helpDialog').showModal());
    $('closeHelp').addEventListener('click',()=> $('helpDialog').close());
    $('dialogGotIt').addEventListener('click',()=> $('helpDialog').close());
    $('helpDialog').addEventListener('click',e=> {if(e.target === $('helpDialog')) $('helpDialog').close();});
    $('fontToggle').addEventListener('click',()=> $('fontInput').click());
    $('fontInput').addEventListener('change',async e=> {
      const file = e.target.files[0]; if(!file) return;
      if (!/\.(ttf|otf|woff|woff2)$/i.test(file.name)) {toast('Выберите файл шрифта .ttf, .otf или .woff.',true);return;}
      try {
        const face = new FontFace('ImportedImpact', await file.arrayBuffer());
        await face.load(); document.fonts.add(face);
        state.fontFamily = 'ImportedImpact, Impact, Anton, sans-serif';state.fontWeight='normal';state.customFont=true;
        $('fontToggle').textContent = `Шрифт подключён: ${file.name}`;
        queuePreview();toast('Шрифт подключён для этой вкладки.');
      } catch(e) {console.error(e);toast('Не удалось загрузить шрифт: '+e.message,true);}
    });
  }

  async function init() {
    restoreDraft();
    wireEvents();
    $('customUnit').dataset.previous = $('customUnit').value;
    drawRows();updateDimensions();modeChange('double');
    try {
      [assets.background,assets.originalNumber,assets.originalName] = await Promise.all([
        loadAsset('assets/template-background.png'),loadAsset('assets/number-3544.png'),loadAsset('assets/name-original.png')
      ]);
      await document.fonts.ready;
      chooseBestFont();
      $('templateState').textContent = 'Исходный PSD · готово';
      queuePreview();
    } catch (e) { console.error(e);$('templateState').textContent='Ошибка шаблона';toast('Не загружен графический шаблон. Проверьте папку assets.',true); }
  }

  window.addEventListener('DOMContentLoaded',init);
})();
