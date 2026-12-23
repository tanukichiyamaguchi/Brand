#!/usr/bin/env node
/**
 * 離脱バナー（js/exit.js）の検査。ブラウザの時計を止めたり進めたりしながらページを開き、次を確かめる。
 * 問題が1件でもあれば終了コード1で終わる。
 *   スマホ（指で操作する端末・390px・360px・320px。360×740 は本文が3行になり、カードが画面に対していちばん高くなる幅）
 *     - 開いて 15 秒たつ前は、指で上へ素早く戻しても出ない（開いた直後と、15 秒の手前の 14 秒の時点で確かめる）
 *     - 指を使わない移動（ページ内リンク・プログラムでのスクロール）では出ない。ページ内リンクを押した直後も出ない
 *     - 15 秒たった後、指で上へ素早く戻すと出る（GA4 に exit_banner_view・exit_trigger=scroll_up、Clarity にイベントとタグ）
 *     - × で閉じる（exit_banner_close・close_method=button）。同じ訪問では二度と出ない（再読み込みしても出ない）
 *     - 予約（ホットペッパー）のボタンを先に押した人には出ない（ヘッダーの「予約する」・ファーストビューのボタン・クーポンの案内の中の予約ボタンで確かめる）
 *     - クーポンの案内を開いている間は出ない。メニューを選んで案内を開いただけの人には、閉じた後に出る
 *     - sessionStorage が使えないブラウザでも、エラーにならずに出る
 *     - 出た時に、カードが画面の幅に収まり、高さが画面の 50% 以下（本文を覆いすぎない）、閉じるボタンが 44px 以上、ボタンとリンクの文字がはみ出さない
 *     - 出た時にフォーカスがバナーへ移り、ページが動かない。× で閉じた後、フォーカスがバナーの中に残らず、ページが動かない
 *     - ブラックフライデー（12/15 まで）は「Black Friday」の飾りが付き、「Merry Christmas」は付かない
 *   パソコン（マウスで操作する端末・1366px）
 *     - 開いて 5 秒たつ前は、マウスが上端から出ても出ない（開いた直後と 4 秒の時点）。5 秒たった後は出る（exit_trigger=mouse_exit）
 *     - 出た時にフォーカスがバナーへ移る
 *     - バナーの中の LINE のボタンを押すと、バナーが閉じ、cta_click（lp_section=離脱バナー）・Google 広告のコンバージョン・
 *       Meta の Lead が送られる。閉じた後、フォーカスがバナーの中に残らない
 *     - クーポンの案内を開いている間は、マウスが上端から出ても出ない。案内を閉じた後は出る
 *     - Esc で閉じる（close_method=escape）
 *     - キーボードでファーストビューのリンク（続きへ送る一文）にいた人が、下まで読んだ所で出た時：フォーカスがバナーへ移り（バナー全体に枠線は出ない）、
 *       Esc で閉じると元のリンクへ戻る。どちらもページは動かない（元のリンクは画面の外のまま）
 *     - キャンペーンの飾り：クリスマスキャンペーン（12/16〜31）は「Merry Christmas」が付き、「Black Friday」は付かない。期間後はどちらも付かない
 *   どの場合も：GA4 のイベントは GA4（G-29VF3FWBLH）だけに送る。LINE・予約のリンク先がページのほかのボタンと同じ。JavaScript のエラーがない
 *
 * 必要なもの: Node.js と Playwright（Chromium）。クラウド環境には導入済み。
 * 使い方    : node tools/check-exit.js
 * 外部への通信はすべて止めている（計測タグ本体は読み込まないが、gtag()・clarity()・fbq() の呼び出しは記録に残るので、それを見る）。
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.xml': 'application/xml', '.txt': 'text/plain' };
const GA4_ID = 'G-29VF3FWBLH';
const LINE_CONVERSION = 'AW-18561212683/19mHCLbtw7odEIvC1pJF';
/* スマホの検査はブラックフライデーの間（12/15 まで）、パソコンの検査の1つ目はクリスマスキャンペーンの間（12/16〜31）、2つ目は期間後に開く */
const IN_BF = new Date('2026-12-10T12:00:00+09:00');
const IN_XMAS = new Date('2026-12-20T12:00:00+09:00');
const AFTER_XMAS = new Date('2027-01-05T12:00:00+09:00');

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

const wait = ms => new Promise(r => setTimeout(r, ms));

async function open(browser, base, { width, height, mobile, time, blockStorage }) {
    const ctx = await browser.newContext({ viewport: { width, height }, isMobile: !!mobile, hasTouch: !!mobile });
    await ctx.clock.install({ time });
    if (blockStorage) {
        await ctx.addInitScript(() => { Object.defineProperty(window, 'sessionStorage', { get() { throw new Error('storage blocked'); } }); });
    }
    await ctx.route(u => !u.href.startsWith(base), r => r.abort());
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
    await page.goto(base + 'index.html', { waitUntil: 'load' });
    /* 押したリンクで移動しないようにする（予約サイトなどへ行かない・ページ内で動かない） */
    await page.evaluate(() => document.addEventListener('click', e => { if (e.target.closest && e.target.closest('a[href]')) { e.preventDefault(); } }));
    return { ctx, page, errors };
}

/* ページの中の状態 */
const state = page => page.evaluate(() => {
    const b = document.getElementById('exitBanner');
    let stored;
    try { stored = window.sessionStorage.getItem('kate_exit_banner'); } catch (e) { stored = '(使えない)'; }
    return { hidden: b.hidden, open: b.classList.contains('is-open'), stored };
});
const events = (page, name) => page.evaluate(n => (window.dataLayer || []).filter(a => a && a[0] === 'event' && a[1] === n).map(a => a[2]), name);
const clarityCalls = page => page.evaluate(() => ((window.clarity && window.clarity.q) || []).map(a => Array.prototype.slice.call(a)));

/* 指で上へ素早く戻す（ページの下の方から、画面の高さより大きく一気に戻す） */
async function fling(page, { touch = true } = {}) {
    await page.evaluate(() => window.scrollTo({ top: 4200, behavior: 'instant' }));
    await wait(80);
    await page.evaluate(t => {
        if (t) { document.dispatchEvent(new Event('touchmove')); }
        window.scrollTo({ top: 900, behavior: 'instant' });
    }, touch);
    await wait(150);
}
/* マウスがページの上端から外へ出る */
const mouseExit = page => page.evaluate(() => document.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, clientX: 600, clientY: -4, relatedTarget: null })));

/* クーポンの案内を、ページの中ほどの選択肢から開く／閉じる（時計を止めているので、動きが終わるまで進める） */
async function openGuide(page, value) {
    await page.click('[data-guide-open="' + value + '"]');
    await page.clock.fastForward(600);
    await wait(500);
}
async function closeGuide(page) {
    await page.click('#guideSheet .isheet__close');
    await page.clock.fastForward(600);
}

/* 出ている時の見た目 */
const layout = page => page.evaluate(() => {
    const out = [];
    const card = document.querySelector('.exit__card').getBoundingClientRect();
    const vw = document.documentElement.clientWidth; const vh = window.innerHeight;
    if (card.left < 0 || card.right > vw + 0.5) { out.push('カードが画面の幅からはみ出す'); }
    if (card.bottom > vh + 0.5 || card.top < 0) { out.push('カードが画面の上下からはみ出す'); }
    if (card.height > vh * 0.5) { out.push('カードの高さが画面の 50% を超える（' + Math.round(card.height) + ' / ' + vh + 'px）'); }
    const book = document.querySelector('.exit__book'); const bk = book.getBoundingClientRect();
    if (book.getClientRects().length > 1 || bk.height > 44) { out.push('予約のリンクが2行に折り返す'); }
    const x = document.querySelector('.exit__close').getBoundingClientRect();
    if (x.width < 44 || x.height < 44) { out.push('閉じるボタンが小さい'); }
    const btn = document.querySelector('.exit .btn'); const b = btn.getBoundingClientRect();
    const r = document.createRange(); r.selectNodeContents(btn.querySelector('.btn__txt')); const t = r.getBoundingClientRect();
    const arrow = btn.querySelector('.btn__arrow').getBoundingClientRect();
    if (t.left < b.left + 8 || t.right > arrow.left - 4) { out.push('LINE のボタンの文字がはみ出す'); }
    if (document.documentElement.scrollWidth > vw) { out.push('横スクロールが出る'); }
    return { out, height: Math.round(card.height), vh };
});

(async () => {
    const server = await serve();
    const base = 'http://127.0.0.1:' + server.address().port + '/';
    const browser = await chromium.launch();
    const problems = [];
    const ng = msg => problems.push(msg);
    const allErrors = [];

    /* リンク先がほかのボタンと同じこと */
    {
        const { ctx, page, errors } = await open(browser, base, { width: 390, height: 844, mobile: true, time: IN_BF });
        const links = await page.evaluate(() => {
            const line = document.querySelector('#exitBanner a.exit__line'); const book = document.querySelector('#exitBanner a.exit__book');
            const others = sel => Array.from(document.querySelectorAll(sel)).filter(a => !a.closest('#exitBanner')).map(a => a.href);
            return { line: line && line.href, book: book && book.href, lineTarget: line && line.target, bookTarget: book && book.target, lineOthers: others('a[href*="s.lmes.jp"]'), bookOthers: others('a[href*="beauty.hotpepper.jp"]') };
        });
        if (!links.line || !links.lineOthers.includes(links.line)) { ng('バナーの LINE のリンク先が、ほかの LINE ボタンと違う: ' + links.line); }
        if (!links.book || !links.bookOthers.includes(links.book)) { ng('バナーの予約のリンク先が、ほかの予約ボタンと違う: ' + links.book); }
        if (links.lineTarget !== '_blank' || links.bookTarget !== '_blank') { ng('バナーのリンクが別タブで開かない'); }
        allErrors.push(...errors);
        await ctx.close();
    }

    /* スマホ：出る条件・出ない条件・閉じ方・見た目 */
    for (const [W, H] of [[390, 844], [360, 740], [320, 568]]) {
        const { ctx, page, errors } = await open(browser, base, { width: W, height: H, mobile: true, time: IN_BF });
        const tag = 'スマホ ' + W + 'px: ';
        await fling(page);
        if (!(await state(page)).hidden) { ng(tag + '開いた直後に出た'); }
        await page.clock.fastForward(13500);
        await fling(page);
        if (!(await state(page)).hidden) { ng(tag + '開いて 15 秒たつ前（14 秒の時点）に出た'); }
        await page.clock.fastForward(2500);
        await fling(page, { touch: false });
        if (!(await state(page)).hidden) { ng(tag + '指を使わないスクロールで出た'); }
        await page.evaluate(() => document.querySelector('.foot__links a[href^="#"]').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })));
        await fling(page);
        if (!(await state(page)).hidden) { ng(tag + 'ページ内リンクを押した直後に出た'); }
        await page.clock.fastForward(2000);
        await fling(page);
        let s = await state(page);
        const views = await events(page, 'exit_banner_view');
        const cl = await clarityCalls(page);
        console.log(tag + '指で上へ素早く戻した後: 出た=' + !s.hidden + '  exit_banner_view=' + JSON.stringify(views) + '  記録=' + s.stored);
        if (s.hidden || !s.open) { ng(tag + '15 秒たった後に指で上へ素早く戻しても出ない'); }
        if (views.length !== 1 || views[0].exit_trigger !== 'scroll_up' || views[0].send_to !== GA4_ID) { ng(tag + 'exit_banner_view が違う: ' + JSON.stringify(views)); }
        if (!cl.some(c => c[0] === 'event' && c[1] === 'exit_banner_view') || !cl.some(c => c[0] === 'set' && c[1] === 'exit_banner' && c[2] === 'scroll_up')) { ng(tag + 'Clarity のイベントかタグがない'); }
        if (s.stored !== 'shown') { ng(tag + '出したことが記録されていない: ' + s.stored); }
        const f1 = await page.evaluate(() => ({ on: document.activeElement === document.getElementById('exitBanner'), y: Math.round(window.scrollY) }));
        console.log(tag + '出た時のフォーカス: バナー=' + f1.on + '  ページの位置=' + f1.y + 'px');
        if (!f1.on) { ng(tag + '出た時にフォーカスがバナーへ移らない'); }
        if (f1.y !== 900) { ng(tag + 'フォーカスを移した時にページが動いた（900px → ' + f1.y + 'px）'); }
        await wait(600);   /* せり上がる動きが終わるまで */
        const lay = await layout(page);
        console.log(tag + '見た目: カードの高さ ' + lay.height + 'px / 画面 ' + lay.vh + 'px' + (lay.out.length ? '  ' + lay.out.join(' | ') : '  問題なし'));
        lay.out.forEach(o => ng(tag + o));
        const deco = await page.evaluate(() => getComputedStyle(document.querySelector('.exit__card'), '::before').content);
        console.log(tag + 'ブラックフライデーの間の飾り=' + deco);
        if (!/Black Friday/.test(deco) || /Merry Christmas/.test(deco)) { ng(tag + 'ブラックフライデーの間なのに「Black Friday」の飾りがない（または「Merry Christmas」の飾りがある）: ' + deco); }
        await page.click('[data-exit-close]');
        await page.clock.fastForward(600);
        s = await state(page);
        const closes = await events(page, 'exit_banner_close');
        if (!s.hidden) { ng(tag + '× で閉じない'); }
        if (closes.length !== 1 || closes[0].close_method !== 'button' || closes[0].send_to !== GA4_ID) { ng(tag + 'exit_banner_close が違う: ' + JSON.stringify(closes)); }
        const f2 = await page.evaluate(() => ({ inside: document.getElementById('exitBanner').contains(document.activeElement), y: Math.round(window.scrollY) }));
        if (f2.inside) { ng(tag + '× で閉じた後も、フォーカスがバナーの中に残る'); }
        if (f2.y !== 900) { ng(tag + '× で閉じた時にページが動いた（900px → ' + f2.y + 'px）'); }
        await fling(page);
        if (!(await state(page)).hidden || (await events(page, 'exit_banner_view')).length !== 1) { ng(tag + '閉じた後に、同じ訪問でもう一度出た'); }
        await page.reload({ waitUntil: 'load' });
        await page.clock.fastForward(16000);
        await fling(page);
        if (!(await state(page)).hidden) { ng(tag + '再読み込みした後に、同じ訪問でもう一度出た'); }
        allErrors.push(...errors.map(e => tag + e));
        await ctx.close();
    }

    /* スマホ：予約ボタンを先に押した人には出さない。ヘッダーの「予約する」・ファーストビューのボタン・クーポンの案内の中の予約ボタンで確かめる */
    for (const from of ['ヘッダーの「予約する」', 'ファーストビューのボタン', 'クーポンの案内の中の予約ボタン']) {
        const { ctx, page, errors } = await open(browser, base, { width: 390, height: 844, mobile: true, time: IN_BF });
        await page.clock.fastForward(16000);
        if (from === 'ヘッダーの「予約する」') {
            await page.click('.hd__cta');
        } else if (from === 'ファーストビューのボタン') {
            await page.click('.fv__cta');
        } else {
            await openGuide(page, 'lash');
            await page.locator('#guideInSheet .tkt[data-for="lash"] a:visible').first().click();
            await closeGuide(page);
        }
        await page.clock.fastForward(2000);
        await fling(page);
        const s = await state(page);
        console.log('スマホ: ' + from + 'を押した後: 出た=' + !s.hidden + '  記録=' + s.stored);
        if (!s.hidden) { ng(from + 'を押した人に出た'); }
        if (s.stored !== 'cta') { ng(from + 'を押したことが記録されていない: ' + s.stored); }
        allErrors.push(...errors);
        await ctx.close();
    }

    /* スマホ：クーポンの案内を開いている間は出さない。開いて選んだだけの人には、閉じた後に出す */
    {
        const { ctx, page, errors } = await open(browser, base, { width: 390, height: 844, mobile: true, time: IN_BF });
        await page.clock.fastForward(16000);
        await openGuide(page, 'any');
        await page.clock.fastForward(2000);
        await fling(page);
        const during = await state(page);
        const y = await page.evaluate(() => Math.round(window.scrollY));
        await closeGuide(page);
        await page.clock.fastForward(2000);
        await fling(page);
        const after = await state(page);
        console.log('スマホ: クーポンの案内を開いている間: 出た=' + !during.hidden + '  閉じた後: 出た=' + !after.hidden);
        if (y !== 900) { ng('検査の準備で、案内を開いたままページを動かせなかった（' + y + 'px）'); }
        if (!during.hidden) { ng('クーポンの案内を開いている間に出た'); }
        if (during.stored !== null) { ng('案内を開いて選んだだけなのに、予約ボタンを押したか、バナーを出したことになっている: ' + during.stored); }
        if (after.hidden) { ng('クーポンの案内を閉じた後に、指で上へ素早く戻しても出ない'); }
        allErrors.push(...errors);
        await ctx.close();
    }

    /* スマホ：sessionStorage が使えないブラウザ */
    {
        const { ctx, page, errors } = await open(browser, base, { width: 390, height: 844, mobile: true, time: IN_BF, blockStorage: true });
        await page.clock.fastForward(16000);
        await fling(page);
        const s = await state(page);
        console.log('スマホ: sessionStorage が使えない時: 出た=' + !s.hidden + '  JSエラー=' + errors.length);
        if (s.hidden) { ng('sessionStorage が使えない時に出ない'); }
        await fling(page);
        if ((await events(page, 'exit_banner_view')).length !== 1) { ng('sessionStorage が使えない時に、同じページで二度出た'); }
        allErrors.push(...errors.map(e => 'storage 不可: ' + e));
        await ctx.close();
    }

    /* パソコン：クーポンの案内を開いている間は、マウスが上端から出ても出さない。閉じた後は出す */
    {
        const { ctx, page, errors } = await open(browser, base, { width: 1366, height: 800, mobile: false, time: IN_XMAS });
        await page.clock.fastForward(6000);
        await openGuide(page, 'brow');
        await mouseExit(page);
        const during = await state(page);
        await closeGuide(page);
        await mouseExit(page);
        const after = await state(page);
        console.log('パソコン: クーポンの案内を開いている間: 出た=' + !during.hidden + '  閉じた後: 出た=' + !after.hidden);
        if (!during.hidden) { ng('パソコン: クーポンの案内を開いている間に出た'); }
        if (after.hidden) { ng('パソコン: クーポンの案内を閉じた後に、マウスが上端から出ても出ない'); }
        allErrors.push(...errors.map(e => 'パソコン（案内）: ' + e));
        await ctx.close();
    }

    /* パソコン：マウスが上端から出た時。中の LINE ボタン。クリスマスキャンペーンの飾り */
    {
        const { ctx, page, errors } = await open(browser, base, { width: 1366, height: 800, mobile: false, time: IN_XMAS });
        await mouseExit(page);
        if (!(await state(page)).hidden) { ng('パソコン: 開いた直後に出た'); }
        await page.clock.fastForward(3800);
        await mouseExit(page);
        if (!(await state(page)).hidden) { ng('パソコン: 開いて 5 秒たつ前（4 秒の時点）に出た'); }
        await page.clock.fastForward(2000);
        await mouseExit(page);
        const s = await state(page);
        const views = await events(page, 'exit_banner_view');
        console.log('パソコン: マウスが上端から出た後: 出た=' + !s.hidden + '  exit_banner_view=' + JSON.stringify(views));
        if (s.hidden) { ng('パソコン: 5 秒たった後にマウスが上端から出ても出ない'); }
        if (views.length !== 1 || views[0].exit_trigger !== 'mouse_exit' || views[0].send_to !== GA4_ID) { ng('パソコン: exit_banner_view が違う: ' + JSON.stringify(views)); }
        if (!(await page.evaluate(() => document.activeElement === document.getElementById('exitBanner')))) { ng('パソコン: 出た時にフォーカスがバナーへ移らない'); }
        await wait(600);
        const lay = await layout(page);
        console.log('パソコン: 見た目: カードの高さ ' + lay.height + 'px' + (lay.out.length ? '  ' + lay.out.join(' | ') : '  問題なし'));
        lay.out.forEach(o => ng('パソコン: ' + o));
        const xmas = await page.evaluate(() => getComputedStyle(document.querySelector('.exit__card'), '::before').content);
        console.log('パソコン（クリスマスキャンペーンの間）: 飾り=' + xmas);
        if (!/Merry Christmas/.test(xmas) || /Black Friday/.test(xmas)) { ng('パソコン: クリスマスキャンペーンの間なのに「Merry Christmas」の飾りがない（または「Black Friday」の飾りがある）: ' + xmas); }
        const from = await page.evaluate(() => window.dataLayer.length);
        const leads0 = await page.evaluate(() => (window.fbq.queue || []).filter(a => a[0] === 'track' && a[1] === 'Lead').length);
        await page.click('#exitBanner a.exit__line');
        await page.clock.fastForward(600);
        const after = await page.evaluate(f => ({
            cta: window.dataLayer.slice(f).filter(a => a[0] === 'event' && a[1] === 'cta_click').map(a => a[2]),
            conv: window.dataLayer.slice(f).filter(a => a[0] === 'event' && a[1] === 'conversion').map(a => a[2].send_to),
            leads: (window.fbq.queue || []).filter(a => a[0] === 'track' && a[1] === 'Lead').length,
            closes: window.dataLayer.filter(a => a[0] === 'event' && a[1] === 'exit_banner_close').length,
            hidden: document.getElementById('exitBanner').hidden,
            inside: document.getElementById('exitBanner').contains(document.activeElement)
        }), from);
        console.log('パソコン: バナーの LINE ボタン: cta_click=' + JSON.stringify(after.cta.map(c => c.cta_type + '｜' + c.lp_section)) + '  コンバージョン=' + after.conv.join(', ') + '  Lead=' + (after.leads - leads0) + '件  閉じた=' + after.hidden);
        if (after.cta.length !== 1 || after.cta[0].lp_section !== '離脱バナー' || after.cta[0].cta_type !== 'line') { ng('バナーの LINE ボタンの cta_click が違う: ' + JSON.stringify(after.cta)); }
        if (after.conv.join() !== LINE_CONVERSION) { ng('バナーの LINE ボタンで Google 広告のコンバージョンが送られない: ' + after.conv.join(', ')); }
        if (after.leads - leads0 !== 1) { ng('バナーの LINE ボタンで Meta の Lead が送られない'); }
        if (!after.hidden) { ng('バナーの LINE ボタンを押した後にバナーが閉じない'); }
        if (after.closes !== 0) { ng('LINE ボタンを押した時に exit_banner_close を送った（閉じるボタンではない）'); }
        if (after.inside) { ng('パソコン: LINE ボタンを押して閉じた後も、フォーカスがバナーの中に残る'); }
        allErrors.push(...errors.map(e => 'パソコン: ' + e));
        await ctx.close();
    }
    {
        const { ctx, page, errors } = await open(browser, base, { width: 1366, height: 800, mobile: false, time: AFTER_XMAS });
        /* キーボードでファーストビューのリンク（続きへ送る一文）まで進み、そのまま下まで読んだ人（フォーカスはリンクに残っていて、リンクは画面の外）。
           Tab を押してキーボード操作の状態にしてから、そのリンクへフォーカスを置く。
           画面に固定されたもの（上部のロゴなど）では、戻した時にページが動いても分からないので使わない */
        await page.keyboard.press('Tab');
        const start = await page.evaluate(() => {
            const a = document.querySelector('.fv a.fv__next');
            a.focus();
            a.setAttribute('data-check-focus', '');
            window.scrollTo({ top: 2000, behavior: 'instant' });
            const r = a.getBoundingClientRect();
            return { el: a.tagName + '.' + String(a.className).split(' ').join('.'), y: Math.round(window.scrollY), offscreen: r.bottom < 0 || r.top > window.innerHeight };
        });
        if (!start.offscreen) { ng('パソコン（キーボード）: 検査の準備で、元のリンクを画面の外に出せなかった'); }
        await page.clock.fastForward(6000);
        await mouseExit(page);
        /* このページは CSS でなめらかなスクロール（scroll-behavior: smooth）なので、フォーカスでページが動く時は少し遅れて動く。
           実時間で待ってから位置を測る */
        await wait(800);
        const f1 = await page.evaluate(() => { const b = document.getElementById('exitBanner'); return { on: document.activeElement === b, outline: getComputedStyle(b).outlineStyle, y: Math.round(window.scrollY) }; });
        const xmas = await page.evaluate(() => getComputedStyle(document.querySelector('.exit__card'), '::before').content);
        if (/Merry Christmas|Black Friday/.test(xmas)) { ng('パソコン: キャンペーン期間後なのにキャンペーンの飾りがある: ' + xmas); }
        await page.keyboard.press('Escape');
        await page.clock.fastForward(600);
        const s = await state(page);
        const closes = await events(page, 'exit_banner_close');
        await wait(800);   /* 上と同じく、なめらかなスクロールの分を待つ */
        const f2 = await page.evaluate(() => ({ back: !!document.activeElement && document.activeElement.hasAttribute('data-check-focus'), y: Math.round(window.scrollY) }));
        console.log('パソコン（期間後）: 飾り=' + xmas + '  Esc で閉じた=' + s.hidden + '  exit_banner_close=' + JSON.stringify(closes));
        console.log('パソコン（キーボード）: 最初のフォーカス=' + start.el + '（ページの位置 ' + start.y + 'px・画面の外=' + start.offscreen + '）  出た時: バナー=' + f1.on + ' 枠線=' + f1.outline + ' 位置=' + f1.y + 'px  Esc の後: 元のリンク=' + f2.back + ' 位置=' + f2.y + 'px');
        if (!s.hidden) { ng('パソコン: Esc で閉じない'); }
        if (closes.length !== 1 || closes[0].close_method !== 'escape') { ng('パソコン: Esc の exit_banner_close が違う: ' + JSON.stringify(closes)); }
        if (start.y !== 2000) { ng('パソコン（キーボード）: 検査の準備でページを 2000px まで動かせなかった（' + start.y + 'px）'); }
        if (!f1.on) { ng('パソコン（キーボード）: 出た時にフォーカスがバナーへ移らない'); }
        if (f1.outline !== 'none') { ng('パソコン（キーボード）: バナー全体に枠線が出る（' + f1.outline + '）'); }
        if (f1.y !== start.y) { ng('パソコン（キーボード）: フォーカスを移した時にページが動いた（' + start.y + 'px → ' + f1.y + 'px）'); }
        if (!f2.back) { ng('パソコン（キーボード）: Esc で閉じた後、フォーカスが元のリンクに戻らない'); }
        if (f2.y !== start.y) { ng('パソコン（キーボード）: フォーカスを戻した時にページが動いた（' + start.y + 'px → ' + f2.y + 'px）'); }
        allErrors.push(...errors.map(e => 'パソコン（期間後）: ' + e));
        await ctx.close();
    }

    allErrors.forEach(e => ng('JSエラー: ' + e));
    await browser.close();
    server.close();
    problems.forEach(p => console.log('  NG: ' + p));
    console.log(problems.length === 0 ? 'ALL CLEAR' : 'ISSUES: ' + problems.length);
    process.exit(problems.length === 0 ? 0 : 1);
})().catch(err => { console.error('FAILED', err); process.exit(1); });
