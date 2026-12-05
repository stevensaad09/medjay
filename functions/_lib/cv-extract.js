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
//   'garbled'   — PDF only: text was extracted but is mostly unreadable
//                 symbols (broken font encodings with no usable
//                 ToUnicode map), so scoring it would be scoring junk

export const MAX_CV_BYTES = 5 * 1024 * 1024;
const MIN_TEXT_CHARS = 100;
// What the scorer sees; longer CVs are cut so one request stays cheap.
export const MAX_CV_TEXT_CHARS = 40000;
// The most browser-extracted text (`cv_text`) the endpoint accepts.
// Longer submissions are refused outright, never truncated.
export const MAX_CV_TEXT_INPUT_CHARS = 60000;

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
  return gateCvText(text, kind);
}

// Text the visitor's browser already extracted from their PDF (the
// form's `cv_text` field). The server does no file work at all; the
// text goes through the very same gate as a server-extracted PDF, so
// junk or near-empty text is refused exactly as it would be from the
// file. Throws the same 'unreadable' / 'garbled' errors.
export function gateBrowserPdfText(text) {
  return gateCvText(text, 'pdf');
}

// The one readability gate, shared by every path: normalise, refuse
// too-little text, refuse mostly-junk PDF text, cut to what the scorer
// sees.
function gateCvText(text, kind) {
  text = normalize(text);
  if (text.length < MIN_TEXT_CHARS) {
    const err = new Error('Too little extractable text');
    err.code = 'unreadable';
    throw err;
  }
  // PDF only: enough characters is not enough — if what came out is
  // mostly symbol junk (a subset font whose codes we could not map to
  // Unicode), refuse honestly instead of letting the scorer grade
  // garbage. DOCX/TXT text comes from real character data, so the
  // check never applies to them.
  if (kind === 'pdf' && textReadability(text) < MIN_READABILITY) {
    const err = new Error('Extracted text is mostly unreadable symbols');
    err.code = 'garbled';
    throw err;
  }
  return text.slice(0, MAX_CV_TEXT_CHARS);
}

// ------------------------------------------------------------- readability
// Share of characters that look like real text. A character counts as
// readable when it is whitespace, a letter, a digit or ordinary
// punctuation in any script. It counts as junk when it is a control
// character, the replacement character, a box-drawing / geometric /
// dingbat symbol, or a private-use code point — private use is where
// unmapped subset-font glyphs land when their codes are misread as
// Latin-1, which is exactly the failure this check exists to catch.
export const MIN_READABILITY = 0.7;

export function textReadability(text) {
  let good = 0;
  let bad = 0;
  for (const ch of String(text)) {
    if (isReadableChar(ch)) good++;
    else bad++;
  }
  const total = good + bad;
  return total ? good / total : 0;
}

function isReadableChar(ch) {
  if (ch === ' ' || ch === '\n' || ch === '\t' || ch === '\r') return true;
  const c = ch.codePointAt(0);
  if (c < 0x20 || (c >= 0x7f && c <= 0x9f)) return false;
  if (c === 0xfffd) return false;
  if (c >= 0x2500 && c <= 0x2bff) return false; // box, blocks, geometric, dingbats
  if (c >= 0xe000 && c <= 0xf8ff) return false; // private use area
  return true;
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
// Shown strings are decoded through the ACTIVE font (tracked via the
// Tf operator): when that font carries a /ToUnicode CMap — the norm
// for subset CID fonts from Word / Google Docs / Canva — its codes
// are mapped to real Unicode; fonts without a map keep the historical
// Latin-1 decoding. Without this, every Identity-H section of a modern
// CV extracted as symbol junk and was scored as if it were content.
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
  // Font resource name -> ToUnicode map (or null). Built once per file:
  // modern PDFs (Word, Google Docs, Canva…) typeset body text in
  // subset CID fonts whose character codes are meaningless without
  // the font's ToUnicode CMap — decoding them as Latin-1 is what
  // turned whole CV sections into symbol junk.
  const fonts = await pdfFonts(bytes, raw);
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
    const text = textFromContentStream(content, fonts);
    if (text) {
      chunks.push(text);
      collected += text.length;
    }
  }
  return chunks.join('\n');
}

// ------------------------------------------------------------- PDF fonts
// Resolve every font resource name (/F1, /F2, …) to the ToUnicode map
// of the font object it points at. Returns a Map: name -> Map(code ->
// string) for fonts that carry a /ToUnicode stream, name -> null for
// fonts that do not (those keep the legacy Latin-1 decoding). Heuristic
// like the rest of this parser: font dictionaries are found by
// scanning the raw file, so fonts buried in object streams are missed
// — a miss costs the old behaviour for that font, never a crash.

async function pdfFonts(bytes, raw) {
  // Font object number -> ToUnicode stream object number.
  const tuRefByFontObj = new Map();
  const objRe = /(\d+)\s+\d+\s+obj\b/g;
  let m;
  while ((m = objRe.exec(raw)) !== null) {
    const end = raw.indexOf('endobj', m.index);
    if (end < 0) break;
    const body = raw.slice(m.index, Math.min(end, m.index + 8192));
    if (!/\/Type\s*\/Font\b/.test(body)) continue;
    const tu = body.match(/\/ToUnicode\s+(\d+)\s+\d+\s+R/);
    if (tu) tuRefByFontObj.set(Number(m[1]), Number(tu[1]));
  }
  if (!tuRefByFontObj.size) return new Map();

  // Resource name -> font object number, from every /Font<<…>> dict
  // (pages and form XObjects each carry one; in practice the names
  // are consistent across a document, so the first sighting wins).
  const fontObjByName = new Map();
  const resRe = /\/Font\s*<<([\s\S]*?)>>/g;
  while ((m = resRe.exec(raw)) !== null) {
    const entryRe = /\/([A-Za-z0-9]+)\s+(\d+)\s+\d+\s+R/g;
    let e;
    while ((e = entryRe.exec(m[1])) !== null) {
      if (!fontObjByName.has(e[1])) fontObjByName.set(e[1], Number(e[2]));
    }
  }

  // Parse each referenced ToUnicode stream once, however many font
  // objects or resource names point at it.
  const cmapByTuObj = new Map();
  const fonts = new Map();
  for (const [name, fontObj] of fontObjByName) {
    const tuObj = tuRefByFontObj.get(fontObj);
    if (!tuObj) { fonts.set(name, null); continue; }
    if (!cmapByTuObj.has(tuObj)) {
      const cmapText = await streamTextByObj(bytes, raw, tuObj);
      let cmap = null;
      if (cmapText) {
        // A malformed CMap must cost only this font's map (it falls
        // back to legacy decoding), never the whole file.
        try { cmap = parseToUnicodeCMap(cmapText); } catch (err) { cmap = null; }
      }
      cmapByTuObj.set(tuObj, cmap);
    }
    fonts.set(name, cmapByTuObj.get(tuObj));
  }
  return fonts;
}

// The decoded text of one object's stream (used for ToUnicode CMaps,
// which are small — a few KB — so this never threatens the CPU budget
// the way font programs did).
async function streamTextByObj(bytes, raw, objNum) {
  const m = new RegExp(`\\b${objNum}\\s+\\d+\\s+obj\\b`).exec(raw);
  if (!m) return null;
  const s = raw.indexOf('stream', m.index);
  const e = raw.indexOf('endobj', m.index);
  if (s < 0 || (e >= 0 && s > e)) return null;
  const dict = streamDict(raw, s);
  let start = s + 6;
  if (raw[start] === '\r' && raw[start + 1] === '\n') start += 2;
  else if (raw[start] === '\n' || raw[start] === '\r') start += 1;
  const end = raw.indexOf('endstream', start);
  if (end < 0) return null;
  let data = bytes.subarray(start, end);
  if (data.length && data[data.length - 1] === 0x0a) data = data.subarray(0, data.length - 1);
  if (data.length && data[data.length - 1] === 0x0d) data = data.subarray(0, data.length - 1);
  if (dict && /\/Filter\b/.test(dict)) {
    if (!streamMayHoldText(dict)) return null; // a non-Flate CMap is not a thing
    try {
      return latin1(await inflate(data, 'deflate'));
    } catch (err) {
      return null;
    }
  }
  return latin1(data);
}

// Parse a ToUnicode CMap into a Map of character code -> Unicode
// string. Handles beginbfchar pairs and both beginbfrange forms
// (sequential destination and destination array). Values are UTF-16BE
// hex, so one entry can yield a surrogate pair or several characters.
export function parseToUnicodeCMap(text) {
  const map = new Map();
  const add = (code, value) => {
    if (map.size < 65536) map.set(code, value);
  };
  let b;
  const charRe = /beginbfchar([\s\S]*?)endbfchar/g;
  while ((b = charRe.exec(text)) !== null) {
    const pairRe = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g;
    let p;
    while ((p = pairRe.exec(b[1])) !== null) {
      add(parseInt(p[1], 16), hexToUnicode(p[2]));
    }
  }
  const rangeRe = /beginbfrange([\s\S]*?)endbfrange/g;
  while ((b = rangeRe.exec(text)) !== null) {
    const arrRe = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*\[([^\]]*)\]/g;
    let p;
    while ((p = arrRe.exec(b[1])) !== null) {
      const lo = parseInt(p[1], 16);
      const vals = [...p[3].matchAll(/<([0-9A-Fa-f]+)>/g)];
      vals.forEach((v, i) => add(lo + i, hexToUnicode(v[1])));
    }
    const seqRe = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g;
    while ((p = seqRe.exec(b[1])) !== null) {
      const lo = parseInt(p[1], 16);
      const hi = parseInt(p[2], 16);
      // The destination is a UTF-16BE string, not a number: a range
      // starting at an astral character (<D83DDE00>…) increments the
      // LAST 16-bit unit, per the PDF spec. Treating the whole hex as
      // one code point throws RangeError on exactly that legal form.
      const dstUnits = [];
      for (let i = 0; i + 4 <= p[3].length; i += 4) {
        dstUnits.push(parseInt(p[3].slice(i, i + 4), 16));
      }
      if (!dstUnits.length) {
        // Destination shorter than one UTF-16 unit: a plain code
        // point sequence — keep the numeric walk, range-guarded.
        const start = parseInt(p[3], 16);
        for (let code = lo; code <= hi && code - lo < 65536; code++) {
          const cp = start + (code - lo);
          if (cp > 0x10ffff) break;
          add(code, String.fromCodePoint(cp));
        }
        continue;
      }
      for (let code = lo; code <= hi && code - lo < 65536; code++) {
        const units = dstUnits.slice();
        units[units.length - 1] += code - lo;
        if (units[units.length - 1] > 0xffff) break; // ran off the final unit
        add(code, String.fromCharCode(...units));
      }
    }
  }
  return map;
}

function hexToUnicode(hex) {
  let out = '';
  for (let i = 0; i + 4 <= hex.length; i += 4) {
    out += String.fromCodePoint(parseInt(hex.slice(i, i + 4), 16));
  }
  if (hex.length % 4) {
    // Not UTF-16BE after all: fall back to byte-wise code points for
    // the tail rather than dropping characters.
    for (let i = hex.length - (hex.length % 4); i + 2 <= hex.length; i += 2) {
      out += String.fromCodePoint(parseInt(hex.slice(i, i + 2), 16));
    }
  }
  return out;
}

// Decode the raw bytes of a shown string through a ToUnicode map.
// Identity-H codes are two bytes, big-endian. Codes with no map entry
// are dropped: an unmapped glyph is a bullet or symbol the scorer does
// not need, and inventing a Latin-1 character for it is how the old
// extractor filled CVs with junk.
function decodeCidBytes(bs, cmap) {
  let out = '';
  for (let i = 0; i + 2 <= bs.length; i += 2) {
    const u = cmap.get((bs[i] << 8) | bs[i + 1]);
    if (u !== undefined) out += u;
  }
  return out;
}

function literalBytes(decoded) {
  const bs = new Uint8Array(decoded.length);
  for (let i = 0; i < decoded.length; i++) bs[i] = decoded.charCodeAt(i) & 0xff;
  return bs;
}

function hexBytes(hex) {
  const clean = String(hex).replace(/\s+/g, '');
  const bs = [];
  for (let i = 0; i + 2 <= clean.length; i += 2) bs.push(parseInt(clean.slice(i, i + 2), 16));
  if (clean.length % 2) bs.push(parseInt(clean.slice(-1) + '0', 16));
  return bs;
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

function textFromContentStream(content, fonts) {
  const out = [];
  // The active font's ToUnicode map, set by the Tf operator and used
  // for every string shown until the next Tf. Null means the active
  // font has no map (or none was selected): legacy Latin-1 decoding.
  let cmap = null;
  // /F1 12 Tf  |  [ (a) 120 (b) ] TJ  |  (a) Tj / ' / "  |  <AB12> Tj
  const re = /\/([A-Za-z0-9]+)\s+[-0-9.]+\s+Tf|\[(?:[^\[\]\\]|\\.|\((?:\\.|[^\\()])*\)|<[^>]*>)*\]\s*TJ|\((?:\\.|[^\\()])*\)\s*(?:Tj|'|")|<([0-9A-Fa-f\s]+)>\s*(?:Tj|'|")/g;
  let m;
  while ((m = re.exec(content)) !== null) {
    const token = m[0];
    if (m[1] !== undefined) {
      cmap = fonts && fonts.has(m[1]) ? fonts.get(m[1]) : null;
      continue;
    }
    if (token.startsWith('[')) {
      const parts = [];
      const inner = /\((?:\\.|[^\\()])*\)|<([0-9A-Fa-f\s]+)>/g;
      let im;
      while ((im = inner.exec(token)) !== null) {
        parts.push(im[0].startsWith('(') ? decodeShownLiteral(im[0], cmap) : decodeShownHex(im[1], cmap));
      }
      out.push(parts.join(''));
    } else if (token.startsWith('(')) {
      out.push(decodeShownLiteral(token, cmap));
    } else if (m[2]) {
      out.push(decodeShownHex(m[2], cmap));
    }
    out.push('\n');
  }
  return out.join('');
}

// A shown literal string: decoded as PDF string bytes first (escapes
// resolved), then either mapped through the active font's ToUnicode
// CMap or read as Latin-1, exactly as before, when there is no map.
function decodeShownLiteral(token, cmap) {
  const decoded = decodePdfString(token);
  if (!cmap) return decoded;
  return decodeCidBytes(literalBytes(decoded), cmap);
}

function decodeShownHex(hex, cmap) {
  if (!cmap) return decodeHexString(hex);
  return decodeCidBytes(hexBytes(hex), cmap);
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
