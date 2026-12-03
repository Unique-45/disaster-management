'use client';

import { useEffect, useState } from 'react';
import { request } from '../lib/api';

type Catalog = {
  enabled: boolean; version?: string;
  lessons: { id: string; locale: string; title: string; format: string; source: string;
    reviewerReference: string; reviewedAt: string; expiresAt: string }[];
};
export default function LearningCatalog() {
  const [catalog, setCatalog] = useState<Catalog>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    void request<Catalog>('/v1/learning').then(result => {
      if (active) { setCatalog(result.data ?? undefined); setFailed(Boolean(result.error)); }
    });
    return () => { active = false; };
  }, []);
  return <section className="card">
    <h2>Published safety material</h2>
    {failed ? <p role="status">The learning catalogue is unavailable.</p>
      : !catalog ? <p>Loading catalogue…</p>
      : !catalog.enabled ? <p>Learning publication is disabled.</p>
      : <>
        <p>Content version {catalog.version}</p>
        {catalog.lessons.length === 0 && <p>No current reviewed materials.</p>}
        <ul>{catalog.lessons.map(lesson => <li key={lesson.id + '/' + lesson.locale}>
          {lesson.title} · {lesson.locale} · {lesson.format} · {lesson.reviewerReference} · Expires {new Date(lesson.expiresAt).toLocaleString()}
        </li>)}</ul>
      </>}
  </section>;
}
