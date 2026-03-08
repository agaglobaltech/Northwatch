-- North-Watch Database Schema

CREATE TABLE IF NOT EXISTS table_incidents (
    id SERIAL PRIMARY KEY,
    state VARCHAR(255) NOT NULL,
    nearest_town_or_village VARCHAR(255) NOT NULL,
    route_segment VARCHAR(255) NOT NULL,
    incident_type VARCHAR(255) NOT NULL,
    severity_level VARCHAR(50) NOT NULL, -- e.g., Red, Orange, Yellow
    exact_lat DOUBLE PRECISION NOT NULL,
    exact_lng DOUBLE PRECISION NOT NULL,
    danger_radius_km INT NOT NULL,
    timestamp TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS table_user_shadow_reports (
    id SERIAL PRIMARY KEY,
    device_id VARCHAR(255) NOT NULL,
    route_or_landmark VARCHAR(255) NOT NULL,
    report_text TEXT NOT NULL,
    status_verified BOOLEAN DEFAULT FALSE,
    timestamp TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
