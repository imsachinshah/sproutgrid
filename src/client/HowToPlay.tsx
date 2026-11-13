import { POINTS, MAX_ATTEMPTS_PER_DAY, CONTRIBUTION_CAP } from '../shared/rules';

export function HowToPlay({ onClose }: { onClose: () => void }) {
  return <div className="modal" role="dialog" aria-labelledby="howto-title">
    <div>
      <h3 id="howto-title">How to play</h3>
      <ul className="howto">
        <li>Pick a plant from the tray, then tap a square on the plot. That square becomes the shape’s first (top-left-most) cell.</li>
        <li>Rotate or flip a plant before you place it. Tap a planted piece to lift it. You can also tab to the plot and use the arrow keys, then Enter to place.</li>
        <li>You can’t plant on sun or water tiles. Sitting a plant cell next to sun or water scores +{POINTS.sun} each.</li>
        <li>The two companion plants of the day score +{POINTS.companion} for each edge they share.</li>
        <li>Every planted cell is +{POINTS.cell}. Placing the whole kit adds +{POINTS.fullKit}.</li>
        <li>You have {MAX_ATTEMPTS_PER_DAY} tries per UTC day. Only your best official score counts, and it adds at most {CONTRIBUTION_CAP} points to the community park.</li>
      </ul>
      <div className="controls"><button onClick={onClose}>Got it</button></div>
    </div>
  </div>;
}
