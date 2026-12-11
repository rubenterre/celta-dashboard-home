// netlify/functions/next-match.js
export const handler = async (event) => {
  const TOKEN = process.env.FOOTBALL_DATA_TOKEN;
  const TEAM_ID = process.env.TEAM_ID || '84';

  try {
    const response = await fetch(`https://api.football-data.org/v4/teams/${TEAM_ID}/matches?status=SCHEDULED`, {
      headers: { 'X-Auth-Token': TOKEN }
    });

    if (!response.ok) throw new Error('API_UNAVAILABLE');

    const data = await response.json();
  
    const matches = data.matches || [];
    
    if (matches.length === 0) {
      return { 
        statusCode: 200, 
        body: JSON.stringify({ error: "NO_MATCHES_FOUND" }) 
      };
    }

    // Tomamos el primer partido programado
    const nextMatch = matches[0];
    
    return {
      statusCode: 200,
      headers: { 
        "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=3600",
        "Content-Type": "application/json" 
      },
      body: JSON.stringify({
        homeTeam: nextMatch.homeTeam.name,
        awayTeam: nextMatch.awayTeam.name,
        homeCode: nextMatch.homeTeam.shortName,
        awayCode: nextMatch.awayTeam.shortName,
        utcDate: nextMatch.utcDate,
        competition: nextMatch.competition.name
      })
    };

  } catch (error) {
    console.error("Error en next-match function:", error.message);
    return {
      statusCode: 502,
      body: JSON.stringify({ error: "NEXT_MATCH_UNAVAILABLE", details: error.message })
    };
  }
};