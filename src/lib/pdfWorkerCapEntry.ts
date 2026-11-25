// pdf.js NESTED WORKER BOOTSTRAP — ES MODULE formatında (pdf.js 5.x iç
// worker'ını HER ZAMAN `new Worker(src, {type:"module"})` ile açar; module
// worker'larda importScripts() THROWS → eski klasik bootstrap pdf.js'i hiç
// yükleyemiyor, tüm dosyalar numPages:0 dönüyordu = boş ekran/çok yavaş).
//
// SIRA (ESM spec, source-order):
//   1. ./offscreenCapInstall → 2048px "dev görsel kapağı" kurulur
//   2. /pdf.worker.min.mjs   → pdf.js worker gövdesi evaluate edilir
// Sonra mesajlar dispatch edilir → decode sırasında açılan tuvale KAPALI düşer.
import './offscreenCapInstall';
// @ts-ignore — mutlak origin yolu, yalnızca worker module ortamında resolve olur
import '/pdf.worker.min.mjs';
