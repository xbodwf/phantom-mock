import { Resend } from 'resend';
import { getSettings } from './storage.js';

// 验证码存储（内存中，5分钟过期）
const verificationCodes = new Map<string, { code: string; expiresAt: number }>();

/**
 * 生成6位数字验证码
 */
export function generateVerificationCode(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

async function resolveResendConfig() {
  const settings = await getSettings();
  const apiKey = settings.resend?.apiKey?.trim() || process.env.RESEND_API_KEY || '';
  const from = settings.resend?.from?.trim() || process.env.EMAIL_FROM || 'noreply@modrift.org';
  const brandName = settings.resend?.brandName?.trim() || process.env.SITE_NAME || 'Phantom Mock';
  return { settings, apiKey, from, brandName };
}

function buildCodeEmailHtml(params: {
  title: string;
  description: string;
  code: string;
  footer: string;
}): string {
  return `
    <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;background:#111520;color:#e8edf5;border-radius:12px">
      <h2 style="margin:0 0 8px;font-size:1.4rem;color:#60a5fa">${params.title}</h2>
      <p style="margin:0 0 24px;color:#8a9bbf;font-size:0.95rem">
        ${params.description}
      </p>
      <div style="text-align:center;margin:0 0 24px">
        <span style="display:inline-block;padding:16px 32px;background:#1c2233;border:1.5px solid #2e3a54;border-radius:10px;font-size:2rem;font-weight:700;letter-spacing:0.25em;color:#60a5fa">
          ${params.code}
        </span>
      </div>
      <p style="margin:0;color:#4e5d78;font-size:0.8rem">
        ${params.footer}
      </p>
    </div>
  `;
}

/**
 * 发送验证码邮件（Resend）
 */
export async function sendVerificationEmail(email: string, code: string): Promise<boolean> {
  try {
    const { settings, apiKey, from, brandName } = await resolveResendConfig();

    if (!settings.emailVerificationEnabled) {
      console.log('[Email] Email verification is disabled');
      return true;
    }

    if (!apiKey) {
      console.error('[Email] Resend API key is not configured (settings.resend.apiKey or RESEND_API_KEY)');
      return false;
    }

    const resend = new Resend(apiKey);
    const { data, error } = await resend.emails.send({
      from,
      to: email,
      subject: `Your ${brandName} verification code: ${code}`,
      html: buildCodeEmailHtml({
        title: 'Verify your email',
        description: `Enter the code below to complete your ${brandName} verification. It expires in <strong style="color:#e8edf5">5 minutes</strong>.`,
        code,
        footer: "If you didn't request this, you can safely ignore this email.",
      }),
    });

    if (error) {
      console.error('[Email] Resend error:', error);
      return false;
    }

    console.log('[Email] Verification email sent via Resend:', data?.id);
    return true;
  } catch (error: any) {
    console.error('[Email] Failed to send verification email:', error?.message || error);
    return false;
  }
}

/**
 * 发送测试邮件（后台设置页测试用）
 */
export async function sendTestEmail(to: string): Promise<{ success: boolean; error?: string }> {
  try {
    const { apiKey, from, brandName } = await resolveResendConfig();
    if (!apiKey) {
      return { success: false, error: 'Resend API Key 未配置' };
    }
    const resend = new Resend(apiKey);
    const { error } = await resend.emails.send({
      from,
      to,
      subject: `[${brandName}] Resend 邮件服务测试`,
      html: buildCodeEmailHtml({
        title: 'Resend 配置测试成功',
        description: `这是一封来自 <strong style="color:#e8edf5">${brandName}</strong> 的测试邮件，说明 Resend 发信配置已正常工作。`,
        code: 'OK-200',
        footer: `发件人: ${from}`,
      }),
    });
    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || '发送失败' };
  }
}

/**
 * 存储验证码（5分钟有效期）
 */
export function storeVerificationCode(email: string, code: string): void {
  const expiresAt = Date.now() + 5 * 60 * 1000;
  verificationCodes.set(email.toLowerCase(), { code, expiresAt });

  setTimeout(() => {
    verificationCodes.delete(email.toLowerCase());
  }, 5 * 60 * 1000);
}

/**
 * 验证验证码
 */
export function verifyCode(email: string, code: string): boolean {
  const stored = verificationCodes.get(email.toLowerCase());
  if (!stored) return false;

  if (Date.now() > stored.expiresAt) {
    verificationCodes.delete(email.toLowerCase());
    return false;
  }

  if (stored.code !== code) return false;

  verificationCodes.delete(email.toLowerCase());
  return true;
}

/**
 * 清理过期的验证码（定时任务）
 */
export function cleanupExpiredCodes(): void {
  const now = Date.now();
  for (const [email, data] of verificationCodes.entries()) {
    if (now > data.expiresAt) {
      verificationCodes.delete(email);
    }
  }
}

setInterval(cleanupExpiredCodes, 60 * 1000);
