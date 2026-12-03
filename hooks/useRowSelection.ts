import { useState } from 'react';

export type RowSelection = {
  /** 選択している項目。並び順は、渡した一覧の順。 */
  selectedIds: string[];
  allSelected: boolean;
  isSelected(id: string): boolean;
  setSelected(id: string, selected: boolean): void;
  setAllSelected(selected: boolean): void;
  clear(): void;
};

/** 一覧の表のチェックボックスの選択状態。 */
export function useRowSelection(ids: readonly string[]): RowSelection {
  const [selected, setSelectedSet] = useState<ReadonlySet<string>>(new Set());

  // 別の画面で一覧から消えた項目が、選択の中に残らないようにする。
  const selectedIds = ids.filter((id) => selected.has(id));

  return {
    selectedIds,
    allSelected: ids.length > 0 && selectedIds.length === ids.length,
    isSelected: (id) => selected.has(id),
    setSelected(id, value) {
      const next = new Set(selected);
      if (value) {
        next.add(id);
      } else {
        next.delete(id);
      }
      setSelectedSet(next);
    },
    setAllSelected: (value) => setSelectedSet(new Set(value ? ids : [])),
    clear: () => setSelectedSet(new Set()),
  };
}
