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

        renderCalendar();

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

function renderCalendar() {
    const container = document.getElementById('calendar-widget');
    if (!container) return;

    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const today = now.getDate();

    // Configuración de nombres de meses y días
    const monthName = new Intl.DateTimeFormat('es-ES', { month: 'long' }).format(now);
    const dayNames = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

    // Calcular el primer día del mes y cuántos días tiene
    const firstDayIndex = new Date(year, month, 1).getDay();
    // Ajuste para que la semana empiece en Lunes (0 es domingo en JS, nosotros queremos que Lunes sea 0)
    const adjustedFirstDay = firstDayIndex === 0 ? 6 : firstDayIndex - 1;
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    let html = `<div class="calendar-month-name">${monthName}</div>`;
    html += `<div class="calendar-grid">`;

    // 1. Añadir los nombres de los días (L, M, X...)
    dayNames.forEach(day => {
        html += `<div class="cal-day-name">${day}</div>`;
    });

    // 2. Añadir huecos vacíos para los días del mes anterior
    for (let i = 0; i < adjustedFirstDay; i++) {
        html += `<div class="cal-day other-month"></div>`;
    }

    // 3. Añadir los días del mes actual
    for (let day = 1; day <= daysInMonth; day++) {
        const isToday = day === today ? 'today' : '';
        html += `<div class="cal-day ${isToday}">${day}</div>`;
    }

    html += `</div>`;
    container.innerHTML = html;
}

/* function renderWeather(data) {
    const container = document.getElementById('weather-current');
    const cityEl = document.getElementById('weather-city');
    const hourContainer = document.getElementById('weather-forecast-hours');
    const dayContainer = document.getElementById('weather-forecast-days');

    // 1. Validación de seguridad
    if (!data || !data.current || !data.current.main || !data.current.weather) {
        console.error("Datos de clima inválidos para renderizar:", data);
        container.innerHTML = `<div class="error-msg">Datos de clima no disponibles</div`;
        return;
    }

    const currentData = data.current;
    const forecastData = data.forecast;

    cityEl.textContent = config.city;
    
    // 2. Extraer datos del tiempo actual
    const { main, weather, wind } = currentData;
    const iconCode = weather[0]?.icon || '01d';
    
    // CAMBIO: Ahora la ruta apunta a tus iconos locales
    const iconPath = `assets/weather-icons/${iconCode}.gif`;

    container.innerHTML = `
        <div class="weather-main">
            <img src="${iconPath}" alt="clima">
            <div class="temp-big">${Math.round(main.temp)}°C</div >
            <div class="desc">${weather[0].description}</div >
        </div >
<section class="weather-card__details">
        <div class="weather-card__detail weather-card__detail--feels">
          <img src="assets/icons/thermometer-list.svg" alt="Icono de sensación térmica" class="weather-card__detail-icon weather-card__detail-icon--feels" aria-hidden="true">
          <div class="weather-card__detail-text">
            <span class="weather-card__detail-value">${Math.round(main.feels_like || main.temp)}º</span>
            <span class="weather-card__detail-label">Sensación</span>
          </div>
        </div>

        <div class="weather-card__detail weather-card__detail--humidity">
          <img src="assets/icons/droplet-percent.svg" alt="Icono de humedad" class="weather-card__detail-icon weather-card__detail-icon--humidity" aria-hidden="true">
          <div class="weather-card__detail-text">
            <span class="weather-card__detail-value">${main.humidity || 0}%</span>
            <span class="weather-card__detail-label">Humedad</span>
          </div>
        </div>

        <div class="weather-card__detail weather-card__detail--wind">
          <img src="/assets/icons/wind.svg" alt="Icono de velocidad del viento" class="weather-card__detail-icon weather-card__detail-icon--wind" aria-hidden="true">
          <div class="weather-card__detail-text">
            <span class="weather-card__detail-value">${Math.round((wind?.speed || 0) * 3.6)}km/h</span>
            <span class="weather-card__detail-label">Viento</span>
          </div>
        </div>
</section>
    `;

    // 3. Renderizado de las horas (Próximos 6 tramos)
    if (forecastData && forecastData.list) {
        hourContainer.innerHTML = forecastData.list.slice(0, 6).map(slot => {
            const iconSlot = slot.weather?.[0]?.icon || '01d';
            const tempSlot = Math.round(slot.main?.temp || 0);
            const hourStr = new Date(slot.dt * 1000).getHours().toString().padStart(2, '0') + ':00';
            
            // CAMBIO: También usamos tus iconos locales aquí
            const iconPathSlot = `assets/weather-icons/${iconSlot}.gif`;
            
            return `
                <div class="forecast-item">
                    <span class="time">${hourStr}</span>
                    <img src="${iconPathSlot}" alt="icon">
                    <span class="temp">${tempSlot}°</span>
                </div >
            `;
        }).join('');
    } else {
        hourContainer.innerHTML = '';
    }

    // 4. Renderizado de los días (5 días)
    if (forecastData && forecastData.list) {
        const dailyData = [];
        for (let i = 0; i < forecastData.list.length; i++) {
            const slot = forecastData.list[i];
            const date = new Date(slot.dt * 1000);
            const hour = date.getHours();
            if (hour >= 12 && hour <= 14) {
                dailyData.push(slot);
            }
        }

        dayContainer.innerHTML = dailyData.map(slot => {
            const dateStr = new Intl.DateTimeFormat('es-ES', { weekday: 'short' }).format(slot.dt * 1000);
            const iconSlot = slot.weather?.[0]?.icon || '01d';
            const tempSlot = Math.round(slot.main?.temp || 0);
            
            // CAMBIO: También para el resumen diario
            const iconPathDay = `assets/weather-icons/${iconSlot}.gif`;

            return `
                <div class="forecast-day">
                    <span class="day">${dateStr}</span>
                    <img src="${iconPathDay}" alt="icon">
                    <span class="temp">${tempSlot}°</span>
                </div >
            `;
        }).join('');
    } else {
        dayContainer.innerHTML = '';
    }
} */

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

async function fetchMatches() {
    try {
        const res = await fetch('/api/matches');
        if (!res.ok) throw new Error();
        const data = await res.json();
        localStorage.setItem('last_matches', JSON.stringify(data));
        renderMatches(data);
    } catch (e) {
        const cached = localStorage.getItem('last_matches');
        if (cached) renderMatches(JSON.parse(cached));
        updateGlobalStatus("error", "Jornada no disponible");
    }
}

function renderMatches(data) {
    const container = document.querySelector('.matches-section');
    if (!container) return;

    const matches = Array.isArray(data) ? data : (data?.matches || []);
    if (!matches.length) {
        container.innerHTML = `<div class="no-data">Sin partidos disponibles</div>`;
        return;
    }

    container.innerHTML = matches.slice(0, 10).map(match => {
        const homeTla = match.homeTeam?.tla || 'LOC';
        const awayTla = match.awayTeam?.tla || 'VIS';
        const isCelta = homeTla === 'CEL' || awayTla === 'CEL';
        const isLive = match.status === 'IN_PLAY' || match.status === 'PAUSED';
        const isFinished = match.status === 'FINISHED';

        const homeScore = match.score?.fullTime?.home;
        const awayScore = match.score?.fullTime?.away;
        const hasScore = homeScore !== null && homeScore !== undefined &&
                         awayScore !== null && awayScore !== undefined;

        const homeClass = isFinished && hasScore && homeScore < awayScore ? 'is-loser' : '';
        const awayClass = isFinished && hasScore && awayScore < homeScore ? 'is-loser' : '';

        let statusLabel = '';
        if (isLive) {
            statusLabel = match.status === 'PAUSED' ? 'DESC' : 'EN VIVO';
        } else if (isFinished) {
            statusLabel = 'FIN';
        } else if (match.status === 'POSTPONED') {
            statusLabel = 'APLAZ';
        } else {
            const d = new Date(match.utcDate);
            const day = new Intl.DateTimeFormat('es-ES', { weekday: 'short' }).format(d).replace('.', '');
            const time = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', hour12: false });
            statusLabel = `${day} ${time}`;
        }

        const homeCrest = `assets/teams/${homeTla.toLowerCase()}.png`;
        const awayCrest = `assets/teams/${awayTla.toLowerCase()}.png`;
        const fallbackHome = match.homeTeam?.crest || 'assets/placeholder-team.png';
        const fallbackAway = match.awayTeam?.crest || 'assets/placeholder-team.png';

        return `
            <article class="match-mini ${isCelta ? 'match-mini--celta' : ''} ${isLive ? 'match-mini--live' : ''}">
                <div class="match-mini__header">
                    <span>${statusLabel}</span>
                    ${isLive ? '<span class="match-mini__live-dot"></span>' : ''}
                </div>
                <div class="match-mini__row ${homeClass}">
                    <div class="match-mini__team">
                        <img src="${homeCrest}" alt="${homeTla}" class="match-mini__crest"
                             onerror="this.onerror=null;this.src='${fallbackHome}'">
                        <span class="match-mini__tla">${homeTla}</span>
                    </div>
                    <span class="match-mini__score">${hasScore ? homeScore : '-'}</span>
                </div>
                <div class="match-mini__row ${awayClass}">
                    <div class="match-mini__team">
                        <img src="${awayCrest}" alt="${awayTla}" class="match-mini__crest"
                             onerror="this.onerror=null;this.src='${fallbackAway}'">
                        <span class="match-mini__tla">${awayTla}</span>
                    </div>
                    <span class="match-mini__score">${hasScore ? awayScore : '-'}</span>
                </div>
            </article>
        `;
    }).join('');
}


/* function renderNextMatch(data) {
    const container = document.getElementById('next-match');
    
    // Si la API nos dice que no hay partidos programados
    if (data.error) {
        container.innerHTML = `<div class="no-data">No hay partidos próximos</div`;
        return;
    }

    // Construimos la tarjeta de partido con escudos
    container.innerHTML = `
        <div class="match-card">
            <div class="match-header">
                <h2 class="match-title">Próximo partido</h2>
                <span class="competition">${data.competition}</span>
            </div>
            
            <div class="match-content">
                <!-- Equipo Local -->
                <div class="team-box">
                    <img src="assets/teams/${data.homeCode.toLowerCase()}.png" class="team-crest" onerror="this.src='assets/placeholder-team.png'">
                    <span class="team-name">${data.homeTeam}</span>
                </div>

                <div class="vs-divider">
                    <span class="vs-text">VS</span>
                </div>

                <!-- Equipo Visitante -->
                <div class="team-box">
                    <img src="assets/teams/${data.awayCode.toLowerCase()}.png" class="team-crest" onerror="this.src='assets/placeholder-team.png'">
                    <span class="team-name">${data.awayTeam}</span>
                </div>
            </div>

            <div class="match-footer">
                <div class="match-time">
                    <span class="icon-clock">🕒</span>
                    ${new Date(data.utcDate).toLocaleString('es-ES', { 
                        weekday: 'short', 
                        day: 'numeric', 
                        month: 'short', 
                        hour: '2-digit', 
                        minute: '2-digit' 
                    })}
                </div>
            </div>
        </div>
    `;
} */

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