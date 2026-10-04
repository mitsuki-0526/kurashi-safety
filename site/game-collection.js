// Loaded as a classic script by the existing Unity template.
window.SafetyHomeGameCollection=(()=>{
 let unity,transport,session,key,prefix,room,timer,active=false,first=0,terminal=false,memoryOnly=false,message='',panel,backupUrl,backupSnapshot;
 const params=()=>new URLSearchParams(location.hash.slice(1));
 const status=s=>{unity?.SendMessage('SafetyHome','OnCollectionStatus',s);render();};
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const valid=n=>n&&typeof n.id==='string'&&Number.isSafeInteger(n.revision);
 const noteKey=n=>prefix+encodeURIComponent(n.id);
 function merge(note){if(!valid(note))return;const i=session.queue.findIndex(n=>n.id===note.id);if(i<0)session.queue.push(note);else if(session.queue[i].revision<=note.revision)session.queue[i]=note;}
 function rememberSession(){try{sessionStorage.setItem(key,JSON.stringify(session));}catch{}}
 function persist(note){try{localStorage.setItem(noteKey(note),JSON.stringify(note));}catch{memoryOnly=true;}rememberSession();}
 function readStored(){try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k?.startsWith(prefix)){try{merge(JSON.parse(localStorage.getItem(k)));}catch{}}}}catch{memoryOnly=true;}}
 function forget(note){try{const saved=JSON.parse(localStorage.getItem(noteKey(note)));if(same(saved,note))localStorage.removeItem(noteKey(note));}catch{memoryOnly=true;}}
 const schedule=(delay=5000)=>{clearTimeout(timer);timer=setTimeout(flush,delay);};
 async function attach(instance){unity=instance;const p=params();room=p.get('room');
  if(p.get('collector')!=='firebase'||!/^[a-f0-9]{48}$/.test(room||''))throw Error('先生から新しい参加リンクを受け取ってください。');
  key='safety-firebase:'+room;prefix='safety-firebase-outbox:'+room+':';session={queue:[]};
  try{const previous=JSON.parse(sessionStorage.getItem(key));if(Array.isArray(previous?.queue))previous.queue.forEach(merge);}catch{}
  readStored();for(const note of session.queue)persist(note);render();
  try{await reconnect();}catch(e){message=e.message||'接続できません。先生に知らせてください。';status('error');throw e;}
 }
 async function reconnect(){
  const module=await import('./firebase-student.js');const connected=await module.createTransport(room);
  if(!transport)unity.SendMessage('SafetyHome','OnClassroomSession',JSON.stringify({lesson:connected.lesson,code:connected.code}));
  transport=connected;if(connected.persistentIdentity===false)memoryOnly=true;terminal=false;message='';status(session.queue.length?(memoryOnly?'pending-memory':'pending'):'ready');if(session.queue.length)schedule(100);window.dispatchEvent?.(new Event('safety-collection-ready'));
 }
 function queue(json){if(!session)return;const note=JSON.parse(json);if(!valid(note))return;merge(note);persist(session.queue.find(n=>n.id===note.id));status(terminal?'error':memoryOnly?'pending-memory':'pending');first ||= Date.now();if(!terminal)schedule(Math.max(0,Math.min(5000,30000-(Date.now()-first))));}
 async function flush(){if(terminal||active||!transport)return;readStored();if(!session.queue.length)return;if(!navigator.onLine){message='通信が戻ると自動で送信します。';status(memoryOnly?'pending-memory':'pending');schedule(15000);return;}active=true;render();const batch=session.queue.slice();
  try{await transport.save(batch);for(const note of batch)forget(note);session.queue=session.queue.filter(n=>!batch.some(sent=>same(sent,n)));readStored();rememberSession();first=0;message='';status(session.queue.length?(memoryOnly?'pending-memory':'pending'):'sent');if(session.queue.length)schedule();}
  catch(e){terminal=['permission-denied','unauthenticated','resource-exhausted','limit-exceeded'].includes(e.code);message=terminal?'送信できません。メモを保存して先生に知らせてください。':'送信待ちです。通信が戻ると再送します。';status(terminal?'error':memoryOnly?'pending-memory':'pending');if(!terminal)schedule(15000);}finally{active=false;render();}
 }
 async function retry(){if(active)return;try{await reconnect();await flush();}catch(e){message=e.message||'接続できません。';status('error');}}
 function backupText(){return ['くらしの安全探検・未送信メモ','先生への送信は完了していません。',...session.queue.map(n=>['',`${n.classroom||''} ${n.number||''}番 ／ ${n.code||''}`,`${n.label||''} ／ ${n.place||''}`,`何が危ない？\n${n.reason||''}`,`どうすれば安全？\n${n.improvement||''}`,n.deleted?'状態：取り消し':'状態：記録'].join('\n'))].join('\n');}
 function clearBackup(){if(backupUrl)URL.revokeObjectURL(backupUrl);backupUrl=null;if(panel)panel.children[6].hidden=true;}
 function download(){clearBackup();backupSnapshot=backupText();backupUrl=URL.createObjectURL(new Blob(['\uFEFF'+backupSnapshot],{type:'text/plain;charset=utf-8'}));const a=panel.children[6];a.href=backupUrl;a.download='くらしの安全探検-未送信メモ.txt';a.hidden=false;a.click();}
 function render(){
  if(!session||!document.createElement)return;
  if(!panel){
   const style=document.createElement('style');style.textContent='#safety-outbox{position:fixed;left:16px;bottom:12px;z-index:10;max-width:min(520px,calc(100vw - 32px));max-height:70vh;overflow:auto;background:#fffdf2;color:#243b3b;border:2px solid #287666;border-radius:10px;padding:10px 14px;font:15px/1.6 system-ui,sans-serif;box-shadow:0 3px 12px #0002}#safety-outbox[hidden]{display:none}#safety-outbox summary{cursor:pointer;font-weight:700}#safety-outbox p{margin:10px 0}#safety-outbox pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#eef3e9;padding:10px;font:inherit}#safety-outbox button{font:inherit;padding:8px 12px;margin:4px 6px 4px 0;border:0;border-radius:6px;background:#287666;color:white;cursor:pointer}#safety-outbox button:disabled{opacity:.5}#safety-outbox summary:focus-visible,#safety-outbox button:focus-visible{outline:3px solid #c97000;outline-offset:3px}';document.head.append(style);
   panel=document.createElement('details');panel.id='safety-outbox';
   const summary=document.createElement('summary');panel.append(summary);
   const explanation=document.createElement('p');explanation.setAttribute('role','status');panel.append(explanation);
   for(const [label,action] of [['未送信メモを保存',download],['もう一度送信',retry],['この端末の未送信メモを削除',()=>{
    if(active||!confirm('この端末にある、この授業の未送信メモを削除しますか？ 必要なメモは先に保存してください。'))return;
    readStored();for(const note of session.queue)forget(note);session.queue=[];rememberSession();message='';clearTimeout(timer);status('ready');
   }]]){const button=document.createElement('button');button.type='button';button.textContent=label;button.onclick=action;panel.append(button);}
   const preview=document.createElement('details'),caption=document.createElement('summary'),text=document.createElement('pre');caption.textContent='送信待ちの文章を見る';preview.append(caption,text);panel.append(preview);
   const backupLink=document.createElement('a');backupLink.textContent='保存が始まらない場合はこちら';backupLink.hidden=true;panel.append(backupLink);
   // Prevent button clicks and typing here from also reaching the game.
   for(const name of ['keydown','keyup','pointerdown','pointerup','click'])panel.addEventListener(name,e=>e.stopPropagation());
   document.body.append(panel);
  }
  panel.hidden=!session.queue.length&&!message;panel.children[0].textContent='送信待ちのメモ '+session.queue.length+'件';
  panel.children[1].textContent=(memoryOnly?'ブラウザに保存できません。この画面を閉じる前にメモを保存してください。':'未送信の文章をこのブラウザに保管しています。同じ参加リンクを開き直すと再送します。送信後は端末の保管分を削除します。')+(message?' '+message:'');
  panel.children[2].disabled=!session.queue.length;panel.children[3].disabled=active;panel.children[4].disabled=active||!session.queue.length;
  panel.children[5].children[1].textContent=backupText();
  if(backupUrl&&backupSnapshot!==backupText())clearBackup();
 }
 window.addEventListener('online',()=>schedule(100));window.addEventListener('beforeunload',e=>{if(session?.queue.length){e.preventDefault();e.returnValue='';}});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)flush();});
 window.addEventListener('storage',e=>{if(!session||!e.key?.startsWith(prefix))return;try{if(e.newValue)merge(JSON.parse(e.newValue));else{const removed=JSON.parse(e.oldValue);session.queue=session.queue.filter(n=>!same(n,removed));}rememberSession();status(session.queue.length?(memoryOnly?'pending-memory':'pending'):'sent');if(session.queue.length&&!terminal)schedule(100);}catch{}});
 return {isLesson:()=>params().has('room')||params().has('collector'),attach,queue,retry,backupText};
})();
