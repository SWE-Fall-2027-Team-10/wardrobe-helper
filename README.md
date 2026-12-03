# Wardrobe Maker

**Software Engineering Project, Georgia State University, Fall 2026 (Team 10)**

Wardrobe Maker is a mobile app that gives users one place to catalog the clothes they own, build and save outfits, search stores for new pieces, share outfits with other users, and get AI styling help.

## Team

| Member | Main responsibilities |
|---|---|
| Andrew Jenkins | Team coordinator, user accounts and authentication, account settings and security (email verification, 2FA), profile and measurements, SQL schema design, App Customization, database hosting |
| O'Neal Madom Madom | Sprint 2 coordinator, requirements, user management, database integration, AI Wardrobe Advice and AI Preview |
| Amaaz Lakhani | Backend development, database, API development |
| Ezekiel Babara | Activity diagrams, frontend development, testing |
| Japroz Singh Saini | Context diagram, database design, documentation, Clothing upload and Outfit creation |

Guide: Dr. Tushara Sadasivuni

## Tech stack

| Layer | Technology |
|---|---|
| Mobile frontend | React Native with Expo SDK 58 (TypeScript), React Navigation |
| Backend | Node.js with Express (JavaScript) |
| Database | TiDB Cloud (MySQL-compatible), shared by the whole team |
| Email | Nodemailer (Ethereal test inbox in development, any SMTP server for real email) |
| AI | OpenAI API (styling advice and outfit preview images) |
| Store search | SerpApi Google Shopping (optional, sample products without a key) |
| API style | REST, JSON, token-based sessions |
| Version control | Git and GitHub |

## Project status

| Feature | Status |
|---|---|
| Registration, login, logout, sessions (UC-01 to UC-03) | Done |
| Email verification, change email, change password, forgot password | Done |
| Two-factor sign-in (emailed code), delete account | Done |
| Account and profile management, body measurements (UC-04) | Done |
| Upload, edit, search and filter clothing (UC-05, UC-06) | Done |
| Favorites (UC-07) | Done in the backend API |
| Create and save outfits | Done |
| Outfit sharing and Community feed | Done |
| Store Search (All / Women / Men, category, max price, sort) | Done |
| AI Wardrobe Advice chatbot and AI outfit Preview | Done |
| App Customization (color themes) | Done |

## Repository layout

```
wardrobe-helper/
├── App.tsx, index.ts, app.json   Expo app entry and configuration
├── AuthContext.tsx               Signed-in user and token for the whole app
├── lib/api.ts                    API client (reads EXPO_PUBLIC_API_URL)
├── navigation/MainTabs.tsx       Bottom tab navigator
├── screens/                      App screens
│   ├── auth/                     Register, login, verification, forgot password, welcome screen
│   ├── home/                     Home screen
│   ├── wardrobe/                 Clothing, outfits, create outfit
│   ├── community/                Shared outfits from other users
│   ├── store/                    Store Search
│   ├── AI/                       AI Wardrobe Advice and Preview
│   └── settings/                 Profile, appearance, email, password, 2FA, delete account
├── themes/                       Color themes
├── assets/                       App images and icons
├── .env.example                  Frontend settings template (API URL)
└── server/                       Backend
    ├── database/schema.sql       All table definitions
    ├── database/add_*.sql        One-time upgrades for databases made with an older schema
    ├── database/*_test_user.sql, seed_demo_data.sql   Test and demo data (never on the shared database)
    ├── src/index.js              Express app
    ├── src/db.js                 Database connection pool (TLS)
    ├── src/auth.js               Sessions, login checks, verification codes
    ├── src/mailer.js             Sends verification and security emails
    ├── src/ai.js                 AI advice and preview routes
    ├── src/storeSearch.js        Store search (SerpApi or sample products)
    ├── src/routes/               auth, clothing, outfits, favorites, sharing, store
    ├── test/                     Backend tests (npm test)
    ├── env.example               Server settings template
    └── README.md                 Backend details (sessions, verification, sharing)
```

## How to compile and run

No IDE is needed. Everything runs from a terminal. The team shares one database on TiDB Cloud, so you do **not** need to install MySQL.

### What you need installed

| | Linux | macOS | Windows |
|---|---|---|---|
| Node.js 18+ | `nodejs.org` or your package manager | `brew install node` | LTS installer from `nodejs.org` |
| Git | package manager | `brew install git` | Git for Windows from `git-scm.com` |
| Expo Go (phone) | App Store or Google Play | | |

Check Node with `node -v`. It must print 18 or higher.

### 1. Get the code and install dependencies

```bash
git clone https://github.com/SWE-Fall-2027-Team-10/wardrobe-helper.git
cd wardrobe-helper
git checkout test        # the most up-to-date branch
npm install
cd server
npm install
```

### 2. Create the server settings file

From the `server` folder:

```bash
cp env.example .env      # Windows PowerShell: copy env.example .env
```

`server/.env` is ignored by Git. It holds passwords and API keys, so never commit it, paste it into chat, or put it in a screenshot.

### 3. Connect to the team database (TiDB Cloud)

The database is hosted on TiDB Cloud and is already set up with every table, so there is nothing to create. You only need the connection details.

1. **Get the credentials from Andrew.** He will send the host, username and password privately. Do not post them in the group chat, GitHub issues, or the sprint report.
   - If you have access to the TiDB Cloud console, you can also find them yourself: open the cluster and click **Connect**. That dialog shows the host, port and username, and can reset the password.
2. **Fill in the database section of `server/.env`:**

   ```
   DB_HOST=<host from Andrew, ends in .tidbcloud.com>
   DB_PORT=4000
   DB_USER=<username from Andrew, looks like xxxxxxxx.root>
   DB_PASSWORD=<password from Andrew>
   DB_NAME=wardrobe_maker
   ```

   - TiDB Cloud uses port **4000**, not MySQL's usual 3306.
   - The username includes the prefix before the dot. Copy it exactly.
   - Leave `DB_NAME` as `wardrobe_maker`.
   - Use the password exactly as given, with no quotes around it.

3. **Check that the connection works.** From the `server` folder:

   ```bash
   node -e "require('./src/db').query('SELECT 1').then(() => { console.log('Database connection OK'); process.exit(0); }).catch((e) => { console.error(e.message); process.exit(1); })"
   ```

   It should print `Database connection OK`. If it does not, see **Troubleshooting** below.

The server always connects with TLS (`src/db.js`), which TiDB Cloud requires. Nothing extra needs to be installed for that.

**Do not run `npm run db:setup`, `create_test_user.sql`, or `seed_demo_data.sql` against the shared database.** The tables already exist, and the test and demo scripts delete and re-create accounts. If a schema change is needed, tell Andrew so it can be applied once for everyone. Schema changes go through the TiDB Cloud SQL Editor.

### 4. Optional services

Fill these in `server/.env` only if you are working on that feature. Everything else runs without them.

| Setting | What it does | If left empty |
|---|---|---|
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Sends verification, email-change, password-reset and 2FA codes to real inboxes | No real email is sent. The server log prints each code plus a link to view the email on Ethereal. |
| `OPENAI_API_KEY`, `OPENAI_TEXT_MODEL`, `OPENAI_IMAGE_MODEL` | AI Wardrobe Advice and AI Preview. Set these in `server/.env`; the model settings have working defaults in `server/env.example`. | The AI routes answer with error 503 if the key is missing. |
| `SERPAPI_KEY` | Real store listings in Store Search (key from serpapi.com) | Store Search returns free sample products. |
| `PORT` | Port the API listens on | 3000 |
| `SESSION_HOURS` | How long a login lasts | 24 |

### 5. Start the API

From the `server` folder:

```bash
npm start                # API on http://localhost:3000
```

Open http://localhost:3000/api/health in a browser. It should show `{"status":"ok"}`.

If Windows Firewall asks about Node.js the first time, click **Allow access**. A phone needs this to reach the API.

### 6. Run the mobile app

The app finds the API through `EXPO_PUBLIC_API_URL`. A phone cannot reach `localhost` on your computer, so use your computer's local IP address. Both devices must be on the same Wi-Fi network.

1. Find your IP: `hostname -I` (Linux), `ipconfig getifaddr en0` (macOS), or `ipconfig` (Windows, look for IPv4 Address).
2. In the repository root (not `server`), create `.env.local` with:

   ```
   EXPO_PUBLIC_API_URL=http://192.168.1.20:3000/api
   ```

   Replace `192.168.1.20` with your IP. `.env.local` is ignored by Git, so each teammate can keep their own address.

3. Leave the API running, open a second terminal in the repository root, and run:

   ```bash
   npm start
   ```

4. Scan the QR code with Expo Go (camera app on iPhone, Expo Go on Android), or press `a` / `i` for an emulator.

If you change `.env.local`, stop Expo and start it again with `npx expo start --clear` so the new address is picked up.

### Run the backend tests

```bash
cd server
npm test
```

### Troubleshooting

| Problem | Fix |
|---|---|
| `Access denied for user` | `DB_USER` or `DB_PASSWORD` in `server/.env` is wrong. Check that the username includes its prefix (`xxxxxxxx.root`) and that there are no quotes or spaces around the password. |
| `ETIMEDOUT` or `ECONNREFUSED` connecting to the database | Check `DB_HOST` and that `DB_PORT=4000`. Some campus or work networks block port 4000, so try another network or a phone hotspot. |
| `Unknown database` | `DB_NAME` must be `wardrobe_maker`. |
| AI screens say the server is missing `OPENAI_API_KEY` | Add `OPENAI_API_KEY=...` to `server/.env` and restart the API. |
| Verification code never arrives | With `SMTP_HOST` empty, no real email is sent. Copy the code from the API terminal output. |
| Most screens answer 403 | The account is not verified yet. Enter the verification code first. |
| Windows: `running scripts is disabled on this system` | In PowerShell run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, then retry. |
| Port 3000 already in use | Stop the other program, or set `PORT=3001` in `server/.env` and update `EXPO_PUBLIC_API_URL`. |
| Phone cannot reach the API | Use the computer's local IP in `.env.local`, not `localhost`, keep both devices on the same Wi-Fi, and allow Node.js through the firewall. |

## API reference

All requests and responses are JSON. Protected routes need the header `Authorization: Bearer <token>`, where the token comes from login. Routes marked **verified** also need the account's email to be verified, and answer 403 until it is.

### Accounts (`/api/auth`)

| Method | Path | Description | Body |
|---|---|---|---|
| POST | `/register` | Create an account and email a verification code | `first_name`, `last_name`, `email`, `password` (8+ characters), optional `date_of_birth` |
| POST | `/login` | Log in, returns `token` and `user`. With 2FA on, the first call returns `two_factor_required: true` and emails a code; call again with `code` too | `email`, `password`, `code` (2FA only) |
| POST | `/logout` | End the current session (protected) | none |
| POST | `/verify` | Verify the account's email (protected) | `verification_code` |
| POST | `/send-verification` | Email a new verification code, once per minute (protected) | none |
| GET | `/me` | Account and profile (protected) | none |
| PUT | `/me` | Update account or profile, returns the updated account (protected). Lengths are stored in centimeters | any of `first_name`, `last_name`, `date_of_birth`, `height`, `chest`, `waist`, `hips`, `inseam`, `shoe_size`, `clothing_size`, `fit_preference`, `measurement_unit`, `preferences`, `profile_image` |
| POST | `/email/change` | Email a code to a new address (protected) | `current_password`, `new_email` |
| POST | `/email/confirm` | Switch to the new address (protected) | `code` |
| PUT | `/password` | Change password, signs out other devices (protected) | `current_password`, `new_password` |
| POST | `/password/forgot` | Email a reset code if the account exists | `email` |
| POST | `/password/reset` | Set a new password, signs out every device | `email`, `code`, `new_password` |
| PUT | `/2fa` | Turn two-factor sign-in on or off (protected, verified) | `enabled`, `current_password` |
| DELETE | `/me` | Delete the account and all its data (protected) | `password` |

Codes are 6 digits, expire after 15 minutes, and allow 5 attempts.

### Wardrobe (all protected, verified)

| Method | Path | Description | Body or query |
|---|---|---|---|
| POST | `/api/clothing` | Add a clothing item | `name`, `category` required; `color`, `size`, `brand`, `image_url` |
| GET | `/api/clothing` | List, search and filter your clothing | optional `q`, `category`, `color` |
| PUT | `/api/clothing/:id` | Edit a clothing item | any of the fields above |
| DELETE | `/api/clothing/:id` | Remove a clothing item | none |
| GET | `/api/outfits` | List your outfits with their items | none |
| POST | `/api/outfits` | Create an outfit | `outfit_name`, `clothing_ids` (1 to 50), optional `description` |
| DELETE | `/api/outfits/:id` | Delete an outfit | none |
| GET | `/api/favorites` | List favorite clothing | none |
| POST | `/api/favorites/:clothingId` | Add a favorite | none |
| DELETE | `/api/favorites/:clothingId` | Remove a favorite | none |

### Sharing and Community (all protected, verified)

| Method | Path | Description | Body or query |
|---|---|---|---|
| GET | `/api/sharing/feed` | Everyone's public outfits, newest first, 20 per page. Returns `{ outfits, next_before }` | optional `before` (from `next_before`) |
| GET | `/api/sharing` | Your shared outfits | none |
| POST | `/api/sharing/:outfitId` | Share an outfit | optional `visibility` (`public` or `private`, default `public`) |
| DELETE | `/api/sharing/:outfitId` | Stop sharing an outfit | none |

The feed only sends the owner's first name and last initial and each item's public details. It never sends emails or clothing sizes.

### Store Search (protected, verified)

| Method | Path | Description | Query |
|---|---|---|---|
| GET | `/api/store/search` | Find clothing to buy | `q` and/or `category` (`Tops`, `Outerwear`, `Dresses`, `Shoes`, `Bags`, `Jewelry`, `Watches`, `Sunglasses`); optional `gender` (`men`, `women`), `max_price`, `sort` (`relevance`, `price_asc`, `price_desc`) |

### AI (protected)

| Method | Path | Description | Body |
|---|---|---|---|
| POST | `/api/ai/advice` | Styling advice based on your question and wardrobe | `message`, optional `wardrobeItems` (up to 100 strings) |
| POST | `/api/ai/preview` | Image preview of an outfit on an uploaded photo | `photoDataUrl` (PNG, JPEG or WebP data URL), `outfit` (description under 1,000 characters) |

### Quick test from the terminal

New accounts must verify their email before the wardrobe routes work. With `SMTP_HOST` empty, the code is printed in the API terminal.

**Linux, macOS, or Git Bash**

```bash
B=http://localhost:3000/api
H='Content-Type: application/json'

# Register, then log in and save the token
curl -s -X POST $B/auth/register -H "$H" -d '{"first_name":"Demo","last_name":"User","email":"you@example.com","password":"password123"}'
TOKEN=$(curl -s -X POST $B/auth/login -H "$H" -d '{"email":"you@example.com","password":"password123"}' | sed -E 's/.*"token":"([^"]+)".*/\1/')

# Verify with the code from the API terminal
curl -s -X POST $B/auth/verify -H "Authorization: Bearer $TOKEN" -H "$H" -d '{"verification_code":"123456"}'

# Add and search clothing
curl -s -X POST $B/clothing -H "Authorization: Bearer $TOKEN" -H "$H" -d '{"name":"Blue Hoodie","category":"Tops","color":"blue"}'
curl -s "$B/clothing?q=hood" -H "Authorization: Bearer $TOKEN"

# Log out
curl -s -X POST $B/auth/logout -H "Authorization: Bearer $TOKEN"
```

**Windows PowerShell**

```powershell
$B = "http://localhost:3000/api"

# Register, then log in and save the token
Invoke-RestMethod -Method Post -Uri "$B/auth/register" -ContentType "application/json" -Body '{"first_name":"Demo","last_name":"User","email":"you@example.com","password":"password123"}'
$login = Invoke-RestMethod -Method Post -Uri "$B/auth/login" -ContentType "application/json" -Body '{"email":"you@example.com","password":"password123"}'
$auth = @{ Authorization = "Bearer $($login.token)" }

# Verify with the code from the API terminal
Invoke-RestMethod -Method Post -Uri "$B/auth/verify" -Headers $auth -ContentType "application/json" -Body '{"verification_code":"123456"}'

# Add and search clothing
Invoke-RestMethod -Method Post -Uri "$B/clothing" -Headers $auth -ContentType "application/json" -Body '{"name":"Blue Hoodie","category":"Tops","color":"blue"}'
Invoke-RestMethod -Uri "$B/clothing?q=hood" -Headers $auth

# Log out
Invoke-RestMethod -Method Post -Uri "$B/auth/logout" -Headers $auth
```

These accounts are created in the shared database, so delete test accounts when you are done (`DELETE /api/auth/me`). Postman or Thunder Client (VS Code) also work on every system.

## Database

TiDB Cloud (MySQL-compatible) with nine tables: `Users`, `User_Profile`, `Sessions`, `Verification`, `Clothing`, `Favorites`, `Outfits`, `Outfit_Items`, and `Shared_Outfits`. Primary and foreign keys are defined in `server/database/schema.sql`, and deleting a user removes all their related rows.

The `add_*.sql` scripts upgrade a database made with an older `schema.sql` and only need to run once per database. The shared database is already up to date.

## Security notes

- Passwords and verification codes are stored as bcrypt hashes, never as plain text.
- Only a SHA-256 hash of each session token is stored in the `Sessions` table. Sessions expire after `SESSION_HOURS` (default 24) and are deleted at logout. Changing or resetting a password signs out other devices.
- The database connection always uses TLS.
- Wardrobe, outfit, favorite, sharing and store routes require a verified email.
- Each user can only see and change their own clothing, outfits and favorites. The Community feed shows only outfits marked public.
- API keys and database passwords live only in `server/.env`, which Git ignores.

## Documentation

The sprint reports cover the problem statement, context and activity diagrams, use cases, requirements, use case diagram, database design, and screenshots. More backend detail is in [`server/README.md`](server/README.md).

## License

MIT. See [LICENSE](LICENSE).
