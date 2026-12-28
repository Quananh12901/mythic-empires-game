# Hướng dẫn kiểm tra game (cho Claude)

Luật chơi nằm ở `src/config/guide.ts`, cũng là nội dung bảng Hướng dẫn trong game. Đọc file đó trước nếu chưa biết game chơi thế nào. File này chỉ nói cách kiểm tra.

## Trình tự

1. `git status` và `git log -3`. Thay đổi chưa commit mà không phải của mình là của phiên khác hoặc Antigravity: để yên.
2. Chạy song song `npm run typecheck` và `npm test`. Xong khi cả hai sạch.
3. Mở `http://localhost:5173/?dev` (cấu hình `mythic-empires`). Server có thể đang chạy sẵn của người dùng: dùng chung, đừng tắt.
4. Chờ tải xong: phần tử `#loading` biến mất. Thời gian tải thay đổi từ vài giây tới hơn mười giây, nên chờ theo phần tử.
5. Chạy đoạn **Kiểm tra nhanh**. Xong khi `errors` và `overflow` rỗng, mọi trận có `active: true`.
6. Tra bảng **Sửa gì thì xem chỗ nào**, làm đủ mọi dòng khớp với file đã sửa, ở cả cỡ máy tính và 375×812.
7. Đọc lỗi console lần cuối, trả cỡ màn hình về desktop.

Báo cáo ghi rõ phần nào đã xem tận mắt, phần nào chỉ có kiểm thử.

## Kiểm tra nhanh

Dán vào công cụ chạy JavaScript của trình duyệt. Đoạn này mở mọi bảng, vào từng loại trận tới thẻ chuẩn bị rồi về làng, không đánh và không tiêu tài nguyên. Mất khoảng 30 giây. Khung trình duyệt đang ẩn thì trận không chạy: hiện khung lên trước, hoặc dùng đoạn ở mục **Thẻ trình duyệt đang ẩn**.

```js
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 60 && document.getElementById('loading'); i++) await wait(500);
const errors = [], overflow = [], fights = [];
window.addEventListener('error', (e) => errors.push(e.message));
const shut = async () => { document.querySelectorAll('.modal-close').forEach((b) => b.click()); await wait(250); };
await shut();
for (const btn of document.querySelectorAll('.hud-side button, .learn-btn')) {
  btn.click(); await wait(400);
  const name = btn.getAttribute('aria-label');
  const body = document.querySelector('.modal-body');
  if (!body) errors.push('không mở được: ' + name);
  const tabs = document.querySelectorAll('.modal [role=tab]').length;
  for (let i = 0; i < Math.max(1, tabs); i++) {
    const t = document.querySelectorAll('.modal [role=tab]')[i];
    if (t && t.offsetParent) { t.click(); await wait(120); }
    const b = document.querySelector('.modal-body');
    if (b && b.scrollWidth - b.clientWidth > 1) overflow.push(name + ' / ' + (t ? t.textContent : ''));
  }
  await shut();
}
for (const [ev, arg, key] of [
  ['ui:enterArena', { campaign: 1 }, 'Arena'],
  ['ui:enterArena', { tower: 1 }, 'Arena'],
  ['ui:enterArena', { wits: 1 }, 'Arena'],
  ['ui:enterAssault', { kind: 'village', no: 1 }, 'Assault'],
  ['ui:enterAssault', { kind: 'hold', stage: 1 }, 'Assault'],
  ['ui:enterAssault', { kind: 'tide' }, 'Assault'],
  ['ui:enterDefense', { stage: 1 }, 'Defense'],
  ['ui:enterDefense', { stage: 1, mode: 'siege' }, 'Defense'],
]) {
  __bus.emit(ev, arg);
  // Có thẻ chuẩn bị (sân làng thì có hàng thẻ quân) và rèm chờ đã kéo lên thì trận tải xong.
  for (let i = 0; i < 60 && !(document.querySelector('.prep-act .btn-gold, .raid-ui .rd-cards') && !document.querySelector('.curtain')); i++) await wait(250);
  fights.push({ arg: JSON.stringify(arg), active: __phaser.scene.isActive(key) && !!__phaser.scene.getScene(key).sim });
  __bus.emit('ui:leaveArena'); await wait(1200);
}
({ errors, overflow, fights });
```

## Sửa gì thì xem chỗ nào

| Sửa ở | Xem trong game | Kết quả đúng |
| --- | --- | --- |
| `systems/BuildingManager`, `config/buildings`, `config/evolution` | Xây một nhà, nâng cấp, bảng dev bấm Ranh giới bậc tới rồi +1 có hiệu ứng | Trừ đúng giá, đổi tranh ở cấp 6, 11, 16, 21, công trình không lệch khỏi ô |
| `ui/panels/BulkUpgradePanel`, `systems/wallTimers` | Xây một dải tường, mở Xây dựng rồi Nâng hàng loạt, đổi số lượng, bấm đúp nút Nâng, bấm Hoàn thành nhanh khi đủ và khi thiếu tri thức, đóng bảng rồi chờ xong | Số trên nút bằng số được nâng, bấm đúp không nâng nhầm dòng dưới, mỗi dải tường chỉ vài thanh đếm giờ, xong cùng lúc và hiện một băng rôn |
| `world/`, `systems/iso` | Kéo và phóng bản đồ, dời công trình, đặt tường, chạm tướng và dân làng, đổi đêm | Ô xanh đỏ khớp nền công trình, tướng đi vòng sau công trình bị che đúng, chạm tướng mở hồ sơ |
| `systems/learning`, `ui/panels/learning` | Ôn tập một câu đúng và một câu sai, mở một bài học, học xong bài cuối chương rồi mở Tóm tắt chương, vào Thi thử rồi thoát. Bấm Xem lại bài ở câu sai rồi Về câu vừa làm. Triết học bài 2.7: kéo thanh nhiệt độ và xoay mô hình | Bài mở đúng mục, quay lại còn nguyên câu, hình không tràn ngang ở 375×812. Câu đúng cộng tài nguyên một lần, câu sai hiện đáp án, thoát giữa bài thi thì hỏi lại |
| `battle/BattleSim`, `scenes/ArenaScene`, `ui/arena` | Vượt ải, Tháp, một ô Lãnh thổ, Đối luyện. Đánh hết ít nhất một trận | Thắng hiện thưởng và nút đi tiếp, Chơi lại chạy được, vàng của làng không bị trừ khi gọi lính. Tháp từ tầng 3: vòng báo Địa thế hiện trước khi đòn rơi |
| `config/bosses`, `battle/arena/bosses`, `scenes/arena/boss*`, `ui/arena/BossBar` | Đánh ít nhất hai boss ở Vượt ải hoặc Tháp tới giai đoạn 3, mở Chiêu của boss trước trận và bảng Tạm dừng giữa trận, bật Giảm hiệu ứng. Tầng 60 để xem câu đố | Vùng đỏ hiện trước khi nổ, bước ra thì không mất máu. Hết Thế thì boss đứng im. Thanh boss không đè đồng hồ và nút ở 375×812 và 667×375 |
| `config/campaignStars`, `config/campaignMap`, `ui/campaign` | Bản đồ Vượt ải, từng trang chế độ, nút Tự đánh. Thắng một ải | Sao mới hiện ở thẻ kết quả rồi trên bản đồ, đủ sao thì rương mở được một lần. Ở 375×812 nút chính bám đáy bảng |
| `config/wits`, `battle/wits`, `scenes/arena/wits`, `ui/arena/WitsPanel` | Trí Chiến: một câu đúng, một câu sai, bỏ 2 đáp án sai, đánh tới khi thắng. Phím 1 đến 5, Enter | Đúng thì boss mất máu, sai thì tướng mất máu và thấy lời giải, thưởng lần đầu chỉ nhận một lần |
| `config/journey`, `config/ages`, `config/playerLevels`, `ui/story` | Vương quốc mới bằng Chơi ngay: phim, chọn nền văn minh, mục tiêu đầu, nhận quà, lên cấp. Nhà chính cấp 6 | Mỗi quà nhận một lần, chạm mục tiêu mở đúng nơi, bỏ qua phim được, làng đổi đồ trưng ở cấp 6 |
| `systems/villageArt`, `battle/heroArt`, `battle/loadGuard`, `scenes/BootScene` | Vào làng mới với bộ đệm trống, nâng công trình qua cấp 6, đổi tướng rồi vào trận | Không có ô xanh lá (tranh thiếu), không có ảnh tải lỗi, tranh bậc mới hiện ngay khi nâng xong |
| `systems/wallShape`, `world/WallArt` | Đặt tường thẳng, góc, chữ T, một ô lẻ, rồi bán một ô ở giữa | Các ô tự đổi hình, chỗ gấp khúc là tháp, không hở |
| `config/assault`, `config/towers`, `config/siegeTroops`, `battle/assault`, `scenes/AssaultScene`, `scenes/assault`, `ui/assault`, `systems/villageGen` | Đánh làng: thả lính và tướng bằng tay, dùng chiêu, rồi một trận Tự đánh tới khi hết giờ | Không thả được trong vùng đỏ, lính canh xông ra, sao và của cải ở thẻ kết quả khớp với trang làng, có một sao thì mở làng kế |
| `config/hold`, `systems/garrison`, `systems/ownVillage`, `scenes/assault/arrange` | Giữ làng: đặt, nhấc, dời lính và tướng, Xếp sẵn, tải lại trang, rồi giữ một màn. Đánh thử làng mình | Bố trí còn nguyên sau khi tải lại, cờ đánh số khớp chỗ địch xuống, thua không mất gì |
| `config/tide`, `battle/assault/{tide,beasts,tideBoss,zones}`, `scenes/assault/{beastView,bossZones,tideEvents}`, `ui/assault/TideHud`, `ui/campaign/tidePage` | Thú triều: xếp quân, Bắt đầu, nhảy tới đợt 5 bằng lệnh ở mục dưới, đánh hết một boss, chọn Ân Điển bằng chuột và bằng phím 1 2 3, bấm Dừng | Vùng đỏ hiện trước khi nổ và thấy được cả khi có nhà che. Phó tướng tự né, tướng dẫn đầu thì không. Thanh máu boss không che làng ở máy tính và không đè dòng báo ở 375×812. Thẻ kết quả khớp với kỷ lục ở trang Thú triều, thưởng từng đợt chỉ nhận một lần |
| `config/pvp`, `systems/pvpVillage`, `server/pvp`, `account/pvp`, `ui/panels/PvpPanel` | `npm run cf:dev` (cổng 8788) với hai tài khoản thử: A đánh B, rồi đăng nhập B | Điểm trừ lúc bắt đầu và trả lại khi thắng, B thấy trận trong nhật ký, bị cướp thì mỗi trận chỉ trừ một lần |
| `systems/layoutEditor`, `world/LayoutController`, `ui/layout` | Mở Sửa làng, bấm bằng chuột thật (công cụ `computer`), không gửi sự kiện thẳng vào canvas vì sẽ bỏ sót lớp che: kéo một nhà, chọn cả dải tường rồi kéo và xoay, Cất hết, đặt lại từ khay, Hoàn tác, Đánh thử rồi quay lại, Mẫu, Huỷ, Lưu rồi tải lại trang | Ô đỏ thì công trình về chỗ cũ. Huỷ thì làng y như trước. Tường nối liền sau mỗi lần dời. Khay không che nút ở 375×812 và 667×375 |
| `battle/DefenseSim`, `scenes/DefenseScene`, `ui/defense` | Thủ thành và Công thành ở mục Lối chơi cũ | Thanh dưới không che nhau ở 375×812, lệnh Z X C và R T Y có tác dụng. Thủ thành: sau đợt 2 hiện 3 thẻ Ân Điển, trận đứng yên tới khi chọn |
| `config/fort`, `battle/defense/fort`, `scenes/defense/fort`, `ui/defense/FortPanel`, `SiegePanel` | Thủ thành: mở Bố phòng, đặt, gỡ, đổi cách ngắm, tải lại trang. Trong trận: phím B, xây, nâng, sửa. Công thành: trinh sát, phím N, U, I, O | Bố phòng còn nguyên sau khi tải lại, vàng trừ đúng giá, thấy đủ ba ngả ở 375×812 cả khi bảng đang mở |
| `config/outposts`, `battle/defense/outposts`, `scenes/defense/outposts` | Công thành: đưa quân qua Tháp Canh, Trại Lính, Làng, rồi để địch chiếm lại. Thủ thành: mỏ vàng còn nguyên | Vòng chiếm chạy, cờ đổi màu, ba biểu tượng trên thanh trận đổi theo, vàng cộng tại Tháp Canh, không còn nút thợ mỏ ở Công thành |
| `battle/smoothView`, `ui/battle/write`, `systems/sharpness`, `world/offThreadImages`, `battle/assault/grid` | Tải lại trang rồi vào mỗi loại trận một lần, lái tướng đi ngang sân, đánh một làng tới lúc tường vỡ. Chạy lệnh giả máy vẽ chậm ở mục dưới | Tướng và máy quay trôi đều. Máu, năng lượng, hồi chiêu trên bảng khớp với trận. Không có ô xanh lá. Quân đi vòng tường còn đứng. Lúc độ nét giảm thì máy quay đứng yên, bấm vẫn trúng chỗ |
| `config/heroes`, `heroes/`, tranh tướng | Tướng đó trong Đại sảnh tướng, Đấu trường và Bảo vệ thành, ở cấp 1, 21 và 100 | Đủ chiêu theo cấp, chân chạm đất, không viền trắng, đúng hình theo bậc |
| `config/duongtien`, `battle/heroes/duongtien` | Mở `?dev&heroes=duongtien`, Vào trận, bấm 3 để hóa Pháp Tướng. Bấm 1 rồi 2 liền tay, chờ đầy năng lượng rồi bấm 3. Xem thêm 375×812, một trận trên sân làng, Dương Tiễn làm Phó tướng, và bật Giảm hiệu ứng | Chân dung và ba nút đổi theo dạng rồi đổi về. Nút 2 hiện "Kế tiếp" và núi úp xuống ngay sau xích. Huy hiệu đổi Dương và Âm mỗi 4 giây. Mặt trời không nằm sau bảng máu trên điện thoại. Hết giờ thì thu về hình người, đủ bộ chiêu cũ |
| `config/megumi`, `systems/shikigami` | Ải Thu Phục, trận thường với Megumi, điều khiển Mahoraga | E (Đấu trường) hoặc F (Bảo vệ thành) đổi quyền điều khiển hai chiều |
| `config/territory`, `TerritoryManager` | Trang Lãnh thổ: ô đánh được, ô đang giữ, thu hoạch. Gọi `__mythic.territory.spawnRaid(Date.now())` rồi giữ ô | Chỉ ô kề ô đang giữ hoặc ô sát thành đánh được. Trận giữ ô chơi như Giữ làng, thắng thì còn ô |
| `config/gacha`, `GachaManager`, `ui/wish` | Giếng Ước: quay 1, quay 10, bỏ qua giữa chừng, đổi ở chợ. Màn Thần thoại: chạy lệnh `goldSinceMythic` ở mục dưới rồi quay Rương Vàng một lượt | Trừ đúng giá ghi trên nút, đếm bảo hiểm giảm đúng số lượt, quà vào kho kể cả khi bỏ qua màn mở rương. Con mắt mở ra trên rương, thẻ Dương Tiễn hiện rồi tướng gia nhập |
| `SaveManager`, `core/types` (SaveData) | Đổi gì đó, tải lại trang | Dữ liệu còn nguyên, console không báo bản lưu hỏng |
| `account/`, `server/`, `functions/` | `npm run cf:dev` (cổng 8788) với tài khoản thử trên kho local | Đăng nhập, lưu, tải lại ở cửa sổ khác thấy cùng tiến trình |
| `styles/`, `ui/Hud` | Làng và bảng vừa sửa ở 1280×800, 1024×768, 375×812, 667×375 | Cột nút phải không đè thanh tài nguyên, không cuộn ngang, nút chính thấy ngay |
| Thêm hoặc đổi chế độ, phím, luật | Bảng Hướng dẫn (nút ?) | `src/config/guide.ts` đã cập nhật theo, `tests/guide.test.ts` qua |

## Lệnh trên console ở ?dev

```js
__mythic.resources.add({ gold: 10000, wood: 10000, stone: 10000, knowledge: 500 });
__mythic.buildings.devFinishAll();                 // xong mọi việc đang xây
__mythic.buildings.devSkipTime(3600000);           // tua 1 giờ sản xuất
__mythic.heroes.devGrant('megumi');                // thêm tướng
__mythic.data.gacha.goldSinceMythic = 4999;        // lượt Rương Vàng kế tiếp chắc chắn ra Dương Tiễn (chỉ khi đã có 1.000 vàng)
__mythic.heroes.devSetLevel('kael', 100);
__mythic.heroes.setTeamSlot(0, 'kael');            // cho dẫn đầu
__mythic.troops.devSetLevel(1, 20);                // lính mã 1 lên cấp 20
__bus.emit('ui:enterArena', { campaign: 1 });      // hoặc { tower: 5 }, { duel: { me: 'kael', foe: 'wukong' } }, { taming: '<mã thức thần>' }, { wits: 1 }, { tile: 'nguyettoc:1' }
__bus.emit('ui:enterAssault', { kind: 'village', no: 1 }); // hoặc { kind: 'hold', stage: 1 }, { kind: 'tide' }, { kind: 'home' } (xếp quân), { kind: 'drill' } (đánh thử)
// đang đánh Thú triều, chưa có quái trên sân: cho đợt 5 tới sau 4,6 giây (chỉ có khi chạy npm run dev)
{ const { tideWave } = await import('/src/config/tide.ts'); const s = __phaser.scene.getScene('Assault').sim, t = s.tide; Object.assign(t, { wave: 4, cleared: 4, next: tideWave(5, t.seed), nextAt: s.time + 4600, warned: false }); }
__bus.emit('ui:enterDefense', { stage: 1 });       // thêm mode: 'siege', foeCiv: 'tamquoc'
__bus.emit('ui:leaveArena');
document.querySelector('.prep-act .btn-gold').click(); // bấm Bắt đầu ở thẻ chuẩn bị
__phaser.scene.getScene('Arena').sim;              // trạng thái trận, hai cảnh kia là 'Defense' và 'Assault'
__phaser.scene.getScene('Arena').sim.finish('victory'); // kết thúc ngay để xem thẻ kết quả, thua là 'defeat'
// giả máy vẽ chậm: sau khoảng 5 giây độ nét phải giảm, đọc bằng __phaser.registry.get('dpr'). Rời cảnh là hết.
{ const s = __phaser.scene.getScenes(true)[0]; for (let i = 0; i < 700; i++) s.add.image(0, 0, 'fx-glow').setScrollFactor(0).setDepth(4).setAlpha(0.002).setBlendMode('ADD').setDisplaySize(9000, 9000); }
```

Các lệnh này đổi bản lưu `?dev`, nơi người dùng cũng hay thử. Sao lưu trước, trả lại khi xong. Cần `discard()` vì trang ghi đè bản lưu lúc tải lại:

```js
// trước khi thử
__mythic.saves.saveNow(); sessionStorage.setItem('bk', localStorage.getItem('mythicEmpires.save.v2.dev'));
// khi xong
__mythic.saves.discard(); localStorage.setItem('mythicEmpires.save.v2.dev', sessionStorage.getItem('bk')); location.reload();
```

## Cỡ điện thoại

Bố cục đổi theo bề ngang và bề cao, nên xem cả lúc cầm đứng lẫn cầm ngang. Cỡ nhỏ nhất đã chỉnh: 360×640 khi đứng, 640×320 khi ngang.

| Trường hợp | Điều kiện trong `src/styles/` |
| --- | --- |
| Cầm đứng | `(max-width: 760px) and (min-height: 501px), (max-width: 760px) and (orientation: portrait)` |
| Cầm ngang | `(min-width: 560px) and (max-height: 500px)` |
| Cầm ngang, máy nhỏ | `(max-width: 760px) and (max-height: 500px) and (orientation: landscape)` |

- `(max-width: 760px)` đứng một mình trúng cả máy nhỏ cầm ngang (667×375). Luật chỉ dành cho máy cầm đứng thì viết điều kiện đủ như dòng đầu.
- Thanh nút bám đáy (`position: sticky`) phải trừ đúng khoảng đệm dưới của khung cuộn, thiếu thì nội dung lộ ra bên dưới nút.
- `display` đặt trong CSS thắng thuộc tính `hidden`. Phần tử có lúc ẩn cần thêm luật `[hidden] { display: none; }`.

## Bẫy

- Bảng và trận có hoạt ảnh CSS. Khung trình duyệt đang ẩn thì hoạt ảnh và cuộn êm đứng yên cho tới khi chụp màn hình.
- Điện thoại giả lập báo là máy chạm, nên nhãn nút là "Chiêu 1" thay cho "Phím 1" (`src/utils/keyHint.ts`).
- Thẻ trình duyệt bị ẩn thì Phaser chạy chậm hoặc dừng. Trận đứng yên thì hiện khung trình duyệt lên trước khi kết luận là lỗi.
- Trang đăng nhập chỉ có khi bỏ `?dev`, hoặc mở `?dev&auth`. Tài khoản thật là của người dùng: kiểm tra đăng nhập trên `cf:dev`.
- Máy chủ Vite (cổng 5173, 5174) chuyển `/api` tới **trang thật** (`proxy` trong `vite.config.ts`). Đăng nhập hay đánh người chơi khác ở đó là đụng vào tài khoản và kho dữ liệu thật. Chỉ thử các phần này ở cổng 8788.
- Tướng tự đánh cho tới khi bấm khung tướng. Phím di chuyển và chạm sân không có tác dụng trước lúc đó là đúng thiết kế.
- Khi số trong README khác `src/config/`, số trong config là đúng.

## Thẻ trình duyệt đang ẩn

Thẻ không nằm trước thì không có `requestAnimationFrame`, nên trận đứng yên. Khi người dùng đang xem thẻ khác, dán đoạn này sau mỗi lần tải trang để trận vẫn chạy:

```js
window.requestAnimationFrame = (cb) => setTimeout(() => cb(performance.now()), 16);
window.cancelAnimationFrame = (id) => clearTimeout(id);
let last = -1;
setInterval(() => {
  const loop = window.__phaser?.loop;
  if (!loop) return;
  if (loop.frame === last) loop.tick();
  last = loop.frame;
}, 16);
```

Thời gian đo được trong thẻ ẩn không phản ánh tốc độ thật.
