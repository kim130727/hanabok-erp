# hanabok-erp 작업 원칙

- C:/projects/saenuree3는 읽기 전용이다. 원본의 AGENTS.md와 여기의 docs/archive/HANABOK_ERP_HANDOVER.md, docs/archive/HANABOK_API_CONTRACTS.md, docs/OPEN_SOURCE_REFERENCES.md를 확인한다.
- 기존 화면과 동작을 유지한다. 변경한 기능, 의존성, 근거와 미검증 항목을 docs/MIGRATION_INVENTORY.md 및 docs/FEATURE_PARITY.md에 반영한다.
- src는 재사용 가능한 UI와 호스트 어댑터, demo는 합성 데이터와 역할 전환이다. 운영 번들에서 demo를 가져오지 않는다. contracts/v1 변경은 호스트와 호환성을 확인한다.
- 결재와 금융 업무의 최종 권한, 실제 트랜잭션, 저장, 감사는 호스트 책임이다. Profile 표시값으로 권한을 부여하지 않는다. 지출과 결재의 ID를 구분한다. 첨부와 실제 명부, 비밀값, DB, 운영 설정을 저장소에 넣지 않는다.
- npm.cmd test, npm.cmd run build, npm.cmd run build:demo, npm.cmd run test:browser 및 npm.cmd pack --dry-run을 실행한다. 미실행 시험을 통과로 기록하지 않는다.
- 운영 서비스 연결, 원격 저장소 생성, 게시 및 배포는 별도 요청 전까지 보류한다.
