/**
 * ケイトステージラッシュ蒲田西口店 LP — 計測（Google アナリティクス 4・Microsoft Clarity）
 *
 * GA4 に送るイベント（<head> の gtag() を使い、send_to で GA4 だけに送る）
 *   scroll_depth … ページをどこまで下ろしたか。10・25・50・75・90・100% を初めて超えた時に一度ずつ
 *                  （percent_scrolled。GA4 に最初からある「スクロール率」のディメンションで見られる）
 *   section_view … 各セクションが「画面の中央にかかる」か「画面に全部おさまる」状態で 1 秒続いた時に一度ずつ
 *                  （lp_section。目次で飛んだ時に通り過ぎただけのセクションは数えない）
 *   cta_click    … ホットペッパー・LINE のボタンが押された時（cta_type・lp_section＝押された場所・link_text・link_url）
 *   lp_nav       … 目次・フッターなどのページ内リンクが押された時（nav_to＝移動先・lp_section＝押された場所）
 *   index_open   … 目次シートが開かれた時（lp_section＝押された場所）
 *   guide_answer … クーポンの案内（「気になるメニューは？」）で、メニューが選ばれた時（nav_to＝選んだメニュー・lp_section＝選ばれた場所。
 *                  ページの中ほどの選択肢なら「08 目元が変われば世界が変わる」、そこから開いたシートの中で選び直した時は「クーポン案内シート」、
 *                  ページの最後なら「18 ご予約（ページ最後）」）
 *                  案内の中の予約ボタンは、ほかのボタンと同じく cta_click として数える（link_url の couponId で、どのクーポンかが分かる）
 *   faq_open     … よくあるご質問が開かれた時（faq_question）
 * lp_section・cta_type・nav_to・faq_question は GA4 のカスタム ディメンションに登録済み。
 * lp_section の値の頭の番号はページ上の順番（探索レポートで並べ替えやすくするため）。
 * 期間限定の枠は、既存の番号を変えないよう「12b」のように枝番を付ける
 * （12b ブラックフライデーキャンペーン：2026年12月15日まで／12b クリスマスキャンペーン：12月16日〜31日。同じ場所に、どちらか一方だけが出る）。
 * 期間限定の枠は、はじめはファーストビューのすぐ下にあり、名前は「01b」だった。ファーストビューに価格を出さないことにして、
 * 「12 眉とまつ毛のセット」と「13 メニュー・料金」の間へ移した時に、名前も「12b」に変えた（GA4 では、移す前の数字は「01b」、移した後は「12b」で見る）。
 *
 * Clarity には「カスタム タグ」を渡す（録画やヒートマップの絞り込み用）
 *   lp      … このページなら brand（メンズ眉毛ページは mens、トップページは top）
 *   cta     … 押した予約ボタンの種類（hotpepper / line）
 *   guide   … クーポンの案内で選んだメニュー（lash＝まつ毛パーマ / set＝まつ毛パーマ＋眉毛WAX / brow＝眉毛WAX / any＝まだ迷っている）
 *   traffic … どこから来た訪問か
 *             google_ads … Google 広告のクリック（URL に gclid・gbraid・wbraid がある）
 *             meta_ads   … Meta 広告（Facebook・Instagram など）のクリック
 *                          （utm_source が fb・ig など、utm_medium が paid で始まるか cpc・ppc。Meta 広告の URL パラメータ）
 *             meta_other … Facebook・Instagram のリンクから来たが、Meta 広告の目印がない訪問
 *                          （fbclid だけがある。投稿やプロフィールのリンクなど。広告かどうかは見分けられない）
 *
 * Clarity には「API イベント」も送る（Clarity のスマート イベントとファネルに使う）
 *   hotpepper_click … ホットペッパーのボタンが押された時（ボタンの文字ではなくリンク先で見分ける）
 *   line_click      … LINE のボタンが押された時（同上）
 *   menu_view       … 「13 メニュー・料金」を見た時（section_view と同じ数え方で一度だけ）
 *   guide_answer    … クーポンの案内で、メニューが選ばれた時
 *
 * 離脱バナーのイベント（exit_banner_view・exit_banner_close）は js/exit.js が送る。バナーの中のボタンは、ここで cta_click として数える。
 *
 * 計測がうまく動かなくても、ページの表示と操作には影響させない（送信はすべて try で包む）。
 */
(function () {
    'use strict';

    var doc = document;

    /* ページ上の順番に並べる。中に入れ子になっている部分（#method など）は、より内側の名前を優先して使う */
    var SECTIONS = [
        ['.fv', '01 ファーストビュー'],
        ['#about', '02 サロンについて'],
        ['#method', '03 独自技術（持ち約2倍）'],
        ['#ba', '04 ビフォーアフター'],
        ['#gallery', '05 施術事例'],
        ['#commitment', '06 なぜ仕上がりが違うのか'],
        ['.promises', '07 5つのこだわり'],
        ['.must', '08 目元が変われば世界が変わる'],
        ['#voice', '09 お客様の声'],
        ['#continuity', '10 まつ育'],
        ['#eyebrow', '11 眉毛スタイリング'],
        ['#set-recommend', '12 眉とまつ毛のセット'],
        ['#bf', '12b ブラックフライデーキャンペーン'],   /* 2026年12月15日まで。12/16 からは表示されないので数えられない（CAMPAIGN.md） */
        ['#xmas', '12b クリスマスキャンペーン'],   /* 2026年12月16日〜31日（12/15 までと期間後は表示されないので数えられない。CAMPAIGN.md） */
        ['#menu', '13 メニュー・料金'],
        ['#first-visit', '14 初めての方限定メニュー'],
        ['#flow', '15 施術の流れ'],
        ['#faq', '16 よくあるご質問'],
        ['#access', '17 サロン情報・地図'],
        ['#reserve', '18 ご予約（ページ最後）'],
        ['.foot', '19 フッター']
    ];
    /* セクションの外にある、ボタンやリンクの置き場所 */
    var PLACES = [
        ['#dock', '下部固定ボタン'],
        ['#indexSheet', '目次シート'],
        ['#guideSheet', 'クーポン案内シート'],
        ['.side--l', 'PC左パネル'],
        ['.side--r', 'PC目次'],
        ['#exitBanner', '離脱バナー'],   /* js/exit.js が出す。表示・閉じたイベントは exit.js が送る */
        ['.hd', 'ヘッダー'],
        ['.skip', 'スキップリンク']
    ];
    var GA4_ID = 'G-29VF3FWBLH';
    var TOP_LABEL = '00 ページの先頭';
    var SCROLL_MARKS = [10, 25, 50, 75, 90, 100];
    var DWELL_MS = 1000;
    var CTA_TYPES = { 'beauty.hotpepper.jp': 'hotpepper', 's.lmes.jp': 'line', 'lin.ee': 'line' };
    /* ファネルの途中の段にする「メニュー・料金を見た」 */
    var MENU_LABEL = '13 メニュー・料金';
    /* Meta 広告の utm_source に使われる値（Facebook・Instagram・Messenger・Audience Network・Threads の略と、手で付ける時の名前） */
    var META_SOURCES = /^(fb|ig|msg|an|th|facebook|instagram|messenger|threads|meta)$/;

    /* GA4 だけに送る。send_to を付けないと、head で config した Google 広告（AW-）にも
       同じイベントが送られ、1回の操作ごとに広告側への通信が増えるため */
    function send(name, params) {
        try {
            if (typeof window.gtag !== 'function') { return; }
            var data = { send_to: GA4_ID };
            Object.keys(params).forEach(function (key) { data[key] = params[key]; });
            window.gtag('event', name, data);
        } catch (err) { /* 計測の失敗はページに影響させない */ }
    }
    function tag(key, value) {
        try {
            if (typeof window.clarity === 'function') { window.clarity('set', key, value); }
        } catch (err) { /* 同上 */ }
    }
    function clarityEvent(name) {
        try {
            if (typeof window.clarity === 'function') { window.clarity('event', name); }
        } catch (err) { /* 同上 */ }
    }
    /* URL のパラメータの値（ないときは空の文字） */
    function query(name) {
        var m = new RegExp('[?&]' + name + '=([^&#]*)').exec(window.location.search);
        if (!m) { return ''; }
        try { return decodeURIComponent(m[1].replace(/\+/g, ' ')); } catch (err) { return m[1]; }
    }
    function clip(text) {
        return String(text || '').replace(/\s+/g, ' ').trim().slice(0, 100);
    }

    var sections = [];
    SECTIONS.forEach(function (pair) {
        var el = doc.querySelector(pair[0]);
        if (el) { sections.push({ el: el, label: pair[1], seen: false, center: false, whole: false, timer: null }); }
    });

    function sectionOf(el) {
        for (var i = 0; i < sections.length; i++) {
            if (sections[i].el === el) { return sections[i]; }
        }
        return null;
    }
    /* 要素がどこにあるか：まず固定の置き場所、なければ一番内側のセクション */
    function placeOf(el) {
        for (var i = 0; i < PLACES.length; i++) {
            if (el.closest(PLACES[i][0])) { return PLACES[i][1]; }
        }
        for (var node = el; node && node !== doc.body; node = node.parentElement) {
            var s = sectionOf(node);
            if (s) { return s.label; }
        }
        return 'その他';
    }

    /* ---------- どこまで下ろしたか ---------- */
    function initScrollDepth() {
        var sent = {};
        var left = SCROLL_MARKS.length;
        var ticking = false;

        function check() {
            ticking = false;
            var root = doc.documentElement;
            var total = Math.max(root.scrollHeight, doc.body ? doc.body.scrollHeight : 0);
            if (!total) { return; }
            var bottom = (window.pageYOffset || root.scrollTop || 0) + window.innerHeight;
            var percent = bottom / total * 100;
            SCROLL_MARKS.forEach(function (mark) {
                if (sent[mark]) { return; }
                if (percent >= mark || (mark === 100 && total - bottom <= 2)) {
                    sent[mark] = true;
                    left -= 1;
                    send('scroll_depth', { percent_scrolled: mark });
                }
            });
            if (left === 0) {
                window.removeEventListener('scroll', onScroll);
                window.removeEventListener('resize', onScroll);
            }
        }
        function onScroll() {
            if (ticking) { return; }
            ticking = true;
            window.requestAnimationFrame(check);
        }
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', onScroll);
        onScroll();
    }

    /* ---------- どのセクションを見たか ---------- */
    function initSectionView() {
        if (!('IntersectionObserver' in window) || !sections.length) { return; }

        function update(s) {
            if (s.seen) { return; }
            if (s.center || s.whole) {
                if (!s.timer) {
                    s.timer = setTimeout(function () {
                        s.timer = null;
                        s.seen = true;
                        centerObserver.unobserve(s.el);
                        wholeObserver.unobserve(s.el);
                        send('section_view', { lp_section: s.label });
                        if (s.label === MENU_LABEL) { clarityEvent('menu_view'); }
                    }, DWELL_MS);
                }
            } else if (s.timer) {
                clearTimeout(s.timer);
                s.timer = null;
            }
        }
        /* 画面の中央（上下 45% を除いた帯）にかかっているか。画面より背の高いセクション向け */
        var centerObserver = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                var s = sectionOf(entry.target);
                if (s) { s.center = entry.isIntersecting; update(s); }
            });
        }, { rootMargin: '-45% 0px -45% 0px', threshold: 0 });
        /* 画面に全部おさまっているか。ページ最後のフッターなど、中央まで来ない短いセクション向け */
        var wholeObserver = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                var s = sectionOf(entry.target);
                if (s) { s.whole = entry.isIntersecting && entry.intersectionRatio >= 0.95; update(s); }
            });
        }, { threshold: [0, 0.95] });

        sections.forEach(function (s) {
            centerObserver.observe(s.el);
            wholeObserver.observe(s.el);
        });
    }

    /* クーポンの案内で、メニューが選ばれた（option … 選択肢の箱。選んだメニューの名前は、箱の中の太い字） */
    function guideAnswer(option, value) {
        var label = option.querySelector('b');
        send('guide_answer', { nav_to: clip(label && label.textContent), lp_section: placeOf(option) });
        tag('guide', value);
        clarityEvent('guide_answer');
    }

    /* ---------- 押されたもの ---------- */
    function initClicks() {
        doc.addEventListener('click', function (event) {
            var target = event.target;
            if (!target || !target.closest) { return; }

            var link = target.closest('a[href]');
            if (link) {
                var type = CTA_TYPES[link.hostname];
                if (type) {
                    send('cta_click', {
                        cta_type: type,
                        lp_section: placeOf(link),
                        link_text: clip(link.innerText || link.textContent),
                        link_url: link.href
                    });
                    tag('cta', type);
                    clarityEvent(type + '_click');
                    return;
                }
                /* ページの中ほどの「気になるメニューは？」の選択肢（行き先は #guide だが、案内のシートが開いて、ページの中を移動しないので lp_nav では数えない） */
                if (link.hasAttribute('data-guide-open')) {
                    guideAnswer(link, link.getAttribute('data-guide-open'));
                    return;
                }
                var href = link.getAttribute('href') || '';
                if (href.charAt(0) === '#' && href.length > 1) {
                    var dest = href === '#top' ? null : sectionOf(doc.getElementById(href.slice(1)));
                    send('lp_nav', {
                        nav_to: href === '#top' ? TOP_LABEL : (dest ? dest.label : href),
                        lp_section: placeOf(link)
                    });
                }
                return;
            }

            var opener = target.closest('[data-index-open]');
            if (opener) {
                send('index_open', { lp_section: placeOf(opener) });
                return;
            }

            /* lp.js がボタン自身で開閉を切り替えた後にここへ届く。開いた時だけ送る */
            var question = target.closest('.qa__q');
            if (question && question.getAttribute('aria-expanded') === 'true') {
                var text = Array.prototype.filter.call(question.querySelectorAll('span'), function (span) {
                    return !span.hasAttribute('aria-hidden');
                }).map(function (span) { return span.textContent; }).join(' ');
                send('faq_open', { faq_question: clip(text) });
            }
        });

        /* クーポンの案内で選ばれたメニュー（ラジオボタン。選び直した時も、そのたびに送る） */
        doc.addEventListener('change', function (event) {
            var radio = event.target;
            var option = radio && radio.closest && radio.closest('.guide__opt');
            if (option) { guideAnswer(option, radio.value); }
        });
    }

    /* ---------- このページの目印と、どこから来た訪問かの目印（Clarity） ---------- */
    function initTraffic() {
        var search = window.location.search;
        tag('lp', 'brand');
        if (/[?&](gclid|gbraid|wbraid)=/.test(search)) { tag('traffic', 'google_ads'); }
        if (META_SOURCES.test(query('utm_source').toLowerCase()) && /^(paid|cpc$|ppc$)/.test(query('utm_medium').toLowerCase())) {
            tag('traffic', 'meta_ads');
        } else if (/[?&]fbclid=/.test(search)) {
            tag('traffic', 'meta_other');
        }
    }

    [initScrollDepth, initSectionView, initClicks, initTraffic].forEach(function (fn) {
        try { fn(); } catch (err) { if (window.console) { console.error('[measure]', err); } }
    });
})();
