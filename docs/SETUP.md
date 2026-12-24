# Setting up The Match

Separate from Couple Hub in every way: its own repository, sheet, server and PINs.

## 1. The server (Google, free)
Everything lives in one Google Drive folder called **The Match**: one private sheet, with the server code inside it.

1. `cd backend && npx clasp create-script --type sheets --title "The Match"`, restore `appsscript.json`, then
   `npx clasp push -f && npx clasp create-deployment`. Check first with `clasp show-authorized-user`.
2. Open the sheet (this makes its tabs), then choose The Match > Turn on and allow it. It can only open this one sheet.
3. In the **People** tab, put the three names. Send each person their invite link: they choose their own PIN.
   Forgot a PIN? Click their row, then The Match > New invite link.

4. `appsscript.json` asks for "connect to an external service" (sending notifications) and "run when you are not present" (the evening
   check, which Turn on starts). If you ever add
   another permission there: `clasp push -f`, then The Match > Turn on in the sheet, and only then `clasp redeploy`.
   The other way round, the app stops until the permission is allowed.

After changing the server code: `npx clasp push -f && npx clasp redeploy <deployment id>`. The address stays the same.

## 2. The app (GitHub Pages, free)
1. Make a public repository and push this folder to `main`.
2. Settings > Pages > Source: **GitHub Actions**.
3. Settings > Secrets and variables > Actions > **Variables**: add `VITE_API_URL` with the `/exec` address.
   Without it the app still works, but on one device only and without signing in.
4. Run the "Deploy front end" action again.

## 3. On each device
- **iPhone:** open the address in Safari, Share > Add to Home Screen, then add decks inside that app.
  Decks added in Safari itself do not carry over.
- **Windows or Mac:** open it in Chrome or Edge and choose Install.
- Library > Choose file > pick the `.apkg`. On iPhone, download it fully in the Files app first.

## Trying it on this Mac
    npm --prefix frontend install
    node backend/tests/mockServer.js                                  (PINs 1111 and 2222; person 3 has an invite)
    VITE_API_URL=http://localhost:8788 npm --prefix frontend run dev
    npm test
