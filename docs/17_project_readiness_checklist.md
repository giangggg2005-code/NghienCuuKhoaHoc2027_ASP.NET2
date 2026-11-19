# 17. Checklist mức sẵn sàng của dự án

> **Hiện hành 19/11/2026:** Phân biệt code/local tests với production. Học vụ đã triển khai, chi tiết ở docs/30. Gmail chưa xác minh vì thiếu credentials; NAT/TURN và quyền Drive cần kiểm ở môi trường triển khai. Không seed Dev/admin/password mặc định. Xem [30 — Triển khai theo Word](30_role_workflows_implementation.md) và [31 — Nguồn yêu cầu](31_user_functional_requirements_source.md). Baseline có ngày cũ phía dưới giữ để truy vết lịch sử.

> **Cập nhật 14/11/2026:** Readiness riêng cho bản nâng cấp local ở docs/28: build/check, 8+31 test và UI/MCP đạt; không đánh dấu toàn bộ checklist MVP/production cũ đã xong. [Bản triển khai, API và kiểm chứng](28_enhancement_implementation_and_operations.md).

**Stack hiện hành 06/11/2026: ReactJS + Node.js/Express theo yêu cầu người dùng và ADR-014.** Các ví dụ/công nghệ/lệnh .NET, EF, Identity, Razor hoặc IIS trong baseline bên dưới là lịch sử, không dùng làm hướng dẫn chạy hiện tại. Xem [09 — Source](09_codebase_structure.md), [24 — Setup](24_frontend_backend_setup.md). Quy tắc nghiệp vụ/bảo mật độc lập framework vẫn phải giữ.

**Cập nhật kỹ thuật 06/11/2026:** đã có frontend React, nền backend Web API và MCP phát triển tách riêng; xem [24](24_frontend_backend_setup.md). Backend chưa có DB/auth/nghiệp vụ, không đồng nghĩa các milestone, 56 TC thiết kế hoặc checklist production dưới đây đã PASS.

[PROPOSED] Checklist này phân biệt **hồ sơ thiết kế**, **phần mềm** và **vận hành thực tế**. Chưa có code ứng dụng hoặc kết quả test/deployment. DONE ở một dòng tài liệu không có nghĩa phần mềm đã hoàn thành. Mọi điểm cần giảng viên xác nhận ở [20](20_open_questions.md); kiểm tra bộ hồ sơ cuối cùng ở [21](21_cross_document_review.md).

## 1. Quy ước trạng thái và bằng chứng

| Trạng thái | Ý nghĩa |
|---|---|
| NOT STARTED | Chưa thực hiện; có thể đã có kế hoạch nhưng chưa có sản phẩm/bằng chứng của việc đó |
| IN PROGRESS | Đang làm hoặc đã có bản nháp, còn kiểm tra/đối chiếu cần hoàn tất |
| BLOCKED | Một mục cụ thể thiếu nguồn, quyết định hoặc điều kiện để được xác nhận; không đồng nghĩa toàn bộ dự án phải dừng |
| DONE | Hoàn thành đúng mục đang xét và có bằng chứng kiểm chứng được |
| NOT APPLICABLE | Không thuộc phạm vi hiện tại, có giải thích; không dùng để che việc chưa làm |

Chỉ đổi trạng thái khi thêm evidence: đường dẫn/commit, TestRunId, biên bản người duyệt hoặc deployment/restore record có thật. Người cập nhật và ngày thực hiện phải được ghi khi chuyển sang bước triển khai. Các vai trò ở bảng là người chịu trách nhiệm **đề xuất**, chưa phải phân công nhân sự UEF.

## 2. M0 — nguồn, phạm vi và thiết kế

| Mục | Trạng thái hiện tại | Bằng chứng/điều kiện hoàn tất | Phụ trách đề xuất |
|---|---|---|---|
| Đọc yêu cầu trong file hướng dẫn UTF8 | DONE | [File nguồn](Codex_Prompt_Tai_Lieu_Project_Design_UEF.md) đã được đọc; dùng phần chép lại trong file | BA |
| Đối chiếu ảnh gốc và master prompt riêng | BLOCKED | Không có hai nguồn trong workspace đã kiểm tra; chưa tuyên bố đã đọc; cần nguồn để xác minh trực tiếp, không chặn bản thiết kế hiện có | BA/giảng viên |
| Bảo toàn nguồn hiện hữu, chỉ tạo tài liệu | DONE | Các đầu ra của nhiệm vụ là Markdown; không scaffold app, cài package hoặc chạy server | Technical lead |
| Đủ README và 18 file 00–17 không rỗng | DONE | Đã inventory file thực tế, không rỗng; bằng chứng kiểm tra hồ sơ ở [21](21_cross_document_review.md) | Technical writer |
| Đối chiếu IDs, links, trạng thái, RBAC và Mermaid tĩnh | DONE | Đã kiểm tra JSON/links/ID và rà soát chéo theo [21](21_cross_document_review.md); đây là kiểm tra tài liệu | QA/architect |
| Render Mermaid bằng parser/renderer | NOT STARTED | Module renderer chưa có; mới kiểm tĩnh, không nhận đã render | QA/architect |
| Kế hoạch validation/test/security | DONE | [07](07_experiment_and_evaluation.md), [11](11_testing_strategy.md), [14](14_security_privacy_and_responsible_ai.md) đã có nội dung; đây là **thiết kế**, chưa chạy test | QA |
| Nhóm 3–5, duyệt nhóm, số đề tài, quyền archive đã được chủ nghiệp vụ duyệt | NOT STARTED | Chữ xác nhận/biên bản cho RULE-01–04/19; hiện còn PROPOSED | Giảng viên/BA |
| Rubric, công thức, người Finalized/Published và correction được duyệt | NOT STARTED | Quyết định tại [05](05_ai_model_design.md), không sử dụng hệ số SAMPLE làm quy chế | Giảng viên |
| Survey privacy, minAggregateCount, raw-response và retention được duyệt | NOT STARTED | Cấu hình/biên bản theo [14](14_security_privacy_and_responsible_ai.md) và [20](20_open_questions.md) | Chủ dữ liệu |
| Chốt kiến trúc và ADR cho bước code | NOT STARTED | Các ADR phải chuyển từ proposed/pending có người duyệt, ngày và lý do | Technical lead |

Mục “bảo toàn nguồn” áp dụng cho công việc soạn hồ sơ đã thực hiện, không thay kiểm tra toàn bộ thay đổi cuối; nếu phát hiện đầu ra ngoài Markdown thì phải mở lại và sửa.

## 3. M1–M5 — phát triển theo module

| Mốc / hạng mục | Trạng thái hiện tại | Điều kiện DONE và bằng chứng cần có |
|---|---|---|
| M1 — Môi trường .NET/SQL/secrets và solution | NOT STARTED | Chốt phiên bản qua nguồn chính thức, tạo solution đúng ADR, build được, cấu hình không có secret trong repo |
| M1 — Schema/Identity/enrollment/policies | NOT STARTED | Migration được review, DB SQL Server hoạt động, TC-001–004 và ca ownership liên quan PASS có TestRunId |
| M2 — Topic/group/invitation | NOT STARTED | TC-005–010/049 PASS; Draft1–5, Instructor duyệt Active3–5, membership/capacity đúng dưới race |
| M3 — Plan/milestone/task | NOT STARTED | TC-011–014/050–051 PASS; phân công đúng nhóm, rowversion409, tính progress/overdue đúng |
| M3 — Report/version/feedback | NOT STARTED | TC-015–018 PASS; snapshot bất biến, yêu cầu sửa tạo phiên bản mới, Reviewer đúng assignment |
| M3 — Evidence/private storage | NOT STARTED | TC-019–020/045 PASS; Quarantined/Clean/Rejected, policy download và quota, reconciliation được chứng minh |
| M4 — Rubric/evaluation/publication | NOT STARTED | TC-021–024/046/048 PASS; điểm SAMPLE7.90, raw/rounding đúng, snapshot và thay thế Published atomic |
| M4 — Contribution | NOT STARTED | TC-025–026 PASS; cấm tự chấm/duplicate, peer tham khảo, Instructor duyệt và publish C |
| M4 — Survey/invitation/response | NOT STARTED | TC-027–030/047 PASS; leader Draft, Instructor Open; một phản hồi/invite; anonymous không FK định danh |
| M5 — Dashboard/audit | NOT STARTED | TC-031–034 PASS; progress62.50 SAMPLE, no-tasknull, không lộ điểm/aggregate ngoài scope; audit đồng commit |
| Sau MVP — Export/notification | NOT STARTED | Chỉ triển khai khi được duyệt riêng, TC-037–040 theo phạm vi; không âm thầm bật trong MVP |

Không có milestone code nào được đánh dấu DONE chỉ vì tài liệu cùng tên đã tồn tại. Ước lượng/phụ thuộc và DoD chi tiết ở [10](10_implementation_roadmap.md).

## 4. M6 — kiểm chứng và nghiệm thu

| Hạng mục | Trạng thái hiện tại | Điều kiện DONE |
|---|---|---|
| Unit/integration/API/E2E theo phạm vi MVP | NOT STARTED | Kết quả thực thi và evidence cho các TC áp dụng; lỗi được xử lý hoặc chấp thuận theo mức độ |
| Security: IDOR/CSRF/XSS/injection/mass assignment/upload | NOT STARTED | TC-041–045/056 PASS; không còn lỗi lộ/mất dữ liệu, quyền đúng cả list/detail/file/dashboard |
| Độ đúng điểm/race/thời gian | NOT STARTED | TC-046/048–051 PASS trên SQL Server; score raw/display không lệch oracle |
| Privacy/retention và phản hồi khảo sát | NOT STARTED | TC-047/055 PASS, privacy notice và cấu hình được duyệt, SAMPLE4 dưới threshold5 bị che khi áp dụng |
| Performance và dữ liệu đo | NOT STARTED | TC-052 có số liệu thực theo [07](07_experiment_and_evaluation.md), môi trường và tải được ghi rõ |
| Usability/accessibility/UAT | NOT STARTED | TC-053 và kịch bản UAT có biên bản thật, giảng viên/sinh viên xác nhận |
| Quyết định release theo lỗi/rủi ro còn lại | NOT STARTED | Không lỗi critical/high chưa xử lý; trường hợp chấp nhận rủi ro có người chịu trách nhiệm cụ thể |

## 5. M7 — triển khai và vận hành

| Hạng mục | Trạng thái hiện tại | Điều kiện DONE |
|---|---|---|
| Hạ tầng staging/production và phân quyền operator | NOT STARTED | Danh mục môi trường, account/service permission, TLS/secrets và monitoring được kiểm tra |
| CI/CD, migration, rollback | NOT STARTED | Pipeline thật đã chạy staging; migration/rollback phù hợp thay đổi schema có evidence |
| Backup/restore DB + evidence + keys | NOT STARTED | TC-035–036/054 PASS, restore cách ly thật, checkpoint nhất quán; không chỉ có lịch backup |
| Xác nhận RPO/RTO, retention và người trực vận hành | NOT STARTED | Chủ vận hành duyệt giá trị và trách nhiệm; đạt bằng diễn tập theo [12](12_deployment_and_mlops.md) |
| Runbook và xử lý sự cố | NOT STARTED | [15](15_troubleshooting_and_operations.md) được diễn tập; log không có bí mật; kênh và người phản hồi xác nhận |
| Pilot và production release | NOT STARTED | Đủ các gate trước, quyết định Go có chữ xác nhận; release record có build/môi trường/ngày thật |

[NOT APPLICABLE] ML training, train/validation/test split, model registry, inference benchmark, MLOps và AI automated grading trong MVP. Đây là lựa chọn phạm vi có lý do tại [05](05_ai_model_design.md), không phải công việc đang bỏ dở.

## 6. Cổng chuyển sang triển khai code

Có thể duyệt thiết kế từng module sau khi đã chốt các câu hỏi ảnh hưởng module đó; không cần giả vờ mọi đề xuất đã được UEF xác nhận. Tuy nhiên không đưa dữ liệu thật hoặc công bố điểm chính thức khi quyền, công thức, privacy và vận hành còn chưa được duyệt.

Thứ tự dự kiến: M0 xác nhận → M1 database/auth → M2 nhóm/đề tài → M3 task/report/file → M4 rubric/contribution/survey → M5 dashboard → M6 verification/UAT → M7 pilot/deploy. Trạng thái toàn dự án hiện tại: **hồ sơ đã soạn và kiểm tra tài liệu, chờ duyệt nghiệp vụ; phát triển và vận hành NOT STARTED**.
