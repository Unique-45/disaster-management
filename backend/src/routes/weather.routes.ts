import { Router } from 'express';
import { WeatherController } from '../controllers/weather.controller.js';
import type { WeatherService } from '../services/weather.service.js';

export function createWeatherRouter(service?: WeatherService, enabled = service !== undefined): Router {
  const router = Router();
  const controller = new WeatherController(service, enabled);

  // Canonical contract per docs/API.md §4.8
  router.get('/weather/alerts', controller.getAlerts);

  // Mobile-app compatibility alias
  router.get('/weather-alerts', controller.getAlerts);

  return router;
}

export const weatherRouter = createWeatherRouter();
