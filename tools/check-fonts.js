#!/usr/bin/env node
/* 見出しの明朝体（Shippori Mincho B1）の軽量版フォントに、ページで明朝体で表示する字がすべて入っているかを確かめる。
   入っていない字は、その字だけ端末の別の書体（ゴシック体など）で表示され、見出しの中で1字だけ浮いて見える。

   確かめ方（Chromium の機能で、実際に表示に使われた書体を調べる）:
   1. スマホ（390×844）とパソコン（1366×800）の幅でページを開き、文字の書体が「Shippori Mincho B1」から始まる要素の字を、
      ウェイト（600・800 の2種類）ごとに集める。パソコンの幅だけで明朝体になる部分（左の欄など）があるため、2つの幅で集める。
      閉じているよくあるご質問・離脱バナー・CSS の content など、表示されていない部分の字も集める
   2. 集めた字を1字ずつ、その書体とウェイトだけを指定して表示し、表示に使われた書体が軽量版のフォントだけかを確かめる
   見つかった時は、文言を直すか、tools/build-fonts.sh でフォントを作り直す（IMAGE_GUIDE.md の「見出しの書体」）。

   使い方: リポジトリのルートで  node tools/check-fonts.js
   必要なもの: Node.js と Playwright（Chromium）。ほかの tools/check-*.js と同じ */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const FAMILY = 'Shippori Mincho B1';
const VIEWPORTS = [[390, 844], [1366, 800]];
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

/* ページの中で、明朝体で表示する字をウェイトごとに集める */
function collect(family) {
    const sets = { 600: [], 800: [] };
    const seen = { 600: new Set(), 800: new Set() };
    const isMincho = cs => cs.fontFamily.replace(/["']/g, '').trim().startsWith(family);
    /* @font-face は 600 と 800 だけ。600 以下の指定は 600、それより太い指定は 800 で表示される */
    const face = cs => (parseInt(cs.fontWeight, 10) <= 600 ? 600 : 800);
    const add = (cs, text) => {
        for (const ch of text) {
            const w = face(cs);
            if (!/\s/.test(ch) && !seen[w].has(ch)) { seen[w].add(ch); sets[w].push(ch); }
        }
    };
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const el = n.parentElement;
        if (!el || el.closest('script, style, noscript, template')) { continue; }
        const cs = getComputedStyle(el);
        if (isMincho(cs)) { add(cs, n.textContent); }
    }
    /* CSS の content で表示する字（::before・::after） */
    for (const el of document.body.querySelectorAll('*')) {
        for (const pseudo of ['::before', '::after']) {
            const cs = getComputedStyle(el, pseudo);
            const m = /^"((?:[^"\\]|\\.)*)"/.exec(cs.content);
            if (m && isMincho(cs)) { add(cs, m[1]); }
        }
    }
    return sets;
}

(async () => {
    const server = await serve();
    const base = 'http://127.0.0.1:' + server.address().port + '/';
    const browser = await chromium.launch();
    let failed = false;
    try {
        const used = { 600: new Set(), 800: new Set() };
        const errors = [];
        let probePage = null;
        let probeCtx = null;
        for (const [width, height] of VIEWPORTS) {
            const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
            /* 外部への通信はしない（明朝体はリポジトリの中のファイルだけを使う） */
            await ctx.route(u => !u.href.startsWith(base), r => r.abort());
            const page = await ctx.newPage();
            page.on('pageerror', e => errors.push(width + 'px: ' + String(e).slice(0, 160)));
            await page.goto(base + 'index.html', { waitUntil: 'load' });
            const sets = await page.evaluate(collect, FAMILY);
            for (const w of [600, 800]) { sets[w].forEach(ch => used[w].add(ch)); }
            console.log(width + '×' + height + ': 明朝体で表示する字 600=' + sets[600].length + '字 800=' + sets[800].length + '字');
            if (probePage) { await ctx.close(); } else { probePage = page; probeCtx = ctx; }
        }

        /* 1字ずつ、その書体とウェイトだけで表示し、表示に使われた書体を調べる */
        const page = probePage;
        await page.evaluate(async (family) => {
            await document.fonts.load('600 20px "' + family + '"');
            await document.fonts.load('800 20px "' + family + '"');
            await document.fonts.ready;
        }, FAMILY);
        const list = await page.evaluate(({ family, used }) => {
            const box = document.createElement('div');
            box.id = 'fontProbe';
            box.style.cssText = 'position:absolute;left:0;top:0;z-index:2147483647;background:#fff;font-size:20px;line-height:1;font-style:normal;';
            const items = [];
            for (const w of [600, 800]) {
                for (const ch of used[w]) {
                    const s = document.createElement('span');
                    s.style.cssText = 'font-family:"' + family + '";font-weight:' + w + ';';
                    s.textContent = ch;
                    box.appendChild(s);
                    items.push({ w, ch });
                }
            }
            document.body.appendChild(box);
            return items;
        }, { family: FAMILY, used: { 600: [...used[600]].sort(), 800: [...used[800]].sort() } });
        await page.evaluate(() => document.fonts.ready);

        const cdp = await probeCtx.newCDPSession(page);
        await cdp.send('DOM.enable');
        await cdp.send('CSS.enable');
        const { root } = await cdp.send('DOM.getDocument', { depth: 0 });
        const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: '#fontProbe > span' });
        if (nodeIds.length !== list.length) { throw new Error('調べる字の数が合わない（' + nodeIds.length + ' / ' + list.length + '）'); }
        /* Chromium は、フォントファイルの中の名前（「Shippori Mincho B1 SemiBold」「Shippori Mincho B1 ExtraBold」）を返す。
           端末の書体で表示された字は、端末の書体の名前（isCustomFont が false）になる */
        const isSubset = f => f.isCustomFont && f.familyName.startsWith(FAMILY);
        const missing = { 600: [], 800: [] };
        for (let i = 0; i < nodeIds.length; i++) {
            const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId: nodeIds[i] });
            const others = fonts.filter(f => !isSubset(f) && f.glyphCount > 0);
            if (!fonts.length || others.length) { missing[list[i].w].push(list[i].ch + '（' + others.map(f => f.familyName).join('・') + '）'); }
        }
        await probeCtx.close();

        for (const w of [600, 800]) {
            console.log('ウェイト ' + w + ': 明朝体で表示する字 ' + used[w].size + ' 字（うち、軽量版のフォントに入っていない字 ' + missing[w].length + ' 字' + (missing[w].length ? '：' + missing[w].join(' ') : '') + '）');
            if (missing[w].length) { failed = true; }
        }
        if (!used[600].size || !used[800].size) { console.log('NG: 明朝体で表示する字が見つからない（書体の指定が変わった可能性）'); failed = true; }
        if (errors.length) { console.log('NG: JSエラー ' + errors.join(' | ')); failed = true; }
        console.log(failed ? 'NG: 入っていない字は、端末の別の書体で表示される。文言を直すか、bash tools/build-fonts.sh でフォントを作り直す' : 'ALL CLEAR');
    } finally {
        await browser.close();
        server.close();
    }
    process.exit(failed ? 1 : 0);
})().catch(err => { console.error('FAILED', err); process.exit(2); });
