# Deployment Strategy — QMS Finance

The right way to deploy landing page + dashboard.

---

## 🎯 Problem

Vercel can't easily serve both static HTML (landing) and Next.js (dashboard) from same root when using complex routing.

---

## ✅ Solution: Two Deployment Options

### **Option 1: Dashboard Only on Vercel (Recommended)**

Deploy just the dashboard to Vercel, keep landing page separate.

#### Deploy Dashboard:

1. **Go to:** https://vercel.com/new
2. **Import:** `riyadh2500/qms-`
3. **Root Directory:** `dashboard` ← Important!
4. **Framework:** Next.js (auto-detected)
5. **Deploy**

**Result:**
```
https://qms-dashboard.vercel.app  → Dashboard ✅
```

#### Landing Page Options:

**A) GitHub Pages (Free):**
1. Go to: https://github.com/riyadh2500/qms-/settings/pages
2. Source: `main` branch, `/` (root)
3. Save

**Result:**
```
https://riyadh2500.github.io/qms-  → Landing page ✅
```

**B) Netlify (Free, Better for Static):**
1. Go to: https://app.netlify.com/start
2. Import: `riyadh2500/qms-`
3. Build command: (leave empty)
4. Publish directory: `.` (root)
5. Deploy

**Result:**
```
https://qms-finance.netlify.app  → Landing page ✅
```

---

### **Option 2: Monorepo with Next.js Rewrites**

Move landing page INTO dashboard as static files.

#### Steps:

1. Move `index.html`, `mission.html` to `dashboard/public/`
2. Move `image/`, `video/` folders to `dashboard/public/`
3. Update `dashboard/next.config.js`:
   ```js
   async rewrites() {
     return [
       {
         source: '/',
         destination: '/index.html'
       }
     ];
   }
   ```
4. Deploy dashboard folder to Vercel

**Result:**
```
https://qms.vercel.app/           → Landing page
https://qms.vercel.app/dashboard  → Dashboard (via Next.js route)
```

---

## 🚀 Recommended Approach

### **Use Option 1 with Custom Domain:**

1. **Deploy Dashboard to Vercel:**
   - Subdomain: `app.qmsfinance.com`
   - Deploy: `dashboard/` folder only

2. **Deploy Landing to Netlify/GitHub Pages:**
   - Root domain: `qmsfinance.com`
   - Deploy: Root HTML files

3. **Update "Launch App" button in landing:**
   ```html
   <a href="https://app.qmsfinance.com">Launch App</a>
   ```

---

## 📋 Current Setup (What to Do Now)

### Step 1: Deploy Dashboard to Vercel

```bash
# In Vercel:
Root Directory: dashboard
Framework: Next.js
Build Command: npm run build
Output Directory: .next
```

### Step 2: Get Dashboard URL

After deploy, you'll get:
```
https://qms-dashboard-xyz.vercel.app
```

### Step 3: Update Landing Page Link

```bash
cd C:\Users\AJmul\Desktop\q
```

Edit `index.html`:
```html
<a href="https://qms-dashboard-xyz.vercel.app" class="btn">
  <span>Launch App</span>
</a>
```

### Step 4: Deploy Landing to GitHub Pages

1. Go to: https://github.com/riyadh2500/qms-/settings/pages
2. Source: `main` → `/` (root)
3. Save
4. Wait 2 minutes

**Landing URL:**
```
https://riyadh2500.github.io/qms-
```

---

## ✅ Final URLs

| Component | Platform | URL |
|-----------|----------|-----|
| **Landing Page** | GitHub Pages | `https://riyadh2500.github.io/qms-` |
| **Dashboard** | Vercel | `https://qms-dashboard.vercel.app` |

---

## 🎨 With Custom Domain (Optional)

Buy domain: `qmsfinance.com`

Setup:
- `qmsfinance.com` → GitHub Pages (landing)
- `app.qmsfinance.com` → Vercel (dashboard)

---

## 🐛 Troubleshooting Current Issue

Your 404 is because Vercel is trying to build from root with mixed static/Next.js.

**Quick Fix:**

1. **Delete current Vercel deployment**
2. **Re-deploy with:**
   - Root Directory: `dashboard` ← Key!
   - This tells Vercel to only deploy the Next.js app

---

**Follow Option 1 — it's the cleanest and most reliable!**
