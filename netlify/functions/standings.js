// netlify/functions/standings.js
export const handler = async (event) => {
  const TOKEN = process.env.FOOTBALL_DATA_TOKEN;
  const TEAM_ID = process.env.TEAM_ID || '84'; // Default Celta

  try {
    const response = await fetch(`https://api.football-data.org/v4/competitions/PD/standings`, {
      headers: { 'X-Auth-Token': TOKEN }
    });

    if (!response.ok) throw new Error('API_UNAVAILABLE');

    const data = await response.json();
    
    // Filtramos para enviar al cliente solo lo necesario (ahorra ancho de banda y protege la estructura de la API)
    const standings = data.standings.map(s => s.table).map(table => 
      table.map(entry => ({
        position: entry.position,
        teamName: entry.team.name,
        teamCode: entry.team.shortName,
        played: entry.playedGames,
        won: entry.won,
        draw: entry.draw,
        lost: entry.lost,
        gf: entry.goalsFor,
        gc: entry.goalsAgainst,
        dg: entry.goalDifference,
        pts: entry.points
      }))
    );

    return {
      statusCode: 200,
      headers: { 
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600",
        "Content-Type": "application/json" 
      },
      body: JSON.stringify(standings[0]) // Enviamos la primera tabla (LaLiga)
    };

  } catch (error) {
    return {
      statusCode: 502,
      body: JSON.stringify({ error: "STANDINGS_UNAVAILABLE" })
    };
  }
}