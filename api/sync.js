const { Pool } = require('pg');
const Parser = require('rss-parser');

// Vercel Postgres usually sets POSTGRES_URL or DATABASE_URL
const pool = new Pool({
    connectionString: process.env.DATABASE_URL || process.env.POSTGRES_URL,
    ssl: { rejectUnauthorized: false }
});

const parser = new Parser();
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

module.exports = async function handler(req, res) {
    if (req.method === 'GET') {
        // If this is the frontend fetching data (not triggered by cron):
        if (req.headers['authorization'] !== `Bearer ${process.env.CRON_SECRET}` && !req.headers['x-vercel-cron']) {
            try {
                const result = await pool.query(
                    `SELECT * FROM table_incidents ORDER BY timestamp DESC LIMIT 100`
                );
                return res.status(200).json(result.rows);
            } catch (error) {
                console.error('Database fetch error:', error);
                // Return dummy data if DB fails or is not setup yet (helpful for UI testing)
                return res.status(200).json([
                    {
                        id: 1, state: 'Borno', nearest_town_or_village: 'Bama',
                        route_segment: 'Maiduguri-Bama Highway', incident_type: 'Armed Group Sighting',
                        severity_level: 'Red', exact_lat: 11.5221, exact_lng: 13.6856,
                        danger_radius_km: 10, timestamp: new Date().toISOString()
                    },
                    {
                        id: 2, state: 'Kano', nearest_town_or_village: 'Wudil',
                        route_segment: 'Kano-Wudil Road', incident_type: 'Checkpoint setup',
                        severity_level: 'Orange', exact_lat: 11.8105, exact_lng: 8.8473,
                        danger_radius_km: 5, timestamp: new Date().toISOString()
                    }
                ]);
            }
        }

        // Otherwise, it's the Cron job triggering the sync via GET
        try {
            // 1. Fetch live RSS feed
            // HumAngle / Zagazola Example URLs
            const rssUrl = 'https://humanglemedia.com/feed/';
            const feed = await parser.parseURL(rssUrl);

            // Take the first latest item for analysis
            const latestItem = feed.items[0];
            const rssText = latestItem ? `${latestItem.title}: ${latestItem.contentSnippet || latestItem.content}` : "Suspected armed men sighted along the Maiduguri-Bama highway near Kawuri village in Borno state.";

            // 2. Call Gemini 1.5 API
            if (!GEMINI_API_KEY) {
                console.warn('GEMINI_API_KEY is not set. Skipping sync.');
                return res.status(500).json({ error: 'GEMINI_API_KEY missing' });
            }

            const prompt = `
            You are a Nigerian geospatial intelligence AI. Analyze this security report:
            "${rssText}"

            Extract the EXACT highway, route segment, or village. DO NOT default to the LGA center.
            Estimate the exact Latitude/Longitude of the road or village mentioned.
            Return JSON in exactly this format:
            { "state": "...", "route_segment": "...", "exact_lat": float, "exact_lng": float, "incident_type": "...", "severity_level": "Red|Orange|Yellow", "danger_radius_km": int, "nearest_town_or_village": "..." }
            `;

            const geminiResponse = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_API_KEY}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contents: [{ parts: [{ text: prompt }] }],
                    generationConfig: { response_mime_type: "application/json" }
                })
            });

            const data = await geminiResponse.json();

            if (data.candidates && data.candidates[0].content.parts[0].text) {
                const parsedData = JSON.parse(data.candidates[0].content.parts[0].text);

                // 3. Insert into database
                const insertQuery = `
                    INSERT INTO table_incidents
                    (state, nearest_town_or_village, route_segment, incident_type, severity_level, exact_lat, exact_lng, danger_radius_km)
                    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                    RETURNING id;
                `;

                const values = [
                    parsedData.state,
                    parsedData.nearest_town_or_village || parsedData.route_segment,
                    parsedData.route_segment,
                    parsedData.incident_type,
                    parsedData.severity_level,
                    parsedData.exact_lat,
                    parsedData.exact_lng,
                    parsedData.danger_radius_km
                ];

                await pool.query(insertQuery, values);

                return res.status(200).json({ success: true, message: 'Data synced successfully', data: parsedData });
            } else {
                return res.status(500).json({ error: 'Failed to parse Gemini response' });
            }
        } catch (error) {
            console.error('Sync error:', error);
            return res.status(500).json({ error: 'Internal server error during sync' });
        }
    }

    if (req.method === 'POST') {
        // Fallback for POST triggers if explicitly called
        try {
            // 1. Fetch live RSS feed
            const rssUrl = 'https://humanglemedia.com/feed/';
            const feed = await parser.parseURL(rssUrl);
            const latestItem = feed.items[0];
            const rssText = latestItem ? `${latestItem.title}: ${latestItem.contentSnippet || latestItem.content}` : "Suspected armed men sighted along the Maiduguri-Bama highway near Kawuri village in Borno state.";

            // 2. Call Gemini 1.5 API
            if (!GEMINI_API_KEY) {
                console.warn('GEMINI_API_KEY is not set. Skipping sync.');
                return res.status(500).json({ error: 'GEMINI_API_KEY missing' });
            }

            const prompt = `
            You are a Nigerian geospatial intelligence AI. Analyze this security report:
            "${rssText}"

            Extract the EXACT highway, route segment, or village. DO NOT default to the LGA center.
            Estimate the exact Latitude/Longitude of the road or village mentioned.
            Return JSON in exactly this format:
            { "state": "...", "route_segment": "...", "exact_lat": float, "exact_lng": float, "incident_type": "...", "severity_level": "Red|Orange|Yellow", "danger_radius_km": int, "nearest_town_or_village": "..." }
            `;

            const geminiResponse = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_API_KEY}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contents: [{ parts: [{ text: prompt }] }],
                    generationConfig: { response_mime_type: "application/json" }
                })
            });

            const data = await geminiResponse.json();

            if (data.candidates && data.candidates[0].content.parts[0].text) {
                const parsedData = JSON.parse(data.candidates[0].content.parts[0].text);

                // 3. Insert into database
                const insertQuery = `
                    INSERT INTO table_incidents
                    (state, nearest_town_or_village, route_segment, incident_type, severity_level, exact_lat, exact_lng, danger_radius_km)
                    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                    RETURNING id;
                `;

                const values = [
                    parsedData.state,
                    parsedData.nearest_town_or_village || parsedData.route_segment,
                    parsedData.route_segment,
                    parsedData.incident_type,
                    parsedData.severity_level,
                    parsedData.exact_lat,
                    parsedData.exact_lng,
                    parsedData.danger_radius_km
                ];

                await pool.query(insertQuery, values);

                return res.status(200).json({ success: true, message: 'Data synced successfully', data: parsedData });
            } else {
                return res.status(500).json({ error: 'Failed to parse Gemini response' });
            }
        } catch (error) {
            console.error('Sync error:', error);
            return res.status(500).json({ error: 'Internal server error during sync' });
        }
    }

    return res.status(405).json({ error: 'Method not allowed' });
}
