exports.handler = async () => {
    const apiKey = process.env.FOOTBALL_DATA_KEY || process.env.FOOTBALL_DATA_TOKEN;
    if (!apiKey) {
        return { statusCode: 500, body: JSON.stringify({ error: 'Falta FOOTBALL_DATA_KEY' }) };
    }

    const headers = { 'X-Auth-Token': apiKey };
    const base = 'https://api.football-data.org/v4/competitions/PD';

    try {
        const compRes = await fetch(base, { headers });
        if (!compRes.ok) throw new Error(`competition ${compRes.status}`);
        const comp = await compRes.json();
        const matchday = comp.currentSeason?.currentMatchday;
        if (!matchday) throw new Error('Sin jornada actual');

        const res = await fetch(`${base}/matches?matchday=${matchday}`, { headers });
        if (!res.ok) throw new Error(`matches ${res.status}`);
        const data = await res.json();

        return {
            statusCode: 200,
            headers: {
                'Content-Type': 'application/json',
                'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=60'
            },
            body: JSON.stringify({ matchday, matches: data.matches || [] })
        };
    } catch (err) {
        return { statusCode: 502, body: JSON.stringify({ error: err.message }) };
    }
};
