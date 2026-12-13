import type { ReactNode } from "react";

interface DonutProps {
  /** 0 ~ 1 */
  ratio: number;
  size?: number;
  stroke?: number;
  children?: ReactNode;
  /** 화면 낭독기를 위한 설명 */
  label: string;
}

/**
 * 이번 달 목표 달성률 도넛이에요. (SVG, 외부 라이브러리 없이 그려요)
 * 목표를 넘겨도 100%에서 멈춰요.
 *
 * 자리 크기는 CSS(.donut-wrap / .donut)가 정하고, 여기서는 원 비율만 계산해요.
 * 그래서 좁은 휴대폰 폭에서 도넛이 줄어들며 옆 버튼 자리를 비켜 줄 수 있어요.
 */
export function Donut({ ratio, size = 168, stroke = 16, children, label }: DonutProps) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const dash = circumference * clamped;

  return (
    <div className="donut" role="img" aria-label={label}>
      <svg viewBox={`0 0 ${size} ${size}`} aria-hidden="true" focusable="false">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#EEF1F5"
          strokeWidth={stroke}
        />
        {clamped > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#3182F6"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${dash} ${circumference - dash}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
            style={{ transition: "stroke-dasharray 320ms ease" }}
          />
        )}
      </svg>
      <div className="donut-center">{children}</div>
    </div>
  );
}
