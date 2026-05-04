/**
 * TradeTrust 3rd-Party Identifier Resolver — reference implementation.
 *
 * Implements the API spec from:
 *   https://github.com/Open-Attestation/adr/blob/master/identifier_resolution_api.md
 *
 *   GET /identifier/:address   -> { identity: { identifier, name, source? } }
 *   GET /search?q=<query>      -> { identities: [ ... ] }
 *
 * Auth: optional `x-api-key` header (configure via API_KEY env var).
 */

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const express = require("express");
const cors = require("cors");

// --- Config ---------------------------------------------------------------
const PORT = Number(process.env.PORT || 4010);
const API_KEY = process.env.API_KEY || "DEMO"; // set to "" to disable auth
const API_HEADER = (process.env.API_HEADER || "x-api-key").toLowerCase();
const DATA_FILE = path.join(__dirname, "data.json");

// --- Data source (JSON file; swap for Google Sheets / DB in production) ---
function loadEntries() {
  const raw = fs.readFileSync(DATA_FILE, "utf8");
  const parsed = JSON.parse(raw);
  return (parsed.entries || []).map((e) => ({
    ...e,
    identifier: String(e.identifier).toLowerCase(),
  }));
}

let entries = loadEntries();

// Hot-reload data.json while developing.
fs.watchFile(DATA_FILE, { interval: 1000 }, () => {
  try {
    entries = loadEntries();
    console.log(`[resolver] data.json reloaded (${entries.length} entries)`);
  } catch (err) {
    console.error("[resolver] failed to reload data.json:", err.message);
  }
});

// --- Helpers --------------------------------------------------------------
const newRequestId = () => crypto.randomUUID();

function requireApiKey(req, res, next) {
  if (!API_KEY) return next(); // auth disabled
  const key = req.headers[API_HEADER];
  if (key !== API_KEY) {
    return res.status(401).json({
      requestId: newRequestId(),
      message: "Unauthorized: missing or invalid API key",
    });
  }
  next();
}

// --- App ------------------------------------------------------------------
const app = express();
app.use(cors());
app.use(express.json());

app.get("/", (_req, res) => {
  res.json({
    service: "tradetrust-address-resolver-demo",
    endpoints: ["GET /identifier/:address", "GET /search?q=<query>"],
    entries: entries.length,
  });
});

// GET /identifier/:address
app.get("/identifier/:address", requireApiKey, (req, res) => {
  const address = String(req.params.address || "").toLowerCase();
  const match = entries.find((e) => e.identifier === address);

  if (!match) {
    return res.status(404).json({
      requestId: newRequestId(),
      message: `No profile found for ${req.params.address}`,
    });
  }

  const identity = { identifier: match.identifier, name: match.name };
  if (match.source) identity.source = match.source;
  res.status(200).json({ identity });
});

// GET /search?q=<query>
app.get("/search", requireApiKey, (req, res) => {
  const q = String(req.query.q || "").trim();
  if (q.length < 3) {
    return res.status(400).json({
      requestId: newRequestId(),
      message: "Query string needs to be at least 3 characters",
    });
  }

  const needle = q.toLowerCase();
  const identities = entries
    .filter(
      (e) =>
        e.identifier.includes(needle) ||
        (e.name && e.name.toLowerCase().includes(needle))
    )
    .map((e) => {
      const identity = { identifier: e.identifier, name: e.name };
      if (e.source) identity.source = e.source;
      return identity;
    });

  res.status(200).json({ identities });
});

// Fallback
app.use((_req, res) => {
  res.status(404).json({
    requestId: newRequestId(),
    message: "Not found",
  });
});

app.listen(PORT, () => {
  console.log(
    `[resolver] listening on http://localhost:${PORT} (entries: ${entries.length}, auth: ${
      API_KEY ? `${API_HEADER}=<set>` : "disabled"
    })`
  );
});
