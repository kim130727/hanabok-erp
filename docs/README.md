# 하나복 ERP 기술 문서

[저장소 안내](../README.md) · [향후 개발](../todo/README.md)

전자결재·지출·지급 화면은 [패키지](../src/index.ts)에서 제공한다. [호스트 연결](../src/host.ts)과 [독립 실행 어댑터](../adapters/README.md)를 구분한다. 공용 포털 통합은 hanabok-os가 맡는다. 결정 기록의 초기 Django 구성은 이관 배경이다.

## 설계와 검증

- [여러 교회가 함께 쓸 수 있는 예산·재정 기능 검토](CHURCH_FINANCE_REVIEW.md)
- [아키텍처 결정 기록 (`DECISIONS.md` — ADR)](DECISIONS.md)
- [하나복 전자결재 & ERP — OS MCP·에이전트 연동 기술명세서 v1.0](ERP_MCP_AGENT_SPEC.md)
- [하나복 ERP v0.1.0 기능 보존 검증표](FEATURE_PARITY.md)
- [하나복 ERP v0.1.0 이관 목록](MIGRATION_INVENTORY.md)
- [오픈소스 참조 저장소 분석 및 관리 문서](OPEN_SOURCE_REFERENCES.md)

## [이전 설계와 이관 자료](archive/README.md)

초기 통합 플랫폼을 기준으로 작성한 기록이다. 당시 완료 표기와 배포 경로는 현재 제품의 동작을 보장하지 않는다.
