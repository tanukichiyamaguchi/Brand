#!/usr/bin/env node
/* このサイトの書体のファイル（assets/fonts/）に、その書体で表示する字がすべて入っているかを確かめる。
     ・見出しの明朝体（Shippori Mincho B1 の 600・800）
     ・英字と数字の書体（Bodoni Moda の立体・斜体。英数字と記号・¥・×・∞ だけを入れている）
   入っていない字は、その字だけ端末の別の書体で表示され、見出しの中で1字だけ浮いて見える。
   外のサイト（Google Fonts など）から書体を読み込んでいないことも確かめる（ページを軽くするため。2026年12月のオーナーの指示）。

   確かめ方（Chromium の機能で、実際に表示に使われた書体を調べる）:
   1. スマホ（390×844）とパソコン（1366×800）の幅でページを開き、その書体が指定の先頭にある要素の字を、太さ・立体と斜体ごとに集める。
      パソコンの幅だけで見える部分（左の欄など）があるため、2つの幅で集める。
      閉じているよくあるご質問・離脱バナー・シート・CSS の content など、表示されていない部分の字も集める
   2. 集めた字を1字ずつ、その書体だけを指定して表示し、表示に使われた書体が assets/fonts/ のファイルだけかを確かめる
   見つかった時は、文言を直すか、tools/build-fonts.sh でフォントを作り直す（IMAGE_GUIDE.md の「書体」）。

   使い方: リポジトリのルートで  node tools/check-fonts.js
           node tools/check-fonts.js --list <フォルダ>  … 明朝体で表示している字を 600.txt・800.txt に書き出すだけ（tools/build-fonts.sh が使う）
   必要なもの: Node.js と Playwright（Chromium）。ほかの tools/check-*.js と同じ */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const LIST_DIR = process.argv[2] === '--list' ? path.resolve(process.argv[3] || '.') : null;
/* 確かめる書体。weight は、調べる時に使う太さ */
const FACES = [
    { key: '600', family: 'Shippori Mincho B1', weight: 600, style: 'normal', label: '明朝体 600' },
    { key: '800', family: 'Shippori Mincho B1', weight: 800, style: 'normal', label: '明朝体 800' },
    { key: 'en', family: 'Bodoni Moda', weight: 700, style: 'normal', label: '英字と数字（立体）' },
    { key: 'en-i', family: 'Bodoni Moda', weight: 700, style: 'italic', label: '英字と数字（斜体）' }
];
const VIEWPORTS = [[390, 844], [1366, 800]];
/* ページの外から読み込んではいけない書体の配信元 */
const OUTSIDE_FONTS = /(^|\.)(fonts\.googleapis\.com|fonts\.gstatic\.com|use\.typekit\.net|fonts\.bunny\.net)$/;
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.mp4': 'video/mp4' };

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

/* ページの中で、2つの書体で表示する字を集める */
function collect() {
    const sets = { 600: [], 800: [], en: [], 'en-i': [] };
    const seen = {};
    for (const k in sets) { seen[k] = new Set(); }
    const first = cs => cs.fontFamily.split(',')[0].replace(/["']/g, '').trim();
    const add = (cs, text) => {
        const family = first(cs);
        let key = null;
        /* 明朝体の @font-face は 600 と 800 だけ。600 以下の指定は 600、それより太い指定は 800 で表示される */
        if (family === 'Shippori Mincho B1') { key = parseInt(cs.fontWeight, 10) <= 600 ? '600' : '800'; }
        if (family === 'Bodoni Moda') { key = cs.fontStyle === 'normal' ? 'en' : 'en-i'; }
        if (!key) { return; }
        for (const ch of text) {
            /* 英字と数字の書体の中の、日本語と★は、もともと入っていない（指定の後ろの書体で表示する） */
            if (key.startsWith('en') && !/[\u0021-\u007e¥×∞]/.test(ch)) { continue; }
            if (!/\s/.test(ch) && !seen[key].has(ch)) { seen[key].add(ch); sets[key].push(ch); }
        }
    };
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const el = n.parentElement;
        if (!el || el.closest('script, style, noscript, template')) { continue; }
        add(getComputedStyle(el), n.textContent);
    }
    /* CSS の content で表示する字（::before・::after） */
    for (const el of document.body.querySelectorAll('*')) {
        for (const pseudo of ['::before', '::after']) {
            const cs = getComputedStyle(el, pseudo);
            const m = /^"((?:[^"\\]|\\.)*)"/.exec(cs.content);
            if (m) { add(cs, m[1]); }
        }
    }
    return sets;
}

(async () => {
    const server = await serve();
    const base = 'http://127.0.0.1:' + server.address().port + '/';
    const browser = await chromium.launch();
    let failed = false;
    const ng = text => { failed = true; console.log('NG: ' + text); };
    try {
        const used = {};
        FACES.forEach(f => { used[f.key] = new Set(); });
        const errors = [];
        const outside = new Set();
        let probePage = null;
        let probeCtx = null;
        for (const [width, height] of VIEWPORTS) {
            const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
            /* 外部への通信はしない（書体はリポジトリの中のファイルだけを使う）。書体の配信元へ行こうとしたら、控えておく */
            await ctx.route(u => !u.href.startsWith(base), r => {
                const host = new URL(r.request().url()).hostname;
                if (OUTSIDE_FONTS.test(host) || r.request().resourceType() === 'font') { outside.add(host); }
                return r.abort();
            });
            const page = await ctx.newPage();
            page.on('pageerror', e => errors.push(width + 'px: ' + String(e).slice(0, 160)));
            await page.goto(base + 'index.html', { waitUntil: 'load' });
            const sets = await page.evaluate(collect);
            for (const f of FACES) { sets[f.key].forEach(ch => used[f.key].add(ch)); }
            if (!LIST_DIR) { console.log(width + '×' + height + ': ' + FACES.map(f => f.label + '=' + sets[f.key].length + '字').join(' ')); }
            if (probePage) { await ctx.close(); } else { probePage = page; probeCtx = ctx; }
        }

        if (LIST_DIR) {
            for (const key of ['600', '800']) {
                if (!used[key].size) { throw new Error('明朝体 ' + key + ' で表示する字が見つからない'); }
                fs.writeFileSync(path.join(LIST_DIR, key + '.txt'), [...used[key]].sort().join(''));
                console.log('明朝体 ' + key + ' で表示する字: ' + used[key].size + '字');
            }
            return;
        }

        /* 1字ずつ、その書体だけで表示し、表示に使われた書体を調べる */
        const page = probePage;
        await page.evaluate(async faces => {
            for (const f of faces) { await document.fonts.load(f.style + ' ' + f.weight + ' 20px "' + f.family + '"', 'A1あ'); }
            await document.fonts.ready;
        }, FACES);
        const list = await page.evaluate(faces => {
            const box = document.createElement('div');
            box.id = 'fontProbe';
            box.style.cssText = 'position:absolute;left:0;top:0;z-index:2147483647;background:#fff;font-size:20px;line-height:1;';
            const items = [];
            for (const f of faces) {
                for (const ch of f.chars) {
                    const s = document.createElement('span');
                    s.style.cssText = 'font-family:"' + f.family + '";font-weight:' + f.weight + ';font-style:' + f.style + ';';
                    s.textContent = ch;
                    box.appendChild(s);
                    items.push({ key: f.key, ch });
                }
            }
            document.body.appendChild(box);
            return items;
        }, FACES.map(f => Object.assign({ chars: [...used[f.key]].sort() }, f)));
        await page.evaluate(() => document.fonts.ready);

        const cdp = await probeCtx.newCDPSession(page);
        await cdp.send('DOM.enable');
        await cdp.send('CSS.enable');
        const { root } = await cdp.send('DOM.getDocument', { depth: 0 });
        const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: '#fontProbe > span' });
        if (nodeIds.length !== list.length) { throw new Error('調べる字の数が合わない（' + nodeIds.length + ' / ' + list.length + '）'); }
        /* Chromium は、フォントファイルの中の名前（「Shippori Mincho B1 SemiBold」「Bodoni Moda 11pt」など）を返す。
           端末の書体で表示された字は、端末の書体の名前（isCustomFont が false）になる */
        const face = Object.fromEntries(FACES.map(f => [f.key, f]));
        const missing = {};
        FACES.forEach(f => { missing[f.key] = []; });
        for (let i = 0; i < nodeIds.length; i++) {
            const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId: nodeIds[i] });
            const item = list[i];
            const others = fonts.filter(f => !(f.isCustomFont && f.familyName.startsWith(face[item.key].family)) && f.glyphCount > 0);
            if (!fonts.length || others.length) { missing[item.key].push(item.ch + '（' + others.map(f => f.familyName).join('・') + '）'); }
        }
        await probeCtx.close();

        for (const f of FACES) {
            console.log(f.label + ': 表示する字 ' + used[f.key].size + ' 字（うち、assets/fonts/ のファイルに入っていない字 ' + missing[f.key].length + ' 字' + (missing[f.key].length ? '：' + missing[f.key].join(' ') : '') + '）');
            if (missing[f.key].length) { failed = true; }
            if (!used[f.key].size) { ng(f.label + 'で表示する字が見つからない（書体の指定が変わった可能性）'); }
        }
        if (outside.size) { ng('外のサイトから書体を読み込もうとしている: ' + [...outside].join('・')); }
        if (errors.length) { ng('JSエラー ' + errors.join(' | ')); }
        console.log(failed ? 'NG: 入っていない字は、端末の別の書体で表示される。文言を直すか、bash tools/build-fonts.sh でフォントを作り直す' : 'ALL CLEAR');
    } finally {
        await browser.close();
        server.close();
    }
    process.exit(failed ? 1 : 0);
})().catch(err => { console.error('FAILED', err); process.exit(2); });
