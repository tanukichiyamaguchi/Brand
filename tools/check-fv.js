#!/usr/bin/env node
/**
 * ファーストビューの検査。ファーストビューが、決めた型と決まりのとおりになっているかを確かめる。
 * 問題が1件でもあれば終了コード1で終わる。
 *
 * 決まり（2026年12月のオーナーの指示。css/lp.css の「FV」）
 *   - 型は「権威 → コンセプト → ベネフィット」。上から、見出し → 権威の印3つ → 写真とデザインノート → ベネフィット3つ
 *     → 注記 →「女性専用・当日予約OK」→ 続きへ送る一文（「サロンについて」へ）
 *   - ファーストビューに、価格と予約ボタンを置かない。ここは予約してもらう所ではなく、続きを読んでもらう所
 *     （価格は、ページの後半のキャンペーンの枠と「メニュー・料金」に出す）
 *
 * 確かめること（どの画面でも）
 *   - ファーストビューの中に、価格（¥・円・OFF・割引など）の文字がないこと
 *   - ファーストビューの中に、予約（ホットペッパー・LINE）へのリンクがないこと。あるリンクは、キャンペーンの帯（期間中だけ）と、続きへ送る一文だけ
 *   - 開いた直後の画面に見えている予約のリンクは、ヘッダーの「予約する」だけで、塗りのボタンでないこと
 *     （追従のボタンと、パソコンの左パネルの予約ボタンは、ファーストビューを過ぎてから出る）
 *   - 権威の印とベネフィットが3つずつあり、どれも1行に収まっていること。見出し・注記・続きへ送る一文も、はみ出していないこと
 *   - 上から決めた順に並んでいること。「女性専用」の印が見えていること
 *   - 権威の印の口コミの数字と、注記の年月が、下の「サロン情報」の口コミの行と同じであること
 *   - キャンペーンの枠（#bf・#xmas）が、「眉とまつ毛のセット」の後、「メニュー・料金」の前にあること。帯の移動先が見えていること
 *   - ファーストビューの中身が、ファーストビューの外（次の章）へはみ出していないこと、横スクロールが出ないこと
 *   - デザインノートが、権威の印・ベネフィットの帯・「※画像はイメージです」に重ならず、写真の中に収まっていること
 *   スマホ（下の PHONES。Playwright 1.63 の機種データにある「ブラウザで見えている部分」の大きさ）
 *     - 最後の「その理由を、順に見る」まで、開いた直後の画面の中にあること（その下の余白が大きすぎないこと）
 *     - 「女性専用・当日予約OK」の行の高さが 18px のままであること（css/lp.css の --fv-rest の前提）
 *     - 写真の高さが 140px 以上、本来の高さ（横幅 × 2/3）以下であること
 *     - 写真とリングは 3:2 のままで、写真の 58.6% の所（目元）が、写真の枠の 58.6% の所にあること
 *     - 流れるタグの帯を出していないこと
 *   とても低い画面（SHORT）… 収まらなくてよい。写真が 140px で止まり、中身が次の章へはみ出さないこと
 *   タブレット・パソコン（WIDE）… タグの帯が見えていて、写真が 3:2 であること
 *   パソコン … 左パネルの予約ボタンが、開いた直後は見えず、ファーストビューを過ぎると見え、上へ戻るとまた見えなくなること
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
const MAX_ROOM = 12;     /* スマホで、写真を画面に合わせて低くしている時の、最後の一文の下の余白の上限（css/lp.css の --fv-rest では 5px） */
/* 予約のリンク先（ホットペッパーと、LINE の友だち追加） */
const BOOK_HOSTS = ['beauty.hotpepper.jp', 's.lmes.jp', 'lin.ee'];
/* 開いた直後の画面に見えていてよい予約のリンクは、ヘッダーの「予約する」だけ。
   ヘッダーの「予約する」も外す時、または元の塗りのボタンに戻す時は、ここと、下の「塗りのボタンでないこと」の検査を直す */
const BOOK_AT_TOP = ['hd__cta'];
/* ファーストビューに書かない、価格の文字 */
const PRICE = /[¥￥]|[0-9０-９][0-9０-９,，.]*\s*円|[%％]\s*(OFF|オフ|引)|OFF|オフ|半額|割引|円引/;
/* 上から並ぶ順 */
const ORDER = [['.fv__lead', '見出しの上の一文'], ['.fv__h1 .l1', '見出しの1行目'], ['.fv__h1 .l2', '見出しの2行目'], ['.fv__proof', '権威の印'], ['.fv__stage', '写真'],
    ['.fv__gain', 'ベネフィットの帯'], ['.fv__fine', '注記'], ['.fv .assure', '女性専用・当日予約OK'], ['.fv__next', '続きへ送る一文']];

/* [名前, 幅, 高さ, 画素の倍率]。高さは、アドレスバーなどを除いた「見えている部分」 */
const PHONES = [
    ['iPhone 13 mini', 375, 629, 3], ['iPhone 16e・17e', 390, 651, 3], ['iPhone 15・16', 393, 659, 3], ['iPhone 12・13・14', 390, 664, 3],
    ['iPhone 17・16 Pro', 402, 681, 3], ['iPhone 11', 414, 715, 2], ['iPhone Air', 420, 719, 3], ['iPhone 15 Plus・16 Plus', 430, 739, 3],
    ['iPhone 17 Pro Max', 440, 763, 3], ['Pixel 9・10', 360, 732, 3], ['Galaxy Z Flip 7', 360, 764, 3], ['Galaxy S24', 360, 780, 3],
    ['Pixel 8', 412, 839, 2.625], ['Pixel 10 Pro XL', 448, 921, 3]
];
const SHORT = [['低い画面 375×560', 375, 560, 2], ['低い画面 320×480', 320, 480, 2]];
const WIDE = [['481px', 481, 900, 1], ['タブレット 768×1024', 768, 1024, 2], ['パソコン 1024×768', 1024, 768, 1], ['パソコン 1366×800', 1366, 800, 1]];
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
function measure(arg) {
    const q = s => document.querySelector(s);
    const qa = (s, root) => Array.from((root || document).querySelectorAll(s));
    const shown = el => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
    const box = el => { const b = el.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, width: b.width, height: b.height }; };
    const hit = (A, B) => !(A.right <= B.left + 1 || B.right <= A.left + 1 || A.bottom <= B.top + 1 || B.bottom <= A.top + 1);
    /* 中の文字が占める範囲（箱の幅ではなく、文字そのもの） */
    const ink = el => { const r = document.createRange(); r.selectNodeContents(el); return box(r); };
    const text = el => (el ? el.innerText.replace(/\s+/g, ' ').trim() : '');
    /* 内側（余白を除いた所）の左右 */
    const inner = el => { const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); return { left: b.left + parseFloat(cs.paddingLeft), right: b.right - parseFloat(cs.paddingRight) }; };
    const fv = q('.fv'); const stage = q('.fv__stage'); const zoom = q('.fv__zoom'); const kb = q('.fv__kb');
    const assure = q('.fv .assure'); const note = q('.fv .note'); const next = q('.fv__next'); const fine = q('.fv__fine');
    const top = q('.fv__top'); const imgNote = q('.fv__stage .img-note');
    /* ファーストビューの中で一番下にある、見えている部分（次の章へはみ出していないかを見る） */
    let lowest = 0;
    qa('*', fv).forEach(el => { if (shown(el) && !el.closest('.fv__zoom')) { lowest = Math.max(lowest, el.getBoundingClientRect().bottom); } });
    /* 3つ並びの印（権威の印・ベネフィット）：それぞれの枠の幅と、中の文字の幅 */
    const cells = sel => qa(sel + ' > li').map(li => {
        const small = li.querySelector('small'); const b = li.querySelector('b');
        return { shown: shown(li), cell: li.getBoundingClientRect().width, text: text(li), small: small ? ink(small).width : -1, b: b ? ink(b).width : -1,
            lines: [small, b].map(el => (el ? Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)) : 0)) };
    });
    const vw = window.innerWidth; const vh = window.innerHeight;
    const inView = el => { const b = el.getBoundingClientRect(); return b.bottom > 0 && b.top < vh && b.right > 0 && b.left < vw; };
    const access = q('#access');
    const side = q('.side--l .btn--book');
    const cta = q('.hd__cta');
    const nextSection = (() => { let el = fv.nextElementSibling; while (el && el.tagName !== 'SECTION') { el = el.nextElementSibling; } return el ? '#' + el.id : ''; })();
    const before = (a, b) => !!a && !!b && !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    return {
        vw, vh,
        overflowX: document.documentElement.scrollWidth - window.innerWidth,
        xmas: document.documentElement.classList.contains('is-xmas'),
        bf: document.documentElement.classList.contains('is-bf'),
        bars: qa('.fv .xbar').filter(shown).map(el => ({ href: el.getAttribute('href'), height: el.getBoundingClientRect().height, mb: parseFloat(getComputedStyle(el).marginBottom), target: shown(q(el.getAttribute('href'))) })),
        tags: shown(q('.tags')), only: shown(q('.fv .assure__only')),
        assureText: text(assure),
        assure: shown(assure) ? box(assure) : null,
        fv: box(fv), lowest,
        fvText: fv.innerText,
        /* ファーストビューの中のリンク（見えているもの） */
        links: qa('a[href]', fv).filter(shown).map(a => ({ href: a.getAttribute('href'), host: a.hostname, cls: a.className })),
        /* 開いた直後の画面に見えている、予約のリンク */
        bookAtTop: qa('a[href]').filter(a => arg.hosts.includes(a.hostname) && shown(a) && inView(a)).map(a => ({ cls: a.className, text: text(a).slice(0, 24) })),
        cta: cta ? { shown: shown(cta), image: getComputedStyle(cta).backgroundImage, color: getComputedStyle(cta).backgroundColor } : null,
        order: arg.order.map(([sel]) => { const el = q(sel); return shown(el) ? box(el).top : null; }),
        proof: cells('.fv__proof'), gain: cells('.fv__gain'),
        /* 見出しの2行が、カードの内側の幅に収まっているか */
        heads: ['.fv__lead', '.fv__h1 .l1 > span', '.fv__h1 .l2 > span'].map(sel => { const el = q(sel); return el && top ? ink(el).right - inner(top).right : null; }),
        fine: fine ? { text: text(fine), over: ink(fine).width - (inner(fv).right - inner(fv).left), lines: Math.round(fine.getBoundingClientRect().height / parseFloat(getComputedStyle(fine).lineHeight)) } : null,
        next: next ? { shown: shown(next), box: box(next), href: next.getAttribute('href'), text: text(next), over: box(next).width - (inner(fv).right - inner(fv).left) } : null,
        nextSection,
        campaignPlace: ['#bf', '#xmas'].map(id => ({ id, ok: before(q('#set-recommend'), q(id)) && before(q(id), q('#menu')) && !fv.contains(q(id)) })),
        rating: {
            proof: text(q('.fv__proof')), fine: text(fine),
            access: access ? (/Googleの口コミ\s*★\s*([0-9.]+)（([0-9,]+件以上)・([0-9]+年[0-9]+月)時点）/.exec(text(access)) || []).slice(1) : []
        },
        stage: box(stage),
        /* 写真（.fv__kb）は Ken Burns の拡大で見た目の大きさが変わるため、拡大の前の大きさ（offset*）で測る */
        kb: { top: kb.offsetTop, height: kb.offsetHeight, width: kb.offsetWidth }, zoomH: zoom.offsetHeight,
        note: shown(note) ? {
            proof: hit(box(note), box(q('.fv__proof'))), gain: hit(box(note), box(q('.fv__gain'))),
            img: shown(imgNote) && hit(box(note), box(imgNote)),
            out: Math.max(box(note).bottom - box(stage).bottom, box(stage).top - box(note).top, box(note).right - box(stage).right)
        } : null,
        side: side ? { rendered: side.getClientRects().length > 0, shown: shown(side) } : null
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
        const m = await page.evaluate(measure, { hosts: BOOK_HOSTS, order: ORDER });
        /* パソコンの左パネルの予約ボタン：ファーストビューを過ぎると見え、上へ戻るとまた見えなくなる */
        if (m.side && m.side.rendered) {
            const sideShown = () => page.evaluate(() => getComputedStyle(document.querySelector('.side--l .btn--book')).visibility !== 'hidden');
            await page.evaluate(() => window.scrollTo(0, document.querySelector('.fv').getBoundingClientRect().bottom + window.scrollY + 40));
            await page.waitForTimeout(300);
            m.side.past = await sideShown();
            await page.evaluate(() => window.scrollTo(0, 0));
            await page.waitForTimeout(300);
            m.side.back = await sideShown();
        }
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
            m.bars.forEach(b => { if (!b.target) { ng('帯の移動先（' + b.href + '）が見えていない'); } });
            if (kind !== 'wide') { m.bars.forEach(b => { if (Math.abs(b.height - 40) > 0.5 || Math.abs(b.mb - 8) > 0.5) { ng('帯の高さ・下の余白が 40px・8px でない（' + b.href + ': ' + b.height.toFixed(1) + 'px・' + b.mb + 'px）'); } }); }

            /* 決まり：価格と予約ボタンを置かない */
            const price = PRICE.exec(m.fvText);
            if (price) { ng('ファーストビューに価格の文字がある（「' + m.fvText.slice(Math.max(0, price.index - 12), price.index + 14).replace(/\s+/g, ' ') + '」）'); }
            m.links.filter(a => BOOK_HOSTS.includes(a.host)).forEach(a => ng('ファーストビューに予約のリンクがある（' + a.cls + ' → ' + a.host + '）'));
            const wantLinks = wantBars.concat(['#about']);
            if (m.links.map(a => a.href).join() !== wantLinks.join()) { ng('ファーストビューの中のリンクが、キャンペーンの帯と続きへ送る一文だけでない（' + m.links.map(a => a.href).join(', ') + '）'); }
            m.bookAtTop.filter(a => !BOOK_AT_TOP.some(c => a.cls.split(/\s+/).includes(c))).forEach(a => ng('開いた直後の画面に、予約のリンクが見えている（' + a.cls + '「' + a.text + '」）'));
            if (!m.cta || !m.cta.shown) { ng('ヘッダーの「予約する」が見えない'); }
            else if (m.cta.image !== 'none' || !/^(rgba\(0, 0, 0, 0\)|transparent)$/.test(m.cta.color)) { ng('ヘッダーの「予約する」が塗りのボタンになっている（' + m.cta.image.slice(0, 40) + ' / ' + m.cta.color + '）'); }
            if (m.side && m.side.rendered) {
                if (m.side.shown) { ng('左パネルの予約ボタンが、開いた直後から見えている'); }
                if (!m.side.past) { ng('左パネルの予約ボタンが、ファーストビューを過ぎても見えない'); }
                if (m.side.back) { ng('左パネルの予約ボタンが、上へ戻っても見えたまま'); }
            }

            /* 型：権威 → コンセプト → ベネフィット → 続きへ送る一文 */
            ORDER.forEach(([, label], i) => {
                if (m.order[i] === null) { ng(label + 'が見えない'); }
                else if (i && m.order[i - 1] !== null && m.order[i] < m.order[i - 1] - 0.5) { ng(label + 'が、' + ORDER[i - 1][1] + 'より上にある'); }
            });
            [['権威の印', m.proof], ['ベネフィット', m.gain]].forEach(([label, list]) => {
                if (list.length !== 3 || list.some(c => !c.shown)) { ng(label + 'が3つ見えていない（' + list.filter(c => c.shown).length + ' つ）'); }
                list.forEach(c => {
                    /* 枠の左右に 3px ずつ残す（隣の印との間の罫に、文字が付かないように） */
                    if (c.small > c.cell - 6 || c.b > c.cell - 6) { ng(label + '「' + c.text + '」の文字が枠に収まっていない（文字 ' + Math.max(c.small, c.b).toFixed(1) + 'px / 枠 ' + c.cell.toFixed(1) + 'px）'); }
                    if (c.lines.some(n => n !== 1)) { ng(label + '「' + c.text + '」が1行でない'); }
                });
            });
            ['見出しの上の一文', '見出しの1行目', '見出しの2行目'].forEach((label, i) => {
                if (m.heads[i] === null) { ng(label + 'がない'); } else if (m.heads[i] > 0.5) { ng(label + 'が、カードの内側の幅からはみ出す（' + m.heads[i].toFixed(1) + 'px）'); }
            });
            if (!m.fine) { ng('注記がない'); } else if (m.fine.over > 0.5 || m.fine.lines !== 1) { ng('注記が1行に収まっていない（' + m.fine.over.toFixed(1) + 'px）'); }
            if (!m.next || !m.next.shown) { ng('続きへ送る一文が見えない'); }
            else {
                if (m.next.href !== '#about' || m.nextSection !== '#about') { ng('続きへ送る一文の移動先が、ファーストビューの次の章（サロンについて）でない（' + m.next.href + ' / 次の章 ' + m.nextSection + '）'); }
                if (m.next.over > 0.5) { ng('続きへ送る一文が、画面の幅からはみ出す（' + m.next.over.toFixed(1) + 'px）'); }
                if (m.next.box.height < 44 - 0.5) { ng('続きへ送る一文の、押せる高さが 44px より低い（' + m.next.box.height.toFixed(1) + 'px）'); }
            }
            if (!m.only) { ng('「女性専用」の印が見えない'); }
            if (m.assureText !== '女性専用・当日予約OK') { ng('カードの下の案内が「女性専用・当日予約OK」でない（' + JSON.stringify(m.assureText) + '）'); }
            m.campaignPlace.filter(c => !c.ok).forEach(c => ng('キャンペーンの枠（' + c.id + '）が、「眉とまつ毛のセット」の後・「メニュー・料金」の前にない'));
            /* 口コミの数字は、下の「サロン情報」と同じにする */
            const [star, count, month] = m.rating.access;
            if (!star) { ng('「サロン情報」の口コミの行が読み取れない（「Googleの口コミ ★4.9（100件以上・2026年12月時点）」の形のはず）'); }
            else {
                if (!m.rating.proof.includes('★' + star) || !m.rating.proof.includes(count)) { ng('権威の印の口コミの数字が、「サロン情報」（★' + star + '・' + count + '）と違う（' + m.rating.proof + '）'); }
                if (!m.rating.fine.includes(month + '時点')) { ng('注記の年月が、「サロン情報」の口コミの行（' + month + '時点）と違う（' + m.rating.fine + '）'); }
            }

            if (kind === 'wide') {
                if (!m.tags) { ng('流れるタグの帯が見えない'); }
                if (Math.abs(m.stage.height - natural) > 1) { ng('写真が 3:2 でない（' + m.stage.height.toFixed(1) + 'px、本来は ' + natural.toFixed(1) + 'px）'); }
            } else {
                if (m.tags) { ng('流れるタグの帯が見えている'); }
                if (!m.assure) { ng('「女性専用・当日予約OK」が見えない'); }
                if (m.assure && Math.abs(m.assure.height - 18) > 0.5) { ng('「女性専用・当日予約OK」の行の高さが 18px でない（' + m.assure.height.toFixed(1) + 'px）'); }
                if (m.stage.height < MIN_PHOTO - 0.5) { ng('写真が ' + MIN_PHOTO + 'px より低い（' + m.stage.height.toFixed(1) + 'px）'); }
                if (m.stage.height > natural + 0.5) { ng('写真が本来の高さより高い（' + m.stage.height.toFixed(1) + 'px）'); }
                if (Math.abs(m.kb.height - m.kb.width * 2 / 3) > 1) { ng('写真とリングが 3:2 でない（' + m.kb.width + '×' + m.kb.height + '）'); }
                const eyeGap = (m.kb.top + EYE * m.kb.height) - EYE * m.zoomH;
                if (Math.abs(eyeGap) > 1) { ng('目元の位置がずれている（' + eyeGap.toFixed(1) + 'px）'); }
                if (kind === 'phone') {
                    if (m.next && m.next.box.bottom > m.vh + 0.5) { ng('「その理由を、順に見る」が画面の下にはみ出す（' + (m.next.box.bottom - m.vh).toFixed(1) + 'px）'); }
                    /* 写真を画面に合わせて低くしている時は、最後の一文の下の余白が --fv-rest で決めた 5px 前後になる。大きい時は --fv-rest が実際より大きい */
                    if (m.next && m.stage.height > MIN_PHOTO + 0.5 && m.stage.height < natural - 0.5 && m.vh - m.next.box.bottom > MAX_ROOM) { ng('写真を低くしているのに、最後の一文の下が ' + (m.vh - m.next.box.bottom).toFixed(1) + 'px 空いている（css/lp.css の --fv-rest が実際の高さより大きい）'); }
                } else if (Math.abs(m.stage.height - MIN_PHOTO) > 0.5) {
                    ng('低い画面で、写真が ' + MIN_PHOTO + 'px で止まっていない（' + m.stage.height.toFixed(1) + 'px）');
                }
            }
            if (m.lowest > m.fv.bottom + 0.5) { ng('ファーストビューの中身が次の章へはみ出す（' + (m.lowest - m.fv.bottom).toFixed(1) + 'px）'); }
            if (!m.note) { ng('デザインノートが見えない'); }
            else {
                if (m.note.proof) { ng('デザインノートが権威の印に重なる'); }
                if (m.note.gain) { ng('デザインノートがベネフィットの帯に重なる'); }
                if (m.note.img) { ng('デザインノートが「※画像はイメージです」に重なる'); }
                if (m.note.out > 0.5) { ng('デザインノートが写真の外へはみ出す（' + m.note.out.toFixed(1) + 'px）'); }
            }
            const nextBottom = m.next ? m.next.box.bottom : 0;
            console.log('  ' + pad(name, 24) + String(m.vw).padStart(4) + '×' + String(m.vh).padEnd(5)
                + ' 写真 ' + m.stage.height.toFixed(0).padStart(3) + 'px'
                + '  「その理由を、順に見る」の下端 ' + nextBottom.toFixed(0).padStart(4)
                + '  画面の下まで ' + (m.vh - nextBottom).toFixed(0) + 'px'
                + (m.side && m.side.rendered ? '  左パネルの予約ボタン 開いた直後=' + (m.side.shown ? '見える' : '見えない') + '・過ぎた後=' + (m.side.past ? '見える' : '見えない') : ''));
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
