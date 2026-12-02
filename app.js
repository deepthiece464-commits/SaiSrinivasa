// Dashboard UI logic: menus, create (customer + item grid), search, update dialog.
// Data comes live from Firebase through storage.js; login through auth.js.
import { Store } from './storage.js';
import { requireLogin, logout } from './auth.js';

function $(id) { return document.getElementById(id); }

// Escape user text before putting it in HTML
function esc(s) {
  return String(s).replace(/[&<>"']/g, function (ch) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
  });
}
function money(n) { return '₹' + Number(n).toFixed(2); }

function options(values, selected, withAny) {
  var html = withAny ? '<option value="">Any</option>' : '';
  values.forEach(function (v) {
    html += '<option value="' + esc(v) + '"' + (v === selected ? ' selected' : '') + '>' + esc(v) + '</option>';
  });
  return html;
}
function setBadge(el, status) {
  if (status === 'Paid' || status === 'Unpaid') {
    el.textContent = status;
    el.className = 'badge ' + status;
  } else {
    el.textContent = '—';
    el.className = 'badge';
  }
}
function saveErrorText(ex) {
  if (ex && ex.code === 'permission-denied') {
    return 'You do not have permission to save. Please log out and log in again.';
  }
  return 'Could not save. Check your internet connection and try again.';
}
var OFFLINE_TEXT = 'You are offline. Connect to the internet and try again.';

async function main() {
  var user = await requireLogin();
  $('userEmail').textContent = user.email || '';
  document.body.classList.remove('loading');

  var ready = false;        // true after the first load from the database
  var lastCriteria = null;  // set after the first search is run

  function showError(msg) {
    var el = $('appError');
    el.textContent = msg;
    el.classList.toggle('hidden', !msg);
  }

  $('s-itemType').innerHTML = options(Store.ITEM_TYPES, '', true);

  /* ---------- Menu / view switching ---------- */
  var menuButtons = document.querySelectorAll('.menu-btn[data-view]');
  function showView(name) {
    document.querySelectorAll('.view').forEach(function (v) { v.classList.remove('active'); });
    $('view-' + name).classList.add('active');
    menuButtons.forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-view') === name);
    });
    if (name === 'update') { renderUpdateList(); }
    if (name === 'create') { $('createSuccess').textContent = ''; }
  }
  menuButtons.forEach(function (b) {
    b.addEventListener('click', function () { showView(b.getAttribute('data-view')); });
  });
  $('logoutBtn').addEventListener('click', function () { logout(); });

  /* ---------- Orders table (shared by Search and Update views) ---------- */
  function renderTable(container, orders) {
    if (!ready) {
      container.innerHTML = '<p class="empty">Loading data…</p>';
      return;
    }
    if (!orders.length) {
      container.innerHTML = '<p class="empty">No records found.</p>';
      return;
    }
    var html = '<table><thead><tr>' +
      '<th>Date rented</th><th>Customer</th><th>Phone</th><th>Items</th>' +
      '<th>Total</th><th>Balance</th><th>Status</th><th>Action</th>' +
      '</tr></thead><tbody>';
    orders.forEach(function (o) {
      var itemsText = o.items.map(function (it) {
        return esc(it.itemName) + ' × ' + esc(it.quantity) + ' (' + esc(it.status) + ')';
      }).join('<br>');
      // Update button is shown ONLY when the overall status is Unpaid
      var action = o.overallStatus === 'Unpaid'
        ? '<button type="button" class="btn small" data-update="' + esc(o.id) + '">Update</button>'
        : '';
      html += '<tr>' +
        '<td>' + esc(o.rentDate) + '</td>' +
        '<td>' + esc(o.customerName) + '</td>' +
        '<td>' + esc(o.phone) + '</td>' +
        '<td class="wrap">' + itemsText + '</td>' +
        '<td>' + money(o.totalCost) + '</td>' +
        '<td>' + (o.overallStatus === 'Unpaid' ? money(o.balance) : '—') + '</td>' +
        '<td><span class="badge ' + esc(o.overallStatus) + '">' + esc(o.overallStatus) + '</span></td>' +
        '<td>' + action + '</td>' +
        '</tr>';
    });
    html += '</tbody></table>';
    container.innerHTML = html;
  }

  /* ---------- Create: item grid ---------- */
  var itemsBody = $('c-items');

  function rowHtml(item) {
    return '<tr>' +
      '<td class="idx"></td>' +
      '<td><input type="text" class="f-name" placeholder="Item name" value="' + esc(item.itemName) + '"></td>' +
      '<td><select class="f-type">' + options(Store.ITEM_TYPES, item.itemType, false) + '</select></td>' +
      '<td><input type="number" class="f-cost" min="0" step="0.01" value="' + esc(item.cost) + '"></td>' +
      '<td><input type="number" class="f-qty" min="1" step="1" value="' + esc(item.quantity) + '"></td>' +
      '<td><select class="f-status">' + options(Store.STATUSES, item.status, false) + '</select></td>' +
      '<td class="line-total f-line">₹0.00</td>' +
      '<td><button type="button" class="btn small danger" data-del>Delete</button></td>' +
      '</tr>';
  }
  function renumber() {
    itemsBody.querySelectorAll('tr').forEach(function (tr, i) {
      tr.querySelector('.idx').textContent = i + 1;
    });
  }
  function readRows() {
    return Array.prototype.map.call(itemsBody.querySelectorAll('tr'), function (tr) {
      return {
        itemName: tr.querySelector('.f-name').value,
        itemType: tr.querySelector('.f-type').value,
        cost: tr.querySelector('.f-cost').value,
        quantity: tr.querySelector('.f-qty').value,
        status: tr.querySelector('.f-status').value
      };
    });
  }
  // Recalculate each item total, the grand total and the overall status
  function refreshCreateTotals() {
    var rows = readRows();
    var trs = itemsBody.querySelectorAll('tr');
    rows.forEach(function (r, i) {
      trs[i].querySelector('.f-line').textContent = money(Store.calcTotal(r.cost, r.quantity));
    });
    var s = Store.summarize(rows);
    $('c-total').value = s.totalCost.toFixed(2);
    setBadge($('c-overall'), rows.length ? s.overallStatus : '');
  }
  function addRow() {
    var holder = document.createElement('tbody');
    holder.innerHTML = rowHtml({ itemName: '', itemType: Store.ITEM_TYPES[0], cost: '', quantity: 1, status: 'Unpaid' });
    var tr = holder.firstElementChild;
    itemsBody.appendChild(tr);
    renumber();
    refreshCreateTotals();
    tr.querySelector('.f-name').focus();
  }

  itemsBody.addEventListener('input', refreshCreateTotals);
  itemsBody.addEventListener('change', refreshCreateTotals);
  itemsBody.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-del]');
    if (!btn) { return; }
    var tr = btn.closest('tr');
    tr.parentNode.removeChild(tr);
    renumber();
    refreshCreateTotals();
  });
  $('addItemBtn').addEventListener('click', addRow);

  function resetCreateForm() {
    $('createForm').reset();
    $('c-rentDate').value = Store.todayISO();
    itemsBody.innerHTML = '';
    addRow();
    $('createError').textContent = '';
    $('createSuccess').textContent = '';
  }
  $('createReset').addEventListener('click', resetCreateForm);

  /* ---------- Create: submit (saves to the live database) ---------- */
  $('createForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    $('createSuccess').textContent = '';
    var data = {
      customerName: $('c-customerName').value,
      phone: $('c-phone').value,
      email: $('c-email').value,
      rentDate: $('c-rentDate').value,
      items: readRows()
    };
    var err = '';
    if (!data.customerName.trim()) { err = 'Please enter the customer name.'; }
    else if (!/^[6-9]\d{9}$/.test(data.phone.trim())) { err = 'Enter a valid 10-digit mobile number.'; }
    else if (data.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim())) {
      err = 'Enter a valid email ID or leave it blank.';
    }
    else if (!data.rentDate) { err = 'Please select the date the items are rented.'; }
    else if (!data.items.length) { err = 'Add at least one item.'; }
    else {
      for (var i = 0; i < data.items.length; i++) {
        var it = data.items[i];
        var n = i + 1;
        if (!it.itemName.trim()) { err = 'Item ' + n + ': enter the item name.'; break; }
        if (it.cost === '' || !(parseFloat(it.cost) >= 0)) { err = 'Item ' + n + ': enter a valid cost.'; break; }
        if (!(parseInt(it.quantity, 10) >= 1)) { err = 'Item ' + n + ': quantity must be at least 1.'; break; }
      }
    }
    if (!err && !navigator.onLine) { err = OFFLINE_TEXT; }
    $('createError').textContent = err;
    if (err) { return; }

    data.items = data.items.map(function (it) {
      it.quantity = parseInt(it.quantity, 10);
      return it;
    });
    var btn = $('createSubmit');
    btn.disabled = true;
    btn.textContent = 'Saving…';
    try {
      var order = await Store.addOrder(data);
      resetCreateForm();
      $('createSuccess').textContent = 'Rental saved for ' + order.customerName + ' (' +
        order.items.length + ' item(s), total ' + money(order.totalCost) + ', status ' + order.overallStatus + ').';
    } catch (ex) {
      console.error(ex);
      $('createError').textContent = saveErrorText(ex);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Submit';
    }
  });

  /* ---------- Search ---------- */
  function renderSearch() {
    if (!ready) {
      $('searchCount').textContent = '';
      $('searchResults').innerHTML = '<p class="empty">Loading data…</p>';
      return;
    }
    var results = Store.search(lastCriteria || {});
    $('searchCount').textContent = results.length + ' record(s) found';
    renderTable($('searchResults'), results);
  }
  function runSearch() {
    lastCriteria = {
      date: $('s-date').value,
      customerName: $('s-customerName').value,
      itemType: $('s-itemType').value,
      itemName: $('s-itemName').value
    };
    renderSearch();
  }
  $('searchForm').addEventListener('submit', function (e) { e.preventDefault(); runSearch(); });
  $('searchClear').addEventListener('click', function () {
    $('searchForm').reset();
    runSearch();
  });

  /* ---------- Update list ---------- */
  function renderUpdateList() {
    var all = Store.search({ customerName: $('u-customerName').value });
    var unpaid = all.filter(function (o) { return o.overallStatus === 'Unpaid'; });
    renderTable($('updateResults'), unpaid);
  }
  $('u-customerName').addEventListener('input', renderUpdateList);

  /* ---------- Update dialog ---------- */
  var dialog = $('updateDialog');
  var uBody = $('u-items');
  var currentOrderId = null;

  // Existing items have a data-item id; items added in this dialog have data-new="1"
  // and can be removed again before saving (saved items are never deleted).
  function updateRowHtml(it, isNew) {
    var attrs = isNew
      ? ' data-new="1" data-paid=""'
      : ' data-item="' + esc(it.id) + '" data-paid="' + esc(it.paidDate || '') + '"';
    return '<tr' + attrs + '>' +
      '<td><input type="text" class="u-name" placeholder="Item name" value="' + esc(it.itemName) + '"></td>' +
      '<td><select class="u-type">' + options(Store.ITEM_TYPES, it.itemType, false) + '</select></td>' +
      '<td><input type="number" class="u-cost" min="0" step="0.01" value="' + esc(it.cost) + '"></td>' +
      '<td><input type="number" class="u-qty" min="1" step="1" value="' + esc(it.quantity) + '"></td>' +
      '<td><select class="u-status">' + options(Store.STATUSES, it.status, false) + '</select></td>' +
      '<td class="u-paid"></td>' +
      '<td class="line-total u-line"></td>' +
      '<td>' + (isNew ? '<button type="button" class="btn small danger" data-remove>Remove</button>' : '') + '</td>' +
      '</tr>';
  }
  function readUpdateRows() {
    return Array.prototype.map.call(uBody.querySelectorAll('tr'), function (tr) {
      return {
        id: tr.getAttribute('data-item'),
        isNew: tr.getAttribute('data-new') === '1',
        itemName: tr.querySelector('.u-name').value,
        itemType: tr.querySelector('.u-type').value,
        cost: tr.querySelector('.u-cost').value,
        quantity: tr.querySelector('.u-qty').value,
        status: tr.querySelector('.u-status').value
      };
    });
  }
  function addUpdateRow() {
    var holder = document.createElement('tbody');
    holder.innerHTML = updateRowHtml(
      { itemName: '', itemType: Store.ITEM_TYPES[0], cost: '', quantity: 1, status: 'Unpaid' }, true);
    var tr = holder.firstElementChild;
    uBody.appendChild(tr);
    refreshUpdate();
    tr.querySelector('.u-name').focus();
  }
  // Recalculate item totals, paid dates, total cost, overall status and balance
  function refreshUpdate() {
    var trs = uBody.querySelectorAll('tr');
    var rows = readUpdateRows();
    rows.forEach(function (r, i) {
      var tr = trs[i];
      tr.querySelector('.u-line').textContent = money(Store.calcTotal(r.cost, r.quantity));
      // Paid date is shown only for paid items (kept if already paid, otherwise today)
      tr.querySelector('.u-paid').textContent =
        r.status === 'Paid' ? (tr.getAttribute('data-paid') || Store.todayISO()) : '—';
    });
    var s = Store.summarize(rows);
    $('u-total').value = s.totalCost.toFixed(2);
    setBadge($('u-overall'), s.overallStatus);
    // Balance amount is shown only while the overall status is Unpaid
    $('u-balance-field').classList.toggle('hidden', s.overallStatus !== 'Unpaid');
    $('u-balance').value = s.balance.toFixed(2);
  }
  uBody.addEventListener('input', refreshUpdate);
  uBody.addEventListener('change', refreshUpdate);
  uBody.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-remove]');
    if (!btn) { return; }
    var tr = btn.closest('tr');
    tr.parentNode.removeChild(tr);
    refreshUpdate();
  });
  $('u-addItem').addEventListener('click', addUpdateRow);

  function openUpdate(id) {
    var o = Store.getById(id);
    if (!o || o.overallStatus !== 'Unpaid') { return; }
    currentOrderId = o.id;
    $('u-info').innerHTML =
      '<strong>Customer:</strong> ' + esc(o.customerName) + '<br>' +
      '<strong>Phone:</strong> ' + esc(o.phone) + '<br>' +
      (o.email ? '<strong>Email:</strong> ' + esc(o.email) + '<br>' : '') +
      '<strong>Date rented:</strong> ' + esc(o.rentDate);
    uBody.innerHTML = o.items.map(function (it) { return updateRowHtml(it, false); }).join('');
    $('updateError').textContent = '';
    refreshUpdate();
    if (typeof dialog.showModal === 'function') { dialog.showModal(); }
    else { dialog.setAttribute('open', ''); }
  }
  function closeUpdate() {
    if (typeof dialog.close === 'function') { dialog.close(); }
    else { dialog.removeAttribute('open'); }
  }

  // One click handler for Update buttons in both tables
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-update]');
    if (btn) { openUpdate(btn.getAttribute('data-update')); }
  });
  $('updateCancel').addEventListener('click', closeUpdate);

  $('updateForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    var rows = readUpdateRows();
    var err = '';
    for (var i = 0; i < rows.length; i++) {
      var ch = rows[i];
      if (!ch.itemName.trim()) { err = 'Item ' + (i + 1) + ': enter the item name.'; break; }
      if (ch.cost === '' || !(parseFloat(ch.cost) >= 0)) { err = 'Item ' + (i + 1) + ': enter a valid cost.'; break; }
      if (!(parseInt(ch.quantity, 10) >= 1)) { err = 'Item ' + (i + 1) + ': quantity must be at least 1.'; break; }
    }
    if (!err && !navigator.onLine) { err = OFFLINE_TEXT; }
    $('updateError').textContent = err;
    if (err) { return; }

    rows.forEach(function (r) { r.quantity = parseInt(r.quantity, 10); });
    var changes = rows.filter(function (r) { return !r.isNew; });   // edited existing items
    var newItems = rows.filter(function (r) { return r.isNew; });   // items added in this dialog
    var btn = $('updateSave');
    btn.disabled = true;
    btn.textContent = 'Saving…';
    try {
      await Store.updateOrder(currentOrderId, changes, newItems);
      closeUpdate();
      refreshLists();
    } catch (ex) {
      console.error(ex);
      $('updateError').textContent = saveErrorText(ex);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Save changes';
    }
  });

  /* ---------- Live data ---------- */
  function refreshLists() {
    if ($('view-update').classList.contains('active')) { renderUpdateList(); }
    if (lastCriteria) { renderSearch(); }
  }
  // Re-draw the lists whenever data changes (also when another computer saves something)
  Store.onChange(function () {
    if (ready) { refreshLists(); }
  });
  Store.start().then(function () {
    ready = true;
    showError('');
    refreshLists();
  }).catch(function (err) {
    console.error(err);
    showError(err && err.code === 'permission-denied'
      ? 'Could not load data: permission denied. Check the Firestore rules and log in again.'
      : 'Could not load data. Check your internet connection and refresh the page.');
  });

  /* ---------- Start ---------- */
  resetCreateForm();
  showView('home');
}

main();
