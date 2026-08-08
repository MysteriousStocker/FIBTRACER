const fs = require('fs');
const content = fs.readFileSync('index.html', 'utf8');
const scriptStart = content.indexOf('<script>');
const scriptEnd = content.lastIndexOf('</script>');
const script = content.substring(scriptStart + 8, scriptEnd);
try {
  require('vm').runInThisContext(script);
} catch(e) {
  if (e.name === 'ReferenceError' && e.message.includes('document')) {
    console.log('Parsed successfully (expected document error)');
  } else {
    console.log(e.name + ': ' + e.message);
    console.log(e.stack);
  }
}
