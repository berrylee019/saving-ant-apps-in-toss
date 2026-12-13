export type TabId = "home" | "challenges" | "rewards" | "settings";

const TABS: Array<{ id: TabId; emoji: string; label: string }> = [
  { id: "home", emoji: "🏠", label: "홈" },
  { id: "challenges", emoji: "🎯", label: "챌린지" },
  { id: "rewards", emoji: "🎁", label: "리워드" },
  { id: "settings", emoji: "⚙️", label: "설정" },
];

interface TabBarProps {
  active: TabId;
  onChange: (id: TabId) => void;
}

export function TabBar({ active, onChange }: TabBarProps) {
  return (
    <nav className="tabbar" aria-label="주요 화면">
      {TABS.map((tab) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            className={`tab ${selected ? "is-active" : ""}`}
            aria-current={selected ? "page" : undefined}
            onClick={() => onChange(tab.id)}
          >
            <span className="tab-emoji" aria-hidden="true">
              {tab.emoji}
            </span>
            <span className="tab-label">{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
