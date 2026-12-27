// 変換処理（ブラウザ内だけで動き、どこにも送信しません）
function parse(text) {
  var rows = [], row = [], f = '', q = false;
  for (var i = 0; i < text.length; i++) {
    var c = text[i];
    if (q) {
      if (c !== '"') f += c;
      else if (text[i + 1] === '"') { f += '"'; i++; }
      else q = false;
    } else if (c === '"' && f === '') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\r' || c === '\n') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(f); f = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else f += c;
  }
  if (q) throw new Error('CSVの引用符（"）が閉じられていません。ファイルを確認してください。');
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  return rows;
}

export { parse };
export function toCsv(rows) {
  return '\uFEFF' + rows.map(r => r.map(v => /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v).join(',')).join('\r\n') + '\r\n';
}
export function decode(buffer) {
  const b = new Uint8Array(buffer);
  if (b[0] === 0x50 && b[1] === 0x4B) throw new Error('Excelファイルは読み込めません。CSVで保存してください。');
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); }
  catch { return new TextDecoder('shift_jis').decode(b); }
}
const normalize = m => m.normalize('NFKC').trim().toLowerCase();
export function convert(data, mailCol, keep, mapText) {
  const map = new Map(), ids = new Set();
  let max = 0;
  if (mapText !== null) {
    const t = parse(mapText.replace(/^\uFEFF/, ''));
    if (!t.length || t[0].join() !== '会員ID,メールアドレス') throw new Error('対応表の形式が正しくありません。');
    t.slice(1).forEach((r, i) => {
      const m = r.length === 2 && /^M([0-9]{1,9})$/.exec(r[0]);
      if (!m || map.has(normalize(r[1])) || ids.has(r[0])) throw new Error('対応表の ' + (i + 2) + ' 行目が正しくありません。');
      map.set(normalize(r[1]), r[0]); ids.add(r[0]);
      max = Math.max(max, Number(m[1]));
    });
  }
  const res = { rows: 0, newIds: 0, blank: 0, at: 0 };
  const out = [['変換ID', ...keep.map(c => data[0][c])]];
  data.slice(1).forEach((r, i) => {
    if (r.length > data[0].length) throw new Error((i + 2) + ' 件目の行の列数が見出しより多いため、中止しました。');
    const mail = normalize(r[mailCol] || '');
    let id = '';
    if (!mail) res.blank++;
    else if (map.has(mail)) id = map.get(mail);
    else { id = 'M' + String(++max).padStart(6, '0'); map.set(mail, id); res.newIds++; }
    out.push([id, ...keep.map(c => { const v = r[c] || ''; if (/[@＠]/.test(v)) res.at++; return v; })]);
    res.rows++;
  });
  const table = [['会員ID', 'メールアドレス'], ...[...map].map(([mail, id]) => [id, mail])];
  return { ...res, output: toCsv(out), mapping: toCsv(table) };
}
