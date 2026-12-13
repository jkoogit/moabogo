# [아키텍처/구축방안] 소셜 간편인증(OAuth 2.0) 구축 방안

- **문서 ID**: `ARCH-08` | **구현 우선순위**: **카카오(Kakao) ➔ 네이버(Naver) ➔ 구글(Google)** 순차 적용
- **연관 화면**: `SCR-AUT-01` (회원가입), `SCR-AUT-02` (로그인 & 오프라인 세션)
- **연관 코드**: [coreV1Routes.ts](/server/routes/coreV1Routes.ts) · [userRepository.ts](/server/repositories/userRepository.ts) · [AuthSharedParts.tsx](/src/sample/screen/auth/AuthSharedParts.tsx) · [.env.example](/.env.example) · [docker-compose.yml](/docker-compose.yml)

---

## 1. 아키텍처 및 보안 원칙 (Authorization Code Grant)

### 1.1 현재 상태 진단 및 개선 방향
- 현재 프론트엔드([SCR_AUT_01](/src/sample/screen/SCR_AUT_01_회원가입.tsx), [SCR_AUT_02](/src/sample/screen/SCR_AUT_02_로그인오프라인세션.tsx))는 소셜 버튼 클릭 시 고정 더미 이메일로 `POST /api/v1/auth/social-login`을 호출하고 있으며, 두 화면 간 더미 이메일 규칙도 불일치합니다.
- 실서비스 적용을 위해 **서버 주도 Authorization Code Flow**를 표준으로 채택합니다.
  1. 프론트가 `GET /api/v1/auth/oauth/providers`로 각 공급자(`KAKAO`, `NAVER`, `GOOGLE`)의 키 설정 여부(`configured: boolean`)를 조회합니다.
  2. 키가 설정된 공급자 클릭 시 브라우저를 `/api/v1/auth/oauth/:provider/authorize?mode=LOGIN|SIGNUP`로 이동합니다.
  3. 백엔드가 암호학적 난수 `state`를 생성(서명된 단기 토큰 또는 서버 Map, TTL 5분, 1회성)하여 공급자 인가 URL로 302 리다이렉트합니다.
  4. 공급자 인증 완료 후 `/api/v1/auth/oauth/:provider/callback`으로 돌아오면 `state` 검증 ➔ `authorization_code`로 액세스 토큰 교환 ➔ 사용자 프로필 API 조회 ➔ `findOrCreateSocialUser` DB 적재 ➔ JWT 발급 및 프론트 복귀(`/#oauth=success` 또는 `postMessage`/일회성 교환 코드)로 세션을 완료합니다.
  5. **환경변수 미설정 개발환경 대응**: `NODE_ENV !== 'production'`이면서 해당 공급자 키가 미설정인 경우, UI에서 `"개발 간편인증"` 상태를 명시하고 일관된 테스트 계정(`kakao_dev@moabogo.local` 등)으로 `POST /api/v1/auth/social-login`을 호출합니다. `production` 환경에서 키가 미설정된 공급자는 비활성화 또는 `503` 안내 처리합니다.

---

## 2. 공통 환경변수 및 배포 설정

### 2.1 환경변수 명세

| 구분 | 환경변수명 | 설명 |
| :--- | :--- | :--- |
| **공통** | `OAUTH_CALLBACK_BASE_URL` | 콜백 기준 Origin (로컬: `http://localhost:3000`, 운영: `https://moabogo.com`) |
| **카카오 (1순위)** | `KAKAO_CLIENT_ID` | 카카오 디벨로퍼스 **REST API 키** |
| | `KAKAO_CLIENT_SECRET` | 카카오 **Client Secret** (보안 활성화 시 필수) |
| **네이버 (2순위)** | `NAVER_CLIENT_ID` | 네이버 개발자센터 **Client ID** |
| | `NAVER_CLIENT_SECRET` | 네이버 **Client Secret** |
| **구글 (3순위)** | `GOOGLE_CLIENT_ID` | Google Cloud Console **OAuth 2.0 클라이언트 ID** |
| | `GOOGLE_CLIENT_SECRET` | Google **클라이언트 보안 비밀번호** |

### 2.2 환경별 적용 방법
- **로컬 (`.env`)**: `OAUTH_CALLBACK_BASE_URL=http://localhost:3000` 설정 후 구현 순서에 따라 각 공급자 키를 입력합니다.
- **AI 스튜디오**: `*_CLIENT_ID`는 일반/시크릿 변수, `*_CLIENT_SECRET`은 반드시 **시크릿 변수**로 등록하고 `OAUTH_CALLBACK_BASE_URL`을 배포 도메인으로 지정합니다.
- **배포 서버 (`docker-compose.yml`)**: `services.app.environment`에 아래 매핑을 추가합니다.
  ```yaml
  environment:
    OAUTH_CALLBACK_BASE_URL: ${OAUTH_CALLBACK_BASE_URL:-}
    KAKAO_CLIENT_ID: ${KAKAO_CLIENT_ID:-}
    KAKAO_CLIENT_SECRET: ${KAKAO_CLIENT_SECRET:-}
    NAVER_CLIENT_ID: ${NAVER_CLIENT_ID:-}
    NAVER_CLIENT_SECRET: ${NAVER_CLIENT_SECRET:-}
    GOOGLE_CLIENT_ID: ${GOOGLE_CLIENT_ID:-}
    GOOGLE_CLIENT_SECRET: ${GOOGLE_CLIENT_SECRET:-}
  ```

---

## 3. 서비스별 구현 절차 및 사전 조치 (카카오 ➔ 네이버 ➔ 구글)

### 3.1 [1순위] 카카오 로그인 (Kakao Login)
1. **개발자 콘솔 사전 조치** ([Kakao Developers](https://developers.kakao.com)):
   - 애플리케이션 생성 ➔ **앱 키**에서 `REST API 키` 확인 (`KAKAO_CLIENT_ID`).
   - **플랫폼 ➔ Web**: 사이트 도메인 등록 (`http://localhost:3000`, `https://moabogo.com`).
   - **제품 설정 ➔ 카카오 로그인**: 활성화 ON, Redirect URI 등록:
     - 로컬: `http://localhost:3000/api/v1/auth/oauth/kakao/callback`
     - 운영: `https://moabogo.com/api/v1/auth/oauth/kakao/callback`
   - **동의항목**: `닉네임`(필수), `카카오계정(이메일)`(필수/선택 — 비즈 앱 미전환 시 선택 동의 또는 검수 필요 확인).
   - **보안**: Client Secret 코드 생성 및 활성화 (`KAKAO_CLIENT_SECRET`).
2. **OAuth 엔드포인트 규격**:
   - Authorize: `https://kauth.kakao.com/oauth/authorize` (`response_type=code`, `client_id`, `redirect_uri`, `state`)
   - Token: `POST https://kauth.kakao.com/oauth/token` (`grant_type=authorization_code`, `client_id`, `client_secret`, `redirect_uri`, `code`)
   - Profile: `GET https://kapi.kakao.com/v2/user/me` (`Authorization: Bearer <access_token>`)
   - 매핑: `providerId = String(profile.id)`, `nickname = profile.kakao_account?.profile?.nickname`, `email = profile.kakao_account?.email`.

### 3.2 [2순위] 네이버 로그인 (Naver Login)
1. **개발자 콘솔 사전 조치** ([Naver Developers](https://developers.naver.com)):
   - 애플리케이션 등록 ➔ 사용 API: **네이버 로그인** 선택.
   - 제공 정보 선택: `회원이름`/`별명`, `이메일 주소`(필수/선택).
   - 로그인 오픈 API 서비스 환경: **PC웹 / 모바일웹** 추가, 서비스 URL 및 Callback URL 등록:
     - 로컬: `http://localhost:3000/api/v1/auth/oauth/naver/callback`
     - 운영: `https://moabogo.com/api/v1/auth/oauth/naver/callback`
   - `Client ID` / `Client Secret` 발급 (`NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET`).
   - 주의: 검수 승인 전에는 **개발자/테스터로 등록된 네이버 아이디만** 로그인 가능하므로 콘솔 멤버 관리에 테스트 계정 등록 필요.
2. **OAuth 엔드포인트 규격**:
   - Authorize: `https://nid.naver.com/oauth2.0/authorize` (`response_type=code`, `client_id`, `redirect_uri`, `state` — 네이버는 `state` 필수)
   - Token: `POST https://nid.naver.com/oauth2.0/token` (`grant_type=authorization_code`, `client_id`, `client_secret`, `code`, `state`)
   - Profile: `GET https://openapi.naver.com/v1/nid/me` (`Authorization: Bearer <access_token>`)
   - 매핑: `providerId = profile.response.id`, `nickname = profile.response.nickname || profile.response.name`, `email = profile.response.email`.

### 3.3 [3순위] 구글 로그인 (Google OAuth 2.0 / OIDC)
1. **개발자 콘솔 사전 조치** ([Google Cloud Console](https://console.cloud.google.com)):
   - **API 및 서비스 ➔ OAuth 동의 화면**: 외부(External) 선택, 앱 이름/지원 이메일 입력, 범위(`openid`, `email`, `profile`) 추가. (테스트 상태일 경우 테스트 사용자 이메일 등록 필수)
   - **사용자 인증 정보 ➔ OAuth 클라이언트 ID 만들기**: 유형 `웹 애플리케이션`.
   - 승인된 자바스크립트 원본: `http://localhost:3000`, `https://moabogo.com`.
   - 승인된 리디렉션 URI:
     - 로컬: `http://localhost:3000/api/v1/auth/oauth/google/callback`
     - 운영: `https://moabogo.com/api/v1/auth/oauth/google/callback`
   - `클라이언트 ID` / `보안 비밀번호` 발급 (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`).
2. **OAuth 엔드포인트 규격**:
   - Authorize: `https://accounts.google.com/o/oauth2/v2/auth` (`response_type=code`, `client_id`, `redirect_uri`, `scope=openid email profile`, `state`, `access_type=offline`, `prompt=select_account`)
   - Token: `POST https://oauth2.googleapis.com/token` (`grant_type=authorization_code`, `client_id`, `client_secret`, `redirect_uri`, `code`)
   - Profile: `GET https://www.googleapis.com/oauth2/v3/userinfo` (`Authorization: Bearer <access_token>`)
   - 매핑: `providerId = profile.sub`, `nickname = profile.name`, `email = profile.email`.

---

## 4. 백엔드 DB 정합성 보완 포인트
- `userRepository.ts` `findOrCreateSocialUser`는 현재 `(provider_code, email_text)` 기준으로만 기존 사용자를 조회합니다.
- 소셜 공급자에서 이메일을 미제공하거나 사용자가 소셜 이메일을 변경한 경우에도 동일 사용자로 식별되도록 **`(provider_code, provider_id)` 우선 조회 ➔ 미존재 시 `email_text` 보조 조회** 순으로 보강합니다.
- 콜백에서 프론트엔드로 JWT를 직접 URL 쿼리에 노출하지 않도록, 서버가 **단기 일회성 교환 코드(`oauth_exchange_code`, TTL 60초)** 를 URL 해시/쿼리로 전달하고 프론트엔드가 `POST /api/v1/auth/oauth/exchange`로 JWT 및 오프라인 세션을 안전하게 수령하도록 설계합니다.
