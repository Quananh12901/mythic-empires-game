import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LESSON_REFS } from '../src/config/learning/lessonRefs';
import { recallDeck } from '../src/config/learning/recallDeck';
import additions from '../src/config/learning/sectionCards.json';
import { SUBJECT_IDS, SUBJECTS } from '../src/config/learning/subjects';
import { parseLesson } from '../src/systems/learning/lessonMarkdown';
import {
  cardGroups, practiceAnswer, practiceChoices, sanitizeCards, scheduleCard, sectionCards, toggleStar,
} from '../src/systems/learning/recall';
import { createDefaultSave, migrateV1, sanitizeV2 } from '../src/systems/SaveManager';

const day = 86_400_000;
const now = 1_800_000_000_000;

describe('học bằng thẻ và luyện từng mục', () => {
  it('mọi mục và mục nhỏ đều luyện được, các thẻ chỉ tới đúng vị trí đọc', () => {
    const seen = new Set<string>();
    let sections = 0, subs = 0, lessons = 0;
    for (const subject of SUBJECT_IDS) {
      const deck = recallDeck(subject);
      for (const ch of SUBJECTS[subject].lessons.curriculum.chapters) {
        for (const lesson of ch.lessons) {
          lessons++;
          const doc = parseLesson(readFileSync('src/content/learning/' + lesson.file, 'utf8'));
          let section = '';
          for (const b of doc.blocks) {
            if (b.t !== 'h2' && b.t !== 'h3') continue;
            const title = b.c.map(p => p.v).join('');
            if (b.t === 'h2') { section = title; sections++; }
            else subs++;
            const sub = b.t === 'h3' ? title : undefined;
            const list = sectionCards(deck, { lessonId: lesson.id, section, sub });
            expect(list.length, lesson.id + ' ' + title).toBeGreaterThan(0);
            for (const card of list) {
              expect(card.chapter).toBe(ch.id);
              if (card.sub === sub) seen.add(card.question.id);
            }
          }
        }
      }
    }
    const all = SUBJECT_IDS.flatMap(recallDeck);
    const expected = [...Object.values(LESSON_REFS).flatMap(s => Object.values(s).flat()), ...additions.map(q => q.id)];
    expect(seen.size).toBe(all.length);
    expect(all.map(c => c.question.id).sort()).toEqual(expected.sort());
    expect([lessons, sections, subs]).toEqual([134, 623, 176]);
  });

  it('câu bổ sung có một chỗ trống và ba phương án riêng biệt', () => {
    for (const { question: q } of SUBJECT_IDS.flatMap(recallDeck)) {
      const { choices, answer } = practiceChoices(q, () => 0);
      expect(choices[answer], q.id).toBe(q.options[q.answer]);
      expect(choices[answer]?.trim(), q.id).toBeTruthy();
      if (q.fixedOrder) expect(choices).toEqual(q.options);
      if (q.src !== 'Điền khuyết') continue;
      expect(new Set(choices).size, q.id).toBe(3);
      expect(q.q.split('____')).toHaveLength(2);
      expect(q.q.replace('____', choices[answer])).toBe(q.explain);
    }
  });

  it('hẹn theo thời gian thật, không tăng bậc khi lật lại sớm, quên thì học lại', () => {
    let card = scheduleCard(undefined, 'good', now);
    expect(card).toEqual({ level: 1, due: now + day });
    expect(scheduleCard(card, 'good', now + 1000)).toEqual(card);
    for (const gap of [3, 7, 14, 30, 30]) {
      const t = card.due!;
      card = scheduleCard(card, 'good', t);
      expect(card.due).toBe(t + gap * day);
    }
    expect(scheduleCard(card, 'again', now)).toEqual({ level: 0, due: now + 600_000 });
    expect(scheduleCard(card, 'hard', now)).toEqual({ level: 0, due: now + day / 4 });
  });

  it('ôn thẻ đến hạn cũ nhất trước thẻ mới, tách môn và giữ câu sai tới khi tự làm đúng', () => {
    const deck = recallDeck('ttnh').slice(0, 4);
    const [a, b, c, d] = deck.map(it => it.question.id);
    const save = createDefaultSave(now);
    const p = save.learning.cards;
    toggleStar(p, a);
    p[a] = practiceAnswer(p[a], false, now);
    p[b] = practiceAnswer(p[b], false, now - 200);
    p[c] = scheduleCard(undefined, 'good', now);
    const groups = () => cardGroups(deck, p, now);
    expect(groups().scheduled.map(it => it.question.id)).toEqual([b, a, d]);
    expect(groups().starred).toEqual([deck[0]]);
    expect(cardGroups(recallDeck('vimo'), p, now).wrong).toEqual([]);
    p[a] = scheduleCard(p[a], 'good', now);
    expect(groups().wrong).toEqual(deck.slice(0, 2));
    p[a] = practiceAnswer(p[a], true, now);
    expect(groups().wrong).toEqual([deck[1]]);
    expect(p[a].due).toBe(now + day);
    toggleStar(p, a);
    expect(groups().starred).toEqual([]);
    expect(save.learning.correctIds).toEqual([]);
    expect(save.learning.qbox).toEqual({});
    expect(save.learning.lessons).toEqual({});
  });

  it('bản cũ bắt đầu với lịch trống, bản mới giữ được toàn bộ mã thẻ và loại mục hỏng', () => {
    expect(migrateV1({ r: [], b: [] }, now)?.learning.cards).toEqual({});
    const save = createDefaultSave(now);
    for (const card of SUBJECT_IDS.flatMap(recallDeck)) {
      save.learning.cards[card.question.id] = { level: 2, due: now, correct: false, starred: true };
    }
    expect(sanitizeV2(JSON.parse(JSON.stringify(save)), now)?.learning.cards).toEqual(save.learning.cards);
    expect(sanitizeCards({ c1q1: null, '__bad': { starred: true }, c1q2: { level: 1, due: Infinity },
      c1q3: { level: 99, due: now, correct: 'false' }, c1q4: { level: 0, due: -1, correct: false } }))
      .toEqual({ c1q4: { correct: false } });
  });
});
