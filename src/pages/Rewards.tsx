import { GRADE_NOTICE, computeBadges, gradeFor, gradeProgress, totalPoints } from "../domain/rewards";
import type { AppState } from "../domain/types";
import { formatNumber, formatPoint } from "../lib/format";

interface RewardsProps {
  state: AppState;
  now: Date;
}

export function Rewards({ state, now }: RewardsProps) {
  const points = totalPoints(state);
  const grade = gradeFor(points);
  const gradeInfo = gradeProgress(points);
  const badges = computeBadges(state, now);
  const unlocked = badges.filter((b) => b.unlocked).length;
  const history = [...state.pointEntries].sort((a, b) => b.at - a.at);

  return (
    <div className="page">
      <header className="page-head">
        <h1>리워드</h1>
        <p>챌린지를 마치면 개미 포인트가 쌓여요.</p>
      </header>

      <section className="card reward-card" aria-label="개미 포인트와 등급">
        <p className="card-label">누적 개미 포인트</p>
        <p className="reward-points">
          <strong>{formatNumber(points)}</strong>
          <span>P</span>
        </p>
        <div className="grade-row">
          <span className="grade-emoji" aria-hidden="true">
            {grade.emoji}
          </span>
          <span className="grade-name">{grade.name}</span>
          <span className="pill">{`${unlocked}/${badges.length} 배지`}</span>
        </div>
        {gradeInfo.next ? (
          <>
            <div className="progress-bar reward-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={gradeInfo.percent}>
              <span style={{ width: `${gradeInfo.percent}%` }} />
            </div>
            <p className="grade-next">
              다음 등급 <b>{gradeInfo.next.name}</b>까지 {formatPoint(gradeInfo.toNext)}
            </p>
          </>
        ) : (
          <p className="grade-next">가장 높은 등급이에요 👑</p>
        )}
        <p className="reward-notice">{GRADE_NOTICE}</p>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>달성 배지</h2>
          <span className="section-hint">{unlocked}개 달성</span>
        </div>
        <ul className="badge-grid">
          {badges.map((badge) => (
            <li key={badge.id} className={`badge-card ${badge.unlocked ? "is-unlocked" : ""}`}>
              <span className="badge-emoji" aria-hidden="true">
                {badge.unlocked ? badge.emoji : "🔒"}
              </span>
              <b className="badge-title">{badge.title}</b>
              <span className="badge-desc">{badge.description}</span>
              {!badge.unlocked && badge.progress && (
                <span className="badge-progress">
                  {formatNumber(badge.progress.current)} / {formatNumber(badge.progress.target)}
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>적립 히스토리</h2>
          <span className="section-hint">완료한 챌린지</span>
        </div>
        {history.length === 0 ? (
          <div className="card empty-card">
            <p>아직 받은 포인트가 없어요.</p>
            <p className="empty-sub">챌린지를 완료하면 여기에 적립 내역이 쌓여요.</p>
          </div>
        ) : (
          <ul className="record-list">
            {history.map((entry) => (
              <li key={entry.id} className="record-row">
                <span className="record-emoji" aria-hidden="true">
                  🐜
                </span>
                <span className="record-main">
                  <b>{entry.reason}</b>
                  <em>{new Date(entry.at).toLocaleDateString("ko-KR", { month: "long", day: "numeric" })}</em>
                </span>
                <span className="record-amount is-point">+{formatNumber(entry.amount)}P</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="section">
        <div className="section-head">
          <h2>완료한 챌린지</h2>
          <span className="section-hint">{state.completedChallenges.length}회</span>
        </div>
        {state.completedChallenges.length === 0 ? (
          <div className="card empty-card">
            <p>완료한 챌린지가 아직 없어요.</p>
            <p className="empty-sub">1일짜리 챌린지부터 가볍게 시작해 보세요.</p>
          </div>
        ) : (
          <ul className="record-list">
            {state.completedChallenges.map((done) => (
              <li key={done.id} className="record-row">
                <span className="record-emoji" aria-hidden="true">
                  {done.emoji}
                </span>
                <span className="record-main">
                  <b>
                    {done.title} {done.days}일 완료
                  </b>
                  <em>
                    예상 절약 {formatNumber(done.expectedSaved)}원 ·{" "}
                    {new Date(done.completedAt).toLocaleDateString("ko-KR", { month: "long", day: "numeric" })}
                  </em>
                </span>
                <span className="record-amount is-point">+{formatNumber(done.points)}P</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
