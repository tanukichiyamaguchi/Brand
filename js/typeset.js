/* =====================================================
   KATE stage LASH - Japanese Typesetting (BudouX)
   本文テキストに<wbr>を挿入し、文節単位の自然な改行を実現する。
   開きかっこと次の1文字は <span class="u-nobr"> でくるみ、開きかっこの直後で行が分かれないようにする（KINSOKU_TAIL）。
   BudouX未読込・JS無効時は通常の折り返しになるだけで、内容は欠けない。
   ===================================================== */
(function () {
    'use strict';

    // BudouXで処理する本文系要素。見出しは <br> で手動制御するため対象外
    var TARGET_SELECTOR = [
        '.js-phrase',
        '.promise__body',
        '.step__ttl',
        '.step__txt',
        '.steps__list h3',
        '.steps__list p',
        '.benefits h3',
        '.benefits p',
        '.ratio__list span',
        '.checks li',
        '.chips li',
        '.mitem__hd h4',
        '.mopt span',
        '.qa__q > span:nth-child(2)',
        '.info dd',
        '.cycle__desc',
        '.care__lead',
        '.close__list li',
        '.close__note',
        '.assure',
        '.note-s',
        '.ba__pts span',
        '.coupon__go',
        '.foot__tag'
    ].join(', ');

    // 行頭に来てはいけない文字（BudouX出力への安全弁）
    var KINSOKU_HEAD = '、。，．・：；？！ゝゞ々ー」』）〉》〕｝】';

    // 行末に来てはいけない文字（開きかっこ）。iPhone の Safari は、文節で改行する文章（css/lp.css の .is-typeset。keep-all）で、
    // 開きかっこの直後でも行を分けることがある（例:「…まつげ美容液「」で行が終わり、次の行が「ラッシュアディクト」…」から始まる。
    // 開きかっこの前に <wbr> があっても、後ろで分ける）。Chrome は分けない。そこで、
    //   - 開きかっこで終わる文節は、次の文節とつなげる（開きかっこの直後に <wbr> を置かない）
    //   - 開きかっこ（並んだものはまとめて）と次の1文字を <span class="u-nobr">（css/lp.css。white-space: nowrap）でくるむ
    // 行は、開きかっこの前で分かれる。開きかっこがテキストの最後の文字で、次の文字が別の要素（<b> など）の中にある時はくるめないので、
    // そう書かない（tools/check-layout.js が、くるまれていない開きかっこを知らせる）
    var KINSOKU_TAIL = '「『（〈《〔｛【［〘〖〝“‘([{';
    var TAIL_CLASS = '[' + KINSOKU_TAIL.replace(/[\\\]^-]/g, '\\$&') + ']';
    var ENDS_WITH_TAIL = new RegExp(TAIL_CLASS + '\\s*$');
    // 次の1文字：サロゲートペア（𠮷 など）は2つで1文字。うしろに付く結合文字・異体字セレクタ・絵文字の肌の色・ZWJ でつながる絵文字も、
    // 文字と分けない（分けると、iPhone では別々の字として描かれることがある）
    var CHAR = '(?:[\\uD800-\\uDBFF][\\uDC00-\\uDFFF]|[^\\s\\uD800-\\uDFFF])';
    var MARKS = '(?:[\\u0300-\\u036F\\u3099\\u309A\\uFE00-\\uFE0F]|\\uDB40[\\uDD00-\\uDDEF]|\\uD83C[\\uDFFB-\\uDFFF]|\\u200D' + CHAR + ')*';
    var GLUE = new RegExp(TAIL_CLASS + '+\\s*' + CHAR + MARKS, 'g');

    function mergeKinsoku(segments) {
        var merged = [];
        segments.forEach(function (seg) {
            var prev = merged.length > 0 ? merged[merged.length - 1] : null;
            if (prev !== null && (KINSOKU_HEAD.indexOf(seg.charAt(0)) !== -1 || ENDS_WITH_TAIL.test(prev))) {
                merged[merged.length - 1] = prev + seg;
            } else {
                merged.push(seg);
            }
        });
        return merged;
    }

    // text を frag に足す。開きかっこと次の1文字（GLUE）は <span class="u-nobr"> でくるむ。くるんだ所があれば true
    function appendGlued(frag, text) {
        var last = 0;
        var match;
        GLUE.lastIndex = 0;
        while ((match = GLUE.exec(text)) !== null) {
            if (match.index > last) {
                frag.appendChild(document.createTextNode(text.slice(last, match.index)));
            }
            var span = document.createElement('span');
            span.className = 'u-nobr';
            span.textContent = match[0];
            frag.appendChild(span);
            last = match.index + match[0].length;
        }
        if (last < text.length) {
            frag.appendChild(document.createTextNode(text.slice(last)));
        }
        return last > 0;
    }

    function walkTextNodes(node, callback) {
        // 子要素(<strong>等)を保持したままテキストノードだけを処理する
        var children = Array.prototype.slice.call(node.childNodes);
        children.forEach(function (child) {
            if (child.nodeType === Node.TEXT_NODE) {
                if (child.textContent.trim().length > 1) {
                    callback(child);
                }
            } else if (child.nodeType === Node.ELEMENT_NODE &&
                       child.tagName !== 'BR' && child.tagName !== 'WBR' &&
                       !child.classList.contains('u-nobr')) {
                walkTextNodes(child, callback);
            }
        });
    }

    function typeset() {
        if (typeof budoux === 'undefined') {
            return;
        }
        var parser = budoux.loadDefaultJapaneseParser();
        var targets = document.querySelectorAll(TARGET_SELECTOR);

        targets.forEach(function (el) {
            if (el.classList.contains('is-typeset')) {
                return;
            }
            walkTextNodes(el, function (textNode) {
                var segments = mergeKinsoku(parser.parse(textNode.textContent));
                var changed = segments.length > 1;
                var frag = document.createDocumentFragment();
                segments.forEach(function (seg, i) {
                    if (i > 0) {
                        frag.appendChild(document.createElement('wbr'));
                    }
                    if (appendGlued(frag, seg)) {
                        changed = true;
                    }
                });
                // 区切りも開きかっこもないテキストは、そのまま
                if (changed) {
                    textNode.parentNode.replaceChild(frag, textNode);
                }
            });
            el.classList.add('is-typeset');
        });

        document.documentElement.classList.add('typeset-done');
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', typeset);
    } else {
        typeset();
    }
})();
