import { POINTS, MAX_ATTEMPTS_PER_DAY, CONTRIBUTION_CAP } from '../shared/rules';
import { PlantKey } from './PlantKey';

export function HowToPlay({ onClose }: { onClose: () => void }) {
  return <div className="modal" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} aria-labelledby="howto-title">
    <div>
      <h3 id="howto-title">How to play</h3>
      <ol className="howto">
        <li>Pick a plant from the tray, then tap a square on the plot. The dashed preview shows where it lands. On a phone you can also drag on the plot and lift your finger where it fits.</li>
        <li>Rotate or flip the selected plant, even after planting if it still fits. Tap a planted piece to lift it.</li>
        <li>Plants can’t sit on sun or water. Each plant square beside sun or water scores <b>+{POINTS.sun}</b>.</li>
        <li>Today’s two companion plants score <b>+{POINTS.companion}</b> for every edge they share.</li>
        <li>Every planted square is <b>+{POINTS.cell}</b>. Planting the whole kit adds <b>+{POINTS.fullKit}</b>.</li>
        <li>Each day has one perfect score. Your rating, from Seedling up to Perfect garden, shows how close you got.</li>
        <li>You have {MAX_ATTEMPTS_PER_DAY} tries per UTC day. Only your best counts, and it adds up to {CONTRIBUTION_CAP} points to the community park.</li>
        <li>Keyboard: Tab to the plot, arrows to move, Enter to plant, R rotate, F flip, U undo, 1 to 6 pick a plant, Esc closes windows.</li>
      </ol>
      <h4 className="howto-plants-title">The plants</h4>
      <PlantKey variant="list" />
      <div className="actions"><button className="primary" onClick={onClose}>Got it</button></div>
    </div>
  </div>;
}
