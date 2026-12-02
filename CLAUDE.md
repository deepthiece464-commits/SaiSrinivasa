# CLAUDE.md — Sri Sai Srinivasa Fancy Rental Shop Portal

## Project purpose
A small internal web portal for **Sri Sai Srinivasa Fancy Rental Shop**, a shop that rents out
fancy items (costumes, jewellery, decorations, lighting, props, etc.) to customers.
Staff use the portal to log in, record rentals (one customer, many items), search past rentals,
and mark unpaid items as paid.

## Tech stack
- Plain HTML5, CSS3 and vanilla JavaScript **ES modules**. **No build step, no npm dependencies.**
- **Database:** Firebase Firestore (live), collection `orders`. **Login:** Firebase Authentication (email + password).
- Firebase SDK v10.12.2 is loaded from the gstatic CDN by URL imports (pinned version).
- **Hosting:** Vercel as a static site (Framework Preset "Other", no build command).
- Because of ES modules the pages must be served over http(s). Locally: `python3 -m http.server 8000`
  (opening the HTML file by double-click will not work).
- Setup and go-live steps are in `DEPLOYMENT.md`.

## File map
| File | Responsibility |
|------|----------------|
| `index.html` | Login page (logo, email + password, forgot password) |
| `dashboard.html` | Main page: sidebar (Search, Create, Update), portal description, all views, update dialog |
| `styles.css` | All styling (shared by both pages) |
| `firebase-config.js` | Firebase project settings (placeholders until filled in) and `auth` / `db` exports |
| `auth.js` | Login, logout, password reset, `requireLogin()` page guard, friendly error text |
| `storage.js` | `Store` module: the only code that talks to Firestore; live in-memory copy, totals, overall status, balance |
| `app.js` | UI logic for dashboard: view switching, create form + item grid, search, update dialog |
| `firestore.rules` | Firestore security rules (paste into Firebase console) |
| `vercel.json` | Security headers for Vercel |
| `DEPLOYMENT.md` | Step-by-step Firebase + Vercel setup |
| `logo.svg` | Shop logo |

## Data model (Firestore collection `orders`, one document per rental order)
- **Order:** `rentDate, customerName, phone, email, items[], totalCost, overallStatus, balance, createdAt, createdBy, updatedAt, updatedBy`
- **Item (inside `items`):** `id, itemName, itemType, cost, quantity, status, paidDate`
- `totalCost`, `overallStatus` and `balance` are derived and recomputed by `finalize()` in `storage.js` on every save.
  `firestore.rules` checks their types, so keep rules and code in sync when the model changes.

## How data flows
- `Store.start()` opens one live listener (`onSnapshot`) on `orders` and keeps all orders in memory.
  `Store.search()` and `Store.getById()` read that copy synchronously; `Store.onChange(fn)` notifies the UI
  when anything changes, including saves made on other computers.
- `Store.addOrder()` and `Store.updateOrder()` are **async**. `updateOrder` uses a Firestore transaction.
- The UI checks `navigator.onLine` before saving and disables the button while saving (prevents duplicates).

## Business rules (do not break these)
1. **Create form – customer part:** Customer name, Phone number, Email ID (**optional**), Date items are rented.
2. **Create form – item grid:** rows of Item name, Item type, Cost, Quantity, Status (Paid/Unpaid), with an item total per row.
   The user can **add, edit and delete** item rows before submitting. At least one item is required.
3. **Item total = cost × quantity. Total cost = sum of all item totals.** Both are read-only and recalculate
   automatically on any change. Always compute through `Store.calcTotal()` / `Store.summarize()`.
4. **Overall status:** `Paid` only if **every** item is Paid; `Unpaid` if **any** item is Unpaid.
5. **Balance amount** = sum of item totals whose status is Unpaid. It is shown **only when overall status is Unpaid**.
6. **Submit saves** the order (customer + all items) to the live database through `Store.addOrder()`.
7. **Status values:** only `Paid` and `Unpaid`.
8. **Search criteria:** date rented, customer name, item type, item name — all optional, combined with AND.
   Text matches are case-insensitive and partial; item type / item name match if **any** item in the order matches.
9. **Update button is visible only for orders whose overall status is `Unpaid`.**
10. **Update dialog:** customer details (name, phone, email, date rented) are shown read-only. For existing items the user can
    edit **item name, item type, status, quantity and cost**, and can **add new items** (new rows have a Remove button until saved).
    Saved items cannot be deleted. New items get the next free id (`i3`, `i4`, …) inside the transaction in `Store.updateOrder(id, changes, newItems)`.
    Total cost, overall status and balance recalculate live.
11. **Paid date column:** when an item's status becomes `Paid`, its paid date is set to today and shown;
    an item that stays Paid keeps its original date; switching back to Unpaid clears it.
12. **Orders are never deleted** from the app (rules block it).

## Conventions
- Keep everything dependency-free (no npm, no bundler). Do not add frameworks unless the user asks.
- All Firestore access goes through `Store` in `storage.js`; all login code goes through `auth.js`.
- Escape any user-entered text before inserting into HTML (use the `esc()` helper in `app.js`).
- Keep UI text simple English; currency is Indian Rupees (₹).
- Phone numbers: 10-digit Indian mobile numbers (start with 6-9).

## Security notes
- The Firebase config values are public by design. Protection comes from login + `firestore.rules`.
- Self sign-up must stay disabled in Firebase Authentication; staff accounts are created by the owner in the console.
- Never loosen `firestore.rules` to `allow read, write: if true`.

## Possible next steps
- Print/receipt view, return-date tracking, deposit amount
- Export records to Excel/CSV and a backup routine
- Import old browser-stored (localStorage) rentals into Firestore
- Staff roles (owner vs. staff) using custom claims
