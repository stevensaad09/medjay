// Text extraction for uploaded CVs (PDF, DOCX, TXT).
// Not a route: exports no onRequest handlers.
//
// Dependency-free, like the rest of this repo, and Worker-compatible:
// ZIP reading is done by hand from the central directory, and deflate
// streams are inflated with the standard DecompressionStream API.
//
// PRIVACY: everything happens in memory. The file bytes and the
// extracted text are never written to D1, KV, disk or logs — the
// caller scores the text and lets it go out of scope.
//
// Throws an Error with a `code` property:
//   'type'      — extension is not .pdf / .docx / .txt
//   'unreadable'— the file could not be parsed, or holds too little
//                 extractable text (scanned / image-only files)

export const MAX_CV_BYTES = 5 * 1024 * 1024;
const MIN_TEXT_CHARS = 100;
// What the scorer sees; longer CVs are cut so one request stays cheap.
export const MAX_CV_TEXT_CHARS = 40000;

export function cvFileKind(fileName) {
  const name = String(fileName || '').toLowerCase();
  if (name.endsWith('.pdf')) return 'pdf';
  if (name.endsWith('.docx')) return 'docx';
  if (name.endsWith('.txt')) return 'txt';
  return null;
}

export async function extractCvText(fileName, arrayBuffer) {
  const kind = cvFileKind(fileName);
  if (!kind) {
    const err = new Error('Unsupported file type');
    err.code = 'type';
    throw err;
  }
  const bytes = new Uint8Array(arrayBuffer);
  let text = '';
  try {
    if (kind === 'txt') text = new TextDecoder('utf-8').decode(bytes);
    else if (kind === 'docx') text = await docxText(bytes);
    else text = await pdfText(bytes);
  } catch (err) {
    if (err && err.code) throw err;
    const wrapped = new Error('Could not read file');
    wrapped.code = 'unreadable';
    throw wrapped;
  }
  text = normalize(text);
  if (text.length < MIN_TEXT_CHARS) {
    const err = new Error('Too little extractable text');
    err.code = 'unreadable';
    throw err;
  }
  return text.slice(0, MAX_CV_TEXT_CHARS);
}

function normalize(text) {
  return String(text)
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// ---------------------------------------------------------------- TXT is
// plain decoding (above). DOCX and PDF follow.

// ---------------------------------------------------------------- DOCX
// A .docx is a ZIP; the words live in word/document.xml.

async function docxText(bytes) {
  const xmlBytes = await zipEntry(bytes, 'word/document.xml');
  if (!xmlBytes) {
    const err = new Error('word/document.xml not found');
    err.code = 'unreadable';
    throw err;
  }
  const xml = new TextDecoder('utf-8').decode(xmlBytes);
  return xml
    .replace(/<w:tab\b[^>]*\/>/g, '\t')
    .replace(/<w:br\b[^>]*\/>/g, '\n')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, '&');
}

// Minimal ZIP reader: central directory -> local header -> inflate.
// Returns the entry bytes, or null when the entry is absent.
async function zipEntry(bytes, wanted) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // End Of Central Directory record: scan backwards for its signature.
  let eocd = -1;
  const min = Math.max(0, bytes.length - 22 - 65536);
  for (let i = bytes.length - 22; i >= min; i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) return null;
  const count = view.getUint16(eocd + 10, true);
  let p = view.getUint32(eocd + 16, true);
  for (let n = 0; n < count; n++) {
    if (view.getUint32(p, true) !== 0x02014b50) return null;
    const method = view.getUint16(p + 10, true);
    const size = view.getUint32(p + 20, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const localOffset = view.getUint32(p + 42, true);
    const name = new TextDecoder('utf-8').decode(bytes.subarray(p + 46, p + 46 + nameLen));
    if (name === wanted) {
      const lhNameLen = view.getUint16(localOffset + 26, true);
      const lhExtraLen = view.getUint16(localOffset + 28, true);
      const start = localOffset + 30 + lhNameLen + lhExtraLen;
      const data = bytes.subarray(start, start + size);
      if (method === 0) return data;
      if (method === 8) return inflate(data, 'deflate-raw');
      return null;
    }
    p += 46 + nameLen + extraLen + commentLen;
  }
  return null;
}

async function inflate(bytes, format) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream(format));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// ---------------------------------------------------------------- PDF
// Best-effort text extraction with no library: inflate the page content
// streams, then collect the strings shown by the Tj / TJ / ' text
// operators. Image-only (scanned) PDFs contain no such strings, so they
// yield almost nothing and the caller rejects them as unreadable — by
// design for v1 (see the plan).
//
// CPU MATTERS: this runs in a Worker with a hard CPU budget, and a real
// CV PDF is mostly NOT content streams — embedded font programs alone
// were ~80% of one real 250 KB CV (196 KB compressed, ~460 KB inflated).
// Inflating them and scanning the binary for text operators cost ~400 ms
// of pure CPU in Node and got the production request killed mid-flight
// (platform 502, 4 Dec 2026). So streams are classified by their
// dictionary first and only plausible content streams are touched:
// font programs (/Length1), image XObjects, metadata and xref/object
// streams are skipped without inflating, non-Flate filters are never
// decoded, and scanning stops once enough text is collected.

async function pdfText(bytes) {
  const raw = latin1(bytes);
  const chunks = [];
  let collected = 0;
  let from = 0;
  for (;;) {
    const s = raw.indexOf('stream', from);
    if (s < 0) break;
    // 'stream' must not be the tail of 'endstream'.
    if (s >= 3 && raw.slice(s - 3, s) === 'end') { from = s + 6; continue; }
    let start = s + 6;
    if (raw[start] === '\r' && raw[start + 1] === '\n') start += 2;
    else if (raw[start] === '\n' || raw[start] === '\r') start += 1;
    const end = raw.indexOf('endstream', start);
    if (end < 0) break;
    from = end + 9;
    // The scorer never sees more than MAX_CV_TEXT_CHARS; stop early.
    if (collected >= MAX_CV_TEXT_CHARS) break;
    const dict = streamDict(raw, s);
    if (!streamMayHoldText(dict)) continue;
    let data = bytes.subarray(start, end);
    // Drop a trailing newline that belongs to the container, not the stream.
    if (data.length && data[data.length - 1] === 0x0a) data = data.subarray(0, data.length - 1);
    if (data.length && data[data.length - 1] === 0x0d) data = data.subarray(0, data.length - 1);
    let content = null;
    if (dict && /\/Filter\b/.test(dict)) {
      // streamMayHoldText has already rejected every non-Flate filter.
      try {
        content = latin1(await inflate(data, 'deflate'));
      } catch (err) {
        continue; // compressed data that will not inflate holds no readable text
      }
    } else if (dict) {
      content = latin1(data); // uncompressed stream: read it as-is
    } else {
      // Dictionary not found: fall back to the original behaviour —
      // try to inflate, and read the bytes as-is when that fails.
      try {
        content = latin1(await inflate(data, 'deflate'));
      } catch (err) {
        content = latin1(data);
      }
    }
    if (!looksLikeContentStream(content)) continue;
    const text = textFromContentStream(content);
    if (text) {
      chunks.push(text);
      collected += text.length;
    }
  }
  return chunks.join('\n');
}

// The dictionary immediately before a stream keyword ('' when it cannot
// be located nearby). Heuristic, like the rest of this parser: it only
// drives skip decisions, so a miss costs CPU, never correctness of the
// streams that are read.
function streamDict(raw, s) {
  const open = raw.lastIndexOf('<<', s);
  if (open < 0 || s - open > 2048) return '';
  return raw.slice(open, s);
}

// False for streams that cannot carry shown text: embedded font
// programs (/Length1 is theirs alone), image XObjects, XML metadata,
// cross-reference and object streams, and any stream filtered with
// something other than FlateDecode (JPEG/JBIG2/etc. are binary).
function streamMayHoldText(dict) {
  if (!dict) return true;
  if (/\/Length1\b/.test(dict)) return false;
  if (/\/Subtype\s*\/Image\b/.test(dict)) return false;
  if (/\/Subtype\s*\/XML\b/.test(dict)) return false;
  if (/\/Type\s*\/(?:XRef|ObjStm|Metadata)\b/.test(dict)) return false;
  const filter = dict.match(/\/Filter\s*(?:\/([A-Za-z0-9]+)|\[\s*\/([A-Za-z0-9]+))/);
  if (filter) {
    const name = filter[1] || filter[2];
    if (name && name !== 'FlateDecode' && name !== 'Fl') return false;
  }
  return true;
}

// Cheap gate before the text-operator regex: a real content stream
// shows text, so it names a text operator or a BT block. Binary that
// survived the dictionary checks is dropped here instead of being
// scanned end to end.
function looksLikeContentStream(content) {
  return content.includes('Tj') || content.includes('TJ') || content.includes('BT');
}

function textFromContentStream(content) {
  const out = [];
  // [ (a) 120 (b) ] TJ  and  (a) Tj  /  (a) '  /  (a) "
  const re = /\[(?:[^\[\]\\]|\\.|\((?:\\.|[^\\()])*\)|<[^>]*>)*\]\s*TJ|\((?:\\.|[^\\()])*\)\s*(?:Tj|'|")|<([0-9A-Fa-f\s]+)>\s*(?:Tj|'|")/g;
  let m;
  while ((m = re.exec(content)) !== null) {
    const token = m[0];
    if (token.startsWith('[')) {
      const parts = [];
      const inner = /\((?:\\.|[^\\()])*\)|<([0-9A-Fa-f\s]+)>/g;
      let im;
      while ((im = inner.exec(token)) !== null) {
        parts.push(im[0].startsWith('(') ? decodePdfString(im[0]) : decodeHexString(im[1]));
      }
      out.push(parts.join(''));
    } else if (token.startsWith('(')) {
      out.push(decodePdfString(token));
    } else if (m[1]) {
      out.push(decodeHexString(m[1]));
    }
    out.push('\n');
  }
  return out.join('');
}

function decodePdfString(token) {
  // token includes the surrounding parentheses of the first string.
  const end = findStringEnd(token);
  const body = token.slice(1, end);
  let out = '';
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch !== '\\') { out += ch; continue; }
    const next = body[++i];
    if (next === 'n') out += '\n';
    else if (next === 'r') out += '\r';
    else if (next === 't') out += '\t';
    else if (next === '(' || next === ')' || next === '\\') out += next;
    else if (next >= '0' && next <= '7') {
      let oct = next;
      while (oct.length < 3 && body[i + 1] >= '0' && body[i + 1] <= '7') oct += body[++i];
      out += String.fromCharCode(parseInt(oct, 8));
    } else if (next === '\n' || next === '\r') {
      if (next === '\r' && body[i + 1] === '\n') i++;
    } else if (next !== undefined) out += next;
  }
  return out;
}

function findStringEnd(token) {
  let depth = 0;
  for (let i = 0; i < token.length; i++) {
    const ch = token[i];
    if (ch === '\\') { i++; continue; }
    if (ch === '(') depth++;
    else if (ch === ')') { depth--; if (depth === 0) return i; }
  }
  return token.length - 1;
}

function decodeHexString(hex) {
  const clean = String(hex).replace(/\s+/g, '');
  let out = '';
  for (let i = 0; i + 1 < clean.length + 1 && i + 1 <= clean.length; i += 2) {
    const pair = clean.slice(i, i + 2).padEnd(2, '0');
    out += String.fromCharCode(parseInt(pair, 16));
  }
  return out;
}

function latin1(bytes) {
  let out = '';
  const CHUNK = 32768;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    out += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
  }
  return out;
}
