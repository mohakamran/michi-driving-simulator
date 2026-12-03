# MICHI roadmap — Japanese edition

Work is done in phases. Each phase ends with tests, a browser play-test, a push and an
automatic Vercel redeploy.

| Phase | Goal | Main work | Status |
| --- | --- | --- | --- |
| 1 | **Fix visible flaws** | Stray / low traffic-signal heads; realistic rear-view and door mirrors (housing, frame, correct placement and reflection); driver body (arms, sleeves, shoulders); a distinct, natural dashboard per car class. | ✅ done |
| 2 | **Bilingual app (日本語 / English)** | Language switch on every screen (landing, garage, HUD, manual, lessons, results, docs); default from the browser language; saved choice. | ✅ done |
| 3 | **Friendlier menus + more Japanese cars** | Step-by-step garage (Map → What to do → Car → Conditions → Start) with clear cards, icons and short help; more original Japanese-style cars (kei van, hybrid, taxi, kei sports — 12 cars in total). | ✅ done |
| 4 | **Japanese streetscape** | Convenience stores, vending-machine rows, 公衆電話 phone booths, 郵便ポスト, 交番, ramen shop, pachinko-style arcade, drug store, bus stops, shrines, more 3-D building detail (balconies, AC units, signs, eaves); more natural pedestrian movement (turning, waiting, looking, walking pace variation). | ✅ done |
| 5 | **Real driving school curriculum** | 乗車前の確認 start-up routine (look all round, seatbelt, brake, engine start with the brake held, P → D, parking brake, right signal + shoulder check, pull away) with a live checklist and deductions for wrong order; new first lesson 乗車・発進の手順 and the skill test both start parked; junction Y is now signalised; five ranked challenges (crank time attack, no-mistake S-curve, precision stops, night drive, rainy hill start) with S/A/B/C ranks and saved personal bests. Seat and mirror adjustment are not separate steps yet. | ✅ done |
| 6 | **Session results dashboard** | Results page after every drive (and from the lesson result card): headline figures, driving-style meters (within limit, smooth, signalled, stopped), linked speed / pedal / acceleration charts with a shared crosshair, route map coloured by speed with violation, collision, harsh-manoeuvre and near-miss markers, time per speed band, event and violation lists, all counts; downloads: 3-page PDF report (made in the browser, Japanese or English), summary CSV, telemetry CSV, events CSV, metadata JSON. | ✅ done |
| 7 | **Full play-through review** | Played every mode on both maps. Fixes: rear-view mirror size and mounting in every car, nav-screen text clipped by the meter hood, driver-view HUD overlap. Timed missions on both maps (three new school-course missions) with reward points: on-time base, time bonus, clean-run bonus, deductions per violation and collision, live reward in the mission panel, breakdown on the result card and dashboard, bests and running total saved in the browser. Docs, README and screenshots refreshed; ~45 fps in town with rain and medium traffic. | ✅ done |
| 8 | **Realism pass** | Other cars in random body types and a wide colour range (school training cars too); steering wheel and hands turn the right way, with push-pull hand-over at full lock; dashboard with cabin lighting, round chrome vents, hazard switch, climate panel, screen bezel and meter hood; solid hill-ramp sides, pedestrian-signal poles, sign-board and bus-stop poles; hedges, azaleas and safety-slogan boards at the school; planters, shop A-boards and 飛び出し注意 figures in town; six parking challenges (Lv 1–6) in the garage menu. | ✅ done |

## Notes

- Real brand names and logos (e.g. FamilyMart, Lawson, Toyota) are trademarks, so the
  game uses original look-alike designs: the convenience stores and cars are styled like
  Japanese ones but carry fictional names.
- All models, textures and sounds stay procedural (generated in code); no downloaded
  assets unless the owner approves a specific CC0 asset.
