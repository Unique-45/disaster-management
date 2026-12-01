export function allowedCitizenOrigin(origin: string | undefined): boolean {
  if (!origin) return false;
  const configured = process.env.RESQ_CITIZEN_WEB_ORIGIN;
  if (configured && configured.startsWith('https://') && origin === configured) return true;
  if (process.env.RESQ_LOCAL_DEMO !== 'true' || process.env.NODE_ENV === 'production') return false;
  const port = Number(process.env.RESQ_CITIZEN_PORT ?? 3003);
  return origin === `http://127.0.0.1:${port}` || origin === `http://localhost:${port}`;
}
