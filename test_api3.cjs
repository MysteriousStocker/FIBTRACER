const https = require('https');
const payload = JSON.stringify({
  contents: [{
    parts: [
      { inline_data: { mime_type: "image/jpeg", data: "abcd" } },
      { text: "hello" }
    ]
  }]
});

const req = https.request({
  hostname: 'generativelanguage.googleapis.com',
  port: 443,
  path: '/v1/models/gemini-2.5-flash:generateContent?key=invalid',
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'Content-Length': payload.length }
}, (res) => {
  let data = '';
  res.on('data', c => data += c);
  res.on('end', () => console.log('Response:', res.statusCode, data));
});
req.write(payload);
req.end();
