# QMS Finance — Quantum-Resistant Blockchain Platform

Complete ecosystem with landing page and dashboard.

---

## 🚀 Quick Start (Both Services)

```bash
npm start
```

This will start:
- **Landing Page:** http://localhost:8000
- **Dashboard:** http://localhost:3000

---

## 📂 Project Structure

```
q/
├── index.html              # Landing page (Hero section)
├── mission.html            # Mission page
├── quantum-hero.html       # Quantum hero variant
├── dashboard/              # Next.js dashboard
│   ├── app/
│   ├── components/
│   ├── lib/
│   └── package.json
├── package.json            # Root config (runs both)
└── README.md               # This file
```

---

## 🛠️ Development Commands

### Start Everything (Recommended)
```bash
npm start
```

### Individual Services

#### Landing Page Only
```bash
npm run start:landing
# Opens on http://localhost:8000
```

#### Dashboard Only
```bash
npm run start:dashboard
# Opens on http://localhost:3000
```

---

## 🌐 URLs

| Service | URL | Description |
|---------|-----|-------------|
| **Landing Page** | http://localhost:8000 | Hero section, features, mission |
| **Dashboard** | http://localhost:3000 | Full DeFi & analytics dashboard |

---

## 📦 Installation

### First Time Setup:

```bash
# Install root dependencies (concurrently)
npm install

# Install dashboard dependencies
cd dashboard
npm install
cd ..

# Start everything
npm start
```

---

## ✨ Features

### Landing Page (Port 8000)
- ✅ Hero section with 3D animations
- ✅ Quantum-resistant features showcase
- ✅ Mission & vision statements
- ✅ Call-to-action buttons
- ✅ Responsive design

### Dashboard (Port 3000)
- ✅ **DeFi:** Token Overview, Swap, Send, Liquidity
- ✅ **Explorer:** Blocks, Transactions, Contracts
- ✅ **QMS Crypto:** ML-DSA-44 key generation, signatures
- ✅ **PQ Wallet:** Post-quantum smart accounts
- ✅ **Developer Tools:** Contract playground, API access
- ✅ **Analytics:** Network stats, portfolio tracker
- ✅ **PoUW:** Proof of Useful Work AI tasks

---

## 🔧 Troubleshooting

### Port Already in Use

**Landing page (8000):**
```bash
# Windows
netstat -ano | findstr :8000
taskkill /PID <PID> /F
```

**Dashboard (3000):**
```bash
# Windows
netstat -ano | findstr :3000
taskkill /PID <PID> /F
```

### Restart Services

```bash
# Stop current processes (Ctrl+C in terminal)
# Then restart:
npm start
```

---

## 📝 Notes

- Landing page uses **Python HTTP server** (simple static files)
- Dashboard uses **Next.js 14.2.5** (React framework)
- Both services run simultaneously with `concurrently`
- Landing page persists across browser refreshes
- Dashboard auto-reloads on code changes

---

## 🎯 Next Steps

1. **Open:** http://localhost:8000 (Landing page)
2. **Click "Launch Dashboard"** → Goes to http://localhost:3000
3. **Connect MetaMask** to QMS Testnet (Chain ID: 19480)
4. **Explore features** (Token overview, Swap, QMS Crypto, etc.)

---

## 📄 License

MIT License — QMS Finance Team
