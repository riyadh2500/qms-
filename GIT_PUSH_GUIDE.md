# Git Push Guide — QMS Finance

Complete step-by-step guide to push this project to GitHub.

---

## 📋 Prerequisites

### 1. Install Git (if not installed)

**Download Git for Windows:**
- Visit: https://git-scm.com/download/win
- Download and install
- During installation, select "Git from the command line and also from 3rd-party software"
- After installation, **restart PowerShell/Terminal**

**Verify Installation:**
```bash
git --version
```

---

## 🚀 Push to GitHub — Complete Steps

### Step 1: Open PowerShell in Project Directory

```bash
cd C:\Users\AJmul\Desktop\q
```

### Step 2: Check Current Files

```bash
ls
```

You should see:
- `dashboard/` folder
- `index.html`
- `README.md`
- `package.json`
- etc.

### Step 3: Create .gitignore (Important!)

**Create a file named `.gitignore` with this content:**

```
# Dependencies
node_modules/
dashboard/node_modules/

# Build outputs
dashboard/.next/
dashboard/out/
*.log

# Environment files
.env
.env.local
.env.*.local

# OS files
.DS_Store
Thumbs.db
desktop.ini

# IDE
.vscode/
.idea/
*.swp
*.swo

# Temporary files
*.tmp
*.temp
~*
```

**Create it via PowerShell:**
```powershell
@"
# Dependencies
node_modules/
dashboard/node_modules/

# Build outputs
dashboard/.next/
dashboard/out/
*.log

# Environment files
.env
.env.local
.env.*.local

# OS files
.DS_Store
Thumbs.db
desktop.ini

# IDE
.vscode/
.idea/
*.swp
*.swo

# Temporary files
*.tmp
*.temp
~*
"@ | Out-File -FilePath .gitignore -Encoding utf8
```

### Step 4: Initialize Git

```bash
git init
```

### Step 5: Configure Git User (First Time Only)

```bash
git config user.name "riyadh2500"
git config user.email "riyadh2500@users.noreply.github.com"
```

### Step 6: Add All Files

```bash
git add .
```

**Check what will be committed:**
```bash
git status
```

### Step 7: Create First Commit

```bash
git commit -m "Initial commit: QMS Finance - Quantum-resistant blockchain platform"
```

### Step 8: Rename Branch to `main`

```bash
git branch -M main
```

### Step 9: Add GitHub Remote

```bash
git remote add origin https://github.com/riyadh2500/qms-.git
```

**Verify remote:**
```bash
git remote -v
```

Should show:
```
origin  https://github.com/riyadh2500/qms-.git (fetch)
origin  https://github.com/riyadh2500/qms-.git (push)
```

### Step 10: Push to GitHub

```bash
git push -u origin main
```

**If prompted for credentials:**
- **Username:** `riyadh2500`
- **Password:** Use **Personal Access Token** (not your GitHub password)

---

## 🔑 GitHub Personal Access Token

If you don't have a token:

1. Go to: https://github.com/settings/tokens
2. Click **"Generate new token"** → **"Generate new token (classic)"**
3. **Name:** `QMS Finance Deploy`
4. **Expiration:** 90 days (or No expiration)
5. **Scopes:** Check `repo` (Full control of private repositories)
6. Click **"Generate token"**
7. **Copy the token** (you won't see it again!)
8. Use this token as your password when pushing

---

## ✅ Alternative: GitHub Desktop (Easier)

If Git commands are complex, use **GitHub Desktop**:

1. Download: https://desktop.github.com/
2. Install and login with your GitHub account
3. Click **"Add"** → **"Add Existing Repository"**
4. Select `C:\Users\AJmul\Desktop\q`
5. Click **"Publish repository"** → Select `riyadh2500/qms-`
6. Done!

---

## 🐛 Troubleshooting

### Error: "Repository not found"

Make sure the repository exists on GitHub:
```bash
# Visit in browser:
https://github.com/riyadh2500/qms-
```

If it doesn't exist, create it first:
1. Go to: https://github.com/new
2. **Repository name:** `qms-`
3. **Public** or **Private**
4. **Don't** initialize with README (we already have one)
5. Click **"Create repository"**

### Error: "Authentication failed"

Use **Personal Access Token** instead of password (see section above).

### Error: "Large files"

If some files are too large (>100MB):
```bash
# Check large files
git ls-files -s | awk '$4 > 100000000 {print $4, $2}'

# Add to .gitignore if needed
```

---

## 📂 What Gets Pushed

✅ **Included:**
- All HTML files (index.html, mission.html, etc.)
- Dashboard source code (components, lib, app)
- package.json files
- README.md
- Images, videos (if < 100MB each)

❌ **Excluded (via .gitignore):**
- node_modules/ (too large, can be reinstalled)
- .next/ build cache
- .env files (sensitive)
- Logs and temp files

---

## 🔄 Future Updates

After making changes:

```bash
# Check changes
git status

# Add all changes
git add .

# Commit with message
git commit -m "Update: description of changes"

# Push to GitHub
git push
```

---

## 📝 Summary Commands (Quick Reference)

```bash
# One-time setup
git init
git config user.name "riyadh2500"
git config user.email "riyadh2500@users.noreply.github.com"

# Every commit
git add .
git commit -m "Your commit message"
git push

# First push only
git branch -M main
git remote add origin https://github.com/riyadh2500/qms-.git
git push -u origin main
```

---

## ✨ After Successful Push

Your code will be available at:
```
https://github.com/riyadh2500/qms-
```

You can:
- ✅ View code online
- ✅ Share with team
- ✅ Deploy to hosting (Vercel, Netlify, etc.)
- ✅ Enable GitHub Pages for landing page

---

**Need help? Run these commands and share the output:**

```bash
git --version
git status
git remote -v
```
