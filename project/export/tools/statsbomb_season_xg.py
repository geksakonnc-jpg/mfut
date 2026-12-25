#!/usr/bin/env python3
"""
Сбор продвинутых метрик из StatsBomb Open Data через statsbombpy.

Источник: https://github.com/statsbomb/open-data (бесплатно, без ключа).
Покрытие лиги: только архивные сезоны (для Англии —2015/16 и2003/04).
Текущий сезон в открытом архиве НЕТ — для него нужен платный StatsBomb Pro
или другие источники (см. data/README.md).

Зависимости: pip install statsbombpy pandas

Примеры:
    python3 statsbomb_season_xg.py --list            # какие лиги/сезоны доступны
    python3 statsbomb_season_xg.py --team "Leicester City" --season27 --competition2
    python3 statsbomb_season_xg.py --match3754146    # xG один матч + координаты ударов

Выход: CSV по сезону (матч, соперник, голы, xG за/против, удары) в stdout или --out file.csv.
Метрики считаются из сырых событий (shots: shot_statsbomb_xg), ничего не оценивается «на глаз».
"""
import argparse
import sys
import warnings

warnings.filterwarnings("ignore")
import pandas as pd
from statsbombpy import sb


def list_options() -> None:
    comps = sb.competitions()
    cols = ["competition_name", "season_name", "competition_id", "season_id", "match_updated"]
    print(comps[cols].sort_values(["competition_name", "season_name"]).to_string(index=False))


def season_xg(team: str, competition_id: int, season_id: int, out: str | None) -> None:
    matches = sb.matches(competition_id=competition_id, season_id=season_id)
    sel = matches[(matches.home_team == team) | (matches.away_team == team)]
    if sel.empty:
        sys.exit(f"Команда '{team}' не найдена в competition={competition_id} season={season_id}")
    rows = []
    for _, row in sel.iterrows():
        ev = sb.events(match_id=int(row.match_id))
        shots = ev[ev.type == "Shot"].copy()
        shots["xg"] = shots["shot_statsbomb_xg"]
        at_home = row.home_team == team
        opp = row.away_team if at_home else row.home_team
        rows.append(
            dict(
                match_id=int(row.match_id),
                date=row.match_date,
                venue="home" if at_home else "away",
                opponent=opp,
                gf=int(row.home_score) if at_home else int(row.away_score),
                ga=int(row.away_score) if at_home else int(row.home_score),
                xg_for=round(float(shots[shots.team == team]["xg"].sum()), 3),
                xg_against=round(float(shots[shots.team != team]["xg"].sum()), 3),
                shots_for=int((shots.team == team).sum()),
                shots_against=int((shots.team != team).sum()),
            )
        )
    df = pd.DataFrame(rows).sort_values("date")
    print(
        f"\nИТОГО {team} ({len(df)} матчей): "
        f"голы {df.gf.sum()}:{df.ga.sum()}, "
        f"xG {df.xg_for.sum():.2f}:{df.xg_against.sum():.2f}, "
        f"удары {df.shots_for.sum()}:{df.shots_against.sum()}",
        file=sys.stderr,
    )
    if out:
        df.to_csv(out, index=False)
        print(f"записано: {out}", file=sys.stderr)
    else:
        print(df.to_string(index=False))


def one_match(match_id: int) -> None:
    ev = sb.events(match_id=match_id)
    shots = ev[ev.type == "Shot"].copy()
    shots["xg"] = shots["shot_statsbomb_xg"]
    print("xG по командам:", shots.groupby("team")["xg"].sum().round(2).to_dict())
    print("\nУдары (старт [x,y] -> конец [x,y,(z)]):")
    for _, r in shots.iterrows():
        print(
            f"  {r['player']}: {r['location']} -> {r['shot_end_location']} "
            f"xG={r['xg']:.2f} ({r['shot_outcome']})"
        )
    passes = ev[ev.type == "Pass"]
    print(f"\nПасов с координатами: {len(passes)} (примеры старта/конца — колонки "
          f"'location' и 'pass_end_location')")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--list", action="store_true", help="показать доступные соревнования/сезоны")
    ap.add_argument("--team", help="название команды (для --season)")
    ap.add_argument("--competition", type=int, default=2, help="competition_id (2 = Premier League)")
    ap.add_argument("--season", type=int, default=27, help="season_id (27 =2015/16,44 =2003/04)")
    ap.add_argument("--match", type=int, help="match_id одного матча")
    ap.add_argument("--out", help="куда записать CSV сезона")
    args = ap.parse_args()

    if args.list:
        list_options()
    elif args.match:
        one_match(args.match)
    elif args.team:
        season_xg(args.team, args.competition, args.season, args.out)
    else:
        ap.print_help()


if __name__ == "__main__":
    main()
