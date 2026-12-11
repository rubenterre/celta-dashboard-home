// netlify/functions/weather.js
export const handler = async (event) => {
  const API_KEY = process.env.OWM_KEY;
  const LAT = process.env.LAT;
  const LON = process.env.LON;

  try {
    // 1. Validar que las variables existan antes de intentar nada
    if (!API_KEY || !LAT || !LON) {
      return {
        statusCode: 500,
        body: JSON.stringify({ error: "MISSING_ENV_VARS", message: "Faltan OWM_KEY, LAT o LON en Netlify" })
      };
    }

    // 2. Intentar obtener el clima actual
    const weatherRes = await fetch(`https://api.openweathermap.org/data/2.5/weather?lat=${LAT}&lon=${LON}&appid=${API_KEY}&units=metric&lang=es`);
    
    if (!weatherRes.ok) {
      const errData = await weatherRes.json();
      return {
        statusCode: weatherRes.status,
        body: JSON.stringify({ error: "OWM_WEATHER_ERROR", details: errData.message })
      };
    }
    const current = await weatherRes.json();

    // 3. Intentar obtener el pronóstico
    const forecastRes = await fetch(`https://api.openweathermap.org/data/2.5/forecast?lat=${LAT}&lon=${LON}&appid=${API_KEY}&units=metric&lang=es`);
    
    if (!forecastRes.ok) {
      const errData = await forecastRes.json();
      return {
        statusCode: forecastRes.status,
        body: JSON.stringify({ error: "OWM_FORECAST_ERROR", details: errData.message })
      };
    }
    const forecast = await forecastRes.json();

    // Si todo va bien, devolvemos los datos
    return {
      statusCode: 200,
      headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=3600" },
      body: JSON.stringify({ current, forecast })
    };

  } catch (error) {
    // Error inesperado (problema de red o de código)
    return { 
      statusCode: 502, 
      body: JSON.stringify({ error: "SERVER_ERROR", message: error.message }) 
    };
  }
};