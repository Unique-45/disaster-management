"""Normalize the same UTC forecast hour from two provider contracts."""
import json
import urllib.request
from collections import OrderedDict
from threading import Lock
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode

from pipeline import Source, WeatherIntelIn, estimate_weather


def read_json(url, user_agent):
    request = urllib.request.Request(url, headers={"User-Agent": user_agent})
    with urllib.request.urlopen(request, timeout=3) as response:
        payload = response.read(1_000_001)
        if len(payload) > 1_000_000:
            raise ValueError("Oversized provider response")
        return json.loads(payload)


def open_meteo(latitude, longitude, start, fetched_at, user_agent):
    query = urlencode({
        "latitude": latitude, "longitude": longitude, "timezone": "GMT",
        "hourly": "precipitation,wind_speed_10m,temperature_2m",
        "past_days": 1, "forecast_days": 2,
    })
    payload = read_json("https://api.open-meteo.com/v1/forecast?" + query, user_agent)
    if payload["utc_offset_seconds"] != 0:
        raise ValueError("Non-UTC forecast")
    hourly, units = payload["hourly"], payload["hourly_units"]
    if (units["precipitation"], units["wind_speed_10m"], units["temperature_2m"]) != ("mm", "km/h", "°C"):
        raise ValueError("Unexpected forecast units")
    instant = start.strftime("%Y-%m-%dT%H:%M")
    next_hour = (start + timedelta(hours=1)).strftime("%Y-%m-%dT%H:%M")
    instant_index, precipitation_index = hourly["time"].index(instant), hourly["time"].index(next_hour)
    return Source(name="Open-Meteo", validAt=start, fetchedAt=fetched_at, kind="forecast",
                  rain_mm=hourly["precipitation"][precipitation_index],
                  wind_kmh=hourly["wind_speed_10m"][instant_index],
                  temp_c=hourly["temperature_2m"][instant_index])


def met_norway(latitude, longitude, start, fetched_at, user_agent):
    query = urlencode({"lat": f"{latitude:.4f}", "lon": f"{longitude:.4f}"})
    payload = read_json("https://api.met.no/weatherapi/locationforecast/2.0/compact?" + query, user_agent)
    properties = payload["properties"]
    units = properties["meta"]["units"]
    if (units["precipitation_amount"], units["wind_speed"], units["air_temperature"]) != ("mm", "m/s", "celsius"):
        raise ValueError("Unexpected forecast units")
    period = next((item["data"] for item in properties["timeseries"]
                   if item["time"] == start.strftime("%Y-%m-%dT%H:%M:%SZ")), None)
    if period is None:
        raise ValueError("No forecast for the requested hour")
    instant = period["instant"]["details"]
    return Source(name="MET Norway", validAt=start, fetchedAt=fetched_at, kind="forecast",
                  rain_mm=period["next_1_hours"]["details"]["precipitation_amount"],
                  wind_kmh=instant["wind_speed"] * 3.6, temp_c=instant["air_temperature"])


class ProviderCache:
    """Bounded same-hour cache and one in-flight request per provider/cell."""
    def __init__(self):
        self.lock = Lock()
        self.entries = OrderedDict()
        self.pending = {}
        self.failures = {}
        self.pool = ThreadPoolExecutor(max_workers=2)

    def lookup(self, providers, latitude, longitude, hour, now, user_agent):
        requests = []
        with self.lock:
            for name, provider in providers:
                key = (name, latitude, longitude, hour)
                saved = self.entries.get(key)
                if saved is not None and not timedelta(0) <= now - saved.fetchedAt < timedelta(hours=1):
                    del self.entries[key]
                    saved = None
                if saved is not None:
                    self.entries.move_to_end(key)
                cached = saved is not None and now - saved.fetchedAt < timedelta(minutes=5)
                blocked = self.failures.get(name, now) > now
                future = self.pending.get(key)
                if not cached and not blocked and future is None and len(self.pending) < 2:
                    future = self.pool.submit(provider, latitude, longitude, hour, now, user_agent)
                    self.pending[key] = future
                requests.append((name, key, saved, future if not cached and not blocked else None))
        sources, states = [], []
        for name, key, saved, future in requests:
            source = saved
            status = "CACHED" if source else "UNAVAILABLE"
            if future is not None:
                try:
                    source = future.result()
                    status = "FETCHED"
                    with self.lock:
                        self.failures.pop(name, None)
                        self.entries[key] = source
                        self.entries.move_to_end(key)
                        while len(self.entries) > 128:
                            self.entries.popitem(last=False)
                except (OSError, KeyError, ValueError, TypeError, IndexError, AttributeError):
                    with self.lock:
                        self.failures[name] = now + timedelta(seconds=30)
                finally:
                    with self.lock:
                        if self.pending.get(key) is future:
                            self.pending.pop(key)
            if source:
                sources.append(source)
            states.append({"name": name, "status": status})
        return sources, states


_provider_cache = ProviderCache()


def preview(latitude, longitude, user_agent, now=None, reports=(), radius_km=5, cache=None):
    as_of = now or datetime.now(timezone.utc)
    start = as_of.replace(minute=0, second=0, microsecond=0)
    sources, states = (cache or _provider_cache).lookup(
        (("Open-Meteo", open_meteo), ("MET Norway", met_norway)),
        latitude, longitude, start, as_of, user_agent)
    result = estimate_weather(WeatherIntelIn(latitude=latitude, longitude=longitude, asOf=as_of,
                                             kind="forecast", sources=sources, reports=reports, radiusKm=radius_km), data_mode="PROVIDER_FORECAST_PREVIEW")
    return {**result, "providerStates": states,
            "unavailableProviders": [state["name"] for state in states if state["status"] == "UNAVAILABLE"]}
