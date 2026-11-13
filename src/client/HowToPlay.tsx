import { POINTS, MAX_ATTEMPTS_PER_DAY, CONTRIBUTION_CAP } from '../shared/rules';

export function HowToPlay({ onClose }: { onClose: () => void }) {
  return <div className="modal" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} aria-labelledby="howto-title">
    <div>
      <h3 id="howto-title">How to play</h3>
      <ul className="howto">
        <li>Pick a plant from the tray, then tap a square on the plot — the dashed preview shows where it lands. On a phone you can drag on the plot and lift your finger where it fits.</li>
        <li>Rotate or flip the selected plant (even after planting, if it fits). Tap a planted piece to lift it.</li>
        <li>Keyboard: tab to the plot, arrows to move, Enter to plant, R rotate, F flip, U undo, 1–6 pick a plant, Esc closes windows.</li>
        <li>You can’t plant on sun or water tiles. Sitting a plant cell next to sun or water scores +{POINTS.sun} each.</li>
        <li>The two companion plants of the day score +{POINTS.companion} for each edge they share.</li>
        <li>Every planted cell is +{POINTS.cell}. Placing the whole kit adds +{POINTS.fullKit}.</li>
        <li>Each day has one perfect score. Your rating — Seedling, Budding, Green thumb, Master gardener, Perfect — shows how close you got.</li>
        <li>You have {MAX_ATTEMPTS_PER_DAY} tries per UTC day. Only your best official score counts, and it adds at most {CONTRIBUTION_CAP} points to the community park.</li>
      </ul>
      <div className="controls"><button onClick={onClose}>Got it</button></div>
    </div>
  </div>;
}
