/**
 * Vẽ chuyển động liền mạch giữa hai bước mô phỏng.
 *
 * Trận chạy từng bước 10 ms, còn màn hình vẽ mỗi 16,7 ms (60 Hz) hoặc 8,3 ms (120 Hz). Vẽ thẳng trạng thái sau bước cuối
 * thì khung này tướng đi được hai bước, khung sau chỉ một bước, nên mắt thấy khựng nhẹ liên tục dù máy vẫn đủ hình.
 * Lớp này nhớ chỗ đứng của mọi người ngay trước bước gần nhất. Trong lúc vẽ, nó đặt họ ở giữa hai chỗ theo phần thời gian
 * lẻ còn dư và lùi đồng hồ trận theo (tối đa một bước), nên bước chân, hoạt ảnh và đường đạn cùng trôi đều.
 *
 * Vẽ xong là trả lại trạng thái thật. Lệnh của người chơi và bước mô phỏng sau luôn thấy số thật, kết quả trận không đổi.
 * Mã vẽ cứ đọc `u.x`, `u.y`, `sim.time` như thường, miễn là chạy trong `draw`. Tuổi của một động tác (`t - a.start`) trong
 * lúc vẽ có thể âm vài ms: động tác vừa bắt đầu ở bước cuối.
 */
export interface Body {
  x: number;
  y: number;
}

/** Phần của một mô phỏng mà lớp này cần. */
export interface SteppedSim {
  time: number;
  readonly ended: boolean;
  /** Trận đang đứng chờ người chơi chọn: giữ nguyên hình của khung trước. */
  readonly paused: boolean;
  readonly stepMs: number;
  /** Thời gian đã trôi mà chưa đủ một bước (ms). */
  readonly leftover: number;
  /** Mô phỏng gọi ngay trước bước cuối của mỗi lần `advance`. */
  beforeStep?: () => void;
  /** Liệt kê mọi thứ đi lại trên sân. */
  eachBody(add: (b: Body) => void): void;
}

/**
 * Trong một bước mà dời xa hơn chừng này thì là dịch chuyển tức thời: không vẽ lướt qua giữa đường mà đứng yên chỗ cũ,
 * tới khi đồng hồ vẽ chạm bước đó mới hiện ở chỗ mới, đúng lúc động tác đi kèm bắt đầu.
 */
const JUMP_PX = 48;

interface Spot {
  body: Body;
  /** Chỗ đứng trước bước cuối. */
  x: number;
  y: number;
  /** Chỗ thật và chỗ vẽ trong khung này. */
  realX: number;
  realY: number;
  drawX: number;
  drawY: number;
  moved: boolean;
}

export class SmoothView {
  /** Đồng hồ đang vẽ (ms trận). Không bao giờ chạy lùi và không vượt quá đồng hồ thật. */
  now = 0;
  private k = 1;
  /** Đồng hồ trận lúc nhớ chỗ đứng. */
  private markedAt = -Infinity;
  /** Dùng lại các ô cũ, không cấp phát mỗi khung. */
  private readonly spots: Spot[] = [];
  private count = 0;

  constructor(private readonly sim: SteppedSim) {
    this.now = sim.time;
    sim.beforeStep = () => {
      this.markedAt = sim.time;
      this.count = 0;
      sim.eachBody(this.remember);
    };
  }

  private remember = (body: Body): void => {
    const s = (this.spots[this.count++] ??= { body, x: 0, y: 0, realX: 0, realY: 0, drawX: 0, drawY: 0, moved: false });
    s.body = body;
    s.x = body.x;
    s.y = body.y;
  };

  /** Gọi sau `advance` mỗi khung: tính đồng hồ và phần lẻ sẽ vẽ. */
  sync(): void {
    const { sim } = this;
    if (sim.paused) return;
    const part = Math.min(1, sim.leftover / sim.stepMs);
    this.now = Math.max(this.now, sim.time - sim.stepMs * (1 - part));
    // Trận xong, hoặc chỗ đã nhớ không phải của bước vừa chạy (trận đứng yên): vẽ đúng chỗ thật.
    this.k = sim.ended || Math.abs(sim.time - this.markedAt - sim.stepMs) > 0.5 ? 1 : part;
  }

  /** Vẽ một khung: `paint` thấy chỗ đứng và đồng hồ đã làm mượt. */
  draw(paint: () => void): void {
    const { sim, spots, count, k } = this;
    const time = sim.time;
    sim.time = this.now;
    for (let i = 0; i < count; i++) {
      const s = spots[i];
      const b = s.body;
      const dx = b.x - s.x, dy = b.y - s.y;
      s.moved = k < 1 && (dx !== 0 || dy !== 0);
      if (!s.moved) continue;
      const part = Math.abs(dx) + Math.abs(dy) > JUMP_PX ? 0 : k;
      s.realX = b.x;
      s.realY = b.y;
      b.x = s.drawX = s.x + dx * part;
      b.y = s.drawY = s.y + dy * part;
    }
    try {
      paint();
    } finally {
      sim.time = time;
      for (let i = count - 1; i >= 0; i--) {
        const s = spots[i];
        if (!s.moved) continue;
        // Ai đó vừa đặt người này sang chỗ khác trong lúc vẽ thì giữ chỗ mới.
        if (s.body.x === s.drawX) s.body.x = s.realX;
        if (s.body.y === s.drawY) s.body.y = s.realY;
      }
    }
  }
}

const views = new WeakMap<SteppedSim, SmoothView>();

/** Lớp vẽ mượt của một trận. Gọi trước lần `advance` đầu tiên. */
export function smoothView(sim: SteppedSim): SmoothView {
  let v = views.get(sim);
  if (!v) views.set(sim, (v = new SmoothView(sim)));
  return v;
}
