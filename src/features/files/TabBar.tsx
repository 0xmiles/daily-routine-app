"use client";

import { cx } from "@/ui/primitives";
import { baseName } from "./paths";
import { isDirty, type OpenTab } from "./tabs";
import styles from "./Workbench.module.css";

export interface TabBarProps {
  tabs: OpenTab[];
  activePath: string | null;
  onActivate(path: string): void;
  onClose(path: string): void;
}

export function TabBar({ tabs, activePath, onActivate, onClose }: TabBarProps) {
  if (tabs.length === 0) return null;
  return (
    <div className={styles.tabBar} role="tablist" aria-label="열린 파일">
      {tabs.map((tab) => (
        <Tab key={tab.path} tab={tab} active={tab.path === activePath} onActivate={onActivate} onClose={onClose} />
      ))}
    </div>
  );
}

interface TabProps {
  tab: OpenTab;
  active: boolean;
  onActivate(path: string): void;
  onClose(path: string): void;
}

function Tab({ tab, active, onActivate, onClose }: TabProps) {
  const dirty = isDirty(tab);
  const name = baseName(tab.path);
  return (
    <div className={cx(styles.tab, active && styles.tabActive)} title={tab.path}>
      <button
        type="button"
        role="tab"
        aria-selected={active}
        className={styles.tabName}
        onClick={() => onActivate(tab.path)}
        onAuxClick={(event) => event.button === 1 && onClose(tab.path)}
      >
        {name}
      </button>
      <button
        type="button"
        className={cx(styles.tabClose, dirty && styles.tabDirty)}
        aria-label={dirty ? `${name} 닫기 (저장 안 됨)` : `${name} 닫기`}
        onClick={() => onClose(tab.path)}
      >
        <span aria-hidden="true">{dirty ? "●" : "×"}</span>
      </button>
    </div>
  );
}
