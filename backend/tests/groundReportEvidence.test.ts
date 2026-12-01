import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { protectGroundPhoto, readGroundPhoto, validateGroundPhotos } from '../src/services/groundReportEvidence.js';

test('FR-OBS-03 protects a sanitized derivative and binds it to the parent and position', async () => {
  const priorKey = process.env.RESQ_GROUND_EVIDENCE_KEY;
  process.env.RESQ_GROUND_EVIDENCE_KEY = '42'.repeat(32);
  try {
    const original = await sharp({
      create: { width: 96, height: 72, channels: 3, background: 'orange' }
    }).withMetadata({ orientation: 6 }).jpeg().toBuffer();
    const [photo] = await validateGroundPhotos([original.toString('base64')]);
    assert.equal(photo.sourceFormat, 'jpeg');
    assert.equal(photo.sourceBytes, original.length);
    assert.equal(photo.sourceSha256, createHash('sha256').update(original).digest('hex'));
    const saved = { reportId: 'fixture-a', ...protectGroundPhoto('fixture-a', photo) };
    const derivative = Buffer.from(readGroundPhoto(saved), 'base64');
    assert.equal((await sharp(derivative).metadata()).exif, undefined);
    assert.ok(!saved.sealedJpeg.includes(photo.jpegBase64));
    assert.throws(() => readGroundPhoto({ ...saved, reportId: 'fixture-b' }), /integrity/);
    assert.throws(() => readGroundPhoto({ ...saved, position: 2 }), /integrity/);
    saved.sealedJpeg[30] ^= 1;
    assert.throws(() => readGroundPhoto(saved), /integrity/);
  } finally {
    if (priorKey === undefined) delete process.env.RESQ_GROUND_EVIDENCE_KEY;
    else process.env.RESQ_GROUND_EVIDENCE_KEY = priorKey;
  }
});

test('FR-OBS-06 identifies the indexed invalid photograph without returning a partial set', async () => {
  const valid = await sharp({
    create: { width: 16, height: 16, channels: 3, background: 'blue' }
  }).png().toBuffer();
  await assert.rejects(validateGroundPhotos([
    valid.toString('base64'), valid.subarray(0, 16).toString('base64')
  ]), /Photograph 2/);
  await assert.rejects(validateGroundPhotos(['A'.repeat(800004)]), /Photograph 1/);
});

test('FR-OBS-06 accepts a PNG at exactly twelve million decoded pixels', async () => {
  const png = await sharp({
    create: { width: 4000, height: 3000, channels: 3, background: 'gray' }
  }).png().toBuffer();
  const [photo] = await validateGroundPhotos([png.toString('base64')]);
  assert.equal(photo.sourceWidth * photo.sourceHeight, 12_000_000);
  assert.equal(photo.sourceFormat, 'png');
});
