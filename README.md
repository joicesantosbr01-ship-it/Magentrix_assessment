# Customer Support Dashboard

Take-home assignment for Magentrix — a mini customer support dashboard for support managers to triage, update and comment on tickets.

## Tech stack

- **Backend:** ASP.NET Core Web API (.NET 8, C#), controller-based, in-memory/seeded data to start
- **Frontend:** Vue 3 (`<script setup>`, TypeScript) + Vite + Tailwind CSS v4, Vue Router, Pinia

## Project structure

```
backend/    ASP.NET Core Web API (SupportDashboard.Api)
frontend/   Vue 3 + Tailwind SPA (Vite)
```

## Setup and run

**Backend** (http://localhost:5080, Swagger at `/swagger`):

```powershell
cd backend
dotnet run
```

**Frontend** (http://localhost:5173, proxies `/api/*` to the backend):

```powershell
cd frontend
npm install
npm run dev
```

Run both at once in separate terminals for local development.

## Status

Project scaffold only so far: backend and frontend are wired together (CORS + Vite proxy verified against a `/api/health` endpoint), but ticket management, comments, filtering/sorting and the UI itself are not yet implemented.

## Assumptions and design decisions

_To be filled in as the implementation progresses._

## Extras beyond the brief

_To be filled in as the implementation progresses._
