import { MONTH_NAMES } from "../lib/dates.js";
import { StatCount } from "./Charts.jsx";

// "Started with £" lives in Settings now; the header only shows Total money.
export default function Header({ year, month0, onPrev, onNext, onToday, balance }) {
  return (
    <header className="hd">
      <div className="hd-month">
        <button onClick={onPrev} aria-label="Previous month">‹</button>
        <h1>
          {MONTH_NAMES[month0]} <span>{year}</span>
        </h1>
        <button onClick={onNext} aria-label="Next month">›</button>
        <button className="hd-today" onClick={onToday}>Today</button>
      </div>
      <div className="hd-money">
        <div className="hd-balance">
          <span>Total money</span>
          <b>
            <StatCount value={balance} prefix="£" decimals={Number.isInteger(balance) ? 0 : 2} />
          </b>
        </div>
      </div>
    </header>
  );
}
