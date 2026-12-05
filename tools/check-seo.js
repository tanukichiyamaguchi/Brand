#!/usr/bin/env node
/**
 * SEO の検査。ページをローカルで開き、次を確かめる。問題が1件でもあれば終了コード1で終わる。
 *   - <title>・説明文（meta description）・h1 に、狙う検索語（蒲田・まつ毛パーマ・眉毛）が入っていること。h1 は1つだけ
 *   - canonical と og:url が公開 URL と同じこと。og:image のファイルが実在し、大きさが og:image:width / height と同じこと
 *   - 構造化データ（JSON-LD）が読めて、画面の表示と食い違っていないこと
 *       電話番号・営業時間・住所／料金（メニューの名前ごとに、画面の通常料金と同じ）／FAQ（質問と答えの文面が画面と同じ）
 *       自店の口コミの星（AggregateRating・Review）を入れていないこと（Google の星の表示の対象外で、ガイドライン違反になるため）
 *       @id の参照先がすべてあること
 *   - すべての画像に alt があること
 *   - sitemap.xml に公開 URL があり、載せた画像のファイルが実在し、lastmod が未来の日付でないこと
 *   - robots.txt のサイトマップの URL が sitemap.xml の公開 URL と同じこと
 *
 * 必要なもの: Node.js と Playwright（Chromium）。クラウド環境には導入済み。
 * 使い方    : node tools/check-seo.js
 * 外部への通信はすべて止めている（計測タグ・地図・フォントも読み込まない）。
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.xml': 'application/xml', '.txt': 'text/plain' };
/* 公開 URL（GitHub Pages。canonical・og:url・構造化データの url） */
const SITE = 'https://katestagelash.jp/Brand/';
/* 狙う検索語。title・説明文・h1 のすべてに入れる */
const KEYWORDS = ['蒲田', 'まつ毛パーマ', '眉毛'];

function serve() {
    const server = http.createServer((req, res) => {
        const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
        const file = path.join(ROOT, rel);
        /* リポジトリの外のファイルは返さない（名前がリポジトリと同じ文字で始まる隣のフォルダ、例えば「Brand-private」も外として扱う） */
        const inside = path.relative(ROOT, file);
        if (inside === '..' || inside.startsWith('..' + path.sep) || path.isAbsolute(inside) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
        res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
        fs.createReadStream(file).pipe(res);
    });
    return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}

/* 公開 URL を、このリポジトリのファイルの場所に直す（SITE の外なら null） */
const localFile = url => (url && url.startsWith(SITE)) ? path.join(ROOT, decodeURIComponent(url.slice(SITE.length)) || 'index.html') : null;
const norm = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();

/* ページの中で実行する：検査に使う値を集める */
function collect() {
    const norm = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
    const meta = sel => { const el = document.querySelector(sel); return el ? el.getAttribute('content') : null; };
    /* <small> などの補足を除いた、要素の本体の文字 */
    const ownText = el => { const c = el.cloneNode(true); c.querySelectorAll('small').forEach(s => s.remove()); return norm(c.textContent); };
    const yen = s => { const m = String(s).match(/¥\s*([\d,]+)/); return m ? Number(m[1].replace(/,/g, '')) : null; };

    /* 料金表（初めての方限定のクーポン価格は除く。通常料金だけ） */
    const prices = [];
    document.querySelectorAll('#menu .mcat:not(#first-visit) .mitem').forEach(item => {
        const h = item.querySelector('.mitem__hd h4'); const p = item.querySelector('.mitem__price');
        if (h && p) { prices.push({ name: ownText(h), price: yen(p.textContent) }); }
    });
    document.querySelectorAll('#menu .mopt li').forEach(li => {
        const s = li.querySelector('span'); const b = li.querySelector('b');
        if (s && b) { prices.push({ name: ownText(s), price: yen(b.textContent) }); }
    });

    return {
        title: document.title,
        description: meta('meta[name="description"]'),
        h1: Array.from(document.querySelectorAll('h1')).map(h => norm(h.textContent)),
        canonical: (document.querySelector('link[rel="canonical"]') || {}).href || null,
        og: {
            url: meta('meta[property="og:url"]'), image: meta('meta[property="og:image"]'),
            width: Number(meta('meta[property="og:image:width"]')), height: Number(meta('meta[property="og:image:height"]')),
            title: meta('meta[property="og:title"]'), description: meta('meta[property="og:description"]')
        },
        ld: Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map(s => s.textContent),
        faq: Array.from(document.querySelectorAll('#faq .qa')).map(qa => ({
            q: norm((qa.querySelector('.qa__q > span:nth-child(2)') || {}).textContent),
            a: norm((qa.querySelector('.qa__a p') || {}).textContent)
        })),
        prices,
        tel: Array.from(document.querySelectorAll('a[href^="tel:"]')).map(a => ({ href: a.getAttribute('href'), text: norm(a.textContent) })),
        info: norm((document.querySelector('#access .info') || {}).textContent),
        noAlt: Array.from(document.querySelectorAll('img')).filter(i => !norm(i.getAttribute('alt'))).map(i => i.getAttribute('src'))
    };
}

/* JSON-LD の中から、条件に合う物をすべて探す（入れ子もたどる） */
function findAll(node, test, out = []) {
    if (Array.isArray(node)) { node.forEach(n => findAll(n, test, out)); return out; }
    if (node && typeof node === 'object') {
        if (test(node)) { out.push(node); }
        Object.values(node).forEach(v => findAll(v, test, out));
    }
    return out;
}
const typeIs = t => n => [].concat(n['@type'] || []).includes(t);

(async () => {
    const server = await serve();
    const base = 'http://127.0.0.1:' + server.address().port + '/';
    const browser = await chromium.launch();
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.route(u => !u.href.startsWith(base), r => r.abort());
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
    await page.goto(base + 'index.html', { waitUntil: 'load' });
    const d = await page.evaluate(collect);
    const problems = [];
    const ng = msg => problems.push(msg);

    /* 1. title・説明文・h1 */
    console.log('title（' + [...d.title].length + '文字）: ' + d.title);
    console.log('説明文（' + [...(d.description || '')].length + '文字）: ' + d.description);
    console.log('h1: ' + d.h1.join(' / '));
    if (d.h1.length !== 1) { ng('h1 が ' + d.h1.length + ' 個ある（1つにする）'); }
    for (const [label, text] of [['title', d.title], ['説明文', d.description], ['h1', d.h1[0]]]) {
        const lack = KEYWORDS.filter(k => !String(text || '').includes(k));
        if (lack.length) { ng(label + ' に検索語がない: ' + lack.join('・')); }
    }
    const descLen = [...(d.description || '')].length;
    if (descLen < 50 || descLen > 160) { ng('説明文の長さが ' + descLen + ' 文字（50〜160文字にする）'); }

    /* 2. canonical・OGP */
    if (d.canonical !== SITE) { ng('canonical が違う: ' + d.canonical); }
    if (d.og.url !== SITE) { ng('og:url が違う: ' + d.og.url); }
    if (!d.og.title || !d.og.description) { ng('og:title か og:description がない'); }
    const ogFile = localFile(d.og.image);
    if (!ogFile || !fs.existsSync(ogFile)) {
        ng('og:image のファイルがない: ' + d.og.image);
    } else {
        const size = await page.evaluate(src => new Promise(res => { const i = new Image(); i.onload = () => res([i.naturalWidth, i.naturalHeight]); i.onerror = () => res(null); i.src = src; }), base + path.relative(ROOT, ogFile));
        if (!size || size[0] !== d.og.width || size[1] !== d.og.height) { ng('og:image の大きさが違う: 実際 ' + (size || ['?']).join('×') + ' / 指定 ' + d.og.width + '×' + d.og.height); }
    }

    /* 3. 構造化データ */
    let graph = [];
    d.ld.forEach((text, i) => {
        try { const j = JSON.parse(text); graph = graph.concat(j['@graph'] || [j]); } catch (e) { ng('JSON-LD ' + (i + 1) + ' が読めない: ' + e.message); }
    });
    const salon = graph.find(typeIs('BeautySalon'));
    if (!salon) {
        ng('構造化データに BeautySalon がない');
    } else {
        if (salon.url !== SITE) { ng('BeautySalon の url が公開 URL と違う: ' + salon.url); }
        ['name', 'address', 'telephone', 'openingHoursSpecification', 'image'].forEach(k => { if (!salon[k]) { ng('BeautySalon に ' + k + ' がない'); } });
        /* 電話番号：+81-3-xxxx → 03-xxxx にして、画面の tel リンクと同じか */
        const local = String(salon.telephone || '').replace(/^\+81-?/, '0');
        if (!d.tel.some(t => t.text === local && t.href.replace(/^tel:/, '') === local)) { ng('電話番号が画面と違う: 構造化データ ' + salon.telephone + ' / 画面 ' + (d.tel.map(t => t.text).join(', ') || 'なし')); }
        /* 営業時間：08:30 → 8:30 にして、サロン情報の表示と同じか */
        [].concat(salon.openingHoursSpecification || []).forEach(h => {
            const shown = String(h.opens).replace(/^0/, '') + ' - ' + String(h.closes).replace(/^0/, '');
            if (!d.info.includes(shown)) { ng('営業時間が画面と違う: ' + shown); }
        });
        /* 住所：郵便番号・番地・建物名がサロン情報に出ているか */
        const a = salon.address || {};
        [a.postalCode].concat(String(a.streetAddress || '').split(/\s+/)).filter(Boolean).forEach(part => { if (!d.info.includes(part)) { ng('住所が画面と違う: ' + part); } });
        /* 料金：構造化データのメニューが、同じ名前の通常料金と同じか */
        findAll(salon.hasOfferCatalog || {}, typeIs('Offer')).forEach(o => {
            const name = norm(o.itemOffered && o.itemOffered.name);
            const shown = d.prices.filter(p => p.name === name);
            if (shown.length !== 1) { ng('料金表に「' + name + '」が ' + shown.length + ' 件（1件のはず）'); return; }
            if (shown[0].price !== Number(o.price)) { ng('料金が画面と違う: ' + name + ' 構造化データ ¥' + o.price + ' / 画面 ¥' + shown[0].price); }
        });
    }
    /* 自店の口コミの星を入れていないこと */
    const stars = findAll(graph, n => typeIs('AggregateRating')(n) || typeIs('Review')(n) || 'aggregateRating' in n || 'review' in n);
    if (stars.length) { ng('自店の口コミの星（AggregateRating / Review）が入っている'); }
    /* FAQ：質問と答えが画面と同じ文面・同じ数か */
    const faqPage = graph.find(typeIs('FAQPage'));
    if (!faqPage) {
        ng('構造化データに FAQPage がない');
    } else {
        const ld = [].concat(faqPage.mainEntity || []).map(q => ({ q: norm(q.name), a: norm(q.acceptedAnswer && q.acceptedAnswer.text) }));
        if (ld.length !== d.faq.length) { ng('FAQ の数が違う: 構造化データ ' + ld.length + ' / 画面 ' + d.faq.length); }
        ld.forEach((x, i) => {
            const y = d.faq[i] || {};
            if (x.q !== y.q) { ng('FAQ ' + (i + 1) + ' の質問が画面と違う: 「' + x.q + '」/「' + y.q + '」'); }
            if (x.a !== y.a) { ng('FAQ ' + (i + 1) + ' の答えが画面と違う: 「' + x.q + '」'); }
        });
    }
    /* @id の参照先がすべてあること */
    const ids = new Set(graph.map(n => n['@id']).filter(Boolean));
    findAll(graph, n => Object.keys(n).length === 1 && typeof n['@id'] === 'string').forEach(ref => { if (!ids.has(ref['@id'])) { ng('@id の参照先がない: ' + ref['@id']); } });

    /* 4. 画像の alt */
    if (d.noAlt.length) { ng('alt がない画像: ' + d.noAlt.join(', ')); }

    /* 5. sitemap.xml・robots.txt */
    const sitemap = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
    const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].trim());
    if (!locs.includes(SITE)) { ng('sitemap.xml に公開 URL（' + SITE + '）がない'); }
    locs.forEach(u => { const f = localFile(u); if (!f || !fs.existsSync(f)) { ng('sitemap.xml の URL のファイルがない: ' + u); } });
    [...sitemap.matchAll(/<image:loc>([^<]+)<\/image:loc>/g)].map(m => m[1].trim()).forEach(u => { const f = localFile(u); if (!f || !fs.existsSync(f)) { ng('sitemap.xml の画像のファイルがない: ' + u); } });
    const today = new Date().toISOString().slice(0, 10);
    [...sitemap.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map(m => m[1].trim()).forEach(v => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) { ng('sitemap.xml の lastmod の書き方が違う: ' + v); } else if (v > today) { ng('sitemap.xml の lastmod が未来の日付: ' + v); }
    });
    const robots = fs.readFileSync(path.join(ROOT, 'robots.txt'), 'utf8');
    const sm = (robots.match(/^Sitemap:\s*(\S+)/mi) || [])[1];
    if (sm !== SITE + 'sitemap.xml') { ng('robots.txt のサイトマップの URL が違う: ' + sm); }

    if (errors.length) { ng('JavaScript のエラー: ' + errors.join(' | ')); }

    await browser.close();
    server.close();
    console.log('構造化データ: ' + graph.map(n => [].concat(n['@type']).join('+')).join(', ') + '／料金 ' + findAll(salon || {}, typeIs('Offer')).length + ' 件／FAQ ' + d.faq.length + ' 問');
    problems.forEach(p => console.log('  NG: ' + p));
    console.log(problems.length === 0 ? 'ALL CLEAR' : 'ISSUES: ' + problems.length);
    process.exit(problems.length === 0 ? 0 : 1);
})().catch(err => { console.error('FAILED', err); process.exit(1); });
