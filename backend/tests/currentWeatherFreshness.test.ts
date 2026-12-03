import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import request from 'supertest';
import { createCurrentWeatherRouter } from '../src/routes/currentWeather.routes.js';

test('forecast provider exposes the rounded requested cell and distinguishes current, stale and expired model data', async () => {
  const fetchOriginal = globalThis.fetch;
  const app = express();
  app.use(express.json());
  app.use(createCurrentWeatherRouter({ FORECAST_PROVIDER: 'open-meteo' }));
  app.use((error: { statusCode?: number }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(error.statusCode ?? 500).end();
  });
  let age = 15 * 60_000;
  globalThis.fetch = async target => {
    const url = new URL(String(target));
    assert.equal(url.searchParams.get('latitude'), '19.08');
    assert.equal(url.searchParams.get('precipitation_unit'), 'mm');
    return Response.json({
      latitude: 19.1, longitude: 72.8,
      current: { time: new Date(Date.now() - age).toISOString().slice(0, 16),
        temperature_2m: 30, relative_humidity_2m: 80, precipitation: null, weather_code: null, wind_speed_10m: null },
      daily: { time: [], weather_code: [], temperature_2m_max: [], temperature_2m_min: [], precipitation_sum: [] }
    });
  };
  try {
    const forecast = await request(app).post('/weather/current').send({ latitude: 19.076, longitude: 72.878 }).expect(200);
    assert.equal(forecast.body.data.state, 'CURRENT');
    assert.equal(forecast.body.data.current.precipitationMm, null);
    assert.equal(forecast.body.data.requestedCell.latitude, 19.08);
    assert.equal(forecast.body.data.providerGrid.latitude, 19.1);
    age = 45 * 60_000;
    const stale = await request(app).post('/weather/current').send({ latitude: 19.076, longitude: 72.89 }).expect(200);
    assert.equal(stale.body.data.state, 'STALE');
    age = 7 * 3600_000;
    await request(app).post('/weather/current').send({ latitude: 19.076, longitude: 72.901 }).expect(502);
  } finally {
    globalThis.fetch = fetchOriginal;
  }
});
