let config = {};

async function init() {
    try {
        const response = await fetch('config.json');
        config = await response.json();
        
        startClock();
        setupIntervalls();
        await refreshAll();
        setupNightMode();
    } catch (err) {
        console.error("Init error:", err);
        updateGlobalStatus("error", "Error inicial");
    }
}

function startClock() {
    const update = () => {
        const now = new Date();
        // Formateo con Intl para asegurar zona Madrid
        const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
        const dateStr = new Intl.DateTimeFormat('es-ES', options).format(now);
        
        document.getElementById('clock-date').textContent = dateStr;
        document.getElementById('clock-time').firstChild.textContent = 
            now.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', hour12: false });
        document.getElementById('clock-seconds').textContent = 
            now.toLocaleTimeString('es-ES', { second: '2-digit' }).split(':')[2];
    };
    setInterval(update, 1000);
    update();
}

async function refreshAll() {
    updateGlobalStatus("loading", "Actualizando...");
    await Promise.all([
        fetchWeather(),
        fetchStandings(),
        fetchNextMatch()
    ]);
    updateGlobalStatus("ok", "Actualizado: " + new Date().toLocaleTimeString('es-ES', {hour:'2-digit', minute:'2-digit'}));
}

async function fetchWeather() {
    try {
        const res = await fetch('/api/weather');
        const data = await res.json();
        if (res.status !== 200) throw new Error();
        // Lógica de renderizado...
        localStorage.setItem('last_weather', JSON.stringify(data));
    } catch (e) {
        const cached = localStorage.getItem('last_weather');
        if (cached) renderWeather(JSON.parse(cached));
        updateGlobalStatus("error", "Clima no disponible");
    }
}

// ... resto de funciones de fetch y renderizado ...

init();