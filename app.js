/**
 * Janet Dashboard - Core Logic
 * Responsable de la orquestación, fetch de datos, gestión de errores y renderizado.
 */

let config = {};
let refreshTimers = [];

// --- Inicialización ---

async function init() {
    try {
        const response = await fetch('config.json');
        config = await response.json();
        
        console.log("Janet inicializada correctamente.");

        // 1. Iniciar el reloj inmediatamente
        startClock();

        // 2. Iniciar el monitor de modo nocturno
        setupNightMode();

        // 3. Carga inicial de datos
        await refreshAll();

        // 4. Configurar ciclos de refresco automáticos
        setupIntervals();

    } catch (err) {
        console.error("Error crítico en la inicialización:", err);
        updateGlobalStatus("error", "Error de configuración");
    }
}

// --- Reloj y Tiempo ---

function startClock() {
    const update = () => {
        const now = new Date();
        
        // Fecha en español
        const dateOptions = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
        const dateStr = new Intl.DateTimeFormat('es-ES', dateOptions).format(now);
        document.getElementById('clock-date').textContent = dateStr;

        // Hora HH:MM
        const timeStr = now.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', hour12: false });
        document.getElementById('clock-time').firstChild.textContent = timeStr;

        // Segundos
        document.getElementById('clock-seconds').textContent = 
            now.toLocaleTimeString('es-ES', { second: '2-digit' }).split(':')[2];
    };
    setInterval(update, 1000);
    update();
}

function setupNightMode() {
    const applyNightMode = () => {
        const now = new Date();
        const hour = now.getHours();
        const isNight = hour >= config.night_mode.start || hour < config.night_mode.end;
        
        if (isNight) {
            document.body.classList.add('night-mode');
            document.body.style.filter = `brightness(${1 - config.night_mode.dim_opacity})`;
        } else {
            document.body.classList.remove('night-mode');
            document.body.style.filter = 'none';
        }
    };
    setInterval(applyNightMode, 60000); // Comprobar cada minuto
    applyNightMode();
}

// --- Orquestación de Datos ---

async function refreshAll() {
    updateGlobalStatus("loading", "Actualizando...");
    
    // Ejecutamos todas las peticiones en paralelo
    await Promise.all([
        fetchWeather(),
        fetchStandings(),
        fetchNextMatch()
    ]);

    updateGlobalStatus("ok", "Actualizado: " + new Date().toLocaleTimeString('es-ES', {hour:'2-digit', minute:'2-digit'}));
}

function setupIntervals() {
    // Limpiar cualquier timer previo
    refreshTimers.forEach(clearInterval);
    refreshTimers = [];

    // Configurar refrescos según config.json
    const intervals = config.refresh_intervals;
    
    refreshTimers.push(setInterval(fetchWeather, intervals.weather * 1000));
    refreshTimers.push(setInterval(fetchStandings, intervals.standings * 1000));
    refreshTimers.push(setInterval(fetchNextMatch, intervals.next_match * 1000));

    // Recarga total de la página una vez al día a las 04:00 para evitar fugas de memoria
    setInterval(() => {
        const now = new Date();
        if (now.getHours() === 4 && now.getMinutes() === 0) {
            location.reload();
        }
    }, 60000);
}

// --- Fetch y Resiliencia (LocalStorage) ---

async function fetchWeather() {
    try {
        const res = await fetch('/api/weather');
        if (!res.ok) throw new Error();
        const data = await res.json();
        localStorage.setItem('last_weather', JSON.stringify(data));
        renderWeather(data);
    } catch (e) {
        console.warn("Error weather, cargando caché...");
        const cached = localStorage.getItem('last_weather');
        if (cached) renderWeather(JSON.parse(cached));
        updateGlobalStatus("error", "Clima no disponible");
    }
}

async function fetchStandings() {
    try {
        const res = await fetch('/api/standings');
        if (!res.ok) throw new Error();
        const data = await res.json();
        localStorage.setItem('last_standings', JSON.stringify(data));
        renderStandings(data);
    } catch (e) {
        const cached = localStorage.getItem('last_standings');
        if (cached) renderStandings(JSON.parse(cached));
        updateGlobalStatus("error", "Clasificación no disponible");
    }
}

async function fetchNextMatch() {
    try {
        const res = await fetch('/api/next-match');
        const data = await res.json();
        if (data.error) throw new Error(data.error);
        localStorage.setItem('last_match', JSON.stringify(data));
        renderNextMatch(data);
    } catch (e) {
        const cached = localStorage.getItem('last_match');
        if (cached) renderNextMatch(JSON.parse(cached));
        updateGlobalStatus("error", "Próximo partido no disponible");
    }
}

// --- Renderizado (UI) ---

function renderWeather(data) {
    const container = document.getElementById('weather-current');
    const cityEl = document.getElementById('weather-city');
    const hourContainer = document.getElementById('weather-forecast-hours');
    const dayContainer = document.getElementById('weather-forecast-days');

    cityEl.textContent = config.city;
    
    // Actual
    const { main, weather, wind } = data;
    container.innerHTML = `
        <div class="weather-main">
            <img src="https://openweathermap.org/img/wn/${weather[0].icon}@4x.png" alt="clima">
            <div class="temp-big">${Math.round(main.temp)}°C</div>
            <div class="desc">${weather[0].description}</div>
        </div>
        <div class="weather-details">
            <span>Sensación: ${Math.round(main.feels_like)}°C</span>
            <span>Humedad: ${main.humidity}%</span>
            <span>Viento: ${Math.round(wind.speed * 3.6)} km/h</span>
        </div>
    `;

    // Horas (próximos 6 tramos de 3h)
    hourContainer.innerHTML = data.forecast.list.slice(0, 6).map(slot => `
        <div class="forecast-item">
            <span class="time">${new Date(slot.dt * 1000).getHours().toString().padStart(2, '0')}:00</span>
            <img src="https://openweathermap.org/img/wn/${slot.weather[0].icon}.png" alt="icon">
            <span class="temp">${Math.round(slot.main.temp)}°</span>
        </div>
    `).join('');

    // Días (5 días)
    // Filtramos para obtener un tramo por día (idealmente cerca de las 14:00)
    const dailyData = [];
    for (let i = 0; i < data.forecast.list.length; i++) {
        const slot = data.forecast.list[i];
        const date = new Date(slot.dt * 1000);
        const hour = date.getHours();
        if (hour >= 13 && hour <= 15) {
            dailyData.push(slot);
        }
    }

    dayContainer.innerHTML = dailyData.slice(0, 5).map(slot => {
        const d = new Date(slot.dt * 1000);
        const dayName = d.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '').toUpperCase();
        return `
            <div class="day-item">
                <span class="day-name">${dayName}</span>
                <img src="https://openweathermap.org/img/wn/${slot.weather[0].icon}.png" alt="icon">
                <span class="temp-max">${Math.round(slot.main.temp_max)}°</span>
                <span class="temp-min">${Math.round(slot.main.temp_min)}°</span>
            </div>
        `;
    }).join('');
}

function renderStandings(data) {
    const tbody = document.getElementById('standings-body');
    tbody.innerHTML = '';

    data.forEach(team => {
        const tr = document.createElement('tr');
        const isCelta = team.teamCode === 'CEL';
        const isTop4 = team.position <= 4;

        if (isCelta) tr.classList.add('row-celta');
        if (isTop4 && !isCelta) tr.classList.add('row-top4');

        tr.innerHTML = `
            <td>${team.position}</td>
            <td class="team-cell">
                <span class="team-code">${team.teamCode}</span>
                <span class="team-name">${team.teamName}</span>
                ${isCelta ? '<span class="badge-celta">Celta</span>' : ''}
            </td>
            <td>${team.played}</td>
            <td>${team.won}</td>
            <td>${team.draw}</td>
            <td>${team.lost}</td>
            <td>${team.dg > 0 ? '+' : ''}${team.dg}</td>
            <td class="pts-cell">${team.pts}</td>
        `;
        tbody.appendChild(tr);
    });
}

function renderNextMatch(match) {
    const container = document.getElementById('next-match');
    if (match.error) {
        container.innerHTML = `<span>Sin próximo partido</span>`;
        return;
    }

    const matchDate = new Date(match.utcDate);
    const now = new Date();
    const diff = matchDate - now;

    if (diff < 0) {
        container.innerHTML = `<span>Partido en curso o finalizado</span>`;
        return;
    }

    // Cálculo de cuenta atrás simple
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
    const countdown = `${days}d ${hours}h`;

    container.innerHTML = `
        <div class="match-event">
            <span class="match-comp">${match.competition}</span>
            <div class="match-teams">
                <span class="team">${match.homeCode}</span> 
                <span class="vs">vs</span> 
                <span class="team">${match.awayCode}</span>
            </div>
            <span class="match-countdown">${countdown}</span>
        </div>
    `;
}

function updateGlobalStatus(type, message) {
    const dot = document.querySelector('.status-dot');
    const text = document.querySelector('.status-text');
    
    text.textContent = message;
    dot.className = 'status-dot'; // Reset

    if (type === "ok") dot.classList.add('status-ok');
    else if (type === "error") dot.classList.add('status-error');
    else if (type === "loading") dot.classList.add('status-loading');
}

// Iniciar la aplicación
init();