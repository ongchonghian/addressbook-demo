# TradeTrust Address Resolver — Reference Implementation

A minimal, runnable reference for the two address-resolution mechanisms described in the TradeTrust docs:

- **Local address book** — CSV imported in the browser (`identifier,name`).
- **Third‑party resolver API** — spec‑compliant Express server implementing:
  - `GET /identifier/:address` → `{ identity: { identifier, name, source? } }`
  - `GET /search?q=<query>` → `{ identities: [ ... ] }`
  - Optional `x-api-key` auth header.

Spec: [Identifier Resolution ADR](https://github.com/Open-Attestation/adr/blob/master/identifier_resolution_api.md) · Docs: [Address Resolver](https://docs.tradetrust.io/docs/how-tos/advanced/address-resolver/).

## Layout

```
addressbook/
├── server/
│   ├── index.js      # Resolver API server (Express)
│   ├── static.js     # Tiny static server for the browser demo
│   └── data.json     # "Database" for the resolver (swap for Google Sheets / DB)
├── client/
│   ├── index.html    # Demo UI
│   ├── app.js        # CSV parsing + local/remote resolution
│   └── sample-addressbook.csv
├── package.json
└── .env.example
```

## Run

```bash
npm install

# 1) Start the resolver API (port 4010)
npm start

# 2) In another terminal, serve the demo UI (port 4001)
npm run serve:client
# open http://localhost:4001
```

Try these addresses from `server/data.json`:

- `0x0103e04ecaa67c4e5a8c6dc1ddda35340e2c6bc8` → **ABC Pte Ltd**
- `0xa6c0cf7a8c8c7a8f4ef0dc6a8a2be3cf5e6c12a2` → **Maritime Shipping Co.**

Import `client/sample-addressbook.csv` to see local-address-book resolution take precedence over the remote resolver.

## API (smoke tests)

```bash
# Successful resolution
curl -H "x-api-key: DEMO" \
  http://localhost:4010/identifier/0x0103e04ecaa67c4e5a8c6dc1ddda35340e2c6bc8

# Unsuccessful resolution
curl -H "x-api-key: DEMO" \
  http://localhost:4010/identifier/0xdeadbeef

# Search
curl -H "x-api-key: DEMO" \
  "http://localhost:4010/search?q=abc"

# Unauthorised
curl http://localhost:4010/identifier/0x0103e04ecaa67c4e5a8c6dc1ddda35340e2c6bc8
```

## Configuration (env vars)

| Var          | Default       | Purpose                                         |
| ------------ | ------------- | ----------------------------------------------- |
| `PORT`       | `4010`        | Resolver server port.                           |
| `API_KEY`    | `DEMO`        | Required value for the auth header; `""` off.   |
| `API_HEADER` | `x-api-key`   | Header name carrying the API key.               |
| `CLIENT_PORT`| `4001`        | Static server port for the browser demo.       |

## Going to production

The server reads `server/data.json` as its "database" so you can run the demo offline. To mirror the Google Sheets setup in the TradeTrust docs, replace `loadEntries()` in `server/index.js` with a call to the Google Sheets API (`SHEETS_API_KEY`, `SHEETS_ID`, `SHEETS_RANGE`) — the rest of the service does not change.
