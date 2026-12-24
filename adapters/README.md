# 백엔드 어댑터 구조 (`adapters/`)

이 폴더는 `src/`(재사용 UI 패키지)와 `contracts/v1/`(공통 계약)을 건드리지 않고,
로컬 데모 또는 **Cloudflare(프론트) + Firebase(임시 백엔드)** 환경에 연결하기 위한 어댑터 경계다.

## 폴더 경계

- `src/`: `@hanabok/erp` 패키지로 빌드(`dist/`)되어 `saenuree3` 호스트에 통합되는 UI·어댑터 코드. **Firebase나 `demo/`를 절대 import하지 않는다.**
- `contracts/v1/`: `saenuree3` 호스트와 공유하는 공통 타입·경로 규격.
- `demo/`: 오프라인 시연·테스트용 합성 데이터 및 가상 역할 전환.
- `adapters/`: 실행 앱(`demo/main.tsx`)이 백엔드를 선택해 `src/`에 주입하는 계층.
  - `runtime.ts`: UI 실행 앱이 기대하는 공통 런타임 인터페이스 (`ErpAppRuntime`)
  - `firebase/index.ts`: Firebase Functions HTTPS 엔드포인트를 `HANABOK_API_CONTRACTS.md` 규격으로 연결하는 어댑터
  - `createRuntime.ts`: 환경 변수에 따라 `demo`(기본값) 또는 `firebase` 런타임을 선택

## Cloudflare + Firebase 미리보기 연결 방법

`.env.local`(Git 무시 대상)에 아래 환경 변수를 설정한다. 비밀키·서비스 계정은 저장소에 넣지 않는다.

```env
VITE_BACKEND_MODE=firebase
VITE_FIREBASE_API_BASE_URL=https://<region>-<project>.cloudfunctions.net/<functionName>
```

- 환경 변수가 없으면 기본값(`demo`)으로 동작하므로 `npm run dev`, `npm run build:demo`, `npm run test:browser`는 외부 통신 없이 오프라인으로 통과한다.
- Firebase Functions는 `docs/HANABOK_API_CONTRACTS.md`의 경로(`/api/v1/erp/...`, `/api/eapproval/...`)와 정수 PK·원 단위 정수 금액·권한 검사 규칙을 그대로 맞추면, 추후 `saenuree3` 통합 시 `src/host.ts`로 무변경 교체가 가능하다.
