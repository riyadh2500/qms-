# ✅ Final Deployment Guide — Landing First, Then Dashboard

Simple 3-step deployment.

---

## 🎯 Goal

```
https://qms.vercel.app/       → Landing page (index.html) ✅
https://qms.vercel.app/app    → Dashboard ✅
```

---

## 🚀 Deploy Steps

### Step 1: Go to Vercel

https://vercel.com/new

### Step 2: Import Repository

- Select: `riyadh2500/qms-`
- Click "Import"

### Step 3: Configure

**IMPORTANT — Use these exact settings:**

```
┌──────────────────────────────────────────┐
│ Root Directory:    .  (empty/root)       │
│ Framework Preset:  Other                 │
│ Build Command:     cd dashboard &&       │
│                    npm install &&        │
│                    npm run build         │
│ Output Directory:  dashboard/.next       │
│ Install Command:   npm install           │
└──────────────────────────────────────────┘
```

### Step 4: Deploy!

Click **"Deploy"** and wait 3-4 minutes.

---

## ✅ After Deployment

Test these URLs:

1. **`https://your-site.vercel.app/`**
   - Should show: Hero section with 3D animation
   - "Launch App" button

2. **`https://your-site.vercel.app/app`**
   - Should show: Dashboard (Token Overview)
   - Full features working

3. **`https://your-site.vercel.app/mission`**
   - Should show: Mission page

---

## 📂 How It Works

```
vercel.app/
├── /                 → index.html (served directly)
├── /mission          → mission.html (served directly)
├── /quantum-hero     → quantum-hero.html
├── /image/...        → Static assets
├── /video/...        → Static assets
└── /app/             → Next.js dashboard (basePath: '/app')
     ├── /            → Token Overview
     ├── /swap        → Swap feature
     └── ...
```

---

## 🔧 If Build Fails

### Error: "No Output Directory"

Go to Project Settings → General:
- Output Directory: `dashboard/.next`

### Error: "Command failed"

Build Command should be:
```bash
cd dashboard && npm ci && npm run build
```

### Still Not Working?

Check these files are in GitHub:
- ✅ `index.html`
- ✅ `vercel.json`
- ✅ `dashboard/next.config.js` (with basePath: '/app')

---

## 📝 Summary

- **Landing page** served from root HTML files
- **Dashboard** runs under `/app` route (Next.js with basePath)
- **vercel.json** handles routing
- **One deployment** for everything

---

**Deploy now and test!** 🚀
