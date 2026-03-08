CREATE TABLE IF NOT EXISTS incidents (
    id SERIAL PRIMARY KEY,
    state VARCHAR(255) NOT NULL,
    nearest_town_or_village VARCHAR(255),
    route_segment VARCHAR(255),
    incident_type VARCHAR(255),
    severity_level VARCHAR(50),
    exact_lat DOUBLE PRECISION,
    exact_lng DOUBLE PRECISION,
    danger_radius_km INTEGER,
    timestamp TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_shadow_reports (
    id SERIAL PRIMARY KEY,
    device_id VARCHAR(255),
    route_or_landmark VARCHAR(255),
    report_text TEXT,
    status_verified BOOLEAN DEFAULT FALSE,
    timestamp TIMESTAMPTZ DEFAULT NOW()
);
