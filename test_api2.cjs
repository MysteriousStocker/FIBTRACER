const https = require('https');
const payload = JSON.stringify({ contents: [{ parts: [{ text: "hi" }] }] });

function testPost(path) {
  const req = https.request({
    hostname: 'generativelanguage.googleapis.com',
    port: 443,
    path: path + '?key=invalid',
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Content-Length': payload.length }
  }, (res) => {
    let data = '';
    res.on('data', c => data += c);
    res.on('end', () => console.log(path, res.statusCode, data));
  });
  req.write(payload);
  req.end();
}

testPost('/v1/models/gemini-2.5-flash:generateContent');
testPost('/v1beta/models/gemini-2.5-flash:generateContent');
testPost('/v1beta/models/gemini-2.5-flash-8b:generateContent');
testPost('/v1/models/gemini-1.5-flash:generateContent');
