const fs = require('fs');
const path = require('path');

const enPath = path.join(__dirname, 'src/locales/en/translation.json');
const trPath = path.join(__dirname, 'src/locales/tr/translation.json');

const enData = JSON.parse(fs.readFileSync(enPath, 'utf8'));
const trData = JSON.parse(fs.readFileSync(trPath, 'utf8'));

console.log("Tools available in EN:", Object.keys(enData.tools));
console.log("Tools available in TR:", Object.keys(trData.tools));
