// Data layer: the only place that talks to the live database (Firebase Firestore).
// Collection "orders", one document per rental order:
//   order: { rentDate, customerName, phone, email, items[], totalCost, overallStatus, balance, ... }
//   item : { id, itemName, itemType, cost, quantity, status, paidDate }
// All orders are kept in memory and kept in sync live with the database,
// so search() and getById() are instant; writes (addOrder / updateOrder) are async.
import { db, auth } from "./firebase-config.js";
import {
  collection,
  doc,
  addDoc,
  query,
  orderBy,
  onSnapshot,
  runTransaction,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

export const Store = (function () {
  var COLLECTION = "orders";

  var ITEM_TYPES = ["Costume", "Jewellery", "Decoration", "Lighting", "Furniture", "Props", "Footwear", "Other"];
  var STATUSES = ["Paid", "Unpaid"];

  var cache = [];
  var listeners = [];
  var readyPromise = null;
  var ready = false;

  function round2(n) { return Math.round(n * 100) / 100; }

  // Item total = cost * quantity (rounded to 2 decimals)
  function calcTotal(cost, quantity) {
    var c = parseFloat(cost);
    var q = parseFloat(quantity);
    if (isNaN(c) || isNaN(q)) { return 0; }
    return round2(c * q);
  }

  // Totals for a list of items (works with raw form values too).
  // overallStatus: Paid only if every item is Paid, otherwise Unpaid.
  // balance: sum of item totals that are still Unpaid.
  function summarize(items) {
    var total = 0;
    var balance = 0;
    var allPaid = items.length > 0;
    items.forEach(function (it) {
      var line = calcTotal(it.cost, it.quantity);
      total += line;
      if (it.status !== "Paid") {
        balance += line;
        allPaid = false;
      }
    });
    return {
      totalCost: round2(total),
      balance: round2(balance),
      overallStatus: allPaid ? "Paid" : "Unpaid"
    };
  }

  function finalize(order) {
    var s = summarize(order.items);
    order.totalCost = s.totalCost;
    order.balance = s.balance;
    order.overallStatus = s.overallStatus;
    return order;
  }

  function todayISO() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + m + "-" + day;
  }

  function who() {
    return (auth && auth.currentUser && auth.currentUser.email) || "";
  }

  /* ---------- Live sync ---------- */

  // Start listening to the database. Resolves after the first load; rejects if it fails.
  function start() {
    if (readyPromise) { return readyPromise; }
    readyPromise = new Promise(function (resolve, reject) {
      var first = true;
      var q = query(collection(db, COLLECTION), orderBy("rentDate", "desc"));
      onSnapshot(q, function (snap) {
        cache = snap.docs.map(function (d) {
          var o = d.data();
          o.id = d.id;
          return o;
        });
        ready = true;
        listeners.forEach(function (fn) {
          try { fn(); } catch (e) { console.error(e); }
        });
        if (first) { first = false; resolve(); }
      }, function (err) {
        if (first) { first = false; reject(err); }
        else { console.error(err); }
      });
    });
    return readyPromise;
  }

  // fn is called whenever the data changes (including changes from other computers).
  function onChange(fn) { listeners.push(fn); }

  function isReady() { return ready; }

  /* ---------- Writes ---------- */

  // data: { customerName, phone, email, rentDate, items: [{itemName, itemType, cost, quantity, status}] }
  async function addOrder(data) {
    var today = todayISO();
    var items = data.items.map(function (it, i) {
      return {
        id: "i" + (i + 1),
        itemName: it.itemName.trim(),
        itemType: it.itemType,
        cost: Number(it.cost),
        quantity: Number(it.quantity),
        status: it.status,
        paidDate: it.status === "Paid" ? today : ""
      };
    });
    var order = finalize({
      rentDate: data.rentDate,
      customerName: data.customerName.trim(),
      phone: data.phone.trim(),
      email: (data.email || "").trim(),
      items: items
    });
    var ref = await addDoc(collection(db, COLLECTION), Object.assign({}, order, {
      createdAt: serverTimestamp(),
      createdBy: who()
    }));
    order.id = ref.id;
    return order;
  }

  // changes: [{ id (item id), itemName, itemType, status, quantity, cost }]
  // Existing items can have their name, type, status, quantity and cost changed.
  // When an item becomes Paid its paid date is set to today; an item that stays Paid
  // keeps its date; Unpaid clears it.
  function applyChanges(order, changes) {
    changes.forEach(function (ch) {
      order.items.forEach(function (it) {
        if (it.id !== ch.id) { return; }
        var was = it.status;
        if (typeof ch.itemName === "string" && ch.itemName.trim()) { it.itemName = ch.itemName.trim(); }
        if (ch.itemType) { it.itemType = ch.itemType; }
        it.status = ch.status;
        it.quantity = Number(ch.quantity);
        it.cost = Number(ch.cost);
        if (it.status === "Paid") {
          if (was !== "Paid" || !it.paidDate) { it.paidDate = todayISO(); }
        } else {
          it.paidDate = "";
        }
      });
    });
  }

  // Runs as a database transaction so two people editing the same rental
  // cannot overwrite each other's changes by accident.
  // changes: edits to existing items (see applyChanges).
  // newItems: [{ itemName, itemType, cost, quantity, status }] added to the order.
  function updateOrder(id, changes, newItems) {
    var ref = doc(db, COLLECTION, id);
    return runTransaction(db, async function (tx) {
      var snap = await tx.get(ref);
      if (!snap.exists()) { throw new Error("Rental not found."); }
      var order = snap.data();
      order.id = id;
      applyChanges(order, changes);

      // New items get the next free id ("i3", "i4", ...) based on the latest saved data.
      var maxN = 0;
      order.items.forEach(function (it) {
        var n = parseInt(String(it.id).replace(/\D/g, ""), 10);
        if (n > maxN) { maxN = n; }
      });
      (newItems || []).forEach(function (ni) {
        maxN += 1;
        order.items.push({
          id: "i" + maxN,
          itemName: ni.itemName.trim(),
          itemType: ni.itemType,
          cost: Number(ni.cost),
          quantity: Number(ni.quantity),
          status: ni.status,
          paidDate: ni.status === "Paid" ? todayISO() : ""
        });
      });
      finalize(order);
      tx.update(ref, {
        items: order.items,
        totalCost: order.totalCost,
        balance: order.balance,
        overallStatus: order.overallStatus,
        updatedAt: serverTimestamp(),
        updatedBy: who()
      });
      return order;
    });
  }

  /* ---------- Reads (from the live in-memory copy) ---------- */

  function getById(id) {
    return cache.filter(function (o) { return o.id === id; })[0] || null;
  }

  function contains(hay, needle) {
    return String(hay).toLowerCase().indexOf(String(needle).trim().toLowerCase()) !== -1;
  }

  // criteria: { date, customerName, itemType, itemName } - all optional, combined with AND.
  // itemType / itemName match if ANY item in the order matches.
  function search(criteria) {
    var c = criteria || {};
    return cache
      .filter(function (o) {
        if (c.date && o.rentDate !== c.date) { return false; }
        if (c.customerName && !contains(o.customerName, c.customerName)) { return false; }
        if (c.itemType && !o.items.some(function (it) { return it.itemType === c.itemType; })) { return false; }
        if (c.itemName && !o.items.some(function (it) { return contains(it.itemName, c.itemName); })) { return false; }
        return true;
      })
      .sort(function (a, b) { return a.rentDate < b.rentDate ? 1 : a.rentDate > b.rentDate ? -1 : 0; });
  }

  return {
    ITEM_TYPES: ITEM_TYPES,
    STATUSES: STATUSES,
    calcTotal: calcTotal,
    summarize: summarize,
    todayISO: todayISO,
    start: start,
    onChange: onChange,
    isReady: isReady,
    addOrder: addOrder,
    updateOrder: updateOrder,
    getById: getById,
    search: search
  };
})();
