# [작업리뷰] 0095-03: `.env` 자동 로드 · 카카오 OAuth 고도화 · 로그아웃 · 회원탈퇴 · JWT 보존 수정

- **세션 / 태스크**: `[0095-03]` ([이슈 #278](https://github.com/jkoogit/moabogo/issues/278))
- **작업 브랜치**: `task/0095_03_kakao_oauth_logout_withdraw`
- **대상 영역**: `server.ts`, `oauthService.ts`, `userRepository.ts`, `coreV1Routes.ts`, `apiClient.ts`, `App.tsx`, `AppHeader.tsx`, `SCR_AUT_01`, `SCR_AUT_02`, `SCR_MYP_01`

---

## 1. 구현 및 개선 요약

| 영역 | 주요 변경 사항 | 관련 파일 |
| :--- | :--- | :--- |
| **`.env` 자동 로드** | • `server.ts` 최상단에 `loadLocalEnvFile()` 추가하여 `npm run dev` 기동 시 로컬 `.env` 자동 주입 | [server.ts](/server.ts) |
| **카카오 OAuth 실연동 고도화** | • 인가 URL에 `lang=ko` · `prompt=login` 추가 (한국어 화면 + 매 로그인/가입 시 계정 선택 가능)<br>• `App.tsx` React StrictMode 이중 소비 방어(`handledOAuthParamRef` + 즉시 `cleanUrl()`)<br>• 로그인(`mode=LOGIN`)은 `findRegisteredSocialUser`로 미가입 계정 차단 및 실패 메시지 표시<br>• 회원가입(`mode=SIGNUP`)은 단기 `oauth_signup` 토큰으로 `SCR-AUT-01` 폼 복귀 후 `POST /api/v1/auth/social-signup` 정식 등록 | [oauthService.ts](/server/services/oauthService.ts) · [userRepository.ts](/server/repositories/userRepository.ts) · [coreV1Routes.ts](/server/routes/coreV1Routes.ts) · [App.tsx](/src/App.tsx) · [SCR_AUT_01_회원가입.tsx](/src/sample/screen/SCR_AUT_01_회원가입.tsx) · [SCR_AUT_02_로그인오프라인세션.tsx](/src/sample/screen/SCR_AUT_02_로그인오프라인세션.tsx) |
| **로그아웃 & 회원탈퇴 (테스트용)** | • `App.tsx` · `AppHeader.tsx`: JWT/오프라인 세션 폐기 및 `SCR-AUT-02` 이동 로그아웃 구현<br>• `DELETE /api/v1/user/me` + `SCR_MYP_01` 하단 `탈퇴하기` 버튼 구현 (`TODO(개인정보 파기 고도화)` 주석 명시) | [AppHeader.tsx](/src/widgets/shell/AppHeader.tsx) · [SCR_MYP_01_마이페이지.tsx](/src/sample/screen/SCR_MYP_01_마이페이지.tsx) · [screenRegistry.tsx](/src/app/screenRegistry.tsx) |
| **JWT `getAccessToken` 보존 수정** | • `registerSessionTokenProvider` 재등록 시 기존 `getAccessToken`이 덮어씌워져 오프라인 `sessionId`가 `Bearer`로 전송되던 치명적 버그 수정 | [apiClient.ts](/src/services/apiClient.ts) |
| **입력 폼 플레이스홀더 정리** | • `SCR-AUT-01` 첫 번째 입력(`사용자 닉네임`) 플레이스홀더를 범용 안내 문구로 변경 | [SCR_AUT_01_회원가입.tsx](/src/sample/screen/SCR_AUT_01_회원가입.tsx) |

---

## 2. 검증 결과
- **`npm run lint` (`tsc --noEmit`)**: 오류 **0건**
- **`npm test`**: **27개 스위트, 178개 테스트 전체 통과** (`pass: 178, fail: 0`)
- **`npm run build` (`vite build`)**: 프로덕션 빌드 성공
