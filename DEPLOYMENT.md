# Going live: Firebase (database + login) and Vercel (website)

You will need: a Google account, a GitHub account (or the Vercel command line), and about 30 minutes.
Menu names in the Firebase and Vercel websites change from time to time; if a label differs slightly, look for the closest match.

## Part 1 - Firebase (live database and staff login)

1. Go to https://console.firebase.google.com and click **Create a project**. Name it, for example, `sai-srinivasa-rentals`. Google Analytics is not needed.
2. **Add a web app:** on the project home page click the web icon `</>`, give it a nickname, and register it (skip "Firebase Hosting").
   Copy the `firebaseConfig` values shown.
3. Open `firebase-config.js` in this project and replace each `YOUR_...` value with the matching value you copied.
4. **Turn on login:** Build > Authentication > Get started > Sign-in method > **Email/Password** > Enable > Save.
5. **Create staff accounts:** Authentication > Users > **Add user**. Enter an email and password for each staff member.
6. **Stop strangers creating accounts:** Authentication > Settings > User actions > untick **Enable create (sign-up)** > Save.
   This portal has no sign-up page, but without this setting anyone who finds your public settings could register themselves.
   From now on only users you add in the console can log in.
7. **Create the database:** Build > Firestore Database > **Create database**.
   - Choose a location close to you, such as `asia-south1 (Mumbai)`. **The location cannot be changed later.**
   - Choose **Production mode**.
8. **Set the security rules:** Firestore Database > **Rules** tab. Delete what is there, paste the full contents of `firestore.rules`, and click **Publish**.
   These rules let only logged-in staff read and write rentals, and block deleting orders.

## Part 2 - Try it on your computer first

Browsers block this kind of page when opened by double-clicking the file, so run a small local server in the project folder:

```
python3 -m http.server 8000
```

Open http://localhost:8000, log in with a staff account you created, create a rental, and check that it appears in
Firebase console > Firestore Database > Data > `orders`.

## Part 3 - Vercel (live website address)

### Option A: through GitHub (recommended, updates automatically)
1. Create a new repository on GitHub and upload all files in this folder.
2. Go to https://vercel.com, sign in with GitHub, click **Add New > Project**, and import the repository.
3. Framework Preset: **Other**. Leave Build Command and Output Directory empty. Click **Deploy**.
4. Vercel gives you an address like `https://your-project.vercel.app`.
   Every time you upload a change to GitHub, Vercel republishes the site.

### Option B: command line
```
npm install -g vercel
vercel          # first deploy, answer the questions
vercel --prod   # publish to the live address
```

## Part 4 - Final steps

1. **Allow your live address to log in:** Firebase console > Authentication > Settings > **Authorized domains** > Add domain.
   Add your Vercel address (for example `your-project.vercel.app`) and your own domain if you add one.
2. **Own domain (optional):** Vercel project > Settings > Domains > add your domain and follow the DNS instructions.
3. Open the live address, log in, create a test rental, and open the same address on a phone: you should see the same data.

## Good to know
- The Firebase settings in `firebase-config.js` are public by design. Your data is protected by the login and by `firestore.rules`, so do not skip steps 6 and 8.
- Data now lives in Firestore, not in the browser. Rentals you saved earlier on one computer (browser storage) are **not** moved automatically.
- Saving needs an internet connection. The portal shows a message if you are offline.
- Free Firebase and Vercel plans are normally enough for a single shop; check their current usage limits and pricing pages.
- Firebase Authentication can email password-reset links ("Forgot password?" on the login page).
- Back up your data from time to time (Firebase console > Firestore > Import/Export needs a paid plan; alternatively ask for an "export to Excel" button to be added to the portal).
