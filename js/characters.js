// ============================================================
// ANIME MULTIVERSE CLASH 3D — Canon Character Forms & Iconic Skill Sets
// 4-Hero Roster: Sung Jin-Woo • Gilgamesh • Kaido • Asta (Black Clover / ABA)
// ============================================================
window.AnimeArena = window.AnimeArena || {};

window.AnimeArena.CHARACTERS = {
  // ==========================================================
  // 1. SUNG JIN-WOO — 3 FORMS (Arc Kiến → Shadow Monarch → Shadow Monarch Mũ Giáp!)
  // ==========================================================
  jinwoo: {
    id: 'jinwoo',
    name: 'Sung Jin-Woo',
    title: 'Arc Kiến → Shadow Monarch → Chúa Tể Bóng Tối (Mũ Giáp)',
    series: 'Solo Leveling',
    seriesTag: 'SOLO LEVELING',
    themeColor: '#8b5cf6',
    accentColor: '#38bdf8',
    glowColor: '#a855f7',
    stats: {
      maxHp: 1150,
      maxEnergy: 100,
      speed: 15.0,
      jumpForce: 15.8,
      baseDamage: 42,
      defense: 0.12
    },
    description: 'Chúa Tể Bóng Tối Sung Jin-Woo với 3 hình thái tối thượng: Arc Kiến (Ant Killer) → Shadow Monarch → Shadow Monarch (Mũ Giáp)! Sở hữu Không Gian Trảm (M1 tầm xa +200%), Lãnh Địa Quân Vương và Đại Quân Bóng Tối (Beru, Igris, 18 Bóng Binh)!',
    onlineModelHints: {
      githubRepo: null,
      keywords: ['jinwoo', 'sung_jin_woo', 'solo_leveling'],
      sketchfabSearch: 'https://sketchfab.com/search?q=sung+jin+woo&type=models&features=downloadable'
    },
    forms: [
      {
        level: 0,
        id: 'ant_killer',
        name: 'Arc Kiến (Ant Killer)',
        badge: 'ARC KIẾN',
        powerMult: 1.0,
        speedMult: 1.0,
        auraColor: '#7c3aed',
        transformCost: 50,
        skills: [
          { slot: 1, key: '1', id: 'rulers_hand', name: "Ruler's Hand", shortName: "Ruler's Hand", desc: 'Niệm lực nhặt tảng đá bóng tối ném thẳng vào đối thủ.', cooldown: 4.0, energyCost: 12, damage: 105, range: 42, type: 'sj_rulers_hand', color: '#60a5fa', icon: 'orb' },
          { slot: 2, key: '2', id: 'void_step', name: 'Void Step', shortName: 'Void Step', desc: 'Lướt tốc độ ánh sáng chém ngang để lại vụ nổ năng lượng bóng tối.', cooldown: 5.8, energyCost: 18, damage: 155, range: 26, type: 'sj_void_step', color: '#7c3aed', icon: 'teleport' },
          { slot: 3, key: '3', id: 'summon_beru', name: 'Summon: Beru', shortName: 'Summon: Beru', desc: 'Triệu hồi Kiến Vương Beru chém liên hoàn 3 nhát (Guard Break cú cuối).', cooldown: 8.0, energyCost: 22, damage: 185, range: 32, type: 'sj_summon_beru', color: '#38bdf8', icon: 'clones' },
          { slot: 4, key: '4', id: 'dark_claw', name: 'Dark Claw', shortName: 'Dark Claw', desc: 'Vung song đao Baruka & Knight Killer như vuốt quái chém phá giáp và đập xuống đất.', cooldown: 6.0, energyCost: 18, damage: 160, range: 20, type: 'sj_dark_claw', color: '#a855f7', icon: 'slash' },
          { slot: 5, key: 'M1', id: 'basic_attack', name: 'Không Gian Trảm', shortName: 'Trảm Tím', desc: 'Chém xé không gian tím thẫm liên hoàn 4 đòn (tầm đánh mở rộng +200%)!', cooldown: 0.34, energyCost: 0, damage: 58, range: 12.0, type: 'jinwoo_spatial_m1', color: '#7e22ce', icon: 'slash' },
          { slot: 6, key: '5', id: 'arise_ant', name: 'TRỖI DẬY! (Beru & Igris)', shortName: 'ARISE!', desc: 'Gọi Song Tướng Beru + Igris cùng Kỵ Sĩ Bóng Tối càn quét đấu trường.', cooldown: 14.0, energyCost: 40, damage: 250, range: 44, type: 'ultimate_arise', color: '#8b5cf6', icon: 'ultimate' }
        ]
      },
      {
        level: 1,
        id: 'shadow_monarch',
        name: 'Shadow Monarch',
        badge: 'MONARCH',
        powerMult: 1.25,
        speedMult: 1.18,
        auraColor: '#a855f7',
        transformCost: 50,
        skills: [
          { slot: 1, key: '1', id: 'rulers_authority', name: "Ruler's Authority", shortName: "Ruler's Auth", desc: 'Điều khiển 4 dao găm bóng tối bắn phá giáp theo hướng ngắm (tăng DMG trong Lãnh Địa).', cooldown: 6.0, energyCost: 18, damage: 220, count: 4, range: 46, type: 'sj_rulers_authority', color: '#38bdf8', icon: 'barrage' },
          { slot: 2, key: '2', id: 'monarch_domain', name: "Monarch's Domain", shortName: 'Lãnh Địa', desc: 'Mở Lãnh Địa Quân Vương 10s: +15% DMG, +15% DEF & tăng tốc toàn đội bóng!', cooldown: 9.5, energyCost: 20, damage: 135, range: 22, type: 'sj_monarch_domain', color: '#7c3aed', icon: 'domain' },
          { slot: 3, key: '3', id: 'summon_igris', name: 'Summon: Igris', shortName: 'Summon: Igris', desc: 'Triệu hồi Huyết Hồng Kỵ Sĩ Igris lao tới chém ngang đập bay đối thủ!', cooldown: 8.0, energyCost: 22, damage: 205, range: 32, type: 'sj_summon_igris', color: '#dc2626', icon: 'clones' },
          { slot: 4, key: '4', id: 'eternal_darkness_slash', name: 'Eternal Darkness Slash', shortName: 'Eternal Slash', desc: 'Dồn bóng tối vào song đao Kamish Wrath tung nhát chém hủy diệt phá giáp.', cooldown: 7.2, energyCost: 22, damage: 220, range: 26, type: 'sj_eternal_slash', color: '#e11d48', icon: 'slash' },
          { slot: 5, key: 'M1', id: 'basic_attack', name: 'Không Gian Trảm', shortName: 'Trảm Tím', desc: 'Song đao Kamish Wrath chém xé không gian tím thẫm liên hoàn 4 đòn (+200% tầm)!', cooldown: 0.34, energyCost: 0, damage: 68, range: 12.6, type: 'jinwoo_spatial_m1', color: '#7e22ce', icon: 'slash' },
          { slot: 6, key: '5', id: 'army_of_shadows', name: 'ARMY OF SHADOWS! (Đại Quân Bóng Tối)', shortName: 'ARMY (8)', desc: 'Triệu hồi 8 Bóng Binh tinh nhuệ (Knight / Mage / Healer) bao vây chiến trường!', cooldown: 14.0, energyCost: 42, damage: 95, count: 8, range: 48, type: 'sj_army_of_shadows', color: '#a855f7', icon: 'ultimate' }
        ]
      },
      {
        level: 2,
        id: 'shadow_monarch_helmet',
        name: 'Shadow Monarch — Mũ Giáp',
        badge: 'CHÚA TỂ',
        powerMult: 1.50,
        speedMult: 1.32,
        auraColor: '#c084fc',
        skills: [
          { slot: 1, key: '1', id: 'temporal_rift', name: 'Temporal Rift', shortName: 'Temporal Rift', desc: 'Tạo khe nứt thời không dịch chuyển tới Bóng Binh hoặc áp sát đối thủ chém chớp nhoáng.', cooldown: 6.0, energyCost: 14, damage: 110, range: 60, type: 'sj_temporal_rift', color: '#38bdf8', icon: 'teleport' },
          { slot: 2, key: '2', id: 'arise_18', name: 'ARISE! (18 Shadow Soldiers)', shortName: 'ARISE (18)', desc: 'Hô "ARISE!" triệu hồi 18 Bóng Binh (Knights, Mages, Healers) tràn ngập chiến trường!', cooldown: 15.5, energyCost: 34, damage: 80, count: 18, range: 52, type: 'sj_arise', color: '#a855f7', icon: 'clones' },
          { slot: 3, key: '3', id: 'monarchs_wrath', name: "Monarch's Wrath", shortName: 'Wrath', desc: 'Phóng làn sóng năng lượng hắc ám hủy diệt phá giáp toàn đường thẳng.', cooldown: 5.8, energyCost: 20, damage: 190, range: 46, type: 'sj_monarch_wrath', color: '#9333ea', icon: 'beam' },
          { slot: 4, key: '4', id: 'endless_eclipse', name: 'Endless Eclipse', shortName: 'Eclipse', desc: 'Tạo hố đen xoáy năng lượng hút chặt đối thủ rồi phát nổ dữ dội!', cooldown: 10.0, energyCost: 28, damage: 260, range: 40, type: 'sj_endless_eclipse', color: '#c084fc', icon: 'gravity' },
          { slot: 5, key: 'M1', id: 'basic_attack', name: 'Không Gian Trảm', shortName: 'Trảm Tím', desc: 'Lưỡi đao Chúa Tể chém xé toạc không gian tím thẫm liên hoàn 4 đòn (+200% tầm)!', cooldown: 0.34, energyCost: 0, damage: 82, range: 13.2, type: 'jinwoo_spatial_m1', color: '#7e22ce', icon: 'slash' },
          { slot: 6, key: '5', id: 'eclipse_cataclysm', name: 'ENDLESS ECLIPSE EX!', shortName: 'ECLIPSE EX', desc: 'Bão hố đen hắc ám hút toàn sân & phát nổ cực đại của Chúa Tể Bóng Tối!', cooldown: 14.0, energyCost: 44, damage: 340, range: 52, type: 'sj_endless_eclipse', color: '#c084fc', icon: 'ultimate' }
        ]
      }
    ]
  },

  // ==========================================================
  // 2. GILGAMESH — FATE / ANIME BATTLE ARENA (ABA)
  //    Base (Pinpoint Shot, Exterminate, Rapid Fire, ZASSHU Counter)
  //    -> [F] Awakening: "Pathetic Mongrels..." (37 Gates, Enuma Elish, Heaven's Throne, Enkidu)
  //    + Passive: HP <= 30% -> Bất Tử 10s & Tất Sát (-9999)!
  // ==========================================================
  gilgamesh: {
    id: 'gilgamesh',
    name: 'Gilgamesh',
    title: 'Vua Anh Hùng (ABA Awakening + HP≤30% Bất Tử 10s!)',
    series: 'Fate/Grand Order',
    seriesTag: 'FATE / ABA',
    themeColor: '#eab308',
    accentColor: '#ef4444',
    glowColor: '#fde047',
    passive: 'gilgamesh_immortal_oneshot',
    stats: {
      maxHp: 1200,
      maxEnergy: 100,
      speed: 13.5,
      jumpForce: 15.0,
      baseDamage: 42,
      defense: 0.14
    },
    description: 'Giáp vàng Babylon chuẩn ABA. Base: Pinpoint Shot, Exterminate, Rapid Fire, ZASSHU! Nhấn [F] (50 EN) thức tỉnh "Pathetic Mongrels..." (37 Gates, Enuma Elish bay trời, Heaven\'s Throne Vimana, Enkidu). HP ≤ 30%: BẤT TỬ 10s & TẤT SÁT!',
    onlineModelHints: {
      githubRepo: null,
      keywords: ['gilgamesh', 'fate'],
      sketchfabSearch: 'https://sketchfab.com/search?q=gilgamesh+fate+glb&type=models&features=downloadable'
    },
    forms: [
      {
        level: 0,
        id: 'base',
        name: 'Gilgamesh (Vua Anh Hùng)',
        badge: 'KING OF HEROES',
        powerMult: 1.0,
        speedMult: 1.0,
        auraColor: '#facc15',
        skills: [
          { slot: 1, key: '1', id: 'pinpoint_shot', name: 'Pinpoint Shot (16 Cổng Babylon)', shortName: 'Pinpoint 16', desc: 'Mở 16 Cổng Gate of Babylon sau lưng bắn mưa kiếm vàng chuẩn xác!', cooldown: 5.2, energyCost: 18, damage: 16, count: 16, range: 48, type: 'aba_gates_barrage', color: '#facc15', icon: 'barrage' },
          { slot: 2, key: '2', id: 'exterminate', name: 'Exterminate (Vòm Pháo Nổ)', shortName: 'Exterminate', desc: 'Mở vòng vòm cổng Babylon phía trước oanh tạc hàng loạt vụ nổ phá giáp!', cooldown: 6.5, energyCost: 22, damage: 155, range: 30, type: 'aba_exterminate', color: '#f97316', icon: 'domain' },
          { slot: 3, key: '3', id: 'rapid_fire', name: 'Rapid Fire (6 Cổng Xoay)', shortName: 'Rapid Fire', desc: 'Triệu hồi 6 cổng Babylon xoay liên tục quanh người xả kiếm không ngừng!', cooldown: 6.0, energyCost: 20, damage: 15, count: 12, range: 44, type: 'aba_rapid_fire', color: '#fde047', icon: 'slash' },
          { slot: 4, key: '4', id: 'zasshu', name: 'ZASSHU! (Phản Đòn Enkidu)', shortName: 'ZASSHU!', desc: 'Gọi địch là "Tạp Chủng!" — Phản đòn 2.5s: kẻ nào đánh trúng lập tức bị xích Enkidu trói & đâm xuyên!', cooldown: 7.5, energyCost: 18, damage: 165, range: 42, type: 'aba_zasshu_counter', color: '#fde047', icon: 'shield' },
          { slot: 5, key: 'M1', id: 'basic_attack', name: 'Xiềng Xích Babylon (M1)', shortName: 'Xích (M1)', desc: 'Mở cổng không gian bắn xích vàng đâm xuyên liên hoàn 4 đòn (tầm trung).', cooldown: 0.30, energyCost: 0, damage: 42, range: 12.5, type: 'aba_chain_m1', color: '#facc15', icon: 'sword' },
          { slot: 6, key: '5', id: 'royal_volley', name: 'Vương Khố Khai Mở', shortName: 'Vương Khố', desc: 'Giải phóng 20 Bảo Khí đồng loạt cùng sóng chấn động hoàng kim.', cooldown: 12.5, energyCost: 38, damage: 18, count: 20, range: 50, type: 'aba_gates_barrage', color: '#facc15', icon: 'ultimate' }
        ]
      },
      {
        level: 1,
        id: 'kings_throne',
        name: 'Pathetic Mongrels... (King\'s Throne)',
        badge: 'KING\'S THRONE (+25%)',
        powerMult: 1.25,
        speedMult: 1.15,
        auraColor: '#ef4444',
        skills: [
          { slot: 1, key: '1', id: 'gates_37', name: 'Gates of Babylon (37 Cổng!)', shortName: '37 Gates!', desc: 'Mở đồng loạt 37 Cổng Babylon rợp trời xả bão Bảo Khí đa dạng truy đuổi!', cooldown: 5.8, energyCost: 22, damage: 13, count: 37, range: 54, type: 'aba_gates_barrage', color: '#fde047', icon: 'barrage' },
          { slot: 2, key: '2', id: 'enuma_elish_aba', name: 'ENUMA ELISH! (Khai Thiên Lập Địa)', shortName: 'Enuma Elish', desc: 'Bay lên trời xoay 3 tầng kiếm Ea tụ cầu đỏ rồi bắn tia xé rách không gian!', cooldown: 9.5, energyCost: 34, damage: 320, range: 64, type: 'aba_enuma_elish_air', color: '#ef4444', icon: 'beam' },
          { slot: 3, key: '3', id: 'heavens_throne', name: 'Heaven\'s Throne (Vimana Oanh Tạc)', shortName: 'Vimana Bay', desc: 'Cưỡi ngai vàng Vimana bay lướt trên không thả mưa kiếm Babylon xuống mặt đất!', cooldown: 7.5, energyCost: 24, damage: 210, range: 56, type: 'aba_heavens_throne', color: '#facc15', icon: 'teleport' },
          { slot: 4, key: '4', id: 'enkidu_aba', name: 'Enkidu: Chains of Heaven', shortName: 'Xiềng Enkidu', desc: 'Trói chặt mục tiêu bất chấp đỡ đòn bằng xích thần vàng và đâm xuyên 8 ngọn giáo!', cooldown: 6.8, energyCost: 20, damage: 175, range: 44, type: 'aba_enkidu_pierce', color: '#fde047', icon: 'gravity' },
          { slot: 5, key: 'M1', id: 'basic_attack', name: 'Thiên Xích Enkidu (M1)', shortName: 'Xích (M1)', desc: 'Mở cổng không gian phóng xích Enkidu vàng-đỏ siêu tốc liên hoàn 4 đòn!', cooldown: 0.27, energyCost: 0, damage: 46, range: 14.0, type: 'aba_chain_m1', color: '#ef4444', icon: 'sword' },
          { slot: 6, key: '5', id: 'enuma_full_aba', name: 'CHUNG CỰC ENUMA ELISH — CHỐNG THẾ GIỚI!', shortName: 'Ea Tối Thượng', desc: 'Toàn lực Anti-World Enuma Elish thiêu rụi toàn bộ đấu trường!', cooldown: 14.5, energyCost: 44, damage: 380, range: 68, type: 'aba_enuma_elish_air', color: '#ef4444', icon: 'ultimate' }
        ]
      }
    ]
  },

  // ==========================================================
  // 3. KAIDO — KING OF THE BEASTS (ONE PIECE / ABA — 3 FORMS!)
  //    Form 0: Tứ Hoàng Bách Thú (+50% scale)
  //    Form 1: Thú Nhân Thanh Long Hybrid (xanh vảy rồng, +50% to hơn Form 1)
  //    Form 2: Thanh Long Khổng Lồ (Boro Breath, Dragon Twister, Kaen Daiko!)
  // ==========================================================
  kaido: {
    id: 'kaido',
    name: 'Kaido',
    title: 'Sinh Vật Mạnh Nhất Thế Giới — Tứ Hoàng Bách Thú',
    series: 'One Piece',
    seriesTag: 'ONE PIECE / ABA',
    themeColor: '#0284c7',
    accentColor: '#7c3aed',
    glowColor: '#38bdf8',
    stats: {
      maxHp: 1380,
      maxEnergy: 100,
      speed: 13.6,
      jumpForce: 15.2,
      baseDamage: 48,
      defense: 0.18
    },
    description: 'Tứ Hoàng Bách Thú Kaido — Sinh Vật Mạnh Nhất Thế Giới với 3 hình thái: Tứ Hoàng (+50% kích thước) → Thú Nhân Thanh Long Hybrid (xanh vảy rồng, +50% to hơn Form 1) → Thanh Long Khổng Lồ (Boro Breath, Dragon Twister, Hỏa Long Đại Cự)!',
    onlineModelHints: {
      githubRepo: null,
      keywords: ['kaido', 'azure_dragon'],
      sketchfabSearch: 'https://sketchfab.com/search?q=kaido&type=models&features=downloadable'
    },
    forms: [
      {
        level: 0,
        id: 'base_yonko',
        name: 'Tứ Hoàng Bách Thú',
        badge: 'YONKO',
        powerMult: 1.0,
        speedMult: 1.0,
        auraColor: '#7c3aed',
        transformCost: 50,
        skills: [
          { slot: 1, key: '1', id: 'thunder_bagua', name: 'Thunder Bagua', shortName: 'Lôi Minh', desc: 'Lao tốc độ sấm sét vung chùy Hassaikai bọc Haki Bá Vương tím-đen đập bay đối thủ!', cooldown: 5.5, energyCost: 16, damage: 165, range: 28, type: 'kaido_thunder_bagua', color: '#9333ea', icon: 'teleport' },
          { slot: 2, key: '2', id: 'demolition_gust', name: 'Demolition Gust', shortName: 'Hoại Phong', desc: 'Vung chùy tạo những lưỡi gió sắc lẹm màu lục-ngọc cắt xé mặt đất từ xa!', cooldown: 4.8, energyCost: 14, damage: 135, range: 44, type: 'kaido_demolition_gust', color: '#10b981', icon: 'wind' },
          { slot: 3, key: '3', id: 'bellowing_thunder', name: 'Bellowing Thunder', shortName: 'Lôi Gầm', desc: 'Đập chùy Hassaikai bùng nổ sét đỏ-tím làm nứt vỡ địa chấn xung quanh!', cooldown: 6.0, energyCost: 18, damage: 170, range: 20, type: 'kaido_bellowing_thunder', color: '#dc2626', icon: 'fist' },
          { slot: 4, key: '4', id: 'conqueror_slam', name: "Conqueror's Haki", shortName: 'Bá Vương', desc: 'Giải phóng áp lực Haki Bá Vương đỏ-đen kèm cột sét giáng vỡ chiến trường!', cooldown: 7.5, energyCost: 20, damage: 155, range: 22, type: 'kaido_conqueror_slam', color: '#e11d48', icon: 'domain' },
          { slot: 5, key: 'M1', id: 'basic_attack', name: 'Hassaikai Smash', shortName: 'Chùy Đinh', desc: 'Chuỗi 4 đòn vung đại chùy Hassaikai bọc Haki Bá Vương uy lực khổng lồ!', cooldown: 0.38, energyCost: 0, damage: 64, range: 9.2, type: 'kaido_kanabo_m1', color: '#a855f7', icon: 'fist' },
          { slot: 6, key: '5', id: 'ragnarok', name: 'KOSANZE RAGNARAKU!', shortName: 'RAGNAROK', desc: 'Nhảy vọt lên không rồi giáng đại chùy Haki Bá Vương đỏ-tím phá hủy cả mặt đất!', cooldown: 13.5, energyCost: 40, damage: 295, range: 32, type: 'kaido_ragnarok', color: '#dc2626', icon: 'ultimate' }
        ]
      },
      {
        level: 1,
        id: 'hybrid_azure',
        name: 'Thú Nhân Thanh Long (Hybrid)',
        badge: 'HYBRID',
        powerMult: 1.32,
        speedMult: 1.18,
        auraColor: '#0ea5e9',
        transformCost: 50,
        skills: [
          { slot: 1, key: '1', id: 'death_destroyer', name: 'Death Destroyer Bagua', shortName: 'Diệt Thế', desc: 'Siêu tốc độ dạng Hybrid tung cú Lôi Minh Bát Quái Diệt Thế bọc sét đỏ-đen hủy diệt!', cooldown: 5.5, energyCost: 18, damage: 215, range: 34, type: 'kaido_death_destroyer', color: '#dc2626', icon: 'teleport' },
          { slot: 2, key: '2', id: 'hybrid_boro_breath', name: 'Hybrid Boro Breath', shortName: 'Nhiệt Tức', desc: 'Khạc luồng Nhiệt Tức Hỏa Long rực cháy thiêu rụi mọi thứ trên đường thẳng!', cooldown: 6.2, energyCost: 20, damage: 195, range: 46, type: 'kaido_hybrid_boro_breath', color: '#f97316', icon: 'beam' },
          { slot: 3, key: '3', id: 'roaring_ragnarok', name: 'Roaring Ragnarok', shortName: 'Cuồng Lôi', desc: 'Xoáy chùy Hassaikai cùng sét tím-đỏ giáng đòn Cuồng Lôi phá giáp toàn diện!', cooldown: 7.0, energyCost: 22, damage: 235, range: 28, type: 'kaido_roaring_ragnarok', color: '#7c3aed', icon: 'fist' },
          { slot: 4, key: '4', id: 'dragon_twister_demolition', name: 'Dragon Twister', shortName: 'Long Quyển', desc: 'Xoáy thân tạo cơn lốc Thanh Long xanh-trắng cuốn tung đối thủ kèm lưỡi gió sắc!', cooldown: 8.0, energyCost: 22, damage: 205, range: 26, type: 'kaido_dragon_twister_demolition', color: '#0ea5e9', icon: 'wind' },
          { slot: 5, key: 'M1', id: 'basic_attack', name: 'Hybrid Hassaikai', shortName: 'Chùy Bá Vương', desc: 'Chuỗi 4 đòn Hassaikai dạng Hybrid tầm đánh xa & bùng sét Haki Bá Vương!', cooldown: 0.36, energyCost: 0, damage: 78, range: 11.2, type: 'kaido_kanabo_m1', color: '#0ea5e9', icon: 'fist' },
          { slot: 6, key: '5', id: 'conqueror_sky_split', name: 'SKY-SPLITTING BAGUA!', shortName: 'XÉ TRỜI', desc: 'Đòn Haki Bá Vương tối thượng chẻ đôi bầu trời với cột sét đỏ-đen khổng lồ!', cooldown: 14.0, energyCost: 42, damage: 345, range: 40, type: 'kaido_conqueror_sky_split', color: '#ef4444', icon: 'ultimate' }
        ]
      },
      {
        level: 2,
        id: 'azure_dragon',
        name: 'Thanh Long Khổng Lồ',
        badge: 'THANH LONG',
        powerMult: 1.65,
        speedMult: 1.24,
        auraColor: '#38bdf8',
        skills: [
          { slot: 1, key: '1', id: 'dragon_boro_breath', name: 'BORO BREATH!', shortName: 'Long Tức', desc: 'Thanh Long tụ hỏa cầu rồi phun đại pháo nhiệt tức Boro Breath thiêu cháy cả đấu trường!', cooldown: 5.8, energyCost: 20, damage: 245, range: 58, type: 'kaido_dragon_boro_breath', color: '#f97316', icon: 'beam' },
          { slot: 2, key: '2', id: 'dragon_twister', name: 'DRAGON TWISTER!', shortName: 'Tam Long Quyển', desc: 'Triệu hồi 3 cơn đại lốc xoáy Thanh Long quét ngang bầu trời hất tung mọi đối thủ!', cooldown: 7.5, energyCost: 24, damage: 240, range: 38, type: 'kaido_dragon_twister', color: '#38bdf8', icon: 'wind' },
          { slot: 3, key: '3', id: 'kaifu_barrage', name: 'KAIFU — Wind Scythes', shortName: 'Bão Liềm', desc: 'Phóng loạt lưỡi liềm gió Kaifu xanh ngọc cắt xé không khí với tốc độ siêu thanh!', cooldown: 5.2, energyCost: 18, damage: 215, range: 54, type: 'kaido_kaifu_barrage', color: '#10b981', icon: 'slash' },
          { slot: 4, key: '4', id: 'flame_clouds_crash', name: 'Dragon Meteor Coil', shortName: 'Thiên Long', desc: 'Cưỡi Diễm Vân lao xuống như thiên thạch Thanh Long tạo vụ nổ chấn động cực đại!', cooldown: 7.0, energyCost: 22, damage: 260, range: 38, type: 'kaido_flame_clouds_crash', color: '#fb923c', icon: 'dragon' },
          { slot: 5, key: 'M1', id: 'basic_attack', name: 'Long Trảo & Cuồng Vĩ', shortName: 'Long Trảo', desc: 'Cào vuốt Thanh Long & quất đuôi rồng khổng lồ càn quét tầm xa 4 đòn liên hoàn!', cooldown: 0.42, energyCost: 0, damage: 92, range: 14.5, type: 'kaido_dragon_bite_m1', color: '#38bdf8', icon: 'dragon' },
          { slot: 6, key: '5', id: 'flame_bagua', name: 'KAEN DAIKO — FLAME DRAGON!!', shortName: 'HỎA LONG', desc: 'Hóa Hỏa Long Đại Cự khổng lồ bao phủ biển lửa dung nham thiêu rụi toàn bộ chiến trường!', cooldown: 15.0, energyCost: 45, damage: 410, range: 56, type: 'kaido_flame_bagua', color: '#ea580c', icon: 'ultimate' }
        ]
      }
    ]
  },

  // ==========================================================
  // 4. ASTA — BLACK CLOVER / ANIME BATTLE ARENA (ABA — 2 FORMS!)
  //    Form 0: Base Asta (Demon-Slayer Greatsword + Anti-Magic Energy Drain!)
  //    Form 1: Black Asta — Devil Berserk (Devil Wing, Horns, Black Meteorite, Black Divider, Infinite Slash Equinox!)
  // ==========================================================
  asta: {
    id: 'asta',
    name: 'Asta',
    title: 'Kỵ Sĩ Hắc Bộc Ngưu — Phản Ma Pháp (Anti-Magic)',
    series: 'Black Clover',
    seriesTag: 'BLACK CLOVER / ABA',
    themeColor: '#dc2626',
    accentColor: '#111827',
    glowColor: '#ef4444',
    stats: {
      maxHp: 1180,
      maxEnergy: 100,
      speed: 15.6,
      jumpForce: 16.4,
      baseDamage: 44,
      defense: 0.13
    },
    description: 'Asta của Hắc Bộc Ngưu với Nội Tại Phản Ma Pháp (đánh trúng trừ thẳng Năng Lượng đối thủ!) và 2 hình thái chuẩn ABA: Base Asta (Đại Kiếm Demon-Slayer) → Black Asta / Berserk (Cánh Quỷ, Sừng Quỷ, Black Meteorite, Black Divider, Infinite Slash Equinox)!',
    onlineModelHints: {
      githubRepo: null,
      keywords: ['asta', 'black_clover', 'black_asta'],
      sketchfabSearch: 'https://sketchfab.com/search?q=asta+black+clover&type=models&features=downloadable'
    },
    forms: [
      {
        level: 0,
        id: 'base_asta',
        name: 'Asta — Hắc Bộc Ngưu',
        badge: 'ANTI-MAGIC',
        powerMult: 1.0,
        speedMult: 1.0,
        auraColor: '#dc2626',
        transformCost: 50,
        skills: [
          { slot: 1, key: '1', id: 'bull_thrust', name: 'Bull Thrust', shortName: 'Hắc Ngưu Xung', desc: 'Lao xuyên tốc độ cao bằng đại kiếm Demon-Slayer phá giáp và hất tung địch (-8 EN địch).', cooldown: 4.8, energyCost: 14, damage: 145, range: 26, type: 'asta_bull_thrust', color: '#ef4444', icon: 'teleport' },
          { slot: 2, key: '2', id: 'black_slash', name: 'Black Slash', shortName: 'Hắc Trảm', desc: 'Vung kiếm Demon-Dweller phóng 3 lưỡi trảm Phản Ma Pháp đỏ-đen xuyên không (-6 EN địch).', cooldown: 4.5, energyCost: 14, damage: 135, count: 3, range: 46, type: 'asta_black_slash', color: '#dc2626', icon: 'slash' },
          { slot: 3, key: '3', id: 'causality_counter', name: 'Anti-Magic Counter', shortName: 'Phản Ma Pháp', desc: 'Thế thủ Phản Ma Pháp 1.4s: chặn đòn, hóa giải chiêu và nổ xung kích đỏ-đen đẩy lùi (-12 EN địch).', cooldown: 7.0, energyCost: 16, damage: 155, range: 16, type: 'asta_counter', color: '#991b1b', icon: 'shield' },
          { slot: 4, key: '4', id: 'black_hurricane', name: 'Black Hurricane', shortName: 'Hắc Toàn Phong', desc: 'Xoay cuồng phong Phản Ma Pháp hút đối thủ vào tâm bão và chém liên hoàn (-10 EN địch).', cooldown: 7.2, energyCost: 20, damage: 185, range: 22, type: 'asta_black_hurricane', color: '#b91c1c', icon: 'wind' },
          { slot: 5, key: 'M1', id: 'basic_attack', name: 'Demon-Slayer Slash', shortName: 'Đại Kiếm', desc: 'Chém liên hoàn 4 đòn bằng đại kiếm Demon-Slayer phủ Phản Ma Pháp (-3 EN địch/đòn)!', cooldown: 0.34, energyCost: 0, damage: 58, range: 8.6, type: 'asta_sword_m1', color: '#dc2626', icon: 'sword' },
          { slot: 6, key: '5', id: 'fate_release', name: 'DEMON-DESTROYER: FATE RELEASE!', shortName: 'ĐOẠN MỆNH', desc: 'Cắm kiếm Demon-Destroyer xuống đất kích nổ Lãnh Địa Phản Ma Pháp hút cạn 25 EN đối thủ!', cooldown: 13.5, energyCost: 40, damage: 275, range: 30, type: 'asta_fate_release', color: '#dc2626', icon: 'ultimate' }
        ]
      },
      {
        level: 1,
        id: 'black_asta',
        name: 'Black Asta — Devil Berserk',
        badge: 'BLACK ASTA',
        powerMult: 1.42,
        speedMult: 1.28,
        auraColor: '#ef4444',
        skills: [
          { slot: 1, key: '1', id: 'black_meteorite', name: 'Black Meteorite', shortName: 'Hắc Thiên Thạch', desc: 'Bung cánh quỷ lao như thiên thạch Phản Ma Pháp truy đuổi và chém nổ tung đối thủ (-12 EN địch)!', cooldown: 5.0, energyCost: 16, damage: 205, range: 38, type: 'asta_black_meteorite', color: '#dc2626', icon: 'teleport' },
          { slot: 2, key: '2', id: 'black_slash_barrage', name: 'Black Slash Barrage', shortName: 'Liên Hắc Trảm', desc: 'Phóng liên hoàn 5 lưỡi trảm Phản Ma Pháp khổng lồ truy đuổi cắt nát đối thủ!', cooldown: 5.2, energyCost: 18, damage: 195, count: 5, range: 52, type: 'asta_black_slash', color: '#ef4444', icon: 'slash' },
          { slot: 3, key: '3', id: 'black_hurricane_ex', name: 'BLACK HURRICANE EX!', shortName: 'Bão Phản Ma', desc: 'Cơn lốc Phản Ma Pháp khổng lồ kèm sét đỏ-đen hút chặt đối thủ và chém xé liên hoàn!', cooldown: 7.5, energyCost: 22, damage: 235, range: 28, type: 'asta_black_hurricane', color: '#dc2626', icon: 'wind' },
          { slot: 4, key: '4', id: 'black_divider', name: 'BLACK DIVIDER!', shortName: 'Hắc Phân Kích', desc: 'Phóng đại đại kiếm Demon-Slayer khổng lồ bổ dọc xẻ toạc mặt đất phá giáp tuyệt đối!', cooldown: 7.8, energyCost: 24, damage: 265, range: 34, type: 'asta_black_divider', color: '#b91c1c', icon: 'sword' },
          { slot: 5, key: 'M1', id: 'basic_attack', name: 'Black Anti-Magic Slash', shortName: 'Hắc Kiếm', desc: 'Vung đại kiếm Black Asta phóng sóng chém đỏ-đen tầm xa (+40% tầm, -5 EN địch/đòn)!', cooldown: 0.32, energyCost: 0, damage: 76, range: 11.4, type: 'asta_sword_m1', color: '#ef4444', icon: 'sword' },
          { slot: 6, key: '5', id: 'infinite_slash_equinox', name: 'INFINITE SLASH EQUINOX!!', shortName: 'VÔ CỰC TRẢM', desc: 'Nhát chém Phản Ma Pháp tối thượng của Ác Quỷ xé toạc không gian toàn đấu trường!', cooldown: 14.5, energyCost: 44, damage: 375, range: 56, type: 'asta_infinite_slash', color: '#ef4444', icon: 'ultimate' }
        ]
      }
    ]
  },

  // ==========================================================
  // 5. LEVI ACKERMAN — ATTACK ON TITAN (2 FORMS: Đội Trưởng Trinh Sát -> Huyết Thống Ackerman!)
  // ==========================================================
  levi: {
    id: 'levi',
    name: 'Levi Ackerman',
    title: 'Nhân Loại Mạnh Nhất — Đội Trưởng Trinh Sát Đoàn',
    series: 'Attack on Titan',
    seriesTag: 'AOT / SCOUT',
    themeColor: '#3f6246',
    accentColor: '#38bdf8',
    glowColor: '#e2e8f0',
    stats: {
      maxHp: 1120,
      maxEnergy: 100,
      speed: 16.8,
      jumpForce: 17.6,
      baseDamage: 40,
      defense: 0.14
    },
    description: 'Chiến binh mạnh nhất nhân loại Levi Ackerman chuẩn tỉ lệ anime & gương mặt 1:1.Trang bị Áo Choàng Đôi Cánh Tự Do, Bộ Cơ Động ODM, Song Kiếm Thép Siêu Cứng cầm ngược & 2 hình thái: Đội Trưởng Trinh Sát → Huyết Thống Ackerman (tốc độ siêu thanh, Beyblade Xoáy Trảm & Mưa Lôi Thương)!',
    onlineModelHints: {
      githubRepo: null,
      keywords: ['levi', 'ackerman', 'aot', 'attack_on_titan'],
      sketchfabSearch: 'https://sketchfab.com/search?q=levi+ackerman&type=models&features=downloadable'
    },
    forms: [
      {
        level: 0,
        id: 'scout_captain',
        name: 'Levi — Đội Trưởng Trinh Sát',
        badge: 'CAPTAIN LEVI',
        powerMult: 1.0,
        speedMult: 1.0,
        auraColor: '#94a3b8',
        transformCost: 50,
        skills: [
          { slot: 1, key: '1', id: 'odm_grapple', name: 'ODM Grapple Strike', shortName: 'Móc Cáp ODM', desc: 'Bắn 2 dây móc thép ODM lao vút tới mục tiêu với luồng hơi trắng và chém chữ X chí mạng!', cooldown: 4.4, energyCost: 14, damage: 145, range: 36, type: 'levi_grapple', color: '#e2e8f0', icon: 'teleport' },
          { slot: 2, key: '2', id: 'beyblade_spin', name: 'Crimson Beyblade Spin', shortName: 'Xoáy Kiếm', desc: 'Xoay vòng tốc độ cao như lưỡi cưa bạc cắt xé liên hoàn 5 nhát quanh thân!', cooldown: 5.2, energyCost: 16, damage: 165, count: 5, range: 16, type: 'levi_beyblade', color: '#38bdf8', icon: 'wind' },
          { slot: 3, key: '3', id: 'nape_dash', name: 'Nape Execution Dash', shortName: 'Trảm Gáy', desc: 'Tốc biến ra sau lưng đối thủ tung song kiếm chém xéo phá giáp (Guard Break)!', cooldown: 6.2, energyCost: 18, damage: 175, range: 28, type: 'levi_nape_dash', color: '#f87171', icon: 'slash' },
          { slot: 4, key: '4', id: 'thunder_spear', name: 'Thunder Spear Volley', shortName: 'Lôi Thương', desc: 'Phóng 2 ngọn Lôi Thương (Thunder Spear) ghim thẳng vào mục tiêu phát nổ rực lửa!', cooldown: 7.0, energyCost: 22, damage: 195, count: 2, range: 46, type: 'levi_thunder_spear', color: '#f97316', icon: 'beam' },
          { slot: 5, key: 'M1', id: 'basic_attack', name: 'Song Kiếm ODM (M1)', shortName: 'Song Kiếm', desc: 'Chém liên hoàn 4 đòn tốc độ cao bằng song kiếm thép siêu cứng cầm ngược!', cooldown: 0.26, energyCost: 0, damage: 46, range: 8.4, type: 'levi_blade_m1', color: '#e2e8f0', icon: 'dagger' },
          { slot: 6, key: '5', id: 'humanity_strongest', name: 'CHIẾN THẦN TRINH SÁT!', shortName: 'ĐỘC TÔN', desc: 'Bắn dây móc bao vây toàn diện, lướt chém 8 góc liên tiếp rồi giáng đòn kết liễu rực sáng!', cooldown: 13.5, energyCost: 40, damage: 285, range: 40, type: 'levi_humanity_strongest', color: '#38bdf8', icon: 'ultimate' }
        ]
      },
      {
        level: 1,
        id: 'ackerman_awakened',
        name: 'Levi — Huyết Thống Ackerman',
        badge: 'ACKERMAN',
        powerMult: 1.35,
        speedMult: 1.25,
        auraColor: '#38bdf8',
        skills: [
          { slot: 1, key: '1', id: 'lightning_grapple', name: 'Lightning Grapple Blitz', shortName: 'Chớp Cáp ODM', desc: 'Tăng áp bình khí cực đại, bắn cáp lôi kích xuyên phá kèm nhát chém chữ X siêu thanh!', cooldown: 4.2, energyCost: 16, damage: 205, range: 46, type: 'levi_grapple', color: '#38bdf8', icon: 'teleport' },
          { slot: 2, key: '2', id: 'tempest_sawblade', name: 'Tempest Sawblade EX', shortName: 'Cuồng Xoáy EX', desc: 'Cơn lốc lưỡi cưa bạc-lam khổng lồ cuốn xoáy và chém xé liên hoàn 7 nhát phá giáp!', cooldown: 5.0, energyCost: 18, damage: 230, count: 7, range: 22, type: 'levi_beyblade', color: '#60a5fa', icon: 'wind' },
          { slot: 3, key: '3', id: 'ackerman_zero_step', name: 'Ackerman Zero-Step', shortName: 'Vô Ảnh Trảm', desc: 'Dịch chuyển tức thời ra sau gáy đối thủ tung song trảm thập tự cực đại!', cooldown: 5.6, energyCost: 20, damage: 245, range: 36, type: 'levi_nape_dash', color: '#ef4444', icon: 'slash' },
          { slot: 4, key: '4', id: 'apocalypse_spears', name: 'Apocalypse Thunder Spears', shortName: 'Bão Lôi Thương', desc: 'Oanh tạc liên hoàn 4 ngọn Lôi Thương bùng nổ dây chuyền toàn chiến trường!', cooldown: 6.8, energyCost: 24, damage: 265, count: 4, range: 52, type: 'levi_thunder_spear', color: '#fb923c', icon: 'beam' },
          { slot: 5, key: 'M1', id: 'basic_attack', name: 'Ackerman Reverse-Grip', shortName: 'Phong Kiếm', desc: 'Vung song kiếm siêu tốc phóng lưỡi gió bạc-xanh (+35% tầm đánh)!', cooldown: 0.23, energyCost: 0, damage: 60, range: 11.4, type: 'levi_blade_m1', color: '#38bdf8', icon: 'dagger' },
          { slot: 6, key: '5', id: 'kennys_nightmare', name: 'ACKERMAN — VÔ SONG TRẢM!', shortName: 'VÔ SONG TRẢM', desc: 'Bão ODM tối thượng với cột hơi trắng-lam, 10 đường cắt thập tự giữa không trung & cú bổ kết liễu!', cooldown: 14.0, energyCost: 44, damage: 380, range: 50, type: 'levi_ultimate_eclipse', color: '#38bdf8', icon: 'ultimate' }
        ]
      }
    ]
  }
};

window.AnimeArena.getFighterFormData = function (charId, formIndex = 0) {
  const cfg = window.AnimeArena.CHARACTERS[charId] || window.AnimeArena.CHARACTERS.jinwoo;
  if (cfg.forms && cfg.forms.length > 0) {
    const idx = Math.max(0, Math.min(cfg.forms.length - 1, formIndex || 0));
    return cfg.forms[idx];
  }
  return {
    level: 0,
    id: 'base',
    name: cfg.name,
    badge: cfg.seriesTag,
    powerMult: 1.0,
    speedMult: 1.0,
    auraColor: cfg.glowColor,
    skills: cfg.skills
  };
};

window.AnimeArena.ARENAS = {
  final_valley: {
    id: 'final_valley',
    name: 'Thung Lũng Tận Cùng',
    subtitle: 'Naruto — Tượng Hashirama & Madara',
    badge: 'NARUTO',
    radius: 56,
    floorY: 0,
    accent: '#38bdf8',
    desc: 'Chiến trường huyền thoại giữa thác nước khổng lồ và hai bức tượng đá vĩ đại của Hashirama Senju cùng Madara Uchiha.'
  },
  god_valley: {
    id: 'god_valley',
    name: 'God Valley',
    subtitle: 'One Piece — Đảo Song Đỉnh Rực Lửa',
    badge: 'ONE PIECE',
    radius: 58,
    floorY: 0,
    accent: '#f97316',
    desc: 'Hòn đảo huyền thoại bị chẻ đôi với hai đỉnh núi đá khổng lồ, bão sấm sét và tàn tro chiến trận giữa biển khơi.'
  },
  glass_sky: {
    id: 'glass_sky',
    name: 'Mặt Kính Trong Suốt',
    subtitle: 'Đấu Trường Pha Lê Trên Không Trung',
    badge: 'CRYSTAL SKY',
    radius: 52,
    floorY: 0,
    accent: '#67e8f9',
    desc: 'Sàn kính pha lê trong suốt lơ lửng giữa biển mây, cực quang và dải ngân hà sâu thẳm nhìn xuyên qua dưới chân.'
  }
};

window.AnimeArena.SKILL_ICONS_SVG = {
  beam: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="6" cy="12" r="3" fill="currentColor"/><path d="M9 12h13M14 7l8 5-8 5"/></svg>',
  teleport: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M13 2L4 14h7l-1 8 10-12h-7l0-8z" fill="currentColor" fill-opacity="0.25"/></svg>',
  barrage: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="7" cy="7" r="2.5" fill="currentColor"/><circle cx="16" cy="8" r="2.5" fill="currentColor"/><circle cx="12" cy="16" r="3" fill="currentColor"/><path d="M4 17l4-3M18 16l3-2"/></svg>',
  dragon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 18c2-6 6-10 14-12-2 5-1 8 2 10-6 0-10 2-16 2z" fill="currentColor" fill-opacity="0.25"/><circle cx="15" cy="9" r="1.2" fill="currentColor"/></svg>',
  fist: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 12V8a2 2 0 014 0v2m0-3a2 2 0 014 0v3m0-2a2 2 0 014 0v5a6 6 0 01-6 6h-2a6 6 0 01-6-6v-3a2 2 0 012-2z"/></svg>',
  dagger: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 20l6-6m0 0l9-10-4 1-6 6m1 3l3 3m-6-6l-3-3"/></svg>',
  sword: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 3l-8 10-4-4-2 2 4 4-5 5 2 1 5-5 4 4 2-2-4-4L21 5z" fill="currentColor" fill-opacity="0.2"/></svg>',
  slash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M4 19C9 16 15 10 20 4"/><path d="M7 20C12 16 16 12 20 9" opacity="0.6"/></svg>',
  gravity: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4" fill="currentColor" fill-opacity="0.3"/><circle cx="12" cy="12" r="9" stroke-dasharray="3 2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>',
  domain: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><polygon points="12,2 21,7 21,17 12,22 3,17 3,7"/><circle cx="12" cy="12" r="4"/></svg>',
  wind: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9h11a3 3 0 100-6 3 3 0 00-3 3"/><path d="M3 14h15a3 3 0 110 6 3 3 0 01-3-3"/><path d="M3 19h7"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l8 3v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6l8-3z" fill="currentColor" fill-opacity="0.2"/></svg>',
  orb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="7" fill="currentColor" fill-opacity="0.2"/><path d="M8 12a4 4 0 018 0M12 8a4 4 0 010 8"/></svg>',
  clones: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="6" r="2.5"/><path d="M8 19v-5a4 4 0 018 0v5"/><circle cx="5.5" cy="9" r="2" opacity="0.65"/><circle cx="18.5" cy="9" r="2" opacity="0.65"/></svg>',
  ultimate: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2l2.6 6.6L21 9.5l-5 4.4 1.5 6.6L12 17l-5.5 3.5L8 13.9 3 9.5l6.4-.9L12 2z" fill="currentColor" fill-opacity="0.3"/></svg>'
};
