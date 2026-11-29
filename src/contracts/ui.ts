// ============================================================================
// src/contracts/ui.ts
// UI 공용 트리·선택·상태 계약 타입 정의 (데이터 풀 ↔ UI 역참조 차단용 SSOT)
// ============================================================================

/** [트리노드] ELM-TRE-01 목록 데이터 트리의 단일 항목 구조 */
export interface TreeNode {
  /** [노드 식별자] */
  id: string;
  /** [노드 명칭] */
  name: string;
  /** [하위 건수] */
  count?: number;
  /** [집계 금액] */
  amount?: number;
  /** [자식 노드 목록] */
  children?: TreeNode[];
}

/** [계좌 트리노드] ELM-TRE-02 거래계좌 폴더 트리 항목 구조 */
export interface TreeNodeItem {
  /** [폴더 식별자] */
  id: string;
  /** [폴더 명칭] */
  name: string;
  /** [아이콘 이모지] */
  icon?: string;
  /** [상위 폴더 식별자] */
  parentId?: string | null;
  /** [하위 폴더 목록] */
  children?: TreeNodeItem[];
  /** [소속 계좌 수] */
  count?: number;
}

/** [카테고리 트리노드] ELM-TRE-02 당번·분류 카테고리 트리 항목 구조 */
export interface CategoryTreeNode {
  /** [카테고리 식별자] */
  id: string;
  /** [카테고리 명칭] */
  name: string;
  /** [아이콘 이모지] */
  icon?: string;
  /** [소속 항목 수] */
  count?: number;
  /** [하위 카테고리 목록] */
  children?: CategoryTreeNode[];
}

/** [콤보박스 선택지] ELM-CMB-01 선택형 직접입력 콤보박스 프리셋 옵션 */
export interface ElmCmbOption {
  /** [옵션 값] */
  value: string;
  /** [표시 라벨] */
  label: string;
  /** [선택 아이콘] */
  icon?: string;
  /** [보조 텍스트] 우측에 작게 표기되는 부가 설명 */
  subtext?: string;
  /** [액션 항목 여부] true 시 구분선 하단 동작 버튼으로 렌더링 */
  isAction?: boolean;
}

/** [시맨틱 상태] ELM-STT-01 상태 Pills 뱃지 6종 색상 열거형 */
export type ElmStatusType =
  | 'EMERALD'
  | 'AMBER'
  | 'ROSE'
  | 'PURPLE'
  | 'INDIGO'
  | 'SLATE';
