export const SHOP_CONFIG = {
  shopName: "AS restaurant",
  shopSubtitle: "Phoenix, AZ",
  ownerName: "Anh",
  city: "Phoenix, Arizona",
  timezone: "America/Phoenix",
  coordinates: { lat: 33.4484, lon: -112.0740 },
  squareOrderingUrl: "https://square.link/u/as-restaurant-phoenix",
  weatherAttribution: {
    noncommercial: "Open-Meteo (free noncommercial tier, attribution required)",
    liveShop: "U.S. National Weather Service API (api.weather.gov) for live commercial operations",
  },
} as const;
