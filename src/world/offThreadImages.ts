import Phaser from 'phaser';

/**
 * Giải nén tranh ở luồng phụ.
 *
 * Phaser nạp tranh bằng thẻ <img>. Lúc đưa tấm đó lên card đồ hoạ, trình duyệt phải giải nén ngay trên luồng chính,
 * mỗi tấm mất 7-38 ms trên máy tính xách tay và lâu hơn nhiều trên điện thoại. Vào trận nạp vài chục tấm, còn giữa trận
 * thỉnh thoảng nạp thêm, nên hình đứng lại từng nhịp.
 *
 * `createImageBitmap` giải nén sẵn ở luồng phụ, luồng chính chỉ còn chép điểm ảnh. Các tấm chờ lên card được xếp hàng,
 * mỗi khung hình chỉ dành một khoảng ngắn cho việc này. Phần còn lại của game vẫn thấy thẻ <img> như cũ (đọc kích thước,
 * vẽ lên canvas, dựng lại khi mất ngữ cảnh đồ hoạ); bản đã giải nén được xoá ngay sau khi lên card để không tốn bộ nhớ.
 *
 * Trình duyệt nào đưa ảnh lên card ra màu khác thẻ <img> thì tự dùng lại cách cũ.
 */

/** Mỗi khung hình dành tối đa chừng này ms để đưa tranh lên card (luôn đưa được ít nhất một tấm). */
const UPLOAD_MS = 7;
/** Số tấm được giải nén cùng lúc. Bản đã giải nén nặng cả chục MB một tấm, không để dồn lại. */
const DECODING = 4;
const OPTIONS: ImageBitmapOptions = { premultiplyAlpha: 'premultiply', imageOrientation: 'none' };

/** Bản đã giải nén của một thẻ <img>, dùng đúng một lần lúc lên card. */
const unpacked = new WeakMap<object, ImageBitmap>();

type ImageFile = Phaser.Loader.File & { data: HTMLImageElement; xhrLoader?: XMLHttpRequest | null };
interface TextureWrapper {
  pixels: unknown;
}

export async function useOffThreadImages(game: Phaser.Game): Promise<void> {
  const files = Phaser.Loader.FileTypes.ImageFile.prototype as unknown as { onProcess(this: ImageFile): void };
  const wrappers = (Phaser.Renderer.WebGL as unknown as { Wrappers?: { WebGLTextureWrapper?: { prototype: { _processTexture?(this: TextureWrapper): void } } } }).Wrappers?.WebGLTextureWrapper?.prototype;
  const upload = wrappers?._processTexture;
  if (typeof createImageBitmap !== 'function' || !upload) return;
  if (!game.isBooted) await new Promise((r) => game.events.once(Phaser.Core.Events.BOOT, r));
  const { gl } = game.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
  if (!gl || !(await sameColours(gl).catch(() => false))) return;

  wrappers._processTexture = function () {
    const img = this.pixels;
    const bitmap = img && typeof img === 'object' ? unpacked.get(img) : undefined;
    if (!bitmap) return upload.call(this);
    unpacked.delete(img as object);
    this.pixels = bitmap;
    try {
      upload.call(this);
    } finally {
      this.pixels = img;
      bitmap.close();
    }
  };

  const plain = files.onProcess;
  files.onProcess = function () {
    const blob: unknown = this.xhrLoader?.response;
    if (!(blob instanceof Blob)) return plain.call(this);
    this.state = Phaser.Loader.FILE_PROCESSING;
    void slot()
      .then(() => Promise.all([element(blob), createImageBitmap(blob, OPTIONS)]))
      .then(
        ([img, bitmap]) =>
          inTurn(() => {
            freeSlot();
            unpacked.set(img, bitmap);
            this.data = img;
            this.onProcessComplete();
          }),
        () => {
          freeSlot();
          plain.call(this);
        },
      );
  };
}

let decoding = 0;
const queued: (() => void)[] = [];

/** Chờ tới lượt giải nén. */
function slot(): Promise<void> {
  if (decoding < DECODING) {
    decoding++;
    return Promise.resolve();
  }
  return new Promise((go) => queued.push(go));
}

/** Nhường chỗ cho tấm kế tiếp. */
function freeSlot(): void {
  const next = queued.shift();
  if (next) next();
  else decoding--;
}

/** Thẻ <img> đã có dữ liệu nhưng chưa giải nén: chỉ giữ tệp gốc trong bộ nhớ. */
function element(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((done, fail) => {
    const img = new Image();
    const url = URL.createObjectURL(blob);
    img.onload = () => {
      URL.revokeObjectURL(url);
      done(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      fail(new Error('Ảnh hỏng'));
    };
    img.src = url;
  });
}

const line: (() => void)[] = [];

/** Xếp hàng đưa tranh lên card. Mỗi khung hình chỉ làm trong `UPLOAD_MS` rồi nhường cho trò chơi. */
function inTurn(work: () => void): void {
  if (line.push(work) === 1) nextFrame(run);
}

function run(): void {
  const start = performance.now();
  do {
    try {
      line[0]();
    } catch (err) {
      console.error(err);
    }
    line.shift();
  } while (line.length && performance.now() - start < UPLOAD_MS);
  if (line.length) nextFrame(run);
}

/** Khung hình kế tiếp. Thẻ đang ẩn thì trình duyệt không vẽ, nên có thêm hẹn giờ để việc tải vẫn chạy. */
function nextFrame(fn: () => void): void {
  let called = false;
  const once = () => {
    if (called) return;
    called = true;
    fn();
  };
  requestAnimationFrame(once);
  window.setTimeout(once, 60);
}

/** Tấm thử 1×2: điểm trên đỏ trong một nửa, điểm dưới xanh lam đặc. */
const SAMPLE = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAACCAYAAACZgbYnAAAAEklEQVR42mP4z8DQwMDA8P8/AA7+A36pTBSbAAAAAElFTkSuQmCC';

/** Đưa thử một tấm nhỏ lên card rồi đọc lại: màu nhân sẵn độ trong và thứ tự dòng phải giống như khi dùng thẻ <img>. */
async function sameColours(gl: WebGLRenderingContext): Promise<boolean> {
  const bytes = Uint8Array.from(atob(SAMPLE), (c) => c.charCodeAt(0));
  const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }), OPTIONS);
  const oldTexture = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null;
  const oldFrame = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
  const texture = gl.createTexture(), target = gl.createFramebuffer();
  const px = new Uint8Array(8);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  gl.readPixels(0, 0, 1, 2, gl.RGBA, gl.UNSIGNED_BYTE, px);
  gl.bindFramebuffer(gl.FRAMEBUFFER, oldFrame);
  gl.bindTexture(gl.TEXTURE_2D, oldTexture);
  gl.deleteFramebuffer(target);
  gl.deleteTexture(texture);
  bitmap.close();
  return [128, 0, 0, 128, 0, 0, 255, 255].every((v, i) => Math.abs(px[i] - v) <= 2);
}
