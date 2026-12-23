#!/usr/bin/env node
/**
 * 予約ボタンの行き先と、クーポンの案内（「気になるメニューは？」→ 合う初回クーポン → ホットペッパーの予約ページ）の検査。
 * 問題が1件でもあれば終了コード1で終わる。
 *
 * 決まり（2026年12月23日のオーナーの指示）
 *   - 予約ボタンを押すと、ホットペッパービューティーの、この店のクーポンの一覧（LIST）が、新しいタブで開く。店の入口のページへはつながない。
 *     例外は、決まったクーポンを予約するボタンだけ（キャンペーンの枠の「このクーポンで予約する」と、クーポンの案内のクーポンの中のボタン）
 *   - 質問（1問目の選択肢）は、予約ボタンには付けず、ページの中ほど（「目元が変われば、世界が変わる。」の下の .ask）と、ページの最後の「ご予約」に置く
 *     （いきなり予約ボタンで終わらせず、答えやすい1問目を出して、はじめの一歩を軽くする）
 *   - 案内を書くのは、ページの最後の「ご予約」の中（#guide）の1か所だけ。中ほどの選択肢（data-guide-open）を押すと、その写しが、下から出るシート（#guideSheet）で開く
 *   - 1問目で選ぶと、そのメニューのクーポンだけが出て、押すと、そのクーポンを選んだ状態のホットペッパーの予約ページが、新しいタブで開く
 *   - 選択肢は、押せるボタンだと分かる見た目にする（ほかのボタンと同じ横長の丸い形・下の厚み・右の矢印）。質問の下に「ボタンを押すと、初回限定クーポンが出ます」と書く
 *     （「押せる旨がわかるようにして欲しい」という指示）。シートの中だけは、選び直すための小さい2×2で、矢印は出さない
 *   - 価格は 12/31 まで。期間後と、JavaScript が動かない時は、価格を出さず、ホットペッパーのクーポンの一覧へ案内する
 *   - 「平日」とは書かない（クーポンが分かれている日は「土日祝以外」「土日祝」と書く。分かれていない眉毛WAX は、ボタン1つ）
 *   - 通常価格は、「メニュー・料金」の金額（セットと眉毛WAX は、ホットペッパーのクーポンの説明文ではなく、通常メニューの金額が正しい。オーナー確認済み）
 *   メニューごとの価格とリンク先は、下の MENU。サロンボードでクーポンを作り直した時は、index.html の #guide と一緒に、MENU も直す（CAMPAIGN.md）
 *
 * 確かめること
 *   予約ボタンの行き先（見えていないものも含めて、ホットペッパーへのリンクをすべて見る）
 *     - 例外のボタンのほかは、すべてクーポンの一覧（LIST）で、新しいタブで開くこと。BOOKS の場所に、予約ボタンがあること
 *     - ファーストビューのボタンを実際に押すと、クーポンの一覧が新しいタブで開き、クーポンの案内は開かないこと
 *   中ほどの選択肢（ブラックフライデー・クリスマス・期間後の3つの時刻で、すべて実際に押す）
 *     - data-guide-open の付いたものが、4つの選択肢だけであること。行き先が #guide で、ホットペッパーのリンクになっていないこと
 *       （ホットペッパーのリンクにすると、メニューを選んだだけで、予約のコンバージョンとして数えられてしまう）
 *     - 質問の文と、選択肢の絵と文字が、ページの最後の案内と同じであること
 *     - 押すとシートが開き、ページは動かず、フォーカスがシートへ移り、そのメニューのクーポンが出ていること
 *     - ×・背景・Esc のどれでも閉じ、フォーカスが押した選択肢へ戻ること。Tab がシートの中だけを回ること
 *     - 指やマウスで閉じた時は、戻した選択肢に枠が出ないこと（iPhone のブラウザでは枠が残り、選ばれているボタンのように見えたため。
 *       Chromium では枠が出ないので、:focus-visible が当たった状態にして確かめる）。キーボードで閉じた時は、枠が出ること
 *     - 押している間、ボタンが下の厚みの分だけ沈むこと
 *     - 新しいタブで開く操作（Ctrl・⌘・Shift を押しながら）は、じゃましないこと
 *   答え（シートと、ページの最後の案内の両方で、4つの答えをすべて選ぶ）
 *     - ページの最後の案内は、選ぶ前は、クーポンが出ていないこと。選ぶと、そのメニューのクーポンだけが出ること。矢印キーでも選べること。読み上げの文が変わること
 *     - メニューの名前・通常価格・来店の日ごとの価格・リンク先・ボタンの文字が、MENU のとおりであること。リンクが新しいタブで開くこと
 *     - 価格が、「メニュー・料金」の「初めての方限定」と、キャンペーンの枠に書いてある価格（土日祝の価格も）と同じであること。
 *       通常価格が、「メニュー・料金」の同じメニューの金額と同じであること
 *     - 期限の日付が、ブラックフライデーの間は「12月15日（火）」、クリスマスの間は「12月31日（木）」だけであること
 *       （眉毛WAX は、ホットペッパーのクーポンに期限が書いていないので、「〜までの価格」と書いていないこと）
 *     - 期間後は、価格も期限も出ないこと。「平日」と書いていないこと
 *     - シートとページの最後の案内が、互いの答えに影響しないこと。読み込み直すと、選ぶ前に戻ること
 *   開いたままの切り替え … シートを開いたまま 12/16 0:00・1/1 0:00 を迎えると、期限の日付や価格が、読み込み直さなくても変わること
 *   JavaScript が動かない時・js/lp.js が読み込めない時 … 中ほどの選択肢でページの最後の案内へ移り、4つのクーポンがすべて見えること
 *   見た目（SIZES の画面）… 中ほどの選択肢・シート・ページの最後の案内で、文字がはみ出さず、押す所が 44px 以上あること。シートが画面の中に収まること。
 *     シートの × が、見出しやその下の文から 3px 以上離れていること。
 *     中ほどとページの最後の選択肢は、1行で、厚みと矢印があり、文字と矢印の間・上下のボタンの間が 8px ほどあること
 *     （画面の幅を 320〜480px で 1px ずつ変えても確かめる。CSS の幅の区切りのすぐ上が一番せまくなるため）。
 *     選んだクーポンの予約ボタンが、画面の中に見えていること（TALL の画面では、シートの中を動かさなくても、すべて見えていること）
 *   JavaScript のエラーがないこと
 *
 * 必要なもの: Node.js と Playwright（Chromium）。クラウド環境には導入済み。
 * 使い方    : node tools/check-guide.js
 * 外への通信は、すべて止めている。押したリンクの先へは移動しない。ホットペッパーのクーポンが今もそのとおりかは、ここでは確かめられない
 * （ホットペッパーのクーポンの一覧で、目で確かめる。CAMPAIGN.md）。
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.xml': 'application/xml', '.txt': 'text/plain' };
const jst = s => new Date(s + '+09:00');

/* ホットペッパーの、クーポンを選んだ状態の予約ページ・クーポンの一覧・LINE の友だち追加 */
const RESERVE = id => 'https://beauty.hotpepper.jp/CSP/kr/reserve/?storeId=H000797013&couponId=' + id + '&add=0';
const LIST = 'https://beauty.hotpepper.jp/kr/slnH000797013/coupon/';
const LINE = 'https://s.lmes.jp/landing-qr/2008792677-wpt9W9sz?uLand=q3RPYg';
/* 1問目の答えと、出るはずのクーポン（ホットペッパーに公開されているクーポンのとおり。2026年12月23日に確かめた）。
   label … 選択肢の文字、name … クーポンの名前（空白と改行は除く）、was … 通常価格、menu … 「メニュー・料金」の同じメニューの名前、
   days … 来店の日ごとの価格とクーポン（12/31 まで。日で分かれていない時は1つ）、until: false … クーポンに期限が書いていない、
   links … ボタンとリンク先（days のあるメニューでは、期間後のもの）、notes … 必ず書いてある注意 */
const MENU = [
    { value: 'lash', label: 'まつ毛パーマ', name: 'まつ毛パーマパリジェンヌ／まつげパーマ', was: '¥8,800', menu: 'パリジェンヌ／まつげパーマ',
        days: [['土日祝以外', '¥4,400', RESERVE('CP00000012874867')], ['土日祝', '¥4,900', RESERVE('CP00000012316878')]],
        links: [['クーポンを見て予約する', LIST]], notes: [] },
    { value: 'set', label: 'まつ毛パーマ＋眉毛WAX', name: 'まつ毛パーマ＋眉毛WAXセット（間引き込）', was: '¥14,800', menu: '【SET】まつ毛パーマ＋眉毛＋間引き',
        days: [['土日祝以外', '¥7,980', RESERVE('CP00000012887758')], ['土日祝', '¥8,500', RESERVE('CP00000012316933')]],
        links: [['クーポンを見て予約する', LIST]], notes: ['※眉毛は2週間以上放置した状態でお越しください。'] },
    { value: 'brow', label: '眉毛WAX', name: '眉毛WAX間引き込', was: '¥7,800', menu: '眉毛WAX＋間引き', until: false,
        days: [['初回価格（税込）', '¥4,980', RESERVE('CP00000012316921')]],
        links: [['クーポンを見て予約する', RESERVE('CP00000012316921')]], notes: ['※眉毛は2週間以上放置した状態でお越しください。'] },
    { value: 'any', label: 'まだ迷っている', name: 'メニューは、ご来店後に決められます',
        links: [['無料カウンセリングを予約する', RESERVE('CP00000012757522')], ['先にLINEで相談する', LINE]], notes: ['※施術の料金は別にかかります。', '※当日キャンセルは¥5,000です。'] }
];
/* 予約ボタンのある場所（[セレクター, 名前]。どれも、クーポンの一覧（LIST）へつなぐ） */
const BOOKS = [
    ['.hd__cta', 'ヘッダー'], ['.fv__cta', 'ファーストビュー'], ['.side--l .btn--book', 'パソコンの左パネル'], ['.dock__btn--book', '画面の下の追従のボタン'],
    ['#continuity .btn--book', '「まつ育」の下'], ['#set-recommend .btn--book', '「眉とまつ毛のセット」の下'], ['#menu .coupon', '「メニュー・料金」のクーポンの札'],
    ['#first-visit .xmas-until .mitem__book', '「初めての方限定」'], ['#first-visit .xmas-after .mitem__book', '「初めての方限定」（期間後）'], ['#menu .btns .btn--book', '「メニュー・料金」の下'],
    ['#access a[href*="hotpepper"]', '「サロン情報」'], ['.foot a[href*="hotpepper"]', 'フッター'], ['#exitBanner .exit__book', '離脱バナー'], ['#indexSheet .btn--book', '目次シート']
];
/* 中ほどの選択肢（ページの上から順に）。押すと、そのメニューのクーポンが出た状態で、案内のシートが開く */
const ASK = '.must .ask';
const OPENERS = MENU.map(m => ({ sel: ASK + ' a[data-guide-open="' + m.value + '"]', what: '中ほどの選択肢「' + m.label + '」', pick: m.value }));
const TITLE = '気になるメニューは？';
const BLANK = '上のボタンを押してください';
const SUB = 'ボタンを押すと、初回限定クーポンが出ます';
const TIMES = { bf: jst('2026-12-10T12:00:00'), xmas: jst('2026-12-23T12:00:00'), after: jst('2027-01-05T12:00:00') };
const MODE_NAME = { bf: 'ブラックフライデー', xmas: 'クリスマス', after: '期間後' };
/* 期限の日付：クーポンに書いてあるはずの文と、見えてはいけない日付 */
const UNTIL = {
    bf: { say: '12月15日（火）までの価格（税込）です', not: ['12月31日', '12/31'] },
    xmas: { say: '12月31日（木）までの価格（税込）です', not: ['12月15日', '12/15'] }
};
/* 期間後の案内に見えてはいけない文字（当日キャンセルの ¥5,000 は、期間に関係がないので除く） */
const GONE = /¥(?!5,000)|円|OFF|％|%|までの価格|12月|12\//;
/* 見た目を確かめる画面 [幅, 高さ]。高さは、アドレスバーなどを除いた「見えている部分」。
   TALL … 選んだクーポンの予約ボタンまで、シートの中を動かさなくても見えているはずの画面（幅 360px 以上・高さ 640px 以上） */
const SIZES = [[320, 568], [360, 640], [375, 553], [390, 664], [430, 739], [768, 1024], [1366, 800]];
const TALL = ([w, h]) => w >= 360 && h >= 640;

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

/* ページの中で実行する：1つの案内（#guide か #guideInSheet）の、今の様子 */
function read(sel) {
    const guide = document.querySelector(sel);
    if (!guide) { return null; }
    const seen = el => {
        if (!el || !el.getClientRects().length || getComputedStyle(el).visibility === 'hidden') { return false; }
        let o = 1; for (let n = el; n && n.nodeType === 1; n = n.parentElement) { o *= parseFloat(getComputedStyle(n).opacity); }
        return o > 0.99;
    };
    const flat = el => (el ? el.innerText.replace(/\s+/g, '') : '');
    const all = (s, root) => Array.from((root || guide).querySelectorAll(s));
    const link = a => ({ text: flat(a), href: a.href, tab: a.target === '_blank' && /(^|\s)noopener(\s|$)/.test(a.rel) });
    return {
        title: flat(guide.querySelector('.guide__ttl')), sub: flat(guide.querySelector('.guide__sub')),
        options: all('.guide__opt').filter(seen).map(o => ({ value: o.querySelector('input').value, label: flat(o.querySelector('b')) })),
        checked: all('input').filter(i => i.checked).map(i => i.value),
        name: Array.from(new Set(all('input').map(i => i.name))).join(),
        blank: seen(guide.querySelector('.guide__blank')) ? flat(guide.querySelector('.guide__blank')) : '',
        status: guide.querySelector('[role="status"]').textContent,
        tickets: all('.tkt').filter(seen).map(t => ({
            value: t.getAttribute('data-for'), name: flat(t.querySelector('.tkt__name')),
            was: all('.tkt__was s', t).filter(seen).map(flat).join(),
            days: all('.tkt__day', t).filter(seen).map(a => Object.assign(link(a), { day: flat(a.querySelector('span')), price: flat(a.querySelector('b')), go: flat(a.querySelector('i')) })),
            links: all('a[href]:not(.tkt__day)', t).filter(seen).map(link),
            text: flat(t)
        })),
        fine: all('.guide__fine a').filter(seen).map(link),
        text: flat(guide), raw: guide.textContent
    };
}

/* ページの中で実行する：シートの様子と、うしろのページの様子 */
function sheetState() {
    const el = document.getElementById('guideSheet'); const panel = el.querySelector('.isheet__panel'); const on = document.activeElement;
    return {
        hidden: el.hidden, open: el.classList.contains('is-open'), y: Math.round(window.scrollY), overflow: document.body.style.overflow,
        focusIn: panel.contains(on), focus: on ? (on.id ? '#' + on.id : on.tagName.toLowerCase() + '.' + String(on.className).trim().split(/\s+/).join('.')) : 'なし',
        expanded: Array.from(new Set(Array.from(document.querySelectorAll('[data-guide-open]')).map(o => o.getAttribute('aria-expanded')))).join(),
        named: (document.getElementById(panel.getAttribute('aria-labelledby')) || document.createElement('i')).textContent,
        guides: el.querySelectorAll('.guide').length
    };
}

/* ページの中で実行する：シート・ページの最後の案内・中ほどの選択肢（.ask）の、見た目の問題 */
function layout(arg) {
    const out = [];
    const guide = document.querySelector(arg.sel); const panel = arg.sheet ? guide.closest('.isheet__panel') : null;
    const seen = el => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
    const glyphs = el => {
        const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity; const mids = [];
        while (w.nextNode()) {
            if (!w.currentNode.nodeValue.trim()) { continue; }
            const g = document.createRange(); g.selectNodeContents(w.currentNode);
            Array.from(g.getClientRects()).filter(q => q.width > 1).forEach(q => {
                l = Math.min(l, q.left); r = Math.max(r, q.right); t = Math.min(t, q.top); b = Math.max(b, q.bottom);
                const m = q.top + q.height / 2; if (!mids.some(x => Math.abs(x - m) < q.height * 0.4)) { mids.push(m); }
            });
        }
        return { left: l, right: r, top: t, bottom: b, lines: mids.length };
    };
    const name = el => (el.innerText || el.getAttribute('aria-label') || '').replace(/\s+/g, '').slice(0, 14);
    const vw = window.innerWidth, vh = window.innerHeight;
    if (document.documentElement.scrollWidth > vw) { out.push('横スクロールが出る'); }
    let view = { top: -Infinity, bottom: Infinity };
    if (panel) {
        const p = panel.getBoundingClientRect(); view = p;
        if (p.left < -0.5 || p.right > vw + 0.5 || p.top < -0.5 || p.bottom > vh + 0.5) { out.push('シートが画面からはみ出す（' + [p.left, p.top, p.right, p.bottom].map(Math.round).join('・') + '）'); }
        if (panel.scrollWidth > panel.clientWidth + 1) { out.push('シートの中身が、横へはみ出す'); }
        const x = panel.querySelector('.isheet__close').getBoundingClientRect();
        /* 丸い × と、見出し・その下の文との間（丸の中心から、文字の一番近い所までの長さ − 丸の半径） */
        const near = s => {
            const el = guide.querySelector(s), t = glyphs(el), half = parseFloat(getComputedStyle(el).fontSize) / 2, mid = (t.top + t.bottom) / 2;
            const cx = x.left + x.width / 2, cy = x.top + x.height / 2;
            return Math.hypot(Math.max(0, cx - t.right), Math.max(0, mid - half - cy, cy - mid - half)) - x.width / 2;
        };
        if (x.width < 44 || x.height < 44) { out.push('閉じるボタンが 44px より小さい'); }
        if (x.top < p.top || x.right > p.right) { out.push('閉じるボタンが、シートからはみ出す'); }
        if (!panel.scrollTop) { [['.guide__ttl', '見出し'], ['.guide__sub', '見出しの下の文']].forEach(e => { const d = near(e[0]); if (d < 3) { out.push('閉じるボタンが、' + e[1] + 'に近すぎる（間が ' + d.toFixed(1) + 'px。3px 以上あける）'); } }); }
    }
    /* 案内の幅から、選択肢やクーポンがはみ出さない */
    const own = guide.getBoundingClientRect();
    guide.querySelectorAll('.guide__opt, .guide__blank, .tkt, .tkt__top, .tkt__use, .tkt__days, .tkt .btn').forEach(el => { const b = el.getBoundingClientRect(); if (!b.width) { return; } if (b.left < own.left - 0.5 || b.right > own.right + 0.5) { out.push('案内の幅からはみ出す（' + (b.right - own.right).toFixed(1) + 'px）: ' + (el.getAttribute('data-for') || name(el) || el.className)); } });
    /* 行の最後に、1〜2文字だけが折り返して残らない */
    guide.querySelectorAll('.guide__ttl, .guide__sub, .guide__fine, .tkt__name, .tkt__name small, .tkt__ask, .tkt__txt, .tkt__note').forEach(el => {
        if (!seen(el)) { return; }
        const size = parseFloat(getComputedStyle(el).fontSize);
        const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let prev = null;
        while (w.nextNode()) {
            if (!w.currentNode.nodeValue.trim()) { continue; }
            const g = document.createRange(); g.selectNodeContents(w.currentNode);
            Array.from(g.getClientRects()).filter(q => q.width > 1).forEach(q => { if (prev && Math.abs(q.top - prev.top) < q.height * 0.4) { prev = { top: q.top, width: prev.width + q.width }; } else { prev = { top: q.top, width: q.width, wrapped: !!prev }; } });
        }
        if (prev && prev.wrapped && prev.width < size * 2.4) { out.push('最後の行に、1〜2文字だけが残る: ' + name(el)); }
    });
    /* 押す所の大きさと、中の文字のはみ出し（左右 4px 以上あける）。選択肢は1行（シートの中の2×2では、セットだけが2行） */
    const inside = (el, frame, pad, lines) => {
        const g = glyphs(el), f = frame.getBoundingClientRect();
        if (g.left < f.left + pad - 0.5 || g.right > f.right - pad + 0.5 || g.top < f.top - 0.5 || g.bottom > f.bottom + 0.5) { out.push('文字がはみ出す: ' + name(el)); }
        if (lines && g.lines !== lines) { out.push('文字が ' + lines + ' 行でない（' + g.lines + ' 行）: ' + name(el)); }
    };
    guide.querySelectorAll('.guide__opt').forEach(o => {
        const b = o.getBoundingClientRect();
        if (b.height < 44) { out.push('選択肢が 44px より低い: ' + name(o)); }
        inside(o.querySelector('b'), o.querySelector('.guide__box'), 4, arg.sheet && o.querySelector('input').value === 'set' ? 2 : 1);
    });
    /* 押せるボタンだと分かる見た目：下の厚み（選んだものは、沈んで厚みがなくなる）と、右の矢印。上下のボタンの間（厚みを除く） */
    let above = -Infinity;
    guide.querySelectorAll('.guide__opt').forEach(o => {
        if (!seen(o)) { return; }
        const box = o.querySelector('.guide__box'), go = o.querySelector('.guide__go'), input = o.querySelector('input');
        /* 厚みは、ぼかしのない影の、下へのずれ（マウスを乗せた時は、外側に 1px の線が加わる） */
        const edge = Math.max(0, ...Array.from(getComputedStyle(box).boxShadow.matchAll(/0px ([\d.]+)px 0px [\d.]+px/g), m => parseFloat(m[1])));
        if (!(input && input.checked) && edge < 3) { out.push('選択肢に、ボタンの厚みがない（' + edge + 'px）: ' + name(o)); }
        if (arg.sheet) { if (go && seen(go)) { out.push('シートの中の選択肢に、矢印が出ている: ' + name(o)); } return; }
        if (!go || !seen(go) || go.getBoundingClientRect().width < 22) { out.push('選択肢に、右の矢印がない: ' + name(o)); }
        else if (glyphs(o.querySelector('b')).right > go.getBoundingClientRect().left - 7.5) { out.push('選択肢の文字が、右の矢印に近すぎる（間が ' + (go.getBoundingClientRect().left - glyphs(o.querySelector('b')).right).toFixed(1) + 'px。8px ほどあける）: ' + name(o)); }
        /* 矢印の向き：中ほどは右（シートが開く）、ページの最後は下（クーポンがすぐ下に出る） */
        const turn = go && seen(go) ? Math.round(new DOMMatrix(getComputedStyle(go.querySelector('svg')).transform).b) : 0;
        if (turn !== (arg.sel === '#guide' ? 1 : 0)) { out.push('選択肢の矢印の向きが違う: ' + name(o)); }
        const b = o.getBoundingClientRect();
        if (b.top - above < 8) { out.push('上の選択肢との間が 8px よりせまい（' + (b.top - above).toFixed(1) + 'px）: ' + name(o)); }
        above = b.bottom + 4;   /* 下の厚み 4px まで（選んだものは、その分だけ下へ沈む） */
    });
    const blank = guide.querySelector('.guide__blank');
    if (blank && seen(blank)) { inside(blank, blank, 8); }
    const books = [];
    guide.querySelectorAll('.tkt').forEach(t => {
        if (!seen(t)) { return; }
        t.querySelectorAll('.tkt__name, .tkt__was, .tkt__ask, .tkt__txt, .tkt__note').forEach(el => { if (seen(el)) { inside(el, t, 6); } });
        t.querySelectorAll('.tkt__days').forEach(d => {
            if (!seen(d)) { return; }
            const f = d.getBoundingClientRect(), l = d.firstElementChild.getBoundingClientRect(), r = d.lastElementChild.getBoundingClientRect();
            if (Math.abs(l.left - f.left) > 1 || Math.abs(r.right - f.right) > 1) { out.push('価格のボタンが、クーポンの幅いっぱいに並んでいない（左 ' + (l.left - f.left).toFixed(1) + '・右 ' + (f.right - r.right).toFixed(1) + 'px 空いている）: ' + name(d)); }
        });
        t.querySelectorAll('.tkt__day').forEach(a => {
            if (!seen(a)) { return; }
            books.push(a); a.querySelectorAll('span, b, i').forEach(el => inside(el, a, 4, 1));
        });
        t.querySelectorAll('.btn').forEach(a => {
            if (!seen(a)) { return; }
            books.push(a); inside(a.querySelector('.btn__txt'), a, 8, 1);
            if (glyphs(a.querySelector('.btn__txt')).right > a.querySelector('.btn__arrow').getBoundingClientRect().left - 4) { out.push('ボタンの文字が、右の矢印に重なる: ' + name(a)); }
        });
    });
    books.forEach(a => {
        const b = a.getBoundingClientRect();
        if (b.height < 44) { out.push('予約ボタンが 44px より低い: ' + name(a)); }
        if (panel && (b.top < view.top - 0.5 || b.bottom > view.bottom + 0.5)) { out.push('選んだクーポンの予約ボタンが、画面の外にある: ' + name(a)); }
    });
    if (panel && arg.tall && panel.scrollTop > 0.5) { out.push('選んだ後に、シートの中が ' + Math.round(panel.scrollTop) + 'px 動いた（この画面では、動かさなくても見えるはず）'); }
    return { out, books: books.length, height: panel ? Math.round(panel.getBoundingClientRect().height) : 0, room: panel ? panel.scrollHeight - panel.clientHeight : 0 };
}

/* 答えを選んだ後の案内が、MENU と時期のとおりか（違う所を返す） */
function answerWrong(g, item, mode, where) {
    const bad = [], ng = m => bad.push(where + '「' + item.label + '」: ' + m);
    const same = (what, got, want) => { if (got !== want) { ng(what + 'が「' + got + '」（「' + want + '」のはず）'); } };
    if (g.checked.join() !== item.value) { ng('選ばれている答えが違う（' + (g.checked.join() || 'なし') + '）'); }
    if (g.blank) { ng('選んだ後も「' + BLANK + '」が見えている'); }
    if (g.tickets.map(t => t.value).join() !== item.value) { ng('見えているクーポンが違う（' + (g.tickets.map(t => t.value).join('、') || 'なし') + '）'); return bad; }
    const t = g.tickets[0];
    const priced = !!item.days && mode !== 'after';
    same('名前', t.name, item.name);
    same('通常価格', t.was, priced ? item.was : '');
    same('来店の日と価格', t.days.map(d => d.day + d.price + '→' + d.href).join('、'), priced ? item.days.map(d => d[0] + d[1] + '→' + d[2]).join('、') : '');
    same('ボタンとリンク先', t.links.map(l => l.text + '→' + l.href).join('、'), priced ? '' : item.links.map(l => l[0] + '→' + l[1]).join('、'));
    if (t.days.some(d => d.go !== '予約へ進む')) { ng('来店の日のボタンに「予約へ進む」がない'); }
    if (!t.days.concat(t.links).every(l => l.tab)) { ng('リンクが新しいタブ（target="_blank" rel="noopener"）で開かない'); }
    item.notes.forEach(n => { if (!t.text.includes(n)) { ng('「' + n + '」がない'); } });
    if (priced && item.until !== false && !t.text.includes(UNTIL[mode].say)) { ng('「' + UNTIL[mode].say + '」がない'); }
    if (priced && item.until === false && /まで|12月|12\//.test(t.text)) { ng('期限が書いてある（ホットペッパーのこのクーポンには、期限が書いていない）: ' + t.text); }
    if (priced) { UNTIL[mode].not.forEach(d => { if (g.text.includes(d)) { ng('「' + d + '」が見えている'); } }); }
    if (!priced && GONE.test(t.text)) { ng('価格か期限が見えている（「' + GONE.exec(t.text)[0] + '」）: ' + t.text); }
    return bad;
}
/* 選ぶ前の案内（違う所を返す） */
function blankWrong(g, where) {
    const bad = [];
    if (g.checked.length) { bad.push(where + ': 選ぶ前なのに「' + g.checked.join() + '」が選ばれている'); }
    if (g.tickets.length) { bad.push(where + ': 選ぶ前なのに、クーポンが見えている（' + g.tickets.map(t => t.value).join('、') + '）'); }
    if (!g.blank.includes(BLANK)) { bad.push(where + ': 選ぶ前に「' + BLANK + '」が見えていない'); }
    if (g.status) { bad.push(where + ': 選ぶ前なのに、読み上げの文がある（' + g.status + '）'); }
    return bad;
}
/* いつでも同じはずの所（違う所を返す） */
function frameWrong(g, where) {
    const bad = [];
    if (g.title !== TITLE) { bad.push(where + ': 見出しが「' + g.title + '」（「' + TITLE + '」のはず）'); }
    if (g.sub !== SUB) { bad.push(where + ': 見出しの下の文が「' + g.sub + '」（「' + SUB + '」のはず）'); }
    const got = g.options.map(o => o.value + '=' + o.label).join('、'), want = MENU.map(m => m.value + '=' + m.label).join('、');
    if (got !== want) { bad.push(where + ': 選択肢が「' + got + '」（「' + want + '」のはず）'); }
    if (g.fine.length !== 1 || g.fine[0].href !== LIST || !g.fine[0].tab) { bad.push(where + ': 「すべてのクーポンを見る」のリンクが違う（' + JSON.stringify(g.fine) + '）'); }
    if (/平日/.test(g.raw)) { bad.push(where + ': 「平日」と書いてある（土日祝以外、と書く）'); }
    return bad;
}

(async () => {
    const server = await serve();
    const base = 'http://127.0.0.1:' + server.address().port + '/';
    const browser = await chromium.launch();
    const lines = [], problems = [];
    /* 1つの検査の中で見つけた問題を書きとめる。すぐに全体の一覧にも足すので、途中で止まっても、そこまでの分が出る */
    const report = prefix => { const bad = []; return [bad, m => { bad.push(prefix + m); problems.push(prefix + m); }]; };

    /* ページを開く。js/lp.js の起動に5秒より長くかかると、ページは JavaScript なしの表示になる（index.html の __lpGuard）。
       ほかの検査と同時に走らせて、パソコンが混み合っている時に起きるので、開き直す。何度開いても同じなら、ページの問題 */
    async function load(page, go) {
        for (let i = 0; i < 3; i++) {
            await (i ? page.reload({ waitUntil: 'load' }) : go());
            if (await page.evaluate(() => document.documentElement.classList.contains('js'))) { return; }
        }
        throw new Error('html に js の class がない（js/lp.js が5秒以内に起動しないか、案内を組めない）');
    }
    async function open({ w = 390, h = 664, time = TIMES.xmas, js = true, clock = 'fixed', block = null, reduce = true }) {
        const touch = w < 1024;
        const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: touch, hasTouch: touch, javaScriptEnabled: js, reducedMotion: reduce ? 'reduce' : 'no-preference' });
        if (clock === 'fixed') { await ctx.clock.setFixedTime(time); }
        if (clock === 'steps') { await ctx.clock.install({ time: new Date(time.getTime() - 10000) }); }
        await ctx.route(u => !u.href.startsWith(base) || (block && block.test(u.href)), r => r.abort());
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
        const go = () => page.goto(base + 'index.html', { waitUntil: 'load' });
        await (js && !block && clock === 'fixed' ? load(page, go) : go());
        if (clock === 'steps') { await page.clock.pauseAt(time); }
        return { ctx, page, errors };
    }
    const option = (root, value) => root + ' .guide__opt:has(input[value="' + value + '"])';
    /* 選んで、そのクーポンが見えるまで待つ（出てこなければ、そのまま進んで、後の確かめで問題にする） */
    async function choose(page, root, value) {
        await page.click(option(root, value));
        await page.waitForFunction(([r, v]) => { const t = document.querySelector(r + ' .tkt[data-for="' + v + '"]'); const c = getComputedStyle(t); return c.visibility === 'visible' && parseFloat(c.opacity) > 0.99; }, [root, value], { timeout: 2000 }).catch(() => {});
    }
    const isOpen = page => page.waitForFunction(() => { const s = document.getElementById('guideSheet'); return !s.hidden && s.classList.contains('is-open') && getComputedStyle(s.firstElementChild).transform === 'none'; }, null, { timeout: 3000 }).then(() => true, () => false);
    /* 中ほどの選択肢を押す・押して案内を開く。押せない時と開かない時は、その先を確かめられないので、理由を出してその検査を終える */
    const chip = value => ASK + ' a[data-guide-open="' + value + '"]';
    const press = (page, value) => page.click(chip(value), { timeout: 5000 }).catch(() => { throw new Error('中ほどの選択肢（' + value + '）が押せない。無いか、見えないか、ほかのものに隠れている（この先は確かめられない）'); });
    async function openGuide(page, value) {
        await press(page, value);
        if (!(await isOpen(page))) { throw new Error('中ほどの選択肢（' + value + '）を押しても、クーポンの案内のシートが開かない（この先は確かめられない）'); }
    }
    const isClosed = page => page.waitForFunction(() => document.getElementById('guideSheet').hidden, null, { timeout: 3000 }).then(() => true, () => false);

    /* 予約ボタンの行き先（見えていないものも含めて、ホットペッパーへのリンクをすべて見る） */
    async function books() {
        const [bad, ng] = report('予約ボタンの行き先: ');
        const { ctx, page, errors } = await open({});
        const all = await page.evaluate(() => Array.from(document.querySelectorAll('a[href]')).filter(a => /hotpepper/.test(a.href)).map(a => ({
            href: a.href, text: a.textContent.replace(/\s+/g, ''), tab: a.target === '_blank' && /(^|\s)noopener(\s|$)/.test(a.rel), guide: a.hasAttribute('data-guide-open'),
            ticket: !!a.closest('.tkt'), offer: !!a.closest('#bf, #xmas')
        })));
        let own = 0;
        all.forEach(a => {
            const name = '「' + a.text.slice(0, 24) + '」';
            /* 決まったクーポンを予約するボタン（例外）：クーポンを選んだ状態の予約ページか、クーポンの一覧 */
            if (a.ticket || (a.offer && a.text.includes('このクーポンで予約する'))) {
                own += 1;
                const id = (/couponId=(CP\d+)/.exec(a.href) || [])[1];
                if (a.href !== LIST && a.href !== RESERVE(id)) { ng(name + 'が、クーポンの予約ページにも、クーポンの一覧にもつながらない（' + a.href + '）'); }
            } else if (a.href !== LIST) { ng(name + 'が、クーポンの一覧につながらない（' + a.href + '）'); }
            if (!a.tab) { ng(name + 'が、新しいタブ（target="_blank" rel="noopener"）で開かない'); }
            if (a.guide) { ng(name + 'に data-guide-open が付いている（予約ボタンでは、質問を開かない）'); }
        });
        const found = await page.evaluate(list => list.map(([sel]) => Array.from(document.querySelectorAll(sel)).map(a => a.href)), BOOKS.concat([['#bf .btn--book', ''], ['#xmas .btn--book', '']]));
        BOOKS.forEach(([sel, name], i) => { if (!found[i].length || found[i].some(h => h !== LIST)) { ng(name + 'の予約ボタン（' + sel + '）がないか、クーポンの一覧につながらない（' + (found[i].join('、') || 'なし') + '）'); } });
        ['ブラックフライデーの枠', 'クリスマスの枠'].forEach((name, i) => { const n = found[BOOKS.length + i].filter(h => h === LIST).length; if (n !== 1) { ng(name + 'の、クーポンの一覧へつながるボタンが ' + n + ' つ（1つのはず）'); } });

        /* 実際に押す：クーポンの一覧が新しいタブで開き、このページはそのまま（質問は開かない） */
        const asked = new Promise(resolve => ctx.on('request', r => { if (r.isNavigationRequest() && !r.url().startsWith(base)) { resolve(r.url()); } }));
        const tab = ctx.waitForEvent('page', { timeout: 5000 }).then(() => true, () => false);
        await page.click('.fv__cta');
        const went = await Promise.race([asked, page.waitForTimeout(5000).then(() => 'なし')]);
        if (went !== LIST || !(await tab)) { ng('ファーストビューのボタンを押しても、クーポンの一覧が新しいタブで開かない（' + went + '）'); }
        if (!page.url().startsWith(base) || !(await page.evaluate(sheetState)).hidden) { ng('ファーストビューのボタンを押すと、クーポンの案内が開くか、ページが移る'); }
        errors.forEach(e => ng('JSエラー: ' + e));
        await ctx.close();
        lines.push(['a-books', '予約ボタンの行き先: ホットペッパーへのリンク ' + all.length + ' つ（クーポンの一覧 ' + all.filter(a => a.href === LIST).length + '・決まったクーポンの予約ページ ' + all.filter(a => a.href !== LIST).length + '。例外のボタン ' + own + '）、ファーストビューのボタン → ' + went + ' … ' + (bad.length ? '問題 ' + bad.length + ' 件' : '問題なし')]);
    }

    /* 中ほどの選択肢と答え（時期ごと。動く演出は、クリスマスの時だけ止めずに確かめる） */
    async function flow(mode) {
        const say = [], [bad, ng] = report(MODE_NAME[mode] + ': ');
        const { ctx, page, errors } = await open({ time: TIMES[mode], reduce: mode !== 'xmas' });
        const place = await page.evaluate(() => Array.from(document.querySelectorAll('[data-guide-open]')).map(o => ({ pick: o.getAttribute('data-guide-open'), tag: o.tagName, href: o.getAttribute('href'), target: o.target, popup: o.getAttribute('aria-haspopup'), shown: o.getClientRects().length > 0 })));
        const known = await page.evaluate(list => list.map(s => Array.from(document.querySelectorAll(s)).filter(o => o.getClientRects().length > 0).length), OPENERS.map(o => o.sel));
        known.forEach((n, i) => { if (n !== 1) { ng(OPENERS[i].what + 'が ' + n + ' つ見えている（1つのはず）'); } });
        if (place.length !== OPENERS.length) { ng('data-guide-open の付いたものが ' + place.length + ' つ（中ほどの選択肢の ' + OPENERS.length + ' つだけのはず。予約ボタンには付けない）'); }
        place.forEach((o, i) => {
            const want = OPENERS[i] || { what: (i + 1) + ' 番目の data-guide-open' };
            if (o.tag !== 'A' || o.href !== '#guide' || o.target) { ng(want.what + 'の行き先が違う（' + o.href + '。#guide のはず）'); }
            if (o.pick !== want.pick) { ng(want.what + 'の data-guide-open が「' + o.pick + '」（「' + want.pick + '」のはず）'); }
            if (o.popup !== 'dialog') { ng(want.what + 'に aria-haspopup="dialog" がない'); }
            if (!o.shown) { ng(want.what + 'が見えない'); }
        });
        /* 質問の文と、選択肢の絵と文字は、ページの最後の案内と同じ */
        const twin = await page.evaluate(([ask, values]) => {
            const a = document.querySelector(ask), g = document.getElementById('guide');
            const html = el => (el ? el.outerHTML : 'なし');
            const words = ['.guide__ttl', '.guide__sub'].map(s => [a, g].map(r => { const el = r && r.querySelector(s); return el ? el.innerText.trim() : 'なし'; }));
            const boxes = values.filter(v => html(a && a.querySelector('[data-guide-open="' + v + '"] .guide__box')) !== html(g.querySelector('.guide__opt:has(input[value="' + v + '"]) .guide__box')));
            return { words, boxes, order: a ? Array.from(a.children).map(e => e.className).join('、') : 'なし' };
        }, [ASK, MENU.map(m => m.value)]);
        twin.words.forEach(([mid, end]) => { if (mid !== end || mid === 'なし') { ng('中ほどの質問の文が、ページの最後の案内と違う（「' + mid + '」と「' + end + '」）'); } });
        if (twin.boxes.length) { ng('中ほどの選択肢の絵か文字が、ページの最後の案内と違う（' + twin.boxes.join('、') + '）'); }
        const first = await page.evaluate(sheetState);
        if (!first.hidden || first.guides) { ng('開く前から、シートが出ているか、写しができている'); }

        /* 押している間は、下の厚みの分だけ沈む（指を離さずに外へずらして、押したことにはしない） */
        await page.hover(OPENERS[0].sel); await page.mouse.down();
        const sinks = await page.waitForFunction(s => new DOMMatrix(getComputedStyle(document.querySelector(s + ' .guide__box')).transform).m42 >= 3, OPENERS[0].sel, { timeout: 3000 }).then(() => true, () => false);
        await page.mouse.move(2, 2); await page.mouse.up();
        if (!sinks) { ng('中ほどの選択肢を押している間、ボタンが沈まない'); }
        /* キーボードの枠（:focus-visible）が当たった状態にした時の、選択肢の枠。iPhone のブラウザは、閉じて戻したフォーカスにも当てる */
        const cdp = await ctx.newCDPSession(page);
        await cdp.send('DOM.enable'); await cdp.send('CSS.enable');
        const ring = async sel => {
            const { root } = await cdp.send('DOM.getDocument'); const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: sel });
            await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['focus', 'focus-visible'] });
            const style = await page.evaluate(s => getComputedStyle(document.querySelector(s)).outlineStyle, sel);
            await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] });
            return style;
        };

        /* 4つの選択肢を、上から順に押す。閉じ方は ×・背景・Esc の順に替える */
        const ways = ['×', '背景', 'Esc'];
        let turn = 0;
        for (const o of OPENERS.filter((_, i) => known[i] === 1)) {
            await page.evaluate(s => document.querySelector(s).scrollIntoView({ block: 'center', behavior: 'instant' }), o.sel);
            const y = await page.evaluate(() => Math.round(window.scrollY));
            await page.click(o.sel);
            if (!(await isOpen(page))) { ng(o.what + 'を押しても、シートが開かない'); continue; }
            const s = await page.evaluate(sheetState); const g = await page.evaluate(read, '#guideInSheet');
            if (!s.focusIn) { ng(o.what + ': 開いた時に、フォーカスがシートへ移らない（' + s.focus + '）'); }
            if (s.y !== y) { ng(o.what + ': 開いた時に、ページが動いた（' + y + ' → ' + s.y + 'px）'); }
            if (s.overflow !== 'hidden' || s.expanded !== 'true') { ng(o.what + ': 開いている間の、ページの止め方か aria-expanded が違う（' + s.overflow + '・' + s.expanded + '）'); }
            if (s.named !== TITLE || s.guides !== 1) { ng(o.what + ': シートの名前か、中の案内の数が違う（「' + s.named + '」・' + s.guides + '）'); }
            frameWrong(g, o.what).forEach(ng);
            answerWrong(g, MENU.find(m => m.value === o.pick), mode, o.what).forEach(ng);
            const how = ways[turn++ % 3];
            if (how === '×') { await page.click('#guideSheet .isheet__close'); } else if (how === 'Esc') { await page.keyboard.press('Escape'); } else { await page.mouse.click(195, 8); }
            if (!(await isClosed(page))) { ng(o.what + ': ' + how + 'で閉じない'); continue; }
            const c = await page.evaluate(sheetState); const back = await page.evaluate(q => document.activeElement === document.querySelector(q), o.sel);
            if (!back) { ng(o.what + ': ' + how + 'で閉じた後、フォーカスが押した選択肢へ戻らない（' + c.focus + '）'); }
            const line = await ring(o.sel);
            if ((line === 'none') !== (how !== 'Esc')) { ng(o.what + ': ' + how + 'で閉じた後の枠が違う（' + line + '。指・マウスでは出さず、キーボードでは出す）'); }
            if (c.y !== y || c.overflow || c.expanded !== 'false') { ng(o.what + ': ' + how + 'で閉じた後の様子が違う（位置 ' + y + ' → ' + c.y + '・' + c.overflow + '・' + c.expanded + '）'); }
            say.push(o.what + '（' + how + 'で閉じる）');
        }

        /* 4つの答え：シートの中と、ページの最後の案内。片方で選んでも、もう片方は変わらない */
        await openGuide(page, 'any');
        for (const m of MENU) {
            await choose(page, '#guideInSheet', m.value);
            const g = await page.evaluate(read, '#guideInSheet');
            answerWrong(g, m, mode, 'シート').forEach(ng);
            if (!g.status) { ng('シート「' + m.label + '」: 読み上げの文が変わらない'); }
            /* 予約ボタンが、ほかのものに隠れず、押せる所にある（押した時の移動はしない） */
            await page.locator('#guideInSheet .tkt[data-for="' + m.value + '"] a[href*="hotpepper"] >> visible=true').first().click({ trial: true, timeout: 3000 }).catch(() => ng('シート「' + m.label + '」: 予約ボタンが押せない（隠れているか、動いている）'));
        }
        blankWrong(await page.evaluate(read, '#guide'), 'シートで選んだ後の、ページの最後の案内').forEach(ng);
        const names = await page.evaluate(() => ['#guide', '#guideInSheet'].map(s => document.querySelector(s + ' input').name));
        if (names[0] === names[1]) { ng('シートとページの最後の案内の、ラジオボタンの名前が同じ（片方で選ぶと、もう片方が外れる）'); }

        /* キーボード：矢印キーで選べる。Tab は、シートの中だけを回る */
        await page.focus('#guideInSheet input[value="lash"]');
        await page.keyboard.press('ArrowDown');
        await page.waitForTimeout(350);
        answerWrong(await page.evaluate(read, '#guideInSheet'), MENU[1], mode, '矢印キーで選んだ').forEach(ng);
        const loop = await page.evaluate(() => {
            const p = document.querySelector('#guideSheet .isheet__panel');
            const stops = Array.from(p.querySelectorAll('a[href], button')).filter(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
            stops[stops.length - 1].focus(); return stops.length;
        });
        await page.keyboard.press('Tab');
        const t1 = await page.evaluate(() => document.activeElement.classList.contains('isheet__close'));
        await page.keyboard.press('Shift+Tab');
        const t2 = await page.evaluate(() => document.activeElement.closest('.guide__fine') !== null);
        if (!t1 || !t2) { ng('Tab が、シートの中を回らない（最後 → 最初 ' + t1 + '・最初 → 最後 ' + t2 + '）'); }
        let out = 0;
        for (let i = 0; i < loop + 3; i++) { await page.keyboard.press('Tab'); if (!(await page.evaluate(() => document.querySelector('#guideSheet .isheet__panel').contains(document.activeElement)))) { out += 1; } }
        if (out) { ng('Tab で、シートの外へ出る（' + out + ' 回）'); }
        await page.keyboard.press('Escape'); await isClosed(page);
        /* × をキーボードで押して閉じた時も、枠が出る。マウスで閉じた後にキーを押すと、枠が出るようになる */
        await openGuide(page, 'lash'); await page.focus('#guideSheet .isheet__close'); await page.keyboard.press('Enter'); await isClosed(page);
        if ((await ring(chip('lash'))) === 'none') { ng('× をキーボードで押して閉じた後、選択肢に枠が出ない'); }
        await openGuide(page, 'lash'); await page.click('#guideSheet .isheet__close'); await isClosed(page);
        const quiet = await ring(chip('lash')); await page.keyboard.press('Shift'); const again = await ring(chip('lash'));
        if (quiet !== 'none' || again === 'none') { ng('マウスで閉じた後の枠が違う（閉じた時 ' + quiet + '・キーを押した後 ' + again + '）'); }
        /* もう一度開くと、前の答えは残らず、押した選択肢のクーポンが出る */
        await openGuide(page, 'brow');
        answerWrong(await page.evaluate(read, '#guideInSheet'), MENU[2], mode, 'もう一度開いた時').forEach(ng);
        await page.keyboard.press('Escape'); await isClosed(page);

        /* ページの最後の案内 */
        await page.evaluate(() => document.getElementById('guide').scrollIntoView({ block: 'center', behavior: 'instant' }));
        const g0 = await page.evaluate(read, '#guide');
        frameWrong(g0, 'ページの最後の案内').concat(blankWrong(g0, 'ページの最後の案内')).forEach(ng);
        for (const m of MENU) {
            await choose(page, '#guide', m.value);
            answerWrong(await page.evaluate(read, '#guide'), m, mode, 'ページの最後の案内').forEach(ng);
        }

        /* ほかの所に書いてある価格と同じか（「メニュー・料金」の「初めての方限定」と、キャンペーンの枠） */
        if (mode !== 'after') {
            const written = await page.evaluate(sec => {
                const flat = el => (el ? el.innerText.replace(/\s+/g, '') : '');
                const yen = (t, re) => { const m = re.exec(t); return m ? Number(m[1].replace(/,/g, '')) : null; };
                const row = (el, price, was, note) => ({ where: flat(el.querySelector('h3, h4')), price: yen(flat(el.querySelector(price)), /¥([\d,]+)/), was: yen(flat(el.querySelector(was)), /¥([\d,]+)/), note: flat(el.querySelector(note)) });
                return Array.from(document.querySelectorAll('#first-visit .xmas-until')).map(e => row(e, '.mitem__price', '.mitem__desc', '.mitem__desc')).concat(Array.from(document.querySelectorAll(sec + ' .xoffer__item')).map(e => row(e, '.xoffer__price b', '.xoffer__price s', '.xoffer__note')));
            }, mode === 'bf' ? '#bf' : '#xmas');
            if (written.length !== 4) { ng('ほかの所の初回価格が ' + written.length + ' つ（「初めての方限定」2つ・キャンペーンの枠2つのはず）'); }
            written.forEach(r => {
                const m = MENU[/眉毛WAX/.test(r.where) ? 1 : 0]; const n = v => Number(v.replace(/[¥,]/g, ''));
                const plus = /土日祝は[＋+]([\d,]+)円/.exec(r.note), full = /土日祝は¥([\d,]+)/.exec(r.note);
                const weekend = plus ? r.price + Number(plus[1].replace(/,/g, '')) : full ? Number(full[1].replace(/,/g, '')) : null;
                const got = [r.price, weekend, r.was].join('・'), want = [n(m.days[0][1]), n(m.days[1][1]), n(m.was)].join('・');
                if (got !== want) { ng('「' + r.where + '」に書いてある価格（ふだん・土日祝・通常）が ' + got + '（案内では ' + want + '）'); }
            });
            say.push('ほかの所の初回価格 ' + written.length + ' つと同じ');
            /* 通常価格は、「メニュー・料金」の同じメニューの金額と同じ */
            const list = await page.evaluate(() => Array.from(document.querySelectorAll('#menu .mitem')).filter(e => !e.closest('#first-visit')).map(e => ['h4', '.mitem__price'].map(s => { const x = e.querySelector(s); return x ? x.innerText.replace(/\s+/g, '') : ''; })));
            const usual = MENU.filter(m => m.was);
            usual.forEach(m => {
                const got = list.filter(r => r[0] === m.menu).map(r => r[1]).join('・') || 'なし';
                if (got !== m.was + '（税込）') { ng('「メニュー・料金」の「' + m.menu + '」が ' + got + '（案内の通常価格は ' + m.was + '）'); }
            });
            say.push('通常価格 ' + usual.length + ' つがメニューの金額と同じ');
        }

        /* 新しいタブで開く操作は、じゃましない。読み込み直すと、選ぶ前に戻る */
        for (const key of ['ctrlKey', 'metaKey', 'shiftKey']) {
            const r = await page.evaluate(([k, s]) => {
                const a = document.querySelector(s); let stopped = null;
                document.addEventListener('click', e => { stopped = e.defaultPrevented; e.preventDefault(); }, { once: true });
                a.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, [k]: true }));
                return { stopped, open: !document.getElementById('guideSheet').hidden };
            }, [key, chip('lash')]);
            if (r.stopped !== false || r.open) { ng(key + ' を押しながらのクリックを、じゃましている（止めた=' + r.stopped + '・シート=' + r.open + '）'); }
        }
        await load(page, () => page.reload({ waitUntil: 'load' }));
        blankWrong(await page.evaluate(read, '#guide'), '読み込み直した後').forEach(ng);
        errors.forEach(e => ng('JSエラー: ' + e));
        await ctx.close();
        lines.push(['flow-' + mode, MODE_NAME[mode] + '（390×664）: ' + say.join('、') + '。4つの答え × シートとページの最後 … ' + (bad.length ? '問題 ' + bad.length + ' 件' : '問題なし')]);
    }

    /* 見た目（クリスマスと期間後。中ほどの選択肢と、シートと、ページの最後の案内） */
    async function looks(size) {
        const [w, h] = size, notes = [], found = [];
        for (const mode of ['xmas', 'after']) {
            const [bad, ng] = report(MODE_NAME[mode] + ' ' + w + '×' + h + ': '); found.push(bad);
            const { ctx, page, errors } = await open({ w, h, time: TIMES[mode] });
            (await page.evaluate(layout, { sel: ASK })).out.forEach(m => ng('中ほどの選択肢: ' + m));
            /* シート：4つの選択肢から、それぞれ開いた時と、シートの中で選び直した時 */
            const arg = { sel: '#guideInSheet', sheet: true, tall: TALL(size) };
            const sheet = async (m, how) => {
                await page.waitForTimeout(60);
                const r = await page.evaluate(layout, arg);
                r.out.forEach(x => ng('シート「' + m.label + '」（' + how + '）: ' + x));
                if (!r.books) { ng('シート「' + m.label + '」（' + how + '）: 予約ボタンが見つからない'); }
                return r;
            };
            let r0 = null;
            for (const m of MENU) {
                await openGuide(page, m.value);
                r0 = await sheet(m, '開いた時');
                await page.keyboard.press('Escape'); await isClosed(page);
            }
            await openGuide(page, 'any');
            for (const m of MENU) { await choose(page, '#guideInSheet', m.value); await sheet(m, '選び直した時'); }
            await page.keyboard.press('Escape'); await isClosed(page);
            (await page.evaluate(layout, { sel: '#guide' })).out.forEach(x => ng('ページの最後（選ぶ前）: ' + x));
            for (const m of MENU) {
                await choose(page, '#guide', m.value);
                (await page.evaluate(layout, { sel: '#guide' })).out.forEach(x => ng('ページの最後「' + m.label + '」: ' + x));
            }
            errors.forEach(e => ng('JSエラー: ' + e));
            notes.push(MODE_NAME[mode] + ' シートの高さ ' + r0.height + 'px' + (r0.room > 0 ? '（中を ' + r0.room + 'px 動かせる）' : ''));
            await ctx.close();
        }
        const count = found.reduce((n, bad) => n + bad.length, 0);
        lines.push(['size-' + String(w).padStart(4, '0'), '見た目 ' + w + '×' + h + ': ' + notes.join('、') + ' … ' + (count ? '問題 ' + count + ' 件' : '問題なし')]);
    }

    /* 画面の幅を 1px ずつ変えた時の、中ほどとページの最後の選択肢。同じ問題は、起きる幅の範囲にまとめて出す */
    async function everyWidth(from, to) {
        const [bad, ng] = report('幅を 1px ずつ変えた時: '), found = new Map();
        const { ctx, page } = await open({ w: from, h: 700, time: TIMES.xmas });
        for (let w = from; w <= to; w++) {
            await page.setViewportSize({ width: w, height: 700 });
            await page.waitForFunction(x => window.innerWidth === x, w);
            for (const [sel, where] of [[ASK, '中ほど'], ['#guide', 'ページの最後']]) {
                (await page.evaluate(layout, { sel })).out.forEach(m => { const key = where + ': ' + m.replace(/-?[\d.]+px/g, '…px'); found.set(key, [(found.get(key) || [w])[0], w]); });
            }
        }
        found.forEach(([a, b], key) => ng(key + ' … 幅 ' + (a === b ? a : a + '〜' + b) + 'px'));
        await ctx.close();
        lines.push(['size-w' + from, '選択肢を、幅 ' + from + '〜' + to + 'px で 1px ずつ … ' + (bad.length ? '問題 ' + bad.length + ' 件' : '問題なし')]);
    }

    /* シートを開いたまま、時期が変わる時：[名前, 開く時刻, 前, 後] */
    async function turnOver(label, time, from, to) {
        const [bad, ng] = report(label + ': ');
        const { ctx, page, errors } = await open({ time, clock: 'steps' });
        await press(page, 'lash'); await page.clock.runFor(500);
        await page.click(option('#guideInSheet', 'set')); await page.clock.runFor(500);
        answerWrong(await page.evaluate(read, '#guideInSheet'), MENU[1], from, '前').forEach(ng);
        await page.clock.runFor(15000);
        answerWrong(await page.evaluate(read, '#guideInSheet'), MENU[1], to, '後').forEach(ng);
        errors.forEach(e => ng('JSエラー: ' + e));
        await ctx.close();
        lines.push(['turn-' + from, label + ': ' + MODE_NAME[from] + ' → ' + MODE_NAME[to] + ' … ' + (bad.length ? '問題 ' + bad.length + ' 件' : '問題なし')]);
    }

    /* JavaScript が動かない時と、js/lp.js が読み込めない時：ボタンでページの最後の案内へ移り、クーポンがすべて見える */
    async function noScript(label, opts, mode) {
        const [bad, ng] = report(label + ': ');
        const { ctx, page } = await open(opts);
        if (opts.clock === 'steps') { await page.clock.runFor(6000); }
        const js = await page.evaluate(() => document.documentElement.classList.contains('js'));
        if (js) { ng('html に js の class が残っている（案内が隠れたままになる）'); }
        await press(page, 'lash');
        await page.waitForFunction(() => { const b = document.getElementById('guide').getBoundingClientRect(); return b.top > -1 && b.top < window.innerHeight * 0.6; }, null, { timeout: 5000 }).catch(() => ng('中ほどの選択肢を押しても、ページの最後の案内へ移らない'));
        const g = await page.evaluate(read, '#guide');
        if (g.title !== TITLE && g.title !== '') { ng('見出しが違う: ' + g.title); }
        if (g.blank || g.options.length) { ng('選べない選択肢が見えている'); }
        if (g.tickets.map(t => t.value).join() !== MENU.map(m => m.value).join()) { ng('4つのクーポンが見えていない（' + (g.tickets.map(t => t.value).join('、') || 'なし') + '）'); }
        g.tickets.forEach(t => answerWrong(Object.assign({}, g, { tickets: [t], checked: [t.value], text: t.text }), MENU.find(m => m.value === t.value), mode, '').forEach(ng));
        await ctx.close();
        lines.push(['z-' + label, label + ': クーポン ' + g.tickets.length + ' 枚が見えている … ' + (bad.length ? '問題 ' + bad.length + ' 件' : '問題なし')]);
    }

    /* [名前, 検査] */
    const jobs = [['予約ボタンの行き先', () => books()]].concat(
        ['bf', 'xmas', 'after'].map(m => [MODE_NAME[m], () => flow(m)]),
        SIZES.map(s => ['見た目 ' + s.join('×'), () => looks(s)]),
        [[320, 400], [401, 480]].map(r => ['幅 ' + r.join('〜'), () => everyWidth(...r)]),
        [
            ['シートを開いたまま 12/16 0:00 を迎えた時', jst('2026-12-15T23:59:50'), 'bf', 'xmas'],
            ['シートを開いたまま 1/1 0:00 を迎えた時', jst('2026-12-31T23:59:50'), 'xmas', 'after']
        ].map(t => [t[0], () => turnOver(...t)]),
        [
            ['JavaScript が動かない時', { js: false, clock: 'none' }, 'after'],
            ['js/lp.js が読み込めない時', { clock: 'steps', block: /\/js\/lp\.js/ }, 'xmas']
        ].map(t => [t[0], () => noScript(...t)])
    );
    /* 4つずつ同時に進める。途中で止まった検査があっても、ほかの検査は続け、止まった理由を問題として出す */
    await Promise.all([0, 1, 2, 3].map(async () => {
        while (jobs.length) {
            const [name, run] = jobs.shift();
            await run().catch(e => { problems.push(name + ': ' + String((e && e.message) || e).split('\n')[0]); });
        }
    }));

    await browser.close();
    server.close();
    lines.sort((a, b) => (a[0] < b[0] ? -1 : 1)).forEach(l => console.log(l[1]));
    if (problems.length) {
        const list = Array.from(new Set(problems));
        console.log('\n問題 ' + list.length + ' 件');
        list.forEach(p => console.log('  - ' + p));
        process.exit(1);
    }
    console.log('\nALL CLEAR');
})().catch(err => { console.error('FAILED', err.message || err); process.exit(1); });
