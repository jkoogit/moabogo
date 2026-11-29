/**
 * [역할] 한글 IME 조합 중 중복 입력·커서 튐을 방어하는 사다리 참가자 이름 입력 컴포넌트
 */

import React, { useState, useRef, useEffect } from 'react';


const PRESET_AVATAR_EMOJIS = [
  '☕', '🧋', '🍰', '🍩', '🍕', '🍔', '🍺', '🥤',
  '🦁', '🐱', '🐶', '🐰', '🐼', '🦊', '🐯', '🐮',
  '🐷', '🐸', '🦄', '🚀', '⭐', '🎈', '🎉', '🍎',
];

/**
 * 🔑 [한글 IME 중복 입력 방어 & 키 입력 실시간 동기화 컴포넌트]
 * 조합 중일 때는 로컬 유지, 조합 완료 즉시(onCompositionEnd) 및 영문/숫자 타이핑 즉시(onChange) 실시간 전파
 */
export const MemberNameInput: React.FC<{
  initialName: string;
  disabled: boolean;
  onCommit: (newName: string) => void;
}> = ({ initialName, disabled, onCommit }) => {
  const [value, setValue] = useState(initialName);
  const isComposingRef = useRef(false);
  const isFocusedRef = useRef(false);

  // 외부(상대방 입력 등)에서 온 변경은 포커스 중이 아닐 때만 동기화
  useEffect(() => {
    if (!isFocusedRef.current) {
      setValue(initialName);
    }
  }, [initialName]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextVal = e.target.value;
    setValue(nextVal);
    // 한글 조합 중이 아닌 영문, 숫자, 백스페이스 등은 즉시 실시간 전파
    if (!isComposingRef.current) {
      onCommit(nextVal);
    }
  };

  const handleCompositionEnd = (e: React.CompositionEvent<HTMLInputElement>) => {
    isComposingRef.current = false;
    const finalVal = e.currentTarget.value;
    setValue(finalVal);
    // 한글 1글자 조합 완성 즉시 실시간 전파
    onCommit(finalVal);
  };

  const handleBlur = () => {
    isFocusedRef.current = false;
    isComposingRef.current = false;
    const trimmed = value.trim();
    if (trimmed && trimmed !== initialName) {
      onCommit(trimmed);
    } else if (!trimmed) {
      setValue(initialName);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !isComposingRef.current) {
      (e.target as HTMLInputElement).blur();
    }
  };

  return (
    <input
      type="text"
      value={value}
      onChange={handleChange}
      onCompositionStart={() => {
        isComposingRef.current = true;
      }}
      onCompositionEnd={handleCompositionEnd}
      onFocus={(e) => {
        isFocusedRef.current = true;
        e.target.select();
      }}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      disabled={disabled}
      maxLength={10}
      className="w-full h-7 px-1 text-[11px] font-bold text-center rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-slate-800 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all shadow-2xs truncate select-text disabled:opacity-60"
      placeholder="이름"
      title="참가자 이름 수정 (타이핑 시 실시간 반영)"
    />
  );
};

