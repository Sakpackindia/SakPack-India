const BRAND = {
  ink: "#4a1029",
  ivory: "#f7f3ea",
  gold: "#caa14b",
  goldDark: "#8a6626",
  cardBg: "#5c1531",
  border: "#6b2a44",
};

export async function sendBrevoEmail({ to, subject, html }) {
  const apiKey = process.env.BREVO_API_KEY;
  const senderEmail = process.env.BREVO_SENDER_EMAIL || "noreply@sakpackindia.com";
  const senderName = process.env.BREVO_SENDER_NAME || "Sakpack India";

  if (!apiKey) {
    console.log(`[DEV MODE EMAIL] To: ${to}, Subject: ${subject}\n${html}`);
    return { success: true };
  }

  try {
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        accept: "application/json",
        "api-key": apiKey,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        sender: { name: senderName, email: senderEmail },
        to: [{ email: to }],
        subject,
        htmlContent: html,
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error("Brevo API Error:", errText);
      return { error: "Failed to send email. Please try again." };
    }

    return { success: true };
  } catch (e) {
    console.error("Brevo send error:", e);
    return { error: "Failed to send email: " + e.message };
  }
}

function emailShell(heading, bodyHtml) {
  return `
    <div style="font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 32px; border: 1px solid ${BRAND.border}; border-radius: 24px; background-color: ${BRAND.ink}; color: ${BRAND.ivory}; text-align: center;">
      <h1 style="color: ${BRAND.gold}; font-size: 22px; font-weight: bold; letter-spacing: 2px; margin: 0 0 24px; font-family: Georgia, serif;">SAKPACK INDIA</h1>
      <hr style="border: 0; border-top: 1px solid ${BRAND.border}; margin: 0 0 24px;" />
      <h2 style="color: ${BRAND.ivory}; font-size: 19px; font-weight: 600; margin: 0 0 8px;">${heading}</h2>
      ${bodyHtml}
      <hr style="border: 0; border-top: 1px solid ${BRAND.border}; margin: 28px 0 20px;" />
      <p style="color: ${BRAND.gold}; opacity: 0.7; font-size: 11px; margin: 0;">&copy; ${new Date().getFullYear()} Sakpack India. All rights reserved.</p>
    </div>
  `;
}

export function otpEmailHtml(otp) {
  return emailShell(
    "Verify your email",
    `
      <p style="color: ${BRAND.ivory}; opacity: 0.75; font-size: 14px; line-height: 1.6; margin: 0 0 28px; max-width: 360px; margin-left: auto; margin-right: auto;">
        Enter the 6-digit code below to confirm your email and finish creating your account.
      </p>
      <div style="display: inline-block; font-size: 32px; font-weight: bold; letter-spacing: 8px; color: ${BRAND.gold}; padding: 14px 28px; border: 1.5px solid ${BRAND.goldDark}; border-radius: 16px; background-color: ${BRAND.cardBg};">
        ${otp}
      </div>
      <p style="color: ${BRAND.ivory}; opacity: 0.5; font-size: 12px; line-height: 1.5; margin: 24px 0 0;">
        This code is valid for 10 minutes.<br />If you did not request this, please ignore this email.
      </p>
    `
  );
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

// advancePaid / balanceDue are only passed for partial-payment orders.
export function orderConfirmationEmailHtml({ orderNumber, customerName, items, totalAmount, advancePaid, balanceDue }) {
  const amountRow = (label, amount) => `
        <tr>
          <td style="padding: 8px 0 0; text-align: left; color: ${BRAND.ivory}; font-size: 13px;">${label}</td>
          <td style="padding: 8px 0 0; text-align: right; color: ${BRAND.gold}; font-size: 13px; font-weight: 600;">₹${Number(amount).toLocaleString("en-IN")}</td>
        </tr>
      `;
  const partialRows = advancePaid
    ? amountRow("Advance paid online", advancePaid) + amountRow("To pay on delivery", balanceDue)
    : "";
  const itemsHtml = (items || [])
    .map(
      (item) => `
        <tr>
          <td style="padding: 10px 0; border-bottom: 1px solid ${BRAND.border}; text-align: left; color: ${BRAND.ivory}; font-size: 13px;">${escapeHtml(item.name)} &times;${item.quantity}</td>
          <td style="padding: 10px 0; border-bottom: 1px solid ${BRAND.border}; text-align: right; color: ${BRAND.gold}; font-size: 13px; font-weight: 600;">₹${Number(item.lineTotal).toLocaleString("en-IN")}</td>
        </tr>
      `
    )
    .join("");

  return emailShell(
    "Order Confirmed!",
    `
      <p style="color: ${BRAND.ivory}; opacity: 0.75; font-size: 14px; line-height: 1.6; margin: 0 0 24px; max-width: 360px; margin-left: auto; margin-right: auto;">
        Hi ${escapeHtml(customerName)}, thank you for shopping with us! Your order has been placed successfully and is being prepared for dispatch.
      </p>
      <div style="display: inline-block; font-size: 13px; font-weight: 600; letter-spacing: 1px; color: ${BRAND.gold}; padding: 10px 20px; border: 1.5px solid ${BRAND.goldDark}; border-radius: 999px; background-color: ${BRAND.cardBg}; margin-bottom: 20px;">
        Order Ref: ${orderNumber}
      </div>
      <table style="width: 100%; max-width: 360px; margin: 0 auto; border-collapse: collapse;">
        ${itemsHtml}
        <tr>
          <td style="padding: 14px 0 0; text-align: left; color: ${BRAND.ivory}; font-size: 15px; font-weight: 700;">Total</td>
          <td style="padding: 14px 0 0; text-align: right; color: ${BRAND.gold}; font-size: 15px; font-weight: 700;">₹${Number(totalAmount).toLocaleString("en-IN")}</td>
        </tr>
        ${partialRows}
      </table>
      <p style="color: ${BRAND.ivory}; opacity: 0.5; font-size: 12px; line-height: 1.5; margin: 24px 0 0;">
        We'll notify you again once your order ships.
      </p>
    `
  );
}

export function claimOrdersEmailHtml(link, minutes) {
  return emailShell(
    "Add your orders",
    `
      <p style="color: ${BRAND.ivory}; opacity: 0.75; font-size: 14px; line-height: 1.6; margin: 0 0 28px; max-width: 360px; margin-left: auto; margin-right: auto;">
        You asked to add the orders you placed as a guest to your Sakpack India account.
      </p>
      <a href="${link}" style="display: inline-block; font-size: 14px; font-weight: 600; letter-spacing: 1px; text-transform: uppercase; color: ${BRAND.ink}; padding: 14px 32px; border-radius: 999px; background: linear-gradient(135deg, #a97c2f 0%, #f1d989 45%, #caa14b 70%, #8a6626 100%); text-decoration: none;">
        Add My Orders
      </a>
      <p style="color: ${BRAND.ivory}; opacity: 0.5; font-size: 12px; line-height: 1.5; margin: 24px 0 0;">
        This link is valid for ${minutes} minutes.<br />If you did not request this, please ignore this email.
      </p>
    `
  );
}

export function resetPasswordEmailHtml(link) {
  return emailShell(
    "Reset your password",
    `
      <p style="color: ${BRAND.ivory}; opacity: 0.75; font-size: 14px; line-height: 1.6; margin: 0 0 28px; max-width: 360px; margin-left: auto; margin-right: auto;">
        We received a request to reset your Sakpack India account password. Click the button below to choose a new one.
      </p>
      <a href="${link}" style="display: inline-block; font-size: 14px; font-weight: 600; letter-spacing: 1px; text-transform: uppercase; color: ${BRAND.ink}; padding: 14px 32px; border-radius: 999px; background: linear-gradient(135deg, #a97c2f 0%, #f1d989 45%, #caa14b 70%, #8a6626 100%); text-decoration: none;">
        Reset Password
      </a>
      <p style="color: ${BRAND.ivory}; opacity: 0.5; font-size: 12px; line-height: 1.5; margin: 24px 0 0;">
        This link is valid for 30 minutes.<br />If you did not request this, please ignore this email — your password will not change.
      </p>
    `
  );
}
