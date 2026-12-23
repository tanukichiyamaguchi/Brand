#!/usr/bin/env node
/**
 * 期間限定キャンペーン（2026年12月31日 23:59 まで）の検査。ブラウザの時計を決めた時刻に止めてページを開き、次を確かめる。
 * 12月15日 23:59 まではブラックフライデー、12月16日 0:00 からはクリスマスキャンペーンの名前と見た目で出す（中身は、期限の日付のほかは同じ。CAMPAIGN.md）。
 * 初めての方限定のセットの箱は、12月28日 23:59 まで出す（12/15 まではブラックフライデーの枠、12/16 からはクリスマスの枠の中。12/10 のオーナーの決定）。
 * 問題が1件でもあれば終了コード1で終わる。
 *   時刻ごとの表示（index.html の html 要素の data-bf-end・data-bfset-end・data-xmas-end で切り替わること）
 *     ブラックフライデー（12/10）・その終わる直前（12/15 23:59:59）
 *         … ブラックフライデーの帯と枠だけが見え、クリスマスの帯と枠は見えない。メニューの期間中の初回価格が見えている
 *     クリスマスに切り替わった直後（12/16 0:00）・12/20・セットの箱が消える直前（12/28 23:59:59）・消えた直後（12/29 0:00）・
 *     終わる直前（12/31 23:59:59）・ブラックフライデーの間に ?preview=xmas
 *         … クリスマスの帯と枠だけが見え、ブラックフライデーの帯と枠は見えない。メニューの期間中の初回価格が見えている
 *     終わった直後（1/1 0:00）・?preview=after（ブラックフライデーの間・クリスマスの間）・期間後に ?preview=xmas
 *         … どちらの帯と枠も、終わった価格も一つも見えない。初回クーポンはホットペッパーで確かめる案内が見えている
 *     ファーストビューには、どの時刻でも、価格の文字が見えない（ファーストビューには価格を出さない。2026年12月のオーナーの指示。
 *     キャンペーンの枠は、ページの後半の「メニュー・料金」の前にある。くわしい確かめは tools/check-fv.js）
 *     JavaScript が動かない時 … 期間を判定できないので、期間後と同じ表示（終わった価格を一つも出さない）
 *     見えている方の枠が、その名前（「ブラックフライデーキャンペーン」「クリスマスキャンペーン」）の領域として読み上げられること
 *   開いたままの切り替え（再読み込みしなくても、表示が変わること）
 *     12/15 23:59:50 に開いたまま、12/16 0:00 を迎えた時（ブラックフライデー → クリスマス）。そのまま開いていて 1/1 を過ぎた時（→ 期間後）
 *     12/28 23:59:50 に開いたまま、12/29 0:00 を迎えた時（初めての方限定のセットの箱が消える）
 *     12/31 23:59:50 に開いたまま、1/1 0:00 を迎えた時（クリスマス → 期間後）
 *     12/10 に開いたタブへ 12/20 に戻った時（→ クリスマス）、12/20 に開いたタブへ 12/29 に戻った時（→ セットの箱が消える）、
 *     12/28 や 12/10 に開いたタブへ 1/5 に戻った時（→ 期間後）
 *     （タブの切り替え＝visibilitychange、「戻る」＝pageshow）
 *   2つの枠の中身が、期限の日付のほかは同じこと（ブラックフライデーとクリスマスは、名前と見た目と期限の日付だけが違う。オーナーの決定）
 *     初回価格・店販の箱の文字、期間、リンク先、帯の期限の文字が、日付（ブラックフライデーは 12/15（火）、クリスマスは 12/31（木））のほかは同じ。
 *     初めての方限定のセットの箱は、名前（箱の上の札）のほかは同じで、どちらの枠でも初回価格の箱と店販の箱の間にある。
 *     名前（帯・見出し・英字・セットの箱の札）がそれぞれ正しい
 *   書いてある数字が正しいこと
 *     初回価格: 割引率 =「1 − キャンペーン価格 ÷ 通常価格」の小数点以下切り捨て（実際より大きく見せない）。
 *               土日祝の価格が、初回価格の箱とメニューの両方に書いてある（まつ毛パーマは「＋500円」、セットは「¥8,500」。ホットペッパーの土日祝のクーポンのとおり）
 *     店販    : 10%OFF の価格 = 通常価格 × 0.9（1円単位でちょうど割り切れる）。「3点以上のご購入で1,500円OFF」がある
 *     期間    : 書いてある「12月15日（火）」「12/15（火）」「12月28日（月）」「12/28（月）」「12月31日（木）」「12/31（木）」の曜日が正しい。
 *               data-xmas-end が 12月31日の翌日 0:00、data-bf-end が 12月15日の翌日 0:00、data-bfset-end が 12月28日の翌日 0:00（どれも日本時間）
 *   期間中のページに「平日」と書いていないこと（土日祝の価格のほうを書く、とオーナーが決めた）
 *   期限の日付（12/9 のオーナーの決定）
 *     ブラックフライデーの間は、帯の2行目・枠の期間・予約ボタン・店販の注意書き・メニューの初回価格2つの期限が「12/15（火）」「12月15日（火）」で、
 *     ページのどこにも「12/31」「12月31日」が見えないこと。クリスマスの間は、同じ場所が「12/31（木）」「12月31日（木）」で、
 *     「12/15」「12月15日」が見えないこと。開いたまま 12/16 0:00 を迎えた時も、再読み込みしなくても期限の日付が変わること
 *   キャンペーンが終わるまでの残り（カウントダウン。1秒ごと）
 *     ブラックフライデーの間は 12/15 23:59 まで（data-bf-end。12/9 のオーナーの決定）、クリスマスの間は 12/31 23:59 まで（data-xmas-end。
 *     12/22 のオーナーの指示）の残りが、一番上の帯・枠・画面の下の帯（追従のボタンの上）の3か所に、正しい数字で出ること
 *     （COUNTDOWN の時刻ごと。一番上の帯と画面の下の帯は「6日14:23:45」の形、枠は日・時間・分・秒の4つの箱。時・分・秒は2桁。
 *     秒の単位で切り上げるので、最後の1秒は「0日00:00:01」で、すべて 0 にはならない）。
 *     一番上の帯と画面の下の帯の残りは読み上げず（aria-hidden）、枠の残りは読み上げる。どれも aria-live の中に置かない（1秒ごとに読み上げられないように）
 *     開いたままでも、1秒ごと（1分・10分続けても）・分や時間や日の数字が変わる時・最後の1日や最後の1分に入った時に書き直されること。
 *     開いたまま 12/16 0:00 を迎えた時は、数える先が 12/31 23:59 に替わって、そのまま1秒ごとに進むこと。
 *     書き直しても、残りの幅が変わらないこと（数字が左右にずれない。「11:11:11」のように同じ数字が並ぶ時も、字が詰まらない）。
 *     前に開いたタブへ戻った時も書き直されること（タブの切り替え・「戻る」）
 *     ページの読み込みの途中（帯まで届いた所で止めた時）でも、帯の残りが空でないこと（読み込みが終わるのを待たずに書く）
 *     期間後・?preview=after の時と、JavaScript が動かない時は、残りが見えないこと
 *     画面の下の帯は、下へ進んで追従のボタンが出た時に、画面の中で、ボタンの上に見えること（390・320・768px）。
 *     追従のボタンの位置と大きさは、帯のない期間後と同じこと（帯は、ボタンの上に足すだけ）。パソコン（1366px）では出ないこと
 *   初めての方限定のセットの箱（ホットペッパーの新規のブラックフライデークーポン2つ。有効期限は 12/28 まで。12/10 のオーナーの決定）
 *     期間中で 12/29 0:00 より前は、見えている方の枠の2つ目の箱として1つだけ見え、名前（箱の上の札）が、ブラックフライデーの枠では
 *     「ブラックフライデー限定セット」、クリスマスの枠では「初めての方限定セット」であること（クリスマスの間は「ブラックフライデー」と書かない）。
 *     中身（セットの名前・説明・価格・在庫の注意・期間・予約ボタンの文字・リンク先・注意書き）が SET_* のとおり（ホットペッパーのクーポンのとおり）で、
 *     通常価格や割引率を書いていないこと（オーナーの決定）。予約ボタンが、それぞれのクーポンの予約ページを新しいタブで開くこと。
 *     説明の中の商品の名前（SET_ITEMS の nobreak。「リファファインバブル U」）が、途中で改行しないこと（空白が改行しない空白 &nbsp; で、中に <wbr> がない）。
 *     12/29 0:00 から（クリスマスの間も）と、期間後・?preview=after・JavaScript が動かない時は、箱も、その価格や言葉（SET_WORDS）も、ページのどこにも見えないこと。
 *     時刻ごとの表示・開いたままの切り替え・タブに戻った時の、どの場合でも確かめる（ページの時計の時刻で、見えるはずかを決める）
 *   商品の写真（12/10 のオーナーの依頼。写真の出どころと作り方は IMAGE_GUIDE.md）
 *     セットごとに、名前のすぐ下（説明の前）に、その商品の写真が1枚（src と alt が SET_ITEMS の img のとおり）。
 *     店販の行ごとに、行の最初（名前の左）に、その商品の写真が1枚（行の名前と写真の組み合わせが SHOP_ITEMS のとおり）。
 *     ブラックフライデーとクリスマスの両方の枠に同じ写真が5枚ずつあり（片方だけに入れていない）、見えている方の枠の5枚が、
 *     画面の中へ動かした時に読み込まれ、ファイルの画素数が IMG_SIZE のとおりであること（セット 768x432・店販 180x240）
 *   帯と枠の文字が、枠からはみ出したり割引率の飾りに重なったりしないこと。見出しが2行のままであること（320・360・375・390・768・1366px、両方の名前で）
 *     帯の1行目（英字と残り）が1行で、右の矢印に重ならないこと。帯の1行目と2行目が、帯の上下からはみ出さないこと。
 *     一番上の帯の高さが、残りを出す前と同じこと（BAR_H。スマホ 40px・タブレットとパソコン 54px。オーナーの決定「帯の高さは今のまま」）。
 *     枠の残りが「（キャンペーンの名前）終了まで」の1行と、その下に横1列に並んだ同じ大きさの4つの箱で、数字が箱の中、単位が箱の下の真ん中にあること。
 *     画面の下の帯が1行で、ボタンの並びと同じ幅で、ボタンに重ならず、文字が帯の中に収まること。
 *     初めての方限定のセットの箱の札が1行で、セットの名前が2行（＋の前で改行）、セットの文字と予約ボタンがセットの四角からはみ出さず、
 *     予約ボタンの文字（期限・「このクーポンで予約する」）がそれぞれ1行で、ボタンの中に、ボタンの左から 8px 以上内側・矢印の 4px 以上手前で
 *     収まること（tools/check-layout.js のボタンの決まりと同じ。360px 前後は、セットのボタンが一番狭くなる幅）。
 *     セットの写真が、名前の下・説明の上に、セットの四角の中の幅いっぱいで、横長 16:9 で出ること。
 *     店販の写真が行の中に縦長 3:4（幅 40px 以上）で出て、その右に名前、名前の下に価格が、写真に重ならずに並ぶこと（写真の右の端から 8px 以上あける）
 *   JavaScript のエラーがないこと
 *
 * 必要なもの: Node.js と Playwright（Chromium）。クラウド環境には導入済み。
 * 使い方    : node tools/check-campaign.js
 * 外部への通信はすべて止めている（計測タグ・地図など）。見出しなどの書体は、このリポジトリの中のもの（assets/fonts）を使う。
 * クーポンの案内（1問目 → 合うクーポン）の、時刻ごとの表示と切り替えは、tools/check-guide.js が確かめる。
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
const SET_END_ATTR = (HTML.match(/data-bfset-end="([^"]+)"/) || [])[1];
const SET_END = Date.parse(SET_END_ATTR);
/* 初めての方限定のセットの箱が消える時刻（2026年12月29日 0:00 日本時間。クーポンの有効期限 12/28 の翌日）。
   検査の側の決まりとして持つ（index.html の data-bfset-end がこれと同じかも確かめる） */
const SET_GONE_AT = Date.UTC(2026, 11, 28, 15, 0, 0);
const jst = s => new Date(s + '+09:00');
/* mode … bf（ブラックフライデー）・xmas（クリスマス）・after（期間後） */
const CASES = [
    { name: 'ブラックフライデー（12/10 12:00）', time: jst('2026-12-10T12:00:00'), query: '', mode: 'bf', cd: '5:12:00:00' },
    { name: 'ブラックフライデーの終わる直前（12/15 23:59:59）', time: jst('2026-12-15T23:59:59'), query: '', mode: 'bf', cd: '0:00:00:01' },
    { name: 'クリスマスに切り替わった直後（12/16 0:00）', time: jst('2026-12-16T00:00:00'), query: '', mode: 'xmas', cd: '16:00:00:00' },
    { name: 'クリスマス（12/20 12:00）', time: jst('2026-12-20T12:00:00'), query: '', mode: 'xmas', cd: '11:12:00:00' },
    { name: 'セットの箱が消える直前（12/28 23:59:59）', time: jst('2026-12-28T23:59:59'), query: '', mode: 'xmas', cd: '3:00:00:01' },
    { name: 'セットの箱が消えた直後（12/29 0:00）', time: jst('2026-12-29T00:00:00'), query: '', mode: 'xmas', cd: '3:00:00:00' },
    { name: '終わる直前（12/31 23:59:59）', time: jst('2026-12-31T23:59:59'), query: '', mode: 'xmas', cd: '0:00:00:01' },
    { name: '終わった直後（1/1 0:00）', time: jst('2027-01-01T00:00:00'), query: '', mode: 'after' },
    { name: 'ブラックフライデーの間に ?preview=xmas', time: jst('2026-12-10T12:00:00'), query: '?preview=xmas', mode: 'xmas', cd: '21:12:00:00' },
    { name: 'ブラックフライデーの間に ?preview=after', time: jst('2026-12-10T12:00:00'), query: '?preview=after', mode: 'after' },
    { name: 'クリスマスの間に ?preview=after', time: jst('2026-12-20T12:00:00'), query: '?preview=after', mode: 'after' },
    { name: '期間後に ?preview=xmas', time: jst('2027-01-05T12:00:00'), query: '?preview=xmas', mode: 'after' },
    { name: 'JavaScript が動かない時', time: null, query: '', mode: 'after', noJs: true }
];
/* 終わるまでの残り：時刻（日本時間。ミリ秒まで）と、出るはずの「日:時:分:秒」。
   ブラックフライデーの間は data-bf-end（12/16 0:00）まで、クリスマスの間は data-xmas-end（1/1 0:00）まで。
   秒の単位で切り上げる（1ミリ秒でも残っていれば、その秒を数える）ので、数字が変わるのは、ちょうどの秒を過ぎた時
   （10:00:00.001 と 10:00:00.999 はまだ「14:00:00」、10:00:01 から「13:59:59」）。最後の1秒は「0:00:00:01」で、すべて 0 にはならない */
const COUNTDOWN = {
    bf: [
        ['2026-12-08T00:00:00', '8:00:00:00'],
        ['2026-12-09T09:36:15', '6:14:23:45'],
        ['2026-12-10T12:00:00', '5:12:00:00'],
        ['2026-12-14T23:59:59', '1:00:00:01'],
        ['2026-12-15T00:00:00', '1:00:00:00'],
        ['2026-12-15T00:00:01', '0:23:59:59'],
        ['2026-12-15T10:00:00.001', '0:14:00:00'],
        ['2026-12-15T10:00:00.999', '0:14:00:00'],
        ['2026-12-15T10:00:01', '0:13:59:59'],
        ['2026-12-15T23:00:00', '0:01:00:00'],
        ['2026-12-15T23:59:00', '0:00:01:00'],
        ['2026-12-15T23:59:59', '0:00:00:01'],
        ['2026-12-15T23:59:59.999', '0:00:00:01']
    ],
    xmas: [
        ['2026-12-16T00:00:01', '15:23:59:59'],
        ['2026-12-22T00:00:00', '10:00:00:00'],
        ['2026-12-22T00:00:01', '9:23:59:59'],
        ['2026-12-22T15:44:30', '9:08:15:30'],
        ['2026-12-30T23:59:59', '1:00:00:01'],
        ['2026-12-31T00:00:00', '1:00:00:00'],
        ['2026-12-31T00:00:01', '0:23:59:59'],
        ['2026-12-31T10:00:00.001', '0:14:00:00'],
        ['2026-12-31T10:00:00.999', '0:14:00:00'],
        ['2026-12-31T10:00:01', '0:13:59:59'],
        ['2026-12-31T23:00:00', '0:01:00:00'],
        ['2026-12-31T23:59:00', '0:00:01:00'],
        ['2026-12-31T23:59:59.999', '0:00:00:01']
    ]
};
/* 表示の名前（検査の結果に書く） */
const MODE_NAME = { bf: 'ブラックフライデー', xmas: 'クリスマス', after: '期間後' };
/* 一番上の帯の高さ（画面の幅ごと。残りを出す前と同じ。12/9 のオーナーの決定「帯の高さは今のまま」） */
const BAR_H = w => (w <= 480 ? 40 : 54);
/* 「日:時:分:秒」から、出るはずの文字を作る。clock … 一番上の帯と画面の下の帯（「6日14:23:45」。日の字は小さく、間は CSS で空ける）、
   tiles … 枠の4つの箱（「6日14時間23分45秒」。数字と単位を箱ごとに並べた文字） */
const cdText = (fmt, w) => { const [d, h, m, s] = w.split(':'); return fmt === 'tiles' ? d + '日' + h + '時間' + m + '分' + s + '秒' : d + '日' + h + ':' + m + ':' + s; };
/* 書いてある残りの文字を「日:時:分:秒」に読む（書き方が違えば null）。時・分・秒は2桁 */
const CD_FORMAT = { clock: /^(0|[1-9]\d*)日([01]\d|2[0-3]):([0-5]\d):([0-5]\d)$/, tiles: /^(0|[1-9]\d*)日([01]\d|2[0-3])時間([0-5]\d)分([0-5]\d)秒$/ };
const readCd = (fmt, text) => { const m = CD_FORMAT[fmt] ? CD_FORMAT[fmt].exec(text) : null; return m ? m.slice(1).join(':') : null; };
/* クリスマスの間の確かめに使う時刻（12/20 12:00。残りの日が2桁で、残りの文字が一番長くなる頃） */
const XMAS_DAY = CASES.find(c => c.mode === 'xmas' && !c.query && c.cd === '11:12:00:00');
const BAR = { bf: ['#bf'], xmas: ['#xmas'], after: [] };
/* 時刻ごとの、ページのどこにも見えてはいけない名前（もう一方の残りの「〜終了まで」も、名前で分かる） */
const OTHER_NAME = { bf: ['クリスマス', 'Merry Christmas'], xmas: ['ブラックフライデー', 'Black Friday'] };
/* 土日祝の価格の書き方（初回価格ごと）。ホットペッパーの、土日祝も使えるクーポンの価格のとおり（まつ毛パーマ ¥4,900、セット ¥8,500） */
const WEEKEND = { 4400: '＋500円', 7980: '¥8,500' };
/* 期間後は、ページのどこにも見えてはいけない文字（終わった価格と、キャンペーンの言葉）。
   ¥9,900 はハリウッドブロウリフトの通常料金と同じ額なので入れない */
const GONE = ['¥4,400', '¥4,900', '¥7,980', '¥8,500', '¥4,980', '¥5,445', '¥3,861', '1,500円OFF', 'クリスマス', 'Merry Christmas', 'ブラックフライデー', 'Black Friday', '12/31', '12月31日', '12/15', '12月15日', '%OFF', '終了まで'];
/* 期限の日付（12/9 のオーナーの決定）：見えている期限の文字（帯の2行目・枠の期間・予約ボタン・店販の注意書きの最後・メニューの初回価格2つ）と、
   ページのどこにも見えてはいけない日付。ブラックフライデーの間は 12/15（火）、クリスマスの間は 12/31（木） */
const DEADLINE = {
    bf: { bar: '12/15（火）まで', period: '12月15日（火）まで', button: '初回限定・12/15（火）まで', fine: '12月15日（火）まで。', menu: '12月15日（火）までの価格です。', not: ['12/31', '12月31日'] },
    xmas: { bar: '12/31（木）まで', period: '12月31日（木）まで', button: '初回限定・12/31（木）まで', fine: '12月31日（木）まで。', menu: '12月31日（木）までの価格です。', not: ['12/15', '12月15日'] }
};
const WEEK = '日月火水木金土';
/* 初めての方限定のセットの箱（12/10 のオーナーの決定）：枠ごとの名前（箱の上の札）と、中身。中身は、ホットペッパービューティーの
   新規のブラックフライデークーポン2つに書いてあるとおり（税込・土日祝も同じ価格。通常価格や割引率は書かない）。
   サロンボードでクーポンを作り直した時（couponId・価格・中身が変わった時）は、index.html の2つの枠と一緒に、ここも直す */
const SET_LABEL = { bf: 'ブラックフライデー限定セット', xmas: '初めての方限定セット' };
const SET_PERIOD = '12月28日（月）まで';
const SET_ITEMS = [
    {
        name: 'まつげパーマ＋ラッシュアディクト1本',
        desc: 'まつげパーマに、まつげ美容液「ラッシュアディクト」1本付き。パーマ後のおうちケアにどうぞ',
        price: '¥13,980（税込）', note: '',
        href: 'https://beauty.hotpepper.jp/CSP/kr/reserve/?storeId=H000797013&couponId=CP00000013897704&add=0',
        img: { src: 'images/xset-lashaddict.webp', alt: 'まつげ美容液 ラッシュアディクト' },
        nobreak: []
    },
    {
        name: 'まつげパーマ＋リファファインバブルU',
        desc: 'ReFaのシャワーヘッド「リファファインバブル U」（止水ボタンなし）付き。色はホワイト・シルバーから選べます',
        price: '¥33,000（税込）', note: '※在庫がなくなり次第終了',
        href: 'https://beauty.hotpepper.jp/CSP/kr/reserve/?storeId=H000797013&couponId=CP00000013897719&add=0',
        img: { src: 'images/xset-refa.webp', alt: 'シャワーヘッド リファファインバブル U（ホワイト・シルバー）' },
        nobreak: ['リファファインバブル\u00A0U']
    }
];
/* SET_ITEMS の nobreak：説明の中で、途中で改行しない言葉。言葉の中の空白は、改行しない空白（index.html では &nbsp;。U+00A0）にする。
   説明にその言葉がそのままあり、言葉の中に <wbr>（js/typeset.js が入れる、改行してよい所）がないことを確かめる
   （オーナーから届いた iPhone の画面で、「リファファインバブル」と「U」が別の行に分かれていた。12/10 のオーナーの決定。
   <span class="u-nobr"> でくくると、Chrome で、すぐ後の行頭の「（」が半分の幅になったので、空白を変える方にした） */
/* 商品の写真（12/10 のオーナーの依頼。写真の出どころと作り方は IMAGE_GUIDE.md）。
   セットの写真（SET_ITEMS の img）は、セットの名前のすぐ下（説明の前）に1枚ずつ、横長 16:9。
   店販の写真は、行の最初（名前の左）に1枚ずつ、縦長 3:4。商品と写真の組み合わせは、行の名前（.xshop__name の文字）で確かめる */
const SHOP_ITEMS = [
    { name: 'ラッシュアディクトLash addict', img: { src: 'images/xshop-lashaddict.webp', alt: 'ラッシュアディクト' } },
    { name: 'EGUTAM 美容液エグータム', img: { src: 'images/xshop-egutam.webp', alt: 'EGUTAM 美容液' } },
    { name: 'omeme 美容液', img: { src: 'images/xshop-omeme.webp', alt: 'omeme 美容液' } }
];
/* 写真のファイルの画素数（横・縦）。出す時の縦横の比も、これと同じ（セット 16:9・店販 3:4） */
const IMG_SIZE = { set: [768, 432], shop: [180, 240] };
/* 予約ボタンの文字（小さい字の期限｜ボタンの言葉）と、箱の最後の注意書き */
const SET_BUTTON = '初回限定・12/28（月）まで｜このクーポンで予約する';
const SET_FINE = '※ホットペッパービューティーの初回限定クーポンです。土日祝も同じ価格です。※マスカラはせずにお越しください。';
/* 箱が見えない時（12/29 0:00 から・期間後）は、ページのどこにも見えてはいけない言葉（このページでは、セットの箱の中にしかない言葉。
   「ラッシュアディクト」だけ・「マスカラ」は、店販の箱やオプションのメニューにもあるので入れない） */
const SET_WORDS = ['¥13,980', '¥33,000', '12/28', '12月28日', 'リファファインバブル', 'ラッシュアディクト1本', '限定セット', 'このクーポンで予約する'];
/* 読み込みの途中を確かめる時（URL に ?__slow=bf・?__slow=xmas を付けた時）は、index.html を cut の文字の前（その名前の帯の直後）まで送り、
   残りを SLOW_MS ミリ秒遅らせて送る（帯が読み込まれた時、読み込みが終わるのを待たずに残りが書かれるかを確かめるため）。
   next … cut の後ろにある要素（まだ届いていないことを確かめる） */
const SLOW = {
    bf: { cut: '<a class="xbar xmas-on"', next: '.xbar.xmas-on' },
    xmas: { cut: '<div class="fv__card">', next: '.fv__card' }
};
const SLOW_MS = 1500;

function serve() {
    const server = http.createServer((req, res) => {
        const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
        const file = path.join(ROOT, rel);
        /* リポジトリの外のファイルは返さない（名前がリポジトリと同じ文字で始まる隣のフォルダ、例えば「Brand-private」も外として扱う） */
        const inside = path.relative(ROOT, file);
        if (inside === '..' || inside.startsWith('..' + path.sep) || path.isAbsolute(inside) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
        const slow = /[?&]__slow=(bf|xmas)(&|$)/.exec(req.url);
        const cut = slow ? HTML.indexOf(SLOW[slow[1]].cut) : -1;
        if (inside === 'index.html' && cut > 0) {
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
    /* 写真：数・最初の1枚の src と alt・写真の入れ物（wrap）が、どこにあるか（prev … すぐ前の要素の class、first … 行の最初の要素か） */
    const imgsOf = (el, wrap) => {
        const imgs = Array.from(el.querySelectorAll('img')); const w = el.querySelector(wrap);
        return {
            count: imgs.length,
            src: imgs[0] ? imgs[0].getAttribute('src') : '', alt: imgs[0] ? imgs[0].getAttribute('alt') : '',
            inWrap: !!(imgs[0] && w && w.contains(imgs[0])),
            prev: w && w.previousElementSibling ? w.previousElementSibling.className : '',
            next: w && w.nextElementSibling ? w.nextElementSibling.className : '',
            first: !!(w && el.firstElementChild === w)
        };
    };
    return {
        cls: document.documentElement.className,
        bfBar: shown('.xbar.bf-on'), xmasBar: shown('.xbar.xmas-on'), bf: shown('#bf'), xmas: shown('#xmas'),
        bars: Array.from(document.querySelectorAll('.xbar')).filter(vis).map(a => a.getAttribute('href')),
        /* ファーストビューの中の、見えている価格の文字（ファーストビューには価格を出さない。tools/check-fv.js の PRICE と同じ形） */
        fvPrice: (/[¥￥]|[0-9０-９][0-9０-９,，.]*\s*円|[%％]\s*(OFF|オフ|引)|OFF|オフ|半額|割引|円引/.exec(document.querySelector('.fv').innerText) || [''])[0],
        until: shown('#first-visit .xmas-until'), after: shown('#first-visit .xmas-after'),
        afterLink: !!document.querySelector('#first-visit .xmas-after a[href^="https://beauty.hotpepper.jp/"]'),
        visible: document.body.innerText,
        vw: window.innerWidth,
        /* 見えている残り（カウントダウン）：どこか（一番上の帯・枠・画面の下の帯）・形（data-countdown）・文字・前に付いている言葉・読み上げるか・aria-live の中か・
           幅（一番上の帯と画面の下の帯は残り全体の幅、枠は箱ごとの「箱の幅・数字の幅」。書き直しても変わらないはず。小数点以下2桁） */
        cds: Array.from(document.querySelectorAll('[data-countdown]')).filter(vis).map(b => ({
            where: b.closest('.xbar') ? 'bar' : b.closest('#bf, #xmas') ? 'sec' : b.closest('.dock') ? 'dock' : 'other',
            fmt: b.getAttribute('data-countdown'),
            text: b.textContent,
            label: Array.from(b.parentElement.childNodes).filter(n => n !== b).map(n => n.textContent).join('').replace(/\s+/g, ''),
            hidden: !!b.closest('[aria-hidden="true"]'),
            live: !!b.closest('[aria-live]:not([aria-live="off"]), [role="status"], [role="timer"], [role="alert"], [role="log"], [role="marquee"], output'),
            widths: (b.getAttribute('data-countdown') === 'tiles'
                ? Array.from(b.querySelectorAll('b')).flatMap(t => { const r = document.createRange(); r.selectNodeContents(t); return [t.getBoundingClientRect().width, r.getBoundingClientRect().width]; })
                : [b.getBoundingClientRect().width]).map(w => Math.round(w * 100) / 100)
        })),
        sec,
        /* 見えている期限の文字：帯の2行目（.xbar__jp の small）・枠の期間・初回価格の箱の予約ボタン（.btn__txt の small）・店販の注意書き（店販の箱の .xmas__fine）。
           初めての方限定のセットの箱の期限（12/28）は、ここでは読まない（setWrong で確かめる） */
        dl: {
            bar: text((Array.from(document.querySelectorAll('.xbar')).find(vis) || document.createElement('a')).querySelector('.xbar__jp small')),
            period: text(root && root.querySelector('.xmas__period')),
            button: text(root && root.querySelector('.xmas__box:not(.xmas__box--set) .btn--book .btn__txt small')),
            fine: text(all('.xmas__box--gift .xmas__fine').pop())
        },
        /* 見えている初めての方限定のセットの箱：どの枠の中か・枠の何番目の箱か・名前（札）・期間・セットごとの中身・注意書き・箱の文字全体 */
        sets: Array.from(document.querySelectorAll('.xmas__box--set')).filter(vis).map(box => ({
            sec: box.closest('#bf') ? '#bf' : box.closest('#xmas') ? '#xmas' : 'other',
            nth: Array.from(box.parentElement.children).filter(el => el.classList.contains('xmas__box')).indexOf(box) + 1,
            label: text(box.querySelector('.xmas__lbl')),
            period: text(box.querySelector('.xset__period')),
            items: Array.from(box.querySelectorAll('.xset__item')).map(li => {
                const a = li.querySelector('a.btn--book'); const t = a && a.querySelector('.btn__txt');
                return {
                    name: text(li.querySelector('.xset__name')), desc: text(li.querySelector('.xset__desc')),
                    price: text(li.querySelector('.xset__price')), note: text(li.querySelector('.xset__note')),
                    /* 予約ボタンの文字：小さい字の期限｜ボタンの言葉（.btn__txt のすぐ下の文字） */
                    button: t ? text(t.querySelector('small')) + '｜' + Array.from(t.childNodes).filter(n => n.nodeType === 3).map(n => n.textContent).join('').replace(/\s+/g, ' ').trim() : '',
                    href: a ? a.href : '', target: a ? a.target : '', rel: a ? a.rel : '',
                    links: li.querySelectorAll('a[href]').length,
                    struck: !!li.querySelector('s, del'),
                    img: imgsOf(li, '.xset__img'),
                    /* 説明の文字（空白はそのまま）と、<wbr>（改行してよい所）の位置（その前の文字の数） */
                    descRaw: (() => {
                        const d = li.querySelector('.xset__desc'); const r = { t: '', wbr: [] };
                        (function walk(n) { n.childNodes.forEach(c => { if (c.nodeType === 3) { r.t += c.data; } else if (c.nodeName === 'WBR') { r.wbr.push(r.t.length); } else if (c.nodeType === 1) { walk(c); } }); })(d || document.createElement('p'));
                        return r;
                    })()
                };
            }),
            fine: text(box.querySelector('.xmas__fine')),
            all: text(box)
        })),
        /* ページの時計の時刻（検査で止めた・進めた時刻。セットの箱が見えるはずかを、これで決める） */
        now: Date.now(),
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
            sale: yen(text(li.querySelector('b'))),
            img: imgsOf(li, '.xshop__img')
        })),
        plus: text(root && root.querySelector('.xshop__plus'))
    };
}

/* ページの中で実行する：2つの枠と帯の中身（名前と期限の日付のほかは同じはず）。
   初めての方限定のセットの箱は、名前（箱の上の札）が枠ごとに違うので、札を除いた中身を set で比べ、札は setLabel に分ける */
function contents() {
    const text = el => (el ? el.textContent.replace(/\s+/g, ' ').trim() : null);
    const part = (secSel, barSel) => {
        const s = document.querySelector(secSel); const b = document.querySelector(barSel);
        const sets = s ? Array.from(s.querySelectorAll('.xmas__box--set')) : [];
        const body = el => { const c = el.cloneNode(true); c.querySelectorAll('.xmas__lbl').forEach(x => x.remove()); return text(c); };
        return {
            same: {
                boxes: s ? Array.from(s.querySelectorAll('.xmas__box:not(.xmas__box--set)')).map(text) : null,
                set: sets.map(body),
                /* 箱の並び（offer … 初回価格、set … 初めての方限定のセット、gift … 店販） */
                order: s ? Array.from(s.querySelectorAll('.xmas__box')).map(x => x.classList.contains('xmas__box--set') ? 'set' : x.classList.contains('xmas__box--gift') ? 'gift' : 'offer').join(',') : null,
                period: text(s && s.querySelector('.xmas__period')),
                links: s ? Array.from(s.querySelectorAll('a[href]')).map(a => [a.getAttribute('href'), a.target, a.rel].join(' ')) : null,
                /* 写真（文字ではないので、上の boxes・set には入らない）：入れ物の class・src・alt・width・height・loading・decoding */
                imgs: s ? Array.from(s.querySelectorAll('img')).map(i => [i.parentElement.className, i.getAttribute('src'), i.getAttribute('alt'), i.getAttribute('width'), i.getAttribute('height'), i.getAttribute('loading'), i.getAttribute('decoding')].join(' ')) : null,
                barUntil: text(b && b.querySelector('.xbar__jp small'))
            },
            setLabel: sets.map(el => text(el.querySelector('.xmas__lbl'))).join('・'),
            title: text(s && s.querySelector('.xmas__ttl')), en: text(s && s.querySelector('.xmas__en')),
            barJp: text(b && b.querySelector('.xbar__jp')), barEn: text(b && b.querySelector('.xbar__en')),
            barHref: b && b.getAttribute('href'),
            labelledby: s && s.getAttribute('aria-labelledby'), titleId: s && s.querySelector('.xmas__ttl') && s.querySelector('.xmas__ttl').id
        };
    };
    return { bf: part('#bf', '.xbar.bf-on'), xmas: part('#xmas', '.xbar.xmas-on') };
}

/* ページの中で実行する：見えている帯と枠の文字のはみ出し・重なり・見出しの行数・写真の場所と縦横の比（size … IMG_SIZE） */
function layout(size) {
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
        /* 帯の1行目と2行目が、帯の上下からはみ出さない（スマホの帯は高さ 40px に決めてあり、はみ出した所は切れて見えなくなる） */
        Array.from(bar.children).filter(el => vis(el) && !el.classList.contains('xbar__go')).forEach(el => {
            const q = box(el);
            if (q.top < b.top + 0.5 || q.bottom > b.bottom - 0.5) { out.push('帯の行が帯の上下からはみ出し（行 ' + q.top.toFixed(1) + '〜' + q.bottom.toFixed(1) + '・帯 ' + b.top.toFixed(1) + '〜' + b.bottom.toFixed(1) + '）: ' + el.textContent.trim()); }
        });
        /* 帯の1行目：英字の名前と残りが同じ行に並び、重ならない */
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
    /* 枠の残り：上の行に「（キャンペーンの名前）終了まで」（1行）。その下に、横1列に並んだ同じ大きさの4つの箱（日・時間・分・秒の順）。
       数字は箱の中（1行）、単位は箱の下の真ん中。言葉と箱が、枠からはみ出さない */
    document.querySelectorAll('.xmas__cd').forEach(el => {
        if (!vis(el)) { return; }
        const card = box(el.closest('.xmas__card'));
        const words = ownRects(el);
        if (rowsOf(words) !== 1) { out.push('枠の残りの言葉が1行でない（' + rowsOf(words) + ' 行）: ' + el.textContent.trim()); }
        if (words.length && !inside({ left: Math.min(...words.map(q => q.left)), right: Math.max(...words.map(q => q.right)) }, card, 8)) { out.push('枠の残りの言葉が枠からはみ出し: ' + el.textContent.trim()); }
        const cells = Array.from(el.querySelectorAll('[data-countdown] > span'));
        const tiles = cells.map(c => c.querySelector('b')); const units = cells.map(c => c.querySelector('small'));
        if (cells.length !== 4 || tiles.some(t => !t) || units.some(u => !u) || units.map(u => u.textContent).join('・') !== '日・時間・分・秒') {
            out.push('枠の残りが、日・時間・分・秒の4つの箱でない: ' + el.innerHTML.slice(0, 200));
            return;
        }
        const t = tiles.map(box);
        if (t.some(q => Math.abs(q.width - t[0].width) > 0.5 || Math.abs(q.height - t[0].height) > 0.5)) { out.push('枠の残りの箱の大きさがそろっていない: ' + t.map(q => q.width.toFixed(1) + 'x' + q.height.toFixed(1)).join(' ')); }
        if (t.some(q => Math.abs(q.top - t[0].top) > 0.5)) { out.push('枠の残りの箱が横1列に並んでいない: ' + t.map(q => q.top.toFixed(1)).join(' ')); }
        if (t.some((q, i) => i > 0 && q.left < t[i - 1].right - 0.5)) { out.push('枠の残りの箱が重なる'); }
        if (words.length && t[0].top < Math.max(...words.map(q => q.bottom)) - 0.5) { out.push('枠の残りの箱が、言葉の下にない'); }
        if (!inside({ left: t[0].left, right: t[3].right }, card, 8)) { out.push('枠の残りの箱が枠からはみ出し（' + t[0].left.toFixed(1) + '〜' + t[3].right.toFixed(1) + '）'); }
        tiles.forEach((b, i) => {
            const n = textBox(b); const u = textBox(units[i]); const q = t[i];
            if (n.left < q.left - 0.5 || n.right > q.right + 0.5 || n.top < q.top - 0.5 || n.bottom > q.bottom + 0.5) { out.push('枠の残りの数字が箱からはみ出し: ' + b.textContent + units[i].textContent); }
            if (lines(b) !== 1) { out.push('枠の残りの数字が1行でない: ' + b.textContent + units[i].textContent); }
            if (u.top < q.bottom - 0.5) { out.push('枠の残りの単位が箱の下にない: ' + units[i].textContent); }
            if (Math.abs((u.left + u.right) / 2 - (q.left + q.right) / 2) > 1) { out.push('枠の残りの単位が箱の真ん中にない: ' + units[i].textContent); }
        });
    });
    /* 画面の下の帯（期間中だけ。追従のボタンの上）：1行で、ボタンの並びと同じ幅。ボタンに重ならない。文字が帯の中に収まる
       （ここでは、ページの一番上で確かめる。ボタンが出た時に画面の中に見えることは、別に確かめる） */
    document.querySelectorAll('.dock__cd').forEach(strip => {
        if (!vis(strip)) { return; }
        const s = box(strip); const n = textBox(strip);
        const btns = Array.from(strip.parentElement.children).filter(el => el !== strip && vis(el)).map(box);
        if (lines(strip) !== 1) { out.push('画面の下の帯が1行でない（' + lines(strip) + ' 行）: ' + strip.textContent.trim()); }
        if (!inside(n, s, 6) || n.top < s.top - 0.5 || n.bottom > s.bottom + 0.5) { out.push('画面の下の帯の文字が帯からはみ出し: ' + strip.textContent.trim()); }
        if (!btns.length) { out.push('画面の下の帯の下に、ボタンがない'); return; }
        const left = Math.min(...btns.map(q => q.left)); const right = Math.max(...btns.map(q => q.right)); const top = Math.min(...btns.map(q => q.top));
        if (Math.abs(s.left - left) > 0.5 || Math.abs(s.right - right) > 0.5) { out.push('画面の下の帯の幅が、ボタンの並びと違う（帯 ' + s.left.toFixed(1) + '〜' + s.right.toFixed(1) + '、ボタン ' + left.toFixed(1) + '〜' + right.toFixed(1) + '）'); }
        if (s.bottom > top + 0.5) { out.push('画面の下の帯がボタンに重なる（帯の下 ' + s.bottom.toFixed(1) + '、ボタンの上 ' + top.toFixed(1) + '）'); }
    });
    document.querySelectorAll('.xoffer__item').forEach(li => {
        if (!vis(li)) { return; }
        const off = box(li.querySelector('.xoffer__off'));
        const name = li.querySelector('.xoffer__name');
        if (hit(textBox(name), off)) { out.push('割引率の飾りが名前に重なる: ' + name.textContent.trim().slice(0, 10)); }
        const price = li.querySelector('.xoffer__price');
        if (!inside(textBox(price), box(li), 8)) { out.push('価格が枠からはみ出し: ' + name.textContent.trim().slice(0, 10)); }
    });
    /* 店販の行：名前と価格が行からはみ出さない。写真（.xshop__img の img）は行の中にあり、縦長 3:4（size.shop）で、幅 40px 以上。
       写真の右に名前、その下に価格が並び、文字が写真に重ならない（写真の右の端から 8px 以上あける） */
    document.querySelectorAll('.xshop li').forEach(li => {
        if (!vis(li)) { return; }
        const who = li.textContent.trim().slice(0, 10);
        li.querySelectorAll('.xshop__name, .xshop__price').forEach(el => { if (!inside(textBox(el), box(li), 0)) { out.push('店販の行からはみ出し: ' + who); } });
        const img = li.querySelector('.xshop__img img'); const name = li.querySelector('.xshop__name'); const price = li.querySelector('.xshop__price');
        if (!img || !vis(img)) { out.push('店販の写真が見えない: ' + who); return; }
        const p = box(img); const r = box(li);
        if (!inside(p, r, 0) || p.top < r.top - 0.5 || p.bottom > r.bottom + 0.5) { out.push('店販の写真が行からはみ出し: ' + who); }
        if (Math.abs(p.height - p.width * size.shop[1] / size.shop[0]) > 1) { out.push('店販の写真の縦横の比が違う（' + p.width.toFixed(1) + 'x' + p.height.toFixed(1) + '。' + size.shop[0] + ':' + size.shop[1] + ' のはず）: ' + who); }
        if (p.width < 40) { out.push('店販の写真が小さすぎる（幅 ' + p.width.toFixed(1) + 'px）: ' + who); }
        if (!name || !price) { out.push('店販の名前か価格がない: ' + who); return; }
        const n = textBox(name); const m = textBox(price);
        if (n.left < p.right + 8 || m.left < p.right + 8) { out.push('店販の名前か価格が、写真の右にない（写真の右の端から 8px 以上あける。写真の右 ' + p.right.toFixed(1) + '・名前 ' + n.left.toFixed(1) + '・価格 ' + m.left.toFixed(1) + '）: ' + who); }
        if (m.top < n.bottom - 0.5) { out.push('店販の価格が、名前の下にない: ' + who); }
    });
    /* 初めての方限定のセット：箱の札が1行。セットの名前が2行（＋の前の <br> で改行。それより多く折り返さない）。
       名前・説明・価格・在庫の注意・予約ボタンが、セットの四角からはみ出さない。
       予約ボタンの文字（小さい字の期限と「このクーポンで予約する」）がそれぞれ1行で、ボタンの中（上下も）に、ボタンの左から 8px 以上内側・
       矢印の 4px 以上手前で収まる（tools/check-layout.js のボタンの決まりと同じ。360px 前後は、セットのボタンが一番狭くなる幅） */
    document.querySelectorAll('.xmas__box--set .xmas__lbl span').forEach(el => {
        if (vis(el) && lines(el) !== 1) { out.push('セットの箱の札が1行でない（' + lines(el) + ' 行）: ' + el.textContent.trim()); }
    });
    document.querySelectorAll('.xset__item').forEach(li => {
        if (!vis(li)) { return; }
        const q = box(li); const name = li.querySelector('.xset__name'); const who = name ? name.textContent.trim().slice(-10) : '?';
        if (name && lines(name) !== 2) { out.push('セットの名前が2行でない（' + lines(name) + ' 行）: ' + who); }
        li.querySelectorAll('.xset__name, .xset__desc, .xset__price, .xset__note').forEach(el => {
            const t = textBox(el);
            if (!inside(t, q, 0) || t.top < q.top - 0.5 || t.bottom > q.bottom + 0.5) { out.push('セットの文字が四角からはみ出し（' + el.className + '）: ' + who); }
        });
        /* 写真（.xset__img の img）：名前の下、説明の上に、セットの四角の中の幅いっぱい（枠線と左右の余白の内側）で、横長 16:9（size.set） */
        const img = li.querySelector('.xset__img img');
        if (!img || !vis(img)) { out.push('セットの写真が見えない: ' + who); } else {
            const p = box(img); const cs = getComputedStyle(li);
            const left = q.left + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft); const right = q.right - parseFloat(cs.borderRightWidth) - parseFloat(cs.paddingRight);
            if (Math.abs(p.left - left) > 0.5 || Math.abs(p.right - right) > 0.5) { out.push('セットの写真が、四角の中の幅いっぱいでない（写真 ' + p.left.toFixed(1) + '〜' + p.right.toFixed(1) + '・四角の中 ' + left.toFixed(1) + '〜' + right.toFixed(1) + '）: ' + who); }
            if (Math.abs(p.height - p.width * size.set[1] / size.set[0]) > 1) { out.push('セットの写真の縦横の比が違う（' + p.width.toFixed(1) + 'x' + p.height.toFixed(1) + '。' + size.set[0] + ':' + size.set[1] + ' のはず）: ' + who); }
            const desc = li.querySelector('.xset__desc');
            if (name && p.top < textBox(name).bottom - 0.5) { out.push('セットの写真が名前に重なる（名前の下にない）: ' + who); }
            if (!desc || box(desc).top < p.bottom - 0.5) { out.push('セットの写真が説明に重なる（説明の上にない）: ' + who); }
        }
        const btn = li.querySelector('.btn--book');
        if (!btn || !vis(btn)) { out.push('セットの予約ボタンが見えない: ' + who); return; }
        const b = box(btn); const txt = btn.querySelector('.btn__txt'); const arrow = btn.querySelector('.btn__arrow');
        if (!inside(b, q, 0) || b.top < q.top - 0.5 || b.bottom > q.bottom + 0.5) { out.push('セットの予約ボタンが四角からはみ出し: ' + who); }
        const small = txt.querySelector('small'); const main = ownRects(txt);
        if (!small || lines(small) !== 1 || rowsOf(main) !== 1) { out.push('セットの予約ボタンの文字が、期限 1行・言葉 1行でない（期限 ' + (small ? lines(small) : 0) + ' 行・言葉 ' + rowsOf(main) + ' 行）: ' + who); }
        const t = textBox(txt);
        if (t.left < b.left + 8 || !inside(t, b, 4) || t.top < b.top - 0.5 || t.bottom > b.bottom + 0.5) { out.push('セットの予約ボタンの文字がボタンからはみ出し: ' + who); }
        if (arrow && vis(arrow) && t.right > box(arrow).left - 4) { out.push('セットの予約ボタンの文字が矢印に近すぎる（矢印の 4px 手前まで）: ' + who); }
    });
    document.querySelectorAll('.xmas__lbl span, .xmas__period, .xset__period, .xshop__plus, .xmas__fine').forEach(el => {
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
    if (d.fvPrice) { bad.push('ファーストビューに価格の文字が見えている（「' + d.fvPrice + '」。ファーストビューには価格を出さない）'); }
    if (mode === 'after') {
        const left = GONE.filter(w => d.visible.includes(w));
        if (left.length) { bad.push('期間後なのに見えている: ' + left.join('、')); }
        if (!d.afterLink) { bad.push('期間後の案内にホットペッパーへのリンクがない'); }
    } else {
        const other = OTHER_NAME[mode].filter(w => d.visible.includes(w));
        if (other.length) { bad.push('もう一方の名前が見えている: ' + other.join('、')); }
    }
    return bad.concat(setWrong(d, mode));
}
/* 初めての方限定のセットの箱が、ページの時計の時刻と mode に合っているか（合っていなければ、違う所を返す）。
   見えるはず … 期間中（ブラックフライデー・クリスマス。?preview=xmas も）で、12/29 0:00（SET_GONE_AT）より前。
   その時は、見えている方の枠の2つ目の箱として1つだけ見え、札はその枠の名前、中身は SET_* のとおり。
   見えないはず … 12/29 0:00 から・期間後（?preview=after・JavaScript が動かない時も）。箱も、SET_WORDS も見えない */
function setWrong(d, mode) {
    const bad = [];
    if (mode === 'after' || !(d.now < SET_GONE_AT)) {
        if (d.sets.length) { bad.push('初めての方限定のセットの箱が見えている（' + d.sets.map(s => s.sec + '「' + s.label + '」').join('、') + '。12/29 0:00 から・期間後は見えないはず）'); }
        const left = SET_WORDS.filter(w => d.visible.includes(w));
        if (left.length) { bad.push('初めての方限定のセットの言葉が見えている（12/29 0:00 から・期間後は見えないはず）: ' + left.join('、')); }
        return bad;
    }
    if (d.sets.length !== 1) { bad.push('見えている初めての方限定のセットの箱が ' + d.sets.length + ' つ（1つのはず）'); return bad; }
    const s = d.sets[0];
    if (s.sec !== BAR[mode][0]) { bad.push('初めての方限定のセットの箱が ' + s.sec + ' の中にある（' + BAR[mode][0] + ' の中のはず）'); }
    if (s.nth !== 2) { bad.push('初めての方限定のセットの箱が、枠の ' + s.nth + ' つ目の箱（初回価格の箱の次の、2つ目のはず）'); }
    [['名前（札）', s.label, SET_LABEL[mode]], ['期間', s.period, SET_PERIOD], ['注意書き', s.fine, SET_FINE]].forEach(([what, got, want]) => {
        if (got !== want) { bad.push('初めての方限定のセットの' + what + 'が「' + got + '」（「' + want + '」のはず）'); }
    });
    if (s.items.length !== SET_ITEMS.length) { bad.push('セットの数が ' + s.items.length + '（' + SET_ITEMS.length + ' つのはず）'); }
    SET_ITEMS.forEach((want, i) => {
        const got = s.items[i] || {}; const who = 'セット' + (i + 1);
        [['名前', 'name'], ['説明', 'desc'], ['価格', 'price'], ['在庫の注意', 'note'], ['予約ボタンのリンク先', 'href']].forEach(([what, key]) => {
            if (got[key] !== want[key]) { bad.push(who + 'の' + what + 'が「' + got[key] + '」（「' + want[key] + '」のはず）'); }
        });
        if (got.button !== SET_BUTTON) { bad.push(who + 'の予約ボタンの文字が「' + got.button + '」（「' + SET_BUTTON + '」のはず）'); }
        if (got.target !== '_blank' || !/(^|\s)noopener(\s|$)/.test(got.rel || '')) { bad.push(who + 'の予約ボタンが、新しいタブ（target="_blank" rel="noopener"）で開かない'); }
        if (got.links !== 1) { bad.push(who + 'のリンクが ' + got.links + ' つ（予約ボタンの1つのはず）'); }
        if (got.struck) { bad.push(who + 'に打ち消し線の価格（通常価格）がある（書かない、とオーナーが決めた）'); }
        imgWrong(got.img, want.img, 'xset__name', 'xset__desc').forEach(b => bad.push(who + 'の写真' + b));
        want.nobreak.forEach(w => {
            const raw = got.descRaw || { t: '', wbr: [] }; const at = raw.t.indexOf(w); const shown = w.replace(/\u00A0/g, '␣');
            if (at < 0) { bad.push(who + 'の説明に「' + shown + '」（␣ は改行しない空白 &nbsp;）がない（途中で改行しうる）'); return; }
            if (raw.wbr.some(p => p > at && p < at + w.length)) { bad.push(who + 'の説明の「' + shown + '」の中に <wbr>（改行してよい所）がある'); }
        });
    });
    /* 通常価格・割引率は書かない（オーナーの決定） */
    const off = s.all.match(/OFF|%|％|通常|割引|円引|値引/g);
    if (off) { bad.push('初めての方限定のセットの箱に、通常価格か割引率の言葉がある（' + off.join('、') + '）: ' + s.all.slice(0, 120)); }
    return bad;
}
/* 写真が1枚で、src と alt が want のとおりで、写真の入れ物の中にあるか。prev・next があれば、入れ物のすぐ前・すぐ後の要素がその class を持つか。
   prev が無ければ、入れ物が行の最初か（合っていなければ、違う所を返す） */
function imgWrong(got, want, prev, next) {
    const bad = [];
    if (!got || got.count !== 1) { bad.push('が ' + (got ? got.count : 0) + ' 枚（1枚のはず）'); return bad; }
    if (got.src !== want.src) { bad.push('の src が「' + got.src + '」（「' + want.src + '」のはず）'); }
    if (got.alt !== want.alt) { bad.push('の alt が「' + got.alt + '」（「' + want.alt + '」のはず）'); }
    if (!got.inWrap) { bad.push('が、写真の入れ物（' + (prev ? 'xset__img' : 'xshop__img') + '）の中にない'); return bad; }
    const has = (cls, c) => cls.split(/\s+/).includes(c);
    if (prev && (!has(got.prev, prev) || !has(got.next, next))) { bad.push('の場所が違う（すぐ前「' + got.prev + '」・すぐ後「' + got.next + '」。名前のすぐ下、説明の前のはず）'); }
    if (!prev && !got.first) { bad.push('が、行の最初（名前の左）にない'); }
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
/* 残り（カウントダウン）が出る所：どこか・形（data-countdown）・前に付いている言葉（表示ごと）・読み上げないか（aria-hidden の中か）。
   画面の下の帯は、追従のボタンと一緒に、パソコン（1024px 以上）では出ない（css/lp.css の .dock） */
const CD_PLACES = [
    { where: 'bar', what: '一番上の帯', fmt: 'clock', label: { bf: '終了まで', xmas: '終了まで' }, hidden: true },
    { where: 'sec', what: '枠', fmt: 'tiles', label: { bf: 'ブラックフライデー終了まで', xmas: 'クリスマスキャンペーン終了まで' }, hidden: false },
    { where: 'dock', what: '画面の下の帯', fmt: 'clock', label: { bf: 'BlackFriday終了まで', xmas: 'クリスマスキャンペーン終了まで' }, hidden: true }
];
const WHERE = { bar: '帯', sec: '枠', dock: '下の帯' };
const cdList = d => d.cds.map(c => (WHERE[c.where] || c.where) + '「' + c.text + '」').join(' ') || 'なし';
/* 残り（カウントダウン）の出方が mode と合っているか。want（「日:時:分:秒」）があれば、どの所の残りもそれと同じか（合っていなければ、違う所を返す） */
function cdWrong(d, mode, want) {
    const bad = [];
    if (mode === 'after') {
        if (d.cds.length) { bad.push('期間後なのに、残りが見えている: ' + cdList(d)); }
        return bad;
    }
    const places = CD_PLACES.filter(p => p.where !== 'dock' || d.vw < 1024);
    if (d.cds.length !== places.length || places.some(p => d.cds.filter(c => c.where === p.where).length !== 1)) {
        bad.push('見えている残りが、' + places.map(p => p.what).join('・') + 'に1つずつでない（' + cdList(d) + '）');
        return bad;
    }
    const read = places.map(p => {
        const c = d.cds.find(x => x.where === p.where);
        const r = readCd(p.fmt, c.text);
        if (c.fmt !== p.fmt) { bad.push(p.what + 'の残りの形（data-countdown）が「' + c.fmt + '」（「' + p.fmt + '」のはず）'); }
        if (!r) { bad.push(p.what + 'の残りの書き方が違う: 「' + c.text + '」'); }
        if (r === '0:00:00:00') { bad.push(p.what + 'の残りが、すべて 0 になっている（期間中は、最後の1秒でも「0日00:00:01」のはず）'); }
        if (want && c.text !== cdText(p.fmt, want)) { bad.push(p.what + 'の残りが「' + c.text + '」（「' + cdText(p.fmt, want) + '」のはず）'); }
        if (c.label !== p.label[mode]) { bad.push(p.what + 'の残りの前の言葉が「' + c.label + '」（「' + p.label[mode] + '」のはず）'); }
        if (c.hidden !== p.hidden) { bad.push(p.what + 'の残りが' + (p.hidden ? '読み上げられる（aria-hidden の中にない。1秒ごとに変わる数字を読み上げてしまう）' : '読み上げられない（aria-hidden の中にある）')); }
        if (c.live) { bad.push(p.what + 'の残りが aria-live などの中にある（1秒ごとに読み上げられる）'); }
        return r;
    });
    if (read.every(Boolean) && new Set(read).size !== 1) { bad.push('残りが所によって違う: ' + cdList(d)); }
    return bad;
}
/* 書き直す前と後で、残りの幅が同じか（数字が左右にずれない。違えば、違う所を返す） */
function widthWrong(before, after) {
    const bad = [];
    before.cds.forEach(c => {
        const a = after.cds.find(x => x.where === c.where);
        if (a && a.widths.join() !== c.widths.join()) { bad.push((WHERE[c.where] || c.where) + 'の残りの幅が変わった（' + c.widths.join('/') + ' → ' + a.widths.join('/') + '）'); }
    });
    return bad;
}
const state = d => 'html=' + modeOf(d.cls) + '（' + d.cls.split(/\s+/).filter(c => /^is-/.test(c)).join(' ') + '）  帯=' + (d.bars.join(',') || 'なし') + '  枠=' + (d.sec || 'なし') + '  期間中の初回価格=' + d.until + '  期間後の案内=' + d.after +
    '  残り=' + cdList(d) + '  セットの箱=' + (d.sets.map(s => s.sec + '「' + s.label + '」' + s.items.map(i => (i.price.match(/¥[\d,]+/) || ['?'])[0]).join('・')).join(',') || 'なし');

(async () => {
    const server = await serve();
    const base = 'http://127.0.0.1:' + server.address().port + '/';
    const browser = await chromium.launch();
    const problems = [];
    const ng = msg => problems.push(msg);

    /* 期間の値そのもの：12月31日の翌日 0:00、12月15日の翌日 0:00、12月28日の翌日 0:00（日本時間）。書いてある曜日が正しい */
    console.log('data-xmas-end: ' + END_ATTR + '  data-bf-end: ' + BF_END_ATTR + '  data-bfset-end: ' + SET_END_ATTR);
    if (isNaN(END) || END !== Date.UTC(2026, 11, 31, 15, 0, 0)) { ng('data-xmas-end が 2027-01-01T00:00:00+09:00 でない: ' + END_ATTR); }
    if (isNaN(BF_END) || BF_END !== Date.UTC(2026, 11, 15, 15, 0, 0)) { ng('data-bf-end が 2026-12-16T00:00:00+09:00 でない: ' + BF_END_ATTR); }
    if (isNaN(SET_END) || SET_END !== SET_GONE_AT) { ng('data-bfset-end が 2026-12-29T00:00:00+09:00 でない: ' + SET_END_ATTR); }
    const weekdays = {};
    for (const m of HTML.matchAll(/12(?:月|\/)(15|28|31)日?（(.)）/g)) {
        weekdays['12/' + m[1]] = (weekdays['12/' + m[1]] || 0) + 1;
        const want = WEEK[new Date(Date.UTC(2026, 11, Number(m[1]))).getUTCDay()];
        if (m[2] !== want) { ng('12/' + m[1] + ' の曜日が違う: 「' + m[0] + '」（' + want + ' のはず）'); }
    }
    console.log('曜日を確かめた日付: ' + Object.entries(weekdays).map(([k, n]) => k + ' ' + n + ' か所').join('・'));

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
            if (/\bis-(after-xmas|xmas|bf|bfset)\b/.test(d.cls)) { ng(c.name + ': JavaScript が動いている（html に ' + d.cls + '）'); }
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
                if (!o.note.includes('※土日祝は' + WEEKEND[o.sale])) { ng(c.name + ': 「※土日祝は' + WEEKEND[o.sale] + '」がない: ' + o.name); }
            });
            d.menu.forEach(m => {
                const reg = Number(((m.desc.match(/通常 ¥([\d,]+)/) || [])[1] || '').replace(/,/g, ''));
                const off = Number((m.desc.match(/(\d+)%OFF/) || [])[1]);
                const pct = reg ? Math.floor((reg - m.sale) * 100 / reg) : NaN;
                console.log('  メニュー: ' + m.name + '  ¥' + reg + ' → ¥' + m.sale + '  表示 ' + off + '%OFF（計算 ' + pct + '%）');
                if (off !== pct) { ng(c.name + ': メニューの割引率が違う: ' + m.name + ' 表示 ' + off + '% / 計算 ' + pct + '%'); }
                if (!m.shown.includes('土日祝は' + WEEKEND[m.sale])) { ng(c.name + ': メニューに「土日祝は' + WEEKEND[m.sale] + '」がない: ' + m.name); }
                if (!d.offers.some(o => o.sale === m.sale && o.regular === reg)) { ng(c.name + ': メニューと上のキャンペーンの枠の価格が違う: ' + m.name); }
            });
            if (d.shop.length !== SHOP_ITEMS.length) { ng(c.name + ': 店販の数が ' + d.shop.length + '（' + SHOP_ITEMS.length + ' つのはず）'); }
            d.shop.forEach((s, i) => {
                console.log('  店販（' + d.sec + '）: ' + s.name + '  ¥' + s.regular + ' → ¥' + s.sale + '（×0.9 = ' + s.regular * 0.9 + '）  写真 ' + s.img.src + '「' + s.img.alt + '」');
                if (s.regular * 9 % 10 !== 0 || s.sale !== s.regular * 9 / 10) { ng(c.name + ': 店販の10%OFFの価格が違う: ' + s.name + ' ¥' + s.regular + ' → ¥' + s.sale); }
                /* 商品と写真の組み合わせ：i 番目の行の名前が SHOP_ITEMS のとおりで、その行の写真が、その商品の写真 */
                const want = SHOP_ITEMS[i];
                if (!want) { return; }
                if (s.name !== want.name) { ng(c.name + ': 店販の ' + (i + 1) + ' 行目の名前が「' + s.name + '」（「' + want.name + '」のはず）'); }
                imgWrong(s.img, want.img).forEach(b => ng(c.name + ': 店販「' + s.name + '」の写真' + b));
            });
            if (!/3点以上.*1,500円OFF/.test(d.plus)) { ng(c.name + ': 「3点以上のご購入で1,500円OFF」がない: ' + d.plus); }
        }
        errors.forEach(e => ng(c.name + ': JSエラー: ' + e));
        await ctx.close();
    }

    /* 終わるまでの残り：時刻ごとに開き直して、一番上の帯・枠・画面の下の帯の文字を確かめる（ブラックフライデーとクリスマスの両方） */
    for (const [mode, time, want] of ['bf', 'xmas'].flatMap(m => COUNTDOWN[m].map(c => [m, ...c]))) {
        const name = '残り（' + MODE_NAME[mode] + ' ' + time.replace('2026-', '').replace('T', ' ') + '）';
        const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
        await ctx.clock.setFixedTime(jst(time));
        await ctx.route(u => !u.href.startsWith(base), r => r.abort());
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
        await page.goto(base + 'index.html', { waitUntil: 'load' });
        const d = await page.evaluate(collect);
        const bad = cdWrong(d, mode, want);
        console.log(name + ': ' + cdList(d) + (bad.length ? '（' + want + ' のはず）' : ''));
        if (modeOf(d.cls) !== mode) { ng(name + ': ' + MODE_NAME[mode] + 'の表示でない（' + d.cls + '）'); }
        shownWrong(d, mode).forEach(b => ng(name + ': ' + b));
        bad.forEach(b => ng(name + ': ' + b));
        deadlineWrong(d, mode).forEach(b => ng(name + ': ' + b));
        errors.forEach(e => ng(name + ': JSエラー: ' + e));
        await ctx.close();
    }

    /* 2つの枠と帯の中身：名前と見た目と期限の日付以外は同じ（どちらかだけを直していないこと）。
       ブラックフライデーの期限の日付（12/15（火））を、クリスマスの日付（12/31（木））に置き換えてから比べる（12/9 のオーナーの決定で、日付だけが違う）。
       初めての方限定のセットの箱は、札（名前）を除いて比べ（期限の 12/28（月）は両方とも同じ）、札は別に確かめる（12/10 のオーナーの決定） */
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
        console.log('2つの枠の中身（期限の日付のほか）: ' + (same ? '同じ' : '違う') + '（箱の並び「' + k.bf.same.order + '」「' + k.xmas.same.order + '」・セットの箱（札のほか）' + k.bf.same.set.length + ' つ・リンク ' + (k.bf.same.links || []).length + ' つ・写真 ' + (k.bf.same.imgs || []).length + ' 枚・期間「' + k.bf.same.period + '」「' + k.xmas.same.period + '」・帯の期限「' + k.bf.same.barUntil + '」「' + k.xmas.same.barUntil + '」・日付を置き換えた数 ' + ((bfRaw.match(/12\/15（火）|12月15日（火）/g) || []).length) + '）');
        console.log('セットの箱の札: ブラックフライデー「' + k.bf.setLabel + '」  クリスマス「' + k.xmas.setLabel + '」');
        if (!same) {
            Object.keys(k.xmas.same).forEach(key => {
                if (JSON.stringify(bfAsXmas[key]) !== JSON.stringify(k.xmas.same[key])) { ng('ブラックフライデーとクリスマスの枠で中身が違う（期限の日付のほか）: ' + key + '\n      ブラックフライデー: ' + JSON.stringify(k.bf.same[key]) + '\n      クリスマス        : ' + JSON.stringify(k.xmas.same[key])); }
            });
        }
        /* 置き換える前の中身に、もう一方の日付がない（ブラックフライデーの枠と帯に 12/31、クリスマスの枠と帯に 12/15 がない） */
        if (/12\/31|12月31日/.test(bfRaw)) { ng('ブラックフライデーの枠か帯に「12/31」「12月31日」がある（期限は 12/15（火））: ' + bfRaw.slice(0, 200)); }
        if (/12\/15|12月15日/.test(xmasRaw)) { ng('クリスマスの枠か帯に「12/15」「12月15日」がある（期限は 12/31（木））: ' + xmasRaw.slice(0, 200)); }
        if (!k.bf.same.boxes || k.bf.same.boxes.length !== 2) { ng('ブラックフライデーの枠の箱（セットの箱のほか）が2つでない'); }
        /* 写真：どちらの枠にも、セットの2枚と店販の3枚（片方の枠だけに入れていないこと。中身が同じことは上で比べている） */
        const wantImgs = SET_ITEMS.length + SHOP_ITEMS.length;
        if ((k.bf.same.imgs || []).length !== wantImgs || (k.xmas.same.imgs || []).length !== wantImgs) { ng('枠の写真の数が違う（ブラックフライデー ' + (k.bf.same.imgs || []).length + ' 枚・クリスマス ' + (k.xmas.same.imgs || []).length + ' 枚。' + wantImgs + ' 枚ずつのはず）'); }
        /* 初めての方限定のセットの箱：それぞれの枠に1つずつ、初回価格の箱と店販の箱の間。札は枠ごとの名前 */
        if (k.bf.same.set.length !== 1 || k.xmas.same.set.length !== 1) { ng('初めての方限定のセットの箱が、それぞれの枠に1つずつでない（ブラックフライデー ' + k.bf.same.set.length + '・クリスマス ' + k.xmas.same.set.length + '）'); }
        if (k.bf.same.order !== 'offer,set,gift') { ng('ブラックフライデーの枠の箱の並びが「' + k.bf.same.order + '」（初回価格・セット・店販の「offer,set,gift」のはず）'); }
        if (k.bf.setLabel !== SET_LABEL.bf) { ng('ブラックフライデーの枠のセットの箱の札が「' + k.bf.setLabel + '」（「' + SET_LABEL.bf + '」のはず）'); }
        if (k.xmas.setLabel !== SET_LABEL.xmas) { ng('クリスマスの枠のセットの箱の札が「' + k.xmas.setLabel + '」（「' + SET_LABEL.xmas + '」のはず。クリスマスの間は「ブラックフライデー」と書かない）'); }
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
    /* time の 10 秒前にページを開き（時計はその間、ふつうに進む）、読み込みが終わったら、時計を time まで進めて止める。
       止めた後は、runFor・fastForward・setSystemTime で進めた分だけ進む（残りの秒が、読み込みにかかった時間で変わらないように） */
    const openAt = async time => {
        const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
        await ctx.clock.install({ time: new Date(time.getTime() - 10000) });
        await ctx.route(u => !u.href.startsWith(base), r => r.abort());
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
        await page.goto(base + 'index.html', { waitUntil: 'load' });
        await page.clock.pauseAt(time);
        return { ctx, page, errors };
    };
    {
        /* 数える先が、ブラックフライデーの終わりからクリスマスの終わり（12/31 23:59）に替わり、そのまま1秒ごとに進む（切り替わって5秒後の残りで確かめる） */
        const name = '開いたまま 12/16 0:00 を迎えた時（12/15 23:59:50 から 15.1 秒）';
        const { ctx, page, errors } = await openAt(jst('2026-12-15T23:59:50'));
        const before = await page.evaluate(collect);
        await page.clock.runFor(15100);
        const mid = await page.evaluate(collect);
        flip(name, before, 'bf', mid, 'xmas', '0:00:00:10', '15:23:59:55');
        console.log('    期限 前: ' + deadlines(before) + '\n    期限 後: ' + deadlines(mid));
        /* そのまま開いていて 1/1 0:00 を過ぎた時：切り替わった後も、次の確認の予約が続いている（予約した確認が1回動く所まで時計を進める） */
        const name2 = '続けて、そのまま開いていて 1/1 0:00 を過ぎた時';
        await page.clock.fastForward(16 * 24 * 3600 * 1000);
        flip(name2, mid, 'xmas', await page.evaluate(collect), 'after', '15:23:59:55');
        errors.forEach(e => ng(name + ': JSエラー: ' + e));
        await ctx.close();
    }
    {
        /* 初めての方限定のセットの箱は 12/29 0:00 に消え、クリスマスの枠のほかの箱はそのまま（前は箱が見え、後は見えないことも、flip の中の setWrong で確かめる） */
        const name = '開いたまま 12/29 0:00 を迎えた時（12/28 23:59:50 から 15.1 秒。初めての方限定のセットの箱が消える）';
        const { ctx, page, errors } = await openAt(jst('2026-12-28T23:59:50'));
        const before = await page.evaluate(collect);
        await page.clock.runFor(15100);
        const after = await page.evaluate(collect);
        flip(name, before, 'xmas', after, 'xmas', '3:00:00:10', '2:23:59:55');
        if (before.sets.length !== 1 || after.sets.length !== 0) { ng(name + ': セットの箱が、前 ' + before.sets.length + ' つ・後 ' + after.sets.length + ' つ（前は1つ・後は0のはず）'); }
        errors.forEach(e => ng(name + ': JSエラー: ' + e));
        await ctx.close();
    }
    {
        const name = '開いたまま 1/1 0:00 を迎えた時（12/31 23:59:50 から 15 秒）';
        const { ctx, page, errors } = await openAt(jst('2026-12-31T23:59:50'));
        const before = await page.evaluate(collect);
        await page.clock.runFor(15000);
        flip(name, before, 'xmas', await page.evaluate(collect), 'after', '0:00:00:10');
        errors.forEach(e => ng(name + ': JSエラー: ' + e));
        await ctx.close();
    }
    /* 開いたままの残りの書き直し：時計を進めると、再読み込みしなくても残りの文字が変わる。書き直しても、残りの幅が変わらない（数字が左右にずれない）
       （残りは秒の単位で切り上げるので、文字が変わるのはちょうどの秒を過ぎた時。スクリプトはその 20 ミリ秒後に書き直すので、100 ミリ秒の余裕をみて確かめる） */
    const lives = [
        ['bf', '1秒ごと（12/9 9:36:15 から 1.1 秒）', '2026-12-09T09:36:15', 1100, '6:14:23:45', '6:14:23:44'],
        ['bf', '続けて3秒（12/9 9:36:15 から 3.1 秒）', '2026-12-09T09:36:15', 3100, '6:14:23:45', '6:14:23:42'],
        ['bf', '分が変わる時（12/9 9:37:00 から 1.1 秒）', '2026-12-09T09:37:00', 1100, '6:14:23:00', '6:14:22:59'],
        ['bf', '時間が変わる時（12/10 12:00:00 から 1.1 秒）', '2026-12-10T12:00:00', 1100, '5:12:00:00', '5:11:59:59'],
        ['bf', '日が変わる時（12/14 0:00:00 から 1.1 秒）', '2026-12-14T00:00:00', 1100, '2:00:00:00', '1:23:59:59'],
        ['bf', '最後の1日に入った時（12/15 0:00:00 から 1.1 秒）', '2026-12-15T00:00:00', 1100, '1:00:00:00', '0:23:59:59'],
        ['bf', '最後の1分に入った時（12/15 23:59:00 から 1.1 秒）', '2026-12-15T23:59:00', 1100, '0:00:01:00', '0:00:00:59'],
        ['bf', '最後の10秒（12/15 23:59:50 から 9.1 秒）', '2026-12-15T23:59:50', 9100, '0:00:00:10', '0:00:00:01'],
        ['bf', '開いたまま1分（12/15 23:30:00 から 60.1 秒）', '2026-12-15T23:30:00', 60100, '0:00:30:00', '0:00:29:00'],
        ['bf', '開いたまま10分（12/15 23:30:00 から 10分30.1 秒）', '2026-12-15T23:30:00', 630100, '0:00:30:00', '0:00:19:30'],
        ['xmas', '1秒ごと（12/22 15:44:30 から 1.1 秒）', '2026-12-22T15:44:30', 1100, '9:08:15:30', '9:08:15:29'],
        ['xmas', '続けて3秒（12/22 15:44:30 から 3.1 秒）', '2026-12-22T15:44:30', 3100, '9:08:15:30', '9:08:15:27'],
        ['xmas', '分が変わる時（12/22 15:45:00 から 1.1 秒）', '2026-12-22T15:45:00', 1100, '9:08:15:00', '9:08:14:59'],
        ['xmas', '時間が変わる時（12/23 12:00:00 から 1.1 秒）', '2026-12-23T12:00:00', 1100, '8:12:00:00', '8:11:59:59'],
        ['xmas', '日が変わる時（12/30 0:00:00 から 1.1 秒）', '2026-12-30T00:00:00', 1100, '2:00:00:00', '1:23:59:59'],
        ['xmas', '最後の1日に入った時（12/31 0:00:00 から 1.1 秒）', '2026-12-31T00:00:00', 1100, '1:00:00:00', '0:23:59:59'],
        ['xmas', '最後の1分に入った時（12/31 23:59:00 から 1.1 秒）', '2026-12-31T23:59:00', 1100, '0:00:01:00', '0:00:00:59'],
        ['xmas', '最後の10秒（12/31 23:59:50 から 9.1 秒）', '2026-12-31T23:59:50', 9100, '0:00:00:10', '0:00:00:01'],
        ['xmas', '開いたまま10分（12/31 23:30:00 から 10分30.1 秒）', '2026-12-31T23:30:00', 630100, '0:00:30:00', '0:00:19:30']
    ];
    for (const [mode, label, openTime, ms, cdFrom, cdTo] of lives) {
        const name = '開いたままの残り: ' + MODE_NAME[mode] + ' ' + label;
        const { ctx, page, errors } = await openAt(jst(openTime));
        const before = await page.evaluate(collect);
        await page.clock.runFor(ms);
        const after = await page.evaluate(collect);
        flip(name, before, mode, after, mode, cdFrom, cdTo);
        const moved = widthWrong(before, after);
        console.log('    残りの幅: ' + (moved.length ? moved.join(' | ') : '変わらない（' + before.cds.map(c => (WHERE[c.where] || c.where) + ' ' + (c.where === 'sec' ? c.widths.filter((w, i) => i % 2 === 0).join('/') + '（箱）' : c.widths.join('/'))).join('・') + '）'));
        moved.forEach(b => ng(name + ': ' + b));
        errors.forEach(e => ng(name + ': JSエラー: ' + e));
        await ctx.close();
    }
    /* 数字の並びが変わっても、残りの幅が変わらない（どの数字も同じ幅で、字を詰めない。書体によっては「11」のように数字が並ぶと詰まるため、
       同じ数字が並ぶ時と、そうでない時を比べる）。ある日の 12:00:00 に開いたタブへ、残りの数字の並びが違う時刻に戻った時の幅を、開いた時の幅と比べる */
    for (const [mode, openTime, opened, turns] of [
        ['bf', '2026-12-10T12:00:00', '5:12:00:00', [['2026-12-10T12:48:49', '5:11:11:11'], ['2026-12-10T15:51:52', '5:08:08:08'], ['2026-12-10T13:49:50', '5:10:10:10'], ['2026-12-10T06:42:43', '5:17:17:17'],
            ['2026-12-10T22:58:59', '5:01:01:01'], ['2026-12-10T00:00:01', '5:23:59:59'], ['2026-12-11T00:00:00', '5:00:00:00']]],
        ['xmas', '2026-12-23T12:00:00', '8:12:00:00', [['2026-12-23T12:48:49', '8:11:11:11'], ['2026-12-23T15:51:52', '8:08:08:08'], ['2026-12-23T13:49:50', '8:10:10:10'], ['2026-12-23T06:42:43', '8:17:17:17'],
            ['2026-12-23T22:58:59', '8:01:01:01'], ['2026-12-23T00:00:01', '8:23:59:59'], ['2026-12-24T00:00:00', '8:00:00:00']]]
    ]) {
        const name = '残りの幅（' + MODE_NAME[mode] + '。数字の並びを変えて）';
        const { ctx, page, errors } = await openAt(jst(openTime));
        const first = await page.evaluate(collect);
        cdWrong(first, mode, opened).forEach(b => ng(name + ': 開いた時: ' + b));
        const seen = [first.cds.length ? first.cds[0].text : 'なし']; let moved = 0;
        for (const [t, want] of turns) {
            await page.clock.setSystemTime(jst(t));
            await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
            const d = await page.evaluate(collect);
            cdWrong(d, mode, want).forEach(b => ng(name + '（' + t.replace('T', ' ') + '）: ' + b));
            const w = widthWrong(first, d); moved += w.length;
            w.forEach(b => ng(name + '（「' + seen[0] + '」と「' + (d.cds.length ? d.cds[0].text : 'なし') + '」）: ' + b));
            seen.push(d.cds.length ? d.cds[0].text : 'なし');
        }
        console.log(name + ': ' + seen.join('・') + ' … ' + (moved ? '幅が変わる' : '幅は同じ（' + first.cds.map(c => (WHERE[c.where] || c.where) + ' ' + (c.where === 'sec' ? c.widths.filter((x, i) => i % 2 === 1).join('/') + '（数字）' : c.widths.join('/'))).join('・') + '）'));
        errors.forEach(e => ng(name + ': JSエラー: ' + e));
        await ctx.close();
    }
    const returns = [
        ['12/10', '2026-12-10T12:00:00', 'bf', '12/13', '2026-12-13T12:00:00', 'bf', ['visibilitychange', 'pageshow'], '5:12:00:00', '2:12:00:00'],
        ['12/10', '2026-12-10T12:00:00', 'bf', '12/20', '2026-12-20T10:00:00', 'xmas', ['visibilitychange', 'pageshow'], '5:12:00:00', '11:14:00:00'],
        ['12/20', '2026-12-20T12:00:00', 'xmas', '12/29', '2026-12-29T10:00:00', 'xmas', ['visibilitychange', 'pageshow'], '11:12:00:00', '2:14:00:00'],
        ['12/28', '2026-12-28T12:00:00', 'xmas', '1/5', '2027-01-05T10:00:00', 'after', ['visibilitychange', 'pageshow'], '3:12:00:00'],
        ['12/10', '2026-12-10T12:00:00', 'bf', '1/5', '2027-01-05T10:00:00', 'after', ['visibilitychange'], '5:12:00:00']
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

    /* 読み込みの途中：見えている方の帯まで届いた所で止めても、帯の残りが空でない（読み込みが終わるのを待たずに書く） */
    for (const [mode, time, want] of [['bf', CASES[0].time, CASES[0].cd], ['xmas', XMAS_DAY.time, XMAS_DAY.cd]]) {
        const name = '読み込みの途中（' + MODE_NAME[mode] + 'の帯まで届いた所で ' + SLOW_MS / 1000 + ' 秒止めた時）';
        if (HTML.indexOf(SLOW[mode].cut) < 0) {
            ng(name + ': 区切りの「' + SLOW[mode].cut + '」が index.html にない（検査を直す）');
        } else {
            const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
            await ctx.clock.setFixedTime(time);
            await ctx.route(u => !u.href.startsWith(base), r => r.abort());
            const page = await ctx.newPage();
            const errors = [];
            page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
            await page.goto(base + 'index.html?__slow=' + mode, { waitUntil: 'commit' });
            const place = '.xbar.' + mode + '-on [data-countdown]';
            await page.waitForSelector(place, { state: 'attached' });
            const r = await page.evaluate(([sel, next]) => ({
                state: document.readyState,
                rest: !!document.querySelector(next),
                text: document.querySelector(sel).textContent,
                cls: document.documentElement.className
            }), [place, SLOW[mode].next]);
            console.log(name + ': 読み込み ' + r.state + '・後ろの部分 ' + (r.rest ? '届いている' : 'まだ') + '・表示 ' + modeOf(r.cls) + '・帯の残り「' + r.text + '」');
            if (r.state !== 'loading' || r.rest) { ng(name + ': 読み込みの途中で確かめられていない（' + r.state + '）'); }
            if (modeOf(r.cls) !== mode || r.text !== cdText('clock', want)) { ng(name + ': 帯の残りが「' + r.text + '」（「' + cdText('clock', want) + '」のはず）・html の class ' + r.cls); }
            await page.waitForLoadState('load');
            const d = await page.evaluate(collect);
            cdWrong(d, mode, want).forEach(b => ng(name + ': 読み込みが終わった後: ' + b));
            errors.forEach(e => ng(name + ': JSエラー: ' + e));
            await ctx.close();
        }
    }

    /* 画面の下の帯：ページの一番上では、追従のボタンと一緒に画面の外にある（ファーストビューに重ならない）。
       下へ進んで追従のボタンが出た時、ブラックフライデーとクリスマスの間は、残りがボタンの上に、画面の中で見える（390・320・768px）。
       ボタンの位置と大きさは、帯のない期間後と同じ（ボタンは画面の下の端に付いたまま、帯はその上に足す）。
       期間後は、ボタンが出ても帯は見えない。パソコン（1366px）では、追従のボタンごと出ない。
       （動きを減らす設定で開き、ボタンが滑り出る動きを待たずに確かめる） */
    {
        const dockState = () => {
            const vis = el => !!el && el.getClientRects().length > 0;
            const r = el => { const q = el.getBoundingClientRect(); return { left: q.left, right: q.right, top: q.top, bottom: q.bottom }; };
            const dock = document.getElementById('dock');
            /* 帯は、ブラックフライデーとクリスマスの2本のうち、見えている方（どちらも見えなければ、なし。2本とも見えたら strips が 2 になる） */
            const strips = dock ? Array.from(dock.querySelectorAll('.dock__cd')).filter(vis) : [];
            const strip = strips[0];
            const cd = strip && strip.querySelector('[data-countdown]');
            return {
                dock: vis(dock), on: !!dock && dock.classList.contains('is-on'), moving: !!dock && getComputedStyle(dock).transform !== 'none',
                strips: strips.length, strip: strip ? r(strip) : null, text: cd ? cd.textContent : null,
                buttons: dock ? Array.from(dock.children).filter(el => !el.classList.contains('dock__cd') && vis(el)).map(r) : [],
                vw: window.innerWidth, vh: window.innerHeight
            };
        };
        const span = q => Math.round(q.left) + '〜' + Math.round(q.right) + ' × ' + Math.round(q.top) + '〜' + Math.round(q.bottom);
        const buttonsOf = {};
        for (const [mode, time, want] of [['bf', CASES[0].time, CASES[0].cd], ['xmas', XMAS_DAY.time, XMAS_DAY.cd], ['after', jst('2027-01-05T12:00:00'), null]]) {
            for (const [W, H] of [[390, 844], [320, 568], [768, 1024], [1366, 800]]) {
                const name = '画面の下の帯（' + MODE_NAME[mode] + '）' + W + 'x' + H;
                const ctx = await browser.newContext({ viewport: { width: W, height: H }, isMobile: W < 800, hasTouch: W < 800, reducedMotion: 'reduce' });
                await ctx.clock.setFixedTime(time);
                await ctx.route(u => !u.href.startsWith(base), r => r.abort());
                const page = await ctx.newPage();
                const errors = [];
                page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
                await page.goto(base + 'index.html', { waitUntil: 'load' });
                const top = await page.evaluate(dockState);
                /* ファーストビューを過ぎた所（その下の端から 300px 下）まで進める */
                await page.evaluate(() => window.scrollTo({ top: document.querySelector('.fv').getBoundingClientRect().bottom + window.scrollY + 300, behavior: 'instant' }));
                if (W < 1024) {
                    await page.waitForFunction(() => { const d = document.getElementById('dock'); return d.classList.contains('is-on') && getComputedStyle(d).transform === 'none'; }, null, { timeout: 5000 }).catch(() => {});
                }
                const s = await page.evaluate(dockState);
                const btnTop = s.buttons.length ? Math.min(...s.buttons.map(b => b.top)) : NaN;
                console.log(name + ': 一番上で ' + (top.strip ? '帯の上の端 ' + Math.round(top.strip.top) : '帯なし') + '・下へ進むと 追従のボタン ' + (s.dock ? (s.on ? '出る' : '出ない') : 'なし（display: none）') +
                    '・帯 ' + (s.strip ? span(s.strip) + '「' + s.text + '」' : '見えない') + '・ボタンの上の端 ' + (isNaN(btnTop) ? 'なし' : Math.round(btnTop)) + '・画面の高さ ' + s.vh);
                if (W >= 1024) {
                    if (s.dock || s.strip) { ng(name + ': パソコンの幅なのに、追従のボタンか画面の下の帯が出ている'); }
                } else {
                    const parts = [top.strip, ...top.buttons].filter(Boolean);
                    if (parts.some(q => q.top < top.vh - 0.5)) { ng(name + ': ページの一番上で、画面の下の帯か追従のボタンが画面に入っている（ファーストビューに重なる）'); }
                    if (!s.dock || !s.on || s.moving) { ng(name + ': 下へ進んでも、追従のボタンが出ない（' + JSON.stringify({ dock: s.dock, on: s.on, moving: s.moving }) + '）'); }
                    if (s.buttons.length !== 3) { ng(name + ': 追従のボタンが3つでない（' + s.buttons.length + '）'); }
                    if (s.buttons.some(b => b.top < -0.5 || b.bottom > s.vh + 0.5)) { ng(name + ': 追従のボタンが画面からはみ出し'); }
                    if (mode !== 'after') {
                        if (s.strips !== 1) { ng(name + ': 見えている画面の下の帯が ' + s.strips + ' 本（1本のはず）'); } else {
                            if (s.strip.top < -0.5 || s.strip.bottom > s.vh + 0.5 || s.strip.left < -0.5 || s.strip.right > s.vw + 0.5) { ng(name + ': 画面の下の帯が画面からはみ出し（' + span(s.strip) + '）'); }
                            if (s.strip.bottom > btnTop + 0.5) { ng(name + ': 画面の下の帯がボタンに重なる（帯の下の端 ' + s.strip.bottom + '・ボタンの上の端 ' + btnTop + '）'); }
                            if (s.text !== cdText('clock', want)) { ng(name + ': 画面の下の帯の残りが「' + s.text + '」（「' + cdText('clock', want) + '」のはず）'); }
                        }
                    } else if (s.strips) { ng(name + ': 期間後なのに、画面の下の帯が見える'); }
                    (buttonsOf[W] = buttonsOf[W] || {})[mode] = s.buttons;
                }
                errors.forEach(e => ng(name + ': JSエラー: ' + e));
                await ctx.close();
            }
        }
        Object.keys(buttonsOf).forEach(W => {
            const { after } = buttonsOf[W];
            ['bf', 'xmas'].forEach(mode => {
                const on = buttonsOf[W][mode];
                const same = on && after && on.length === after.length && on.every((q, i) => ['left', 'right', 'top', 'bottom'].every(k => Math.abs(q[k] - after[i][k]) <= 0.5));
                console.log('追従のボタンの位置と大きさ（' + W + 'px、帯のある' + MODE_NAME[mode] + 'と、帯のない期間後）: ' + (same ? '同じ' : '違う'));
                if (!same) { ng('追従のボタンの位置か大きさが、帯のある' + MODE_NAME[mode] + 'と、帯のない期間後で違う（' + W + 'px）: ' + JSON.stringify({ [mode]: (on || []).map(span), after: (after || []).map(span) })); }
            });
        });
    }

    /* 写真が読み込まれること（12/10 のオーナーの依頼）：ブラックフライデーとクリスマスの、見えている方の枠の写真（セットの2枚・店販の3枚）を
       1枚ずつ画面の中へ動かし（loading="lazy" なので、近づくまで読み込まれない）、読み込みが終わるのを待って、
       ファイルの画素数が IMG_SIZE のとおりか（壊れたファイル・違うファイルでないか）を確かめる */
    for (const [label, time, sec] of [['ブラックフライデー', CASES[0].time, '#bf'], ['クリスマス', XMAS_DAY.time, '#xmas']]) {
        const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
        await ctx.clock.setFixedTime(time);
        await ctx.route(u => !u.href.startsWith(base), r => r.abort());
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
        await page.goto(base + 'index.html', { waitUntil: 'load' });
        const imgs = await page.$$(sec + ' img');
        const seen = [];
        for (const h of imgs) {
            await h.scrollIntoViewIfNeeded();
            const done = await page.waitForFunction(el => el.complete, h, { timeout: 10000 }).then(() => true, () => false);
            const r = await h.evaluate(el => ({ src: el.getAttribute('src'), kind: el.closest('.xset__img') ? 'set' : el.closest('.xshop__img') ? 'shop' : 'other', w: el.naturalWidth, h: el.naturalHeight }));
            seen.push(r.src + ' ' + r.w + 'x' + r.h);
            const want = IMG_SIZE[r.kind];
            if (!done) { ng(label + 'の枠の写真が、10秒待っても読み込まれない: ' + r.src); continue; }
            if (!want) { ng(label + 'の枠に、セットと店販のほかの写真がある: ' + r.src); continue; }
            if (r.w !== want[0] || r.h !== want[1]) { ng(label + 'の枠の写真の画素数が ' + r.w + 'x' + r.h + '（' + want[0] + 'x' + want[1] + ' のはず。0x0 は壊れているか、ファイルがない）: ' + r.src); }
        }
        console.log('写真（' + label + 'の枠）: ' + imgs.length + ' 枚 ' + (seen.join('・') || 'なし'));
        if (imgs.length !== SET_ITEMS.length + SHOP_ITEMS.length) { ng(label + 'の枠の写真が ' + imgs.length + ' 枚（' + (SET_ITEMS.length + SHOP_ITEMS.length) + ' 枚のはず）'); }
        errors.forEach(e => ng(label + 'の写真: JSエラー: ' + e));
        await ctx.close();
    }

    /* 期間中の見た目：はみ出し・重なり・見出しの行数（ブラックフライデーとクリスマスの両方）。
       一番上の帯の高さは、残りを出す前と同じ（BAR_H。残りを出しても帯は高くならない。12/9 のオーナーの決定「帯の高さは今のまま」） */
    for (const [label, time] of [['ブラックフライデー', CASES[0].time], ['クリスマス', XMAS_DAY.time]]) {
        for (const [W, H] of [[320, 568], [360, 740], [375, 667], [390, 844], [768, 1024], [1366, 800]]) {
            const ctx = await browser.newContext({ viewport: { width: W, height: H }, isMobile: W < 800, hasTouch: W < 800 });
            await ctx.clock.setFixedTime(time);
            await ctx.route(u => !u.href.startsWith(base), r => r.abort());
            const page = await ctx.newPage();
            await page.goto(base + 'index.html', { waitUntil: 'load' });
            const out = await page.evaluate(layout, IMG_SIZE);
            const bar = await page.evaluate(() => {
                const b = Array.from(document.querySelectorAll('.xbar')).find(el => el.getClientRects().length > 0);
                return b ? Math.round(b.getBoundingClientRect().height * 100) / 100 : null;
            });
            console.log('見た目（' + label + '）' + W + 'x' + H + ': 帯の高さ ' + bar + 'px・' + (out.length ? out.join(' | ') : '問題なし'));
            out.forEach(o => ng(label + ' ' + W + 'px: ' + o));
            if (bar === null || Math.abs(bar - BAR_H(W)) > 0.5) { ng(label + ' ' + W + 'px: 一番上の帯の高さが ' + bar + 'px（残りを出す前と同じ ' + BAR_H(W) + 'px のはず）'); }
            await ctx.close();
        }
    }

    await browser.close();
    server.close();
    problems.forEach(p => console.log('  NG: ' + p));
    console.log(problems.length === 0 ? 'ALL CLEAR' : 'ISSUES: ' + problems.length);
    process.exit(problems.length === 0 ? 0 : 1);
})().catch(err => { console.error('FAILED', err); process.exit(1); });
