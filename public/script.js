document.addEventListener("DOMContentLoaded", () => {
    // 1. Map Initialization
    const map = L.map('map', {
        preferCanvas: true // CRITICAL: Performance optimization for low-end devices
    }).setView([10.5167, 7.4333], 6); // Default view over Northern Nigeria (Kaduna roughly)

    L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; <a href="https://carto.com/">CartoDB</a>',
        subdomains: 'abcd',
        maxZoom: 19
    }).addTo(map);

    // 2. State & Localization
    let currentLang = 'en';
    const langToggleBtn = document.getElementById('lang-toggle');

    langToggleBtn.addEventListener('click', () => {
        currentLang = currentLang === 'en' ? 'ha' : 'en';
        updateLanguage();
    });

    function updateLanguage() {
        document.querySelectorAll('[data-en]').forEach(el => {
            el.textContent = el.getAttribute(`data-${currentLang}`);
        });
    }

    // 3. Time-based Risk Logic
    function isNightTime() {
        // Nighttime is >= 17:30 WAT (UTC+1)
        const now = new Date();
        const watTime = new Date(now.getTime() + (1 * 60 * 60 * 1000)); // Approximating WAT from system time for simplicity
        const hours = watTime.getUTCHours();
        const minutes = watTime.getUTCMinutes();

        // Return true if time >= 17:30 or before 06:00
        if (hours > 17 || (hours === 17 && minutes >= 30) || hours < 6) {
            return true;
        }
        return false;
    }

    const nightModeActive = isNightTime();

    function getMarkerOptions(severity, dangerRadiusKm) {
        let color = '#ffcc00'; // Yellow
        if (severity.toLowerCase() === 'red') color = '#ff3333';
        if (severity.toLowerCase() === 'orange') color = '#ff9933';

        // Base radius derived from DB
        // If night time, dynamically increase radius and opacity for Orange/Yellow zones
        let radiusMultiplier = 1;
        let fillOpacity = 0.5;

        if (nightModeActive && (severity.toLowerCase() === 'orange' || severity.toLowerCase() === 'yellow')) {
            radiusMultiplier = 1.5;
            fillOpacity = 0.8;
        }

        return {
            color: color,
            fillColor: color,
            fillOpacity: fillOpacity,
            radius: (dangerRadiusKm * 1000) * radiusMultiplier // Leaflet Circle uses meters
        };
    }

    // 4. Offline SWR & Data Fetching
    const CACHE_KEY = 'northwatch_incidents_cache';

    async function fetchIncidents() {
        try {
            const response = await fetch('/api/report', { method: 'GET' });
            if (!response.ok) throw new Error('Network error');
            const data = await response.json();

            // Cache data
            localStorage.setItem(CACHE_KEY, JSON.stringify(data));
            return data;
        } catch (error) {
            console.error('Fetch failed, falling back to cache:', error);
            const cached = localStorage.getItem(CACHE_KEY);
            if (cached) {
                return JSON.parse(cached);
            }
            return [];
        }
    }

    async function renderMap() {
        const incidents = await fetchIncidents();

        incidents.forEach(incident => {
            if (incident.exact_lat && incident.exact_lng) {
                const options = getMarkerOptions(incident.severity_level, incident.danger_radius_km || 5);

                // Using L.circle as radius is in meters, reflecting real-world danger zone
                const marker = L.circle([incident.exact_lat, incident.exact_lng], options).addTo(map);

                // Popup Info
                const popupContent = `
                    <strong>${incident.incident_type}</strong><br>
                    Location: ${incident.route_segment || incident.nearest_town_or_village}<br>
                    Severity: ${incident.severity_level}<br>
                    Reported: ${new Date(incident.timestamp).toLocaleString()}
                `;
                marker.bindPopup(popupContent);
            }
        });
    }

    renderMap();

    // 5. SOS Fallback Logic
    const sosBtn = document.getElementById('sos-btn');
    sosBtn.addEventListener('click', () => {
        if ("geolocation" in navigator) {
            sosBtn.textContent = currentLang === 'en' ? "Locating..." : "Ana Neman Wuri...";
            navigator.geolocation.getCurrentPosition((position) => {
                const lat = position.coords.latitude;
                const lng = position.coords.longitude;
                const mapsLink = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

                const message = currentLang === 'en'
                    ? `EMERGENCY SOS: I need help at this location. ${mapsLink}`
                    : `GAGGAAWA SOS: Ina neman taimako a wannan wurin. ${mapsLink}`;

                // Open SMS intent
                window.location.href = `sms:?body=${encodeURIComponent(message)}`;

                // Reset button
                updateLanguage();
            }, (error) => {
                alert(currentLang === 'en' ? "Could not get your location." : "Ba a iya samun wurin da kake ba.");
                updateLanguage();
            }, {
                enableHighAccuracy: false, // Save battery
                timeout: 10000,
                maximumAge: 0
            });
        } else {
            alert("Geolocation is not supported by this browser.");
        }
    });
});
