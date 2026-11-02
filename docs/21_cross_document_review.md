# 21 — Biên bản rà soát chéo và kiểm tra hồ sơ

Ngày lập: **02/11/2026**, theo múi giờ phía người dùng Asia/Saigon. Phạm vi là các tài liệu do nhiệm vụ này tạo: README, 18 file 00–17 và hai tài liệu bổ trợ 20/21. Không phải biên bản nghiệm thu phần mềm, kiểm toán bảo mật hoặc phê duyệt của UEF.

## 1. Đầu ra thực tế và nguồn

Đã soạn và ghi **21 file Markdown mới**: README + 18 file bắt buộc + 2 tài liệu bổ trợ. File prompt có sẵn được giữ làm nguồn, không tính vào 21 đầu ra. Các thư mục khác của workspace không nằm trong phạm vi hồ sơ và không được dùng để suy ra đã triển khai ứng dụng.

Cây hồ sơ, không hiển thị .git và các thư mục ngoài nhiệm vụ:

```text
NghienCuuKhoaHoc2027/
├── README.md
└── docs/
    ├── Codex_Prompt_Tai_Lieu_Project_Design_UEF.md  (nguồn có sẵn)
    ├── 00_project_overview.md
    ├── 01_requirements.md
    ├── 02_feasibility_study.md
    ├── 03_research_and_references.md
    ├── 04_system_architecture.md
    ├── 05_ai_model_design.md
    ├── 06_dataset_and_data_pipeline.md
    ├── 07_experiment_and_evaluation.md
    ├── 08_environment_and_setup.md
    ├── 09_codebase_structure.md
    ├── 10_implementation_roadmap.md
    ├── 11_testing_strategy.md
    ├── 12_deployment_and_mlops.md
    ├── 13_api_and_interface_contracts.md
    ├── 14_security_privacy_and_responsible_ai.md
    ├── 15_troubleshooting_and_operations.md
    ├── 16_architecture_decision_records.md
    ├── 17_project_readiness_checklist.md
    ├── 20_open_questions.md
    └── 21_cross_document_review.md
```

[SOURCE] Đã đọc toàn bộ file prompt bằng UTF-8. Không tìm thấy ảnh đề bài hoặc master prompt riêng khi kiểm tra nguồn; không tuyên bố đã đối chiếu ảnh trực tiếp. Nội dung [SOURCE] là nội dung đã được chép trong prompt. Giới hạn này và thứ tự ưu tiên nguồn ở [00](00_project_overview.md).

## 2. Phương pháp và kết quả kiểm tra tài liệu

Kiểm tra bằng PowerShell và Node đọc file, không cài package hoặc tạo ứng dụng. Script kiểm tra được chạy trực tiếp trong phiên, không đưa thành mã ứng dụng hoặc bộ test giả trong repository.

| Kiểm tra | Kết quả của bộ hồ sơ | Phạm vi/giới hạn |
|---|---|---|
| Inventory README + 00–17 | PASS — đủ18 file bắt buộc và README, không file rỗng | Hai file20/21 bổ trợ; prompt gốc được giữ riêng |
| UTF-8 | PASS — đọc được tiếng Việt, không có ký tự thay thế U+FFFD trong đầu ra | Không phải công cụ kiểm tra ngữ pháp tự động đầy đủ |
| Markdown links tương đối | PASS — các đích file được tham chiếu tồn tại | Kiểm link tới file; chưa kiểm toàn bộ anchor do renderer sinh |
| JSON mẫu | PASS —14 code block JSON parse được | Không đồng nghĩa request đã được API thật chấp nhận |
| Code fences | PASS — cặp mở/đóng cân bằng | Không thay Markdown linter đầy đủ |
| Mermaid | PASS kiểm tra tĩnh —18 code block, loại biểu đồ, cấu trúc và references đã rà | Chưa render hoặc dùng Mermaid parser; module mermaid không có trong môi trường kiểm tra |
| ID tham chiếu | PASS —5 BR,20 FR,7 NFR,20 RULE,20 UC,20 API family,20 UI,56 TC,12 ADR | Kiểm ID tồn tại; không suy ra đã thực thi use case/test |
| Requirement traceability | PASS rà thủ công bảng20FR và liên kết BR/NFR ở01 | Gồm UC→Entity→UI→API/Action→TC→Milestone |
| Phạm vi thay đổi nhiệm vụ | PASS — đầu ra nhiệm vụ là Markdown được liệt kê ở trên | Không scaffold, migrations, package restore, server hoặc triển khai ứng dụng trong nhiệm vụ |
| Test/deployment/benchmark ứng dụng | NOT STARTED |56 TC là thiết kế, không phải56 test PASS |
| Mermaid render | NOT STARTED | Chỉ thực hiện khi có renderer được cho phép; không cài dependency trong đợt documentation này |

Các bước kiểm tra link/JSON/ID và inventory được chạy lại sau khi ghi biên bản và cập nhật checklist. Nếu phát hiện lỗi mới, phải sửa và cập nhật bảng; không dùng chữ PASS như bằng chứng người có thẩm quyền đã duyệt thiết kế.

Các alias C1/I1/G1/S1–S4 ở07/11 là tên ngắn của kịch bản SAMPLE PD-SAMPLE-01/GV-SAMPLE-01/GRP-SAMPLE-01/SV-SAMPLE-01–04 ở06. C2/G2/I2/S5 chỉ là fixture đối chứng quyền, không phải dữ liệu UEF.

## 3. Vấn đề phát hiện và xử lý

| Mã review | File đối chiếu | Mức độ | Vấn đề được phát hiện | Kết quả xử lý |
|---|---|---|---|---|
| REVIEW-01 | 01/04/11/13/14 | High | Có chỗ cho leader kích hoạt nhóm trực tiếp | Đã thống nhất Instructor duyệt Active3–5; leader chỉ tạo Draft/đề nghị |
| REVIEW-02 | 01/11/13 | Medium | Invalid group size được gán409/422 khác nhau | Đã chuẩn422 GROUP_SIZE_INVALID; race/full409 GROUP_FULL |
| REVIEW-03 | 01/06/13/14 | High | Quyền Reviewer đọc điểm/dashboard chưa nhất quán | Đã deny rubric/grades/contribution/dashboard mặc định; chỉ nội dung nhóm được ReviewerAssignments giao và Comment |
| REVIEW-04 | 01/06/11/13/14 | High | Quyền sửa task/report được mô tả quá rộng | Leader giao task/sửa Draft report; assignee cập nhật own progress; leader/Instructor chỉ reopenDone/cancel theo lý do |
| REVIEW-05 | 01/06/11/13 | Medium | Status report bị gán cho từng version | Đã dùng ProgressReports.Status; version nội dung bất biến sau SubmittedAt; revision tạo version mới |
| REVIEW-06 | 05/06/07/11/13 | High | Chưa rõ raw precision và sửa điểm Published | Đã chuẩn raw9 AwayFromZero, display2 từ raw; bản Published cũ giữ đến atomic replacement |
| REVIEW-07 | 04/06/11/13/14 | High | Survey có cả cookie-session và capability header | Đã thống nhất Authorization SurveyToken; cookie-auth vẫn yêu cầu CSRF; không token query/path |
| REVIEW-08 | 06/11/13/14 | High | Idempotency metadata có thể liên kết response ẩn danh | Đã bắt ResourceId=NULL cho anonymous operation; receipt khôngresponseId; không log raw token/body |
| REVIEW-09 | 04/06/11/13/14 | Medium | Khác tên UsedAt/UserId, khác audience mode | Đã thống nhất ConsumedAt, RespondentUserId, Identified/Anonymous |
| REVIEW-10 | 04/06/08/11/13/14 | Medium | Quota/type/scan status và async upload khác nhau | Đã chuẩn PDF/PNG/JPEG,20MiB/file100MiB/group đề xuất, Quarantined/Clean/Rejected,202 và409/503 |
| REVIEW-11 | 06/07/11/13/14 | High | Che aggregate chưa phân biệt actor, có thể lộ response nhỏ | Student/leader aggregate dưới5 bị che; Instructor chỉ quyền count trong scope; raw-response policy vẫn cần duyệt |
| REVIEW-12 | 01/06/11/13 | Medium | Task Blocked→Done trực tiếp và biên phần trăm mơ hồ | Đã qua InProgress trướcDone; Todo0, InProgress/Blocked0..99, Done100, Cancelled loại thống kê |
| REVIEW-13 | 06/13 | Medium | Thiếu action quản lý ReviewerAssignments và ReportPeriods | Đã thêm vào API-002/API-008, có scope và validation tương ứng |
| REVIEW-14 | 06/13/14 | Medium | Student đọc tiêu chí rubric chưa có hợp đồng rõ | Active công khai tiêu chí trong offering; Draft không công khai; lịch sử dùng snapshot đúng quyền |
| REVIEW-15 | README/08/16/17/21 | Low | Liên kết21 chưa tồn tại trong lúc các tài liệu được tạo song song | Đã tạo biên bản này và kiểm lại links toàn bộ bộ hồ sơ |
| REVIEW-16 | 00/03/17/20 | High về xác minh nguồn | Thiếu ảnh/master gốc; chính sách thực tế chưa được cung cấp | OPEN — đã ghi giới hạn; tiếp tục thiết kế theo bản chép, không tự gán quy định chính thức |
| REVIEW-17 | 03/08/16 | Medium trước code | Chưa pin dependency patch và xác minh hạ tầng/license production | OPEN — VERIFY ởM1; giữ .NET10/EF10 là phương án đã tra nguồn, chưa tạo packages |

Mức độ ở đây đánh giá sai lệch thiết kế tiềm tàng, không có nghĩa đã phát hiện lỗ hổng trong một ứng dụng đang chạy. Các vấn đề OPEN là quyết định/bằng chứng còn thiếu được công khai, không phải placeholder bỏ trống.

## 4. Những điểm phải xác nhận trước khi áp dụng

[NEEDS CONFIRMATION] Theo15 câu hỏi ở [20](20_open_questions.md):

- Mốc khóa nhóm, chính sách rời/đổi leader, một topic bao nhiêu nhóm; không tự nới giới hạn3–5.
- Rubric/thang/trọng số, người chốt/công bố, cách điều chỉnh và việc có bật công thức F. Mặc định chỉ tổng hợp G/I/C đã công bố riêng.
- Chu kỳ, deadline và cách nhận bài muộn; cơ chế sửa báo cáo sau duyệt.
- Ai tạo/mở khảo sát, privacy mode, ngưỡng chia sẻ aggregate, quyền raw-response, notice và retention.
- Kho file, định dạng/quota, cơ chế scan; hạ tầng, license, version pins, RPO/RTO và người vận hành.
- Phạm vi xuất báo cáo/thông báo giai đoạn sau; AI không thuộc MVP.

Không có quy tắc nào ở danh sách này được coi là đã được UEF phê duyệt chỉ vì đã có ADR hoặc test thiết kế.

## 5. Thứ tự triển khai sau duyệt

M0 xác nhận yêu cầu → M1 database/Identity/scoped authorization → M2 nhóm/đề tài/invitation → M3 plan/task/report/evidence → M4 rubric/contribution/survey → M5 dashboard/audit → M6 security/performance/UAT → M7 staging/backup-restore/pilot/deployment.

Phụ thuộc và DoD tại [10](10_implementation_roadmap.md); điều kiện Go/No-go tại [02](02_feasibility_study.md). Các hạng mục phần mềm trong [17](17_project_readiness_checklist.md) vẫn **NOT STARTED**. Hồ sơ đã soạn và được kiểm tra tài liệu; việc duyệt nghiệp vụ, build và nghiệm thu còn ở giai đoạn tiếp theo.
