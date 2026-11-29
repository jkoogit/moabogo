import React from 'react';
import { ElmTre02CategoryTree, type ElmTre02CategoryProps } from './ElmTre02CategoryTree';
import { ElmTre02AccountTree, type ElmTre02AccountProps } from './ElmTre02AccountTree';

/** [ELM-TRE-02] 카테고리/계좌 트리 유니온 Props */
export type ElmTre02Props = ElmTre02AccountProps | ElmTre02CategoryProps;

/**
 * [ELM-TRE-02] 통합 트리 래퍼 컴포넌트
 * - 목적: 전달된 props(`data` vs `nodes`)를 기준으로 카테고리 필터 트리와 거래계좌 폴더 트리를 분기 렌더링한다.
 */
export const ElmTre02: React.FC<ElmTre02Props> = (props) => {
  if ('data' in props && props.data) {
    return <ElmTre02CategoryTree {...(props as ElmTre02CategoryProps)} />;
  }
  return <ElmTre02AccountTree {...(props as ElmTre02AccountProps)} />;
};
