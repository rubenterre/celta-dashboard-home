/**
 * Janet Dashboard - Core Logic
 * Responsable de la orquestación, fetch de datos, gestión de errores y renderizado.
 */

let config = {};
let refreshTimers = [];
let dailyReloadTimer = null;

// --- Inicialización ---

async function init() {
    try {
        const response = await fetch('config.json');
        if (!response.ok) throw new Error('No se pudo cargar config.json');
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
            String(now.getSeconds()).padStart(2, '0');
    };
    setInterval(update, 1000);
    update();
}

function setupNightMode() {
    const applyNightMode = () => {
        if (!config.night_mode) return;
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
    setInterval(applyNightMode, 60000);
    applyNightMode();
}

// --- Orquestación de Datos ---

async function refreshAll() {
    updateGlobalStatus("loading", "Actualizando...");

    const results = await Promise.all([
        fetchWeather(),
        fetchStandings(),
        fetchNextMatch(),
        fetchMatches()
    ]);

    const hasErrors = results.some(ok => ok === false);

    if (hasErrors) {
        updateGlobalStatus(
            "error",
            "Aviso a las " + new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
        );
    } else {
        updateGlobalStatus(
            "ok",
            "Actualizado: " + new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
        );
    }
}

function setupIntervals() {
    refreshTimers.forEach(clearInterval);
    refreshTimers = [];

    if (dailyReloadTimer) {
        clearInterval(dailyReloadTimer);
        dailyReloadTimer = null;
    }

    const intervals = config.refresh_intervals || {};

    if (intervals.weather) {
        refreshTimers.push(setInterval(fetchWeather, intervals.weather * 1000));
    }
    if (intervals.standings) {
        refreshTimers.push(setInterval(fetchStandings, intervals.standings * 1000));
    }
    if (intervals.next_match) {
        refreshTimers.push(setInterval(fetchNextMatch, intervals.next_match * 1000));
    }

    const matchesInterval = intervals.matches || intervals.standings || 300;
    refreshTimers.push(setInterval(fetchMatches, matchesInterval * 1000));

    // Recarga total una vez al día a las 04:00 para evitar fugas de memoria
    dailyReloadTimer = setInterval(() => {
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
        return true;
    } catch (e) {
        console.warn("Error weather, cargando caché...");
        const cached = localStorage.getItem('last_weather');
        if (cached) renderWeather(JSON.parse(cached));
        updateGlobalStatus("error", "Clima no disponible");
        return false;
    }
}

async function fetchStandings() {
    try {
        const res = await fetch('/api/standings');
        if (!res.ok) throw new Error();
        const data = await res.json();
        localStorage.setItem('last_standings', JSON.stringify(data));
        renderStandings(data);
        return true;
    } catch (e) {
        const cached = localStorage.getItem('last_standings');
        if (cached) renderStandings(JSON.parse(cached));
        updateGlobalStatus("error", "Clasificación no disponible");
        return false;
    }
}

async function fetchNextMatch() {
    try {
        const res = await fetch('/api/next-match');
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (data.error) throw new Error(data.error);
        localStorage.setItem('last_match', JSON.stringify(data));
        renderNextMatch(data);
        return true;
    } catch (e) {
        const cached = localStorage.getItem('last_match');
        if (cached) renderNextMatch(JSON.parse(cached));
        updateGlobalStatus("error", "Próximo partido no disponible");
        return false;
    }
}

async function fetchMatches() {
    const container = document.querySelector('.matches-section');
    try {
        const res = await fetch('/api/matches');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (data.error) throw new Error(data.error);
        localStorage.setItem('last_matches', JSON.stringify(data));
        renderMatches(data);
        return true;
    } catch (e) {
        console.warn('Error matches:', e.message);
        const cached = localStorage.getItem('last_matches');
        if (cached) {
            renderMatches(JSON.parse(cached));
        } else if (container) {
            container.innerHTML = `<div class="no-data">Jornada no disponible</div>`;
        }
        updateGlobalStatus("error", "Jornada no disponible");
        return false;
    }
}

// --- Escudos de Equipos ---

function slugify(text) {
    if (!text) return 'placeholder';
    return String(text)
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'placeholder';
}

function getTeamLogo(teamName) {
    const name = (teamName || '').toLowerCase();
    if (name.includes('celta')) return 'celta';
    if (name.includes('espanyol')) return 'espanyol';
    if (name.includes('barcelona') || name.includes('fc barcelona')) return 'barcelona';
    if (name.includes('real madrid')) return 'real-madrid';
    if (name.includes('atlético') || name.includes('atletico')) return 'atletico';
    if (name.includes('sevilla')) return 'sevilla';
    if (name.includes('betis')) return 'betis';
    if (name.includes('real sociedad')) return 'real-sociedad';
    if (name.includes('villarreal')) return 'villarreal';
    if (name.includes('athletic')) return 'athletic';
    if (name.includes('valencia')) return 'valencia';
    if (name.includes('osasuna')) return 'osasuna';
    if (name.includes('rayo')) return 'rayo';
    if (name.includes('alavés') || name.includes('alaves')) return 'alaves';
    if (name.includes('elche')) return 'elche';
    if (name.includes('getafe')) return 'getafe';
    if (name.includes('mallorca')) return 'mallorca';
    if (name.includes('levante')) return 'levante';
    if (name.includes('oviedo')) return 'oviedo';
    if (name.includes('girona')) return 'girona';
    if (name.includes('malaga')) return 'malaga-cf';
    if (name.includes('coruna')) return 'rc-deportivo-la-coruna';
    return slugify(teamName);
}

function getTeamCrestUrl(teamName) {
    const logoKey = getTeamLogo(teamName);
    return `assets/teams/${logoKey}.png`;
}

function attachCrestFallbacks(container) {
    container.querySelectorAll('img[data-fallback]').forEach(img => {
        img.addEventListener('error', () => {
            const fb = img.dataset.fallback;
            if (fb && img.getAttribute('src') !== fb) img.src = fb;
        }, { once: true });
    });
}

// --- Renderizado (UI) ---

function renderCalendar() {
    const container = document.getElementById('calendar-widget');
    if (!container) return;

    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const today = now.getDate();

    const monthName = new Intl.DateTimeFormat('es-ES', { month: 'long' }).format(now);
    const dayNames = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

    const firstDayIndex = new Date(year, month, 1).getDay();
    const adjustedFirstDay = firstDayIndex === 0 ? 6 : firstDayIndex - 1;
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    let html = `<div class="calendar-month-name">${monthName}</div>`;
    html += `<div class="calendar-grid">`;

    dayNames.forEach(day => {
        html += `<div class="cal-day-name">${day}</div>`;
    });

    for (let i = 0; i < adjustedFirstDay; i++) {
        html += `<div class="cal-day other-month"></div>`;
    }

    for (let day = 1; day <= daysInMonth; day++) {
        const isToday = day === today ? 'today' : '';
        html += `<div class="cal-day ${isToday}">${day}</div>`;
    }

    html += `</div>`;
    container.innerHTML = html;
}

function renderWeather(data) {
    const container = document.getElementById('weather-current');
    const cityEl = document.getElementById('weather-city');
    const hourContainer = document.getElementById('weather-forecast-hours');
    const dayContainer = document.getElementById('weather-forecast-days');
    if (!container) return;

    if (!data || !data.current || !data.current.main || !data.current.weather) {
        console.error("Datos de clima inválidos para renderizar:", data);
        container.innerHTML = `<div class="error-msg">Datos de clima no disponibles</div>`;
        return;
    }

    const currentData = data.current;
    const forecastData = data.forecast;

    if (cityEl) cityEl.textContent = config.city || 'Clima';

    const { main, weather, wind } = currentData;
    const iconCode = weather[0]?.icon || '01d';
    const iconPath = `assets/weather-icons/${iconCode}.gif`;

    container.innerHTML = `
        <div class="weather-main">
            <img src="${iconPath}" alt="clima">
            <div class="temp-big">${Math.round(main.temp)}°C</div>
            <div class="desc">${weather[0].description}</div>
        </div>
        <section class="weather-card__details">
            <div class="weather-card__detail weather-card__detail--feels">
                <img src="assets/icons/thermometer-list.svg" alt="Sensación térmica" class="weather-card__detail-icon weather-card__detail-icon--feels" aria-hidden="true">
                <div class="weather-card__detail-text">
                    <span class="weather-card__detail-value">${Math.round(main.feels_like || main.temp)}º</span>
                    <span class="weather-card__detail-label">Sensación</span>
                </div>
            </div>

            <div class="weather-card__detail weather-card__detail--humidity">
                <img src="assets/icons/droplet-percent.svg" alt="Humedad" class="weather-card__detail-icon weather-card__detail-icon--humidity" aria-hidden="true">
                <div class="weather-card__detail-text">
                    <span class="weather-card__detail-value">${main.humidity || 0}%</span>
                    <span class="weather-card__detail-label">Humedad</span>
                </div>
            </div>

            <div class="weather-card__detail weather-card__detail--wind">
                <img src="assets/icons/wind.svg" alt="Velocidad del viento" class="weather-card__detail-icon weather-card__detail-icon--wind" aria-hidden="true">
                <div class="weather-card__detail-text">
                    <span class="weather-card__detail-value">${Math.round((wind?.speed || 0) * 3.6)}km/h</span>
                    <span class="weather-card__detail-label">Viento</span>
                </div>
            </div>
        </section>
    `;

    if (hourContainer) {
        if (forecastData && forecastData.list) {
            hourContainer.innerHTML = forecastData.list.slice(0, 6).map(slot => {
                const iconSlot = slot.weather?.[0]?.icon || '01d';
                const tempSlot = Math.round(slot.main?.temp || 0);
                const hourStr = new Date(slot.dt * 1000).getHours().toString().padStart(2, '0') + ':00';
                const iconPathSlot = `assets/weather-icons/${iconSlot}.gif`;

                return `
                    <div class="forecast-item">
                        <span class="time">${hourStr}</span>
                        <img src="${iconPathSlot}" alt="icon">
                        <span class="temp">${tempSlot}°</span>
                    </div>
                `;
            }).join('');
        } else {
            hourContainer.innerHTML = '';
        }
    }

    if (dayContainer) {
        if (forecastData && forecastData.list) {
            const dailyData = [];
            for (let i = 0; i < forecastData.list.length; i++) {
                const slot = forecastData.list[i];
                const hour = new Date(slot.dt * 1000).getHours();
                if (hour >= 12 && hour <= 14) {
                    dailyData.push(slot);
                }
            }

            dayContainer.innerHTML = dailyData.map(slot => {
                const dateStr = new Intl.DateTimeFormat('es-ES', { weekday: 'short' }).format(slot.dt * 1000);
                const iconSlot = slot.weather?.[0]?.icon || '01d';
                const tempSlot = Math.round(slot.main?.temp || 0);
                const iconPathDay = `assets/weather-icons/${iconSlot}.gif`;

                return `
                    <div class="forecast-day">
                        <span class="day">${dateStr}</span>
                        <img src="${iconPathDay}" alt="icon">
                        <span class="temp">${tempSlot}°</span>
                    </div>
                `;
            }).join('');
        } else {
            dayContainer.innerHTML = '';
        }
    }
}

function renderStandings(data) {
    const tbody = document.getElementById('standings-body');
    if (!tbody || !Array.isArray(data)) return;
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

function renderNextMatch(data) {
    const container = document.getElementById('next-match');
    if (!container) return;

    if (!data || data.error) {
        container.innerHTML = `<div class="no-data">No hay partidos próximos</div>`;
        return;
    }

    const homeCrest = getTeamCrestUrl(data.homeShortName || data.homeTeam);
    const awayCrest = getTeamCrestUrl(data.awayShortName || data.awayTeam);

    container.innerHTML = `
        <div class="match-card">
            <div class="match-header">
                <h2 class="match-title">Próximo partido</h2>
                <span class="competition">${data.competition}</span>
            </div>

            <div class="match-content">
                <div class="team-box">
                    <img src="${homeCrest}" alt="${data.homeTeam}" class="team-crest" data-fallback="assets/placeholder-team.png">
                    <span class="team-name">${data.homeTeam}</span>
                </div>

                <div class="vs-divider">
                    <span class="vs-text">VS</span>
                </div>

                <div class="team-box">
                    <img src="${awayCrest}" alt="${data.awayTeam}" class="team-crest" data-fallback="assets/placeholder-team.png">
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
    attachCrestFallbacks(container);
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
        const isCelta = match.isCelta ?? (homeTla === 'CEL' || awayTla === 'CEL');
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

        const homeCrest = getTeamCrestUrl(match.homeTeam?.shortName || match.homeTeam?.name || homeTla);
        const awayCrest = getTeamCrestUrl(match.awayTeam?.shortName || match.awayTeam?.name || awayTla);
        const fallbackCrest = 'assets/placeholder-team.png';

        return `
            <article class="match-mini ${isCelta ? 'match-mini--celta' : ''} ${isLive ? 'match-mini--live' : ''}">
                <div class="match-mini__header">
                    <span>${statusLabel}</span>
                    ${isLive ? '<span class="match-mini__live-dot"></span>' : ''}
                </div>
                <div class="match-mini__row ${homeClass}">
                    <div class="match-mini__team">
                        <img src="${homeCrest}" alt="${homeTla}" class="match-mini__crest" data-fallback="${fallbackCrest}">
                        <span class="match-mini__tla">${homeTla}</span>
                    </div>
                    <span class="match-mini__score">${hasScore ? homeScore : '-'}</span>
                </div>
                <div class="match-mini__row ${awayClass}">
                    <div class="match-mini__team">
                        <img src="${awayCrest}" alt="${awayTla}" class="match-mini__crest" data-fallback="${fallbackCrest}">
                        <span class="match-mini__tla">${awayTla}</span>
                    </div>
                    <span class="match-mini__score">${hasScore ? awayScore : '-'}</span>
                </div>
            </article>
        `;
    }).join('');
    attachCrestFallbacks(container);
}

function updateGlobalStatus(type, message) {
    const dot = document.querySelector('.status-dot');
    const text = document.querySelector('.status-text');
    if (!dot || !text) return;

    text.textContent = message;
    dot.className = 'status-dot';

    if (type === "ok") dot.classList.add('status-ok');
    else if (type === "error") dot.classList.add('status-error');
    else if (type === "loading") dot.classList.add('status-loading');
}

// Iniciar la aplicación
init();
