import { rooms, renderMap } from './maps.js';
import { roomIllustration } from './illustrations.js';
import { campusToday, getBookings, getRequestCount, openRequest, renderRequests, subscribeRequests } from './requests.js';
import { icon, applyIcons, escapeHTML } from './ui.js';

const byId = id => document.getElementById(id);
const typeIcons = { Meeting:'meeting', Lab:'lab', Art:'studio', Dance:'studio', Music:'music', Media:'media', Activity:'layers' };
const typeNames = { Meeting:'Meeting room', Lab:'Laboratory', Art:'Art studio', Dance:'Dance studio', Music:'Music space', Media:'Media space', Activity:'Activity space' };
const dateFormatter = new Intl.DateTimeFormat('en-GB', {weekday:'short', day:'numeric', month:'short', year:'numeric', timeZone:'UTC'});
const shortDateFormatter = new Intl.DateTimeFormat('en-GB', {day:'numeric', month:'short', timeZone:'UTC'});
const selection = {1:'101M', 2:'202M'};
let currentFloor = 2;
let currentDate = campusToday();
let zoom = 1;
let view = '';
let clearRequestsView;
const explorer = byId('explorer');
const bookingDate = byId('booking-date');
const mapGraphic = byId('map-graphic');
const mapScroller = byId('plan-scroll');
const search = byId('room-search');
const typeSelect = byId('room-type');
const floorCard = byId('floor-card');
const selectedRoom = () => rooms.find(room => room.id === selection[currentFloor]);
const formatDate = (formatter, value) => formatter.format(new Date(`${value}T12:00:00Z`));
const announce = text => { byId('announcement').textContent = text; };

function drawDetail() {
  const room = selectedRoom();
  const approved = getBookings(room.id,currentDate);
  const bookings = approved.length ? `<ul aria-label="Approved bookings">${approved.map(slot=>`<li>${escapeHTML(slot.start)} – ${escapeHTML(slot.end)} · Reserved</li>`).join('')}</ul>` : '<p class="schedule-empty">No approved bookings</p>';
  byId('room-detail').innerHTML = `<div class="portrait">${roomIllustration(room)}</div>
    <div class="room-info"><div class="room-identity"><span class="code">${room.id}</span><span>Room details</span></div>
    <h2>${room.name}</h2><div class="room-meta"><span>${icon('layers')}Floor ${room.floor}</span><span>${icon(typeIcons[room.type])}${typeNames[room.type]}</span></div>
    <div class="day-schedule"><h3>Schedule · ${formatDate(shortDateFormatter,currentDate)}</h3>${bookings}</div>
    <button type="button" class="request-btn" id="request-room">${icon('calendar')}Request this room</button></div>`;
  byId('request-room').addEventListener('click',()=>openRequest({room,date:currentDate,onSaved:row=>{
    currentDate=row.date;
    drawDate();drawDetail();
    announce(`Request submitted for ${room.name}.`);
  }}));
}
function drawDate() {
  bookingDate.min = campusToday();
  bookingDate.value = currentDate;
  byId('date-display').textContent = formatDate(dateFormatter,currentDate);
}
function updateZoom() {
  const expanded = floorCard.classList.contains('expanded');
  const padding = window.innerWidth < 720 ? 23 : 35;
  const roomWidth = Math.max(1, mapScroller.clientWidth - padding);
  const roomHeight = Math.max(1, mapScroller.clientHeight - (expanded ? 40 : 48));
  const imageWidth = Math.min(roomWidth,roomHeight * 1324 / 866);
  const svg = mapGraphic.querySelector('.campus-map');
  if (svg) {
    svg.style.width = `${imageWidth * zoom}px`;
    svg.style.height = `${imageWidth * zoom * 866 / 1324}px`;
    svg.style.maxHeight = 'none';
    svg.style.flexShrink = '0';
  }
  mapGraphic.style.width = `${Math.max(mapScroller.clientWidth,imageWidth * zoom + padding)}px`;
  mapGraphic.style.height = `${Math.max(mapScroller.clientHeight,imageWidth * zoom * 866 / 1324 + 45)}px`;
  byId('map-minus').disabled = zoom <= 1;
  byId('map-plus').disabled = zoom >= 3;
}
function drawMap() {
  const list = rooms.filter(r => r.floor === currentFloor);
  byId('plan-meta').textContent = `${currentFloor === 1 ? 'First' : 'Second'} floor · ${list.length} rooms to explore`;
  byId('level-stamp').textContent = `LEVEL 0${currentFloor}`;
  document.querySelectorAll('[data-floor]').forEach(btn=>btn.setAttribute('aria-pressed',String(Number(btn.dataset.floor)===currentFloor)));
  mapGraphic.innerHTML = renderMap(currentFloor,{selected:selection[currentFloor]});
  updateZoom();
}
function drawDirectory() {
  const term = search.value.toLowerCase().trim();
  const floorRooms = rooms.filter(r=>r.floor === currentFloor);
  const matches = floorRooms.filter(r=>(typeSelect.value==='all'||typeSelect.value===r.type) && `${r.name} ${r.type} ${r.id}`.toLowerCase().includes(term));
  byId('dir-total').textContent = matches.length;
  byId('room-list').innerHTML = matches.length ? matches.map(r=>{
    const selected = r.id === selection[currentFloor];
    return `<button class="room-tile" type="button" data-room="${r.id}" aria-pressed="${selected}"><span class="tile-icon">${icon(typeIcons[r.type])}</span><span class="tile-info"><strong>${r.name}</strong><small>${r.id} · Floor ${r.floor}</small></span><span class="tile-end">${icon(selected?'check':'chevronRight')}</span></button>`;
  }).join('') : '<p class="directory-empty">No rooms match these filters. <button type="button" id="clear-filters">Clear filters</button></p>';
}
function fillTypeOptions() {
  const types = [...new Set(rooms.filter(r=>r.floor===currentFloor).map(r=>r.type))].sort();
  typeSelect.innerHTML = '<option value="all">All types</option>' + types.map(t=>`<option>${t}</option>`).join('');
}
function selectRoom(id, source) {
  const room = rooms.find(r=>r.id===id && r.floor===currentFloor);
  if (!room) return;
  selection[currentFloor] = room.id;
  drawMap();drawDetail();drawDirectory();announce(`Selected ${room.name}, room ${id}.`);
  if (floorCard.classList.contains('expanded')) {
    const target = mapGraphic.querySelector(`[data-room="${id}"]`);
    target?.focus({preventScroll:true});
  } else if (source === 'directory' || (source==='map' && window.innerWidth < 721)) {
    byId('room-detail').scrollIntoView({block:'nearest',behavior:'instant'});
    byId('request-room').focus({preventScroll:true});
  } else if (source === 'keyboard') {
    mapGraphic.querySelector(`[data-room="${id}"]`)?.focus({preventScroll:true});
  }
}
function setFloor(floor) {
  if (floor === currentFloor) return;
  currentFloor=floor;zoom=1;search.value='';fillTypeOptions();drawMap();drawDirectory();drawDetail();
  mapScroller.scrollTo(0,0);announce(`Floor ${floor}, ${selectedRoom().name} selected.`);
}
function changeZoom(step) {
  const oldZoom=zoom;
  const centerX=mapScroller.scrollLeft+mapScroller.clientWidth/2, centerY=mapScroller.scrollTop+mapScroller.clientHeight/2;
  zoom=Math.max(1,Math.min(3,zoom+step));updateZoom();
  mapScroller.scrollTo(centerX*zoom/oldZoom-mapScroller.clientWidth/2,centerY*zoom/oldZoom-mapScroller.clientHeight/2);
  announce(`Zoom ${Math.round(zoom*100)} percent.`);
}
function setExpanded(on) {
  floorCard.classList.toggle('expanded',on);document.body.classList.toggle('map-open',on);
  document.querySelectorAll('.site-head,.page-intro,#room-detail,.directory,footer').forEach(el=>el.inert=on);
  if(on){floorCard.setAttribute('role','dialog');floorCard.setAttribute('aria-modal','true');floorCard.setAttribute('aria-label','Expanded campus floor plan');}
  else {for(const attr of ['role','aria-modal','aria-label'])floorCard.removeAttribute(attr);}
  const btn=byId('map-expand');btn.setAttribute('aria-label',on?'Close expanded floor plan':'Expand floor plan');btn.title=btn.getAttribute('aria-label');btn.innerHTML=icon(on?'collapse':'expand');
  zoom=1;updateZoom();mapScroller.scrollTo(0,0);btn.focus({preventScroll:true});
}
function updateCount() {
  const count=getRequestCount(), badge=byId('request-count');badge.textContent=count;badge.hidden=!count;
}
function navigate() {
  const hash=location.hash.slice(1);
  const next=hash==='requests'||hash==='office'?hash:'explore';
  if(view===next)return;
  const initial = !view;view=next;
  if(floorCard.classList.contains('expanded'))setExpanded(false);
  clearRequestsView?.(); clearRequestsView=undefined;
  const other=byId('other-view');other.hidden=view==='explore';explorer.hidden=view!=='explore';
  document.querySelectorAll('[data-nav]').forEach(a=>{if(a.dataset.nav===view)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
  document.title=`${view==='explore'?'Room explorer':view==='office'?'Office demo':'My requests'} · CampusBook`;
  if(view==='explore'){drawMap();drawDetail();}else clearRequestsView=renderRequests(other,{office:view==='office',onExplore:()=>location.hash='explore'});
  if(!initial){window.scrollTo(0,0);byId('workspace').focus({preventScroll:true});}
}
bookingDate.addEventListener('change',()=>{
  if(!bookingDate.checkValidity()||!bookingDate.value){bookingDate.reportValidity();drawDate();return;}
  currentDate=bookingDate.value;drawDate();drawDetail();
});
document.querySelectorAll('[data-floor]').forEach(b=>b.addEventListener('click',()=>setFloor(Number(b.dataset.floor))));
mapGraphic.addEventListener('click',e=>{const room=e.target.closest('[data-room]');if(room)selectRoom(room.dataset.room,'map');});
mapGraphic.addEventListener('keydown',e=>{const room=e.target.closest('[data-room]');if(room && ['Enter',' '].includes(e.key)){e.preventDefault();selectRoom(room.dataset.room,'keyboard');}});
byId('room-list').addEventListener('click',e=>{
  const room=e.target.closest('[data-room]');if(room)selectRoom(room.dataset.room,'directory');
  else if(e.target.closest('#clear-filters')){typeSelect.value='all';search.value='';drawDirectory();search.focus();}
});
byId('map-minus').addEventListener('click',()=>changeZoom(-.5));byId('map-plus').addEventListener('click',()=>changeZoom(.5));byId('map-expand').addEventListener('click',()=>setExpanded(!floorCard.classList.contains('expanded')));
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&floorCard.classList.contains('expanded'))setExpanded(false);});
search.addEventListener('input',drawDirectory);typeSelect.addEventListener('change',drawDirectory);
window.addEventListener('hashchange',navigate);window.addEventListener('resize',updateZoom);
new ResizeObserver(()=>{if(view==='explore')updateZoom();}).observe(mapScroller);
applyIcons();drawDate();fillTypeOptions();drawDirectory();navigate();updateCount();
subscribeRequests(()=>{updateCount();if(view==='explore')drawDetail();});
