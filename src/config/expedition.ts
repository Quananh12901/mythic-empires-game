/** Các chế độ trong bảng Viễn chinh. `quests` không có thẻ riêng: sảnh hiện sẵn ba nhiệm vụ ở hàng trên cùng. */
export type CampaignMode = 'stages' | 'tower' | 'assault' | 'defense' | 'siege' | 'endless' | 'map' | 'duel' | 'pvp' | 'wits' | 'quests';

/** Bảng mở ra khi rời trận về làng: chế độ vừa đánh, Đại sảnh tướng để nâng cấp, hoặc Học tập để ôn bài. */
export type AfterBattle = CampaignMode | 'heroes' | 'learning';
