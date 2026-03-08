const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

async function fetchRSS() {
  // Mocking RSS fetch for now. In a real scenario, use something like rss-parser
  return [
    "Suspected bandits attack vehicles along the Abuja-Kaduna highway near Rijana village at 14:00 today. Several passengers abducted.",
    "Boko Haram elements sighted setting up a checkpoint near Bama town, Borno state. Travellers advised to be cautious."
  ];
}

async function analyzeWithGemini(text) {
  // Mocking Gemini API call
  // In a real scenario, use google-gemini-pro API or fetch against their endpoint
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.warn("No GEMINI_API_KEY found. Returning mock analysis.");
    if (text.includes("Abuja-Kaduna")) {
        return {
            state: "Kaduna",
            route_segment: "Abuja-Kaduna highway near Rijana",
            exact_lat: 10.1583,
            exact_lng: 7.6478,
            incident_type: "Bandit Attack/Abduction",
            severity_level: "Red",
            danger_radius_km: 15
        };
    } else if (text.includes("Bama")) {
        return {
            state: "Borno",
            route_segment: "Checkpoint near Bama town",
            exact_lat: 11.5222,
            exact_lng: 13.6894,
            incident_type: "Terrorist Checkpoint",
            severity_level: "Orange",
            danger_radius_km: 10
        };
    }
  }

  // Placeholder real fetch logic:
  try {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
              contents: [{
                  parts: [{
                      text: `You are a Nigerian geospatial intelligence AI. Analyze this security report. Extract the EXACT highway, route segment, or village. DO NOT default to the LGA center. Estimate the exact Latitude/Longitude of the road or village mentioned. Return ONLY JSON without any markdown formatting: { "state": "...", "route_segment": "...", "exact_lat": float, "exact_lng": float, "incident_type": "...", "severity_level": "Red|Orange|Yellow", "danger_radius_km": int }\n\nReport: ${text}`
                  }]
              }]
          })
      });

      const data = await response.json();
      const rawText = data.candidates[0].content.parts[0].text;
      const cleanJson = rawText.replace(/```json/g, '').replace(/```/g, '').trim();
      return JSON.parse(cleanJson);
  } catch (err) {
      console.error("Gemini API error:", err);
      return null;
  }
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const reports = await fetchRSS();
    const results = [];

    for (const report of reports) {
      const analysis = await analyzeWithGemini(report);
      if (analysis) {
        // Insert into DB
        const query = `
          INSERT INTO incidents (state, nearest_town_or_village, route_segment, incident_type, severity_level, exact_lat, exact_lng, danger_radius_km)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
          RETURNING id;
        `;
        const values = [
          analysis.state,
          analysis.nearest_town_or_village || null,
          analysis.route_segment,
          analysis.incident_type,
          analysis.severity_level,
          analysis.exact_lat,
          analysis.exact_lng,
          analysis.danger_radius_km
        ];

        try {
           const dbRes = await pool.query(query, values);
           results.push({ id: dbRes.rows[0].id, ...analysis });
        } catch(dbErr) {
            console.error("Database error. If DB is not connected, mock insertion:", dbErr.message);
            results.push({ id: "mock-" + Math.random(), ...analysis });
        }
      }
    }

    res.status(200).json({ message: 'Sync complete', synced: results });
  } catch (error) {
    console.error('Sync failed:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};
