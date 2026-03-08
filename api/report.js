const { Pool } = require('pg');

const pool = new Pool({
    connectionString: process.env.DATABASE_URL || process.env.POSTGRES_URL,
    ssl: { rejectUnauthorized: false }
});

module.exports = async function handler(req, res) {
    if (req.method === 'POST') {
        try {
            const { device_id, route_or_landmark, report_text } = req.body;

            if (!device_id || !route_or_landmark || !report_text) {
                return res.status(400).json({ error: 'Missing required fields' });
            }

            const insertQuery = `
                INSERT INTO table_user_shadow_reports
                (device_id, route_or_landmark, report_text)
                VALUES ($1, $2, $3)
                RETURNING id;
            `;

            const values = [device_id, route_or_landmark, report_text];

            await pool.query(insertQuery, values);

            return res.status(200).json({ success: true, message: 'Report submitted successfully for verification.' });
        } catch (error) {
            console.error('Database insert error:', error);
            return res.status(500).json({ error: 'Internal server error' });
        }
    }

    return res.status(405).json({ error: 'Method not allowed' });
}
