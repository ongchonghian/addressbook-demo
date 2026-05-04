/**
 * Browser-side demo for TradeTrust address resolution.
 *
 * Resolution order (mirrors TradeTrust behaviour):
 *   1. Local address book (imported CSV).
 *   2. Fallback to third-party resolver API (GET /identifier/:address).
 */

// ---------- DOM ------------------------------------------------------------
const $ = (id) => document.getElementById(id);
const csvFile = $("csvFile");
const csvStatus = $("csvStatus");
const bookList = $("bookList");

const resolverName = $("resolverName");
const resolverEndpoint = $("resolverEndpoint");
const apiHeader = $("apiHeader");
const apiKey = $("apiKey");

const lookupAddress = $("lookupAddress");
const resolveBtn = $("resolveBtn");
const resolveResult = $("resolveResult");
const resolveRaw = $("resolveRaw");

const searchQuery = $("searchQuery");
const searchBtn = $("searchBtn");
const searchResults = $("searchResults");

// ---------- Local address book -------------------------------------------
/** Map<lowercase address, name> */
let addressBook = {};

/** Read a File as text using FileReader. */
const readAsText = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });

/**
 * Minimal CSV parser: first line is the header, supports `identifier,name`
 * (case-insensitive). Handles quoted fields with embedded commas.
 */
function parseCsv(text) {
  const rows = [];
  let cur = [""]; // current row, starts with one empty field
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { cur[cur.length - 1] += '"'; i++; }
        else { inQuotes = false; }
      } else {
        cur[cur.length - 1] += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ",") {
      cur.push("");
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      if (cur.length > 1 || cur[0] !== "") rows.push(cur);
      cur = [""];
    } else {
      cur[cur.length - 1] += c;
    }
  }
  if (cur.length > 1 || cur[0] !== "") rows.push(cur);
  if (rows.length === 0) return [];
  const header = rows[0].map((h) => h.trim().toLowerCase());
  return rows.slice(1).map((r) => {
    const obj = {};
    header.forEach((h, idx) => (obj[h] = (r[idx] || "").trim()));
    return obj;
  });
}

function csvToAddressBook(text) {
  const rows = parseCsv(text);
  const book = {};
  for (const row of rows) {
    const address = row.identifier || row.address;
    const name = row.name;
    if (!address || !name) continue;
    book[address.toLowerCase()] = name;
  }
  return book;
}

function renderBook() {
  bookList.innerHTML = "";
  const keys = Object.keys(addressBook);
  if (keys.length === 0) {
    csvStatus.textContent = "No address book loaded.";
    return;
  }
  csvStatus.textContent = `${keys.length} entries loaded.`;
  for (const k of keys) {
    const li = document.createElement("li");
    li.innerHTML = `<code>${k}</code> → ${addressBook[k]}`;
    bookList.appendChild(li);
  }
}

csvFile.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await readAsText(file);
    addressBook = csvToAddressBook(text);
    renderBook();
  } catch (err) {
    csvStatus.textContent = `Failed to parse: ${err.message}`;
  }
});

// ---------- Third-party resolver client ----------------------------------
function buildHeaders() {
  const headers = { Accept: "application/json" };
  const h = (apiHeader.value || "").trim();
  const k = (apiKey.value || "").trim();
  if (h && k) headers[h] = k;
  return headers;
}

function baseUrl() {
  return (resolverEndpoint.value || "").trim().replace(/\/+$/, "");
}

async function fetchIdentifier(address) {
  const url = `${baseUrl()}/identifier/${encodeURIComponent(address)}`;
  const res = await fetch(url, { headers: buildHeaders() });
  const body = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, body };
}

async function fetchSearch(q) {
  const url = `${baseUrl()}/search?q=${encodeURIComponent(q)}`;
  const res = await fetch(url, { headers: buildHeaders() });
  const body = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, body };
}

// ---------- Resolve flow -------------------------------------------------
async function resolveAddress(addressRaw) {
  const address = (addressRaw || "").trim();
  resolveResult.innerHTML = "";
  resolveRaw.hidden = true;
  resolveRaw.textContent = "";

  if (!address) {
    resolveResult.innerHTML = `<span class="pill err">Enter an address</span>`;
    return;
  }

  // 1) Local address book
  const localHit = addressBook[address.toLowerCase()];
  if (localHit) {
    resolveResult.innerHTML = `
      <span class="name">${localHit}</span>
      <span class="pill local">Local address book</span>
      <span class="source">${address}</span>
    `;
    return;
  }

  // 2) Fallback to third-party resolver
  try {
    const { ok, status, body } = await fetchIdentifier(address);
    resolveRaw.hidden = false;
    resolveRaw.textContent = JSON.stringify(body, null, 2);

    if (ok && body?.identity?.name) {
      const { name, source } = body.identity;
      resolveResult.innerHTML = `
        <span class="name">${name}</span>
        <span class="pill remote">Resolved by: ${resolverName.value || "Remote"}</span>
        ${source ? `<span class="source">Source: ${source}</span>` : ""}
        <span class="source">${address}</span>
      `;
    } else {
      resolveResult.innerHTML = `
        <span class="pill err">Unresolved (${status})</span>
        <span class="source">${address}</span>
      `;
    }
  } catch (err) {
    resolveResult.innerHTML = `<span class="pill err">Network error: ${err.message}</span>`;
  }
}

// ---------- Search flow --------------------------------------------------
async function runSearch(q) {
  searchResults.innerHTML = "";
  if (!q || q.trim().length < 3) {
    searchResults.innerHTML = `<li><span class="pill err">Query must be at least 3 chars</span></li>`;
    return;
  }
  try {
    const { ok, status, body } = await fetchSearch(q);
    if (!ok) {
      searchResults.innerHTML = `<li><span class="pill err">${status}</span> ${body?.message || ""}</li>`;
      return;
    }
    const items = body?.identities || [];
    if (items.length === 0) {
      searchResults.innerHTML = `<li><span class="source">No matches.</span></li>`;
      return;
    }
    for (const it of items) {
      const li = document.createElement("li");
      li.innerHTML = `
        <strong>${it.name}</strong>
        <code>${it.identifier}</code>
        ${it.source ? `<span class="source">— ${it.source}</span>` : ""}
      `;
      searchResults.appendChild(li);
    }
  } catch (err) {
    searchResults.innerHTML = `<li><span class="pill err">Network error: ${err.message}</span></li>`;
  }
}

// ---------- Wire up ------------------------------------------------------
resolveBtn.addEventListener("click", () => resolveAddress(lookupAddress.value));
lookupAddress.addEventListener("keydown", (e) => {
  if (e.key === "Enter") resolveAddress(lookupAddress.value);
});

searchBtn.addEventListener("click", () => runSearch(searchQuery.value));
searchQuery.addEventListener("keydown", (e) => {
  if (e.key === "Enter") runSearch(searchQuery.value);
});

renderBook();
