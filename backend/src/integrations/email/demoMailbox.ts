import { randomUUID } from 'node:crypto';
import { lstat, rename, writeFile } from 'node:fs/promises';
import type { VerificationEmailMessage, VerificationEmailTransport } from './verificationEmailTransport.js';

export function demoMailbox(env = process.env): VerificationEmailTransport | undefined {
  const dir = env.RESQ_DEMO_MAIL_DIR ?? '';
  if (env.NODE_ENV !== 'development' || env.RESQ_LOCAL_DEMO !== 'true' ||
      !dir || !/^\/tmp\/resq-faculty\.[a-zA-Z0-9]+\/mail$/.test(dir) ||
      env.DATABASE_URL !== `mysql://root@localhost/resq_faculty_demo?socket=${dir.slice(0, -4)}mysql.sock`) return;
  async function capture(message: VerificationEmailMessage, purpose: string) {
    if (!message.to.endsWith('@resq-demo.invalid')) throw new Error('Exercise mailboxes only.');
    const stat = await lstat(dir);
    if (!stat.isDirectory() || (stat.mode & 0o077) !== 0) throw new Error('Private exercise mailbox unavailable.');
    const path = `${dir}/${randomUUID()}`;
    await writeFile(path + '.tmp', JSON.stringify({
      purpose, to: message.to, token: message.token, expiresAt: message.expiresAt
    }), { flag: 'wx', mode: 0o600 });
    await rename(path + '.tmp', path + '.json');
  }
  return {
    sendVerificationEmail: message => capture(message, 'verify-email'),
    sendPasswordResetEmail: message => capture(message, 'password-reset')
  };
}
