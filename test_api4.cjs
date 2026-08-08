const https = require('https');
const payload = JSON.stringify({
  contents: [{
    parts: [
      { inlineData: { mimeType: "image/jpeg", data: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=" } },
      { text: "what is this?" }
    ]
  }]
});

const req = https.request({
  hostname: 'generativelanguage.googleapis.com',
  port: 443,
  path: '/v1beta/models/gemini-2.5-flash:generateContent?key=AIzaSyBMVulGyyf6qp61rtcDVn2bHlUSa3W1DSo',
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'Content-Length': payload.length }
}, (res) => {
  let data = '';
  res.on('data', c => data += c);
  res.on('end', () => console.log('Response:', res.statusCode, data));
});
req.write(payload);
req.end();
