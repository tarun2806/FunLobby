# FunLobby — Game Graphics, 3D & Animation Audit

**Repository:** `https://github.com/tarun2806/FunLobby`  
**Branch / Commit Audited:** `main` (`0808fc4`)  
**Files Inspected:** `public/scripts/3d/{stage,materials,three-loader,tweens}.js`, `public/games/eight-ball-pool/eight-ball-pool.3d.js`, `public/games/{ludo,speed-chess,battleship}/*.ui.js`

---

## 1. Selective 3D Architecture Assessment

FunLobby uses a shared WebGL/Three.js stage (`public/scripts/3d/stage.js`) with:
- Lazy Three.js loading (`three-loader.js`), device-tier DPR scaling (`tier === 'low' ? 1.25 : 2`), `ACESFilmicToneMapping`, `PCFShadowMap` (`stage.js:50`), and 3-point warm studio lighting (`HemisphereLight` + `DirectionalLight` key + rim).
- Following selective 3D enforcement, **only 8-Ball Pool** (`eight-ball-pool.3d.js`) actively uses `createThreeStage` in production UI; the other 11 games run in 2D DOM or 2D Canvas.

---

## 2. Confirmed Graphics & Animation Findings

| ID | Severity | File Path | Symbol / Selector | Evidence | User Impact | Technical Impact | Recommended Fix | Dependencies | Verification |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **GFX-01** | **Low** | `public/games/ludo/ludo.ui.js:5,99`<br>`public/games/speed-chess/speed-chess.ui.js:5,57`<br>`public/games/battleship/battleship.ui.js:5,59` | `create*3DController`<br>`dispose*3D` | `ludo.ui.js`, `speed-chess.ui.js`, and `battleship.ui.js` still statically `import` their `*.3d.js` modules (`643` lines total) and export empty `export function dispose*3D() {}` stubs. | Unnecessary ES module HTTP requests on page load for unused 3D controllers. | Dead code and unused module graph edges. | Remove the dead `*.3d.js` imports and empty `dispose*3D` exports from `main.js` and the 3 UI files (or delete unused `*.3d.js` files). | `main.js` | `npm run build:static` + `npm run test:e2e`. |
| **GFX-02** | **Medium** | `public/games/ludo/ludo.ui.js` | `ensurePulseLoop` (L77-93) | Canvas `requestAnimationFrame` pulse loop stops cleanly when `#ludo-view` has `.hidden`, and restarts on `SELECTING` phase. | Good lifecycle discipline, but token movement is instant snap between coordinates rather than step-by-step hop interpolation. | Visual polish gap in Ludo token movement. | Add lightweight 2D Canvas hop interpolation when `lastMove` advances a token. | None | Visual E2E check. |
| **GFX-03** | **Medium** | `public/games/eight-ball-pool/eight-ball-pool.3d.js` | `createPool3DController` | Uses `THREE.CanvasTexture` for 16 numbered pool balls and `createWoodTexture` / `createFeltTexture` procedurally. | Good fallback to 2D canvas if WebGL is unavailable (`onFallback`). However, `disposePool3D` must always be verified on rapid `Return to Lobby` -> re-enter `8-Ball Pool` to ensure zero WebGL context exhaustion. | WebGL context limit (typically 8–16 contexts per browser). | Keep `disposePool3D()` destroying renderer/geometries/textures on `deactivate()` as well as `dispose()`. | `main.js` `gameLifecycle` | Repeated enter/exit E2E test. |
