import { z } from 'zod';

export const loginSchema = z.object({
  userId: z.string().uuid({ message: 'userId must be a valid UUID' })
}).strict({ message: 'Unknown fields are not allowed in auth request' });

export type LoginInput = z.infer<typeof loginSchema>;

const emailAtom = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+$/;
const domainLabel = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;

function isSupportedEmail(email: string): boolean {
  const parts = email.split('@');
  if (parts.length !== 2) return false;

  const [local, domain] = parts;
  const labels = domain.split('.');
  return local.length <= 64
    && local.split('.').every(atom => emailAtom.test(atom))
    && labels.length >= 2
    && labels.every(label => domainLabel.test(label));
}

export const citizenRegistrationSchema = z.object({
  email: z.string()
    .refine(email => !/\p{Cc}/u.test(email), 'Email must not contain control characters')
    .pipe(z.string().trim().max(254).refine(isSupportedEmail, 'Email must be a supported ASCII mailbox'))
    .transform(email => {
      const separator = email.indexOf('@');
      return email.slice(0, separator + 1) + email.slice(separator + 1).toLowerCase();
    }),
  password: z.string()
    .max(1_024, 'Password must not exceed 1,024 UTF-8 bytes')
    .pipe(z.string()
      .refine(password => !/[\uD800-\uDFFF]/u.test(password), 'Password must contain valid Unicode')
      .refine(password => [...password].length >= 15, 'Password must contain at least 15 Unicode scalar values')
      .refine(password => Buffer.byteLength(password, 'utf8') <= 1_024, 'Password must not exceed 1,024 UTF-8 bytes'))
}).strict({ message: 'Unknown fields are not allowed in citizen registration' });

export const verifyCitizenEmailSchema = z.object({
  // A canonical unpadded encoding of 32 bytes has two zero bits in its last character.
  token: z.string().length(43).regex(/^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/)
}).strict();

export const sessionLoginSchema = citizenRegistrationSchema.extend({
  surface: z.enum(['citizen', 'admin', 'rescue']),
  code: z.string().regex(/^\d{6}$/).optional(),
  sessionTransport: z.enum(['WEB', 'NATIVE']).optional()
}).strict();

export const requestPasswordResetSchema = citizenRegistrationSchema.pick({ email: true });
export const resetPasswordSchema = verifyCitizenEmailSchema.extend({
  password: citizenRegistrationSchema.shape.password
});
