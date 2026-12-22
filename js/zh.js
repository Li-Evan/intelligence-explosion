/* The words js/deck.js puts on screen, in Chinese. */
self.WORDS = {
  glue: '',
  day: d => `${d.getUTCMonth() + 1} 月 ${d.getUTCDate()} 日`,
  mark: (q, past) => ({ 1: '1 年', 1000: '1000 年', 1e6: '100 万年', 1e9: '10 亿年' })[q] + (past ? '前' : '后'),
  page: (n, all) => `第 ${n} 页，共 ${all} 页`,
  told: (n, all, title) => `第 ${n} 页，共 ${all} 页。${title}`,
  same: '每翻一番都要三个月，很快，但是匀速。',
  slower: pc => `每翻一番，都比上一次多花 ${pc}% 的时间。循环慢慢熄火。`,
  faster: (pc, y) => `每翻一番，都比上一次少花 ${pc}% 的时间。就算永远翻下去，加起来也只要 ${y < 1 ? Math.round(y * 12) + ' 个月' : y.toFixed(1) + ' 年'}。`,
  unit: u => ['天', '小时', '分钟', '秒'][u],
  left: u => `两年还剩多少${u}`,
  next: '再进步一年要花',
  play: '播放', pause: '暂停',
};

/* Chinese may break a line anywhere. Here it breaks between phrases: a word stays whole, a one-character word stays with its neighbour,
   a number with what it counts, and no clause sends its last one or two characters to the next line alone.
   An invisible mark (U+200B) stands wherever a line may end, so the text stays in one piece and a screen reader reads whole sentences. */
if (self.Intl && Intl.Segmenter) {
  const words = new Intl.Segmenter('zh', { granularity: 'word' }), han = /^\p{Script=Han}+$/u, whole = /(整个宇宙|计算机核验|物理规律|要我们命的病|训练一次|上一次的一半|上一次|数据中心|智能爆炸|一百万千瓦电的)/;
  const back = /^(?:的是|过的|[的了着过得里上些个们人家员室机量值核])$/, count = /^[每另这那哪]?[一二两三四五六七八九十百千万亿几多]+$/;
  const shut = /^[\s，。、：；！？）」』》】〕…—.,:;!?)%-]/, open = /[\s（「『《【〔(-]$/, cjk = /[\p{Script=Han}，。、：；！？」』）》]/u; // no line starts with the first or ends with the second, and Latin words are left to the browser
  const phrases = text => {
    const out = []; let loose = false;
    for (const { segment: s } of words.segment(text)) {
      const i = out.length - 1, unit = /\d\s?$/.test(out.slice(-2).join('')), h = han.test(s), after = h && i >= 0 && /得$/.test(out[i]), join = h && i >= 0 && han.test(out[i]) && out[i].length < 9 && (loose || after || back.test(s));
      if (join) out[i] += s; else out.push(s === ' ' && (loose || /(?:\d|^AI)$/.test(out[i])) ? '\u00a0' : s);
      loose = h && (count.test(s) || s.length < 2 && !(join && (after || back.test(s))) && !unit);
    }
    for (let i = out.length; i-- > 1;) if (han.test(out[i]) && han.test(out[i - 1]) && !/^[\p{Script=Han}\s]/u.test(out[i + 1] || '') && out[i].length < (i > out.length - 3 ? 5 : 2)) out.splice(i - 1, 2, out[i - 1] + out[i]);
    return out;
  };
  const cut = t => t.split(whole).flatMap((x, i) => i % 2 ? [x] : phrases(x)).filter(Boolean).map((s, i, all) => (i && !shut.test(s) && !open.test(all[i - 1]) && cjk.test(all[i - 1].slice(-1) + s[0]) ? '\u200b' : '') + s).join('').replace(/([A-Za-z]-)(?=\d)/g, '$1\u2060').replace(/ (?=的)/g, '\u00a0'); // and GPT-6 stays in one piece, and no line starts with 的
  for (const p of document.querySelectorAll('.b p, .gates p, .rows span, .src')) {
    p.style.cssText += ';word-break:keep-all;overflow-wrap:anywhere'; const walk = document.createTreeWalker(p, NodeFilter.SHOW_TEXT); while (walk.nextNode()) walk.currentNode.data = cut(walk.currentNode.data);
  }
  const { same, slower, faster } = self.WORDS; Object.assign(self.WORDS, { same: cut(same), slower: pc => cut(slower(pc)), faster: (pc, y) => cut(faster(pc, y)) }); // the live sentence under the dial
}
