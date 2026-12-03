const DB_NAME = 'campusbook-classroom-v1';
const STORE = 'requests';
const refreshKey = 'campusbook:requests-updated';
const listeners = new Set();
let rows = [];
let ready = false;
let readError = '';
let refreshVersion = 0;
let dbPromise;
let activeDialog;
let channel;
try { channel = new BroadcastChannel(DB_NAME); } catch { /* Focus refresh is also supported. */ }

const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});
const prettyDate = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric'
});
const prettyStamp = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Taipei', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'
});
const statuses = {pending: 'Pending', approved: 'Approved', declined: 'Declined', cancelled: 'Cancelled'};
const icons = {
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M7.5 3.5v4m9-4v4M4 10h16m-12 4h2m3 0h2"/>',
  layers: '<path d="m3.5 9 8.5-5 8.5 5-8.5 5zm0 4 8.5 5 8.5-5m-17 4 8.5 5 8.5-5"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>',
  list: '<rect x="5" y="4.5" width="14" height="16" rx="2"/><path d="M9 4.5v-1h6v1M8.5 10h7m-7 4h5"/>',
  office: '<path d="m3.5 9 8.5-5 8.5 5m-16 1h15m-13 1v7m5.5-7v7m5.5-7v7m-13 2h15"/>'
};
function icon(name) { return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`; }
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c])); }
function partsNow() {
  const p = Object.fromEntries(clock.formatToParts(new Date()).map(({type,value}) => [type,value]));
  return {date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}`};
}
export function campusToday() { return partsNow().date; }
function utcDate(s) { return new Date(`${s}T12:00:00Z`); }
function isoDate(d) { return d.toISOString().slice(0,10); }
function validDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = utcDate(s);
  return Number.isFinite(d.valueOf()) && isoDate(d) === s;
}
function validTime(t) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(t); }
function minutes(t) { return Number(t.slice(0,2))*60+Number(t.slice(3)); }
function asTime(m) { return `${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`; }
function formatDate(s) { return validDate(s) ? prettyDate.format(utcDate(s)) : ''; }
function formatTime(t) { const h=Number(t.slice(0,2)); return `${h%12 || 12}:${t.slice(3)} ${h<12 ? 'AM':'PM'}`; }
function range(row) { return `${formatTime(row.start)} – ${formatTime(row.end)}`; }
function floorLabel(room) { return /^\d+$/.test(room.floor) ? `Floor ${String(room.floor).padStart(2,'0')}` : String(room.floor); }
function defaultSlot(date, start, end) {
  const now = partsNow();
  let day = validDate(date) && date >= now.date ? date : now.date;
  const floor = day === now.date ? (Math.floor(minutes(now.time)/30)+1)*30 : 0;
  // At the end of the day, suggest the next morning if no explicit time is selected.
  let from;
  if (validTime(start)) from = minutes(start);
  else if (floor > 23*60) {
    const d = utcDate(day); d.setUTCDate(d.getUTCDate()+1); day=isoDate(d); from=9*60;
  } else from=Math.max(floor,9*60);
  return {date:day, start:asTime(from), end:validTime(end) ? end : asTime(Math.min(1439,from+60))};
}
function database() {
  if (!dbPromise) dbPromise = new Promise((resolve,reject) => {
    const req = indexedDB.open(DB_NAME,1);
    req.onupgradeneeded=()=>req.result.createObjectStore(STORE,{keyPath:'id'});
    req.onsuccess=()=>{ const db=req.result; db.onversionchange=()=>{db.close(); dbPromise=undefined;}; resolve(db); };
    req.onerror=()=>reject(req.error);
    req.onblocked=()=>reject(new Error('A browser tab is still using an older version. Close it and try again.'));
  }).catch(e=>{dbPromise=undefined; throw e;});
  return dbPromise;
}
// The conflicting-slot read and the decision write share one read/write transaction across tabs.
async function transact(action) {
  const db=await database();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(STORE,action ? 'readwrite':'readonly');
    const store=tx.objectStore(STORE);
    let result, validationError;
    const reading=store.getAll();
    reading.onsuccess=()=>{
      if (!action) {result=reading.result; return;}
      try { result=action(reading.result); store.put(result); }
      catch (err) { validationError=err; tx.abort(); }
    };
    tx.oncomplete=()=>resolve(result);
    tx.onabort=()=>reject(validationError || tx.error || new Error('Could not save this change.'));
    tx.onerror=()=>{ /* The abort event includes the final transaction error. */ };
  });
}
function announce() { for (const fn of listeners) {try {fn();} catch (error) {console.error(error);}} }
async function refresh() {
  const rev=++refreshVersion;
  try { const all=await transact(); if (rev !== refreshVersion) return; rows=all; readError=''; }
  catch { if (rev !== refreshVersion) return; readError='This browser could not open the demo records. Allow site storage, then reload the page.'; }
  ready=true; announce();
}
async function change(fn) {
  let result;
  try { result=await transact(fn); }
  catch(error) { if (error instanceof RequestError) throw error; throw new RequestError('The change could not be saved. Allow site storage and try again. Your form is still here.'); }
  await refresh();
  try {channel?.postMessage('refresh'); localStorage.setItem(refreshKey,crypto.randomUUID());} catch { /* BroadcastChannel or focus still refreshes other tabs. */ }
  return result;
}
channel?.addEventListener('message',refresh);
window.addEventListener('storage',event=>{if (event.key===refreshKey) refresh();});
window.addEventListener('focus',refresh);
refresh();
export function subscribeRequests(fn) { listeners.add(fn); return ()=>listeners.delete(fn); }
export function getBookings(roomId,date) {
  return rows.filter(r=>r.room.id===String(roomId) && r.date===date && r.status==='approved')
    .map(({start,end})=>({start,end})).sort((a,b)=>a.start.localeCompare(b.start));
}
export function getRequestCount() { return rows.filter(r=>r.status==='pending'||r.status==='approved').length; }
export function getPendingCount() { return rows.filter(r=>r.status==='pending').length; }
class RequestError extends Error {}
function validateSlot(row) {
  const now=partsNow();
  if (!validDate(row.date) || !validTime(row.start) || !validTime(row.end)) throw new RequestError('Choose a valid date, start time and end time.');
  if (row.end<=row.start) throw new RequestError('Choose an end time after the start time.');
  if (row.date<now.date || (row.date===now.date && row.start<=now.time)) throw new RequestError('Choose a start time in the future. All times follow the Taipei campus clock.');
}
function checkConflict(row,all) {
  const booked=all.find(b=>b.id!==row.id && b.status==='approved' && b.room.id===row.room.id && b.date===row.date && row.start<b.end && b.start<row.end);
  if (booked) throw new RequestError(`This room is already booked from ${range(booked)}. Choose a different time or room.`);
}
function create(row) {
  return change(all=>{
    const saved=all.find(r=>r.id===row.id); if (saved) return saved;
    validateSlot(row); checkConflict(row,all);
    if (!row.purpose.length || row.purpose.length>240) throw new RequestError('Describe your activity in 1–240 characters.');
    const pending=all.find(r=>r.status==='pending' && r.room.id===row.room.id && r.date===row.date && r.start===row.start && r.end===row.end && r.purpose===row.purpose);
    if (pending) return pending;
    return {...row, status:'pending', createdAt:new Date().toISOString(), reviewNote:''};
  });
}
function decide(id,status,note='') {
  return change(all=>{
    const row=all.find(r=>r.id===id);
    if (!row) throw new RequestError('This request is no longer available.');
    if (status==='cancelled' ? !['pending','approved'].includes(row.status) : row.status!=='pending') throw new RequestError(`This request is already ${row.status}. Close this window to see the latest decision.`);
    if (status==='approved') {validateSlot(row);checkConflict(row,all);}
    return {...row,status,reviewNote:status==='cancelled' ? row.reviewNote : note.slice(0,240),changedAt:new Date().toISOString()};
  });
}
function roomMeta(room) { return [floorLabel(room),room.type].filter(Boolean).join(' · '); }
function roomSummary(room) { return `<div class="cbq-room"><span class="cbq-room-icon">${icon('layers')}</span><div><strong>${esc(room.name)}</strong><small>${esc(roomMeta(room))}</small></div></div>`; }
function statusPill(status) { return `<span class="cbq-status cbq-${status}">${statuses[status]}</span>`; }
function reference(row) {return `CB-${row.id.slice(0,8).toUpperCase()}`;}
function modal(title,content,initialFocus) {
  activeDialog?.close();
  const dialog=document.createElement('dialog'); dialog.className='cbq-dialog'; dialog.setAttribute('aria-labelledby','cbq-title');
  dialog.innerHTML=`<div class="cbq-dialog-body"><div class="cbq-dialog-head"><h2 id="cbq-title">${title}</h2><button type="button" class="cbq-icon-button" data-close aria-label="Close dialog">${icon('close')}</button></div>${content}</div>`;
  document.body.append(dialog); activeDialog=dialog;
  dialog.addEventListener('close',()=>{if (activeDialog===dialog) activeDialog=undefined; dialog.remove();},{once:true});
  dialog.addEventListener('click',e=>{if (e.target.closest('[data-close]')) dialog.close();});
  dialog.showModal();
  dialog.querySelector(initialFocus || '[data-close]')?.focus();
  return dialog;
}
function feedback(dialog,error) {const dest=dialog.querySelector('.cbq-error'); dest.textContent=error.message; dest.hidden=false; dest.focus();}
function clearError(dialog) {const dest=dialog.querySelector('.cbq-error'); dest.hidden=true; dest.textContent='';}
function errorBox() {return '<p class="cbq-error" role="alert" tabindex="-1" hidden></p>';}
function actionButton(text,other='') {return `<button class="cbq-btn cbq-primary" ${other}>${text}</button>`;}
function busy(form,state) { for (const el of form.querySelectorAll('button')) el.disabled=state; }
export function openRequest({room,date,start,end,onSaved,purpose=''}) {
  const selected={id:String(room.id),name:String(room.name),floor:String(room.floor),type:String(room.type || '')};
  const slot=defaultSlot(date,start,end);
  const id=crypto.randomUUID();
  const dialog=modal('Request a room',`${roomSummary(selected)}<form class="cbq-form">
    <label>Date <input type="date" name="date" min="${campusToday()}" value="${slot.date}" required></label>
    <div class="cbq-pair"><label>Start time<input type="time" name="start" step="60" value="${slot.start}" required></label><label>End time<input type="time" name="end" step="60" value="${slot.end}" required></label></div>
    <p class="cbq-tz">${icon('clock')} Taipei time (UTC+8)</p>
    <label>Activity or purpose<textarea name="purpose" required rows="2" maxlength="240" placeholder="e.g. Robotics team planning session">${esc(purpose)}</textarea></label>
    <p class="cbq-hint">Use a sample activity. Your request will be pending until reviewed in the office demo.</p>
    ${errorBox()}<div class="cbq-actions"><button type="button" class="cbq-btn cbq-quiet" data-close>Cancel</button>${actionButton('Submit request','type="submit"')}</div></form>`,'input[name="date"]');
  const form=dialog.querySelector('form'); let submitting=false;
  form.addEventListener('submit',async e=>{
    e.preventDefault(); if (submitting) return; submitting=true;busy(form,true);clearError(dialog);
    const data=new FormData(form);
    try {
      const row=await create({id,room:selected,date:data.get('date'),start:data.get('start'),end:data.get('end'),purpose:data.get('purpose').trim()});
      dialog.close();
      modal('Request submitted',`<div class="cbq-success-mark">${icon('check')}</div><p class="cbq-success-intro">Your request for <strong>${esc(row.room.name)}</strong> is pending review.</p><dl class="cbq-facts"><div><dt>Date</dt><dd>${formatDate(row.date)}</dd></div><div><dt>Time</dt><dd>${range(row)} · Taipei</dd></div><div><dt>Reference</dt><dd>${reference(row)}</dd></div></dl><p class="cbq-hint">Check My requests for the decision, or try reviewing it in the office demo.</p><div class="cbq-actions">${actionButton('Done','type="button" data-close')}</div>`,'button.cbq-primary');
      onSaved?.(row);
    } catch(error) {if (dialog.open) feedback(dialog,error);} finally {submitting=false;busy(form,false);}
  });
  return dialog;
}
function showReview(row) {
  const dialog=modal('Review request',`${roomSummary(row.room)}<dl class="cbq-facts"><div><dt>Requested for</dt><dd>${formatDate(row.date)}<br>${range(row)} · Taipei</dd></div><div><dt>Purpose</dt><dd>${esc(row.purpose)}</dd></div><div><dt>Submitted</dt><dd>${esc(prettyStamp.format(new Date(row.createdAt)))} · Taipei</dd></div><div><dt>Reference</dt><dd>${reference(row)}</dd></div></dl>
    <form class="cbq-form"><label>Decision note <span class="cbq-optional">(optional)</span><textarea name="note" maxlength="240" rows="2" placeholder="Add context for the student"></textarea></label>${errorBox()}<div class="cbq-actions"><button type="submit" value="declined" class="cbq-btn cbq-decline">Decline</button>${actionButton('Approve request','type="submit" value="approved"')}</div></form>`);
  const form=dialog.querySelector('form'); let saving=false;
  form.addEventListener('submit',async e=>{
    e.preventDefault(); if(saving || !e.submitter) return; const status=e.submitter.value;
    saving=true; busy(form,true); clearError(dialog);
    try {await decide(row.id,status,form.elements.note.value.trim()); dialog.close();}
    catch(error) {feedback(dialog,error);} finally {saving=false;busy(form,false);}
  });
}
function withdraw(row) {
  const dialog=modal('Cancel this request?',`<p class="cbq-success-intro">Cancel your ${esc(row.room.name)} request for ${formatDate(row.date)}, ${range(row)}?${row.status==='approved' ? ' This opens the time for another request.' : ''}</p>${errorBox()}<div class="cbq-actions"><button type="button" class="cbq-btn cbq-quiet" data-close>Keep request</button><button type="button" class="cbq-btn cbq-decline" data-confirm>Cancel request</button></div>`,'button.cbq-quiet');
  const button=dialog.querySelector('[data-confirm]'); button.addEventListener('click',async()=>{button.disabled=true;clearError(dialog);try {await decide(row.id,'cancelled');dialog.close();}catch(error){feedback(dialog,error);}finally{button.disabled=false;}});
}
function rowCard(row,office) {
  const actions=[];
  if (office && row.status==='pending') actions.push(actionButton('Review request','type="button" data-action="review"'));
  if (!office && ['pending','approved'].includes(row.status)) actions.push('<button type="button" data-action="cancel" class="cbq-btn cbq-quiet">Cancel request</button>');
  if (!office && ['declined','cancelled'].includes(row.status)) actions.push('<button type="button" data-action="again" class="cbq-btn cbq-quiet">Request again</button>');
  return `<article class="cbq-card" data-id="${esc(row.id)}"><div class="cbq-card-heading"><div><span class="cbq-room-meta">${esc(roomMeta(row.room))}</span><h3>${esc(row.room.name)}</h3></div>${statusPill(row.status)}</div><div class="cbq-schedule"><span>${icon('calendar')}${formatDate(row.date)}</span><span>${icon('clock')}${range(row)} · Taipei</span></div><p class="cbq-purpose">${esc(row.purpose)}</p>${row.reviewNote ? `<p class="cbq-note"><b>Office note</b> ${esc(row.reviewNote)}</p>` : ''}<div class="cbq-card-foot"><span>${reference(row)}</span>${actions.join('')}</div></article>`;
}
export function renderRequests(container,{office=false,onExplore}={}) {
  container.innerHTML=`<section class="cbq-page"><header class="cbq-heading"><h1>${office ? 'Office demo' : 'My requests'}</h1><p>${office ? 'Try the office review process using the requests saved in this browser.' : 'Track your room requests and review decisions in this browser.'}</p></header><div class="cbq-toolbar"><strong>${office ? 'Review queue' : 'Request history'}</strong><label><span class="cbq-filter-label">Status</span><select aria-label="Filter requests by status"><option value="all">All statuses</option>${Object.entries(statuses).map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select></label></div><div class="cbq-entries" aria-live="polite"></div></section>`;
  const area=container.querySelector('.cbq-entries'), filter=container.querySelector('select');
  const empty=(title,body,button,action)=>`<div class="cbq-empty"><span class="cbq-empty-icon">${icon(office?'office':'list')}</span><h2>${title}</h2><p>${body}</p>${button ? actionButton(button,`type="button" data-action="${action}"`) : ''}</div>`;
  function draw() {
    if (!container.contains(area)) {stop();return;}
    if (!ready) {area.innerHTML='<p class="cbq-loading">Loading requests…</p>';return;}
    if (readError) {area.innerHTML=empty('Couldn’t open requests',readError,'Try again','reload');return;}
    const relevant=rows.filter(r=>filter.value==='all'||r.status===filter.value);
    if (!relevant.length) {
      if (filter.value!=='all') area.innerHTML=empty(`No ${filter.value} requests`,'Try another status to see more requests.','Show all requests','clear');
      else area.innerHTML=empty(office?'Your review queue is empty':'No room requests yet',office?'Create a sample room request to see how an office decision reaches the student.':'Choose a room on the floor plan, then request a date and time.','Explore rooms','explore');
      return;
    }
    relevant.sort((a,b)=>office ? (Number(b.status==='pending')-Number(a.status==='pending') || a.room.name.localeCompare(b.room.name) || a.date.localeCompare(b.date) || a.start.localeCompare(b.start) || a.createdAt.localeCompare(b.createdAt)) : b.createdAt.localeCompare(a.createdAt));
    area.innerHTML=relevant.map(r=>rowCard(r,office)).join('');
  }
  function click(e) {
    const button=e.target.closest('button[data-action]'); if(!button) return;
    const command=button.dataset.action;
    if (command==='explore') {onExplore?.();return;} if (command==='clear') {filter.value='all';draw();return;}
    if (command==='reload') {refresh();return;}
    const row=rows.find(r=>r.id===button.closest('[data-id]')?.dataset.id); if(!row) return;
    if (command==='review') showReview(row); else if(command==='cancel') withdraw(row);
    else if(command==='again') openRequest({room:row.room,purpose:row.purpose});
  }
  const unsub=subscribeRequests(draw);
  function stop() {unsub();filter.removeEventListener('change',draw);area.removeEventListener('click',click);}
  filter.addEventListener('change',draw);area.addEventListener('click',click);draw();return stop;
}
