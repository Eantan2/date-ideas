'use strict';

// Restaurants: places you want to eat at, kept separate from date ideas.
// (Uses helpers from app.js and extras.js. They run later, after app.js has loaded.)

let restaurants = [];
let restaurantsReady = true; // false until supabase-restaurants.sql has been run
const noRestFilters = () => ({ cuisine: '', cost: '', neighborhood: '', reservation: '', sort: '' });
let restFilters = noRestFilters();

const CUISINES = [
  ['African', '🍲'], ['American', '🍔'], ['Argentinian', '🥩'], ['Bakery', '🥖'],
  ['BBQ', '🍖'], ['Boba & tea', '🧋'], ['Brazilian', '🍖'], ['Breakfast & brunch', '🥞'],
  ['Burgers', '🍔'], ['Cafe', '☕'], ['Cajun & Creole', '🦐'], ['Caribbean', '🥥'],
  ['Chinese', '🥟'], ['Cuban', '🥪'], ['Deli & sandwiches', '🥪'], ['Dessert', '🍰'],
  ['Ethiopian', '🫓'], ['Filipino', '🍢'], ['French', '🥐'], ['Fried chicken', '🍗'],
  ['German', '🥨'], ['Greek', '🥙'], ['Hawaiian', '🍍'], ['Hot pot', '🫕'],
  ['Ice cream', '🍦'], ['Indian', '🍛'], ['Italian', '🍝'], ['Japanese', '🍣'],
  ['Korean', '🍲'], ['Mediterranean', '🫒'], ['Mexican', '🌮'], ['Middle Eastern', '🧆'],
  ['Peruvian', '🐟'], ['Pizza', '🍕'], ['Ramen & noodles', '🍜'], ['Seafood', '🦞'],
  ['Soul food', '🍗'], ['Spanish', '🥘'], ['Steakhouse', '🥩'], ['Sushi', '🍣'],
  ['Taiwanese', '🧋'], ['Thai', '🍜'], ['Turkish', '🥙'], ['Vegetarian & vegan', '🥗'],
  ['Vietnamese', '🍜'], ['Wine bar & tapas', '🍷'],
];
const PRICES = [['$', '$ · under $15 each'], ['$$', '$$ · $15 to $30 each'], ['$$$', '$$$ · $30 to $60 each'], ['$$$$', '$$$$ · over $60 each']];
const RESERVE = { needed: 'Reservation needed', recommended: 'Reservation recommended', no: 'No reservation needed' };

function normalizeRestaurant(r) {
  return { title: '', cuisine: '', cost: '', hours: '', address: '', neighborhood: '', reservation: '', createdAt: Date.now(), ...r };
}
const saveRestaurant = (r, base) => saveRow('restaurants', r, base);
const cuisineIcon = (c) => (CUISINES.find(([n]) => n === c) || [])[1] || '🍽️';

const RESTAURANT_SETUP = 'Restaurants need one quick setup step.<br>Run <b>supabase-restaurants.sql</b> in Supabase.';

// ---------- list ----------
function visibleRestaurants() {
  const f = restFilters;
  const byCost = (r) => (r.cost ? r.cost.length : Infinity);
  const sorters = { cost: (a, b) => cmp(byCost(a), byCost(b)), title: (a, b) => a.title.localeCompare(b.title) };
  return restaurants
    .filter((r) => !f.cuisine || sameText(r.cuisine, f.cuisine))
    .filter((r) => !f.neighborhood || sameText(r.neighborhood, f.neighborhood))
    .filter((r) => !f.reservation || r.reservation === f.reservation)
    .filter((r) => !f.cost || !r.cost || r.cost.length <= f.cost.length)
    .filter((r) => !query || [r.title, r.cuisine, r.neighborhood, r.address].join(' ').toLowerCase().includes(query))
    .sort(sorters[f.sort] || ((a, b) => b.createdAt - a.createdAt));
}

function restaurantCardHtml(r) {
  return `<div class="card ${colorOf(r.id)}" data-eid="${esc(r.id)}">
    <div class="card-top">
      <div class="card-body">
        <div class="card-title">${esc(r.title)}</div>
        ${r.neighborhood ? `<div class="card-sub">📍 ${esc(r.neighborhood)}</div>` : ''}
      </div>
      <div class="thumb">${cuisineIcon(r.cuisine)}</div>
    </div>
    <div>${[r.cost, r.cuisine].filter(Boolean).map((t) => `<span class="chip">${esc(t)}</span>`).join('')}</div>
  </div>`;
}

function restaurantListHtml() {
  if (!restaurantsReady) return emptyBox('oops', 'One more step', RESTAURANT_SETUP);
  const list = visibleRestaurants();
  if (list.length) return list.map(restaurantCardHtml).join('');
  if (restaurants.length) return emptyBox('empty', 'Nothing found', 'Try another search, or reset your filters.');
  return emptyBox('empty', 'No restaurants yet', 'Tap the + button to add a place you want to try.');
}

// ---------- filter screen ----------
// Every different value saved in a field, A to Z. "downtown" and "Downtown" count as one.
const sameText = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
function savedValues(key) {
  const out = [];
  restaurants.forEach((r) => { if (r[key] && !out.some((v) => sameText(v, r[key]))) out.push(r[key]); });
  return out.sort((a, b) => a.localeCompare(b));
}
// If the last place with a chosen cuisine or neighborhood is gone, that filter is cleared.
function tidyRestFilters() {
  if (!loaded) return;
  ['cuisine', 'neighborhood'].forEach((k) => {
    if (restFilters[k] && !savedValues(k).some((v) => sameText(v, restFilters[k]))) restFilters[k] = '';
  });
}
function showRestaurantFilters() {
  const f = restFilters;
  const opt = (v, label, cur) => `<option value="${esc(v)}" ${sameText(cur, v) ? 'selected' : ''}>${esc(label)}</option>`;
  const menu = (key, label, opts) => `<div class="field"><label for="rf-${key}">${label}</label><select id="rf-${key}" data-key="${key}">${opts.map(([v, l]) => opt(v, l, f[key])).join('')}</select></div>`;
  const countText = () => {
    const n = visibleRestaurants().length;
    return `Show ${n} restaurant${n === 1 ? '' : 's'}`;
  };
  openSheet(
    `<div class="sheet-head">
       <button class="link" data-act="reset">Reset</button>
       <strong>Filter</strong>
       <button class="link strong" data-act="close">Done</button>
     </div>
     <div class="sheet-body">
       <div id="filterForm">
         ${menu('cuisine', 'Cuisine', [['', 'Any'], ...savedValues('cuisine').map((c) => [c, `${cuisineIcon(c)} ${c}`])])}
         ${menu('cost', 'Cost', [['', 'Any'], ['$', '$ only'], ['$$', 'Up to $$'], ['$$$', 'Up to $$$']])}
         ${menu('neighborhood', 'Neighborhood', [['', 'Any'], ...savedValues('neighborhood').map((h) => [h, h])])}
         ${menu('reservation', 'Reservations', [['', 'Any'], ['no', 'No reservation needed'], ['recommended', 'Recommended'], ['needed', 'Needed']])}
         ${menu('sort', 'Sort by', [['', 'Newest first'], ['cost', 'Cheapest first'], ['title', 'Name A–Z']])}
       </div>
       <p class="hint">Places with no cost added still show up when you filter by cost.</p>
       <button class="btn" data-act="close" id="showBtn">${countText()}</button>
     </div>`,
    {
      close: closeSheet,
      reset: () => {
        restFilters = noRestFilters();
        renderList();
        showRestaurantFilters();
      },
    }
  );
  $('#filterForm').addEventListener('change', (e) => {
    const key = e.target.dataset.key;
    if (!key) return;
    restFilters[key] = e.target.value;
    renderList();
    $('#showBtn').textContent = countText();
  });
}

// ---------- one restaurant ----------
function showRestaurant(id) {
  const r = restaurants.find((x) => x.id === id);
  if (!r) return closeSheet();
  const mapQuery = r.address ? `${r.title}, ${r.address}` : r.neighborhood ? `${r.title}, ${r.neighborhood}` : r.title;
  const row = (label, value) => `<div class="sec">${label}</div><p class="pre">${value ? esc(value) : '<span class="hint">Not added yet</span>'}</p>`;
  openSheet(
    `<div class="sheet-head">
       <button class="link" data-act="close">‹ Back</button>
       <button class="link strong" data-act="edit">Edit</button>
     </div>
     <div class="sheet-body">
       <h2 class="detail-title">${esc(r.title)}</h2>
       <div>${r.cost ? `<span class="chip">${esc(r.cost)}</span>` : ''}${r.cuisine ? `<span class="chip">${cuisineIcon(r.cuisine)} ${esc(r.cuisine)}</span>` : ''}</div>
       ${row('Location', [r.neighborhood, r.address].filter(Boolean).join('\n'))}
       <p style="margin:6px 0 0"><a class="maplink" href="https://maps.apple.com/?q=${encodeURIComponent(mapQuery)}" target="_blank" rel="noopener noreferrer">🗺️ Open in Maps</a></p>
       ${row('Hours', r.hours)}
       ${row('Reservations', RESERVE[r.reservation])}
       <button class="btn danger" style="margin-top:28px" data-act="del">Delete restaurant</button>
     </div>`,
    {
      close: closeSheet,
      edit: () => showRestaurantForm(id),
      del: async (b) => {
        if (!confirm('Delete this restaurant?')) return;
        try {
          await busy(b, 'Deleting…', () => deleteRow('restaurants', id));
        } catch (e) {
          return toast(errText('delete', e), true);
        }
        restaurants = restaurants.filter((x) => x.id !== id);
        renderList();
        closeSheet();
      },
    }
  );
}

// ---------- add / edit ----------
// The menu: the usual cuisines plus any you typed in before.
function cuisineChoices() {
  const usual = CUISINES.map(([n]) => n);
  return [...usual, ...savedValues('cuisine').filter((c) => !usual.some((n) => sameText(n, c)))].sort((a, b) => a.localeCompare(b));
}
function showRestaurantForm(id) {
  const rec = id ? restaurants.find((x) => x.id === id) : null;
  const openSnap = rec ? clone(rec) : null; // how it looked when this form opened
  const cur = rec || normalizeRestaurant({});
  const opt = (v, label, on) => `<option value="${esc(v)}" ${on ? 'selected' : ''}>${esc(label)}</option>`;
  openSheet(
    `<div class="sheet-head">
       <button class="link" data-act="cancel">Cancel</button>
       <strong>${rec ? 'Edit restaurant' : 'New restaurant'}</strong>
       <button class="link strong" data-act="save">Save</button>
     </div>
     <div class="sheet-body">
       <div class="field"><label for="f-title">Name *</label>
         <input type="text" id="f-title" value="${esc(cur.title)}" placeholder="Restaurant name"></div>
       <div class="field"><label for="e-cuisine">Cuisine</label>
         <div class="combo" id="cuisineBox">
           <input type="text" id="e-cuisine" value="${esc(cur.cuisine)}" placeholder="Pick one or type your own" autocomplete="off" autocorrect="off">
           <button type="button" class="combo-btn" data-act="cuisinemenu" aria-label="Show all cuisines">▾</button>
           <div class="combo-menu hidden" id="cuisineMenu"></div>
         </div></div>
       <div class="field"><label for="e-cost">Cost</label>
         <select id="e-cost">${opt('', 'Not sure yet', !cur.cost)}${PRICES.map(([v, l]) => opt(v, l, v === cur.cost)).join('')}</select></div>
       <div class="field"><label for="e-hood">Neighborhood</label>
         <input type="text" id="e-hood" value="${esc(cur.neighborhood)}" placeholder="Downtown"></div>
       <div class="field"><label for="f-address">Address</label>
         <input type="text" id="f-address" value="${esc(cur.address)}" placeholder="123 Main St">
         <button type="button" class="link" style="padding:8px 0 0" data-act="lookup">🔎 Look up address</button>
         <div id="lookupBox"></div>
         <p class="hint" style="margin-top:2px">Lookup sends what you typed to OpenStreetMap, a free map service. Only when you tap it.</p></div>
       <div class="field"><label for="e-hours">Hours</label>
         <textarea id="e-hours" placeholder="Tue to Sun, 5pm to 10pm&#10;Closed Monday">${esc(cur.hours)}</textarea></div>
       <div class="field"><label for="e-res">Do you need a reservation?</label>
         <select id="e-res">${opt('', 'Not sure yet', !cur.reservation)}${opt('needed', 'Yes, needed', cur.reservation === 'needed')}${opt('recommended', 'Recommended', cur.reservation === 'recommended')}${opt('no', 'No, just walk in', cur.reservation === 'no')}</select></div>
       <div class="error" id="formError"></div>
     </div>`,
    {
      cancel: () => (rec ? showRestaurant(id) : closeSheet()),
      cuisinemenu: () => ($('#cuisineMenu').classList.contains('hidden') ? openMenu('') : closeMenu()),
      pickcuisine: (b) => {
        $('#e-cuisine').value = b.dataset.c;
        closeMenu();
      },
      lookup: (b) => runLookup(b),
      pickaddr: (b) => {
        $('#f-address').value = b.dataset.a;
        $('#lookupBox').innerHTML = '';
      },
      save: (b) =>
        busy(b, 'Saving…', async () => {
          const err = $('#formError');
          err.textContent = '';
          const title = $('#f-title').value.trim();
          if (!title) return (err.textContent = 'Please add a name.');
          // "italian" typed by hand becomes the same "Italian" as in the menu
          const typed = $('#e-cuisine').value.trim();
          const cuisine = cuisineChoices().find((n) => sameText(n, typed)) || typed.charAt(0).toUpperCase() + typed.slice(1);
          const item = rec || { id: uid(), createdAt: Date.now() };
          const snap = clone(item);
          Object.assign(item, {
            title,
            cuisine,
            cost: $('#e-cost').value,
            neighborhood: $('#e-hood').value.trim(),
            address: $('#f-address').value.trim(),
            hours: $('#e-hours').value.trim(),
            reservation: $('#e-res').value,
          });
          const token = sheetToken;
          try {
            await saveRestaurant(item, openSnap || undefined);
          } catch (e) {
            if (rec) {
              Object.keys(item).forEach((k) => delete item[k]);
              Object.assign(item, snap);
            }
            return (err.textContent = errText('save', e) + ' Your changes are still here.');
          }
          if (!rec && !restaurants.some((x) => x.id === item.id)) restaurants.push(item);
          renderList();
          if (sheetToken === token) rec ? showRestaurant(item.id) : closeSheet();
        }),
    }
  );
  // The cuisine box: tap it (or the arrow) for the whole menu, or type to narrow the menu down.
  function closeMenu() { $('#cuisineMenu').classList.add('hidden'); }
  function openMenu(text) {
    const t = text.trim().toLowerCase();
    const list = cuisineChoices().filter((n) => n.toLowerCase().includes(t));
    $('#cuisineMenu').innerHTML =
      list.map((n) => `<button type="button" data-act="pickcuisine" data-c="${esc(n)}">${cuisineIcon(n)} ${esc(n)}</button>`).join('') ||
      `<p class="hint">Not in the menu. “${esc(text.trim())}” will be added when you save.</p>`;
    $('#cuisineMenu').scrollTop = 0;
    $('#cuisineMenu').classList.remove('hidden');
  }
  $('#e-cuisine').addEventListener('focus', () => openMenu(''));
  $('#e-cuisine').addEventListener('input', (e) => openMenu(e.target.value));
  $('#e-cuisine').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === 'Escape') closeMenu(); });
  const outside = (e) => { if (!e.target.closest('#cuisineBox')) closeMenu(); };
  $('.sheet-body', $('#sheetInner')).addEventListener('click', outside);
  $('.sheet-body', $('#sheetInner')).addEventListener('focusin', outside);
}
