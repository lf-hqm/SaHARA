/**
 * server.js
 * Lightweight local Node.js dev server so you can run & test SaHARA locally
 * in VS Code (`node server.js` -> http://localhost:3000) using the EXACT same
 * API handlers that Vercel deploys automatically from `/api/`.
 */

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { URL } = require("node:url");

// Load optional .env file locally without needing dotenv package
const envPath = path.join(__dirname, ".env");
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx > 0) {
      const k = trimmed.slice(0, eqIdx).trim();
      const v = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "");
      if (k && process.env[k] === undefined) process.env[k] = v;
    }
  }
}

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, "public");

const ROUTES = {
  "/api/health": require("./api/health"),
  "/api/auth/login": require("./api/auth/login"),
  "/api/auth/register": require("./api/auth/register"),
  "/api/auth/logout": require("./api/auth/logout"),
  "/api/auth/me": require("./api/auth/me"),
  "/api/graduates": require("./api/graduates/index"),
  "/api/companies": require("./api/companies/index"),
  "/api/referrals": require("./api/referrals/index"),
  "/api/demands": require("./api/demands/index"),
  "/api/analytics": require("./api/analytics/index"),
  "/api/export/csv": require("./api/export/csv"),
};
const graduateByIdHandler = require("./api/graduates/[id]");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
};

const server = http.createServer(async (req, res) => {
  try {
    const parsedUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    const pathname = parsedUrl.pathname.replace(/\/+$/, "") || "/";

    // Attach parsed query params like Vercel does
    req.query = Object.fromEntries(parsedUrl.searchParams.entries());

    // Security headers matching vercel.json
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");

    // 1. Exact API route match
    if (ROUTES[pathname]) {
      return await ROUTES[pathname](req, res);
    }

    // 2. Dynamic API route: /api/graduates/:id
    const gradMatch = pathname.match(/^\/api\/graduates\/([^/]+)$/);
    if (gradMatch) {
      req.query.id = decodeURIComponent(gradMatch[1]);
      return await graduateByIdHandler(req, res);
    }

    // 3. Unknown API route
    if (pathname.startsWith("/api/")) {
      res.statusCode = 404;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      return res.end(JSON.stringify({ error: `API endpoint not found: ${pathname}` }));
    }

    // 4. Static files in /public (prevent path traversal)
    const relFile = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
    const absFile = path.resolve(PUBLIC_DIR, relFile);
    if (!absFile.startsWith(PUBLIC_DIR)) {
      res.statusCode = 403;
      return res.end("Forbidden");
    }

    const targetFile = fs.existsSync(absFile) && fs.statSync(absFile).isFile()
      ? absFile
      : path.join(PUBLIC_DIR, "index.html");

    const ext = path.extname(targetFile).toLowerCase();
    res.statusCode = 200;
    res.setHeader("Content-Type", MIME[ext] || "application/octet-stream");
    fs.createReadStream(targetFile).pipe(res);
  } catch (err) {
    console.error("[SaHARA Server Error]", err);
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify({ error: "Internal server error" }));
  }
});

server.listen(PORT, () => {
  const mode = process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
    ? "Supabase PostgreSQL (Cloud)"
    : "Instant Demo Mode (In-Memory Seed)";
  console.log(`\n  SaHARA MVP running at http://localhost:${PORT}`);
  console.log(`  Database Mode: ${mode}`);
  console.log(`  Press Ctrl+C to stop.\n`);
});
