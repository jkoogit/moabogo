/**
 * [역할] 고해상도 증빙 영수증/이미지 전체화면 라이트박스 모달
 */

import React from 'react';
import { Receipt, RefreshCw, DownloadCloud, X } from 'lucide-react';

/** [역할] 라이트박스 상태 객체 타입 */
export interface ProofLightboxState {
  isOpen: boolean;
  title: string;
  imageUrl: string;
  merchant?: string;
  amount?: number;
}

/** [역할] 증빙 라이트박스 모달 Props */
export interface LedgerProofLightboxModalProps {
  lightboxModal: ProofLightboxState | null;
  downloadingOriginal: boolean;
  onClose: () => void;
  onDownloadOriginal: (title: string, merchant?: string) => void;
}

/** [역할] 증빙 이미지 전체화면 라이트박스 모달 컴포넌트 */
export const LedgerProofLightboxModal: React.FC<LedgerProofLightboxModalProps> = ({
  lightboxModal,
  downloadingOriginal,
  onClose,
  onDownloadOriginal,
}) => {
  if (!lightboxModal || !lightboxModal.isOpen) return null;
  const handleDownloadOriginalProof = onDownloadOriginal;
  const setLightboxModal = (_: null) => onClose();
  return (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex flex-col items-center justify-center p-3 sm:p-6 animate-in fade-in"
          onClick={() => setLightboxModal(null)}
        >
          <div
            className="w-full max-w-3xl flex items-center justify-between pb-3 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-0.5">
              <span className="font-extrabold text-sm sm:text-base flex items-center gap-2">
                <Receipt className="w-4 h-4 text-emerald-400" />
                <span>{lightboxModal.title}</span>
              </span>
              <p className="text-xs text-slate-300">
                {lightboxModal.merchant && `가맹점: ${lightboxModal.merchant} · `}
                {lightboxModal.amount && `금액: ₩${lightboxModal.amount.toLocaleString()}원`}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  handleDownloadOriginalProof(
                    lightboxModal.title,
                    lightboxModal.merchant
                  )
                }
                disabled={downloadingOriginal}
                className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-md transition-all active:scale-95 disabled:opacity-50"
              >
                {downloadingOriginal ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>다운로드 중...</span>
                  </>
                ) : (
                  <>
                    <DownloadCloud className="w-3.5 h-3.5" />
                    <span>원본 다운로드</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setLightboxModal(null)}
                className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                title="닫기 (ESC)"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
          <div
            className="relative max-w-3xl max-h-[80vh] overflow-auto rounded-2xl border border-white/20 bg-zinc-950 flex items-center justify-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={lightboxModal.imageUrl}
              alt={lightboxModal.title}
              className="max-w-full max-h-[75vh] object-contain rounded-xl"
            />
          </div>
        </div>
  );
};
