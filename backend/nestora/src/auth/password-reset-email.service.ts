import { Injectable } from '@nestjs/common';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { createTransport } from 'nodemailer';

interface PasswordResetEmail {
  to: string;
  token: string;
  tokenHash: string;
  expiresAt: Date;
}

interface DevelopmentResetLink {
  email: string;
  tokenHash: string;
  expiresAt: string;
  iv: string;
  tag: string;
  ciphertext: string;
}

@Injectable()
export class PasswordResetEmailService {
  private readonly developmentLinks = new Map<string, DevelopmentResetLink>();
  private loadPromise: Promise<void> | null = null;
  private writes = Promise.resolve();

  private get developmentLinkPath(): string {
    return process.env.NESTORA_DEV_RESET_LINK_STORE?.trim() || join(process.cwd(), '.local', 'dev-password-reset-links.json');
  }

  async send({ to, token, tokenHash, expiresAt }: PasswordResetEmail): Promise<void> {
    const isDevelopment = process.env.NODE_ENV === 'development';
    const frontendUrl = isDevelopment ? 'http://localhost:3001' : process.env.FRONTEND_URL?.trim() || '';
    if (!frontendUrl) throw new Error('FRONTEND_URL is not configured');

    const resetUrl = new URL(`/mail/${encodeURIComponent(token)}`, frontendUrl);
    const link = resetUrl.toString();
    if (isDevelopment) {
      await this.ensureDevelopmentLinksLoaded();
      const now = Date.now();
      for (const [hash, entry] of this.developmentLinks) {
        if (Date.parse(entry.expiresAt) <= now) this.developmentLinks.delete(hash);
      }
      this.developmentLinks.set(tokenHash, this.encryptDevelopmentLink(to, tokenHash, link, expiresAt));
      await this.persistDevelopmentLinks();
    }

    const host = process.env.SMTP_HOST?.trim();
    const portValue = process.env.SMTP_PORT?.trim();
    const user = process.env.SMTP_USER?.trim();
    const password = process.env.SMTP_PASSWORD;
    const from = process.env.SMTP_FROM?.trim();

    if (!host || !portValue || !user || !password || !from) {
      if (isDevelopment) return;
      throw new Error('SMTP password reset delivery is not configured');
    }

    const port = Number(portValue);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error('SMTP_PORT must be a valid TCP port');
    }

    const expiration = `${expiresAt.toLocaleString('en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'UTC',
    })} UTC`;
    const safeLink = this.escapeHtml(link);
    const safeExpiration = this.escapeHtml(expiration);
    const transporter = createTransport({
      host,
      port,
      secure: port === 465,
      requireTLS: port !== 465,
      auth: { user, pass: password },
    });

    await transporter.sendMail({
      from: { name: 'Nestora', address: from },
      to,
      subject: 'Reset your Nestora password',
      text: [
        'Nestora password reset',
        '',
        'We received a request to reset the password for your Nestora account.',
        `Reset your password: ${link}`,
        `This link expires in one hour, at ${expiration}.`,
        '',
        'If you did not request this change, you can ignore this email. Your password will not change.',
        'For your security, do not share this link.',
      ].join('\n'),
      html: `<!doctype html><html><body style="margin:0;background:#f3f6f3;font-family:Arial,sans-serif;color:#202b25"><main style="max-width:560px;margin:32px auto;padding:32px;background:#fff;border:1px solid #e3eae4;border-radius:16px"><div style="font-size:24px;font-weight:700;color:#234b3a">Nestora</div><h1 style="font-size:22px">Reset your password</h1><p>We received a request to reset the password for your Nestora account. Use the button below to choose a new password.</p><p><a href="${safeLink}" style="display:inline-block;padding:12px 20px;background:#234b3a;color:#fff;text-decoration:none;border-radius:8px;font-weight:700">Reset password</a></p><p>This link expires in one hour, at <strong>${safeExpiration}</strong>.</p><hr style="border:0;border-top:1px solid #e3eae4"><p style="font-size:13px;color:#59665e">If you did not request this change, ignore this email. Your password will not change. For your security, do not share this link.</p></main></body></html>`,
    });
  }

  async getDevelopmentResetUrl(email: string, tokenHash: string): Promise<string | null> {
    if (process.env.NODE_ENV !== 'development') return null;
    await this.ensureDevelopmentLinksLoaded();
    const entry = this.developmentLinks.get(tokenHash);
    if (!entry || entry.email !== email.trim().toLowerCase()) return null;
    if (Date.parse(entry.expiresAt) <= Date.now()) {
      this.developmentLinks.delete(tokenHash);
      await this.persistDevelopmentLinks();
      return null;
    }
    return this.decryptDevelopmentLink(entry);
  }

  async forgetDevelopmentResetUrl(tokenHash: string): Promise<void> {
    if (process.env.NODE_ENV !== 'development') return;
    await this.ensureDevelopmentLinksLoaded();
    if (this.developmentLinks.delete(tokenHash)) await this.persistDevelopmentLinks();
  }

  private async ensureDevelopmentLinksLoaded(): Promise<void> {
    if (!this.loadPromise) {
      this.loadPromise = (async () => {
        try {
          const parsed: unknown = JSON.parse(await readFile(this.developmentLinkPath, 'utf8'));
          if (Array.isArray(parsed)) {
            for (const value of parsed) {
              if (value && typeof value === 'object' && 'tokenHash' in value && 'email' in value && 'expiresAt' in value && 'iv' in value && 'tag' in value && 'ciphertext' in value) {
                const entry = value as DevelopmentResetLink;
                if (Date.parse(entry.expiresAt) > Date.now()) this.developmentLinks.set(entry.tokenHash, entry);
              }
            }
          }
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
        }
      })();
    }
    await this.loadPromise;
  }

  private async persistDevelopmentLinks(): Promise<void> {
    const snapshot = JSON.stringify([...this.developmentLinks.values()]);
    this.writes = this.writes.catch(() => undefined).then(async () => {
      await mkdir(dirname(this.developmentLinkPath), { recursive: true });
      const temporaryPath = `${this.developmentLinkPath}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`;
      await writeFile(temporaryPath, snapshot, { encoding: 'utf8', mode: 0o600 });
      await rename(temporaryPath, this.developmentLinkPath);
    });
    await this.writes;
  }

  private encryptionKey(): Buffer {
    const secret = process.env.JWT_SECRET?.trim();
    if (!secret || secret.length < 32) throw new Error('JWT_SECRET is required for development reset-link storage');
    return createHash('sha256').update('nestora-dev-reset-link\0').update(secret).digest();
  }

  private encryptDevelopmentLink(email: string, tokenHash: string, url: string, expiresAt: Date): DevelopmentResetLink {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.encryptionKey(), iv);
    const ciphertext = Buffer.concat([cipher.update(url, 'utf8'), cipher.final()]);
    return {
      email: email.trim().toLowerCase(),
      tokenHash,
      expiresAt: expiresAt.toISOString(),
      iv: iv.toString('hex'),
      tag: cipher.getAuthTag().toString('hex'),
      ciphertext: ciphertext.toString('hex'),
    };
  }

  private decryptDevelopmentLink(entry: DevelopmentResetLink): string {
    const decipher = createDecipheriv('aes-256-gcm', this.encryptionKey(), Buffer.from(entry.iv, 'hex'));
    decipher.setAuthTag(Buffer.from(entry.tag, 'hex'));
    return Buffer.concat([decipher.update(Buffer.from(entry.ciphertext, 'hex')), decipher.final()]).toString('utf8');
  }

  private escapeHtml(value: string): string {
    return value.replace(/[&<>"']/g, (character) => {
      const entities: Record<string, string> = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      };
      return entities[character];
    });
  }
}
