// tests/meme.builder.test.ts — MEM-03 (C12): конструктор мемов (CRUD, фильтры, валидация,
// copyrightSafe-линтер, «Тест триггера» включая training). DoD: Полигон, copyrightSafe, blacklist.
import { describe, expect, it } from "vitest";
import {
  addMeme,
  createMemeBuilder,
  filteredMemes,
  findMeme,
  lintCopyrightSafe,
  removeMeme,
  selectMeme,
  setMemeFilter,
  testTrigger,
  updateMeme,
  validateBuilder,
} from "../studio/memeBuilder";

describe("MEM-03 C12: конструктор мемов", () => {
  it("create: стартовое состояние из config, валидация каталога чистая", () => {
    const s = createMemeBuilder();
    expect(s.situational.memes.length).toBe(14);
    expect(s.commentary.memes.length).toBe(3);
    expect(s.selectedId).toBeNull();
    expect(validateBuilder(s)).toEqual([]); // MEM-01-валидаторы: схема + локали RU/EN
    expect(lintCopyrightSafe(s)).toEqual([]); // реальный каталог чист по словарю
  });

  it("CRUD: add (уникальный id, enabled=false, ключи по id) → update → remove", () => {
    const s0 = createMemeBuilder();
    const a = addMeme(s0, "situational");
    expect(a.id).toBe("sit_new_meme");
    const m = findMeme(a.state, a.id);
    expect(m).toBeDefined();
    expect(a.state.selectedId).toBe(a.id);
    expect(m?.enabled).toBe(false);
    // второй add → уникальный id
    const a2 = addMeme(a.state, "situational");
    expect(a2.id).toBe("sit_new_meme_2");
    // commentary
    const a3 = addMeme(a2.state, "commentary");
    expect(a3.id).toBe("com_new_meme");
    expect(findMeme(a3.state, a3.id)).toBeDefined();

    // update: trigger → category синхронизируется (C-§1)
    const u = updateMeme(a3.state, a.id, { trigger: "save", rarity: "epic", enabled: true });
    const mu = findMeme(u, a.id) as { trigger: string; category: string; rarity: string; enabled: boolean };
    expect(mu.trigger).toBe("save");
    expect(mu.category).toBe("save");
    expect(mu.rarity).toBe("epic");
    expect(mu.enabled).toBe(true);
    // id/ключи не меняются patch'ем
    expect(findMeme(u, a.id)?.id).toBe(a.id);

    // remove (сначала выбираем удаляемый — selectedId должен сброситься в null)
    const sel = selectMeme(u, a.id);
    const r = removeMeme(sel, a.id);
    expect(findMeme(r, a.id)).toBeUndefined();
    expect(r.selectedId).toBeNull(); // выбранный был удалён
    // remove несуществующего — без изменений контента
    const r2 = removeMeme(r, "nope");
    expect(r2.situational.memes.length).toBe(r.situational.memes.length);
  });

  it("фильтры scope/era/trigger + select (мусорный id игнорируется)", () => {
    const s0 = createMemeBuilder();
    const f1 = setMemeFilter(s0, { trigger: "goal" });
    const rows1 = filteredMemes(f1);
    expect(rows1.length).toBeGreaterThan(0);
    for (const row of rows1) expect(row.trigger).toBe("goal");
    const f2 = setMemeFilter(f1, { scope: "intl", era: "90s" });
    const rows2 = filteredMemes(f2);
    for (const row of rows2) {
      expect(row.scope).toBe("intl");
      expect(row.era).toBe("90s");
    }
    expect(selectMeme(s0, "sit_panenka").selectedId).toBe("sit_panenka");
    expect(selectMeme(s0, "nope")).toBe(s0);
    expect(selectMeme(s0, null).selectedId).toBeNull();
  });

  it("copyrightSafe-линтер: словарь ловит запрещённую сущность в новых записях", () => {
    const s0 = createMemeBuilder();
    const a = addMeme(s0, "situational");
    // Линтер проверяет id — используем id с запрещённым словом (через add нельзя задать id,
    // поэтому обходим через фильтр: проверяем на уровне текста линтера — id нового мема).
    const errs = lintCopyrightSafe(a.state);
    expect(errs).toEqual([]); // sit_new_meme чист
    // Прямая проверка словаря: мем с id, содержащим сущность, — ошибка
    const bad = {
      ...a.state,
      situational: {
        ...a.state.situational,
        memes: [
          {
            ...(a.state.situational.memes[0] as (typeof a.state.situational.memes)[number]),
            id: "sit_fifa_style",
            displayKey: "meme.sit.sit_fifa_style",
          },
        ],
      },
      commentary: a.state.commentary,
    };
    const errs2 = lintCopyrightSafe(bad);
    expect(errs2.length).toBeGreaterThan(0);
    expect(errs2[0]).toContain("fifa");
  });

  it("«Тест триггера»: принудительный показ (включая training), без fp; нет кандидатов → null", () => {
    const s0 = createMemeBuilder();
    // goal-событие: в реальном каталоге есть goal-мемы enabled → показ обязателен
    const shown = testTrigger(s0, "goal", { format: "3v3", mode: "arcade" });
    expect(shown).not.toBeNull();
    expect(["goal", "celebration"]).toContain(shown?.trigger);
    // training: ручной тест ВСЁ РАВНО показывает (fp обходится — C12 «включая training»)
    const shownTraining = testTrigger(s0, "goal", { format: "3v3", mode: "training" });
    expect(shownTraining).not.toBeNull();
    // формат не тот (только 5v5-мем... у goal-мемов formats широкие; другой триггер-набор)
    const shownTackle = testTrigger(s0, "tackle_hit", { format: "11v11", mode: "arcade" });
    expect(shownTackle).not.toBeNull(); // sit_kung_fu_tackle formats все
    // неизвестный тип события → null
    expect(testTrigger(s0, "no_such_event", { format: "3v3", mode: "arcade" })).toBeNull();
    // детерминизм: два вызова идентичны
    const a = testTrigger(s0, "goal", { format: "3v3", mode: "arcade" });
    const b = testTrigger(s0, "goal", { format: "3v3", mode: "arcade" });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it("invalidate: дубликат id через update не создать (id не в patch) — валидатор ловит enabled-мусор", () => {
    const s0 = createMemeBuilder();
    // enabled не boolean → validateMemesCatalog ошибка
    const bad = {
      ...s0,
      situational: {
        ...s0.situational,
        memes: [
          {
            ...(s0.situational.memes[0] as (typeof s0.situational.memes)[number]),
            enabled: "yes" as unknown as boolean,
          },
        ],
      },
    };
    const errs = validateBuilder(bad);
    expect(errs.length).toBeGreaterThan(0);
    expect(errs.join(" ")).toContain("enabled");
  });
});
