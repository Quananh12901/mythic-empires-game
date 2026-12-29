/**
 * Các chế độ trong bảng Viễn chinh. `assault` là Đánh làng, `hold` là Giữ làng: hai chế độ này và `pvp` đánh trên sân làng.
 * `quests` không có thẻ riêng: sảnh hiện sẵn ba nhiệm vụ ở hàng trên cùng.
 */
export type CampaignMode = 'stages' | 'tower' | 'assault' | 'hunt' | 'hold' | 'tide' | 'map' | 'duel' | 'pvp' | 'wits' | 'quests' | OldMode;

/** Lối chơi cũ: Thủ thành và Công thành trên sân ba ngả. Vẫn chơi được, nằm gọn trong ô "Lối chơi cũ" ở sảnh. */
export type OldMode = 'defense' | 'siege';

/** Bảng mở ra khi rời trận về làng: chế độ vừa đánh, Đại sảnh tướng để nâng cấp, hoặc Học tập để ôn bài. */
export type AfterBattle = CampaignMode | 'heroes' | 'learning';
