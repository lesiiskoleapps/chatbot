# ලේසි ඉස්කෝලේ A/L Commerce Bot (MERN)

WhatsApp + web chatbot for the Lesi Iskole A/L Commerce course.

- Web test chat → train → connect WhatsApp (QR) → hourly reports to staff group
- Trained answers first (0 tokens), short AI fallback only when needed, unrelated messages ignored
- One lead per phone number (duplicates logged, not saved again)
- Mobile-friendly admin panel

## Quick start
```
cp server/.env.example server/.env    # edit MONGODB_URI, ADMIN_PASSWORD, JWT_SECRET (OPENAI_API_KEY optional)
npm run setup                         # install + build
npm start                             # http://localhost:5000
```

Host on Vercel: web + API services and an always-on WhatsApp daemon (see `vercel.json`, guide section 8).

Full guide: **docs/GUIDE.md**
