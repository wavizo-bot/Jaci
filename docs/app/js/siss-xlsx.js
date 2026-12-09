'use strict';

/* Leitura de .xlsx sem biblioteca externa.
   O Power BI exporta .xlsx; em vez de pedir conversão manual, o Jaci abre o
   próprio formato: .xlsx é um ZIP com XML dentro. O ZIP é lido à mão e o
   DEFLATE usa DecompressionStream('deflate-raw'), que já existe no WebView2
   e nos navegadores atuais. */

async function sissInflateRaw(bytes) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Esta versão do navegador não abre .xlsx. Salve como CSV ou TSV.');
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function sissZipEntries(buffer) {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= 0 && i > bytes.length - 66000; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('O arquivo .xlsx não parece um ZIP válido.');
  const total = view.getUint16(eocd + 10, true);
  let offset = view.getUint32(eocd + 16, true);
  const entries = [];
  for (let n = 0; n < total; n += 1) {
    if (view.getUint32(offset, true) !== 0x02014b50) break;
    const method = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    const name = new TextDecoder('utf-8').decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtraLength = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    entries.push({ name, method, data: bytes.subarray(dataStart, dataStart + compressedSize) });
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

async function sissZipEntryBytes(buffer, predicate, entries) {
  const lista = entries || sissZipEntries(buffer);
  const entry = lista.find(predicate);
  if (!entry) return null;
  return entry.method === 0 ? entry.data : await sissInflateRaw(entry.data);
}

async function sissZipText(buffer, name, entries) {
  const dados = await sissZipEntryBytes(buffer, item => item.name === name, entries);
  return dados ? new TextDecoder('utf-8').decode(dados) : '';
}

function sissXml(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) return null;
  return doc;
}

/* As planilhas do Power BI usam prefixo de namespace (x:row, x:c, x:t).
   getElementsByTagNameNS('*', nome) acha pelo nome local, com ou sem prefixo. */
function sissTags(elemento, nome) {
  return [...elemento.getElementsByTagNameNS('*', nome)];
}

function sissXlsxColumn(ref) {
  const letters = String(ref || '').replace(/[^A-Z]/gi, '').toUpperCase();
  let value = 0;
  for (const char of letters) value = value * 26 + (char.charCodeAt(0) - 64);
  return Math.max(0, value - 1);
}

function sissExcelDate(serial) {
  const days = Number(serial);
  if (!Number.isFinite(days) || days < 20000 || days > 80000) return String(serial);
  const date = new Date(Math.round((days - 25569) * 86400000));
  if (Number.isNaN(date.getTime())) return String(serial);
  const dd = String(date.getUTCDate()).padStart(2, '0');
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${date.getUTCFullYear()}`;
}

/* Formatos internos do Excel que já são data. Os personalizados entram pela
   presença de d/m/y no formatCode. */
const SISS_DATE_FORMATS = new Set([14, 15, 16, 17, 22, 27, 30, 36, 45, 46, 47, 50, 57]);

async function sissXlsxRows(buffer) {
  const entries = sissZipEntries(buffer);

  const sharedText = await sissZipText(buffer, 'xl/sharedStrings.xml', entries);
  const sharedDoc = sharedText ? sissXml(sharedText) : null;
  const shared = sharedDoc
    ? sissTags(sharedDoc, 'si').map(item => sissTags(item, 't').map(t => t.textContent || '').join(''))
    : [];

  const stylesText = await sissZipText(buffer, 'xl/styles.xml', entries);
  const stylesDoc = stylesText ? sissXml(stylesText) : null;
  const dateStyles = new Set();
  if (stylesDoc) {
    const custom = new Set();
    sissTags(stylesDoc, 'numFmt').forEach(item => {
      const id = Number(item.getAttribute('numFmtId'));
      const code = String(item.getAttribute('formatCode') || '');
      if (/[dmy]/i.test(code)) custom.add(id);
    });
    const xfs = sissTags(stylesDoc, 'cellXfs')[0];
    if (xfs) {
      sissTags(xfs, 'xf').forEach((item, index) => {
        const id = Number(item.getAttribute('numFmtId') || 0);
        if (SISS_DATE_FORMATS.has(id) || custom.has(id)) dateStyles.add(index);
      });
    }
  }

  let sheetXml = await sissZipText(buffer, 'xl/worksheets/sheet1.xml', entries);
  if (!sheetXml) {
    const sheet = await sissZipEntryBytes(buffer, item => /^xl\/worksheets\/sheet1?\.xml$/.test(item.name), entries)
      || await sissZipEntryBytes(buffer, item => /^xl\/worksheets\/.*\.xml$/.test(item.name), entries);
    if (!sheet) throw new Error('O .xlsx não tem planilha.');
    sheetXml = new TextDecoder('utf-8').decode(sheet);
  }
  const sheet = sissXml(sheetXml);
  if (!sheet) throw new Error('A planilha do .xlsx não pôde ser lida.');

  const rows = [];
  sissTags(sheet, 'row').forEach(row => {
    const cells = [];
    let posicao = 0;
    sissTags(row, 'c').forEach(cell => {
      const referencia = cell.getAttribute('r');
      const index = referencia ? sissXlsxColumn(referencia) : posicao;
      posicao = index + 1;
      const type = cell.getAttribute('t') || '';
      const style = Number(cell.getAttribute('s') || -1);
      let value = '';
      if (type === 'inlineStr') {
        value = sissTags(cell, 't').map(t => t.textContent || '').join('');
      } else {
        const raw = sissTags(cell, 'v')[0];
        const text = raw ? String(raw.textContent || '').trim() : '';
        if (type === 's') value = shared[Number(text)] || '';
        else if (type === 'b') value = text === '1' ? 'Sim' : 'Não';
        else if (style >= 0 && dateStyles.has(style) && text) value = sissExcelDate(text);
        else value = text;
      }
      while (cells.length < index) cells.push('');
      cells[index] = value;
    });
    if (cells.some(value => value !== '')) rows.push(cells);
  });
  return rows;
}

async function sissReadXlsx(buffer, name, mtime) {
  const rows = await sissXlsxRows(buffer);
  if (!rows.length) return null;
  return { file: name, mtime: mtime || 0, head: rows[0], rows: rows.slice(1) };
}
