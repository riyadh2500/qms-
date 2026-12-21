# Vercel Deployment Guide — QMS Finance

Complete guide to deploy landing page + dashboard together.

---

## ✅ What Changed

Fixed the routing so both work together:

- **`/`** → Landing page (index.html)
- **`/dashboard`** → Dashboard (Next.js app)
- **`/mission`** → Mission page
- **Launch App button** → Links to `/dashboard`

---

## 🚀 Deploy to Vercel

### Step 1: Go to Vercel

Open: https://vercel.com/new

### Step 2: Import Repository

1. Click **"Import Git Repository"**
2. Select: `riyadh2500/qms-`
3. Click **"Import"**

### Step 3: Configure Project

**Important settings:**

- **Framework Preset:** Other (or Next.js)
- **Root Directory:** `.` (Leave empty — deploy from root)
- **Build Command:** `cd dashboard && npm run build`
- **Output Directory:** `dashboard/.next`
- **Install Command:** `cd dashboard && npm install`

### Step 4: Deploy

Click **"Deploy"**

Wait 2-3 minutes for build to complete.

---

## ✅ After Deployment

Your site will be live at:
```
https://qms-[something].vercel.app
```

### Test URLs:

1. **Landing Page:** `https://qms-[your-url].vercel.app/`
   - Should show hero section with 3D animation
   - "Launch App" button

2. **Dashboard:** `https://qms-[your-url].vercel.app/dashboard`
   - Should show Token Overview
   - Full dashboard features

3. **Mission:** `https://qms-[your-url].vercel.app/mission`
   - Mission page

---

## 🔧 If Build Fails

### Error: "No Output Directory"

**Fix in Vercel settings:**
- Root Directory: `.` (empty)
- Build Command: `cd dashboard && npm install && npm run build`
- Output Directory: `dashboard/.next`

### Error: "Command not found"

**Fix:** Make sure `vercel.json` exists in root:
```json
{
  "version": 2,
  "builds": [
    {
      "src": "dashboard/package.json",
      "use": "@vercel/next"
    }
  ]
}
```

### Error: "Module not found"

**Fix:** Redeploy with:
- Install Command: `cd dashboard && npm ci`

---

## 📂 Project Structure (for Vercel)

```
qms-/
├── index.html              # Landing page (/)
├── mission.html            # Mission page (/mission)
├── quantum-hero.html       # Hero animation
├── vercel.json             # Routing config ✅
├── dashboard/              # Next.js app (/dashboard)
│   ├── package.json
│   ├── next.config.js      # basePath: '/dashboard' ✅
│   ├── app/
│   ├── components/
│   └── lib/
└── assets (images, videos, etc.)
```

---

## 🎯 Custom Domain (Optional)

After successful deployment:

1. Go to Vercel Project → Settings → Domains
2. Add your domain: `qmsfinance.com`
3. Add DNS records (Vercel will show instructions)
4. Wait for propagation (5-30 minutes)

---

## 🧪 Test Locally (Before Deploy)

```bash
cd C:\Users\AJmul\Desktop\q
npm start
```

Then test:
- Landing: http://localhost:8000
- Dashboard: http://localhost:3000/dashboard ✅ (now with /dashboard path)

---

## ✅ Verification Checklist

After deployment, check these URLs:

- [ ] `yoursite.vercel.app/` → Landing page loads
- [ ] Click "Launch App" → Goes to `/dashboard`
- [ ] `yoursite.vercel.app/dashboard` → Dashboard loads
- [ ] Dashboard sidebar → All features work
- [ ] `yoursite.vercel.app/mission` → Mission page

---

## 📝 Notes

- Landing page serves static HTML files
- Dashboard runs as Next.js app under `/dashboard`
- Both use the same domain/deployment
- No separate deployments needed

---

**Ready to deploy! Go to Vercel and import your repo.**
