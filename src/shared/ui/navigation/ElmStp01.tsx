import React from 'react';
import { Check } from 'lucide-react';

/** [ELM-STP-01] 수평 진행상태 스테퍼 Props */
export interface ElmStp01Props {
  /** [현재 단계] 1부터 시작하는 활성 단계 번호 */
  currentStep: number;
  /** [단계 목록] 번호와 라벨 배열 */
  steps?: Array<{ number: number; label: string }>;
  /** [추가 클래스] 외부 래퍼 클래스 */
  className?: string;
}

/**
 * [ELM-STP-01] 수평 진행상태 스테퍼 컴포넌트
 * - 목적: 다단계 워크플로우의 완료·현재·대기 상태를 수평 프로세스 바로 시각화한다.
 */
export const ElmStp01: React.FC<ElmStp01Props> = ({
  currentStep = 1,
  steps = [
    { number: 1, label: '1단계' },
    { number: 2, label: '2단계' },
    { number: 3, label: '3단계' },
  ],
  className = '',
}) => (
  <div className={`w-full flex items-center justify-between gap-1 sm:gap-2 ${className}`}>
    {steps.map((st, idx) => {
      const isCompleted = currentStep > st.number;
      const isCurrent = currentStep === st.number;

      return (
        <React.Fragment key={st.number}>
          <div className="flex flex-col sm:flex-row items-center gap-1 sm:gap-2 shrink-0">
            <div
              className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center text-[11px] sm:text-xs font-bold transition-all shrink-0 ${
                isCompleted
                  ? 'bg-emerald-600 text-white'
                  : isCurrent
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                    : 'bg-slate-200 text-slate-600'
              }`}
            >
              {isCompleted ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : st.number}
            </div>
            <span
              className={`text-[10px] sm:text-xs text-center sm:text-left break-keep sm:whitespace-nowrap leading-tight max-w-[76px] sm:max-w-none ${
                isCurrent
                  ? 'font-bold text-slate-900'
                  : isCompleted
                    ? 'text-slate-700 font-medium'
                    : 'text-slate-400'
              }`}
            >
              {st.label}
            </span>
          </div>

          {idx < steps.length - 1 && (
            <div
              className={`flex-1 h-0.5 min-w-[10px] mx-1 sm:mx-2 rounded transition-colors ${
                currentStep > idx + 1 ? 'bg-emerald-500' : 'bg-slate-200'
              }`}
            />
          )}
        </React.Fragment>
      );
    })}
  </div>
);
