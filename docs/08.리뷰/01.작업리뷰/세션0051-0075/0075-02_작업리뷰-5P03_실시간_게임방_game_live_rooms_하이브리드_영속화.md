# [작업리뷰] 0075-02: `5P-03` 실시간 게임방(`game_live_rooms`) 하이브리드 Write-Through 영속화

- **세션 ID / 이슈**: `[0075-02]` / `#210`
- **작업 브랜치**: `task/0075_02_game_live_rooms`
- **작성일자**: 2026-12-05
- **연관 계획**: [261205 5차 우선작업계획 로드맵](../../../05.계획/261205_5차계획_데이터플랫폼_구축_및_백엔드_실DB_영속화_로드맵.md)

---

## 1. 작업 요약

1. **`gameRoomRepository.ts` 신설 ([gameRoomRepository.ts](../../../../server/repositories/gameRoomRepository.ts))**:
   - `hashHostToken`: 방장 인증 토큰(`hostToken`)을 단방향 SHA-256 해시로 변환해 `host_token_hash`만 DB에 저장(평문 노출 차단).
   - `upsertGameRoom`: `public.game_live_rooms` 테이블에 `ON CONFLICT (room_code) DO UPDATE` 기반 Write-Through Upsert(TTL 2시간, 7대 감사 컬럼 준수).
   - `getActiveGameRoom` / `purgeExpiredGameRooms`: `expires_at > CURRENT_TIMESTAMP` 기준 유효 방 복원 및 만료 방 Soft-delete.
2. **`server.ts` 하이브리드 연동 ([server.ts](../../../../server.ts))**:
   - SSE 연결(`connectedTabs`) 및 1.5초 Grace Period 타이머는 프로세스 메모리에 유지하면서, DB Pool 활성 시 `persistRoomToDb` / `getOrHydrateGameRoom` / `isHostTokenValid`로 서버 재시작 후 상태·방장 인증 복구를 지원합니다.
   - DB 미연결 또는 일시 오류 시 `503` 차단 없이 인메모리 `GAME_ROOMS`로 폴백해 비로그인 게스트 게임 가용성 정책을 100% 보존합니다.

---

## 2. 검증 결과

- `npm run lint` (`tsc --noEmit`): ✅ 오류 `0건`
- `npm test`: ✅ **20 suites / 110 tests / 110 pass / 0 fail** ([gameRoomRepository.test.ts](../../../../tests/server/gameRoomRepository.test.ts) 포함)
- `npm run build`: ✅ 통과 (`7.24s`)
