// Kapak ÖNCE kurulsun diye ayrı side-effect modülü: ESM'de import'lar module
// body'den ÖNCE source-order ile evaluate edilir. Bu dosya evaluate edildiği an
// OffscreenCap aktif olur, SONRA satırdaki import pdf.js worker'ını evaluate
// eder — decode için açılan her tuval kapalı olur.
import './polyfills';
import { installOffscreenCap } from './OffscreenCap';

installOffscreenCap();

