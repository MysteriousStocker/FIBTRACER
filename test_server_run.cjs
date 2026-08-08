const { exec } = require('child_process');
const http = require('http');

console.log('Starting server...');
const server = exec('NODE_ENV=production node dist/server.cjs');

server.stdout.on('data', data => {
  console.log('Server stdout:', data);
  if (data.includes('Server running')) {
    setTimeout(() => {
      http.get('http://localhost:3000', (res) => {
        let body = '';
        res.on('data', chunk => body += chunk);
        res.on('end', () => {
          console.log('Response:', res.statusCode, body.substring(0, 100));
          server.kill();
        });
      }).on('error', err => {
        console.log('Request error:', err);
        server.kill();
      });
    }, 1000); // give it a sec
  }
});

server.stderr.on('data', data => console.log('Server stderr:', data));
