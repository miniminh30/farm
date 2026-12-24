// 로그인과 저장소 연결. window.farmDb()는 로그인이 끝난 뒤 Firestore를 돌려준다.
{
const config = {
  apiKey: 'AIzaSyB9-KJ261nwvVXrMi18qlR4muX8pT_TGIE',
  authDomain: 'farm-2a33f.firebaseapp.com',
  projectId: 'farm-2a33f',
  storageBucket: 'farm-2a33f.firebasestorage.app',
  messagingSenderId: '281438916665',
  appId: '1:281438916665:web:5e99ac643eadf709813de8'
};
const COLS = ['plans', 'exams', 'people', 'seats', 'grads'];
const el = id => document.getElementById(id);
firebase.initializeApp(config);
const auth = firebase.auth(), db = firebase.firestore();
db.settings({ ignoreUndefinedProperties: true, merge: true });
if (location.hostname === 'localhost') { // 시험용 에뮬레이터
  auth.useEmulator('http://localhost:9099', { disableWarnings: true });
  db.useEmulator('localhost', 8080);
}

const MSG = {
  'auth/network-request-failed': '인터넷 연결을 확인해 주세요',
  'auth/too-many-requests': '여러 번 틀려 잠시 막혔습니다. 조금 뒤 다시 해 주세요',
  'auth/operation-not-allowed': 'Firebase에서 이메일/비밀번호 로그인을 켜 주세요',
  'permission-denied': '이 계정은 볼 수 없습니다. Firestore 규칙을 확인해 주세요',
  'not-found': 'Firestore 데이터베이스가 아직 없습니다',
  'unavailable': '저장소에 연결하지 못했습니다. 잠시 뒤 다시 해 주세요'
};
const msg = (e, other) => MSG[e?.code] || other;

let ready;
const signedIn = new Promise(r => ready = r);
window.farmDb = () => signedIn;

auth.onAuthStateChanged(user => {
  document.documentElement.classList.toggle('locked', !user);
  el('login').hidden = !!user;
  if (user) { ready(db); offerImport(); }
});
el('login').onsubmit = async e => {
  e.preventDefault();
  const b = el('lgo'); b.disabled = true; el('lerr').textContent = '';
  try { await auth.signInWithEmailAndPassword(el('lmail').value.trim(), el('lpass').value); el('lpass').value = ''; }
  catch (x) { el('lerr').textContent = msg(x, '이메일이나 비밀번호가 맞지 않습니다'); }
  b.disabled = false;
};
el('logout').onclick = async () => { await auth.signOut(); location.reload(); };

// 예전 농장에서 복사한 데이터 넣기. 저장소가 비어 있을 때만 보인다.
async function offerImport() {
  try {
    const all = await Promise.all(COLS.map(c => db.collection(c).limit(1).get({ source: 'server' })));
    el('imp').hidden = !all.every(s => s.empty);
  } catch (e) { const m = el('msg'); m.textContent = msg(e, '저장소를 확인하지 못했습니다'); m.className = 'bad'; }
}
// 백업: 모두 읽어 파일 하나로 만든다. 휴대폰은 공유 창에서 "파일에 저장", 컴퓨터는 내려받기
let bakFile = null, bakBusy = false;
const bakSay = t => { el('bak').textContent = t; };
el('bak').onclick = async () => {
  if (bakBusy) return;
  bakBusy = true;
  try {
    if (!bakFile) {
      bakSay('읽는 중');
      const all = await Promise.all(COLS.map(c => db.collection(c).get({ source: 'server' })));
      const data = Object.fromEntries(COLS.map((c, i) => [c, Object.fromEntries(all[i].docs.map(d => [d.id, d.data()]))]));
      const n = all.reduce((a, s) => a + s.size, 0), d = new Date(), p = x => String(x).padStart(2, '0');
      const name = `farm-backup-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.json`;
      bakFile = { n, file: new File([JSON.stringify({ farm: 1, data })], name, { type: 'application/json' }) };
    }
    const { n, file } = bakFile;
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
    else {
      const a = document.createElement('a'), u = URL.createObjectURL(file);
      a.href = u; a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000);
    }
    bakFile = null; bakSay(`${n}개 백업함`); setTimeout(() => bakSay('백업'), 7000);
  } catch (e) {
    // 읽는 사이 누른 효과가 끝나면 iPhone이 공유 창을 막는다. 읽은 파일을 두고 한 번 더 누르게 한다
    if (bakFile && e?.name === 'NotAllowedError') bakSay('한 번 더 눌러 저장');
    else { bakFile = null; bakSay(e?.name === 'AbortError' ? '백업' : '백업하지 못했습니다. 다시 눌러 주세요'); }
  }
  bakBusy = false;
};
el('ifile').onchange = async e => { const f = e.target.files[0]; if (f) el('itext').value = await f.text(); };
el('imp').onclick = () => { el('ierr').textContent = ''; el('idlg').showModal(); };
el('icancel').onclick = () => el('idlg').close();
el('iform').onsubmit = async e => {
  e.preventDefault();
  const b = el('igo'), say = t => el('ierr').textContent = t;
  let rows;
  try {
    const o = JSON.parse(el('itext').value);
    if (o.farm !== 1) throw 0;
    rows = COLS.flatMap(c => Object.entries(o.data[c] || {}).map(([id, d]) => [c, id, d]));
    if (!rows.length) throw 0;
  } catch { return say('복사한 농장 데이터가 아닙니다. 처음부터 끝까지 다시 복사해 주세요'); }
  b.disabled = true; say('넣는 중입니다. 화면을 닫지 마세요');
  try {
    for (let i = 0; i < rows.length; i += 400) {
      const w = db.batch();
      for (const [c, id, d] of rows.slice(i, i + 400)) w.set(db.collection(c).doc(id), d);
      await w.commit();
    }
    // 서버에서 다시 읽어 개수를 맞춰 본다
    const n = (await Promise.all(COLS.map(c => db.collection(c).get({ source: 'server' })))).reduce((a, s) => a + s.size, 0);
    if (n < rows.length) throw Error('count');
    el('itext').value = el('ifile').value = ''; el('idlg').close(); el('imp').hidden = true;
    el('tt').textContent = `${rows.length}개를 모두 옮겼습니다`; el('undo').hidden = true; el('toast').hidden = false;
    setTimeout(() => el('toast').hidden = true, 7000);
  } catch (x) { say(msg(x, '다 넣지 못했습니다. 저장을 다시 눌러 주세요')); }
  b.disabled = false;
};
}
