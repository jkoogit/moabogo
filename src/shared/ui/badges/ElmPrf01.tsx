import React from 'react';
import { Camera } from 'lucide-react';

/** [ELM-PRF-01] 프로필 아바타 Props */
export interface ElmPrf01Props {
  /** [크기] 소(sm:32px), 중(md:48px), 대(lg:64px) */
  size?: 'sm' | 'md' | 'lg';
  /** [이미지 URL] 프로필 이미지 주소 (없으면 이름 이니셜 표시) */
  imageUrl?: string;
  /** [표시 이름] alt 및 이니셜 생성용 이름 */
  name?: string;
  /** [편집 뱃지 노출] 우측 하단 카메라 버튼 표시 여부 */
  hasEditBadge?: boolean;
  /** [편집 콜백] 카메라 버튼 클릭 핸들러 */
  onEditClick?: () => void;
}

/**
 * [ELM-PRF-01] 프로필 아바타 컴포넌트
 * - 목적: 사용자/참여자의 원형 아바타 또는 이니셜 원형을 3가지 규격으로 표시하고 선택적 편집 버튼을 제공한다.
 */
export const ElmPrf01: React.FC<ElmPrf01Props> = ({
  size = 'md',
  imageUrl,
  name = '모아',
  hasEditBadge = false,
  onEditClick,
}) => {
  const sizeClasses = {
    sm: 'w-8 h-8 text-xs',
    md: 'w-12 h-12 text-sm',
    lg: 'w-16 h-16 text-base',
  };

  const badgeSizeClasses = {
    sm: 'w-4 h-4 p-0.5',
    md: 'w-5 h-5 p-1',
    lg: 'w-6 h-6 p-1.5',
  };

  return (
    <div className="relative inline-flex items-center justify-center shrink-0">
      {imageUrl ? (
        <img
          src={imageUrl}
          alt={name}
          className={`${sizeClasses[size]} rounded-full object-cover border-2 border-white shadow-sm`}
        />
      ) : (
        <div
          className={`${sizeClasses[size]} rounded-full bg-gradient-to-tr from-indigo-500 to-blue-500 text-white font-bold flex items-center justify-center border-2 border-white shadow-sm leading-none`}
        >
          {name.slice(0, 1)}
        </div>
      )}

      {hasEditBadge && (
        <button
          type="button"
          onClick={onEditClick}
          className={`absolute -bottom-1 -right-1 ${badgeSizeClasses[size]} rounded-full bg-slate-900 text-white shadow-md hover:bg-slate-800 transition-colors flex items-center justify-center`}
          title="사진 변경"
        >
          <Camera className="w-full h-full" />
        </button>
      )}
    </div>
  );
};
