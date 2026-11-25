const fs = require('fs');
const s = fs.readFileSync('node_modules/pdfjs-dist/build/pdf.mjs', 'utf8');
// Find composite CanvasFactory class (with selection logic)
let i = s.indexOf('class CanvasFactory');
while (i > 0) {
  const chunk = s.slice(i, i + 900).replace(/\n/g, ' ');
  if (chunk.includes('_createCanvas') || chunk.includes('Offscreen')) {
    console.log('=== class CanvasFactory @' + i + ' ===');
    console.log(chunk);
    console.log();
  }
  i = s.indexOf('class CanvasFactory', i + 1);
}
let k = s.indexOf('class OffscreenCanvasFactory');
console.log('=== class OffscreenCanvasFactory @' + k + ' ===');
console.log(s.slice(k, k + 700).replace(/\n/g, ' '));
