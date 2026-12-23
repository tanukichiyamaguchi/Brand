#!/usr/bin/env node
/**
 * ファーストビューの検査。ファーストビューが、決めた型と決まりのとおりになっているかを確かめる。
 * 問題が1件でもあれば終了コード1で終わる。
 *
 * 決まり（2026年12月のオーナーの指示。css/lp.css の「FV」）
 *   - 型は「権威 → コンセプト → ベネフィット」。上から、見出し → 権威の印3つ → 写真とデザインノート → ベネフィット3つ
 *   - その下に、クーポンへつながる予約ボタンを1つ置く（すぐに予約したい人が、最初の画面から進めるように。12/23 の指示）。
 *     押すと、ホットペッパービューティーのクーポンの一覧が、新しいタブで開く（ほかの予約ボタンの行き先は tools/check-guide.js が確かめる）
 *   - 価格は、ファーストビューに書かない（12/17 の指示。価格は、ページの後半と、押した先のクーポンの一覧で分かる）
 *   - 注記（口コミの時点・持続や効果の個人差）は、ファーストビューに置かない（12/23 の指示。同じ内容は、本文と「サロン情報」に書いてある）
 *   - 「※画像はイメージです」は、ファーストビューにも、ページのほかの所にも書かない（12/23 の指示）。
 *     スワイプ比較は、AIで作った2枚を「Before」「After」として見せているので、すぐ下の「仕上がりのイメージです。仕上がりには個人差があります。」は残す（IMAGE_GUIDE.md）
 *   - 開いた瞬間から、すべて見えている。後から現れる演出・開く時の演出を入れない。外のサイトの書体を読み込まない（待たせないため。12/23 の指示）
 *
 * 確かめること（どの画面でも）
 *   - ファーストビューの中に、価格（¥・円・OFF・割引など）の文字と、消した注記の文字（「時点」「個人差」「イメージ」）がないこと
 *   - ページのどこにも「画像はイメージです」がないこと。スワイプ比較の下に、仕上がりのイメージであることと個人差の注記があること
 *   - ファーストビューの中のリンクが、キャンペーンの帯（期間中だけ）・クーポンへつながるボタン（ホットペッパーのクーポンの一覧）・
 *     続きへ送る一文（#about）の順で、それだけであること（塗りのボタンは、クーポンへつながるボタンの1つだけ）
 *   - 開いた直後の画面に見えている予約のリンクは、ヘッダーの「予約する」（塗りのボタンでない）・クーポンへつながるボタン・
 *     パソコンの左パネルだけであること
 *     （追従のボタンは、ファーストビューを過ぎてから出る）
 *   - 権威の印とベネフィットが3つずつあり、どれも1行に収まっていること。見出し・ボタンの文字・続きへ送る一文も、はみ出していないこと
 *   - 上から決めた順に並んでいること。「女性専用」の印が見えていること
 *   - 権威の印の口コミの数字が、下の「サロン情報」の口コミの行と同じであること。その行に、いつの数字か（「2026年12月時点」の形）が書いてあること
 *   - キャンペーンの枠（#bf・#xmas）が、「眉とまつ毛のセット」の後、「メニュー・料金」の前にあること。帯の移動先が見えていること
 *   - ファーストビューの中身が、ファーストビューの外（次の章）へはみ出していないこと、横スクロールが出ないこと
 *   - デザインノートが、権威の印・ベネフィットの帯に重ならず、写真の中に収まっていること
 *   スマホ（下の PHONES。Playwright 1.63 の機種データにある「ブラウザで見えている部分」の大きさ）
 *     - ボタンの下の1行（女性専用・当日予約OK／その理由を、順に見る）まで、開いた直後の画面の中にあること（その下の余白が大きすぎないこと）
 *     - ボタンの下の1行の高さが 20px のままであること（css/lp.css の --fv-rest の前提）
 *     - 写真の高さが 100px 以上、本来の高さ（横幅 × 2/3）以下であること
 *     - 写真とリングは 3:2 のままで、写真の 58.6% の所（目元）が、写真の枠の 58.6% の所にあること
 *     - 流れるタグの帯を出していないこと
 *   低い画面（SHORT）… 写真が 100px で止まり、中身が次の章へはみ出さないこと。止まった時は、ボタンの下の1行までは収まらなくてよい。
 *     幅 360px 以上（iPhone SE など）では、クーポンへつながるボタンまでは、必ず開いた直後の画面の中にあること
 *   タブレット・パソコン（WIDE）… タグの帯が見えていて、写真が 3:2 であること
 *   パソコン … 左パネルの予約ボタンが、開いた直後から見えていること（中央の列のボタンは、画面の下に隠れるため）
 *   速さ（スマホの1つの大きさで、動きを止めずに確かめる）
 *     - 読み込んだ直後に、ファーストビューのどの部分も透けていないこと。1回だけ動く演出が、ファーストビューとヘッダーにないこと
 *     - Google Fonts など、外のサイトの書体を読み込んでいないこと
 *     - 開いた時に読み込む写真と書体の合計が、MAX_KB 以下であること（近づいた時に読み込む写真は除く）
 * どれも、ブラックフライデー（12/10）・クリスマスキャンペーン（12/20）・期間後（1/5）の3つの時刻で確かめる（ブラウザの時計を止める）。
 * 期間中は、時刻に合った帯（12/15 まではブラックフライデー、12/16 からはクリスマス）だけが見えていること、
 * スマホではその帯の高さが 40px であること（css/xmas.css の --fv-xb：帯 40px ＋ 下の余白 8px の前提）も確かめる。
 *
 * 実機のブラウザ（Safari・Chrome・アプリの中のブラウザ）では、アドレスバーなどの大きさで、見えている部分の高さが
 * この検査と数 px〜数十 px 違うことがある。ここで確かめられるのは Chromium で、機種データの大きさにした時だけ。
 *
 * 必要なもの: Node.js と Playwright（Chromium）。クラウド環境には導入済み。
 * 使い方    : node tools/check-fv.js            … すべての画面
 *             node tools/check-fv.js 393,768    … 幅を指定（いくつかに分けて、同時に走らせると早い）
 * 外への通信は、すべて止めている。
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.xml': 'application/xml', '.txt': 'text/plain' };
const FONT_HOSTS = /^https:\/\/(fonts\.(googleapis|gstatic)\.com|use\.typekit\.net|[^/]*fontplus\.jp)\//;
const MIN_PHOTO = 100;   /* css/lp.css の「スマホ：ファーストビュー」の写真の最低の高さ */
const EYE = 0.586;       /* 写真の目元の位置（高さの割合）。リングの中心 */
const MAX_ROOM = 12;     /* スマホで、写真を画面に合わせて低くしている時の、ボタンの下の1行と画面の下の端との間の上限（css/lp.css の --fv-rest では 8px） */
const MAX_KB = 300;      /* 開いた時に読み込む、写真と書体の合計の上限（2026年12月23日は 約230KB） */
/* 予約のリンク先（ホットペッパーと、LINE の友だち追加） */
const BOOK_HOSTS = ['beauty.hotpepper.jp', 's.lmes.jp', 'lin.ee'];
/* クーポンへつながるボタンと、その行き先（ホットペッパービューティーの、この店のクーポンの一覧） */
const CTA = '.fv__cta', CTA_HREF = 'https://beauty.hotpepper.jp/kr/slnH000797013/coupon/';
/* ファーストビューに書かない、価格の文字 */
const PRICE = /[¥￥]|[0-9０-９][0-9０-９,，.]*\s*円|[%％]\s*(OFF|オフ|引)|OFF|オフ|半額|割引|円引/;
/* ファーストビューに置かない、注記の文字 */
const FINE = /時点|個人差|イメージ/;
/* 上から並ぶ順 */
const ORDER = [['.fv__lead', '見出しの上の一文'], ['.fv__h1 .l1', '見出しの1行目'], ['.fv__h1 .l2', '見出しの2行目'], ['.fv__proof', '権威の印'], ['.fv__stage', '写真'],
    ['.fv__gain', 'ベネフィットの帯'], [CTA, 'クーポンへつながるボタン'], ['.fv__foot', '女性専用・当日予約OK と、続きへ送る一文の行']];

/* [名前, 幅, 高さ, 画素の倍率]。高さは、アドレスバーなどを除いた「見えている部分」 */
const PHONES = [
    ['iPhone 13 mini', 375, 629, 3], ['iPhone 16e・17e', 390, 651, 3], ['iPhone 15・16', 393, 659, 3], ['iPhone 12・13・14', 390, 664, 3],
    ['iPhone 17・16 Pro', 402, 681, 3], ['iPhone 11', 414, 715, 2], ['iPhone Air', 420, 719, 3], ['iPhone 15 Plus・16 Plus', 430, 739, 3],
    ['iPhone 17 Pro Max', 440, 763, 3], ['Pixel 9・10', 360, 732, 3], ['Galaxy Z Flip 7', 360, 764, 3], ['Galaxy S24', 360, 780, 3],
    ['Pixel 8', 412, 839, 2.625], ['Pixel 10 Pro XL', 448, 921, 3]
];
const SHORT = [['iPhone SE', 375, 553, 2], ['低い画面 320×480', 320, 480, 2]];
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
    /* 文字そのものの右端と、行の数（中の箱の幅に引きずられないよう、文字の節だけを測る） */
    const glyphs = el => {
        const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let right = -Infinity; const mids = [];
        while (w.nextNode()) {
            if (!w.currentNode.nodeValue.trim()) { continue; }
            const r = document.createRange(); r.selectNodeContents(w.currentNode);
            Array.from(r.getClientRects()).filter(b => b.width > 1).forEach(b => { right = Math.max(right, b.right); const m = b.top + b.height / 2; if (!mids.some(t => Math.abs(t - m) < b.height * 0.4)) { mids.push(m); } });
        }
        return { right, lines: mids.length };
    };
    /* 内側（余白を除いた所）の左右 */
    const inner = el => { const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); return { left: b.left + parseFloat(cs.paddingLeft), right: b.right - parseFloat(cs.paddingRight) }; };
    const fv = q('.fv'); const stage = q('.fv__stage'); const zoom = q('.fv__zoom'); const pic = q('.fv__pic');
    const assure = q('.fv .assure'); const note = q('.fv .note'); const next = q('.fv__next');
    const top = q('.fv__top');
    /* ファーストビューの中で一番下にある、見えている部分（次の章へはみ出していないかを見る） */
    let lowest = 0;
    qa('*', fv).forEach(el => { if (shown(el) && !el.closest('.fv__zoom')) { lowest = Math.max(lowest, el.getBoundingClientRect().bottom); } });
    /* 3つ並びの印（権威の印・ベネフィット）：それぞれの枠の幅と、中の文字の幅 */
    const cells = sel => qa(sel + ' > li').map(li => {
        const small = li.querySelector('small'); const b = li.querySelector('b');
        return { shown: shown(li), cell: li.getBoundingClientRect().width, text: text(li), small: small ? ink(small).width : -1, b: b ? ink(b).width : -1,
            lines: [small, b].map(el => (el ? Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)) : 0)) };
    });
    /* ページ内リンク（#…）の移動先。ほかのページへのリンクなら null */
    const destOf = el => { const h = el.getAttribute('href') || ''; return h.length > 1 && h.charAt(0) === '#' ? document.getElementById(h.slice(1)) : null; };
    const vw = window.innerWidth; const vh = window.innerHeight;
    const inView = el => { const b = el.getBoundingClientRect(); return b.bottom > 0 && b.top < vh && b.right > 0 && b.left < vw; };
    const access = q('#access');
    const side = q('.side--l .btn--book');
    const hd = q('.hd__cta'); const cta = q(arg.cta);
    const filled = el => { const cs = getComputedStyle(el); return cs.backgroundImage !== 'none' || !/^(rgba\(0, 0, 0, 0\)|transparent)$/.test(cs.backgroundColor); };
    const nextSection = (() => { let el = fv.nextElementSibling; while (el && el.tagName !== 'SECTION') { el = el.nextElementSibling; } return el ? '#' + el.id : ''; })();
    const before = (a, b) => !!a && !!b && !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    return {
        vw, vh,
        overflowX: document.documentElement.scrollWidth - window.innerWidth,
        xmas: document.documentElement.classList.contains('is-xmas'),
        bf: document.documentElement.classList.contains('is-bf'),
        bars: qa('.fv .xbar').filter(shown).map(el => ({ href: el.getAttribute('href'), height: el.getBoundingClientRect().height, mb: parseFloat(getComputedStyle(el).marginBottom), target: shown(destOf(el)) })),
        tags: shown(q('.tags')), only: shown(q('.fv .assure__only')),
        assureText: text(assure),
        assure: shown(assure) ? box(assure) : null,
        fv: box(fv), lowest,
        fvText: fv.innerText,
        /* 消した注記が残っている所（ファーストビューの外も。見えていないものも含む）と、スワイプ比較の下の注記 */
        imageNotes: qa('body *').filter(el => !el.closest('script, style') && Array.from(el.childNodes).some(n => n.nodeType === 3 && /画像はイメージ/.test(n.nodeValue))).map(text),
        baNote: shown(q('#ba .note-s')) ? text(q('#ba .note-s')) : '',
        /* ファーストビューの中のリンク（見えているもの） */
        links: qa('a[href]', fv).filter(shown).map(a => ({ href: a.getAttribute('href'), host: a.hostname, cls: a.className })),
        /* 開いた直後の画面に見えている、予約のリンク */
        bookAtTop: qa('a[href]').filter(a => arg.hosts.includes(a.hostname) && shown(a) && inView(a)).map(a => ({ cls: a.className, text: text(a).slice(0, 24), ok: a === hd || a === cta || !!a.closest('.side--l') })),
        hd: hd ? { shown: shown(hd), filled: filled(hd) } : null,
        /* クーポンへつながるボタン */
        cta: cta ? { shown: shown(cta), box: box(cta), href: cta.getAttribute('href'), opens: cta.hasAttribute('data-guide-open'), tab: cta.target === '_blank' && /(^|\s)noopener(\s|$)/.test(cta.rel),
            text: text(cta), filled: filled(cta), over: glyphs(cta.querySelector('.btn__txt')).right - cta.querySelector('.btn__arrow').getBoundingClientRect().left, lines: glyphs(cta.querySelector('.btn__txt')).lines,
            wide: box(cta).width / (inner(fv).right - inner(fv).left) } : null,
        /* ファーストビューの中の塗りのボタン（.btn）の数 */
        filledCount: qa('.btn, button', fv).filter(el => shown(el) && filled(el)).length,
        order: arg.order.map(([sel]) => { const el = q(sel); return shown(el) ? box(el).top : null; }),
        proof: cells('.fv__proof'), gain: cells('.fv__gain'),
        /* 見出しの2行が、カードの内側の幅に収まっているか */
        heads: ['.fv__lead', '.fv__h1 .l1 > span', '.fv__h1 .l2 > span'].map(sel => { const el = q(sel); return el && top ? ink(el).right - inner(top).right : null; }),
        foot: shown(q('.fv__foot')) ? box(q('.fv__foot')) : null,
        next: next ? { shown: shown(next), box: box(next), tap: Math.max(box(next).height, parseFloat(getComputedStyle(next, '::after').height) || 0), href: next.getAttribute('href'), text: text(next), over: box(next).width - (inner(fv).right - inner(fv).left) } : null,
        nextSection,
        campaignPlace: ['#bf', '#xmas'].map(id => ({ id, ok: before(q('#set-recommend'), q(id)) && before(q(id), q('#menu')) && !fv.contains(q(id)) })),
        rating: {
            proof: text(q('.fv__proof')),
            access: access ? (/Googleの口コミ\s*★\s*([0-9.]+)（([0-9,]+件以上)・([0-9]+年[0-9]+月)時点）/.exec(text(access)) || []).slice(1) : []
        },
        stage: box(stage),
        pic: { top: pic.offsetTop, height: pic.offsetHeight, width: pic.offsetWidth }, zoomH: zoom.offsetHeight,
        note: shown(note) ? {
            proof: hit(box(note), box(q('.fv__proof'))), gain: hit(box(note), box(q('.fv__gain'))),
            out: Math.max(box(note).bottom - box(stage).bottom, box(stage).top - box(note).top, box(note).right - box(stage).right)
        } : null,
        side: side ? { rendered: side.getClientRects().length > 0, shown: shown(side) } : null
    };
}

(async () => {
    const server = await serve();
    const base = 'http://127.0.0.1:' + server.address().port + '/';
    const browser = await chromium.launch();
    const problems = [];

    async function open([name, w, h, dpr], time) {
        const ctx = await browser.newContext({
            viewport: { width: w, height: h }, deviceScaleFactor: dpr, isMobile: w <= 480, hasTouch: w < 800,
            reducedMotion: 'reduce'   /* 入場の動きを止め、動きの途中の位置ではなく、止まった時の位置を測る */
        });
        await ctx.clock.setFixedTime(time);
        await ctx.route(u => !u.href.startsWith(base), r => r.abort());
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', e => errors.push(String(e).slice(0, 160)));
        await page.goto(base + 'index.html', { waitUntil: 'load' });
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(400);
        const m = await page.evaluate(measure, { hosts: BOOK_HOSTS, order: ORDER, cta: CTA });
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

            /* 決まり：価格を書かない。クーポンへつながるボタンを1つだけ置く */
            const price = PRICE.exec(m.fvText);
            if (price) { ng('ファーストビューに価格の文字がある（「' + m.fvText.slice(Math.max(0, price.index - 12), price.index + 14).replace(/\s+/g, ' ') + '」）'); }
            const fine = FINE.exec(m.fvText);
            if (fine) { ng('ファーストビューに注記の文字がある（「' + m.fvText.slice(Math.max(0, fine.index - 12), fine.index + 14).replace(/\s+/g, ' ') + '」）'); }
            m.imageNotes.forEach(t => ng('「画像はイメージです」がページに残っている（「' + t + '」）'));
            if (!/仕上がりのイメージです/.test(m.baNote) || !/個人差があります/.test(m.baNote)) { ng('スワイプ比較の下に、「※画像は仕上がりのイメージです。仕上がりには個人差があります。」がない（「' + m.baNote + '」）'); }
            const wantLinks = wantBars.concat([CTA_HREF, '#about']);
            if (m.links.map(a => a.href).join() !== wantLinks.join()) { ng('ファーストビューの中のリンクが、キャンペーンの帯・クーポンへつながるボタン・続きへ送る一文だけでない（' + m.links.map(a => a.href).join(', ') + '）'); }
            if (!m.cta || !m.cta.shown) { ng('クーポンへつながるボタンが見えない'); }
            else {
                if (m.cta.href !== CTA_HREF || m.cta.opens) { ng('クーポンへつながるボタンが、ホットペッパーのクーポンの一覧（' + CTA_HREF + '）を直接開かない（' + m.cta.href + (m.cta.opens ? '・data-guide-open' : '') + '）'); }
                if (!m.cta.tab) { ng('クーポンへつながるボタンが、新しいタブ（target="_blank" rel="noopener"）で開かない'); }
                if (!m.cta.filled || m.filledCount !== 1) { ng('ファーストビューの塗りのボタンが1つだけでない（' + m.filledCount + ' つ）'); }
                if (!m.cta.text.includes('クーポン') || !m.cta.text.includes('ホットペッパー')) { ng('ボタンの文字に「クーポン」と、行き先の「ホットペッパー」がない（' + m.cta.text + '）'); }
                if (m.cta.box.height < 48 - 0.5 || m.cta.wide < 0.95) { ng('クーポンへつながるボタンが小さい（高さ ' + m.cta.box.height.toFixed(1) + 'px・幅 ' + (m.cta.wide * 100).toFixed(0) + '%）'); }
                if (m.cta.over > 0) { ng('クーポンへつながるボタンの文字が、右の矢印に重なる（' + m.cta.over.toFixed(1) + 'px）'); }
                if (m.cta.lines !== 2) { ng('クーポンへつながるボタンの文字が2行（小さい字と太い字）でない（' + m.cta.lines + ' 行）'); }
            }
            m.bookAtTop.filter(a => !a.ok).forEach(a => ng('開いた直後の画面に、ヘッダー・クーポンへつながるボタン・左パネルのほかの予約のリンクが見えている（' + a.cls + '「' + a.text + '」）'));
            if (!m.hd || !m.hd.shown) { ng('ヘッダーの「予約する」が見えない'); }
            else if (m.hd.filled) { ng('ヘッダーの「予約する」が塗りのボタンになっている（最初の画面の塗りのボタンは、クーポンへつながるボタンだけにする）'); }
            if (m.side && m.side.rendered && !m.side.shown) { ng('左パネルの予約ボタンが、開いた直後に見えない'); }

            /* 型：権威 → コンセプト → ベネフィット → クーポンへつながるボタン → 続きへ送る一文 */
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
            if (!m.next || !m.next.shown) { ng('続きへ送る一文が見えない'); }
            else {
                if (m.next.href !== '#about' || m.nextSection !== '#about') { ng('続きへ送る一文の移動先が、ファーストビューの次の章（サロンについて）でない（' + m.next.href + ' / 次の章 ' + m.nextSection + '）'); }
                if (m.next.over > 0.5) { ng('続きへ送る一文が、画面の幅からはみ出す（' + m.next.over.toFixed(1) + 'px）'); }
                if (m.next.tap < 44 - 0.5) { ng('続きへ送る一文の、押せる高さが 44px より低い（' + m.next.tap.toFixed(1) + 'px）'); }
            }
            if (!m.only) { ng('「女性専用」の印が見えない'); }
            if (m.assureText !== '女性専用・当日予約OK') { ng('ボタンの下の案内が「女性専用・当日予約OK」でない（' + JSON.stringify(m.assureText) + '）'); }
            m.campaignPlace.filter(c => !c.ok).forEach(c => ng('キャンペーンの枠（' + c.id + '）が、「眉とまつ毛のセット」の後・「メニュー・料金」の前にない'));
            /* 口コミの数字は、下の「サロン情報」と同じにする */
            const [star, count] = m.rating.access;
            if (!star) { ng('「サロン情報」の口コミの行が読み取れない（「Googleの口コミ ★4.9（100件以上・2026年12月時点）」の形のはず）'); }
            else {
                if (!m.rating.proof.includes('★' + star) || !m.rating.proof.includes(count)) { ng('権威の印の口コミの数字が、「サロン情報」（★' + star + '・' + count + '）と違う（' + m.rating.proof + '）'); }
            }

            if (kind === 'wide') {
                if (!m.tags) { ng('流れるタグの帯が見えない'); }
                if (Math.abs(m.stage.height - natural) > 1) { ng('写真が 3:2 でない（' + m.stage.height.toFixed(1) + 'px、本来は ' + natural.toFixed(1) + 'px）'); }
            } else {
                if (m.tags) { ng('流れるタグの帯が見えている'); }
                if (!m.assure) { ng('「女性専用・当日予約OK」が見えない'); }
                if (m.foot && Math.abs(m.foot.height - 20) > 0.5) { ng('ボタンの下の1行（女性専用・当日予約OK／その理由を、順に見る）の高さが 20px でない（' + m.foot.height.toFixed(1) + 'px）'); }
                if (m.stage.height < MIN_PHOTO - 0.5) { ng('写真が ' + MIN_PHOTO + 'px より低い（' + m.stage.height.toFixed(1) + 'px）'); }
                if (m.stage.height > natural + 0.5) { ng('写真が本来の高さより高い（' + m.stage.height.toFixed(1) + 'px）'); }
                if (Math.abs(m.pic.height - m.pic.width * 2 / 3) > 1) { ng('写真とリングが 3:2 でない（' + m.pic.width + '×' + m.pic.height + '）'); }
                const eyeGap = (m.pic.top + EYE * m.pic.height) - EYE * m.zoomH;
                if (Math.abs(eyeGap) > 1) { ng('目元の位置がずれている（' + eyeGap.toFixed(1) + 'px）'); }
                /* 写真が最低の高さで止まった時だけ、ボタンの下の1行は、画面の下に出てもよい（どの機種でも、クーポンへつながるボタンまでは画面の中） */
                const stopped = kind === 'short' && Math.abs(m.stage.height - MIN_PHOTO) <= 0.5;
                if (width >= 360 && m.cta && m.cta.box.bottom > m.vh + 0.5) { ng('クーポンへつながるボタンが画面の下にはみ出す（' + (m.cta.box.bottom - m.vh).toFixed(1) + 'px）'); }
                if (!stopped && m.foot && m.foot.bottom > m.vh + 0.5) { ng('ボタンの下の1行が画面の下にはみ出す（' + (m.foot.bottom - m.vh).toFixed(1) + 'px）'); }
                /* 写真を画面に合わせて低くしている時は、ボタンの下の1行と画面の下の端との間が --fv-rest で決めた 8px 前後になる。大きい時は --fv-rest が実際より大きい */
                if (m.foot && m.stage.height > MIN_PHOTO + 0.5 && m.stage.height < natural - 0.5 && m.vh - m.foot.bottom > MAX_ROOM) { ng('写真を低くしているのに、ボタンの下の1行の下が ' + (m.vh - m.foot.bottom).toFixed(1) + 'px 空いている（css/lp.css の --fv-rest が実際の高さより大きい）'); }
            }
            if (m.lowest > m.fv.bottom + 0.5) { ng('ファーストビューの中身が次の章へはみ出す（' + (m.lowest - m.fv.bottom).toFixed(1) + 'px）'); }
            if (!m.note) { ng('デザインノートが見えない'); }
            else {
                if (m.note.proof) { ng('デザインノートが権威の印に重なる'); }
                if (m.note.gain) { ng('デザインノートがベネフィットの帯に重なる'); }
                if (m.note.out > 0.5) { ng('デザインノートが写真の外へはみ出す（' + m.note.out.toFixed(1) + 'px）'); }
            }
            const at = b => (b ? b.bottom.toFixed(0) : '—').padStart(4);
            console.log('  ' + pad(name, 24) + String(m.vw).padStart(4) + '×' + String(m.vh).padEnd(5)
                + ' 写真 ' + m.stage.height.toFixed(0).padStart(3) + 'px'
                + '  ボタンの下端 ' + at(m.cta && m.cta.box) + '  その下の1行の下端 ' + at(m.foot)
                + '  画面の下まで ' + (m.foot ? (m.vh - m.foot.bottom).toFixed(0) : '—') + 'px'
                + (m.side && m.side.rendered ? '  左パネルの予約ボタン=' + (m.side.shown ? '見える' : '見えない') : ''));
        }
    }

    /* 速さ：動きを止めずに開き、読み込んだ直後の様子を見る（スマホの1つの大きさで） */
    if (!only || only.includes(390)) {
        const ctx = await browser.newContext({ viewport: { width: 390, height: 664 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
        const outside = [], files = [];
        ctx.on('request', r => { if (FONT_HOSTS.test(r.url())) { outside.push(r.url().slice(0, 90)); } });
        await ctx.route(u => !u.href.startsWith(base), r => r.abort());
        const page = await ctx.newPage();
        page.on('response', r => { if (/\.(webp|jpe?g|png|avif|woff2?|mp4)(\?|$)/.test(r.url())) { files.push({ url: r.url(), size: r.body().then(b => b.length, () => 0) }); } });
        await page.goto(base + 'index.html', { waitUntil: 'domcontentloaded' });
        const early = await page.evaluate(() => {
            const seen = el => { let o = 1; for (let n = el; n && n.nodeType === 1; n = n.parentElement) { const c = getComputedStyle(n); if (c.visibility === 'hidden') { return 0; } o *= parseFloat(c.opacity); } return o; };
            const name = el => el.tagName.toLowerCase() + (el.className && el.className.baseVal === undefined ? '.' + String(el.className).trim().split(/\s+/).join('.') : '');
            const all = Array.from(document.querySelectorAll('.hd, .hd *, .fv, .fv *')).filter(el => el.getClientRects().length > 0);
            /* 半分より薄い文字・写真・ボタンは、後から現れる演出の途中とみなす（もともと少しだけ薄くしている小さい字は、0.8 以上） */
            const faint = all.filter(el => seen(el) < 0.5 && (el.textContent.trim() || el.matches('img, svg, a, button'))).map(name);
            const moves = document.getAnimations().filter(a => { const t = a.effect && a.effect.target; return t && t.closest('.hd, .fv') && a.effect.getComputedTiming().iterations !== Infinity; }).map(a => (a.animationName || a.transitionProperty) + ' … ' + name(a.effect.target));
            return { faint: Array.from(new Set(faint)).slice(0, 6), moves: Array.from(new Set(moves)).slice(0, 6) };
        });
        await page.waitForLoadState('load'); await page.evaluate(() => document.fonts.ready.then(() => 1)); await Promise.all(files.map(x => x.size));
        /* 近づいた時に読み込む写真（loading="lazy"）は数えない（どこまで先に読むかは、ブラウザと回線で変わる） */
        const lazy = await page.evaluate(() => Array.from(document.querySelectorAll('img[loading="lazy"]')).map(i => i.src));
        await ctx.close();
        let bytes = 0; const list = [];
        for (const x of files) { if (lazy.includes(x.url)) { continue; } const n = await x.size; bytes += n; list.push(x.url.split('/').pop() + ' ' + Math.round(n / 1024) + 'KB'); }
        const kb = Math.round(bytes / 1024);
        console.log('== 速さ ==\n  開いた時に読み込む写真と書体 ' + kb + 'KB（' + list.sort().join('、') + '）');
        if (early.faint.length) { problems.push('速さ: 読み込んだ直後に、まだ見えていない所がある（' + early.faint.join('、') + '）'); }
        if (early.moves.length) { problems.push('速さ: ファーストビューかヘッダーに、開く時の演出がある（' + early.moves.join('、') + '）'); }
        if (outside.length) { problems.push('速さ: 外のサイトの書体を読み込んでいる（' + outside[0] + '）'); }
        if (kb > MAX_KB) { problems.push('速さ: 開いた時に読み込む写真と書体が ' + MAX_KB + 'KB より多い（' + kb + 'KB）'); }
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
