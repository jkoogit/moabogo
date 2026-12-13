# [작업리뷰] 0096-01: 네이버·구글 OAuth 실연동, 회원탈퇴 PII 파기 고도화 및 로그인서비스 화면리뷰

- **세션 / 태스크**: `[0096-01]` ([이슈 #283](https://github.com/jkoogit/moabogo/issues/283))
- **작업 일자**: 2026-12-10
- **브랜치**: `task/0096_01_oauth_and_login_services_review`

---

## 1. 주요 구현 및 보완 내역

1. **네이버·구글 OAuth 실연동 설정 검토 및 파라미터 보완** ([oauthService.ts](/server/services/oauthService.ts))
   - 네이버·구글 개발자 콘솔 설정(Callback URI, 대상 `외부(External)`) 검토 완료.
   - 네이버 Authorize URL에 `locale=ko_KR`(한글 화면) 및 `auth_type=reauthenticate`(재인증 강제) 추가.
   - 구글 Authorize URL에 `hl=ko`(한글 화면) 및 `prompt=login`(재인증 강제) 적용.
2. **회원탈퇴(PII 파기·익명화) 고도화 및 중복 라우트 제거** ([userRepository.ts](/server/repositories/userRepository.ts), [coreV1Routes.ts](/server/routes/coreV1Routes.ts))
   - `coreV1Routes.ts`에 중복 등록되어 있던 `DELETE /api/v1/user/me` 라우트 1건 제거.
   - `softDeleteUserAccount()` 고도화: `users` PII(`email_text` 익명화, `login_id = NULL`, `nickname_name = '탈퇴한 회원'`, `password_hash = NULL`, `provider_code = 'LOCAL'`, `provider_id = NULL`) 파기 및 `offline_auth_sessions`, `user_accounts`, `email_verification_tokens` 일괄 정리.
   - 기존 가계부/정산 이력은 참조 무결성을 유지하면서 화면에 익명(`탈퇴한 회원`)으로 표시되도록 정책 확정.
3. **로그인서비스 8개 화면 실연동 리뷰**
   - Wave 1·2 (`SCR-DSH-01`, `SCR-LED-01`, `SCR-MON-01`, `SCR-GOL-01`): 실 DB API 연동 및 테스트 정상 유지.
   - Wave 3 (`SCR-DUT-01`, `SCR-ROU-01`, `SCR-DAY-01`, `SCR-CAR-01`): `SCR-DUT-01`, `SCR-ROU-01`, `SCR-CAR-01`은 `apiClient` 연동 훅 존재, `SCR-DAY-01`은 아직 로컬 상태만 사용 중임을 식별(차기 Wave 3 상세설계 `101012` 및 백엔드 연동 대상).

---

## 2. 검증 결과

- `npm run lint` (`tsc --noEmit`): 오류 0건
- `npm test`: 전체 테스트 스위트 통과
- `npm run build` (`vite build`): 프로덕션 빌드 성공
