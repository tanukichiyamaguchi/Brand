#!/usr/bin/env node
/**
 * 期間限定キャンペーン（2026年12月31日 23:59 まで）の検査。ブラウザの時計を決めた時刻に止めてページを開き、次を確かめる。
 * 12月15日 23:59 まではブラックフライデー、12月16日 0:00 からはクリスマスキャンペーンの名前と見た目で出す（中身は、期限の日付のほかは同じ。CAMPAIGN.md）。
 * 問題が1件でもあれば終了コード1で終わる。
 *   時刻ごとの表示（index.html の html 要素の data-bf-end・data-xmas-end で切り替わること）
 *     ブラックフライデー（12/10）・その終わる直前（12/15 23:59:59）
 *         … ブラックフライデーの帯と枠だけが見え、クリスマスの帯と枠は見えない。メニューの期間中の初回価格が見えている
 *     クリスマスに切り替わった直後（12/16 0:00）・終わる直前（12/31 23:59:59）・ブラックフライデーの間に ?preview=xmas
 *         … クリスマスの帯と枠だけが見え、ブラックフライデーの帯と枠は見えない。メニューの期間中の初回価格が見えている
 *     終わった直後（1/1 0:00）・?preview=after（ブラックフライデーの間・クリスマスの間）・期間後に ?preview=xmas
 *         … どちらの帯と枠も、終わった価格も一つも見えない。初回クーポンはホットペッパーで確かめる案内が見えている
 *     ファーストビューの通常の「初めての方限定クーポン」（平日の価格の書き方）は、どの時刻でも見えない
 *     JavaScript が動かない時 … 期間を判定できないので、期間後と同じ表示（終わった価格を一つも出さない）
 *     見えている方の枠が、その名前（「ブラックフライデーキャンペーン」「クリスマスキャンペーン」）の領域として読み上げられること
 *   開いたままの切り替え（再読み込みしなくても、表示が変わること）
 *     12/15 23:59:50 に開いたまま、12/16 0:00 を迎えた時（ブラックフライデー → クリスマス）。そのまま開いていて 1/1 を過ぎた時（→ 期間後）
 *     12/31 23:59:50 に開いたまま、1/1 0:00 を迎えた時（クリスマス → 期間後）
 *     12/10 に開いたタブへ 12/20 に戻った時（→ クリスマス）、12/28 や 12/10 に開いたタブへ 1/5 に戻った時（→ 期間後）
 *     （タブの切り替え＝visibilitychange、「戻る」＝pageshow）
 *   2つの枠の中身が、期限の日付のほかは同じこと（ブラックフライデーとクリスマスは、名前と見た目と期限の日付だけが違う。オーナーの決定）
 *     初回価格・店販の箱の文字、期間、リンク先、帯の期限の文字が、日付（ブラックフライデーは 12/15（火）、クリスマスは 12/31（木））のほかは同じ。
 *     名前（帯・見出し・英字）がそれぞれ正しい
 *   書いてある数字が正しいこと
 *     初回価格: 割引率 =「1 − キャンペーン価格 ÷ 通常価格」の小数点以下切り捨て（実際より大きく見せない）。「※土日祝は＋500円」が付いている
 *     店販    : 10%OFF の価格 = 通常価格 × 0.9（1円単位でちょうど割り切れる）。「3点以上のご購入で1,500円OFF」がある
 *     期間    : 書いてある「12月15日（火）」「12/15（火）」「12月31日（木）」「12/31（木）」の曜日が正しい。data-xmas-end が 12月31日の翌日 0:00、
 *               data-bf-end が 12月15日の翌日 0:00（どちらも日本時間）
 *   期間中のページに「平日」と書いていないこと（土日祝の差は「＋500円」と書く、とオーナーが決めた）
 *   期限の日付（12/9 のオーナーの決定）
 *     ブラックフライデーの間は、帯の2行目・枠の期間・予約ボタン・店販の注意書き・メニューの初回価格2つの期限が「12/15（火）」「12月15日（火）」で、
 *     ページのどこにも「12/31」「12月31日」が見えないこと。クリスマスの間は、同じ場所が「12/31（木）」「12月31日（木）」で、
 *     「12/15」「12月15日」が見えないこと。開いたまま 12/16 0:00 を迎えた時も、再読み込みしなくても期限の日付が変わること
 *   ブラックフライデーが終わるまでの残り（カウントダウン。12/9 のオーナーの決定）
 *     ブラックフライデーの間は、帯と枠の両方に、data-bf-end までの残りが正しい文字で出ること（COUNTDOWN の時刻ごと。「あと○日○時間」、
 *     最後の1日は「あと○時間」、最後の1時間は「あと○分」。分の単位で切り上げるので、最後の1分は「あと1分」）。
 *     帯の残りは読み上げず（aria-hidden）、枠の残りは読み上げる。どちらも aria-live の中に置かない（1分ごとに読み上げられないように）
 *     開いたままでも、1分ごと（10分続けても）・時間や日の数字が変わる時・最後の1日や最後の1時間に入った時に書き直されること。
 *     前に開いたタブへ戻った時も書き直されること（タブの切り替え・「戻る」）
 *     ページの読み込みの途中（帯まで届いた所で止めた時）でも、帯の残りが空でないこと（読み込みが終わるのを待たずに書く）
 *     クリスマス・期間後・?preview の時と、JavaScript が動かない時は、残りが見えないこと
 *   帯と枠の文字が、枠からはみ出したり割引率の飾りに重なったりしないこと。見出しが2行のままであること（320・390・1366px、両方の名前で）
 *     ブラックフライデーの帯の1行目（英字と残り）が1行で、右の矢印に重ならないこと。枠の残りが「ブラックフライデー終了まで」と「あと○日○時間」の2行であること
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
const BF_END_ATTR = (HTML.match(/data-bf-end="([^"]+)"/) || [])[1];
const BF_END = Date.parse(BF_END_ATTR);
const jst = s => new Date(s + '+09:00');
/* mode … bf（ブラックフライデー）・xmas（クリスマス）・after（期間後） */
const CASES = [
    { name: 'ブラックフライデー（12/10 12:00）', time: jst('2026-12-10T12:00:00'), query: '', mode: 'bf', cd: 'あと5日12時間' },
    { name: 'ブラックフライデーの終わる直前（12/15 23:59:59）', time: jst('2026-12-15T23:59:59'), query: '', mode: 'bf', cd: 'あと1分' },
    { name: 'クリスマスに切り替わった直後（12/16 0:00）', time: jst('2026-12-16T00:00:00'), query: '', mode: 'xmas' },
    { name: '終わる直前（12/31 23:59:59）', time: jst('2026-12-31T23:59:59'), query: '', mode: 'xmas' },
    { name: '終わった直後（1/1 0:00）', time: jst('2027-01-01T00:00:00'), query: '', mode: 'after' },
    { name: 'ブラックフライデーの間に ?preview=xmas', time: jst('2026-12-10T12:00:00'), query: '?preview=xmas', mode: 'xmas' },
    { name: 'ブラックフライデーの間に ?preview=after', time: jst('2026-12-10T12:00:00'), query: '?preview=after', mode: 'after' },
    { name: 'クリスマスの間に ?preview=after', time: jst('2026-12-20T12:00:00'), query: '?preview=after', mode: 'after' },
    { name: '期間後に ?preview=xmas', time: jst('2027-01-05T12:00:00'), query: '?preview=xmas', mode: 'after' },
    { name: 'JavaScript が動かない時', time: null, query: '', mode: 'after', noJs: true }
];
/* ブラックフライデーが終わる（data-bf-end = 12/16 0:00）までの残り：時刻（日本時間）と、帯と枠に出るはずの文字。
   分の単位で切り上げてから「○日○時間」「○時間」「○分」にする（最後の1分は「あと1分」。「あと0分」とは出さない）。
   切り上げなので、時間と日の数字は、ちょうどの時刻から1分たった時に変わる（10:00:30 はまだ「あと14時間」、10:01:00 から「あと13時間」） */
const COUNTDOWN = [
    ['2026-12-08T00:00:00', 'あと8日0時間'],
    ['2026-12-09T00:30:00', 'あと6日23時間'],
    ['2026-12-09T09:15:00', 'あと6日14時間'],
    ['2026-12-10T12:00:00', 'あと5日12時間'],
    ['2026-12-14T23:59:30', 'あと1日0時間'],
    ['2026-12-15T00:00:30', 'あと1日0時間'],
    ['2026-12-15T00:01:00', 'あと23時間'],
    ['2026-12-15T10:00:00', 'あと14時間'],
    ['2026-12-15T10:00:30', 'あと14時間'],
    ['2026-12-15T10:01:00', 'あと13時間'],
    ['2026-12-15T23:00:00', 'あと1時間'],
    ['2026-12-15T23:00:01', 'あと1時間'],
    ['2026-12-15T23:01:00', 'あと59分'],
    ['2026-12-15T23:25:00', 'あと35分'],
    ['2026-12-15T23:59:00', 'あと1分'],
    ['2026-12-15T23:59:59', 'あと1分']
];
const BAR = { bf: ['#bf'], xmas: ['#xmas'], after: [] };
/* 時刻ごとの、ページのどこにも見えてはいけない名前（クリスマスの間は、ブラックフライデーの残りの「終了まで」も） */
const OTHER_NAME = { bf: ['クリスマス', 'Merry Christmas'], xmas: ['ブラックフライデー', 'Black Friday', '終了まで'] };
/* 期間後は、ページのどこにも見えてはいけない文字（終わった価格と、キャンペーンの言葉）。
   ¥9,900 はハリウッドブロウリフトの通常料金と同じ額なので入れない */
const GONE = ['¥4,400', '¥4,900', '¥7,980', '¥8,500', '¥5,445', '¥3,861', '1,500円OFF', 'クリスマス', 'Merry Christmas', 'ブラックフライデー', 'Black Friday', '12/31', '12月31日', '12/15', '12月15日', '%OFF', '終了まで'];
/* 期限の日付（12/9 のオーナーの決定）：見えている期限の文字（帯の2行目・枠の期間・予約ボタン・店販の注意書きの最後・メニューの初回価格2つ）と、
   ページのどこにも見えてはいけない日付。ブラックフライデーの間は 12/15（火）、クリスマスの間は 12/31（木） */
const DEADLINE = {
    bf: { bar: '12/15（火）まで', period: '12月15日（火）まで', button: '初回限定・12/15（火）まで', fine: '12月15日（火）まで。', menu: '12月15日（火）までの価格です。', not: ['12/31', '12月31日'] },
    xmas: { bar: '12/31（木）まで', period: '12月31日（木）まで', button: '初回限定・12/31（木）まで', fine: '12月31日（木）まで。', menu: '12月31日（木）までの価格です。', not: ['12/15', '12月15日'] }
};
const WEEK = '日月火水木金土';
/* 読み込みの途中を確かめる時（URL に ?__slow を付けた時）は、index.html をこの文字の前（ブラックフライデーの帯の直後）まで送り、
   残りを SLOW_MS ミリ秒遅らせて送る（帯が読み込まれた時、読み込みが終わるのを待たずに残りが書かれるかを確かめるため） */
const SLOW_CUT = '<a class="xbar xmas-on"';
const SLOW_MS = 1500;

function serve() {
    const server = http.createServer((req, res) => {
        const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
        const file = path.join(ROOT, rel);
        /* リポジトリの外のファイルは返さない（名前がリポジトリと同じ文字で始まる隣のフォルダ、例えば「Brand-private」も外として扱う） */
        const inside = path.relative(ROOT, file);
        if (inside === '..' || inside.startsWith('..' + path.sep) || path.isAbsolute(inside) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
        const cut = HTML.indexOf(SLOW_CUT);
        if (inside === 'index.html' && /[?&]__slow(&|$)/.test(req.url) && cut > 0) {
            res.writeHead(200, { 'Content-Type': TYPES['.html'] });
            res.write(HTML.slice(0, cut));
            setTimeout(() => res.end(HTML.slice(cut)), SLOW_MS);
            return;
        }
        res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
        fs.createReadStream(file).pipe(res);
    });
    return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}

/* ページの中で実行する：表示の状態と、見えている方の枠に書いてある数字を集める */
function collect() {
    const vis = el => el.getClientRects().length > 0;
    const shown = sel => Array.from(document.querySelectorAll(sel)).some(vis);
    const yen = t => { const m = String(t).match(/¥\s*([\d,]+)/); return m ? Number(m[1].replace(/,/g, '')) : null; };
    const text = el => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
    const sec = ['#bf', '#xmas'].find(shown) || null;
    const root = sec ? document.querySelector(sec) : null;
    const all = sel => (root ? Array.from(root.querySelectorAll(sel)) : []);
    return {
        cls: document.documentElement.className,
        bfBar: shown('.xbar.bf-on'), xmasBar: shown('.xbar.xmas-on'), bf: shown('#bf'), xmas: shown('#xmas'),
        bars: Array.from(document.querySelectorAll('.xbar')).filter(vis).map(a => a.getAttribute('href')),
        fvOffer: shown('.fv .offer'),
        until: shown('#first-visit .xmas-until'), after: shown('#first-visit .xmas-after'),
        afterLink: !!document.querySelector('#first-visit .xmas-after a[href^="https://beauty.hotpepper.jp/"]'),
        visible: document.body.innerText,
        /* 見えている残り（カウントダウン）：帯か枠か・文字・前に付いている言葉・読み上げるか・aria-live の中か */
        cds: Array.from(document.querySelectorAll('[data-countdown]')).filter(vis).map(b => ({
            where: b.closest('.xbar') ? 'bar' : b.closest('#bf') ? 'sec' : 'other',
            text: b.textContent,
            label: Array.from(b.parentElement.childNodes).filter(n => n !== b).map(n => n.textContent).join('').replace(/\s+/g, ''),
            hidden: !!b.closest('[aria-hidden="true"]'),
            live: !!b.closest('[aria-live]:not([aria-live="off"]), [role="status"], [role="timer"], [role="alert"], [role="log"], [role="marquee"], output')
        })),
        sec,
        /* 見えている期限の文字：帯の2行目（.xbar__jp の small）・枠の期間・予約ボタン（.btn__txt の small）・店販の注意書き（枠の最後の .xmas__fine） */
        dl: {
            bar: text((Array.from(document.querySelectorAll('.xbar')).find(vis) || document.createElement('a')).querySelector('.xbar__jp small')),
            period: text(root && root.querySelector('.xmas__period')),
            button: text(root && root.querySelector('.btn--book .btn__txt small')),
            fine: text(all('.xmas__fine').pop())
        },
        offers: all('.xoffer__item').map(li => ({
            name: text(li.querySelector('.xoffer__name')),
            regular: yen(text(li.querySelector('.xoffer__price s'))),
            sale: yen(text(li.querySelector('.xoffer__price b'))),
            badge: Number(text(li.querySelector('.xoffer__off b'))),
            srOff: text(li.querySelector('.xoffer__price > .sr')),
            note: text(li.querySelector('.xoffer__note'))
        })),
        /* desc は隠れている文字も含む（textContent）。shown は見えている文字だけ（innerText。期限の日付は、時刻に合った方だけが見える） */
        menu: Array.from(document.querySelectorAll('#first-visit .xmas-until')).map(item => ({
            name: text(item.querySelector('h4')),
            sale: yen(text(item.querySelector('.mitem__price'))),
            desc: text(item.querySelector('.mitem__desc')),
            shown: item.querySelector('.mitem__desc') ? item.querySelector('.mitem__desc').innerText.replace(/\s+/g, '') : ''
        })),
        shop: all('.xshop li').map(li => ({
            name: text(li.querySelector('.xshop__name')),
            regular: yen(text(li.querySelector('s'))),
            sale: yen(text(li.querySelector('b')))
        })),
        plus: text(root && root.querySelector('.xshop__plus'))
    };
}

/* ページの中で実行する：2つの枠と帯の中身（名前と期限の日付のほかは同じはず） */
function contents() {
    const text = el => (el ? el.textContent.replace(/\s+/g, ' ').trim() : null);
    const part = (secSel, barSel) => {
        const s = document.querySelector(secSel); const b = document.querySelector(barSel);
        return {
            same: {
                boxes: s ? Array.from(s.querySelectorAll('.xmas__box')).map(text) : null,
                period: text(s && s.querySelector('.xmas__period')),
                links: s ? Array.from(s.querySelectorAll('a[href]')).map(a => [a.getAttribute('href'), a.target, a.rel].join(' ')) : null,
                barUntil: text(b && b.querySelector('.xbar__jp small'))
            },
            title: text(s && s.querySelector('.xmas__ttl')), en: text(s && s.querySelector('.xmas__en')),
            barJp: text(b && b.querySelector('.xbar__jp')), barEn: text(b && b.querySelector('.xbar__en')),
            barHref: b && b.getAttribute('href'),
            labelledby: s && s.getAttribute('aria-labelledby'), titleId: s && s.querySelector('.xmas__ttl') && s.querySelector('.xmas__ttl').id
        };
    };
    return { bf: part('#bf', '.xbar.bf-on'), xmas: part('#xmas', '.xbar.xmas-on') };
}

/* ページの中で実行する：見えている帯と枠の文字のはみ出し・重なり・見出しの行数 */
function layout() {
    const out = [];
    const vis = el => el.getClientRects().length > 0;
    const box = el => el.getBoundingClientRect();
    /* 見えている文字だけの範囲（読み上げ専用の .sr は画面外に置いているので除く） */
    const textRects = el => {
        const rects = [];
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
            const t = walker.currentNode;
            if (!t.textContent.trim() || t.parentElement.closest('.sr')) { continue; }
            const r = document.createRange(); r.selectNodeContents(t);
            for (const q of r.getClientRects()) { if (q.width > 0 && q.height > 0) { rects.push(q); } }
        }
        return rects;
    };
    const textBox = el => {
        const rects = textRects(el);
        if (!rects.length) { return el.getBoundingClientRect(); }
        return { left: Math.min(...rects.map(q => q.left)), right: Math.max(...rects.map(q => q.right)), top: Math.min(...rects.map(q => q.top)), bottom: Math.max(...rects.map(q => q.bottom)) };
    };
    /* 文字の行の数（文字の縦の中心が、それまでに数えた行の上端と下端の間に入れば同じ行。大きさの違う文字が同じ行に並んでも1行と数える） */
    const rowsOf = rects => {
        const rows = [];
        rects.slice().sort((a, b) => a.top - b.top).forEach(q => {
            const mid = (q.top + q.bottom) / 2;
            const row = rows.find(r => mid >= r.top && mid <= r.bottom);
            if (row) { row.top = Math.min(row.top, q.top); row.bottom = Math.max(row.bottom, q.bottom); } else { rows.push({ top: q.top, bottom: q.bottom }); }
        });
        return rows.length;
    };
    const lines = el => rowsOf(textRects(el));
    /* 要素のすぐ下の文字だけの範囲（中の <b> などの文字は除く） */
    const ownRects = el => {
        const rects = [];
        el.childNodes.forEach(n => {
            if (n.nodeType !== 3 || !n.textContent.trim()) { return; }
            const r = document.createRange(); r.selectNodeContents(n);
            for (const q of r.getClientRects()) { if (q.width > 0 && q.height > 0) { rects.push(q); } }
        });
        return rects;
    };
    const inside = (a, b, pad) => a.left >= b.left + pad - 0.5 && a.right <= b.right - pad + 0.5;
    const hit = (a, b) => !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
    if (document.documentElement.scrollWidth > window.innerWidth) { out.push('横スクロールが出る（' + document.documentElement.scrollWidth + 'px）'); }
    document.querySelectorAll('.xbar').forEach(bar => {
        if (!vis(bar)) { return; }
        const b = box(bar); const go = box(bar.querySelector('.xbar__go'));
        bar.querySelectorAll('.xbar__en, .xbar__cd, .xbar__jp').forEach(el => {
            if (!vis(el)) { return; }
            const t = textBox(el);
            if (!inside(t, b, 6) || t.right > go.left - 2) { out.push('帯の文字がはみ出し・矢印に重なる: ' + el.textContent.trim()); }
            if (lines(el) !== 1) { out.push('帯の文字が1行でない: ' + el.textContent.trim()); }
        });
        /* ブラックフライデーの帯の1行目：英字の名前と残りが同じ行に並び、重ならない */
        const en = bar.querySelector('.xbar__top .xbar__en'); const cd = bar.querySelector('.xbar__top .xbar__cd');
        if (en && cd && vis(cd)) {
            const e = textBox(en); const c = textBox(cd);
            if (c.top >= e.bottom || c.bottom <= e.top) { out.push('帯の英字と残りが同じ行にない: ' + cd.textContent.trim()); }
            if (c.left < e.right) { out.push('帯の英字と残りが重なる: ' + cd.textContent.trim()); }
        }
    });
    document.querySelectorAll('.xmas__ttl, .xmas__en').forEach(el => {
        if (!vis(el)) { return; }
        const want = el.classList.contains('xmas__ttl') ? 2 : 1;
        if (lines(el) !== want) { out.push('見出しが ' + want + ' 行でない（' + lines(el) + ' 行）: ' + el.textContent.trim()); }
        if (!inside(textBox(el), box(el.closest('.xmas__card')), 8)) { out.push('見出しが枠からはみ出し: ' + el.textContent.trim()); }
    });
    /* 枠の残り：上の行に「ブラックフライデー終了まで」、その下の行に「あと○日○時間」（どちらも1行）。枠からはみ出さない */
    document.querySelectorAll('.xmas__cd').forEach(el => {
        if (!vis(el)) { return; }
        const num = el.querySelector('[data-countdown]');
        const words = ownRects(el); const nums = num ? textRects(num) : [];
        if (rowsOf(words) !== 1) { out.push('枠の残りの言葉が1行でない（' + rowsOf(words) + ' 行）: ' + el.textContent.trim()); }
        if (rowsOf(nums) !== 1) { out.push('枠の残りの数字が1行でない（' + rowsOf(nums) + ' 行）: ' + el.textContent.trim()); }
        if (words.length && nums.length && Math.min(...nums.map(q => (q.top + q.bottom) / 2)) <= Math.max(...words.map(q => q.bottom))) { out.push('枠の残りの数字が、言葉の下の行にない: ' + el.textContent.trim()); }
        if (!inside(textBox(el), box(el.closest('.xmas__card')), 8)) { out.push('枠の残りが枠からはみ出し: ' + el.textContent.trim()); }
    });
    document.querySelectorAll('.xoffer__item').forEach(li => {
        if (!vis(li)) { return; }
        const off = box(li.querySelector('.xoffer__off'));
        const name = li.querySelector('.xoffer__name');
        if (hit(textBox(name), off)) { out.push('割引率の飾りが名前に重なる: ' + name.textContent.trim().slice(0, 10)); }
        const price = li.querySelector('.xoffer__price');
        if (!inside(textBox(price), box(li), 8)) { out.push('価格が枠からはみ出し: ' + name.textContent.trim().slice(0, 10)); }
    });
    document.querySelectorAll('.xshop li').forEach(li => {
        if (!vis(li)) { return; }
        li.querySelectorAll('.xshop__name, .xshop__price').forEach(el => { if (!inside(textBox(el), box(li), 0)) { out.push('店販の行からはみ出し: ' + li.textContent.trim().slice(0, 10)); } });
    });
    document.querySelectorAll('.xmas__lbl span, .xmas__period, .xshop__plus, .xmas__fine').forEach(el => {
        if (!vis(el)) { return; }
        const card = el.closest('.xmas__box') || el.closest('.xmas__card');
        if (!inside(box(el), box(card), 0)) { out.push('枠からはみ出し: ' + el.className); }
    });
    return out;
}

/* html の class から、どの表示かを読む */
function modeOf(cls) {
    const c = cls.split(/\s+/);
    if (c.includes('is-after-xmas') && !c.includes('is-xmas') && !c.includes('is-bf')) { return 'after'; }
    if (c.includes('is-xmas') && c.includes('is-bf') && !c.includes('is-after-xmas')) { return 'bf'; }
    if (c.includes('is-xmas') && !c.includes('is-bf') && !c.includes('is-after-xmas')) { return 'xmas'; }
    return 'なし';
}
/* 表示のしかたが mode と合っているか（合っていなければ、違う所を返す） */
function shownWrong(d, mode) {
    const bad = [];
    if (d.bfBar !== (mode === 'bf') || d.bf !== (mode === 'bf')) { bad.push('ブラックフライデーの帯 ' + d.bfBar + ' / 枠 ' + d.bf); }
    if (d.xmasBar !== (mode === 'xmas') || d.xmas !== (mode === 'xmas')) { bad.push('クリスマスの帯 ' + d.xmasBar + ' / 枠 ' + d.xmas); }
    if (d.bars.join() !== BAR[mode].join()) { bad.push('見えている帯 ' + (d.bars.join(', ') || 'なし')); }
    if (d.until !== (mode !== 'after') || d.after !== (mode === 'after')) { bad.push('初めての方限定メニュー（期間中の価格 ' + d.until + ' / 期間後の案内 ' + d.after + '）'); }
    if (d.fvOffer) { bad.push('ファーストビューの通常の「初めての方限定クーポン」（平日の価格）が見えている'); }
    if (mode === 'after') {
        const left = GONE.filter(w => d.visible.includes(w));
        if (left.length) { bad.push('期間後なのに見えている: ' + left.join('、')); }
        if (!d.afterLink) { bad.push('期間後の案内にホットペッパーへのリンクがない'); }
    } else {
        const other = OTHER_NAME[mode].filter(w => d.visible.includes(w));
        if (other.length) { bad.push('もう一方の名前が見えている: ' + other.join('、')); }
    }
    return bad;
}
/* 期限の日付が mode と合っているか（合っていなければ、違う所を返す）。期間後は、shownWrong が GONE で確かめる */
function deadlineWrong(d, mode) {
    const want = DEADLINE[mode]; const bad = [];
    if (!want) { return bad; }
    const seen = want.not.filter(w => d.visible.includes(w));
    if (seen.length) { bad.push('見えてはいけない日付が見えている: ' + seen.join('、')); }
    [['帯の期限', d.dl.bar, want.bar], ['枠の期間', d.dl.period, want.period], ['予約ボタンの期限', d.dl.button, want.button]].forEach(([what, got, w]) => {
        if (got !== w) { bad.push(what + 'が「' + got + '」（「' + w + '」のはず）'); }
    });
    if (!d.dl.fine.endsWith(want.fine)) { bad.push('店販の注意書きの期限が違う: 「' + d.dl.fine + '」（「' + want.fine + '」で終わるはず）'); }
    if (d.menu.length !== 2) { bad.push('メニューの初回価格の数が ' + d.menu.length + '（2つのはず）'); }
    d.menu.forEach(m => { if (!m.shown.includes(want.menu)) { bad.push('メニューの期限が違う: ' + m.name + '「' + m.shown + '」（「' + want.menu + '」があるはず）'); } });
    return bad;
}
const deadlines = d => '帯「' + d.dl.bar + '」 期間「' + d.dl.period + '」 ボタン「' + d.dl.button + '」 注意書き「…' + d.dl.fine.slice(-12) + '」 メニュー' +
    d.menu.map(m => '「…' + ((m.shown.match(/\d+月\d+日（.）までの価格です。/) || ['なし'])[0]) + '」').join('');
/* 残り（カウントダウン）の出方が mode と合っているか。want があれば、帯と枠の文字がそれと同じか（合っていなければ、違う所を返す） */
const CD_FORMAT = /^あと(?:[1-9]\d*日(?:\d|1\d|2[0-3])時間|(?:[1-9]|1\d|2[0-3])時間|(?:[1-9]|[1-5]\d)分)$/;
function cdWrong(d, mode, want) {
    const bad = [];
    if (mode !== 'bf') {
        if (d.cds.length) { bad.push('ブラックフライデーの間ではないのに、残りが見えている: ' + d.cds.map(c => '「' + c.text + '」').join('、')); }
        return bad;
    }
    const bar = d.cds.filter(c => c.where === 'bar'); const sec = d.cds.filter(c => c.where === 'sec');
    if (d.cds.length !== 2 || bar.length !== 1 || sec.length !== 1) {
        bad.push('見えている残りが、帯と枠に1つずつでない（' + (d.cds.map(c => c.where + '「' + c.text + '」').join('、') || 'なし') + '）');
        return bad;
    }
    [['帯', bar[0], '終了まで', true], ['枠', sec[0], 'ブラックフライデー終了まで', false]].forEach(([what, c, label, hidden]) => {
        if (!CD_FORMAT.test(c.text)) { bad.push(what + 'の残りの書き方が違う: 「' + c.text + '」'); }
        if (want && c.text !== want) { bad.push(what + 'の残りが「' + c.text + '」（「' + want + '」のはず）'); }
        if (c.label !== label) { bad.push(what + 'の残りの前の言葉が「' + c.label + '」（「' + label + '」のはず）'); }
        if (c.hidden !== hidden) { bad.push(what + 'の残りが' + (hidden ? '読み上げられる（aria-hidden の中にない。帯のリンクの名前が1分ごとに変わる）' : '読み上げられない（aria-hidden の中にある）')); }
        if (c.live) { bad.push(what + 'の残りが aria-live などの中にある（1分ごとに読み上げられる）'); }
    });
    if (bar[0].text !== sec[0].text) { bad.push('帯と枠の残りが違う: 「' + bar[0].text + '」「' + sec[0].text + '」'); }
    return bad;
}
const state = d => 'html=' + modeOf(d.cls) + '（' + d.cls.split(/\s+/).filter(c => /^is-/.test(c)).join(' ') + '）  帯=' + (d.bars.join(',') || 'なし') + '  枠=' + (d.sec || 'なし') + '  期間中の初回価格=' + d.until + '  期間後の案内=' + d.after +
    '  残り=' + (d.cds.map(c => (c.where === 'bar' ? '帯' : c.where === 'sec' ? '枠' : c.where) + '「' + c.text + '」').join(' ') || 'なし');

(async () => {
    const server = await serve();
    const base = 'http://127.0.0.1:' + server.address().port + '/';
    const browser = await chromium.launch();
    const problems = [];
    const ng = msg => problems.push(msg);

    /* 期間の値そのもの：12月31日の翌日 0:00、12月15日の翌日 0:00（日本時間）。書いてある曜日が正しい */
    console.log('data-xmas-end: ' + END_ATTR + '  data-bf-end: ' + BF_END_ATTR);
    if (isNaN(END) || END !== Date.UTC(2026, 11, 31, 15, 0, 0)) { ng('data-xmas-end が 2027-01-01T00:00:00+09:00 でない: ' + END_ATTR); }
    if (isNaN(BF_END) || BF_END !== Date.UTC(2026, 11, 15, 15, 0, 0)) { ng('data-bf-end が 2026-12-16T00:00:00+09:00 でない: ' + BF_END_ATTR); }
    for (const m of HTML.matchAll(/12(?:月|\/)(15|31)日?（(.)）/g)) {
        const want = WEEK[new Date(Date.UTC(2026, 11, Number(m[1]))).getUTCDay()];
        if (m[2] !== want) { ng('12/' + m[1] + ' の曜日が違う: 「' + m[0] + '」（' + want + ' のはず）'); }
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
        console.log(c.name + ': ' + state(d));
        if (c.noJs) {
            /* JavaScript が本当に止まっていること（止まっていないと、この場合を確かめたことにならない） */
            if (/\bis-(after-xmas|xmas|bf)\b/.test(d.cls)) { ng(c.name + ': JavaScript が動いている（html に ' + d.cls + '）'); }
        } else if (modeOf(d.cls) !== c.mode) { ng(c.name + ': html の class が違う（' + d.cls + '）'); }
        shownWrong(d, c.mode).forEach(b => ng(c.name + ': ' + b));
        cdWrong(d, c.mode, c.cd).forEach(b => ng(c.name + ': ' + b));
        deadlineWrong(d, c.mode).forEach(b => ng(c.name + ': ' + b));
        if (c.mode !== 'after') {
            console.log('  期限: ' + deadlines(d));
            /* 見えている枠が、その名前の領域として読み上げられる（隠れている方は数えられない） */
            const regions = { bf: await page.getByRole('region', { name: /ブラックフライデー\s*キャンペーン/ }).count(), xmas: await page.getByRole('region', { name: /クリスマス\s*キャンペーン/ }).count() };
            if (regions.bf !== (c.mode === 'bf' ? 1 : 0) || regions.xmas !== (c.mode === 'xmas' ? 1 : 0)) { ng(c.name + ': 読み上げられる領域の名前が違う（ブラックフライデー ' + regions.bf + ' / クリスマス ' + regions.xmas + '）'); }
            if (d.visible.includes('平日')) { ng(c.name + ': 期間中のページに「平日」と書いてある'); }
            if (d.offers.length !== 2) { ng(c.name + ': 初回価格の数が ' + d.offers.length + '（2つのはず）'); }
            d.offers.forEach(o => {
                const pct = Math.floor((o.regular - o.sale) * 100 / o.regular);
                console.log('  初回価格（' + d.sec + '）: ' + o.name + '  ¥' + o.regular + ' → ¥' + o.sale + '  表示 ' + o.badge + '%OFF（計算 ' + ((o.regular - o.sale) * 100 / o.regular).toFixed(2) + '% → ' + pct + '%）');
                if (o.badge !== pct) { ng(c.name + ': 割引率が違う: ' + o.name + ' 表示 ' + o.badge + '% / 計算 ' + pct + '%'); }
                if (o.srOff !== pct + '%OFF') { ng(c.name + ': 読み上げ用の割引率が違う: ' + o.name + '「' + o.srOff + '」'); }
                if (!o.note.includes('※土日祝は＋500円')) { ng(c.name + ': 「※土日祝は＋500円」がない: ' + o.name); }
            });
            d.menu.forEach(m => {
                const reg = Number(((m.desc.match(/通常 ¥([\d,]+)/) || [])[1] || '').replace(/,/g, ''));
                const off = Number((m.desc.match(/(\d+)%OFF/) || [])[1]);
                const pct = reg ? Math.floor((reg - m.sale) * 100 / reg) : NaN;
                console.log('  メニュー: ' + m.name + '  ¥' + reg + ' → ¥' + m.sale + '  表示 ' + off + '%OFF（計算 ' + pct + '%）');
                if (off !== pct) { ng(c.name + ': メニューの割引率が違う: ' + m.name + ' 表示 ' + off + '% / 計算 ' + pct + '%'); }
                if (!m.shown.includes('土日祝は＋500円')) { ng(c.name + ': メニューに「土日祝は＋500円」がない: ' + m.name); }
                if (!d.offers.some(o => o.sale === m.sale && o.regular === reg)) { ng(c.name + ': メニューと上のキャンペーンの枠の価格が違う: ' + m.name); }
            });
            if (d.shop.length !== 3) { ng(c.name + ': 店販の数が ' + d.shop.length + '（3つのはず）'); }
            d.shop.forEach(s => {
                console.log('  店販（' + d.sec + '）: ' + s.name + '  ¥' + s.regular + ' → ¥' + s.sale + '（×0.9 = ' + s.regular * 0.9 + '）');
                if (s.regular * 9 % 10 !== 0 || s.sale !== s.regular * 9 / 10) { ng(c.name + ': 店販の10%OFFの価格が違う: ' + s.name + ' ¥' + s.regular + ' → ¥' + s.sale); }
            });
            if (!/3点以上.*1,500円OFF/.test(d.plus)) { ng(c.name + ': 「3点以上のご購入で1,500円OFF」がない: ' + d.plus); }
        }
        errors.forEach(e => ng(c.name + ': JSエラー: ' + e));
        await ctx.close();
    }

    /* ブラックフライデーが終わるまでの残り：時刻ごとに開き直して、帯と枠の文字を確かめる */
    for (const [time, want] of COUNTDOWN) {
        const name = '残り（' + time.replace('2026-', '').replace('T', ' ') + '）';
        const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
        await ctx.clock.setFixedTime(jst(time));
        await ctx.route(u => !u.href.startsWith(base), r => r.abort());
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
        await page.goto(base + 'index.html', { waitUntil: 'load' });
        const d = await page.evaluate(collect);
        const got = d.cds.map(c => c.text);
        console.log(name + ': ' + (got.join(' / ') || 'なし') + (got.length === 2 && got.every(t => t === want) ? '' : '（「' + want + '」のはず）'));
        if (modeOf(d.cls) !== 'bf') { ng(name + ': ブラックフライデーの表示でない（' + d.cls + '）'); }
        shownWrong(d, 'bf').forEach(b => ng(name + ': ' + b));
        cdWrong(d, 'bf', want).forEach(b => ng(name + ': ' + b));
        deadlineWrong(d, 'bf').forEach(b => ng(name + ': ' + b));
        errors.forEach(e => ng(name + ': JSエラー: ' + e));
        await ctx.close();
    }

    /* 2つの枠と帯の中身：名前と見た目と期限の日付以外は同じ（どちらかだけを直していないこと）。
       ブラックフライデーの期限の日付（12/15（火））を、クリスマスの日付（12/31（木））に置き換えてから比べる（12/9 のオーナーの決定で、日付だけが違う） */
    {
        const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
        await ctx.clock.setFixedTime(CASES[0].time);
        await ctx.route(u => !u.href.startsWith(base), r => r.abort());
        const page = await ctx.newPage();
        await page.goto(base + 'index.html', { waitUntil: 'load' });
        const k = await page.evaluate(contents);
        const bfRaw = JSON.stringify(k.bf.same); const xmasRaw = JSON.stringify(k.xmas.same);
        const bfAsXmas = JSON.parse(bfRaw.replace(/12\/15（火）/g, '12/31（木）').replace(/12月15日（火）/g, '12月31日（木）'));
        const same = JSON.stringify(bfAsXmas) === xmasRaw;
        console.log('2つの枠の中身（期限の日付のほか）: ' + (same ? '同じ' : '違う') + '（箱 ' + (k.bf.same.boxes || []).length + ' つ・リンク ' + (k.bf.same.links || []).length + ' つ・期間「' + k.bf.same.period + '」「' + k.xmas.same.period + '」・帯の期限「' + k.bf.same.barUntil + '」「' + k.xmas.same.barUntil + '」・日付を置き換えた数 ' + ((bfRaw.match(/12\/15（火）|12月15日（火）/g) || []).length) + '）');
        if (!same) {
            Object.keys(k.xmas.same).forEach(key => {
                if (JSON.stringify(bfAsXmas[key]) !== JSON.stringify(k.xmas.same[key])) { ng('ブラックフライデーとクリスマスの枠で中身が違う（期限の日付のほか）: ' + key + '\n      ブラックフライデー: ' + JSON.stringify(k.bf.same[key]) + '\n      クリスマス        : ' + JSON.stringify(k.xmas.same[key])); }
            });
        }
        /* 置き換える前の中身に、もう一方の日付がない（ブラックフライデーの枠と帯に 12/31、クリスマスの枠と帯に 12/15 がない） */
        if (/12\/31|12月31日/.test(bfRaw)) { ng('ブラックフライデーの枠か帯に「12/31」「12月31日」がある（期限は 12/15（火））: ' + bfRaw.slice(0, 200)); }
        if (/12\/15|12月15日/.test(xmasRaw)) { ng('クリスマスの枠か帯に「12/15」「12月15日」がある（期限は 12/31（木））: ' + xmasRaw.slice(0, 200)); }
        if (!k.bf.same.boxes || k.bf.same.boxes.length !== 2) { ng('ブラックフライデーの枠の箱が2つでない'); }
        console.log('名前: ブラックフライデー 帯「' + k.bf.barEn + '｜' + k.bf.barJp + '」見出し「' + k.bf.en + '｜' + k.bf.title + '」  クリスマス 帯「' + k.xmas.barEn + '｜' + k.xmas.barJp + '」見出し「' + k.xmas.en + '｜' + k.xmas.title + '」');
        const names = [
            ['ブラックフライデーの帯', k.bf.barEn + '｜' + k.bf.barJp, 'Black Friday｜ブラックフライデー12/15（火）まで'],
            ['ブラックフライデーの見出し', k.bf.en + '｜' + k.bf.title, 'Black Friday｜ブラックフライデーキャンペーン'],
            ['クリスマスの帯', k.xmas.barEn + '｜' + k.xmas.barJp, 'Merry Christmas｜クリスマスキャンペーン12/31（木）まで'],
            ['クリスマスの見出し', k.xmas.en + '｜' + k.xmas.title, 'Merry Christmas｜クリスマスキャンペーン']
        ];
        names.forEach(([what, got, want]) => { if (got !== want) { ng(what + 'が違う: 「' + got + '」（「' + want + '」のはず）'); } });
        if (k.bf.barHref !== '#bf' || k.xmas.barHref !== '#xmas') { ng('帯のリンク先が違う: ' + k.bf.barHref + ' / ' + k.xmas.barHref); }
        if (k.bf.labelledby !== k.bf.titleId || k.xmas.labelledby !== k.xmas.titleId) { ng('枠の aria-labelledby が見出しを指していない'); }
        await ctx.close();
    }

    /* 開いたままの切り替え：再読み込みしなくても表示が変わる（cdFrom・cdTo があれば、前と後の残りの文字も確かめる） */
    const flip = (name, before, from, after, to, cdFrom, cdTo) => {
        console.log(name + ':\n    前 ' + state(before) + '\n    後 ' + state(after));
        if (modeOf(before.cls) !== from) { ng(name + ': 前の html の class が違う（' + before.cls + '）'); }
        shownWrong(before, from).forEach(b => ng(name + ': 前: ' + b));
        cdWrong(before, from, cdFrom).forEach(b => ng(name + ': 前: ' + b));
        deadlineWrong(before, from).forEach(b => ng(name + ': 前: ' + b));
        if (modeOf(after.cls) !== to) { ng(name + ': ' + (from === to ? '表示が変わってしまった' : '切り替わらない') + '（' + after.cls + '）'); }
        shownWrong(after, to).forEach(b => ng(name + ': 後: ' + b));
        cdWrong(after, to, cdTo).forEach(b => ng(name + ': 後: ' + b));
        deadlineWrong(after, to).forEach(b => ng(name + ': 後: ' + b));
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
        const name = '開いたまま 12/16 0:00 を迎えた時（12/15 23:59:50 に開き、15 秒後）';
        const { ctx, page, errors } = await openAt(jst('2026-12-15T23:59:50'));
        const before = await page.evaluate(collect);
        await page.clock.runFor(15000);
        const mid = await page.evaluate(collect);
        flip(name, before, 'bf', mid, 'xmas', 'あと1分');
        console.log('    期限 前: ' + deadlines(before) + '\n    期限 後: ' + deadlines(mid));
        /* そのまま開いていて 1/1 0:00 を過ぎた時：切り替わった後も、次の確認の予約が続いている（予約した確認が1回動く所まで時計を進める） */
        const name2 = '続けて、そのまま開いていて 1/1 0:00 を過ぎた時';
        await page.clock.fastForward(16 * 24 * 3600 * 1000);
        flip(name2, mid, 'xmas', await page.evaluate(collect), 'after');
        errors.forEach(e => ng(name + ': JSエラー: ' + e));
        await ctx.close();
    }
    {
        const name = '開いたまま 1/1 0:00 を迎えた時（12/31 23:59:50 に開き、15 秒後）';
        const { ctx, page, errors } = await openAt(jst('2026-12-31T23:59:50'));
        const before = await page.evaluate(collect);
        await page.clock.runFor(15000);
        flip(name, before, 'xmas', await page.evaluate(collect), 'after');
        errors.forEach(e => ng(name + ': JSエラー: ' + e));
        await ctx.close();
    }
    /* 開いたままの残りの書き直し：時計を進めると、再読み込みしなくても残りの文字が変わる
       （残りは分の単位で切り上げるので、文字が変わるのはちょうどの分を過ぎた時。スクリプトはその 50 ミリ秒後に書き直す） */
    const lives = [
        ['1分ごと（12/15 23:30:00 に開き、1分後）', '2026-12-15T23:30:00', 60100, 'あと30分', 'あと29分'],
        ['開いたまま10分（12/15 23:30:00 に開き、10分30秒後）', '2026-12-15T23:30:00', 630000, 'あと30分', 'あと20分'],
        ['最後の1時間に入った時（12/15 23:00:30 に開き、31 秒後）', '2026-12-15T23:00:30', 31000, 'あと1時間', 'あと59分'],
        ['最後の1日に入った時（12/15 0:00:50 に開き、15 秒後）', '2026-12-15T00:00:50', 15000, 'あと1日0時間', 'あと23時間'],
        ['時間が変わる時（12/10 12:00:30 に開き、31 秒後）', '2026-12-10T12:00:30', 31000, 'あと5日12時間', 'あと5日11時間'],
        ['日が変わる時（12/14 0:00:30 に開き、31 秒後）', '2026-12-14T00:00:30', 31000, 'あと2日0時間', 'あと1日23時間']
    ];
    for (const [label, openTime, ms, cdFrom, cdTo] of lives) {
        const name = '開いたままの残り: ' + label;
        const { ctx, page, errors } = await openAt(jst(openTime));
        const before = await page.evaluate(collect);
        await page.clock.runFor(ms);
        flip(name, before, 'bf', await page.evaluate(collect), 'bf', cdFrom, cdTo);
        errors.forEach(e => ng(name + ': JSエラー: ' + e));
        await ctx.close();
    }
    const returns = [
        ['12/10', '2026-12-10T12:00:00', 'bf', '12/13', '2026-12-13T12:00:00', 'bf', ['visibilitychange', 'pageshow'], 'あと5日12時間', 'あと2日12時間'],
        ['12/10', '2026-12-10T12:00:00', 'bf', '12/20', '2026-12-20T10:00:00', 'xmas', ['visibilitychange', 'pageshow'], 'あと5日12時間'],
        ['12/28', '2026-12-28T12:00:00', 'xmas', '1/5', '2027-01-05T10:00:00', 'after', ['visibilitychange', 'pageshow']],
        ['12/10', '2026-12-10T12:00:00', 'bf', '1/5', '2027-01-05T10:00:00', 'after', ['visibilitychange'], 'あと5日12時間']
    ];
    for (const [openLabel, openTime, from, backLabel, backTime, to, hows, cdFrom, cdTo] of returns) {
        for (const how of hows) {
            const name = openLabel + ' に開いたタブへ ' + backLabel + ' に戻った時（' + how + '）';
            const { ctx, page, errors } = await openAt(jst(openTime));
            const before = await page.evaluate(collect);
            await page.clock.setSystemTime(jst(backTime));   /* 時計だけ進める（予約した処理は動かさない） */
            await page.evaluate(h => {
                if (h === 'pageshow') { window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); }
                else { document.dispatchEvent(new Event('visibilitychange')); }
            }, how);
            flip(name, before, from, await page.evaluate(collect), to, cdFrom, cdTo);
            errors.forEach(e => ng(name + ': JSエラー: ' + e));
            await ctx.close();
        }
    }

    /* 読み込みの途中：ブラックフライデーの帯まで届いた所で止めても、帯の残りが空でない（読み込みが終わるのを待たずに書く） */
    {
        const name = '読み込みの途中（ブラックフライデーの帯まで届いた所で ' + SLOW_MS / 1000 + ' 秒止めた時）';
        if (HTML.indexOf(SLOW_CUT) < 0) {
            ng(name + ': 区切りの「' + SLOW_CUT + '」が index.html にない（検査を直す）');
        } else {
            const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
            await ctx.clock.setFixedTime(CASES[0].time);
            await ctx.route(u => !u.href.startsWith(base), r => r.abort());
            const page = await ctx.newPage();
            const errors = [];
            page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
            await page.goto(base + 'index.html?__slow', { waitUntil: 'commit' });
            await page.waitForSelector('.xbar.bf-on [data-countdown]', { state: 'attached' });
            const r = await page.evaluate(() => ({
                state: document.readyState,
                rest: !!document.querySelector('.xbar.xmas-on'),
                text: document.querySelector('.xbar.bf-on [data-countdown]').textContent,
                bf: document.documentElement.classList.contains('is-bf')
            }));
            console.log(name + ': 読み込み ' + r.state + '・後ろの部分 ' + (r.rest ? '届いている' : 'まだ') + '・is-bf ' + r.bf + '・帯の残り「' + r.text + '」');
            if (r.state !== 'loading' || r.rest) { ng(name + ': 読み込みの途中で確かめられていない（' + r.state + '）'); }
            if (!r.bf || r.text !== CASES[0].cd) { ng(name + ': 帯の残りが「' + r.text + '」（「' + CASES[0].cd + '」のはず）・is-bf ' + r.bf); }
            await page.waitForLoadState('load');
            const d = await page.evaluate(collect);
            cdWrong(d, 'bf', CASES[0].cd).forEach(b => ng(name + ': 読み込みが終わった後: ' + b));
            errors.forEach(e => ng(name + ': JSエラー: ' + e));
            await ctx.close();
        }
    }

    /* 期間中の見た目：はみ出し・重なり・見出しの行数（ブラックフライデーとクリスマスの両方） */
    for (const [label, time] of [['ブラックフライデー', CASES[0].time], ['クリスマス', jst('2026-12-20T12:00:00')]]) {
        for (const [W, H] of [[320, 568], [390, 844], [1366, 800]]) {
            const ctx = await browser.newContext({ viewport: { width: W, height: H }, isMobile: W < 800, hasTouch: W < 800 });
            await ctx.clock.setFixedTime(time);
            await ctx.route(u => !u.href.startsWith(base), r => r.abort());
            const page = await ctx.newPage();
            await page.goto(base + 'index.html', { waitUntil: 'load' });
            const out = await page.evaluate(layout);
            console.log('見た目（' + label + '）' + W + 'x' + H + ': ' + (out.length ? out.join(' | ') : '問題なし'));
            out.forEach(o => ng(label + ' ' + W + 'px: ' + o));
            await ctx.close();
        }
    }

    await browser.close();
    server.close();
    problems.forEach(p => console.log('  NG: ' + p));
    console.log(problems.length === 0 ? 'ALL CLEAR' : 'ISSUES: ' + problems.length);
    process.exit(problems.length === 0 ? 0 : 1);
})().catch(err => { console.error('FAILED', err); process.exit(1); });
