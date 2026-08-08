const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

(async () => {
    try {
        const browser = await puppeteer.launch({ args: ['--no-sandbox', '--disable-setuid-sandbox'] });
        const page = await browser.newPage();
        
        const htmlPath = path.resolve(__dirname, 'public', 'documentation.html');
        const htmlContent = fs.readFileSync(htmlPath, 'utf8');
        
        await page.setContent(htmlContent);
        
        await page.pdf({
            path: path.resolve(__dirname, 'public', 'documentation.pdf'),
            format: 'A4',
            margin: {
                top: '20px',
                right: '20px',
                bottom: '20px',
                left: '20px'
            },
            printBackground: true
        });
        
        console.log('PDF generated successfully');
        await browser.close();
    } catch (error) {
        console.error('Error generating PDF:', error);
    }
})();
