# 05 — Engine tính điểm theo rubric và AI phân loại bình chọn

> Cập nhật 23/11/2026: menu ngang mở rộng và cảnh báo sớm theo kế hoạch đã triển khai theo [42 — luồng, thuật toán, quyền và API](42_header_navigation_and_early_progress.md). Đây là bổ sung mới; giới hạn AI/notifications trong baseline cũ phía dưới không thay hiện trạng mới.

**Tổng quan và checklist AI 21/11/2026:** Menu ngang theo vai trò, trung tâm công việc và checklist riêng cho người được giao; schema 018. [Luồng và hợp đồng](40_work_center_and_horizontal_menu.md).

[IMPLEMENTED 21/11/2026] AI phân loại mục đích bình chọn bằng mô hình Naive Bayes cục bộ, theo yêu cầu mới; kiến trúc, 76 câu huấn luyện, ngưỡng từ chối và đánh giá 14/16 câu giữ riêng xem [39](39_group_chat_and_ai_polls.md). AI không tham gia chấm điểm. Phần engine rubric dưới đây vẫn xác định, không dùng ML/LLM. [SOURCE] Đề bài ban đầu không yêu cầu AI; chủ dự án đã bổ sung riêng trợ lý bình chọn ngày 21/11/2026. Không dùng dự đoán để suy ra điểm, mức đóng góp hoặc tính trung thực của sinh viên.

[PROPOSED] Phần thay thế là engine xác định: cùng dữ liệu đầu vào đã đóng băng, cùng cấu hình và cùng phiên bản quy tắc phải cho cùng kết quả. Liên kết: [yêu cầu](01_requirements.md), [dữ liệu](06_dataset_and_data_pipeline.md), [hợp đồng](13_api_and_interface_contracts.md), [kiểm thử](11_testing_strategy.md).

## 1. Đầu vào và quyền xử lý

| Đầu vào | Ràng buộc đề xuất | Quyền |
|---|---|---|
| Rubrics, RubricCriteria | Rubric Active; đúng offering, TargetType; phiên bản bất biến; trọng số tổng bằng 1 | Instructor phụ trách tạo và kích hoạt |
| CriterionScores | Mỗi tiêu chí đúng một điểm; decimal; 0 ≤ Score ≤ MaxScore | Instructor phụ trách chấm |
| MembershipSnapshotJson | Thành viên tại thời điểm Finalized, không lấy danh sách nhóm hiện tại khi đọc lại | Server tạo, người dùng không tự gửi |
| ContributionReviews | Peer chỉ là dữ kiện tham khảo; C do Instructor chấm/duyệt, 0–10 | Không cho peer tự chốt điểm học phần |
| CourseOfferings.GradingConfigJson | Trọng số G/I/C được xác nhận; cấu hình có version và người duyệt | Instructor đề xuất; thẩm quyền phê duyệt cần xác nhận |
| Evaluation/FinalResultSnapshots | Snapshot rubric, raw score, công thức, phiên bản, lý do điều chỉnh | Server ghi; chỉ Instructor phụ trách công bố |

[NEEDS CONFIRMATION] Thẩm quyền cuối cùng về điểm, thành phần, trọng số, chu kỳ đánh giá và quy trình khiếu nại. Mặc định thiết kế giao quyền finalization/publication cho Instructor của học phần (RULE-10); Reviewer chỉ nhận xét; Admin không có quyền đọc/chỉnh điểm mặc định.

## 2. Chuẩn hóa rubric — RULE-08, RULE-09

[PROPOSED] Mỗi tiêu chí có MaxScore > 0, Weight trong (0,1], Position duy nhất trong một rubric. Tất cả điểm dùng decimal, không dùng float/double. Lưu Score, MaxScore bằng decimal(9,4), Weight decimal(9,6). Tổng trọng số phải bằng đúng 1.000000; không dùng sai số float để chấp nhận cấu hình thiếu trọng số.

Với n tiêu chí:

- rᵢ = Scoreᵢ / MaxScoreᵢ.
- InternalRubricScore = 10 × Σ(Weightᵢ × rᵢ), tính bằng decimal.
- RawRubricScore = Round(InternalRubricScore, 9, MidpointRounding.AwayFromZero), giá trị raw chuẩn hóa lưu decimal(19,9).
- DisplayRubricScore = Round(RawRubricScore, 2, MidpointRounding.AwayFromZero).
- Dùng RawRubricScore chuẩn hóa 9 số để tính tiếp; không dùng điểm hiển thị 2 số để tính F. Mỗi kết quả hiển thị chỉ làm tròn 2 số một lần; không làm tròn 2 số ở các thành phần.
- F cũng chuẩn hóa raw 9 số AwayFromZero rồi mới tính display 2 số cùng mode. Ví dụ biên: internal 7.8949999995 → raw 7.895000000 → display 7.90. Đây là quy ước tính được đề xuất, cần được duyệt và áp dụng giống nhau ở engine, DB và oracle.

Không tự quy điểm thiếu thành 0, không tự sửa Weight và không tự co giãn MaxScore. Nếu thiếu một tiêu chí, sai phiên bản hoặc dữ liệu vượt miền, giữ Draft và trả 422. Thay đổi tiêu chí phải tạo rubric version mới; đánh giá cũ giữ snapshot. Rubric Retired vẫn dùng để đọc lại lịch sử, không mở lần chấm mới.

## 3. Ví dụ SAMPLE tính tay

**Toàn bộ tỷ lệ và điểm sau là ví dụ, không phải trọng số của UEF.**

Rubric RUB-SAMPLE-01, TargetType=Group, Version=1:

| Criterion | Nội dung SAMPLE | MaxScore | Weight | Score | Thành phần chuẩn hóa |
|---|---|---:|---:|---:|---:|
| CRI-SAMPLE-01 | Quy trình và minh chứng | 10 | 0.40 | 8 | 3.20 |
| CRI-SAMPLE-02 | Sản phẩm và kết quả khảo sát | 10 | 0.35 | 7 | 2.45 |
| CRI-SAMPLE-03 | Báo cáo và phản hồi | 10 | 0.25 | 9 | 2.25 |
| Tổng | | | 1.00 | | **7.90** |

Ví dụ kiểm tra làm tròn độc lập: 4.125 → 4.13; 7.904 → 7.90. Không làm tròn từng thành phần trước khi cộng. TC-021/022 kiểm tra rubric, TC-023/024 kiểm tra công bố; các case tính số chi tiết ở 11.

## 4. Đóng góp cá nhân và tổng hợp học phần — RULE-11, RULE-20

[PROPOSED] ContributionReviews có Kind=Peer hoặc Instructor, một round xác định trong học phần/nhóm. Cấm tự chấm ở MVP. Mỗi bộ (GroupId, RoundCode, ReviewerUserId, SubjectUserId, Kind) chỉ có một bản ghi hiện hành; chỉnh khi cửa sổ còn mở cập nhật cùng bản ghi bằng rowversion. Peer review không được hiển thị nguyên văn hoặc danh tính cho các thành viên khác. Giá trị trung bình peer chỉ gợi ý cho Instructor; không tự động chuyển thành điểm C.

C là điểm đóng góp do Instructor phụ trách xác nhận. Sinh viên chỉ thấy C của mình sau PublishedAt; trưởng nhóm không được xem C của người khác. Báo cáo dashboard học phần có thể hiển thị các cột G (rubric nhóm), I (rubric cá nhân nếu sử dụng) và C riêng biệt.

[NEEDS CONFIRMATION] Không có công thức điểm học phần chính thức trong nguồn. Mặc định GradingConfigJson.enabled=false: tổng hợp kết quả là bảng trạng thái, G/I/C đã công bố, không tự tạo “điểm học phần”. Nếu bật công thức sau phê duyệt, thiết kế dùng F = αG + βI + γC, với α+β+γ=1, tất cả trọng số không âm. Thành phần có trọng số 0 được bỏ qua; thành phần có trọng số dương mà thiếu dữ liệu phải chặn công bố, không tự gán 0.

Ví dụ **SAMPLE**, α=0.70, β=0, γ=0.30, G raw=7.9:

| Sinh viên giả lập | C do Instructor duyệt | F raw | F hiển thị |
|---|---:|---:|---:|
| SV-SAMPLE-01 | 8.5 | 8.08 | 8.08 |
| SV-SAMPLE-02 | 8.0 | 7.93 | 7.93 |
| SV-SAMPLE-03 | 7.5 | 7.78 | 7.78 |
| SV-SAMPLE-04 | 9.0 | 8.23 | 8.23 |

Đây không phải chính sách đánh giá hay tài khoản thật. Nếu bật công thức, FinalResultSnapshots lưu phiên bản công thức, raw/display score, nguồn evaluation/contribution, người duyệt, thời gian và revision; không tính lại lịch sử từ dữ liệu đang thay đổi.

## 5. Vòng đời và ranh giới công bố

[PROPOSED] State machine duy nhất cho Evaluations:

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> Finalized: Instructor kiem tra du lieu va dong bang
    Finalized --> Published: Instructor cong bo
    Finalized --> Superseded: Tao revision thay the truoc cong bo
    Published --> Superseded: Cong bo revision moi trong cung transaction
    Superseded --> [*]
```

| Thao tác | Điều kiện | Kết quả bất biến |
|---|---|---|
| Lưu nháp | Đúng offering, đúng target/rubric, rowversion khớp | Draft; chưa cho sinh viên đọc |
| Finalize | Tất cả tiêu chí đủ, Weight=1, membership/scope hợp lệ | Snapshot rubric, thành viên, raw/display; audit cùng transaction |
| Publish | Finalized, Instructor còn quyền, dữ liệu snapshot hợp lệ | PublishedAt/By; sinh viên được xem đúng đối tượng |
| Sửa sau Finalized | Có lý do, tạo Revision+1 Draft | Bản Finalized cũ Superseded; chưa có điểm công bố thì vẫn chưa hiện |
| Sửa sau Published | Có lý do, tạo Revision+1 Draft | Bản Published cũ tiếp tục hiển thị đến khi bản mới công bố |
| Công bố bản thay thế | Bản mới Finalized; expected version của bản đang Published khớp | Cũ Superseded, mới Published và audit atomic |

Unique filtered index bảo đảm tối đa một bản Published cho cùng offering, rubric family và đối tượng. Revision bắt đầu từ 1; server cấp revision trong transaction. Không cho chỉnh CriterionScores của bản Finalized/Published/Superseded. Instructor không được công bố thay đổi bằng cách sửa trực tiếp DB; quy trình vận hành cần dùng action có audit.

## 6. Hợp đồng engine và lỗi

Đầu vào nội bộ gồm EvaluationId, ExpectedRowVersion, actor đã xác thực và rubric snapshot. Không nhận RawScore/DisplayScore từ client làm kết quả có thẩm quyền.

| Điều kiện | Mã | Hành vi |
|---|---|---|
| Thiếu/sai điểm hoặc trọng số | RUBRIC_INVALID, SCORE_INCOMPLETE | 422; giữ Draft; chỉ ra tiêu chí cần sửa |
| Không đúng Instructor/offering | RESOURCE_NOT_FOUND | 404 khi tài nguyên ngoài scope; không tiết lộ điểm |
| Request cũ | CONCURRENCY_CONFLICT | 409; tải lại và so sánh |
| Sai trạng thái | INVALID_STATE | 409; không ghi một phần |
| Cấu hình F chưa duyệt | GRADING_CONFIG_UNCONFIRMED | 422 khi yêu cầu công bố F |
| Thành phần F thiếu | RESULT_INPUT_MISSING | 422; trả danh sách thiếu chỉ cho Instructor |
| Công bố lặp cùng Idempotency-Key | Kết quả cũ | Trả lại response thành công đã ghi, không tạo revision/audit lần hai |

[PROPOSED] Transaction boundary bao trùm kiểm tra trạng thái, ghi snapshot, đổi publication, audit và lưu kết quả idempotency. Lỗi audit/storage DB làm rollback. Không gửi nội dung điểm vào log HTTP/APM. Phiên bản engine nằm trong snapshot để truy nguyên.

## 7. Tiêu chí nghiệm thu và giới hạn

- Người chấm lại cùng đầu vào phải nhận cùng raw/display score; kiểm bằng ví dụ tính tay và case có ngưỡng làm tròn.
- Hai yêu cầu publish cạnh tranh chỉ được có một Published revision hiện hành.
- API, UI, dashboard và cache đều phải ẩn bản Draft/Finalized trước sinh viên; peer feedback không tự xuất hiện trong gradebook.
- Thay rubric, nhóm hoặc công thức sau công bố không đổi điểm lịch sử.
- TC-025/026 kiểm tra đóng góp; TC-031/032 kiểm tra dashboard; [11](11_testing_strategy.md) mô tả đầy đủ.
- [ASSUMPTION] MVP chưa xử lý phúc khảo nhiều cấp; yêu cầu này cần bổ sung trước vận hành nếu học phần cần.

## 8. Future Enhancements (optional)

[PROPOSED] Có thể nghiên cứu AI hỗ trợ tóm tắt phản hồi sau khi có nhu cầu, đánh giá privacy, cơ chế người dùng kiểm tra và nguồn dữ liệu được cho phép. Không tự chấm, không suy ra hành vi vi phạm và không đưa thông tin sinh viên sang bên thứ ba trong thiết kế MVP. Mọi training/dataset/MLOps cần đề xuất riêng, không phải phần còn thiếu của hồ sơ này.
