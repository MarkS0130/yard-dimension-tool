# 🌿 Yard Dimension Tool

An interactive web tool for landscaping designers to upload floor plans, mark dimensions with draggable rulers, define yard zones, and auto-calculate square footage. Built for collaboration — save projects to the cloud and share with clients or teammates.

![License](https://img.shields.io/badge/license-MIT-green)
![Node](https://img.shields.io/badge/node-%3E%3D18-blue)

## Features

- **Image Upload** — Drop in any floor plan, survey, or site photo
- **Set Scale** — Calibrate pixel-to-feet by tracing a known dimension
- **Ruler Tool** — Draw dimension lines with Shift-snap for H/V; drag endpoints to adjust
- **Zone Tool** — Color-coded yard areas (backyard, front yard, side yards, driveway, patio, garden, custom)
- **Auto-Calculate** — Enter width/height per zone → instant square footage
- **Summary Panel** — Full breakdown of all dimensions and total area
- **Cloud Storage** — Save/load projects from anywhere via Supabase
- **Auth** — Email or Google login (Supabase Auth)
- **Collaboration** — Share projects with designers (viewer/editor roles)

## Tech Stack

| Layer      | Tech                                  |
|------------|---------------------------------------|
| Frontend   | React 18, Vite, Tailwind CSS          |
| Backend    | Node.js, Express                      |
| Database   | PostgreSQL (Supabase)                 |
| Auth       | Supabase Auth (JWT)                   |
| Storage    | Supabase Storage (floor plan images)  |
| Hosting    | Vercel (frontend) + Railway (backend) |

## Quick Start

### Prerequisites
- Node.js >= 18
- A free [Supabase](https://supabase.com) account
- Git

### 1. Clone
```bash
git clone https://github.com/YOUR_USERNAME/yard-dimension-tool.git
cd yard-dimension-tool
```

### 2. Set up Supabase
1. Create a new project at [supabase.com](https://supabase.com)
2. Go to **SQL Editor** → paste and run `backend/config/schema.sql`
3. Go to **Storage** → create a bucket called `floor-plans` (set to public)
4. Copy your Project URL and anon key from **Settings → API**

### 3. Backend
```bash
cd backend
npm install
cp .env.example .env    # fill in Supabase credentials
npm run dev
```

### 4. Frontend
```bash
cd frontend
npm install
cp .env.example .env    # fill in Supabase + API URL
npm run dev
```

Open [http://localhost:5173](http://localhost:5173)

## Deployment

**Frontend → Vercel**: `cd frontend && npx vercel`

**Backend → Railway**: Push to GitHub → [railway.app](https://railway.app) → New Project → Deploy from repo → add env vars

## Project Structure
```
yard-dimension-tool/
├── frontend/
│   ├── src/
│   │   ├── components/    # Canvas, Toolbar, Panels
│   │   ├── hooks/         # useProjects, useAuth
│   │   ├── lib/           # Supabase client
│   │   ├── pages/         # Dashboard, Editor
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── package.json
│   └── vite.config.js
├── backend/
│   ├── src/
│   │   ├── routes/        # projects, collaborators
│   │   ├── middleware/     # auth
│   │   └── index.js
│   ├── config/schema.sql
│   └── package.json
└── README.md
```

## License
MIT
