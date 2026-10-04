export const answerKey = row => JSON.stringify([row.uid, row.id]);
export const incomplete = row => !row.reason?.trim() || !row.improvement?.trim();

export function selectAnswers(rows, selected = '', options = {}) {
 const active = rows.filter(row => !row.deleted);
 const counts = new Map();
 for (const row of active) counts.set(row.label, (counts.get(row.label) || 0) + 1);
 // Keep a selected category even when its last answer is retracted.
 if (selected && !counts.has(selected)) counts.set(selected, 0);
 return {
  total: active.length,
  categories: [...counts].sort(([a], [b]) => a.localeCompare(b, 'ja')),
  visible: active.filter(row => (!selected || row.label === selected)
   && (!options.classroom || row.classroom === options.classroom)
   && (!options.number || row.number === options.number)
   && (options.state !== 'incomplete' || incomplete(row))
   && (options.state !== 'new' || options.newKeys?.has(answerKey(row))))
 };
}

export function createUpdateTracker() {
 let previous = new Map(), initialized = false;
 const newKeys = new Set();
 return {
  newKeys,
  update(rows) {
   const current = new Map();
   for (const row of rows) {
    const key = answerKey(row);
    const signature = JSON.stringify([row.classroom, row.number, row.label, row.place, row.reason, row.improvement, row.revision, row.deleted]);
    current.set(key, signature);
    if (row.deleted) newKeys.delete(key);
    else if (initialized && previous.get(key) !== signature) newKeys.add(key);
   }
   for (const key of newKeys) if (!current.has(key)) newKeys.delete(key);
   previous = current; initialized = true;
  },
  markRead() { newKeys.clear(); },
  reset() { previous.clear(); newKeys.clear(); initialized = false; }
 };
}

export function createAnswerView(root = document) {
 const $ = id => root.getElementById(id);
 const hazard = $('hazardFilter'), classroom = $('classFilter'), number = $('numberFilter'), state = $('answerStateFilter');
 const tracker = createUpdateTracker(), deviceLabels = new Map();
 let rows = [], devices = 0;
 function deviceLabel(uid) {
  if (!deviceLabels.has(uid)) deviceLabels.set(uid, '端末' + (deviceLabels.size + 1));
  return deviceLabels.get(uid);
 }
 function choices(select, entries, all) {
  const selected = select.value;
  select.replaceChildren();
  if (selected && !entries.some(([value]) => value === selected)) entries.push([selected, selected + '（0件）']);
  for (const [value, label] of [['', all], ...entries]) {
   const option = root.createElement('option'); option.value = value; option.textContent = label; select.append(option);
  }
  select.value = selected;
 }
 function render() {
  const active = rows.filter(row => !row.deleted);
  const options = {classroom: classroom.value, number: number.value, state: state.value, newKeys: tracker.newKeys};
  const view = selectAnswers(rows, hazard.value, options);
  choices(hazard, view.categories.map(([label, count]) => [label, `${label}（${count}件）`]), `すべての種類（${view.total}件）`);
  const classes = [...new Set(active.map(row => row.classroom))].sort((a, b) => a.localeCompare(b, 'ja', {numeric: true}));
  choices(classroom, classes.map(value => [value, value]), 'すべての組');
  const numbers = [...new Set(active.filter(row => !classroom.value || row.classroom === classroom.value).map(row => row.number))]
   .sort((a, b) => a.localeCompare(b, 'ja', {numeric: true}));
  choices(number, numbers.map(value => [value, value + '番']), 'すべての番号');
  $('rows').replaceChildren();
  for (const row of view.visible) {
   const tr = root.createElement('tr'), key = answerKey(row);
   tr.className = tracker.newKeys.has(key) ? 'new-answer' : '';
   const badges = [tracker.newKeys.has(key) ? '新着・更新' : '', !row.reason.trim() ? '理由が未記入' : '', !row.improvement.trim() ? '改善案が未記入' : ''].filter(Boolean);
   for (const text of [row.classroom + ' ' + row.number + '番\n' + deviceLabel(row.uid), row.label + ' ／ ' + row.place, row.reason, row.improvement, badges.join('\n') || '記入済み']) {
    const td = root.createElement('td'); td.textContent = text.slice(0, 1200); tr.append(td);
   }
   $('rows').append(tr);
  }
  $('count').textContent = `${view.visible.length}件を表示 ／ 全${view.total}件・${devices}端末`;
  $('answerSummary').textContent = `新着・更新 ${tracker.newKeys.size}件 ／ 未記入のある指摘 ${active.filter(incomplete).length}件`;
  $('markRead').disabled = tracker.newKeys.size === 0;
  $('empty').hidden = view.visible.length > 0;
  $('empty').textContent = active.length ? '条件に合う回答はありません。' : '回答を待っています。';
 }
 hazard.onchange = number.onchange = state.onchange = render;
 classroom.onchange = () => { number.value = ''; render(); };
 $('markRead').onclick = () => { tracker.markRead(); render(); };
 $('resetFilters').onclick = () => { hazard.value = classroom.value = number.value = state.value = ''; render(); };
 return {
  deviceLabel,
  update(nextRows, deviceCount) { rows = nextRows; devices = deviceCount; for (const row of rows) deviceLabel(row.uid); tracker.update(rows); render(); },
  reset() { hazard.value = classroom.value = number.value = state.value = ''; rows = []; devices = 0; deviceLabels.clear(); tracker.reset(); render(); }
 };
}
