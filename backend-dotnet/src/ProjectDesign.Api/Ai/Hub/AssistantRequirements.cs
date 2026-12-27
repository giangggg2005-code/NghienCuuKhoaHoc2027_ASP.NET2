namespace ProjectDesign.Api.Ai.Hub;

/// <summary>Một tiêu chí đối chiếu: mã, nhãn hiển thị và từ khoá (đã bỏ dấu) dùng để so khớp.</summary>
public sealed record Requirement(string Key, string Label, IReadOnlyList<string> Keywords);

/// <summary>
/// Port of backend/src/ai/requirements.js (commit f378870): yêu cầu chuẩn dùng để đối chiếu nội dung báo cáo
/// và nội dung trao đổi phỏng vấn.
///
/// [PROPOSED] Đây là bộ tiêu chí soạn cho Project Design, không phải danh mục chính thức của UEF. Mỗi mục gồm
/// nhãn hiển thị và từ khoá dùng để đối chiếu.
/// </summary>
public static class AssistantRequirements
{
    public static readonly IReadOnlyList<Requirement> Report =
    [
        new("problem", "Nêu rõ vấn đề và mục tiêu nghiên cứu",
            ["van de", "muc tieu", "nghien cuu", "bua loi", "pham vi", "problem"]),
        new("context", "Nêu bối cảnh và mức độ liên quan của đề tài",
            ["boi canh", "he thong", "ung dung", "quan ly", "tai uef", "trong truong", "linh vuc"]),
        new("method", "Mô tả phương pháp và quy trình thực hiện",
            ["phuong phap", "quy trinh", "thuc hien", "nghien cuu", "khao sat", "phong van", "thi nghiem"]),
        new("data", "Trình bày dữ liệu và kết quả thu thập",
            ["du lieu", "ket qua", "mau", "khach hang", "nguoi dung", "phan tich", "bieu do", "ket qua kho sat"]),
        new("product", "Mô tả sản phẩm, tính năng hoặc giao diện xây dựng",
            ["san pham", "tinh nang", "giao dien", "man hinh", "he thong da xay dung", "ung dung web", "prototype"]),
        new("technology", "Nêu công nghệ và kiến trúc sử dụng",
            ["cong ngh", "react", "node", "express", "sql server", "kien truc", "database", "framework"]),
        new("screenshot", "Có hình ảnh hoặc bằng chứng trực quan",
            ["hinh anh", "anh chup", "screenshot", "minh chung", "giao dien", "hinh minh hoa"]),
        new("interview", "Trình bày nội dung phỏng vấn và câu trả lời",
            ["phong van", "cau hoi", "tra loi", "nguoi duoc phong van", "ghi chu phong van", "doi tuong"]),
        new("limitation", "Nêu hạn chế và phạm vi của công việc",
            ["han che", "gioi han", "chua giai quyet", "pham vi", "huong phat trien", "huong nghien cuu tiep"]),
        new("conclusion", "Kết luận và đề xuất hướng triển khai tiếp",
            ["ket luan", "de xuat", "huong trien khai", "giai phap", "thu nghiem", "tom tat"]),
    ];

    public static readonly IReadOnlyList<Requirement> Interview =
    [
        new("introduce", "Giới thiệu người thực hiện và mục tiêu buổi phỏng vấn",
            ["xin chao", "toi la", "chung toi la", "muc tieu", "phong van", "gioi thieu"]),
        new("experience", "Hỏi về kinh nghiệm sử dụng hoặc đánh giá đề tài",
            ["kinh nghiem", "su dung", "danh gia", "de tai", "y nghi", "cua ban"]),
        new("problem", "Hỏi về vấn đề thực tế và nhu cầu người dùng",
            ["van de", "khac phiet", "nhu cau", "hanh dong", "thuong gap"]),
        new("solution", "Hỏi về giải pháp hoặc tính năng mong muốn",
            ["giai phap", "tinh nang", "mong muon", "de xuat", "nen tang"]),
        new("conclusion", "Kết thúc và cảm ơn người thực hiện",
            ["cam on", "ket thuc", "hen gap lai", "lien he", "cau hoi cua ban"]),
    ];

    /// <summary>
    /// Bộ dữ liệu tham chiếu: các đề tài/nội dung đã có trong hệ thống dùng để đối chiếu trùng lặp. Nguồn thật
    /// đến từ SQL; danh mục này chỉ là nhãn mô tả.
    /// </summary>
    public static readonly IReadOnlyList<(string Key, string Label)> ReferenceKinds =
    [
        ("report", "Báo cáo đã nộp của nhóm khác trong cùng học phần"),
        ("topic", "Đề tài đã đăng ký trong lớp học phần"),
        ("interview", "Nội dung trao đổi phỏng vấn đã lưu"),
    ];
}
