#!/usr/bin/env node
/**
 * ファーストビューの検査。スマホで開いた直後の最初の画面に、ファーストビューが収まっているかを確かめる。
 * 問題が1件でもあれば終了コード1で終わる。
 *   スマホ（下の PHONES。Playwright 1.63 の機種データにある「ブラウザで見えている部分」の大きさ）
 *     - 予約ボタンと、その下の「女性専用・当日予約OK」が、開いた直後の画面の中にあること
 *     - 「女性専用」の印が見えていて、その行の高さが 18px のままであること（css/lp.css の --fv-rest の前提）
 *     - 写真の高さが 140px 以上、本来の高さ（横幅 × 2/3）以下であること
 *     - 写真とリングは 3:2 のままで、写真の 58.6% の所（目元）が、写真の枠の 58.6% の所にあること
 *     - 流れるタグの帯・カードの下のロゴの帯・「女性専用・当日予約OK」の下の行（空席は〜）を出していないこと
 *     - ファーストビューの中身が、ファーストビューの外（次の章）へはみ出していないこと、横スクロールが出ないこと
 *     - デザインノートがラベル帯・クーポンの印に重ならないこと
 *   とても低い画面（SHORT）… 収まらなくてよい。写真が 140px で止まり、中身が次の章へはみ出さないこと
 *   タブレット・パソコン（WIDE）… 今までどおり。タグの帯・ロゴの帯・案内の2行（1行目は「女性専用・当日予約OK」）が見えていて、写真が 3:2 であること
 * どれも、ブラックフライデー（12/10）・クリスマスキャンペーン（12/20）・期間後（1/5）の3つの時刻で確かめる（ブラウザの時計を止める）。
 * 期間中は、時刻に合った帯（12/15 まではブラックフライデー、12/16 からはクリスマス）だけが見えていること、
 * スマホではその帯の高さが 40px であること（css/xmas.css の --fv-xb：帯 40px ＋ 下の余白 8px の前提）も確かめる。
 *
 * 実機のブラウザ（Safari・Chrome・アプリの中のブラウザ）では、アドレスバーなどの大きさで、見えている部分の高さが
 * この検査と数 px〜数十 px 違うことがある。ここで確かめられるのは Chromium で、機種データの大きさにした時だけ。
 *
 * 必要なもの: Node.js と Playwright（Chromium）。クラウド環境には導入済み。
 * 使い方    : node tools/check-fv.js            … すべての画面
 *             node tools/check-fv.js 393,768    … 幅を指定
 * 外への通信は、文字の見え方を本番と同じにするための Google Fonts だけ通し、ほかはすべて止めている（check-layout.js と同じ）。
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.xml': 'application/xml', '.txt': 'text/plain' };
const FONTS = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;
const MIN_PHOTO = 140;   /* css/lp.css の「スマホ：ファーストビュー」の写真の最低の高さ */
const EYE = 0.586;       /* 写真の目元の位置（高さの割合）。リングと瞼が開く演出の中心 */

/* [名前, 幅, 高さ, 画素の倍率]。高さは、アドレスバーなどを除いた「見えている部分」 */
const PHONES = [
    ['iPhone 13 mini', 375, 629, 3], ['iPhone 16e・17e', 390, 651, 3], ['iPhone 15・16', 393, 659, 3], ['iPhone 12・13・14', 390, 664, 3],
    ['iPhone 17・16 Pro', 402, 681, 3], ['iPhone 11', 414, 715, 2], ['iPhone Air', 420, 719, 3], ['iPhone 15 Plus・16 Plus', 430, 739, 3],
    ['iPhone 17 Pro Max', 440, 763, 3], ['Pixel 9・10', 360, 732, 3], ['Galaxy Z Flip 7', 360, 764, 3], ['Galaxy S24', 360, 780, 3],
    ['Pixel 8', 412, 839, 2.625], ['Pixel 10 Pro XL', 448, 921, 3]
];
const SHORT = [['低い画面 375×560', 375, 560, 2], ['低い画面 320×480', 320, 480, 2]];
const WIDE = [['481px', 481, 900, 1], ['タブレット 768×1024', 768, 1024, 2], ['パソコン 1366×800', 1366, 800, 1]];
const jst = s => new Date(s + '+09:00');
/* 表の桁をそろえる（全角の文字は2桁と数える） */
const pad = (s, n) => s + ' '.repeat(Math.max(0, n - [...s].reduce((w, c) => w + (c.charCodeAt(0) > 0xff ? 2 : 1), 0)));
/* [名前, 時刻, 見えるはずの帯のリンク先] */
const TIMES = [['ブラックフライデー', jst('2026-12-10T12:00:00'), ['#bf']], ['クリスマス', jst('2026-12-20T12:00:00'), ['#xmas']], ['期間後', jst('2027-01-05T12:00:00'), []]];
const only = process.argv[2] ? process.argv[2].split(',').map(Number) : null;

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

/* ブラウザの中で測る */
function measure() {
    const q = s => document.querySelector(s);
    const shown = el => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
    const box = el => { const b = el.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, width: b.width, height: b.height }; };
    const hit = (A, B) => !(A.right <= B.left + 1 || B.right <= A.left + 1 || A.bottom <= B.top + 1 || B.bottom <= A.top + 1);
    const stage = q('.fv__stage'); const zoom = q('.fv__zoom'); const kb = q('.fv__kb');
    const assure = q('.fv .assure'); const btn = q('.fv .btns .btn'); const fv = q('.fv');
    const note = q('.fv .note'); const label = q('.fv__label'); const stamp = q('.fv__stamp');
    /* ファーストビューの中で一番下にある、見えている部分（次の章へはみ出していないかを見る） */
    let lowest = 0;
    fv.querySelectorAll('*').forEach(el => { if (shown(el) && !el.closest('.fv__zoom')) { lowest = Math.max(lowest, el.getBoundingClientRect().bottom); } });
    return {
        vw: window.innerWidth, vh: window.innerHeight,
        overflowX: document.documentElement.scrollWidth - window.innerWidth,
        xmas: document.documentElement.classList.contains('is-xmas'),
        bf: document.documentElement.classList.contains('is-bf'),
        bars: Array.from(document.querySelectorAll('.fv .xbar')).filter(shown).map(el => ({ href: el.getAttribute('href'), height: el.getBoundingClientRect().height, mb: parseFloat(getComputedStyle(el).marginBottom) })),
        tags: shown(q('.tags')), band: shown(q('.fv .band')), more: shown(q('.fv .assure__more')), only: shown(q('.fv .assure__only')),
        assureText: assure ? assure.innerText.trim() : '',
        assure: shown(assure) ? box(assure) : null,
        btn: box(btn), fv: box(fv), lowest,
        stage: box(stage),
        /* 写真（.fv__kb）は Ken Burns の拡大で見た目の大きさが変わるため、拡大の前の大きさ（offset*）で測る */
        kb: { top: kb.offsetTop, height: kb.offsetHeight, width: kb.offsetWidth }, zoomH: zoom.offsetHeight,
        noteLabel: shown(note) && shown(label) && hit(box(note), box(label)),
        noteStamp: shown(note) && shown(stamp) && hit(box(note), box(stamp))
    };
}

(async () => {
    const server = await serve();
    const base = 'http://127.0.0.1:' + server.address().port + '/';
    const args = process.env.HTTPS_PROXY ? ['--proxy-server=' + process.env.HTTPS_PROXY, '--proxy-bypass-list=127.0.0.1;localhost', '--ignore-certificate-errors'] : [];
    const browser = await chromium.launch({ args });
    const problems = [];

    async function open([name, w, h, dpr], time) {
        const ctx = await browser.newContext({
            viewport: { width: w, height: h }, deviceScaleFactor: dpr, isMobile: w <= 480, hasTouch: w < 800,
            reducedMotion: 'reduce'   /* 入場の動きを止め、動きの途中の位置ではなく、止まった時の位置を測る */
        });
        await ctx.clock.setFixedTime(time);
        await ctx.route(u => !u.href.startsWith(base) && !FONTS.test(u.href), r => r.abort());
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', e => errors.push(String(e).slice(0, 160)));
        await page.goto(base + 'index.html', { waitUntil: 'load' });
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(400);
        const m = await page.evaluate(measure);
        await ctx.close();
        m.errors = errors;
        return m;
    }

    for (const [when, time, wantBars] of TIMES) {
        console.log('== ' + when + ' ==');
        for (const dev of PHONES.concat(SHORT, WIDE)) {
            const [name, width] = dev;
            if (only && !only.includes(width)) { continue; }
            const kind = PHONES.includes(dev) ? 'phone' : SHORT.includes(dev) ? 'short' : 'wide';
            const m = await open(dev, time);
            const ng = msg => problems.push(when + ' ' + name + ': ' + msg);
            const natural = m.stage.width * 2 / 3;
            if (m.errors.length) { ng('JavaScript のエラー ' + m.errors.join(' | ')); }
            if (m.overflowX > 0) { ng('横スクロールが出る（' + m.overflowX + 'px）'); }
            if (m.xmas !== (when !== '期間後') || m.bf !== (when === 'ブラックフライデー')) { ng('キャンペーンの表示が時刻と合わない（is-xmas ' + m.xmas + ' / is-bf ' + m.bf + '）'); }
            if (m.bars.map(b => b.href).join() !== wantBars.join()) { ng('見えている帯が時刻と合わない（' + (m.bars.map(b => b.href).join(', ') || 'なし') + '。' + (wantBars.join(', ') || 'なし') + ' のはず）'); }
            if (kind !== 'wide') { m.bars.forEach(b => { if (Math.abs(b.height - 40) > 0.5 || Math.abs(b.mb - 8) > 0.5) { ng('帯の高さ・下の余白が 40px・8px でない（' + b.href + ': ' + b.height.toFixed(1) + 'px・' + b.mb + 'px）'); } }); }
            if (!m.only) { ng('「女性専用」の印が見えない'); }
            if (kind === 'wide') {
                if (!m.tags) { ng('流れるタグの帯が見えない'); }
                if (!m.band) { ng('カードの下のロゴの帯が見えない'); }
                if (!m.more || !/空席は/.test(m.assureText)) { ng('ボタンの下の案内の2行目（空席は〜）が見えない'); }
                if (!m.assureText.startsWith('女性専用・当日予約OK')) { ng('ボタンの下の案内の1行目が「女性専用・当日予約OK」でない（' + JSON.stringify(m.assureText) + '）'); }
                if (Math.abs(m.stage.height - natural) > 1) { ng('写真が 3:2 でない（' + m.stage.height.toFixed(1) + 'px、本来は ' + natural.toFixed(1) + 'px）'); }
            } else {
                if (m.tags) { ng('流れるタグの帯が見えている'); }
                if (m.band) { ng('カードの下のロゴの帯が見えている'); }
                if (m.more || m.assureText !== '女性専用・当日予約OK') { ng('ボタンの下の案内が「女性専用・当日予約OK」だけになっていない（' + JSON.stringify(m.assureText) + '）'); }
                if (!m.assure) { ng('「女性専用・当日予約OK」が見えない'); }
                if (m.assure && Math.abs(m.assure.height - 18) > 0.5) { ng('「女性専用・当日予約OK」の行の高さが 18px でない（' + m.assure.height.toFixed(1) + 'px）'); }
                if (m.stage.height < MIN_PHOTO - 0.5) { ng('写真が ' + MIN_PHOTO + 'px より低い（' + m.stage.height.toFixed(1) + 'px）'); }
                if (m.stage.height > natural + 0.5) { ng('写真が本来の高さより高い（' + m.stage.height.toFixed(1) + 'px）'); }
                if (Math.abs(m.kb.height - m.kb.width * 2 / 3) > 1) { ng('写真とリングが 3:2 でない（' + m.kb.width + '×' + m.kb.height + '）'); }
                const eyeGap = (m.kb.top + EYE * m.kb.height) - EYE * m.zoomH;
                if (Math.abs(eyeGap) > 1) { ng('目元の位置がずれている（' + eyeGap.toFixed(1) + 'px）'); }
                if (kind === 'phone') {
                    if (m.btn.bottom > m.vh + 0.5) { ng('予約ボタンが画面の下にはみ出す（' + (m.btn.bottom - m.vh).toFixed(1) + 'px）'); }
                    if (m.assure && m.assure.bottom > m.vh + 0.5) { ng('「女性専用・当日予約OK」が画面の下にはみ出す（' + (m.assure.bottom - m.vh).toFixed(1) + 'px）'); }
                } else if (Math.abs(m.stage.height - MIN_PHOTO) > 0.5) {
                    ng('低い画面で、写真が ' + MIN_PHOTO + 'px で止まっていない（' + m.stage.height.toFixed(1) + 'px）');
                }
            }
            if (m.lowest > m.fv.bottom + 0.5) { ng('ファーストビューの中身が次の章へはみ出す（' + (m.lowest - m.fv.bottom).toFixed(1) + 'px）'); }
            if (m.noteLabel) { ng('デザインノートがラベル帯に重なる'); }
            if (m.noteStamp) { ng('デザインノートがクーポンの印に重なる'); }
            const room = m.assure ? m.vh - m.assure.bottom : m.vh - m.btn.bottom;
            console.log('  ' + pad(name, 24) + String(m.vw).padStart(4) + '×' + String(m.vh).padEnd(5)
                + ' 写真 ' + m.stage.height.toFixed(0).padStart(3) + 'px'
                + '  ボタンの下端 ' + m.btn.bottom.toFixed(0).padStart(4)
                + (kind === 'wide' ? '' : '  女性専用・当日予約OK の下端 ' + (m.assure ? m.assure.bottom.toFixed(0).padStart(4) : '   -'))
                + '  画面の下まで ' + room.toFixed(0) + 'px');
        }
    }
    await browser.close();
    server.close();
    if (problems.length) {
        console.log('\n問題 ' + problems.length + ' 件');
        problems.forEach(p => console.log('  - ' + p));
        process.exit(1);
    }
    console.log('\nALL CLEAR');
})().catch(err => { console.error('FAILED', err); process.exit(1); });
