const API_TOKEN =
    process.env.FOOTBALL_API_TOKEN ||
    process.env.FOOTBALL_DATA_KEY ||
    process.env.FOOTBALL_DATA_TOKEN;
const API_BASE = 'https://api.football-data.org/v4';
const LALIGA_CODE = 'PD';
const CELTA_ID = 558;
const MIN_FINISHED = 8; // de 10: tolera aplazados y retrasos de la API

async function fetchWithAuth(url) {
    const response = await fetch(url, { headers: { 'X-Auth-Token': API_TOKEN } });
    if (!response.ok) {
        throw new Error(`API error: ${response.status}`);
    }
    return response.json();
}

function formatTeam(team) {
    return { id: team.id, name: team.name, tla: team.tla, crest: team.crest };
}

function formatMatch(m) {
    return {
        id: m.id,
        matchday: m.matchday,
        status: m.status,
        utcDate: m.utcDate,
        homeTeam: formatTeam(m.homeTeam),
        awayTeam: formatTeam(m.awayTeam),
        score: {
            fullTime: {
                home: m.score?.fullTime?.home ?? null,
                away: m.score?.fullTime?.away ?? null
            }
        },
        isCelta: m.homeTeam.id === CELTA_ID || m.awayTeam.id === CELTA_ID
    };
}

async function fetchLastMatchday() {
    const data = await fetchWithAuth(
        `${API_BASE}/competitions/${LALIGA_CODE}/matches?status=FINISHED`
    );
    const finished = data.matches || [];

    const byDay = {};
    finished.forEach(m => {
        (byDay[m.matchday] ||= []).push(m);
    });

    // Jornadas que tienen al menos un partido terminado del Celta
    const celtaDays = Object.keys(byDay)
        .map(Number)
        .filter(day =>
            byDay[day].some(
                m => m.homeTeam?.id === CELTA_ID || m.awayTeam?.id === CELTA_ID
            )
        );

    const candidates = celtaDays.length
        ? celtaDays
        : Object.keys(byDay)
            .map(Number)
            .filter(day => byDay[day].length >= MIN_FINISHED);

    if (!candidates.length) throw new Error('Sin jornada completada');

    const matchday = Math.max(...candidates);
    const matches = byDay[matchday]
        .sort((a, b) => new Date(a.utcDate) - new Date(b.utcDate))
        .map(formatMatch);

    return { matchday, matches, fetchedAt: new Date().toISOString() };
}


exports.handler = async () => {
    if (!API_TOKEN) {
        return {
            statusCode: 500,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ error: 'Falta el token de football-data.org' })
        };
    }

    try {
        const data = await fetchLastMatchday();
        return {
            statusCode: 200,
            headers: {
                'Content-Type': 'application/json',
                'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=60'
            },
            body: JSON.stringify(data)
        };
    } catch (error) {
        console.error('Error fetching LaLiga data:', error);
        return {
            statusCode: 502,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ error: error.message })
        };
    }
};
