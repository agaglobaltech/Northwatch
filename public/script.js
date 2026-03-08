// Map Initialization
let map;

function initMap() {
    // Initialize map with preferCanvas: true for performance on low-end devices
    // Center roughly on Northern Nigeria
    map = L.map('map', {
        preferCanvas: true,
        zoomControl: false // Optional: disable default zoom control to save screen space, can re-add later if needed
    }).setView([11.5, 8.5], 6);

    // Add CartoDB Positron tiles for lightweight rendering
    L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
        subdomains: 'abcd',
        maxZoom: 20
    }).addTo(map);

    // Re-add zoom control to bottom right so it doesn't overlap with our top UI
    L.control.zoom({
        position: 'bottomright'
    }).addTo(map);
}

// Localization Dictionary
const i18n = {
    en: {
        title: "North-Watch",
        toggleLangBtn: "Hausa",
        sosBtn: "SOS Panic / Rikici",
        redZone: "Red Zone",
        orangeZone: "Orange Zone",
        yellowZone: "Yellow Zone",
        incidentType: "Incident Type",
        location: "Location",
        unknown: "Unknown"
    },
    ha: {
        title: "North-Watch",
        toggleLangBtn: "English",
        sosBtn: "Neman Taimako na Gaggawa",
        redZone: "Yankin Hatsari (Ja)",
        orangeZone: "Yankin Tsaka-Tsaki (Lemu)",
        yellowZone: "Yankin Kula (Rawaye)",
        incidentType: "Irin Hatsari",
        location: "Wuri",
        unknown: "Ba a sani ba"
    }
};

let currentLang = 'en';

function toggleLanguage() {
    currentLang = currentLang === 'en' ? 'ha' : 'en';
    const lang = i18n[currentLang];

    // Update UI elements
    document.getElementById('title').innerText = lang.title;
    document.getElementById('lang-toggle').innerText = lang.toggleLangBtn;
    document.getElementById('sos-btn').innerText = lang.sosBtn;

    // Refresh map to re-render popups with new language
    fetchAndRenderIncidents();
}

// Data Fetching and Rendering
const markersLayer = L.layerGroup();

async function fetchAndRenderIncidents() {
    let data = [];
    try {
        const response = await fetch('/api/sync');
        if (!response.ok) throw new Error('Network response was not ok');
        data = await response.json();

        // Save to cache for offline SWR
        if ('caches' in window) {
            const cache = await caches.open('north-watch-data-v1');
            cache.put('/api/sync', new Response(JSON.stringify(data)));
        }
    } catch (error) {
        console.warn('Network failed, attempting to load from cache...', error);
        document.getElementById('status-message').innerText = 'Offline mode / Yanayin rashin intanet';

        if ('caches' in window) {
            const cache = await caches.open('north-watch-data-v1');
            const cachedResponse = await cache.match('/api/sync');
            if (cachedResponse) {
                data = await cachedResponse.json();
            } else {
                console.error('No cached data available');
                document.getElementById('status-message').innerText = 'No offline data / Babu bayanan da aka ajiye';
                return;
            }
        } else {
            return;
        }
    }

    // Clear existing markers
    markersLayer.clearLayers();

    data.forEach(incident => {
        renderIncident(incident);
    });

    if (!map.hasLayer(markersLayer)) {
        markersLayer.addTo(map);
    }
}

// Register Service Worker for static asset caching
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').then(registration => {
            console.log('SW registered: ', registration);
        }).catch(registrationError => {
            console.log('SW registration failed: ', registrationError);
        });
    });
}

function renderIncident(incident) {
    const lat = incident.exact_lat;
    const lng = incident.exact_lng;
    const severity = incident.severity_level || 'Yellow';
    const radiusKm = incident.danger_radius_km || 5;

    // Time-based risk check: if >= 17:30 WAT, increase radius/opacity for Orange/Yellow
    const now = new Date();
    // Assuming user's local time is WAT, or roughly aligned.
    // To be strictly WAT: const currentHour = now.getUTCHours() + 1;
    // but client-side check of local time is acceptable as requested:
    const isNightTime = now.getHours() > 17 || (now.getHours() === 17 && now.getMinutes() >= 30);

    let adjustedRadiusKm = radiusKm;
    let opacity = 0.4;

    if (isNightTime && (severity === 'Orange' || severity === 'Yellow')) {
        adjustedRadiusKm *= 1.5; // Dynamically increase visual radius by 50%
        opacity = 0.7; // Increase opacity to reflect higher risk
    }

    // Convert km to meters for Leaflet circle
    const radiusMeters = adjustedRadiusKm * 1000;

    let color = '#fbc02d'; // Yellow default
    if (severity === 'Red') color = '#d32f2f';
    if (severity === 'Orange') color = '#f57c00';

    // Create Circle Marker representing danger zone
    const circle = L.circle([lat, lng], {
        color: color,
        fillColor: color,
        fillOpacity: opacity,
        radius: radiusMeters
    });

    // Build Popup content based on localization
    const lang = i18n[currentLang];
    let severityLabel = lang.yellowZone;
    if (severity === 'Red') severityLabel = lang.redZone;
    if (severity === 'Orange') severityLabel = lang.orangeZone;

    const popupContent = `
        <div class="incident-popup">
            <h3 class="severity-${severity}">${severityLabel}</h3>
            <p><strong>${lang.location}:</strong> ${incident.route_segment || incident.nearest_town_or_village || lang.unknown}, ${incident.state}</p>
            <p><strong>${lang.incidentType}:</strong> ${incident.incident_type || lang.unknown}</p>
        </div>
    `;

    circle.bindPopup(popupContent);
    markersLayer.addLayer(circle);
}

// SOS Fallback Logic
function triggerSOS() {
    const statusEl = document.getElementById('status-message');
    statusEl.innerText = "Locating... / Ana neman wuri...";

    if (!navigator.geolocation) {
        statusEl.innerText = "Geolocation not supported / Waya bata goyon bayan neman wuri";
        return;
    }

    navigator.geolocation.getCurrentPosition(
        (position) => {
            const lat = position.coords.latitude;
            const lng = position.coords.longitude;
            const message = encodeURIComponent(`SOS! I need help. My current location is: https://maps.google.com/?q=${lat},${lng}`);

            statusEl.innerText = "Opening SMS... / Ana buɗe sakon tes...";

            // Create an invisible anchor to trigger the sms link
            const a = document.createElement('a');
            a.href = `sms:?body=${message}`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);

            setTimeout(() => { statusEl.innerText = ""; }, 3000);
        },
        (error) => {
            console.error(error);
            statusEl.innerText = "Failed to get location / An gaza gano wuri";
        },
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 0 }
    );
}

document.addEventListener('DOMContentLoaded', () => {
    initMap();
    fetchAndRenderIncidents();
});
