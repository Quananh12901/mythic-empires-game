/**
 * Các chế độ trong bảng Viễn chinh. `assault` là Đánh làng, `hold` là Giữ làng: hai chế độ này và `pvp` đánh trên sân làng.
 * `sandbox` là Thử trận: tự xếp cả hai phe rồi cho đánh nhau, không có thưởng.
 * `quests` không có thẻ riêng: sảnh hiện sẵn ba nhiệm vụ ở hàng trên cùng.
 */
export type CampaignMode = 'stages' | 'tower' | 'assault' | 'hunt' | 'hold' | 'tide' | 'map' | 'duel' | 'pvp' | 'wits' | 'sandbox' | 'quests';

/** Bảng mở ra khi rời trận về làng: chế độ vừa đánh, Đại sảnh tướng để nâng cấp, hoặc Học tập để ôn bài. */
export type AfterBattle = CampaignMode | 'heroes' | 'learning';
