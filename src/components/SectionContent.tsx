import React from 'react';

// Bölüm metinleri JSON'da iki biçimde gelir:
//  1) Düz paragraf
//  2) "\n* madde" listesi + "[metin](https://...)" bağlantıları
// React düz metni olduğu için bağlantı/madde işaretleri HAM görünürdü;
// bu renderer ikisini de doğru HTML'e çevirir. Privacy ve Terms birlikte kullanır.
export function renderSectionContent(content: string) {
  if (!content) return null;
  const lines = content.split('\n');
  const blocks: Array<{ type: 'p' | 'ul'; items: string[] }> = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const bullet = trimmed.startsWith('* ') ? trimmed.slice(2) : trimmed.startsWith('- ') ? trimmed.slice(2) : null;
    if (bullet !== null) {
      if (blocks.length && blocks[blocks.length - 1].type === 'ul') {
        blocks[blocks.length - 1].items.push(bullet);
      } else {
        blocks.push({ type: 'ul', items: [bullet] });
      }
    } else {
      if (blocks.length && blocks[blocks.length - 1].type === 'p') {
        blocks[blocks.length - 1].items.push(trimmed);
      } else {
        blocks.push({ type: 'p', items: [trimmed] });
      }
    }
  }

  // [metin](url) ve çıplak https:// URL'lerini tıklanabilir yap
  const linkify = (text: string, keyPrefix: string) => {
    const nodes: React.ReactNode[] = [];
    const pattern = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)|(https?:\/\/[^\s)<]+)/g;
    let last = 0;
    let m: RegExpExecArray | null;
    let i = 0;
    while ((m = pattern.exec(text)) !== null) {
      if (m.index > last) nodes.push(text.slice(last, m.index));
      if (m[1] && m[2]) {
        nodes.push(
          <a key={`${keyPrefix}-${i}`} href={m[2]} target="_blank" rel="noopener noreferrer nofollow" className="text-blue-600 hover:text-blue-500 underline underline-offset-2">
            {m[1]}
          </a>
        );
      } else if (m[3]) {
        const href = m[3].replace(/[.,;:]+$/, '');
        nodes.push(
          <a key={`${keyPrefix}-${i}`} href={href} target="_blank" rel="noopener noreferrer nofollow" className="text-blue-600 hover:text-blue-500 underline underline-offset-2 break-all">
            {href}
          </a>
        );
      }
      last = m.index + m[0].length;
      i++;
    }
    if (last < text.length) nodes.push(text.slice(last));
    return nodes;
  };

  return blocks.map((block, bi) =>
    block.type === 'ul' ? (
      <ul key={bi} className="list-disc pl-6 mb-6 space-y-2 text-slate-600 leading-relaxed text-lg">
        {block.items.map((item, ii) => (
          <li key={ii}>{linkify(item, `${bi}-${ii}`)}</li>
        ))}
      </ul>
    ) : (
      <p key={bi} className="text-slate-600 leading-relaxed text-lg mb-6">
        {linkify(block.items.join(' '), `${bi}-p`)}
      </p>
    )
  );
}
