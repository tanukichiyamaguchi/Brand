/**
 * KATE stage LASH — LP の動き
 * 方針: 文字・写真・ボタンは、開いた瞬間からすべて見えている。後から現れる演出は入れない（2026年12月23日のオーナーの指示）。
 *       ここで動かすのは、押した・動かした時の反応（クーポンの案内・目次・質問・写真の横送り・ビフォーアフター）と、図の線が伸びる短い動きだけ。
 *       <head> で html に付けた .js は、ここが起動できなかった場合に5秒で外れる（図の線は伸びた形に、クーポンの案内はすべて見える形に戻る）。
 */
(function () {
    'use strict';

    var doc = document;
    var root = doc.documentElement;
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function $(sel, ctx) { return (ctx || doc).querySelector(sel); }
    function $$(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }
    function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
    function safely(name, fn) {
        try { fn(); } catch (err) { if (window.console) { console.error('[lp] ' + name, err); } }
    }

    /* ---------- 流れる帯（タグ／ティッカー）: 中身を2周ぶん並べて -50% まで送る ---------- */
    function initMarquees() {
        function fill(track, labels, repeat) {
            var frag = doc.createDocumentFragment();
            for (var r = 0; r < repeat * 2; r++) {
                labels.forEach(function (label) {
                    var s = doc.createElement('span');
                    s.textContent = label;
                    frag.appendChild(s);
                });
            }
            track.textContent = '';
            track.appendChild(frag);
        }
        $$('[data-ticker]').forEach(function (t) { fill(t, [t.getAttribute('data-ticker')], 8); });
        $$('[data-tags]').forEach(function (t) { fill(t, t.getAttribute('data-tags').split('|'), 1); });
        $$('[data-dup]').forEach(function (row) {
            Array.prototype.slice.call(row.children).forEach(function (chip) { row.appendChild(chip.cloneNode(true)); });
        });
    }

    /* ---------- 採用率のコマ: 100個の点を並べ、4つだけ印を付ける ---------- */
    function initDots() {
        $$('[data-dots]').forEach(function (grid) {
            var total = parseInt(grid.getAttribute('data-dots'), 10) || 0;
            var picks = (grid.getAttribute('data-pick') || '').split(',').map(Number);
            var frag = doc.createDocumentFragment();
            for (var n = 0; n < total; n++) {
                var dot = doc.createElement('i');
                if (picks.indexOf(n) !== -1) { dot.className = 'is-pick'; }
                frag.appendChild(dot);
            }
            grid.appendChild(frag);
        });
    }

    /* ---------- 図の線: 見えた時に一度だけ伸ばす（.koma・.ratio。伸びる前の形は css/lp.css の .js …:not(.is-in)） ----------
       数字と文字は最初から見えている。図の3割が画面に入ったら .is-in を付ける */
    function initDraw() {
        var figures = $$('[data-io]');
        function draw(el) { el.classList.add('is-in'); }
        if (!('IntersectionObserver' in window)) { figures.forEach(draw); return; }
        var seen = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (!entry.isIntersecting) { return; }
                draw(entry.target);
                seen.unobserve(entry.target);
            });
        }, { threshold: 0.3 });
        figures.forEach(function (el) { seen.observe(el); });
    }

    /* ---------- カルーセル（横スクロール＋スナップ。中央のカードを現在地とする） ---------- */
    function initCarousel(rootEl, options) {
        if (!rootEl) { return; }
        var track = $('.gcar__track, .vcar__track', rootEl);
        var dots = $('.dots', rootEl);
        if (!track || !dots) { return; }
        var cards = Array.prototype.slice.call(track.children);
        var current = 0;
        var timer = null;
        var visible = false;
        var touched = false;

        function centerOf(i) {
            var card = cards[i];
            return card.offsetLeft + card.offsetWidth / 2 - track.clientWidth / 2;
        }
        function go(i) {
            current = (i + cards.length) % cards.length;
            track.scrollTo({ left: centerOf(current), behavior: reduce ? 'auto' : 'smooth' });
        }
        function mark() {
            var mid = track.scrollLeft + track.clientWidth / 2;
            var best = 0;
            var bestDistance = Infinity;
            cards.forEach(function (card, i) {
                var d = Math.abs(card.offsetLeft + card.offsetWidth / 2 - mid);
                if (d < bestDistance) { bestDistance = d; best = i; }
            });
            current = best;
            cards.forEach(function (card, i) { card.classList.toggle('is-active', i === best); });
            Array.prototype.slice.call(dots.children).forEach(function (dot, i) {
                dot.setAttribute('aria-current', i === best ? 'true' : 'false');
            });
        }
        function stopAuto() { touched = true; clearInterval(timer); }

        cards.forEach(function (card, i) {
            if (options.pick) {
                card.addEventListener('click', function () { stopAuto(); go(i); });
            }
            var dot = doc.createElement('button');
            dot.type = 'button';
            dot.setAttribute('aria-label', (i + 1) + '枚目を表示');
            dot.addEventListener('click', function () { stopAuto(); go(i); });
            dots.appendChild(dot);
        });
        $$('[data-dir]', rootEl).forEach(function (button) {
            button.addEventListener('click', function () {
                stopAuto();
                go(current + parseInt(button.getAttribute('data-dir'), 10));
            });
        });

        var raf = 0;
        track.addEventListener('scroll', function () {
            cancelAnimationFrame(raf);
            raf = requestAnimationFrame(mark);
        }, { passive: true });
        ['pointerdown', 'touchstart', 'wheel', 'keydown'].forEach(function (type) {
            track.addEventListener(type, stopAuto, { passive: true });
        });
        window.addEventListener('resize', function () { track.scrollTo({ left: centerOf(current) }); });

        /* 自動送りは写真のカルーセルだけ。触れた時点で止め、以後は利用者の操作に任せる */
        if (options.auto && !reduce && 'IntersectionObserver' in window) {
            new IntersectionObserver(function (entries) { visible = entries[0].isIntersecting; }, { threshold: 0.6 }).observe(rootEl);
            timer = setInterval(function () {
                if (!touched && visible && !doc.hidden) { go(current + 1); }
            }, options.auto);
        }

        /* 初めて見えた時に少しだけ送って戻し、横に続きがあることを伝える */
        if (options.nudge && !reduce && 'IntersectionObserver' in window) {
            var nudged = new IntersectionObserver(function (entries) {
                if (!entries[0].isIntersecting) { return; }
                nudged.disconnect();
                setTimeout(function () {
                    if (touched) { return; }
                    track.scrollBy({ left: 72, behavior: 'smooth' });
                    setTimeout(function () { if (!touched) { go(0); } }, 650);
                }, 700);
            }, { threshold: 0.7 });
            nudged.observe(track);
        }

        requestAnimationFrame(function () {
            track.scrollTo({ left: centerOf(0) });
            mark();
        });
    }

    /* ---------- スクロール連動: 金のレール／5つの丸／追従CTA／目次の現在地 ---------- */
    function initScrollLinked() {
        var railSteps = $('.rail__steps');
        var railLine = $('.rail__line');
        var steps = $$('.step');
        var promises = $$('[data-promise]');
        var fiveDots = $$('.five__list span');
        var fv = $('.fv');
        var closing = $('#reserve');
        var dock = $('#dock');
        var links = $$('#index a');
        var sections = links.map(function (a) { return $(a.getAttribute('href')); });

        function update() {
            var vh = window.innerHeight;

            if (railSteps && railLine) {
                var r = railSteps.getBoundingClientRect();
                railLine.style.setProperty('--p', clamp((vh * 0.62 - r.top) / r.height, 0, 1).toFixed(3));
                steps.forEach(function (step) {
                    step.classList.toggle('is-lit', step.getBoundingClientRect().top < vh * 0.62);
                });
            }

            var seen = -1;
            promises.forEach(function (p, i) { if (p.getBoundingClientRect().top < vh * 0.72) { seen = i; } });
            fiveDots.forEach(function (dot, i) { dot.classList.toggle('is-on', i <= seen); });

            if (dock && fv && closing) {
                dock.classList.toggle('is-on', fv.getBoundingClientRect().bottom < 0 && closing.getBoundingClientRect().top > vh * 0.72);
            }

            var currentIndex = 0;
            sections.forEach(function (section, i) {
                if (section && section.getBoundingClientRect().top < vh * 0.42) { currentIndex = i; }
            });
            links.forEach(function (a, i) {
                var on = i === currentIndex;
                a.classList.toggle('is-current', on);
                if (on) { a.setAttribute('aria-current', 'true'); } else { a.removeAttribute('aria-current'); }
            });
        }

        var ticking = false;
        window.addEventListener('scroll', function () {
            if (ticking) { return; }
            ticking = true;
            requestAnimationFrame(function () { update(); ticking = false; });
        }, { passive: true });
        window.addEventListener('resize', update);
        update();
    }

    /* ---------- よくあるご質問（開くのは一つだけ） ---------- */
    function initFaq() {
        var items = $$('.qa');
        items.forEach(function (item) {
            var button = $('.qa__q', item);
            if (!button) { return; }
            button.addEventListener('click', function () {
                var willOpen = !item.classList.contains('is-open');
                items.forEach(function (other) {
                    other.classList.remove('is-open');
                    var b = $('.qa__q', other);
                    if (b) { b.setAttribute('aria-expanded', 'false'); }
                });
                if (willOpen) {
                    item.classList.add('is-open');
                    button.setAttribute('aria-expanded', 'true');
                }
            });
        });
    }

    /* ---------- 下から出るシート（目次とクーポンの案内で共通） ----------
       開くとフォーカスをシートへ移し、Tab はシートの中だけを回る。×・背景・Esc で閉じ、フォーカスを開いたボタンへ戻す。
       指やマウスで閉じた時は、戻したボタンに枠を出さない（is-quiet。css/lp.css。次にキーを押した時に外す） */
    function makeSheet(sheet, openers) {
        var panel = $('.isheet__panel', sheet);
        var lastOpener = null;
        var hideTimer = null;

        function setExpanded(value) {
            openers.forEach(function (o) { o.setAttribute('aria-expanded', value ? 'true' : 'false'); });
        }
        /* 開いている間は、うしろのページを動かさない。スクロールバーが場所を取る画面（パソコン）では、
           バーが消えた分だけページが横へずれないよう、同じ幅を右に空ける */
        function lock(on) {
            var bar = on ? window.innerWidth - root.clientWidth : 0;
            doc.body.style.overflow = on ? 'hidden' : '';
            doc.body.style.paddingRight = bar > 0 ? bar + 'px' : '';
        }
        function open(opener) {
            clearTimeout(hideTimer);
            lastOpener = opener;
            sheet.hidden = false;
            void sheet.offsetWidth;   /* 下からせり上がる動きのため、表示してから印を付ける */
            sheet.classList.add('is-open');
            lock(true);
            setExpanded(true);
            panel.scrollTop = 0;
            panel.focus({ preventScroll: true });
        }
        function close(byPointer) {
            if (!sheet.classList.contains('is-open')) { return; }
            sheet.classList.remove('is-open');
            lock(false);
            setExpanded(false);
            hideTimer = setTimeout(function () { sheet.hidden = true; }, reduce ? 0 : 400);
            if (lastOpener) {
                lastOpener.classList.toggle('is-quiet', !!byPointer);
                lastOpener.focus({ preventScroll: true });
            }
        }

        sheet.addEventListener('click', function (event) {
            /* キーボードで × を押した時は、event.detail が 0 になる */
            if (event.target === sheet || event.target.closest('.isheet__close')) { close(event.detail > 0); }
        });
        doc.addEventListener('keydown', function (event) {
            if (lastOpener) { lastOpener.classList.remove('is-quiet'); }
            if (!sheet.classList.contains('is-open')) { return; }
            if (event.key === 'Escape') { close(); return; }
            if (event.key !== 'Tab') { return; }
            var stops = $$('a[href], button, input', panel).filter(function (el) {
                return el.getClientRects().length && window.getComputedStyle(el).visibility !== 'hidden';
            });
            if (!stops.length) { return; }
            var first = stops[0];
            var last = stops[stops.length - 1];
            var inside = panel.contains(doc.activeElement) && doc.activeElement !== panel;
            if (event.shiftKey && (!inside || doc.activeElement === first)) { event.preventDefault(); last.focus(); }
            else if (!event.shiftKey && (!inside || doc.activeElement === last)) { event.preventDefault(); first.focus(); }
        });
        return { open: open, close: close };
    }

    /* ---------- 目次シート（スマホ・タブレット）: パソコンの目次（#index）と同じ項目を並べる ---------- */
    function initIndexSheet() {
        var el = $('#indexSheet');
        var source = $('#index');
        if (!el || !source) { return; }
        var list = $('.index--sheet', el);
        $$('a', source).forEach(function (a) {
            var li = doc.createElement('li');
            var link = doc.createElement('a');
            link.href = a.getAttribute('href');
            link.textContent = a.textContent;
            li.appendChild(link);
            list.appendChild(li);
        });

        var openers = $$('[data-index-open]');
        var sheet = makeSheet(el, openers);
        openers.forEach(function (opener) {
            opener.addEventListener('click', function () { sheet.open(opener); });
        });
        /* 項目（と予約ボタン）を押したら閉じる */
        el.addEventListener('click', function (event) { if (event.target.closest('a')) { sheet.close(event.detail > 0); } });
    }

    /* ---------- クーポンの案内: 1問目「気になるメニューは？」→ 合うクーポン → ホットペッパー ----------
       元の案内は、ページの最後の「ご予約」の中（#guide）に1つだけ書いてある。
       ページの中ほどの選択肢（data-guide-open="lash" など）を押すと、その写しを下から出るシート（#guideSheet）に入れて、
       そのメニューのクーポンが出た状態で開く。
       選んだメニューは .guide の data-pick に入れ、合うクーポンだけを見せる（css/lp.css の .guide） */
    function initGuide() {
        var source = $('#guide');
        var el = $('#guideSheet');
        if (!source) { return; }

        function wire(guide) {
            var radios = $$('.guide__opts input', guide);
            var status = $('[role="status"]', guide);

            function show(value) {
                if (value) { guide.setAttribute('data-pick', value); } else { guide.removeAttribute('data-pick'); }
            }
            radios.forEach(function (radio) {
                radio.addEventListener('change', function () {
                    show(radio.value);
                    if (status) { status.textContent = radio.getAttribute('data-say'); }
                    $('.guide__res', guide).scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'nearest' });
                });
            });
            return function pick(value) {
                radios.forEach(function (radio) { radio.checked = radio.value === value; });
                show(value);
                if (status) { status.textContent = ''; }
            };
        }

        /* 選択肢を押している間の、沈む動き（css/lp.css の :active）。iPhone のブラウザは、指の操作を受け取る所がページにないと、これを出さないことがある */
        doc.addEventListener('touchstart', function () {}, { passive: true });

        /* ブラウザが前に選んだ状態を残していることがある（再読み込み・戻る）。選んだ印とクーポンが食い違わないよう、選ぶ前に戻す */
        wire(source)('');

        if (!el) { return; }
        var openers = $$('[data-guide-open]');
        var sheet = makeSheet(el, openers);
        var pick = null;

        function build() {
            var copy = source.cloneNode(true);
            copy.id = 'guideInSheet';
            copy.removeAttribute('data-pick');
            $$('input', copy).forEach(function (input) { input.name = 'guideInSheet'; });
            var title = $('.guide__ttl', copy);
            title.id = 'guideSheetTtl';
            $('.isheet__panel', el).appendChild(copy);
            pick = wire(copy);
        }
        openers.forEach(function (opener) {
            opener.setAttribute('aria-haspopup', 'dialog');
            opener.setAttribute('aria-expanded', 'false');
            opener.addEventListener('click', function (event) {
                /* 新しいタブで開く操作は、そのまま（ページの最後の案内へ移る） */
                if (event.metaKey || event.ctrlKey || event.shiftKey) { return; }
                event.preventDefault();
                if (!pick) { build(); }
                pick(opener.getAttribute('data-guide-open'));
                sheet.open(opener);
            });
        });
    }

    /* ---------- ビフォーアフター: つまみを左右に動かして見くらべる ----------
       つまみの左が「施術前」、右が「施術後」。縦のスクロールは止めず、横に動かした時だけ追従する。
       はじめて見えた時に一度だけ、右から「施術後」が広がって半分で止まる */
    function initBeforeAfter() {
        var rootEl = $('#ba');
        if (!rootEl) { return; }
        var view = $('.ba__view', rootEl);
        var strip = $('.ba__strip', rootEl);
        var labelAfter = $('.ba__lbl--a', rootEl);
        var labelBefore = $('.ba__lbl--b', rootEl);
        var REST = 50;
        var pos = REST;
        var timers = [];
        var drag = null;

        function set(value, mode) {
            pos = clamp(value, 3, 97);
            rootEl.classList.toggle('is-anim', mode === 'demo');
            rootEl.classList.toggle('is-snap', mode === 'snap');
            view.style.setProperty('--pos', pos + '%');
            strip.setAttribute('aria-valuenow', String(Math.round(pos)));
            strip.setAttribute('aria-valuetext', '施術前を左から' + Math.round(pos) + '%表示');
            labelBefore.style.opacity = pos < 22 ? '0' : '1';
            labelAfter.style.opacity = pos > 78 ? '0' : '1';
        }
        function stopDemo() { timers.forEach(clearTimeout); timers = []; }
        function touched() { stopDemo(); rootEl.classList.add('is-touched'); }
        function runDemo() {
            timers.push(setTimeout(function () { set(10, 'demo'); }, 500));
            timers.push(setTimeout(function () { set(REST, 'demo'); }, 2500));
            timers.push(setTimeout(function () { rootEl.classList.remove('is-anim'); }, 4200));
        }
        function at(event) {
            var box = view.getBoundingClientRect();
            return (event.clientX - box.left) / box.width * 100;
        }

        view.addEventListener('pointerdown', function (event) {
            if (event.pointerType === 'mouse' && event.button !== 0) { return; }
            touched();
            drag = { id: event.pointerId, x: event.clientX, moved: false };
            try { view.setPointerCapture(event.pointerId); } catch (err) { /* 古いブラウザでは追従だけ行う */ }
            rootEl.classList.add('is-drag');
        });
        view.addEventListener('pointermove', function (event) {
            if (!drag || event.pointerId !== drag.id) { return; }
            if (!drag.moved && Math.abs(event.clientX - drag.x) < 4) { return; }
            drag.moved = true;
            set(at(event));
        });
        ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (type) {
            view.addEventListener(type, function (event) {
                if (!drag) { return; }
                /* 動かさずに離した時（タップ・クリック）は、その位置まで滑らせる */
                if (type === 'pointerup' && !drag.moved) {
                    set(at(event), 'snap');
                    setTimeout(function () { rootEl.classList.remove('is-snap'); }, 400);
                }
                drag = null;
                rootEl.classList.remove('is-drag');
            });
        });
        strip.addEventListener('keydown', function (event) {
            var step = { ArrowLeft: -4, ArrowDown: -4, ArrowRight: 4, ArrowUp: 4, PageDown: -20, PageUp: 20, Home: -100, End: 100 }[event.key];
            if (!step) { return; }
            event.preventDefault();
            touched();
            set(pos + step);
        });

        if (reduce || !('IntersectionObserver' in window)) {
            set(REST);
            return;
        }
        set(90);
        var seen = new IntersectionObserver(function (entries) {
            if (!entries[0].isIntersecting) { return; }
            seen.disconnect();
            runDemo();
        }, { threshold: 0.55 });
        seen.observe(view);
    }

    /* ---------- コピーライトの年 ---------- */
    function initCopyright() {
        var el = $('.copyright');
        if (el) { el.innerHTML = el.innerHTML.replace(/\d{4}/, String(new Date().getFullYear())); }
    }

    function init() {
        safely('marquees', initMarquees);
        safely('dots', initDots);
        try {
            initDraw();
            initGuide();
            clearTimeout(window.__lpGuard);
        } catch (err) {
            /* 図とクーポンの案内が組めなかった時は、隠さずにすべて見せる */
            root.classList.remove('js');
            if (window.console) { console.error('[lp] draw / guide', err); }
        }
        safely('gallery', function () { initCarousel($('[data-carousel="gallery"]'), { auto: 3600, pick: true }); });
        safely('voice', function () { initCarousel($('[data-carousel="voice"]'), { auto: 0, nudge: true }); });
        safely('before-after', initBeforeAfter);
        safely('scroll', initScrollLinked);
        safely('faq', initFaq);
        safely('index', initIndexSheet);
        safely('copyright', initCopyright);
    }

    if (doc.readyState === 'loading') {
        doc.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
