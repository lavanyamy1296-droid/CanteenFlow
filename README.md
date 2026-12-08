# CanteenFlow — Full-Stack College Canteen Management

A responsive college canteen ordering and kitchen-management application with a working Node.js backend and browser frontend.

## Requirements
- Node.js 18 or newer
- VS Code (optional)

## Run on Windows PowerShell
1. Extract the ZIP.
2. Open PowerShell in the folder containing `package.json` and `server.js`.
3. Run:

```powershell
node --version
npm.cmd start
```

4. Open **http://localhost:3000**

No `npm install` is required. The backend uses Node.js built-in modules only.

## Features
- Student-facing menu with search and cart
- Place orders with customer name and optional phone number
- Live kitchen order board with status updates
- Menu management: add items and toggle availability
- Dashboard counts and daily sales total
- Persistent JSON data in `data/store.json`
- Responsive layout and dark mode

## API
- `GET /api/health`
- `GET /api/dashboard`
- `GET /api/menu?q=&category=`
- `POST /api/menu`
- `PATCH /api/menu/:id`
- `GET /api/orders?q=&status=`
- `POST /api/orders`
- `PATCH /api/orders/:id`

Order statuses: `Placed`, `Preparing`, `Ready`, `Completed`, `Cancelled`.

## Notes
This is a local demonstration app. It does not process real payments or send SMS notifications. The sample orders are demo records; new orders are saved to the JSON data file.
