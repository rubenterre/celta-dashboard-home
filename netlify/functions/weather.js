export const handler = async (event) => {
  const API_KEY = process.env.OWM_KEY;
  const LAT = process.env.LAT;
  const LON = process.env.LON;

  try {
    // Fetch current weather
    const weatherRes = await fetch(`https://api.openweathermap.org/data/2.5/weather?lat=${LAT}&lon=${LON}&appid=${API_KEY}&units=metric&lang=es`);
    const current = await weatherRes.json();

    // Fetch forecast
    const forecastRes = await fetch(`https://api.openweathermap.org/data/2.5/forecast?lat=${LAT}&lon=${LON}&appid=${API_KEY}&units=metric&lang=es`);
    const forecast = await forecastRes.json();

    return {
      statusCode: 200,
      headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=3600" },
      body: JSON.stringify({ current, forecast })
    };
  } catch (error) {
    return { statusCode: 502, body: JSON.stringify({ error: "WEATHER_UNAVAILABLE" }) };
  }
};