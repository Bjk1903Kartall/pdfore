import React from 'react';

/**
 * Head'in TEK kaynağı: dil JSON'ları.
 *
 *  - Build anında pre-render sayfanın <head> meta'sını yazar (F5'te hazır, 0 istek)
 *  - SPA navigasyonda App.tsx içindeki SEO effect'i <head>'i günceller
 *
 * Helmet asla <body>'ye render etmez: React 19'da react-helmet-async içeriği
 * ağaca inline basıyordu → title/meta iki kez geliyor, F5'te "dans ediyordu".
 */
export function HelmetProvider({ children }: { children?: React.ReactNode }) {
  return <>{children}</>;
}

export function Helmet() {
  return null;
}
