# Cadence

A clean, keyboard-first task workflow board built with React, TypeScript, Express, and Node's built-in SQLite (`node:sqlite`).

## Features

- **Kanban Board + My Focus View**: Switch between drag-and-drop columns (`1`) and a daily execution queue (`2`) grouped into Focus & Due Today, Blocked, Active Pipeline, and Completed.
- **Workflow Guardrails**: Per-column WIP limits with live warnings, **Blocked** reason badges (`B`), and **stale-card aging** indicators (`3d` amber / `7d+` stale).
- **Keyboard-First Speed**: `Ctrl/Cmd+K` Command Palette, `C` / `N` quick add, `J` / `K` navigation, `H` / `L` column moves, `F` focus star, `Enter` task drawer, and `?` shortcuts sheet.
- **Zero-Config Local Persistence**: Data is stored locally in `data/cadence.db` with one-click JSON export.
- **Private Workflows**: New accounts start with no boards. Workflows are private to their creator; owners can share an invite link and approve or decline join requests before access is granted.
- **Live Collaboration**: Authorized workflow members receive board updates over WebSockets, including task moves, without refreshing the page.
- **Task Claims**: Members can freeze a task while working on it; the claimant's name is shown to everyone, and other members cannot edit or move it until it is released.
- **Light & Dark Studio Themes**: Minimal Linear/Notion-inspired interface.

## Getting Started

Requires **Node.js 22.5+** (uses built-in `node:sqlite`).

```bash
npm install
npm run dev
```

- Development: Vite client on `http://localhost:5173` proxying `/api` to Express on `http://localhost:3001`.
- Production:

```bash
npm run build
npm start
```
