const express = require('express');
const app = express();
app.get('/test', (req, res) => res.status(404).send('Nothing here'));
app.listen(3001, () => console.log('Listening'));
