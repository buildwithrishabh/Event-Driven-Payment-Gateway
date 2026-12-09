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
  <body style="margin:0;padding:0;background-color:#090D16;color:#94A3B8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#090D16;padding:40px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:540px;width:100%;">
            <!-- Brand Header -->
            <tr>
              <td style="padding:0 0 24px 0;">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td align="center" valign="middle" style="width:32px;height:32px;border-radius:8px;background-color:#F8FAFC;color:#090D16;font-weight:700;font-size:16px;line-height:32px;">
                      &#8377;
                    </td>
                    <td valign="middle" style="padding-left:12px;">
                      <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                        <tr>
                          <td style="font-size:16px;font-weight:600;color:#F8FAFC;letter-spacing:-0.02em;line-height:1.2;">
                            ClearLedger
                          </td>
                        </tr>
                        <tr>
                          <td style="padding-top:2px;font-size:11px;font-weight:500;color:#64748B;letter-spacing:0.08em;text-transform:uppercase;line-height:1.2;">
                            PAYMENTS &amp; LEDGER CONSOLE
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Main Email Card -->
            <tr>
              <td style="background-color:#111827;border:1px solid #1E293B;border-radius:12px;padding:32px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <!-- Eyebrow Badge -->
                  <tr>
                    <td style="padding:0 0 16px 0;">
                      <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                        <tr>
                          <td style="border-radius:9999px;background-color:rgba(37,99,235,0.12);border:1px solid rgba(37,99,235,0.3);padding:4px 10px;color:#60A5FA;font-size:11px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;line-height:1.2;">
                            EMAIL VERIFICATION
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>

                  <!-- Headline -->
                  <tr>
                    <td style="padding:0 0 12px 0;">
                      <h1 style="margin:0;font-size:22px;font-weight:600;color:#F8FAFC;letter-spacing:-0.02em;line-height:1.3;">
                        Welcome to ClearLedger, ${safeName}
                      </h1>
                    </td>
                  </tr>

                  <!-- Body Copy -->
                  <tr>
                    <td style="padding:0 0 24px 0;font-size:14px;line-height:1.6;color:#94A3B8;">
                      Confirm your email address to activate your merchant console, access live ledger analytics, and generate scoped server API keys.
                    </td>
                  </tr>

                  <!-- Primary CTA Button -->
                  <tr>
                    <td style="padding:0 0 24px 0;">
                      <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                        <tr>
                          <td align="center" style="border-radius:8px;background-color:#2563EB;">
                            <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 24px;font-size:14px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:8px;">
                              Verify Email Address
                            </a>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>

                  <!-- Fallback Verification Link Box -->
                  <tr>
                    <td style="padding:0 0 24px 0;">
                      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#0B101B;border:1px solid #1E293B;border-radius:8px;">
                        <tr>
                          <td style="padding:14px 16px;">
                            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                              <tr>
                                <td style="padding:0 0 6px 0;font-size:10px;font-weight:600;color:#64748B;text-transform:uppercase;letter-spacing:0.08em;line-height:1.4;">
                                  OR COPY THIS VERIFICATION LINK
                                </td>
                              </tr>
                              <tr>
                                <td style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:12px;line-height:1.5;word-break:break-all;">
                                  <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="color:#93C5FD;text-decoration:none;word-break:break-all;">
                                    ${safeUrl}
                                  </a>
                                </td>
                              </tr>
                            </table>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>

                  <!-- Security Footer inside Card -->
                  <tr>
                    <td style="border-top:1px solid #1E293B;padding:20px 0 0 0;font-size:12px;line-height:1.6;color:#64748B;">
                      This verification link expires in <span style="color:#94A3B8;font-weight:600;">24 hours</span>. If you did not create a ClearLedger store account, you can safely ignore this email.
                    </td>
                  </tr>
                </table>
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
