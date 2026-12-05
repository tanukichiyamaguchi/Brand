#!/usr/bin/env node
/**
 * クリスマスキャンペーン（2026年12月31日 23:59 まで）の検査。ブラウザの時計を決めた時刻に止めてページを開き、次を確かめる。
 * 問題が1件でもあれば終了コード1で終わる。
 *   時刻ごとの表示（index.html の html 要素の data-xmas-end で切り替わること）
 *     期間中（12/15）・終わる直前（12/31 23:59:59）… クリスマスの帯と枠、12/31 までの初回価格が見えている
 *     終わった直後（1/1 0:00）・期間中に ?preview=after … クリスマスの帯と枠、終わった価格が一つも見えない。
 *                                                          初回クーポンはホットペッパーで確かめる案内が見えている
 *     ファーストビューの通常の「初めての方限定クーポン」（平日の価格の書き方）は、どの時刻でも見えない
 *     JavaScript が動かない時 … 期間を判定できないので、期間後と同じ表示（終わった価格を一つも出さない）
 *   開いたままの切り替え（再読み込みしなくても、期間後の表示に変わること）
 *     12/31 23:59:50 に開いたまま、1/1 0:00 を迎えた時
 *     期間中（12/28）に開いたタブへ、期限の後（1/5）に戻った時（タブの切り替え＝visibilitychange、「戻る」＝pageshow）
 *   書いてある数字が正しいこと
 *     初回価格: 割引率 =「1 − キャンペーン価格 ÷ 通常価格」の小数点以下切り捨て（実際より大きく見せない）。「※土日祝は＋500円」が付いている
 *     店販    : 10%OFF の価格 = 通常価格 × 0.9（1円単位でちょうど割り切れる）。「3点以上のご購入で1,500円OFF」がある
 *     期間    : 書いてある「12月31日（木）」「12/31（木）」の曜日が正しい。data-xmas-end が 12月31日の翌日 0:00（日本時間）
 *   期間中のページに「平日」と書いていないこと（土日祝の差は「＋500円」と書く、とオーナーが決めた）
 *   クリスマスの帯と枠の文字が、枠からはみ出したり割引率の飾りに重なったりしないこと（320・390・1366px）
 *   JavaScript のエラーがないこと
 *
 * 必要なもの: Node.js と Playwright（Chromium）。クラウド環境には導入済み。
 * 使い方    : node tools/check-campaign.js
 * 外部への通信はすべて止めている（計測タグ・地図・フォントも読み込まない）。
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.xml': 'application/xml', '.txt': 'text/plain' };
const HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const END_ATTR = (HTML.match(/data-xmas-end="([^"]+)"/) || [])[1];
const END = Date.parse(END_ATTR);
const jst = s => new Date(s + '+09:00');
const CASES = [
    { name: '期間中（12/15 12:00）', time: jst('2026-12-15T12:00:00'), query: '', on: true },
    { name: '終わる直前（12/31 23:59:59）', time: jst('2026-12-31T23:59:59'), query: '', on: true },
    { name: '終わった直後（1/1 0:00）', time: jst('2027-01-01T00:00:00'), query: '', on: false },
    { name: '期間中に ?preview=after', time: jst('2026-12-15T12:00:00'), query: '?preview=after', on: false },
    { name: 'JavaScript が動かない時', time: null, query: '', on: false, noJs: true }
];
/* 期間後は、ページのどこにも見えてはいけない文字（終わった価格と、キャンペーンの言葉）。
   ¥9,900 はハリウッドブロウリフトの通常料金と同じ額なので入れない */
const GONE = ['¥4,400', '¥4,900', '¥7,980', '¥8,500', '¥5,445', '¥3,861', '1,500円OFF', 'クリスマス', 'Merry Christmas', '12/31', '12月31日', '%OFF'];
const WEEK = '日月火水木金土';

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

/* ページの中で実行する：表示の状態と、書いてある数字を集める */
function collect() {
    const shown = sel => Array.from(document.querySelectorAll(sel)).some(el => el.getClientRects().length > 0);
    const yen = t => { const m = String(t).match(/¥\s*([\d,]+)/); return m ? Number(m[1].replace(/,/g, '')) : null; };
    const text = el => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
    return {
        cls: document.documentElement.className,
        bar: shown('.xbar'), xmas: shown('#xmas'), fvOffer: shown('.fv .offer'),
        until: shown('#first-visit .xmas-until'), after: shown('#first-visit .xmas-after'),
        barHref: (document.querySelector('.xbar') || {}).getAttribute ? document.querySelector('.xbar').getAttribute('href') : null,
        afterLink: !!document.querySelector('#first-visit .xmas-after a[href^="https://beauty.hotpepper.jp/"]'),
        visible: document.body.innerText,
        offers: Array.from(document.querySelectorAll('.xoffer__item')).map(li => ({
            name: text(li.querySelector('.xoffer__name')),
            regular: yen(text(li.querySelector('.xoffer__price s'))),
            sale: yen(text(li.querySelector('.xoffer__price b'))),
            badge: Number(text(li.querySelector('.xoffer__off b'))),
            srOff: text(li.querySelector('.xoffer__price > .sr')),
            note: text(li.querySelector('.xoffer__note'))
        })),
        menu: Array.from(document.querySelectorAll('#first-visit .xmas-until')).map(item => ({
            name: text(item.querySelector('h4')),
            sale: yen(text(item.querySelector('.mitem__price'))),
            desc: text(item.querySelector('.mitem__desc'))
        })),
        shop: Array.from(document.querySelectorAll('.xshop li')).map(li => ({
            name: text(li.querySelector('.xshop__name')),
            regular: yen(text(li.querySelector('s'))),
            sale: yen(text(li.querySelector('b')))
        })),
        plus: text(document.querySelector('.xshop__plus'))
    };
}

/* ページの中で実行する：クリスマスの帯と枠の文字のはみ出し・重なり */
function layout() {
    const out = [];
    const box = el => el.getBoundingClientRect();
    /* 見えている文字だけの範囲（読み上げ専用の .sr は画面外に置いているので除く） */
    const textBox = el => {
        const rects = [];
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
            const t = walker.currentNode;
            if (!t.textContent.trim() || t.parentElement.closest('.sr')) { continue; }
            const r = document.createRange(); r.selectNodeContents(t);
            for (const q of r.getClientRects()) { if (q.width > 0 && q.height > 0) { rects.push(q); } }
        }
        if (!rects.length) { return el.getBoundingClientRect(); }
        return { left: Math.min(...rects.map(q => q.left)), right: Math.max(...rects.map(q => q.right)), top: Math.min(...rects.map(q => q.top)), bottom: Math.max(...rects.map(q => q.bottom)) };
    };
    const inside = (a, b, pad) => a.left >= b.left + pad - 0.5 && a.right <= b.right - pad + 0.5;
    const hit = (a, b) => !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
    if (document.documentElement.scrollWidth > window.innerWidth) { out.push('横スクロールが出る（' + document.documentElement.scrollWidth + 'px）'); }
    const bar = document.querySelector('.xbar');
    if (bar) {
        const b = box(bar); const go = box(bar.querySelector('.xbar__go'));
        bar.querySelectorAll('.xbar__en, .xbar__jp').forEach(el => {
            const t = textBox(el);
            if (!inside(t, b, 6) || t.right > go.left - 2) { out.push('帯の文字がはみ出し・矢印に重なる: ' + el.className); }
        });
    }
    document.querySelectorAll('.xoffer__item').forEach(li => {
        const off = box(li.querySelector('.xoffer__off'));
        const name = li.querySelector('.xoffer__name');
        if (hit(textBox(name), off)) { out.push('割引率の飾りが名前に重なる: ' + name.textContent.trim().slice(0, 10)); }
        const price = li.querySelector('.xoffer__price');
        if (!inside(textBox(price), box(li), 8)) { out.push('価格が枠からはみ出し: ' + name.textContent.trim().slice(0, 10)); }
    });
    document.querySelectorAll('.xshop li').forEach(li => {
        li.querySelectorAll('.xshop__name, .xshop__price').forEach(el => { if (!inside(textBox(el), box(li), 0)) { out.push('店販の行からはみ出し: ' + li.textContent.trim().slice(0, 10)); } });
    });
    document.querySelectorAll('.xmas__lbl span, .xmas__period, .xshop__plus, .xmas__fine').forEach(el => {
        const card = el.closest('.xmas__box') || el.closest('.xmas__card');
        if (!inside(box(el), box(card), 0)) { out.push('枠からはみ出し: ' + el.className); }
    });
    return out;
}

(async () => {
    const server = await serve();
    const base = 'http://127.0.0.1:' + server.address().port + '/';
    const browser = await chromium.launch();
    const problems = [];
    const ng = msg => problems.push(msg);

    /* 期間の値そのもの：12月31日の翌日 0:00（日本時間）。書いてある曜日が正しい */
    console.log('data-xmas-end: ' + END_ATTR);
    if (isNaN(END) || END !== Date.UTC(2026, 11, 31, 15, 0, 0)) { ng('data-xmas-end が 2027-01-01T00:00:00+09:00 でない: ' + END_ATTR); }
    for (const m of HTML.matchAll(/12(?:月|\/)31日?（(.)）/g)) {
        const want = WEEK[new Date(Date.UTC(2026, 11, 31)).getUTCDay()];
        if (m[1] !== want) { ng('12/31 の曜日が違う: 「' + m[0] + '」（' + want + ' のはず）'); }
    }

    for (const c of CASES) {
        const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, javaScriptEnabled: !c.noJs });
        if (c.time) { await ctx.clock.setFixedTime(c.time); }
        await ctx.route(u => !u.href.startsWith(base), r => r.abort());
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
        await page.goto(base + 'index.html' + c.query, { waitUntil: 'load' });
        const d = await page.evaluate(collect);   /* JavaScript を止めたページでも、検査の側からは読める */
        const want = c.on ? 'is-xmas' : 'is-after-xmas';
        console.log(c.name + ': html=' + (d.cls.match(/is-(after-)?xmas/) || ['なし'])[0] + '  帯=' + d.bar + '  枠=' + d.xmas + '  12/31までの初回価格=' + d.until + '  期間後の案内=' + d.after + '  通常のクーポン欄=' + d.fvOffer);
        if (c.noJs) {
            /* JavaScript が本当に止まっていること（止まっていないと、この場合を確かめたことにならない） */
            if (/\bis-(after-)?xmas\b/.test(d.cls)) { ng(c.name + ': JavaScript が動いている（html に ' + d.cls + '）'); }
        } else if (!d.cls.split(/\s+/).includes(want)) { ng(c.name + ': html に ' + want + ' が付いていない（' + d.cls + '）'); }
        if (d.bar !== c.on || d.xmas !== c.on) { ng(c.name + ': クリスマスの帯・枠の表示が違う（帯 ' + d.bar + ' / 枠 ' + d.xmas + '）'); }
        if (d.until !== c.on || d.after === c.on) { ng(c.name + ': 初めての方限定メニューの表示が違う（12/31までの価格 ' + d.until + ' / 期間後の案内 ' + d.after + '）'); }
        if (d.fvOffer) { ng(c.name + ': ファーストビューの通常の「初めての方限定クーポン」（平日の価格）が見えている'); }
        if (!c.on && !d.afterLink) { ng(c.name + ': 期間後の案内にホットペッパーへのリンクがない'); }
        if (c.on) {
            if (d.barHref !== '#xmas') { ng(c.name + ': 帯のリンク先が #xmas でない: ' + d.barHref); }
            if (d.visible.includes('平日')) { ng(c.name + ': 期間中のページに「平日」と書いてある'); }
            if (d.offers.length !== 2) { ng(c.name + ': 初回価格の数が ' + d.offers.length + '（2つのはず）'); }
            d.offers.forEach(o => {
                const pct = Math.floor((o.regular - o.sale) * 100 / o.regular);
                console.log('  初回価格: ' + o.name + '  ¥' + o.regular + ' → ¥' + o.sale + '  表示 ' + o.badge + '%OFF（計算 ' + ((o.regular - o.sale) * 100 / o.regular).toFixed(2) + '% → ' + pct + '%）');
                if (o.badge !== pct) { ng('割引率が違う: ' + o.name + ' 表示 ' + o.badge + '% / 計算 ' + pct + '%'); }
                if (o.srOff !== pct + '%OFF') { ng('読み上げ用の割引率が違う: ' + o.name + '「' + o.srOff + '」'); }
                if (!o.note.includes('※土日祝は＋500円')) { ng('「※土日祝は＋500円」がない: ' + o.name); }
            });
            d.menu.forEach(m => {
                const reg = Number(((m.desc.match(/通常 ¥([\d,]+)/) || [])[1] || '').replace(/,/g, ''));
                const off = Number((m.desc.match(/(\d+)%OFF/) || [])[1]);
                const pct = reg ? Math.floor((reg - m.sale) * 100 / reg) : NaN;
                console.log('  メニュー: ' + m.name + '  ¥' + reg + ' → ¥' + m.sale + '  表示 ' + off + '%OFF（計算 ' + pct + '%）');
                if (off !== pct) { ng('メニューの割引率が違う: ' + m.name + ' 表示 ' + off + '% / 計算 ' + pct + '%'); }
                if (!m.desc.includes('土日祝は＋500円') || !m.desc.includes('12月31日（木）')) { ng('メニューに「土日祝は＋500円」「12月31日（木）」がない: ' + m.name); }
                if (!d.offers.some(o => o.sale === m.sale && o.regular === reg)) { ng('メニューと上のクリスマスの枠の価格が違う: ' + m.name); }
            });
            if (d.shop.length !== 3) { ng(c.name + ': 店販の数が ' + d.shop.length + '（3つのはず）'); }
            d.shop.forEach(s => {
                console.log('  店販: ' + s.name + '  ¥' + s.regular + ' → ¥' + s.sale + '（×0.9 = ' + s.regular * 0.9 + '）');
                if (s.regular * 9 % 10 !== 0 || s.sale !== s.regular * 9 / 10) { ng('店販の10%OFFの価格が違う: ' + s.name + ' ¥' + s.regular + ' → ¥' + s.sale); }
            });
            if (!/3点以上.*1,500円OFF/.test(d.plus)) { ng('「3点以上のご購入で1,500円OFF」がない: ' + d.plus); }
        } else {
            const left = GONE.filter(w => d.visible.includes(w));
            if (left.length) { ng(c.name + ': 期間後なのに見えている: ' + left.join('、')); }
        }
        errors.forEach(e => ng(c.name + ': JSエラー: ' + e));
        await ctx.close();
    }

    /* 開いたままの切り替え：期間中の表示だったページが、再読み込みしなくても期間後の表示に変わる */
    const flip = (name, before, after) => {
        const st = d => 'html=' + (d.cls.match(/is-(after-)?xmas/) || ['なし'])[0] + ' 帯=' + d.bar + ' 枠=' + d.xmas + ' 12/31までの価格=' + d.until + ' 期間後の案内=' + d.after;
        console.log(name + ':  前 ' + st(before) + '  →  後 ' + st(after));
        if (!before.cls.split(/\s+/).includes('is-xmas') || !before.bar || !before.until) { ng(name + ': 切り替わる前が期間中の表示になっていない'); }
        const cls = after.cls.split(/\s+/);
        if (!cls.includes('is-after-xmas') || cls.includes('is-xmas')) { ng(name + ': 期間後に切り替わらない（' + after.cls + '）'); }
        if (after.bar || after.xmas || after.until || !after.after) { ng(name + ': 期間後の表示になっていない（帯 ' + after.bar + ' / 枠 ' + after.xmas + ' / 12/31までの価格 ' + after.until + ' / 期間後の案内 ' + after.after + '）'); }
        const left = GONE.filter(w => after.visible.includes(w));
        if (left.length) { ng(name + ': 期間後なのに見えている: ' + left.join('、')); }
    };
    const openAt = async time => {
        const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
        await ctx.clock.install({ time });
        await ctx.route(u => !u.href.startsWith(base), r => r.abort());
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
        await page.goto(base + 'index.html', { waitUntil: 'load' });
        return { ctx, page, errors };
    };
    {
        const name = '開いたまま 1/1 0:00 を迎えた時（12/31 23:59:50 に開き、15 秒後）';
        const { ctx, page, errors } = await openAt(jst('2026-12-31T23:59:50'));
        const before = await page.evaluate(collect);
        await page.clock.runFor(15000);
        flip(name, before, await page.evaluate(collect));
        errors.forEach(e => ng(name + ': JSエラー: ' + e));
        await ctx.close();
    }
    for (const how of ['visibilitychange', 'pageshow']) {
        const name = '12/28 に開いたタブへ 1/5 に戻った時（' + how + '）';
        const { ctx, page, errors } = await openAt(jst('2026-12-28T12:00:00'));
        const before = await page.evaluate(collect);
        await page.clock.setSystemTime(jst('2027-01-05T10:00:00'));   /* 時計だけ進める（予約した処理は動かさない） */
        await page.evaluate(h => {
            if (h === 'pageshow') { window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); }
            else { document.dispatchEvent(new Event('visibilitychange')); }
        }, how);
        flip(name, before, await page.evaluate(collect));
        errors.forEach(e => ng(name + ': JSエラー: ' + e));
        await ctx.close();
    }

    /* 期間中の見た目：はみ出し・重なり */
    for (const [W, H] of [[320, 568], [390, 844], [1366, 800]]) {
        const ctx = await browser.newContext({ viewport: { width: W, height: H }, isMobile: W < 800, hasTouch: W < 800 });
        await ctx.clock.setFixedTime(CASES[0].time);
        await ctx.route(u => !u.href.startsWith(base), r => r.abort());
        const page = await ctx.newPage();
        await page.goto(base + 'index.html', { waitUntil: 'load' });
        const out = await page.evaluate(layout);
        console.log('見た目 ' + W + 'x' + H + ': ' + (out.length ? out.join(' | ') : '問題なし'));
        out.forEach(o => ng(W + 'px: ' + o));
        await ctx.close();
    }

    await browser.close();
    server.close();
    problems.forEach(p => console.log('  NG: ' + p));
    console.log(problems.length === 0 ? 'ALL CLEAR' : 'ISSUES: ' + problems.length);
    process.exit(problems.length === 0 ? 0 : 1);
})().catch(err => { console.error('FAILED', err); process.exit(1); });
