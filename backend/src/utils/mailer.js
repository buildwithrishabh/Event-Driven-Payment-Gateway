import nodemailer from "nodemailer";
import { logger } from "../config/logger.js";

const BREVO_API_URL = "https://api.brevo.com/v3/smtp/email";

const smtpTransporter =
  process.env.SMTP_HOST && process.env.SMTP_USER
    ? nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: Number(process.env.SMTP_PORT) === 465,
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
      })
    : null;

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function parseSender() {
  if (process.env.BREVO_SENDER_EMAIL) {
    return {
      email: process.env.BREVO_SENDER_EMAIL,
      ...(process.env.BREVO_SENDER_NAME && {
        name: process.env.BREVO_SENDER_NAME,
      }),
    };
  }

  const rawFrom = process.env.EMAIL_FROM || process.env.SMTP_USER || "";
  const match = rawFrom.match(/^(?:"?([^"]*)"?\s)?<([^>]+)>$/);
  if (match) {
    return {
      email: match[2].trim(),
      ...(match[1]?.trim() && { name: match[1].trim() }),
    };
  }

  return rawFrom ? { email: rawFrom.trim() } : null;
}

async function sendViaBrevo({ to, toName, subject, htmlContent }) {
  const sender = parseSender();
  if (!sender?.email) {
    throw new Error(
      "Brevo sender email is not configured (set BREVO_SENDER_EMAIL or EMAIL_FROM)",
    );
  }

  const response = await fetch(BREVO_API_URL, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "api-key": process.env.BREVO_API_KEY,
    },
    body: JSON.stringify({
      sender,
      to: [{ email: to, ...(toName && { name: toName }) }],
      subject,
      htmlContent,
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Brevo API error (${response.status}): ${errorBody}`);
  }
}

function buildVerificationEmailHtml({ name, verifyUrl }) {
  const safeName = escapeHtml(name);
  const safeUrl = escapeHtml(verifyUrl);

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="color-scheme" content="dark" />
    <meta name="supported-color-schemes" content="dark" />
    <title>Verify your ClearLedger email</title>
  </head>
  <body style="margin:0;padding:0;background-color:#0c0d0e;color:#d4d4d8;font-family:'Plus Jakarta Sans','Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;-webkit-font-smoothing:antialiased;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#0c0d0e;padding:40px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:540px;">
            <!-- Brand Header -->
            <tr>
              <td style="padding:0 0 24px 0;">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td style="width:32px;height:32px;border-radius:8px;background-color:#4f46e5;background-image:linear-gradient(135deg,#4f46e5 0%,#4338ca 100%);text-align:center;vertical-align:middle;color:#ffffff;font-weight:700;font-size:15px;letter-spacing:-0.02em;">
                      C
                    </td>
                    <td style="padding-left:12px;vertical-align:middle;">
                      <div style="font-size:16px;font-weight:700;color:#fafafa;letter-spacing:-0.02em;line-height:1.2;">
                        ClearLedger
                      </div>
                      <div style="font-size:11px;font-weight:500;color:#71717a;letter-spacing:0.06em;text-transform:uppercase;margin-top:2px;">
                        Payments &amp; Ledger Console
                      </div>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Main Card -->
            <tr>
              <td style="background-color:#16171a;border:1px solid #232529;border-radius:12px;padding:32px;">
                <div style="display:inline-block;padding:4px 10px;border-radius:9999px;background-color:rgba(99,102,241,0.14);border:1px solid rgba(99,102,241,0.28);color:#a5b4fc;font-size:11px;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;margin-bottom:16px;">
                  Email Verification
                </div>

                <h1 style="margin:0 0 12px 0;font-size:22px;font-weight:700;color:#fafafa;letter-spacing:-0.02em;line-height:1.3;">
                  Welcome to ClearLedger, ${safeName}
                </h1>

                <p style="margin:0 0 24px 0;font-size:14px;line-height:1.65;color:#a1a1aa;">
                  Confirm your email address to activate your merchant console, access live ledger analytics, and generate API keys.
                </p>

                <!-- CTA Button -->
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px 0;">
                  <tr>
                    <td style="border-radius:8px;background-color:#4f46e5;background-image:linear-gradient(135deg,#4f46e5 0%,#4338ca 100%);">
                      <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 22px;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none;letter-spacing:-0.01em;">
                        Verify Email Address
                      </a>
                    </td>
                  </tr>
                </table>

                <!-- Recessed Fallback Link Well -->
                <div style="background-color:#111214;border:1px solid #232529;border-radius:8px;padding:14px 16px;">
                  <div style="font-size:11px;font-weight:600;color:#71717a;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:6px;">
                    Or copy this verification link
                  </div>
                  <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="font-family:'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:1.5;color:#a5b4fc;text-decoration:none;word-break:break-all;">
                    ${safeUrl}
                  </a>
                </div>
              </td>
            </tr>

            <!-- Footer -->
            <tr>
              <td style="padding:20px 4px 0 4px;">
                <p style="margin:0 0 6px 0;font-size:12px;line-height:1.5;color:#71717a;">
                  This verification link expires in <span style="color:#d4d4d8;font-weight:500;">24 hours</span>.
                </p>
                <p style="margin:0;font-size:12px;line-height:1.5;color:#71717a;">
                  If you did not create a ClearLedger merchant account, you can safely ignore this email.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

/**
 * Send account email verification link via Brevo API (preferred), SMTP fallback, or dev log.
 */
export async function sendVerificationEmail({ to, name, verifyUrl }) {
  const subject = "Verify your ClearLedger Merchant Email";
  const htmlContent = buildVerificationEmailHtml({ name, verifyUrl });

  if (process.env.BREVO_API_KEY) {
    await sendViaBrevo({ to, toName: name, subject, htmlContent });
    return;
  }

  if (smtpTransporter) {
    await smtpTransporter.sendMail({
      from: process.env.EMAIL_FROM || process.env.SMTP_USER,
      to,
      subject,
      html: htmlContent,
    });
    return;
  }

  logger.info("[DEV EMAIL] Verify email link", { to, verifyUrl });
}
