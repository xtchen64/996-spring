996 production audio pack

10 unique AAC assets:9 released music excerpts and1 real city field recording.
All source files remain unchanged in audio-studio; this pack contains derived excerpts only.
Music:128kbps stereo AAC@32000Hz; ambience:96kbps stereo AAC@32000Hz.
Derivation:excerpt, constant volume adjustment,10ms edge fades,AAC encoding.
No composition, instrument replacement, tempo change or pitch change.

ID | source interval seconds | duration | bytes
prod-office | 15.000-75.000 | 60.000 | 972182
prod-evening | 20.000-110.000 | 90.000 | 1479398
prod-commute | 40.000-120.000 | 80.000 | 1276517
prod-opening | 15.000-75.000 | 60.000 | 987904
prod-sunday | 12.000-102.000 | 90.000 | 1444342
prod-review | 60.000-150.000 | 90.000 | 1438820
prod-ending-warm | 35.000-65.000 | 30.000 | 488630
prod-ending-open | 30.000-60.000 | 30.000 | 489859
prod-ending-sparse | 35.000-65.000 | 30.000 | 478070
prod-traffic | 18.000-48.000 | 30.000 | 375072

Total audio bytes:9430794

Manifest paths are relative to this directory. Two buses:music and ambience.
scenes values use{music:id,ambience:id|null}; endingFamilies values are asset ID strings.
EarlGrey is reused for personal/evening/night and routine ending. The four ending families use four different released recordings.
Engine should use a short overlap/crossfade to repeat excerpts; loopReady:false because seamless musical joins have not been verified.
Quarter source selection:60s window was8.28dB stronger in20s RMS than source0s window. This is level-based evidence, not a listening judgment.
Credits and source/production SHA256 hashes are in CREDITS.txt and manifest.json.
All music:CC BY4.0; city ambience:CC0-1.0. Retain author/source/license and modification notices when publishing.
verification.json records actual AAC decode checks. No human listening, LUFS or true-peak claim.
