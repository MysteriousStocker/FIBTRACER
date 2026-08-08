const https = require('https');
https.get('https://generativelanguage.googleapis.com/v1/models/gemini-2.5-flash:generateContent?key=invalid', (res) => {
  let data = '';
  res.on('data', c => data += c);
  res.on('end', () => console.log('V1:', res.statusCode, data));
});
https.get('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=invalid', (res) => {
  let data = '';
  res.on('data', c => data += c);
  res.on('end', () => console.log('V1beta:', res.statusCode, data));
});
