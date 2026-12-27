import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import { getFirestore, doc, getDoc } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import { firebaseConfig } from './config.js';
import { parse, decode, convert } from './core.js';

const $ = id => document.getElementById(id);
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
let data = null, result = null;

$('login').onclick = () => signInWithPopup(auth, new GoogleAuthProvider())
  .catch(e => { $('status').textContent = 'ログインできませんでした：' + e.code; });
$('logout').onclick = () => signOut(auth).then(() => location.reload());

onAuthStateChanged(auth, async user => {
  $('login').hidden = !!user;
  $('logout').hidden = !user;
  $('tool').hidden = true;
  if (!user) { $('status').textContent = 'ログインしてください。'; return; }
  let ok = false;
  try { ok = (await getDoc(doc(db, 'approved', user.uid))).exists(); }
  catch (e) { $('status').textContent = '利用権限を確認できませんでした：' + e.code; return; }
  $('tool').hidden = !ok;
  $('status').textContent = ok ? (user.displayName || user.email || user.uid) + ' でログイン中' : '登録を受け付けました。管理者に次のIDを伝えて承認を依頼してください：' + user.uid;
});

function reset() {
  result = null;
  $('saveMap').hidden = $('saveOut').hidden = true;
  $('message').textContent = '';
}
function fail(e) { reset(); $('message').textContent = e.message; }

$('csv').onchange = async () => {
  reset(); data = null; $('run').disabled = true;
  $('mail').replaceChildren(); $('cols').replaceChildren();
  try {
    const rows = parse(decode(await $('csv').files[0].arrayBuffer()));
    if (rows.length < 2) throw new Error('データがありません。');
    data = rows;
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem('keepColumns')); } catch {}
    if (saved && !rows[0].some(h => saved.includes(h))) saved = null;
    rows[0].forEach((h, i) => {
      $('mail').add(new Option(h, i));
      const label = document.createElement('label'), box = document.createElement('input');
      box.type = 'checkbox'; box.value = i;
      box.checked = saved ? saved.includes(h)
        : /受注ID|受注番号|注文ID|注文番号|受注年月日|受注日|注文日|注文情報|商品|数量|単価|金額|小計|合計|会員ID|会員番号/i.test(h)
          && !/氏名|名前|フリガナ|電話|住所|郵便|メール|mail|送付|配送先|届け先|注文者|購入者/i.test(h);
      label.append(box, ' ' + h);
      $('cols').append(label);
    });
    $('mail').selectedIndex = rows[0].findIndex(h => /メール|mail/i.test(h));
    $('run').disabled = false;
  } catch (e) { fail(e); }
};
$('map').onchange = $('first').onchange = $('mail').onchange = $('cols').onchange = reset;

$('run').onclick = async () => {
  reset();
  try {
    const mailCol = $('mail').selectedIndex;
    if (mailCol < 0) throw new Error('メールアドレスの列を選んでください。');
    const file = $('map').files[0];
    if (!file && !$('first').checked) throw new Error('前回の対応表を選んでください。初めての場合はチェックを入れてください。');
    if (file && $('first').checked) throw new Error('対応表を選んだ場合は「初めて使う」のチェックを外してください。');
    const keep = [...$('cols').querySelectorAll('input:checked')].map(b => Number(b.value)).filter(i => i !== mailCol);
    result = convert(data, mailCol, keep, file ? decode(await file.arrayBuffer()) : null);
    try { localStorage.setItem('keepColumns', JSON.stringify(keep.map(i => data[0][i]))); } catch {}
    $('message').textContent = `出力行数：${result.rows}\n新しい変換ID：${result.newIds}\nメールアドレスが空欄の行：${result.blank}` +
      (result.at ? `\n【注意】残した列の ${result.at} か所に「@」があります。` : '');
    $('saveMap').hidden = false;
  } catch (e) { fail(e); }
};

function download(text, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
// 対応表を保存してから、変換後データを保存できるようにする
$('saveMap').onclick = () => { download(result.mapping, '会員ID対応表.csv'); $('saveOut').hidden = false; };
$('saveOut').onclick = () => download(result.output, '受注データ_会員ID.csv');
