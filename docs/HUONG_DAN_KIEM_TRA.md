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

Dán vào công cụ chạy JavaScript của trình duyệt. Đoạn này mở mọi bảng, vào từng loại trận rồi về làng, không đánh và không tiêu tài nguyên. Mất khoảng 20 giây.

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
  ['ui:enterDefense', { stage: 1 }, 'Defense'],
  ['ui:enterDefense', { stage: 1, mode: 'siege' }, 'Defense'],
  ['ui:enterDefense', { stage: 1, mode: 'endless' }, 'Defense'],
]) {
  __bus.emit(ev, arg); await wait(2500);
  fights.push({ arg: JSON.stringify(arg), active: __phaser.scene.isActive(key) && !!__phaser.scene.getScene(key).sim });
  __bus.emit('ui:leaveArena'); await wait(400);
}
({ errors, overflow, fights });
```

## Sửa gì thì xem chỗ nào

| Sửa ở | Xem trong game | Kết quả đúng |
| --- | --- | --- |
| `systems/BuildingManager`, `config/buildings`, `config/evolution` | Xây một nhà, nâng cấp, bảng dev bấm Ranh giới bậc tới rồi +1 có hiệu ứng | Trừ đúng giá, đổi tranh ở cấp 6, 11, 16, 21, công trình không lệch khỏi ô |
| `world/`, `systems/iso` | Kéo và phóng bản đồ, dời công trình, đặt tường | Ô xanh đỏ khớp nền công trình, tướng đi vòng sau công trình bị che đúng |
| `systems/learning`, `ui/panels/learning` | Ôn tập một câu đúng và một câu sai, mở một bài học, vào Thi thử rồi thoát | Câu đúng cộng tài nguyên một lần, câu sai hiện đáp án, thoát giữa bài thi thì hỏi lại |
| `battle/BattleSim`, `scenes/ArenaScene`, `ui/arena` | Vượt ải, Tháp, một ô Lãnh thổ, Đối luyện. Đánh hết ít nhất một trận | Thắng hiện thưởng và nút đi tiếp, Chơi lại chạy được, vàng của làng không bị trừ khi gọi lính. Tháp từ tầng 3: vòng báo Địa thế hiện trước khi đòn rơi |
| `battle/DefenseSim`, `scenes/DefenseScene`, `ui/defense` | Thủ thành, Công thành, Tử thủ | Thanh dưới không che nhau ở 375×812, lệnh Z X C và R T Y có tác dụng. Tử thủ: sau đợt 2 hiện 3 thẻ Ân Điển, trận đứng yên tới khi chọn |
| `config/fort`, `battle/defense/fort`, `scenes/defense/fort`, `ui/defense/FortPanel`, `SiegePanel` | Thủ thành: mở Bố phòng, đặt, gỡ, đổi cách ngắm, tải lại trang. Trong trận: phím B, xây, nâng, sửa. Công thành: trinh sát, phím N, U, I, O. Đấu người chơi: bày công sự rồi Đánh thử | Bố phòng còn nguyên sau khi tải lại, vàng trừ đúng giá, thấy đủ ba ngả ở 375×812 cả khi bảng đang mở |
| `config/outposts`, `battle/defense/outposts`, `scenes/defense/outposts` | Công thành: đưa quân qua Tháp Canh, Trại Lính, Làng, rồi để địch chiếm lại. Thủ thành và Tử thủ: mỏ vàng còn nguyên | Vòng chiếm chạy, cờ đổi màu, ba biểu tượng trên thanh trận đổi theo, vàng cộng tại Tháp Canh, không còn nút thợ mỏ ở Công thành |
| `config/heroes`, `heroes/`, tranh tướng | Tướng đó trong Đại sảnh tướng, Đấu trường và Bảo vệ thành, ở cấp 1, 21 và 100 | Đủ chiêu theo cấp, chân chạm đất, không viền trắng, đúng hình theo bậc |
| `config/megumi`, `systems/shikigami` | Ải Thu Phục, trận thường với Megumi, điều khiển Mahoraga | E (Đấu trường) hoặc F (Bảo vệ thành) đổi quyền điều khiển hai chiều |
| `config/territory`, `TerritoryManager` | Tab Lãnh thổ: ô đánh được, ô đang giữ, thu hoạch | Chỉ ô kề ô đang giữ hoặc ô sát thành đánh được |
| `config/gacha`, `GachaManager` | Giếng Ước: quay 1, quay 10, đổi ở chợ | Trừ đúng giá ghi trên nút, đếm bảo hiểm giảm đúng số lượt |
| `SaveManager`, `core/types` (SaveData) | Đổi gì đó, tải lại trang | Dữ liệu còn nguyên, console không báo bản lưu hỏng |
| `account/`, `server/`, `functions/`, `config/pvp` | `npm run cf:dev` (cổng 8788) với tài khoản thử trên kho local | Đăng nhập, lưu, tải lại ở cửa sổ khác thấy cùng tiến trình |
| `styles/`, `ui/Hud` | Làng và bảng vừa sửa ở 1280×800, 1024×768, 375×812 | Cột nút phải không đè thanh tài nguyên, không cuộn ngang |
| Thêm hoặc đổi chế độ, phím, luật | Bảng Hướng dẫn (nút ?) | `src/config/guide.ts` đã cập nhật theo, `tests/guide.test.ts` qua |

## Lệnh trên console ở ?dev

```js
__mythic.resources.add({ gold: 10000, wood: 10000, stone: 10000, knowledge: 500 });
__mythic.buildings.devFinishAll();                 // xong mọi việc đang xây
__mythic.buildings.devSkipTime(3600000);           // tua 1 giờ sản xuất
__mythic.heroes.devGrant('megumi');                // thêm tướng
__mythic.heroes.devSetLevel('kael', 100);
__mythic.heroes.setTeamSlot(0, 'kael');            // cho dẫn đầu
__mythic.troops.devSetLevel(1, 20);                // lính mã 1 lên cấp 20
__bus.emit('ui:enterArena', { campaign: 1 });      // hoặc { tower: 5 }, { duel: { me: 'kael', foe: 'wukong' } }, { taming: '<mã thức thần>' }
__bus.emit('ui:enterDefense', { stage: 1 });       // thêm mode: 'siege' | 'endless', foeCiv: 'tamquoc'
__bus.emit('ui:leaveArena');
__phaser.scene.getScene('Arena').sim;              // trạng thái trận, cảnh kia là 'Defense'
```

Các lệnh này đổi bản lưu `?dev`, nơi người dùng cũng hay thử. Sao lưu trước, trả lại khi xong. Cần `discard()` vì trang ghi đè bản lưu lúc tải lại:

```js
// trước khi thử
__mythic.saves.saveNow(); sessionStorage.setItem('bk', localStorage.getItem('mythicEmpires.save.v2.dev'));
// khi xong
__mythic.saves.discard(); localStorage.setItem('mythicEmpires.save.v2.dev', sessionStorage.getItem('bk')); location.reload();
```

## Bẫy

- Thẻ trình duyệt bị ẩn thì Phaser chạy chậm hoặc dừng. Trận đứng yên thì hiện khung trình duyệt lên trước khi kết luận là lỗi.
- Trang đăng nhập chỉ có khi bỏ `?dev`. Tài khoản thật là của người dùng: kiểm tra đăng nhập trên `cf:dev`.
- Tướng tự đánh cho tới khi bấm khung tướng. Phím di chuyển và chạm sân không có tác dụng trước lúc đó là đúng thiết kế.
- Khi số trong README khác `src/config/`, số trong config là đúng.
