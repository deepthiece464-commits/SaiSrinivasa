# Sri Sai Srinivasa Fancy Rental Shop Portal

A portal to manage fancy-item rentals, with a live database (Firebase) and staff login.

## Set up and go live
Follow **DEPLOYMENT.md**: create the Firebase project, paste its settings into `firebase-config.js`,
add staff users, publish `firestore.rules`, then deploy the folder to Vercel for a live web address.

## Run on your own computer
Open a terminal in this folder and run `python3 -m http.server 8000`, then visit http://localhost:8000.
(Opening `index.html` by double-clicking will not work because the code uses modules.)
Log in with a staff account that you created in Firebase Authentication.

## Features
- **Login** with email and password (with "Forgot password?") and the shop logo.
- **Dashboard** with a left menu: **Search**, **Create**, **Update**, plus a description of the portal.
- **Create**: customer name, phone, email (optional) and the date items are rented. Add items in the grid
  (item name, type, cost, quantity, status); add, edit and delete rows. Item totals (cost × quantity), the overall total
  and the overall status (Paid only if all items are paid) update automatically. Submit saves to the live database.
- **Search**: by date rented, customer name, item type, item name. The **Update** button shows only for rentals with unpaid items.
- **Update**: shows customer details (read-only). You can edit existing items (name, type, status, quantity, cost) and add new items.
  Total cost, overall status and balance amount (while unpaid) update automatically. When an item is marked Paid, its paid date is shown.
- Changes made on one computer appear on other logged-in computers automatically.
