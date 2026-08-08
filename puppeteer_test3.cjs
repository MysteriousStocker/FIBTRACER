const puppeteer = require('puppeteer');
(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox', '--disable-setuid-sandbox'] });
  const page = await browser.newPage();
  const errors = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push('Console error: ' + msg.text()); });
  page.on('pageerror', error => errors.push('Page error: ' + error.message));
  page.on('response', response => {
    if (!response.ok() && !response.url().includes('favicon')) {
      errors.push('Response not ok: ' + response.url() + ' - ' + response.status());
    }
  });
  await page.goto('http://localhost:3000', { waitUntil: 'networkidle0' });
  
  // mock image upload
  await page.evaluate(() => {
    app.origB64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
    app.sendMt = "image/jpeg";
    analyzeChart();
  });
  
  await new Promise(r => setTimeout(r, 6000));
  
  console.log('Errors:', errors);
  
  // log inner html of err-msg
  const errHtml = await page.evaluate(() => document.getElementById('err-msg').innerHTML);
  const errStyle = await page.evaluate(() => document.getElementById('err-msg').style.display);
  console.log('errHtml:', errHtml, 'errStyle:', errStyle);
  
  await browser.close();
})();
