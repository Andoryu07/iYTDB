import { type Rating } from "@iytdb/core";
import { useState } from "react";

/** Half-star rating input (0.5 – 5). Clicking the current value clears it. */
export function StarInput({ value, onChange }: { value: Rating | undefined; onChange(v: Rating | undefined): void }) {
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value ?? 0;
  return (
    <div className="star-input" role="radiogroup" aria-label="Rating" onMouseLeave={() => setHover(null)}>
      {[1, 2, 3, 4, 5].map((star) => {
        const fill = shown >= star ? 1 : shown >= star - 0.5 ? 0.5 : 0;
        return (
          <span key={star} className="star">
            <span className="star-bg" aria-hidden>
              ★
            </span>
            <span className="star-fg" aria-hidden style={{ width: `${fill * 100}%` }}>
              ★
            </span>
            {[star - 0.5, star].map((v) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={value === v}
                aria-label={v === 1 ? "1 star" : `${v} stars`}
                className={v % 1 ? "half left" : "half right"}
                onMouseEnter={() => setHover(v)}
                onFocus={() => setHover(v)}
                onBlur={() => setHover(null)}
                onClick={() => onChange(value === v ? undefined : (v as Rating))}
              />
            ))}
          </span>
        );
      })}
      <span className="muted small num" style={{ marginLeft: 8, minWidth: 28 }}>
        {shown ? shown.toFixed(1) : ""}
      </span>
    </div>
  );
}
