/**
 * Tiny static-file server for the browser demo in `client/`.
 * Run:  node server/static.js
 * Then open: http://localhost:4001
 */
const path = require("path");
const express = require("express");

const PORT = Number(process.env.CLIENT_PORT || 4001);
const app = express();
app.use(express.static(path.join(__dirname, "..", "client")));
app.listen(PORT, () => {
  console.log(`[client] serving http://localhost:${PORT}`);
});
