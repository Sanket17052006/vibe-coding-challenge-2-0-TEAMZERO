import { sendSmtpEmail } from "./smtp-email";
export async function sendAccountNotice(email: string, kind: "approved" | "rejected" | "password_reset") {
  const text = kind === "approved" ? "Your KhelGrid registration has been approved. Sign in with your verified account." : kind === "rejected" ? "Your KhelGrid registration was not approved. Contact the academy coach for assistance." : "Your KhelGrid password was changed. Existing sessions have been revoked. If you did not request this, contact the academy coach.";
  await sendSmtpEmail({ to: email, subject: kind === "password_reset" ? "KhelGrid password changed" : "KhelGrid registration decision", html: `<p>${text}</p><p>Account recovery does not change academy approval or suspension status.</p>` });
}
