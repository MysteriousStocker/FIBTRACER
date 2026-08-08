const https = require('https');

https.get('https://ais-pre-47eqqhfk36ojskxuamh6mr-530797978751.asia-southeast1.run.app', (res) => {
  console.log('Status Code:', res.statusCode);
  let data = '';
  res.on('data', chunk => data += chunk);
  res.on('end', () => console.log('Response:', data));
}).on('error', err => console.log('Error:', err.message));
