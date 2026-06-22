# 🌿 Vapeless

A calm, motivational web app that helps you **quit vaping one day at a time**. Log every puff, watch a personalized goal taper down toward zero, and stay encouraged with streaks, money saved, and milestones.

No accounts. No backend. No tracking. **Your data lives only in your browser** (`localStorage`).

![Built with vanilla JS](https://img.shields.io/badge/stack-vanilla%20JS-8B5CF6) ![No build step](https://img.shields.io/badge/build-none-10B981) ![Cloudflare Pages](https://img.shields.io/badge/deploy-Cloudflare%20Pages-F38020)

---

## ✨ Features

- **Daily puff tracking** — one-tap logging (`+1`, `+3`, `+5`) with undo and a satisfying confetti burst.
- **Tapering goal** — set your starting daily average; the app builds a smooth ramp-down plan to zero over a window you choose.
- **Live progress ring** — see today's puffs against today's goal at a glance.
- **Motivational dashboard** — vs. yesterday, 7-day average, lowest day, money saved, days on track, and total reduction %.
- **The downward journey chart** — 30 days of daily puffs overlaid with your tapering goal line.
- **Milestones** — first log, 3-day streak, one clean week, halfway down, 100 puffs avoided, a zero day.
- **Light & dark mode**, fully responsive, and accessible (keyboard, focus states, reduced-motion).

## 🎨 Design

Calming lavender (`#8B5CF6`) paired with wellness green (`#10B981`), with **Lora** headings and **Raleway** body text — chosen to feel encouraging rather than clinical.

## 🚀 Run locally

It's a static site — open `index.html` directly, or serve it:

```bash
npx serve .
# then visit the printed localhost URL
```

## ☁️ Deploy to Cloudflare Pages

This repo is ready for Cloudflare Pages with **no build step**.

### Option A — Connect the GitHub repo (recommended)

1. Go to **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**.
2. Select this repository.
3. Build settings:
   - **Framework preset:** None
   - **Build command:** *(leave empty)*
   - **Build output directory:** `/`
4. **Save and Deploy.** Every push to `main` auto-deploys.

### Option B — Deploy from the CLI with Wrangler

```bash
npx wrangler login            # one-time browser auth
npm run deploy                # wrangler pages deploy . --project-name=vapeless
```

## 🔒 Privacy

Everything is stored locally in your browser via `localStorage`. Clearing your browser data (or the in-app **Reset all data** button) erases it. Nothing is ever sent to a server.

## 📄 License

MIT — use it, fork it, and breathe easier.
