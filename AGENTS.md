# AGENTS.md — ai-game-factory

Autonomous game factory run (T3 Code, GLM). Master brief: `docs/MASTER_PROMPT.md`.
Live status: `docs/EXECUTION_STATE.md` — must be updated at every phase boundary.

## Commands

- `node game/tests/run.js` — full test suite (invariants, determinism, bots, regressions)
- `node game/tools/simulate.js --players 100` — headless bot matches (CLI flags in `--help`)
- `node game/tools/bench.js` — performance benchmark
- Prototypes: `cd prototypes/<name> && node test.js`

## Hard rules

1. **Zero-dependency.** Vanilla JS + Canvas only. No npm install, no external libs, no network, no build tooling. Release = single bundled `dist/index.html`.
2. **Deterministic.** All gameplay randomness from a seeded PRNG; fixed 60 Hz timestep; same seed + same inputs ⇒ identical outcome. Every test/simulation logs its seed.
3. **Evidence before PASS.** Never report a test, benchmark, or release gate as passing without the actual command output. Failed simulations are reported, never hidden.
4. **Agent isolation.** Child agents never run git commands and never touch files outside their assigned directory. The Commander commits checkpoints.
5. **Regression discipline.** Every bug found during testing becomes a permanent regression test in `game/tests/` and an entry in `docs/BUG_REGRESSION_CATALOG.md`.
6. **Cite files by absolute path** in all reports.

## Lessons from factory v2 (2026-12-14) — đọc trước khi viết logic/tunable mới

Mỗi mục dưới đây trả giá bằng ≥2 vòng debug trong phiên factory v2. Không lặp lại:

7. **Một khái niệm = một nguồn sự thật.** Không viết hai bản implementation của cùng một quy tắc
   (BFS reachability có 3 bản trong Vault → 3 kết luận mâu thuẫn nhau, 45/50 seeds unwinnable
   bị che mất). Graph di chuyển chuẩn nằm trong game core (`levelReachable`) — generator,
   navigator, planner, tests đều GỌI nó, không tự định nghĩa lại.
8. **Abstraction phải khớp vật lý thật, đo bằng executor.** BFS cho phép nhảy dy≤4 nhưng vật lý
   chỉ đạt ~2.9 tiles; arc nhảy đi LÊN trước rồi mới bay ngang — corridor nội suy đường thẳng
   sẽ chặn sai hoặc hứa sai. Mỗi khi abstraction và executor mâu thuẫn, executor là đúng.
9. **Reachable-by-construction thay vì kiểm tra sau.** Sinh level → chạy graph → từ chối & tái
   sinh nếu không giải được (deterministic retry trong chính core). Không bao giờ ship seed mà
   proof nói "không thể hoàn thành".
10. **Patch file bằng script có post-check, không bằng đoán string trong shell.** Viết patch
    script ra file (`/tmp/*.js`), include + verify match trước khi ghi; sau khi patch bắt buộc
    `node --check`. Đoán literal qua `node -e` đã gây no-op patch, TDZ error, mangled code.
11. **Delegation giới hạn bởi output-token của agent con.** Task yêu cầu viết file lớn (~500
    dòng) qua GLM delegate có chết vì output limit — tách nhỏ task hoặc Commander tự viết.
    Retry 2 lần không qua → tự làm hoặc time-box loại bỏ (đã áp dụng cho prototype B).
12. **Serve file mới phải verify bằng nội dung, không phải bằng navigate.** `curl` + grep marker
    (ví dụ `grep -c starFar`) trên URL thật trước khi chụp màn hình; browser cache và static
    server trỏ sai thư mục đã làm 2 vòng screenshot chụp nhầm bản cũ.
13. **Gate regex/evidence shape phải khớp CHÍNH XÁC output của từng game.** Trước khi chạy
    gates lần đầu cho game mới, so sánh marker (`ALL CHECKS PASS` vs `ALL SUITES PASSED`) và
    tên field evidence (`transitionsOk` vs cờ riêng) — đã từng block sai vì lệch 2 chữ.
14. **Time-box: cùng một lỗi debug quá 3 vòng → dừng, re-gate trung thực, ghi limitation.**
    Không nhích thêm từng tham số (đã đốt ~10 vòng cho Vault navigator trước khi áp dụng quy tắc này).
