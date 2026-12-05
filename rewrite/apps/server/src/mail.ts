// Sends the sign-in code. Without RESEND_API_KEY the code is only printed
// to the server log, which is enough for local testing.
export async function sendOtpEmail(email: string, otp: string) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM;
  if (!key || !from) {
    console.log(`[auth] sign-in code for ${email}: ${otp}`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: email,
      subject: `Your Package sign-in code: ${otp}`,
      text: `Your sign-in code is ${otp}. It expires in 10 minutes.`,
    }),
  });
  if (!res.ok) console.error("[auth] email send failed", res.status, await res.text());
}
