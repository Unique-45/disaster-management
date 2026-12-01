export function distanceKm(latA: number, lonA: number, latB: number, lonB: number): number {
  const radians = Math.PI / 180;
  const sinLat = Math.sin((latB - latA) * radians / 2);
  const sinLon = Math.sin((lonB - lonA) * radians / 2);
  const squared = sinLat ** 2 + Math.cos(latA * radians) * Math.cos(latB * radians) * sinLon ** 2;
  return 6371.0088 * 2 * Math.asin(Math.sqrt(Math.min(1, squared)));
}
