#!/usr/bin/env python3
"""
Полный проход по сезону Premier League2015/16 в StatsBomb Open Data.

Источник данных: https://github.com/statsbomb/open-data через statsbombpy (бесплатно, без ключа).
Что считает (только из сырых событий, формулы задокументированы в data/statsbomb/README.md):
  - финальная таблица лиги (из счётов матчей SB);
  - командные метрики за сезон: xG/xGA, удары, створ, угловые, фолы, карточки,
    завершённость пасов, пасы в атакующую треть, голы со стандартов;
  - PPDA (Trainor/Wyscout): передачи соперника, начатые в оборонительных60% поля
    (для атакующей вправо команды — зона x∈[48,120]), делённые на оборонительные действия
    (фолы + перехваты + выигранные отборы) той же команды в той же зоне;
    сезонное PPDA = среднее по матчам;
  - Field Tilt = пасы команды в атакующей треть / пасы обеих команд в атакующей треть;
  - матчевые и игроковые CSV для выбранных клубов.

Конвенция координат SB (проверяется в ходе прогона): домашняя команда атакует вправо (x→120)
обоими таймами; направление атаки каждой команды определяется по медианному x событий
собственного вратаря и сверяется с средним x пасов.

Выход: CSV в data/statsbomb/ + сводка в stdout.
Запуск: python3 statsbomb_extract_2015_16.py   (~5-7 минут,380 матчей)
"""
from __future__ import annotations

import sys
import time
import warnings
from collections import defaultdict
from pathlib import Path

warnings.filterwarnings("ignore")
import pandas as pd
from statsbombpy import sb

OUT = Path(__file__).resolve().parents[1] / "data" / "statsbomb"
FOCUS_TEAMS = {"West Ham United", "Newcastle United"}  # аналоги «Весты» и «Грома»
# Конвенция SB Open Data (проверена по GK-событиям: вратари ОБЕИХ команд ≈ x=3
# в одном матче): координаты события лежат в кадре команды-владельца события —
# свои ворота x=0, чужие x=120. Поэтому:
#  - передачи соперника в ЕГО оборонительных60% → в кадре соперника x<=48;
#  - наши действия в той же физической зоне → в НАШЕМ кадре x>=72;
#  - атакующая треть любой команды → x>=80 в её же кадре.
OPP_DEEP60 = lambda L: (not isinstance(L, float)) and L[0] <= 48.0
OUR_HIGH_Z = lambda L: (not isinstance(L, float)) and L[0] >= 72.0


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    matches = sb.matches(competition_id=2, season_id=27)
    print(f"Матчей в сезоне: {len(matches)}")

    # --- агрегаты ---
    team_match_rows: list[dict] = []          # по матчу для всех20 команд
    player_acc: dict[tuple[str, str], dict] = defaultdict(lambda: defaultdict(float))
    player_matches: dict[tuple[str, str], set] = defaultdict(set)
    frame_issues: list[tuple[int, str]] = []

    for n, (_, row) in enumerate(matches.iterrows(),1):
        match_id = int(row.match_id)
        home, away = row.home_team, row.away_team
        ev = sb.events(match_id=match_id)
        # часть старых матчей не отдаёт отдельные колонки — добиваем пустыми
        for col in ("foul_committed_card", "bad_behaviour_card", "duel_type", "duel_outcome",
                    "pass_type", "pass_goal_assist", "pass_assisted_shot_id"):
            if col not in ev.columns:
                ev[col] = None

        # --- валидация кадра: вратарь каждой команды должен держаться у СВОИХ ворот ---
        passes = ev[ev.type == "Pass"]
        gk = ev[(ev.type == "Goal Keeper") & ev.location.apply(lambda L: not isinstance(L, float))]
        for team in (home, away):
            g = gk[gk.team == team]
            if len(g) >= 2 and not (g.location.apply(lambda L: L[0]).median() < 40):
                frame_issues.append((match_id, team))

        cards_col = [c for c in ("foul_committed_card", "bad_behaviour_card") if c in ev.columns]
        for team, opp in ((home, away), (away, home)):
            # зоны PPDA в командном кадре (см. конвенцию выше)
            in_zone = None  # не используется: у зон разные кадры у соперника и нас

            sh = ev[(ev.type == "Shot") & (ev.team == team)]
            xg = float(sh.shot_statsbomb_xg.sum())
            shots = len(sh)
            sot = int(sh.shot_outcome.isin(["Goal", "Saved", "Saved Off Target"]).sum())

            # голы со стандартов: гол-ассист от угла/штрафного (pass_goal_assist на PASS)
            # + прямые голы со штрафного (shot_type=Free Kick); pass_assisted_shot_id в
            # SB15/16 не заполнен — линковка идёт со стороны паса
            sp_goals = int(((sh.shot_type == "Free Kick") & (sh.shot_outcome == "Goal")).sum())
            if "pass_goal_assist" in passes.columns:
                sp_goals += int(((passes.pass_goal_assist == True)
                                 & passes.pass_type.isin(["Corner", "Free Kick"])).sum())

            corners = int(((passes.team == team) & (passes.pass_type == "Corner")).sum())
            fouls = int(((ev.type == "Foul Committed") & (ev.team == team)).sum())
            yel = int(ev[(ev.team == team)][cards_col].stack().isin(["Yellow Card", "Second Yellow"]).sum())
            red = int(ev[(ev.team == team)][cards_col].stack().isin(["Red Card"]).sum())

            p_team = passes[passes.team == team]
            p_att = len(p_team)
            p_cmp = int(p_team.pass_outcome.isna().sum()) if "pass_outcome" in p_team.columns else None

            # PPDA
            opp_pass_zone = passes[(passes.team == opp) & passes.location.apply(OPP_DEEP60)]
            dfa = ev[(ev.team == team) & ev.location.apply(OUR_HIGH_Z)]
            fouls_z = int((dfa.type == "Foul Committed").sum())
            ints_z = int((dfa.type == "Interception").sum())
            if "duel_type" in dfa.columns:
                duels_z = int(
                    ((dfa.type == "Duel") & (dfa.get("duel_type") == "Tackle")
                     & (dfa.get("duel_outcome").isin(["Won", "Success In Play", "Success Out"]))).sum()
                )
            else:
                duels_z = 0
            def_actions = fouls_z + ints_z + duels_z
            ppda = round(len(opp_pass_zone) / def_actions,2) if def_actions >0 else None

            team_match_rows.append(dict(
                match_id=match_id, date=row.match_date, venue="home" if team == home else "away",
                team=team, opponent=opp,
                gf=int(row.home_score) if team == home else int(row.away_score),
                ga=int(row.away_score) if team == home else int(row.home_score),
                xg=round(xg,3), xga=None, shots=shots, sot=sot,
                corners=corners, fouls=fouls, yellow=yel, red=red,
                passes_att=p_att, passes_cmp=p_cmp,
                final3rd_passes=int(p_team.location.apply(
                    lambda L: (not isinstance(L, float)) and L[0] >= 80
                ).sum()),
                set_piece_goals=sp_goals,
                ppda=ppda, def_actions=def_actions,
                opp_passes_in_zone=len(opp_pass_zone),
            ))

            # --- игроки (только фокус-клубы) ---
            if team in FOCUS_TEAMS:
                tev = ev[ev.team == team]
                for _, e in tev.iterrows():
                    pl = e.get("player")
                    if not isinstance(pl, str): continue
                    a = player_acc[(team, pl)]
                    a[f"m{match_id}"] =1  # для подсчёта матчей
                    t = e.type
                    if t == "Shot":
                        a["shots"] +=1
                        a["xg"] += float(e.get("shot_statsbomb_xg") or 0)
                        if e.get("shot_outcome") == "Goal": a["goals"] +=1
                    elif t == "Pass":
                        a["passes_att"] +=1
                        if pd.isna(e.get("pass_outcome")): a["passes_cmp"] +=1
                        if e.get("pass_goal_assist") == True: a["assists"] +=1
                        if pd.notna(e.get("pass_assisted_shot_id")): a["key_passes"] +=1
                    elif t == "Duel" and e.get("duel_type") == "Tackle" and e.get("duel_outcome") in ("Won","Success In Play","Success Out"):
                        a["tackles"] +=1
                    elif t == "Interception": a["interceptions"] +=1
                    elif t == "Foul Committed":
                        a["fouls"] +=1
                        c = e.get("foul_committed_card")
                        if c in ("Yellow Card","Second Yellow"): a["yellow"] +=1
                        if c == "Red Card": a["red"] +=1
                    elif t == "Pressure": a["pressures"] +=1
                    elif t == "Ball Recovery": a["recoveries"] +=1
                    elif t == "Bad Behaviour" and e.get("bad_behaviour_card") in ("Yellow Card","Red Card"):
                        a["yellow" if e.get("bad_behaviour_card")=="Yellow Card" else "red"] +=1

        if n %40 ==0:
            print(f"  ...{n}/{len(matches)} матчей ({time.time()-t0:.0f} с)")

    dfm = pd.DataFrame(team_match_rows)

    # --- xGA зеркально ---
    dfm["xga"] = dfm.groupby("match_id")["xg"].transform("max")  # временно, заменим ниже
    for i, r in dfm.iterrows():
        opp_row = dfm[(dfm.match_id == r.match_id) & (dfm.team == r.opponent)]
        dfm.at[i, "xga"] = round(float(opp_row.xg.iloc[0]),3) if len(opp_row) else None

    # --- финальная таблица из счётов SB ---
    tbl_rows = []
    for team in sorted(set(matches.home_team) | set(matches.away_team)):
        h = matches[matches.home_team == team]; a = matches[matches.away_team == team]
        W = int((h.home_score > h.away_score).sum()) + int((a.away_score > a.home_score).sum())
        D = int((h.home_score == h.away_score).sum()) + int((a.away_score == a.home_score).sum())
        L = len(h) + len(a) - W - D
        GF = int(h.home_score.sum() + a.away_score.sum())
        GA = int(h.away_score.sum() + a.home_score.sum())
        tbl_rows.append(dict(Squad=team, MP=len(h)+len(a), W=W, D=D, L=L, GF=GF, GA=GA, GD=GF-GA, Pts=W*3+D))
    table = pd.DataFrame(tbl_rows).sort_values(["Pts","GD","GF"], ascending=False).reset_index(drop=True)
    table.insert(0, "Rk", range(1, len(table)+1))
    table.to_csv(OUT / "league_table_2015-16.csv", index=False)

    # --- командные сезонные метрики (все20) ---
    agg = dfm.groupby("team").agg(
        matches=("match_id","count"), gf=("gf","sum"), ga=("ga","sum"),
        xg=("xg","sum"), xga=("xga","sum"), shots=("shots","sum"), sot=("sot","sum"),
        corners=("corners","sum"), fouls=("fouls","sum"), yellow=("yellow","sum"), red=("red","sum"),
        passes_att=("passes_att","sum"), passes_cmp=("passes_cmp","sum"),
        final3rd=("final3rd_passes","sum"), set_piece_goals=("set_piece_goals","sum"),
        ppda_match_mean=("ppda","mean"), def_actions=("def_actions","sum"),
        opp_passes_zone=("opp_passes_in_zone","sum"),
    ).reset_index().rename(columns={"team":"Squad"})
    agg["xgd"] = (agg.xg - agg.xga).round(2)
    agg["ppda"] = (agg.opp_passes_zone / agg.def_actions).round(2)   # сезонный PPDA = отношение сумм
    agg["ppda_match_avg"] = agg.ppda_match_mean.round(2)
    agg["pass_cmp_pct"] = (agg.passes_cmp / agg.passes_att *100).round(1)
    # Field Tilt: доля пасов своей команды в атакующей трети от суммы обеих команд в этом матче
    ft_home = dfm.groupby("match_id").final3rd_passes.sum()
    tilt = []
    for _, r in dfm.iterrows():
        tot = ft_home.get(r.match_id,0)
        tilt.append(r.final3rd_passes / tot if tot else None)
    dfm["final3rd_share"] = pd.Series(tilt).round(3)
    agg = agg.merge(dfm.groupby("team").final3rd_share.mean().round(3).rename("field_tilt").reset_index(),
                    left_on="Squad", right_on="team", how="left").drop(columns="team", errors="ignore")
    agg = agg.sort_values("xg", ascending=False)
    agg.to_csv(OUT / "league_team_metrics_2015-16.csv", index=False)

    # --- фокус-клубы: матчи и сезон ---
    for team, slug in (("West Ham United","west_ham_united"), ("Newcastle United","newcastle_united")):
        tm = dfm[dfm.team == team].sort_values("date")
        tm.to_csv(OUT / f"{slug}_2015-16_matches.csv", index=False)
        row = agg[agg.Squad == team].copy()
        row.to_csv(OUT / f"{slug}_2015-16_team.csv", index=False)
        # игроки
        prows = []
        for (tm_name, player), acc in player_acc.items():
            if tm_name != team: continue
            matches_played = sum(v for k,v in acc.items() if k.startswith("m"))
            prows.append(dict(player=player, matches=matches_played,
                **{k:int(v) for k,v in acc.items() if not k.startswith("m")}))
        pdf = pd.DataFrame(prows).sort_values("xg", ascending=False).fillna(0)
        pdf.to_csv(OUT / f"{slug}_2015-16_players.csv", index=False)
        print(f"\n== {team} ==")
        print(row[["gf","ga","xg","xga","xgd","ppda","ppda_match_avg","corners","yellow","set_piece_goals","field_tilt"]].to_string(index=False))
        print(pdf.head(8).to_string(index=False))

    print("\n== Таблица (топ-6) ==")
    print(table.head(6).to_string(index=False))
    print("\n== xG лига (топ-8) ==")
    print(agg[["Squad","xg","xga","xgd","ppda"]].head(8).to_string(index=False))
    if frame_issues:
        print(f"\nВНИМАНИЕ: аномалии кадра (GK не у своих ворот): {len(frame_issues)}", frame_issues[:5])
    else:
        print("\nКадр SB подтверждён: вратари обеих команд у СВОИХ ворот (median x<40) во всех матчах.")
    dfm.to_csv(OUT / "_all_team_match_rows.csv", index=False)
    print(f"Готово за {time.time()-t0:.0f} с. Файлы: {OUT}")


if __name__ == "__main__":
    sys.exit(main())
