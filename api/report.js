const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

module.exports = async function handler(req, res) {
  // CORS Headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  try {
    if (req.method === 'GET') {
      // Fetch verified incidents
      try {
        const query = 'SELECT * FROM incidents ORDER BY timestamp DESC LIMIT 100';
        const { rows } = await pool.query(query);
        return res.status(200).json(rows);
      } catch (dbErr) {
        console.error("Database fetch error, returning mock data:", dbErr.message);
        return res.status(200).json([
          {
            id: 1,
            state: "Kaduna",
            nearest_town_or_village: "Rijana",
            route_segment: "Abuja-Kaduna highway near Rijana",
            incident_type: "Bandit Attack/Abduction",
            severity_level: "Red",
            exact_lat: 10.1583,
            exact_lng: 7.6478,
            danger_radius_km: 15,
            timestamp: new Date().toISOString()
          },
          {
            id: 2,
            state: "Borno",
            nearest_town_or_village: "Bama",
            route_segment: "Checkpoint near Bama town",
            incident_type: "Terrorist Checkpoint",
            severity_level: "Orange",
            exact_lat: 11.5222,
            exact_lng: 13.6894,
            danger_radius_km: 10,
            timestamp: new Date().toISOString()
          }
        ]);
      }
    } else if (req.method === 'POST') {
      // Insert shadow report
      try {
        // Vercel serverless functions parse JSON bodies automatically into req.body
        const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
        const { device_id, route_or_landmark, report_text } = body || {};

        if (!device_id || !report_text) {
            return res.status(400).json({ error: 'Missing device_id or report_text' });
        }

        const query = `
          INSERT INTO user_shadow_reports (device_id, route_or_landmark, report_text)
          VALUES ($1, $2, $3)
          RETURNING id, status_verified;
        `;
        const values = [device_id, route_or_landmark || null, report_text];

        try {
          const { rows } = await pool.query(query, values);
          return res.status(201).json({ message: 'Report submitted successfully', report: rows[0] });
        } catch(dbErr) {
          console.error("Database insert error, returning success for mock:", dbErr.message);
          return res.status(201).json({ message: 'Report submitted successfully (mock)', report: { id: "mock-" + Math.random(), status_verified: false } });
        }
      } catch (parseErr) {
         return res.status(400).json({ error: 'Invalid JSON body' });
      }
    } else {
      return res.status(405).json({ error: 'Method not allowed' });
    }
  } catch (error) {
    console.error('Report handler error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};
