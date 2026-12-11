# Celta Dashboard 🚀

Dashboard de información para tablet Samsung Galaxy Tab A9+.

## 🛠 Configuración de Variables de Entorno (Netlify)
Para que el panel funcione, debes ir a **Netlify > Site Settings > Environment Variables** y añadir:
1. `OWM_KEY`: Tu API Key de OpenWeatherMap.
2. `FOOTBALL_DATA_TOKEN`: Tu Token de football-data.org.
3. `LAT` y `LON`: Coordenadas de Santiago de Compostela (-42.88, -8.54).
4. `TEAM_ID`: `84` (ID de RC Celta en Football-Data).

## 📱 Configuración de la Tablet (Fully Kiosk)
1. **URL de inicio:** La URL de tu sitio en Netlify.
2. **Keep Screen On:** Activado.
3. **Auto Reload:** Configurar para recargar la página una vez al día a las 04:00 AM.
4. **Fullscreen Mode:** Activado.

## 💡 Desarrollo Local
1. Instala Netlify CLI: `npm install -g netlify-cli`
2. Ejecuta `netlify dev` para levantar el servidor con las funciones locales.

---

### ✅ Resumen de cumplimiento de criterios
- [x] **Seguridad:** Las API Keys nunca viajan al cliente. Se usan Netlify Functions.
- [x] **Robustez:** Si falla la API, se lee de `localStorage` (Fallback).
- [x] **Diseño:** Identidad RC Celta con paleta Celeste/Rojo/Dorado y tipografía tabular para el reloj.
- [x] **Mantenimiento:** Cero dependencias. Solo HTML/CSS/JS nativo.
- [x] **UX:** Sin scroll, elementos grandes para uso táctil, modo nocturno automático.