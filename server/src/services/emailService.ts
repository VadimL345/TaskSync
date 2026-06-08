import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

export async function sendInviteEmail(
  email: string,
  inviterName: string,
  workspaceName: string,
  role: string,
  token: string
): Promise<void> {
  const url = `${process.env.FRONTEND_URL}/accept-invite?token=${token}`;
  const roleLabel = role === 'viewer' ? 'Viewer' : 'Developer';

  await transporter.sendMail({
    from: `"TaskSync" <${process.env.SMTP_USER}>`,
    to: email,
    subject: `You've been invited to join "${workspaceName}" on TaskSync`,
    html: `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 20px;">
    <tr><td align="center">
      <table width="480" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
        <tr>
          <td style="background:linear-gradient(135deg,#4f46e5,#6366f1);padding:32px;text-align:center;">
            <h1 style="margin:0;color:#fff;font-size:22px;font-weight:700;">TaskSync</h1>
            <p style="margin:8px 0 0;color:rgba(255,255,255,0.7);font-size:14px;">Team Task Management</p>
          </td>
        </tr>
        <tr>
          <td style="padding:36px 40px;">
            <h2 style="margin:0 0 8px;font-size:20px;color:#0f172a;">You're invited!</h2>
            <p style="margin:0 0 20px;font-size:15px;color:#475569;line-height:1.6;">
              <strong>${inviterName}</strong> has invited you to join the workspace
              <strong>"${workspaceName}"</strong> as a <strong>${roleLabel}</strong>.
            </p>
            <div style="text-align:center;margin:32px 0;">
              <a href="${url}" style="display:inline-block;background:#4f46e5;color:#fff;text-decoration:none;font-size:15px;font-weight:600;padding:14px 36px;border-radius:10px;">
                Accept Invitation
              </a>
            </div>
            <p style="margin:24px 0 0;font-size:13px;color:#94a3b8;text-align:center;line-height:1.6;">
              This invitation expires in <strong>7 days</strong>.<br>
              Don't have an account? <a href="${process.env.FRONTEND_URL}/register" style="color:#6366f1;">Create one first</a>, then accept the invite.
            </p>
            <hr style="border:none;border-top:1px solid #e2e8f0;margin:28px 0 20px;">
            <p style="margin:0;font-size:12px;color:#cbd5e1;text-align:center;word-break:break-all;">
              Or copy this link: <a href="${url}" style="color:#6366f1;">${url}</a>
            </p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`,
  });
}

export async function sendVerificationEmail(email: string, name: string, token: string): Promise<void> {
  const url = `${process.env.FRONTEND_URL}/verify-email?token=${token}`;

  await transporter.sendMail({
    from: `"TaskSync" <${process.env.SMTP_USER}>`,
    to: email,
    subject: 'Verify your TaskSync account',
    html: `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 20px;">
    <tr><td align="center">
      <table width="480" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
        <tr>
          <td style="background:linear-gradient(135deg,#4f46e5,#6366f1);padding:32px;text-align:center;">
            <div style="display:inline-flex;align-items:center;justify-content:center;width:56px;height:56px;background:rgba(255,255,255,0.15);border-radius:14px;margin-bottom:12px;">
              <span style="font-size:28px;">✓</span>
            </div>
            <h1 style="margin:0;color:#fff;font-size:22px;font-weight:700;">TaskSync</h1>
          </td>
        </tr>
        <tr>
          <td style="padding:36px 40px;">
            <h2 style="margin:0 0 8px;font-size:20px;color:#0f172a;">Hi, ${name}!</h2>
            <p style="margin:0 0 24px;font-size:15px;color:#475569;line-height:1.6;">
              Thanks for signing up. Click the button below to verify your email address and activate your account.
            </p>
            <div style="text-align:center;margin:32px 0;">
              <a href="${url}" style="display:inline-block;background:#4f46e5;color:#fff;text-decoration:none;font-size:15px;font-weight:600;padding:14px 36px;border-radius:10px;">
                Verify Email Address
              </a>
            </div>
            <p style="margin:24px 0 0;font-size:13px;color:#94a3b8;text-align:center;line-height:1.6;">
              This link expires in <strong>24 hours</strong>.<br>
              If you didn't create an account, you can safely ignore this email.
            </p>
            <hr style="border:none;border-top:1px solid #e2e8f0;margin:28px 0 20px;">
            <p style="margin:0;font-size:12px;color:#cbd5e1;text-align:center;word-break:break-all;">
              Or copy this link: <a href="${url}" style="color:#6366f1;">${url}</a>
            </p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`,
  });
}
