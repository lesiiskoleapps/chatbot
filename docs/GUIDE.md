# Lesi Iskole A/L Commerce Bot – Setup Guide

MERN: **MongoDB + Express + React + Node.js**. Pure JavaScript. One course only: A/L Commerce.

---

## 1. What it does

- **Web test chat** (`/admin/test`) – WhatsApp-style chat. Test the bot before connecting WhatsApp.
- **Public web chat** (`/chat`) – customers can chat from the website (mobile friendly).
- **WhatsApp bot** – scan a QR once (WhatsApp Web bridge, Baileys). Same brain as the web chat.
- **Follows the script:** 1st/2nd/3rd shy → subjects → price for only the asked subjects → program → name + phone → thank-you + videos.
- **Answers in this order (low tokens):**
  1. Name + phone capture → saves the lead (0 tokens)
  2. Script steps + trained answers from the script and your corrections (0 tokens)
  3. Unscripted course question → **trainer's WhatsApp** → trainer's reply goes to the customer + bot learns it
  4. Trainer didn't answer in time → **AI** (latest ChatGPT model by default, model dropdown)
  5. Not about the course → **no reply**
- **Duplicate numbers** – one lead per phone. Same number sent again → not saved again, logged under *Leads → Duplicates*, customer gets "already registered" message.
- **Training** – press **✗ Wrong** under any bot reply → type the correct answer → saved and learned immediately. Add your own Q&A, answer unanswered questions, approve AI answers.
- **Script editor** – change the script or upload the .docx → bot answers update automatically (Sinhala spelling fixed).
- **Hourly report** to your staff WhatsApp group(s).
- **Admin panel** – dashboard, chats (reply as staff / pause bot), leads (status, notes, CSV export), training, WhatsApp, reports, settings.

---

## 2. Install (Windows / Mac / Linux)

**Need:** Node.js 24 and MongoDB.
- MongoDB options:
  - Local: install *MongoDB Community Server*, or
  - Free cloud: **MongoDB Atlas** (M0 free) → copy the connection string.

**Steps:**
1. Unzip `lesi-alc-bot.zip`.
2. Open a terminal in the folder.
3. Copy `server/.env.example` → `server/.env` and edit:
   - `MONGODB_URI` – your MongoDB / Atlas string
   - `ADMIN_PASSWORD` – your admin password
   - `JWT_SECRET` – any long random text
   - `OPENAI_API_KEY` – optional (empty = 0 tokens mode)
4. Install + build:
   ```
   npm run setup
   ```
5. Start:
   ```
   npm start
   ```
6. Open **http://localhost:5000** → log in (`admin` + your password).

First start loads the A/L Commerce script answers automatically (18 answers, ~260 example questions).

**Developer mode (hot reload):** `npm run dev:server` and `npm run dev:client` → http://localhost:5173

**Tests (no database needed):** `npm test`

---

## 3. Test on the web first

1. Admin → **🧪 Test chat**.
2. Chat like a parent/student, or tap the sample questions.
3. Under each reply you see how it answered:
   - `Trained answer 79%` – 0 tokens
   - `AI answer · 180 tok` – AI was used
   - `Lead flow` – name/phone step
   - `Ignored – not related` – no reply sent
4. Test the script flow: `Hi` → `2nd shy` → `Econ, Bs, Dancing` (price for Econ + BS only) → `ඔව්` (program + asks name/phone) →
   - `Kamal Perera 0771234567` → lead saved (with shy + subjects) + thank-you message with videos
   - Send the same number in a **New chat** → duplicate message, no new lead
   - Name only → bot asks phone → `මේ අංකයම` uses the "pretend WhatsApp number" box
5. Test chats/leads are kept separate. **Delete ALL test chats** clears them.
6. Customer web chat: open **/chat** (link: "Web chat ↗" at the top).

---

## 4. Train the bot

- **Wrong answer:** press **✗ Wrong** → fix the question/answer → **Save & train**.
  - "Only for this kind of question" = new answer
  - "Replace the old answer everywhere" = edit the old answer
- **Training → Answers:** add/edit answers. Add many question examples (Sinhala, Singlish, English) – more examples = better matching.
- **Training → Unanswered:** course questions the bot couldn't answer. Type the answer → learned + optionally sent to the customer.
- **Training → AI to review:** answers the AI wrote. Already reused (0 tokens). Approve / fix / delete.
- **Training → Ignored:** messages the bot thought were unrelated. If one was a real question, teach it.
- **Training → Test a question:** see the match % without chatting.
- **Train now:** rebuilds the model (automatic after every change anyway).
- **Prices:** Settings → *Prices & values*. Answers use `{{price3}}`, `{{price1}}`, `{{price2}}`, `{{postage}}`, `{{offerLimit}}` – change once, every answer updates.
- **Backup:** Training → Export (JSON). Import on another server.

---

## 5. Connect WhatsApp

Use a **separate number** for the bot (WhatsApp or WhatsApp Business app on a phone).

1. Admin → **📱 WhatsApp** → **Connect WhatsApp**.
2. QR code appears.
3. On the bot phone: WhatsApp → ⋮ / Settings → **Linked devices** → **Link a device** → scan.
   - **Or (no QR):** type the bot number in **Option 2 – link with phone number** → **Get code** → on the phone: Linked devices → Link a device → **Link with phone number instead** → type the 8-character code.
4. Log shows **“✅ Linked! … restart (515 – normal)”** – this is normal right after linking, not an error. A few seconds later: **✅ Connected**.
5. Login is saved in MongoDB → after a restart/redeploy it reconnects by itself (no new QR).

**Stays linked:**
- Once linked, the bot reconnects by itself after any drop (internet, WhatsApp server, redeploy) – forever, the login is kept.
- It unlinks **only** when you unlink: phone → Linked devices → Log out, or admin → **Unlink / log out**. Then it stays unlinked until you press **Connect** and scan again.
- **Stop** = pause (still linked). **Connect** = resume.
- Only one copy of the bot holds the login. A second copy (e.g. `npm start` on a laptop with the same database) waits in standby and takes over only if the first one stops – no more fighting / reconnect loops.

**Rules:**
- Only **one** server may use this login. Two copies = "Used on another server" error.
- **Unlink / log out** in the admin panel removes the saved login (= new QR needed).
- The phone app still works. If staff reply from the phone, the bot pauses in that chat (Settings → pause minutes).
- Unofficial WhatsApp Web link → WhatsApp can block numbers that spam. The bot only answers people who write first. Never use it for bulk messages.

---

## 6. Hourly report to the WhatsApp group

1. Add the bot number to your staff group (from any phone).
2. Admin → **📱 WhatsApp** → *Hourly report groups* → **Refresh groups** → tick the group.
3. Admin → **📈 Reports**:
   - On/off, hours (default 8:00–22:00), minute (default :00)
   - "List this hour's lead names + numbers" on/off
   - Extra numbers (optional)
   - **Preview**, **Send last hour now**
4. Every hour the group gets:
   ```
   📊 Lesi Iskole A/L Commerce – Bot Report
   🕐 27 Nov  6:00 PM – 7:00 PM
   💬 New chats: 12
   📩 Messages in: 45 | 🤖 Bot replies: 40
   ✅ New leads: 5
   🔁 Duplicate numbers: 1
   ❓ Unanswered: 2
   This hour's leads: 1. Kamal – 0771234567 …
   ━━ Today ━━  Chats / Leads / Duplicates totals
   ```
- Test chats are never counted.
- Report history (sent / failed + reason) is on the Reports page.

---

## 7. Trainers (questions the script can't answer)

- Admin → **🧑‍🏫 Trainers → Trainers & settings** → add name + WhatsApp number → Active.
- Flow for an unscripted course question:
  1. Customer gets: "ප්‍රශ්නය ගුරු මණ්ඩලයට යොමු කළා…"
  2. Trainer gets on WhatsApp: `🧑‍🏫 ප්‍රශ්නය #K7P2 … “question”`
  3. Trainer **replies to that message** (or writes `#K7P2 answer`) → answer goes to the customer + bot learns it (next time 0 tokens) → trainer gets ✅.
  4. No reply in **wait minutes** (default 10) → AI answers the customer; trainer gets the AI answer and can reply to correct it.
- Who gets questions: **one at a time (takes turns)** or **all trainers (first reply wins)**.
- Admin can also answer / resend / force AI in **Trainers → Questions**, or **Training → Unanswered → Send to trainer**.
- Unrelated messages are never sent to trainers.
- **Each step happens once:** one message per question to each trainer, AI answers **once**, the trainer is told about the AI answer **once**, the customer gets each answer **once**.
- Customer sends more unscripted messages while waiting → added to the **same** question (trainer gets one "➕ more" message, no extra "sent to teachers" message, one AI answer).
- Trainers' numbers must not be the bot number. Trainer messages are never treated as customer chats.

---

## 8. Change the script (auto update)

- Admin → **📜 Script**.
- Edit the text, or **Upload .docx** (your Word script).
- **Fix Sinhala spelling** – fixes common mistakes (පුලුවන් → පුළුවන්, සදහා → සඳහා, ඔවු → ඔව්, Quizz → Quiz …).
- **Auto update the bot when I save** (on by default) → **Save & update bot** rebuilds the script answers immediately.
  - **Quick** – no AI, 0 tokens. Reads `H1. question` / `B. answer` pairs, "question?" sections and price lines.
  - **AI** – one AI call reads the script, fixes Sinhala, writes 8–14 question examples per answer (Sinhala, Singlish, English). Best quality, one-time tokens.
- **Preview answers** first if you want to check → **Apply to bot**.
- Prices in the script ("විෂයන් තුනෙන් දෙකක් සඳහා මාසිකව රු. 1000/=") update Settings → Prices automatically.
- Answers you trained yourself (✗ Wrong, trainers, Training) are **kept**.
- Script step messages (shy question, subjects, price, program, thank-you + videos) → Settings → Fixed messages.

---

## 9. AI model + low tokens

- Settings → **AI** → **Model** dropdown:
  - ⭐ **Latest default = `gpt-6.2-sol`** (OpenAI's newest everyday model, Nov 2026).
  - With an API key the list comes **live from your OpenAI account** (all chat models you can use).
  - Lowest cost: models with **luna / mini / nano** in the name (e.g. `gpt-6-luna`).
  - **▶ Test model** – checks the model works + shows tokens used.
- **Thinking (reasoning effort)** = `low` (recommended). `none` = fewest tokens but some new models reject it – the bot then retries with `low` automatically.
- Max reply tokens 500 (GPT-5/6 "thinking" tokens count here). "AI used all its tokens" error → raise it.
- Order (cheapest first): script answers (0) → trainers (0) → AI (only after the wait or with no trainers).
- No API key = 0 tokens: script + trainers + "staff will answer".
- Facts for the AI are short English – fewer tokens. AI replies in Sinhala/Singlish.
- "Remember AI answers" – same question next time = 0 tokens.
- Dashboard shows today's AI calls + tokens.

---

## 10. Host on Vercel (recommended)

**How it runs on Vercel**
- `web` service – React admin panel + `/chat` (Vite build)
- `api` service – Express API (`server/src/app.js`) as a Vercel Function
- `whatsapp` **Daemon** – always-on worker: WhatsApp connection, replies to WhatsApp, hourly reports (`server/Dockerfile.worker`)
- API ↔ worker talk through MongoDB. WhatsApp login is saved in MongoDB (Daemons have no permanent disk).
- All set in `vercel.json` – no extra config needed.

**⚠️ Plan**
- Services and Daemons are **Beta**.
- Daemons run on **production deployments only** (not previews).
- **Use Pro.** Hobby (free) has monthly Daemon quotas; an always-on worker can use them up, then WhatsApp stops until next month. Check vercel.com/docs/daemons/limits.

**Steps**
1. Put the project on GitHub (private repo). `client/dist`, `node_modules`, `.env` are git-ignored – fine.
2. vercel.com → **Add New → Project** → import the repo. Leave Root Directory empty (project root). Framework: leave as detected.
3. Database: Project → **Storage / Marketplace → MongoDB Atlas → Connect** → adds `MONGODB_URI`.
   - Or your own Atlas: add `MONGODB_URI` yourself. Atlas → Network Access → allow `0.0.0.0/0`.
   - Pick the Atlas region **AWS us-east-1** (same as the Vercel functions + worker, `iad1`).
4. Project → **Settings → Environment Variables** (Production):
   - `ADMIN_USER`, `ADMIN_PASSWORD`, `JWT_SECRET`
   - `OPENAI_API_KEY` (optional), `OPENAI_MODEL`
   - `TIMEZONE` = `Asia/Colombo`
5. **Deploy** (Production).
6. Check: Project → **Daemons → whatsapp** → 1 instance running. Logs show `Worker … is in charge of WhatsApp`.
7. Open `https://<your-project>.vercel.app/admin` → log in → **WhatsApp → Connect** → scan QR.
8. Custom domain (e.g. `bot.lesiiskole.lk`): Settings → Domains.

**Rules on Vercel**
- Every new production deploy restarts the worker – it reconnects by itself (login is in MongoDB). A few seconds offline.
- Don't run `npm start` on your PC with the **same** MongoDB while Vercel is live – two workers fight over WhatsApp. For local work use another database, or set `RUN_WORKER=false`.
- Admin panel shows **"Worker not running"** → check Daemons tab / Logs (filter source `daemon`).
- Change prices / training any time – the worker picks it up within ~5–15 s.

**CLI option**
```
npm i -g vercel
vercel link
vercel env add MONGODB_URI production   # repeat for each variable
vercel --prod
vercel daemons ls                       # worker status
```

## 10b. Other hosting (VPS / Docker)
- VPS: Node 24 + MongoDB/Atlas → `npm run setup` → `pm2 start "npm start" --name alc-bot` (one process runs website + API + WhatsApp worker).
- Docker: `docker compose up -d --build` (includes MongoDB). Change the passwords in `docker-compose.yml` first.

## 11. Script notes ⚠️

- The new script is loaded automatically on first start (old wrong script answers are replaced, your trained answers stay).
- Prices used: per month 1 subject Rs 500 · 2 subjects Rs 1,000 · 3 subjects Rs 1,250; 6 months (paid at once) Rs 5,000 · 6,000 · 7,500.
- The script's Q&A H3 says **one subject for 6 months = Rs 5,500**, but the Instructions say **Rs 5,000** → the bot uses **5,000**. Change in Settings → Prices if wrong.
- Scenario 3 said "විෂයන් දෙකටම" for three subjects → fixed to "විෂයන් තුනටම".
- Removed from the old script (not in the new one): postage Rs 500, "first 1,000 students" offer, pay-the-postman steps.

---

## 12. Troubleshooting

| Problem | Fix |
|---|---|
| `Startup failed: connect ECONNREFUSED` | MongoDB not running / wrong `MONGODB_URI` |
| Admin page says "API running. Build the client" | Run `npm run build` |
| QR never comes, log shows **405 Connection Failure** | WhatsApp rejected the WhatsApp Web version. The bot now tries other versions by itself (web.whatsapp.com → GitHub → built-in). If it still fails: WhatsApp page → Advanced → WhatsApp Web version → paste a current number (see Baileys GitHub issues) → Save & reconnect |
| Keeps "Reconnecting" | Check the WhatsApp log for the reason. "Another copy" → stop the other server. Short drops reconnect by themselves |
| QR not showing | WhatsApp page → Stop → Connect again; check Log |
| "Used on another server" | Another copy (laptop/server) is running with the same login – stop one |
| "Worker not running" (Vercel) | Daemons tab → whatsapp instance; production deploy only; Hobby quota used up |
| Bot not replying in one chat | Chat is paused (staff replied) → Chats → **Resume bot** |
| Report "not sent" | WhatsApp not connected or no group selected |
| Bot answers wrong | ✗ Wrong → train. Or raise "Trained answer match needed %" in Settings |
| Trainer replied but customer got nothing | Trainer must **reply to the question message** (or write #CODE). Check Trainers → Questions |
| "AI used all its tokens" | Settings → AI → raise Max reply tokens or set Thinking to low |
| Bot says "staff will answer" too often | Add question examples in Training, or add an API key |

---

## Folder map

```
vercel.json      Vercel: web + api services, whatsapp daemon
server/  Express API + bot brain + WhatsApp worker + hourly reports
  src/app.js      API (Vercel Function)      src/worker.js  WhatsApp worker (Vercel Daemon)
  src/local.js    npm start: API + website + worker in one process
  Dockerfile.worker  image for the Vercel Daemon
  src/engine/     bot, flow (script steps), trainers, script (editor), llm (AI models), matcher, normalize, leads, defaults (script)
  src/whatsapp/   bridge.js (Baileys worker), control.js (API → worker jobs), mongoAuth.js (login in MongoDB)
  src/reports/    build.js (numbers), send.js (posting + schedule)
  src/routes/     auth, chat (web + test), admin
  tests/          offline tests (npm test)
client/  React admin panel + web chat (Vite)
docs/    this guide
```
