/* ==========================================================================
   email.js - everything about the scorecard e-mail (Nodemailer).
     1. SMTP connection  - every credential comes from .env, nothing is hard-coded
     2. buildScorecard() - turns a Game from MongoDB into the e-mail (HTML + text)
   ========================================================================== */

const nodemailer = require("nodemailer");
const { ROOM_IDS, ROOM_NAMES } = require("./config");

/* ---------------------------------------------------------------------------
   1. SMTP CONNECTION
   The connection is created only when the first e-mail is sent, so the app
   (and the game) still works when SMTP is not configured in .env.
   --------------------------------------------------------------------------- */
let transporter = null;

function mailIsConfigured() {
  return !!(
    process.env.SMTP_HOST &&
    process.env.SMTP_USER &&
    process.env.SMTP_PASS &&
    (process.env.MAIL_FROM || process.env.SMTP_USER)
  );
}

// Returns the Nodemailer transporter. Throws a 503 error if .env has no SMTP settings.
function getTransporter() {
  if (!mailIsConfigured()) {
    const err = new Error("Email sending is not configured on this server.");
    err.status = 503;
    throw err;
  }
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT) || 587;
    // SMTP_SECURE=true (or port 465) -> TLS from the start. Otherwise STARTTLS is used (port 587).
    const secure = String(process.env.SMTP_SECURE || "").toLowerCase() === "true" || port === 465;
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });
  }
  return transporter;
}

// The "From" address shown to the receiver.
function fromAddress() {
  return process.env.MAIL_FROM || `MindVault AI <${process.env.SMTP_USER}>`;
}

/* ---------------------------------------------------------------------------
   2. SCORECARD CONTENT
   Built only from a Game document that was loaded from MongoDB on the server.
   Nothing the browser sends is ever put into the mail.
   --------------------------------------------------------------------------- */

// Escapes HTML so a player name like "<b>x</b>" cannot inject markup into the mail.
function escapeHtml(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// 125 seconds -> "02:05"
function formatTime(seconds) {
  if (seconds === null || seconds === undefined) return "—";
  const mm = Math.floor(seconds / 60).toString().padStart(2, "0");
  const ss = Math.floor(seconds % 60).toString().padStart(2, "0");
  return `${mm}:${ss}`;
}

const STATUS_LABEL = {
  completed: "Completed — all vaults escaped",
  incomplete: "Incomplete — game ended early",
  in_progress: "In progress",
};

function buildScorecard(game, user) {
  // One table row per room
  const rows = ROOM_IDS.map((id) => {
    const r = game.rooms[id];
    const played = r.score !== null && r.score !== undefined;
    let result = "Cleared";
    if (!r.unlocked) result = "Locked";
    else if (!played) result = "Not played";
    else if (!r.passed) result = "Below unlock score";

    return {
      name: ROOM_NAMES[id],
      score: played ? String(r.score) : "—",
      time: formatTime(r.timeSeconds),
      hints: played ? String(r.hintsUsed) : "—",
      attempts: String(r.attempts || 0),
      result,
    };
  });

  const status = STATUS_LABEL[game.completionStatus] || game.completionStatus;
  const when = (game.completedAt || game.updatedAt || new Date()).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
  const subject = `Your MindVault AI scorecard — ${game.totalScore} points`;

  // Small helpers for the inline CSS e-mail clients need
  const th = 'style="padding:8px 10px;text-align:left;font-size:12px;color:#8a8fa8;border-bottom:1px solid #2a2f45;"';
  const td = 'style="padding:10px;font-size:14px;color:#e8e9f3;border-bottom:1px solid #20243a;"';
  const stat = (label, value) =>
    `<td style="padding:12px;background:#1a1d2e;border-radius:8px;text-align:center;">
       <div style="font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#8a8fa8;">${escapeHtml(label)}</div>
       <div style="font-size:22px;font-weight:700;color:#35e0c6;margin-top:4px;">${escapeHtml(value)}</div>
     </td>`;

  const tableRows = rows
    .map(
      (r) => `<tr><td ${td}>${escapeHtml(r.name)}</td><td ${td}>${escapeHtml(r.score)}</td><td ${td}>${escapeHtml(r.time)}</td><td ${td}>${escapeHtml(r.hints)}</td><td ${td}>${escapeHtml(r.attempts)}</td><td ${td}>${escapeHtml(r.result)}</td></tr>`
    )
    .join("");

  const html = `<!DOCTYPE html>
<html><body style="margin:0;padding:24px;background:#0e1020;font-family:Segoe UI,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;margin:0 auto;background:#131627;border:1px solid #2a2f45;border-radius:12px;">
    <tr><td style="padding:28px 28px 8px;">
      <div style="font-size:12px;letter-spacing:.12em;color:#8b6cff;text-transform:uppercase;">MindVault AI</div>
      <h1 style="margin:6px 0 4px;font-size:24px;color:#ffffff;">Your Scorecard</h1>
      <p style="margin:0;color:#8a8fa8;font-size:14px;">Player: ${escapeHtml(user.name)} · ${escapeHtml(when)}</p>
    </td></tr>
    <tr><td style="padding:16px 28px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="8"><tr>
        ${stat("Total score", game.totalScore)}
        ${stat("Time", formatTime(game.totalTimeSeconds))}
        ${stat("Hints", game.totalHints)}
      </tr></table>
      <p style="margin:12px 0 0;font-size:14px;color:#e8e9f3;">Status: <strong>${escapeHtml(status)}</strong> (${game.roomsCleared} of ${ROOM_IDS.length} vaults cleared)</p>
    </td></tr>
    <tr><td style="padding:0 28px 24px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr><th ${th}>Room</th><th ${th}>Score</th><th ${th}>Time</th><th ${th}>Hints</th><th ${th}>Tries</th><th ${th}>Result</th></tr>
        ${tableRows}
      </table>
    </td></tr>
    <tr><td style="padding:0 28px 24px;color:#8a8fa8;font-size:12px;">
      This scorecard was generated from the results saved on the MindVault AI server.
    </td></tr>
  </table>
</body></html>`;

  // Plain-text version for e-mail clients that do not show HTML
  const text = [
    "MindVault AI — Your Scorecard",
    `Player: ${user.name}`,
    `Status: ${status} (${game.roomsCleared}/${ROOM_IDS.length} vaults cleared)`,
    `Total score: ${game.totalScore}`,
    `Total time: ${formatTime(game.totalTimeSeconds)}`,
    `Hints used: ${game.totalHints}`,
    "",
    ...rows.map((r) => `${r.name}: score ${r.score}, time ${r.time}, hints ${r.hints}, tries ${r.attempts} — ${r.result}`),
  ].join("\n");

  return { subject, html, text };
}

module.exports = { getTransporter, fromAddress, buildScorecard };
