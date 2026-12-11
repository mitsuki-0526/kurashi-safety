import {connect,teacherLogin,signOut,dbSdk as f} from './firebase-runtime.js';
import {tableWorkbook} from './excel.js';
import {createAnswerView} from './firebase-answer-view.js';
const $=id=>document.getElementById(id);let ctx,user,room,lesson,rows=[],unsubscribe=()=>{};
const answerView=createAnswerView();
let exportUrl;
function clearExport(){if(exportUrl)URL.revokeObjectURL(exportUrl);exportUrl=null;$('excelReady').hidden=true;$('excelDownload').removeAttribute('href');}
const fail=e=>{$('error').hidden=false;$('error').textContent='操作できませんでした。 '+(e.message||e);};
async function run(fn){$('error').hidden=true;try{await fn();}catch(e){fail(e);}}
function stop(){unsubscribe();unsubscribe=()=>{};clearExport();}
window.addEventListener('pagehide',stop);
function panel(name){for(const n of ['Join','Results','Explanation']){$(n.toLowerCase()+'Panel').hidden=n!==name;$('show'+n).setAttribute('aria-pressed',String(n===name));}}
async function list(){stop();room=null;$('dashboard').hidden=true;$('setup').hidden=false;const snap=await f.getDocs(f.query(f.collection(ctx.db,'lessons'),f.where('owner','==',user.uid)));$('rooms').replaceChildren();const docs=snap.docs.sort((a,b)=>(b.data().created?.seconds||0)-(a.data().created?.seconds||0));for(const d of docs){const b=document.createElement('button');b.textContent=d.data().lesson+' ／ '+d.data().code+(d.data().closed?'（受付終了）':'');b.onclick=()=>run(()=>open(d.id));$('rooms').append(b);}}
async function open(id){stop();room=id;rows=[];answerView.reset();$('count').textContent='読み込み中…';$('pollState').textContent='';const s=await f.getDoc(f.doc(ctx.db,'lessons',id));if(!s.exists())throw Error('授業が見つかりません。');lesson=s.data();$('setup').hidden=true;$('dashboard').hidden=false;panel('Join');$('title').textContent=lesson.lesson+' ／ '+lesson.code+((lesson.closed||Date.now()>lesson.expires)?'（受付終了）':'');
 const link=new URL('./',location.href);link.hash=new URLSearchParams({room:id,collector:'firebase'}).toString();$('joinLink').href=link.href;const qr=window.qrcode(0,'M');qr.addData(link.href);qr.make();const image=document.createElement('img');image.src=qr.createDataURL(5,20);image.alt='授業の参加QR';$('qr').replaceChildren(image);$('close').disabled=lesson.closed||Date.now()>lesson.expires;
 unsubscribe=f.onSnapshot(f.collection(ctx.db,'lessons',id,'answers'),snap=>{if(room!==id)return;rows=[];let invalid=0;for(const d of snap.docs){try{const notes=JSON.parse(d.data().payload);if(!Array.isArray(notes)||notes.length>200)throw Error();const valid=[];for(const n of notes){if(!n||typeof n!=='object'||!['id','classroom','number','label','place','reason','improvement','code'].every(k=>typeof n[k]==='string')||typeof n.deleted!=='boolean'||!Number.isSafeInteger(n.revision))throw Error();valid.push({...n,uid:d.id,updated:d.data().updated?.toDate()});}rows.push(...valid);}catch{invalid++;}}
 rows.sort((a,b)=>a.classroom.localeCompare(b.classroom,'ja')||Number(a.number)-Number(b.number));answerView.update(rows,snap.size);$('pollState').textContent='最終受信 '+new Date().toLocaleTimeString('ja-JP')+(invalid?'（読み取れない回答 '+invalid+'件）':'');},fail);
}
$('login').onclick=()=>run(async()=>{
 $('login').disabled=true;$('login').textContent='ログインしています…';
 try{ctx ||= await connect('teacher');user=ctx.auth.currentUser&&!ctx.auth.currentUser.isAnonymous?ctx.auth.currentUser:await teacherLogin(ctx.auth);$('loginPanel').hidden=true;$('logout').hidden=false;await list();}
 finally{$('login').disabled=false;$('login').textContent='Googleでログイン';}
});
$('logout').onclick=()=>run(async()=>{stop();await signOut(ctx.auth);location.reload();});
$('createForm').onsubmit=e=>{e.preventDefault();run(async()=>{$('create').disabled=true;try{const id=Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,'0')).join('');await f.setDoc(f.doc(ctx.db,'lessons',id),{owner:user.uid,lesson:$('lesson').value.trim(),code:$('code').value,created:f.serverTimestamp(),expires:Date.now()+86390000,closed:false});await open(id);}finally{$('create').disabled=false;}});};
$('back').onclick=()=>run(list);
$('close').onclick=()=>run(async()=>{await f.updateDoc(f.doc(ctx.db,'lessons',room),{closed:true});lesson.closed=true;$('close').disabled=true;$('close').textContent='受付終了';});
$('delete').onclick=()=>{if(confirm('この授業と回答を削除しますか？ Excelを先に保存してください。'))run(async()=>{const id=room;await f.updateDoc(f.doc(ctx.db,'lessons',id),{closed:true});stop();const answers=await f.getDocs(f.collection(ctx.db,'lessons',id,'answers'));for(const d of answers.docs)await f.deleteDoc(d.ref);await f.deleteDoc(f.doc(ctx.db,'lessons',id));await list();});};
$('copy').onclick=()=>run(async()=>{await navigator.clipboard.writeText($('joinLink').href);$('copyState').textContent='コピーしました。';});
$('excel').onclick=e=>{e.preventDefault();run(async()=>{const bytes=tableWorkbook([['授業','組','番号','端末','問題','場所・物','位置','何が危ない？','どうすれば安全？','状態','更新日時'],...rows.map(n=>[lesson.lesson,n.classroom,n.number,answerView.deviceLabel(n.uid),n.code,n.label,n.place,n.reason,n.improvement,n.deleted?'取り消し':'記録',n.updated?.toLocaleString('ja-JP')||''])]);clearExport();exportUrl=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));const a=$('excelDownload');a.href=exportUrl;a.download='くらしの安全探検.xlsx';$('excelReady').hidden=false;$('excelState').textContent=new Date().toLocaleTimeString('ja-JP')+'時点の全'+rows.length+'件を用意しました。保存が始まらない場合は下のリンクを押してください。保存先のファイルを確認してください。';a.click();});};
$('showJoin').onclick=()=>panel('Join');$('showResults').onclick=()=>panel('Results');
let items=[],index=0;
function draw(){const i=items[index];if(!i)return;$('explanationStatus').textContent=(index+1)+' / '+items.length;$('explanationTitle').textContent=i.label;$('explanationPlace').textContent=i.place;$('explanationReason').textContent=i.reason;$('explanationAction').textContent=i.improvement;$('explanationAnswer').hidden=true;$('reveal').hidden=false;$('prevExplanation').disabled=index===0;$('nextExplanation').disabled=index===items.length-1;
 const scene=$('explanationScene'),image=$('explanationImage');
 scene.hidden=true;
 image.alt=i.place+'の'+i.label;
 image.onload=()=>{scene.hidden=false;};
 image.onerror=()=>{scene.hidden=true;};
 image.src=i.image;
 if(image.complete&&image.naturalWidth>0)scene.hidden=false;
}
$('showExplanation').onclick=()=>run(async()=>{const snap=await f.getDoc(f.doc(ctx.db,'teacherContent','catalog'));if(!snap.exists())throw Error('解説データの設定がまだ完了していません。');const catalogs=JSON.parse(snap.data().json);const seed=Number(lesson.code.slice(3));const c=catalogs[lesson.code.slice(0,2)];const layoutIndex=c.layouts?(seed+1)%2:0;const layout=c.layouts?c.layouts[layoutIndex]:c;const home=!c.layouts?'classic':layoutIndex===1?'family':'living';let state=(seed+0x9E3779B9)>>>0;
 // The published teacher catalog has the same order as the game catalog, with only the place text in each candidate.
 items=layout.hazards.map((h,hazardIndex)=>{state^=state<<13;state^=state>>>17;state^=state<<5;const candidateIndex=(state>>>0)%h.candidates.length;return {...h,place:h.candidates[candidateIndex].place,image:`explanation-scenes/${home}-${hazardIndex+1}-${candidateIndex+1}.jpg`};});index=0;panel('Explanation');draw();});
$('reveal').onclick=()=>{$('explanationAnswer').hidden=false;$('reveal').hidden=true;};$('prevExplanation').onclick=()=>{if(index>0){index--;draw();}};$('nextExplanation').onclick=()=>{if(index+1<items.length){index++;draw();}};
$('project').onclick=()=>{$('largeQr').replaceChildren($('qr').firstElementChild.cloneNode(true));$('qrDialog').showModal();};$('dismissQr').onclick=()=>$('qrDialog').close();
$('showGuide').onclick=()=>$('guideDialog').showModal();$('dismissGuide').onclick=()=>$('guideDialog').close();
