const http = require('http');
const fs = require('fs');
const path = require('path');

const server = http.createServer((req, res) => {
  let filePath = path.join(__dirname, 'public', req.url === '/' ? 'index.html' : req.url);

  if (req.url === '/api/report') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify([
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
    ]));
    return;
  }

  const extname = path.extname(filePath);
  let contentType = 'text/html';
  switch (extname) {
      case '.js': contentType = 'text/javascript'; break;
      case '.css': contentType = 'text/css'; break;
      case '.json': contentType = 'application/json'; break;
      case '.png': contentType = 'image/png'; break;
  }

  fs.readFile(filePath, (error, content) => {
      if (error) {
          if(error.code == 'ENOENT') {
              res.writeHead(404);
              res.end('File not found');
          }
          else {
              res.writeHead(500);
              res.end('Server Error: '+error.code);
          }
      }
      else {
          res.writeHead(200, { 'Content-Type': contentType });
          res.end(content, 'utf-8');
      }
  });
});

server.listen(3000, () => {
    console.log('Server running at http://localhost:3000/');
});