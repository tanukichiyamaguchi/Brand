/**
 * ケイトステージラッシュ蒲田西口店 LP — 離脱バナー
 *
 * 離脱しそうな人に、LINE の友だち追加（登録者限定の特別優待あり）をすすめる小さなカードを、1回の訪問で1度だけ出す。
 *   パソコン（マウスで操作する端末）… ページを開いて 5 秒以上たった後、マウスがページの上端から外へ出た時
 *                                     （タブ・アドレスバー・閉じるボタンの方へ向かった時）
 *   スマホ・タブレット（指で操作する端末）… ページを開いて 15 秒以上たった後、指で上へ素早く戻した時
 *                                     （画面の高さの 60% 以上を 0.6 秒以内に戻した時。離脱の「推定」なので、
 *                                       離脱しない人にも出ることがある）
 *   出さないとき … この訪問ですでに出した／ホットペッパー・LINE のボタンを押した／目次・クーポンの案内・写真の拡大を開いている／
 *                  目次などのページ内リンクで移動している最中（指で戻したのではないため）
 *   フォーカス … 出した時はバナー（role="dialog"、tabindex="-1"）へ移し、読み上げソフトにバナーが出たことを伝える。
 *                閉じた時は、出す前の場所へ戻す。どちらもページは動かさない（preventScroll）
 *
 * ブラウザの「戻る」を押した時に引き止める方法（履歴の書き換え）は使わない。
 * Google 広告のポリシー（遷移先の利便性）と、Google 検索のスパムポリシー（back button hijacking）に反するため。
 *
 * 計測（GA4 だけに送る。send_to を付けないと Google 広告にも送られるため）
 *   exit_banner_view  … 出した時（exit_trigger = mouse_exit / scroll_up）
 *   exit_banner_close … 閉じた時（close_method = button / escape）
 *   バナーの中のボタンは、ほかの予約・LINE ボタンと同じく、cta_click（lp_section＝離脱バナー。js/measure.js）、
 *   Google 広告のコンバージョン、Meta の Lead として数えられる（index.html の <head> のタグが、リンク先で見分ける）
 * Clarity … API イベント exit_banner_view、カスタム タグ exit_banner（mouse_exit / scroll_up）
 *
 * 「この訪問で出したか・ボタンを押したか」は sessionStorage に残す（タブを閉じると消える）。
 * 使えないブラウザでは、ページを開いている間だけ覚える。計測や保存がうまく動かなくても、ページには影響させない。
 */
(function () {
    'use strict';

    var doc = document;
    var banner = doc.getElementById('exitBanner');
    if (!banner) { return; }

    var GA4_ID = 'G-29VF3FWBLH';
    var KEY = 'kate_exit_banner';
    var PC_WAIT = 5000;          /* パソコン：開いてから出せるまでの時間 */
    var SP_WAIT = 15000;         /* スマホ：開いてから出せるまでの時間 */
    var FLING = 0.6;             /* スマホ：画面の高さの何割を戻したら出すか */
    var FLING_MS = 600;          /* その距離を何ミリ秒以内に戻したら「素早く」とみなすか */
    var TOUCH_MS = 1500;         /* 指が離れた後も慣性で動くため、最後に触れてからこの時間までは指の操作とみなす */
    var NAV_MS = 1500;           /* ページ内リンクで移動している間は数えない */
    var CTA_HOSTS = { 'beauty.hotpepper.jp': true, 's.lmes.jp': true, 'lin.ee': true };

    var startedAt = Date.now();
    var settled = false;         /* 出した、または、この訪問では出さないと決まった */
    var navUntil = 0;
    var lastTouch = -Infinity;
    var memo = null;
    var lastFocus = null;        /* 出す前にフォーカスがあった場所（閉じた時に戻す） */

    function read() {
        try { return window.sessionStorage.getItem(KEY) || memo; } catch (err) { return memo; }
    }
    function write(value) {
        memo = value;
        try { window.sessionStorage.setItem(KEY, value); } catch (err) { /* 使えない時は memo だけ */ }
    }
    function send(name, params) {
        try {
            if (typeof window.gtag !== 'function') { return; }
            var data = { send_to: GA4_ID };
            Object.keys(params).forEach(function (key) { data[key] = params[key]; });
            window.gtag('event', name, data);
        } catch (err) { /* 計測の失敗はページに影響させない */ }
    }
    function clarity() {
        try {
            if (typeof window.clarity === 'function') { window.clarity.apply(window, arguments); }
        } catch (err) { /* 同上 */ }
    }
    function reduced() {
        return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }
    /* ほかの画面（目次シート・クーポンの案内シート・写真の拡大）を開いている間は出さない */
    function busy() {
        return ['indexSheet', 'guideSheet', 'zoom'].some(function (id) {
            var el = doc.getElementById(id);
            return !!el && !el.hidden;
        });
    }

    /* ページを動かさずにフォーカスを移す */
    function focusTo(el) {
        try { el.focus({ preventScroll: true }); } catch (err) { /* フォーカスできなくても、ページには影響させない */ }
    }

    function open(trigger) {
        if (settled || read() || busy()) { return; }
        settled = true;
        write('shown');
        lastFocus = doc.activeElement;
        banner.hidden = false;
        void banner.offsetWidth;   /* 下からせり上がる動きのため、表示してから印を付ける */
        banner.classList.add('is-open');
        focusTo(banner);           /* 読み上げソフトに、バナーが出たことを伝える。Tab で中のボタンへ進める */
        send('exit_banner_view', { exit_trigger: trigger });
        clarity('event', 'exit_banner_view');
        clarity('set', 'exit_banner', trigger);
    }
    function close(method) {
        if (banner.hidden) { return; }
        var inside = banner.contains(doc.activeElement);
        banner.classList.remove('is-open');
        setTimeout(function () { banner.hidden = true; }, reduced() ? 0 : 450);
        /* フォーカスがバナーの中にあれば、出す前の場所へ戻す。元がページ全体だった時は、フォーカスを外すだけ */
        if (inside) {
            if (lastFocus && lastFocus !== doc.body && doc.documentElement.contains(lastFocus)) { focusTo(lastFocus); }
            else if (doc.activeElement && doc.activeElement.blur) { doc.activeElement.blur(); }
        }
        lastFocus = null;
        if (method) { send('exit_banner_close', { close_method: method }); }
    }

    if (read()) { return; }

    /* 押されたもの：閉じるボタン／予約・LINE のボタン（以後は出さない）／ページ内リンク（移動中は数えない） */
    doc.addEventListener('click', function (event) {
        var target = event.target;
        if (!target || !target.closest) { return; }
        if (target.closest('[data-exit-close]')) { close('button'); return; }
        var link = target.closest('a[href]');
        if (!link) { return; }
        if (CTA_HOSTS[link.hostname]) {
            if (!settled) { settled = true; write('cta'); }
            if (banner.contains(link)) { close(null); }
            return;
        }
        if ((link.getAttribute('href') || '').charAt(0) === '#') { navUntil = Date.now() + NAV_MS; }
    }, true);

    doc.addEventListener('keydown', function (event) {
        if ((event.key === 'Escape' || event.key === 'Esc') && !banner.hidden) { close('escape'); }
    });

    var mouse = !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);

    if (mouse) {
        /* パソコン：マウスがページの上端から外へ出た時 */
        doc.addEventListener('mouseout', function (event) {
            if (settled || event.relatedTarget || event.clientY > 0) { return; }
            if (Date.now() - startedAt < PC_WAIT) { return; }
            open('mouse_exit');
        });
        return;
    }

    /* スマホ・タブレット：指で上へ素早く戻した時 */
    function touched() { lastTouch = Date.now(); }
    doc.addEventListener('touchstart', touched, { passive: true });
    doc.addEventListener('touchmove', touched, { passive: true });
    doc.addEventListener('touchend', touched, { passive: true });

    var samples = [];
    window.addEventListener('scroll', function () {
        if (settled) { return; }
        var now = Date.now();
        var y = window.pageYOffset || doc.documentElement.scrollTop || 0;
        samples.push({ t: now, y: y });
        while (samples.length && now - samples[0].t > FLING_MS) { samples.shift(); }
        if (now - startedAt < SP_WAIT || now < navUntil || now - lastTouch > TOUCH_MS) { return; }
        var highest = samples.reduce(function (m, s) { return Math.max(m, s.y); }, y);
        if (highest - y >= window.innerHeight * FLING) { open('scroll_up'); }
    }, { passive: true });
})();
