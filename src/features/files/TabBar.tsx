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
      {tabs.map((tab) => {
        const active = tab.path === activePath;
        const dirty = isDirty(tab);
        return (
          <div key={tab.path} className={cx(styles.tab, active && styles.tabActive)} title={tab.path}>
            <button
              type="button"
              role="tab"
              aria-selected={active}
              className={styles.tabName}
              onClick={() => onActivate(tab.path)}
              onAuxClick={(event) => event.button === 1 && onClose(tab.path)}
            >
              {baseName(tab.path)}
            </button>
            <button
              type="button"
              className={cx(styles.tabClose, dirty && styles.tabDirty)}
              aria-label={dirty ? `${baseName(tab.path)} 닫기 (저장 안 됨)` : `${baseName(tab.path)} 닫기`}
              onClick={() => onClose(tab.path)}
            >
              <span aria-hidden="true">{dirty ? "●" : "×"}</span>
            </button>
          </div>
        );
      })}
    </div>
  );
}
