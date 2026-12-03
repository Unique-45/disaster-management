import { open } from 'node:fs/promises';
import { constants } from 'node:fs';
import { Router } from 'express';
import { z } from 'zod';
import { ServiceUnavailableError } from '../utils/errors.js';

const instant = z.string().datetime({ offset: true });
const lesson = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/),
  title: z.string().trim().min(1).max(120),
  locale: z.string().regex(/^[a-z]{2,3}(?:-[A-Z]{2})?$/),
  format: z.enum(['TEXT', 'CHECKLIST']),
  content: z.array(z.string().trim().min(1).max(2000)).min(1).max(20),
  source: z.string().url().max(512).refine(value => /^https:\/\//.test(value)),
  reviewerReference: z.string().trim().min(1).max(120),
  reviewedAt: instant,
  expiresAt: instant
}).strict().refine(value => Date.parse(value.expiresAt) > Date.parse(value.reviewedAt));
const manifest = z.object({
  version: z.string().regex(/^[A-Za-z0-9._-]{1,64}$/),
  lessons: z.array(lesson).max(50)
}).strict().refine(value => new Set(value.lessons.map(item => item.id + '/' + item.locale)).size === value.lessons.length);

export function learningRouter(env = process.env) {
  const router = Router();
  router.get('/', async (_req, res) => {
    if (!env.RESQ_LEARNING_MANIFEST_PATH) {
      res.json({ success: true, data: { enabled: false, lessons: [] } });
      return;
    }
    try {
      const file = await open(env.RESQ_LEARNING_MANIFEST_PATH, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
      try {
        const stat = await file.stat();
        if (!stat.isFile() || stat.size > 512 * 1024) throw new Error();
        const parsed = manifest.parse(JSON.parse(await file.readFile('utf8')));
        const now = Date.now();
        const lessons = parsed.lessons.filter(item => Date.parse(item.reviewedAt) <= now && Date.parse(item.expiresAt) > now);
        res.json({ success: true, data: { enabled: true, version: parsed.version, lessons } });
      } finally { await file.close(); }
    } catch { throw new ServiceUnavailableError('Reviewed learning material is unavailable.'); }
  });
  return router;
}
