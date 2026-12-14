const API_TOKEN =
    process.env.FOOTBALL_API_TOKEN ||
    process.env.FOOTBALL_DATA_KEY ||
    process.env.FOOTBALL_DATA_TOKEN;
const API_BASE = 'https://api.football-data.org/v4';
const LALIGA_CODE = 'PD';
const CELTA_ID = 558;
const WINDOW_DAYS = 14;
const STARTED = ['IN_PLAY', 'PAUSED', 'FINISHED'];

async function fetchWithAuth(url) {
    const response = await fetch(url, { headers: { 'X-Auth-Token': API_TOKEN } });
    if (!response.ok) {
        throw new Error(`API error: ${response.status}`);
    }
    return response.json();
}

function toISODate(date) {
    return date.toISOString().split('T')[0];
}

function formatTeam(team) {
    return {
        id: team.id,
        name: team.name,
        tla: team.tla,
        crest: team.crest
    };
}

function formatMatch(m) {
    return {
        id: m.id,
        matchday: m.matchday,
        status: m.status,
        utcDate: m.utcDate,
        homeTeam: formatTeam(m.homeTeam),
        awayTeam: formatTeam(m.awayTeam),
        score: { fullTime: { home: m.score?.fullTime?.home ?? null, away: m.score?.fullTime?.away ?? null } },
        isCelta: m.homeTeam.id === CELTA_ID || m.awayTeam.id === CELTA_ID
    };
}

async function fetchLastMatchday() {
    const from = new Date();
    from.setDate(from.getDate() - WINDOW_DAYS);
    const to = new Date();
    to.setDate(to.getDate() + WINDOW_DAYS);

    const url = `${API_BASE}/competitions/${LALIGA_CODE}/matches?dateFrom=${toISODate(from)}&dateTo=${toISODate(to)}`;
    const data = await fetchWithAuth(url);
    const all = data.matches || [];

    const startedDays = all.filter(m => STARTED.includes(m.status)).map(m => m.matchday);
    if (!startedDays.length) throw new Error('Sin jornada reciente');

    const matchday = Math.max(...startedDays);
    const matches = all
        .filter(m => m.matchday === matchday)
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
