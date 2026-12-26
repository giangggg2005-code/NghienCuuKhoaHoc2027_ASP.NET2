using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Demo;

/// <summary>Port of backend/demo/standard-accounts.js.</summary>
public static partial class StandardImport
{
    private static Obj Account(string key, string name, string email, string[] roles, string? cohort = null)
    {
        var spec = new Obj { ["key"] = key, ["name"] = name, ["email"] = email, ["roles"] = roles.Cast<object?>().ToList() };
        if (cohort is not null) spec["cohort"] = cohort;
        return spec;
    }

    /// <summary>
    /// STANDARD_ACCOUNTS — Dữ liệu MẪU từ danh sách Word của chủ dự án; không chứng minh quyền sở hữu hộp thư.
    /// </summary>
    public static readonly IReadOnlyList<Obj> StandardAccounts =
    [
        Account("admin", "Trần Minh Quân", "tranminhquan.it@gmail.com", ["admin"]),
        Account("admin-extra-2", "Nguyễn Hoàng Nam", "nguyenhoangnam.it@gmail.com", ["admin"]),
        Account("admin-extra-3", "Lê Quang Huy", "lequanghuy.it@gmail.com", ["admin"]),
        Account("admin-extra-4", "Phạm Văn Thịnh", "phamvanthinh.it@gmail.com", ["admin"]),
        Account("admin-extra-5", "Võ Thanh Phong", "vothanhphong.it@gmail.com", ["admin"]),
        Account("admin-extra-6", "Đặng Hữu Phước", "danghuuphuoc.it@gmail.com", ["admin"]),
        Account("lecturer", "Nguyễn Văn Hùng", "hungnv@gmail.com", ["lecturer", "expert"]),
        Account("expert", "Trần Thị Thu Hà", "hattt@gmail.com", ["lecturer", "expert"]),
        Account("expert-business", "Lê Hoàng Phúc", "phuclh@gmail.com", ["lecturer", "expert"]),
        Account("lecturer-extra-4", "Phạm Minh Tuấn", "tuanpm@gmail.com", ["lecturer"]),
        Account("lecturer-extra-5", "Võ Thị Kim Liên", "lienvtk@gmail.com", ["lecturer"]),
        Account("lecturer-extra-6", "Đặng Quốc Bảo", "baodq@gmail.com", ["lecturer"]),
        Account("lecturer-extra-7", "Hoàng Thị Mai", "maiht@gmail.com", ["lecturer"]),
        Account("lecturer-extra-8", "Bùi Quang Huy", "huybq@gmail.com", ["lecturer"]),
        Account("lecturer-extra-9", "Ngô Thanh Vân", "vannt@gmail.com", ["lecturer"]),
        Account("lecturer-extra-10", "Trương Công Danh", "danhtc@gmail.com", ["lecturer"]),
        Account("leader", "Huỳnh Trung Hưng", "hunght23@uef.edu.vn", ["student"], "2023"),
        Account("student", "Lý Bội San", "sanlb24@uef.edu.vn", ["student"], "2024"),
        Account("member2", "Nguyễn Thanh Tùng", "tungnt22@uef.edu.vn", ["student"], "2022"),
        Account("member3", "Trần Thị Bích Ngọc", "ngocttb23@uef.edu.vn", ["student"], "2023"),
        Account("member4", "Lê Minh Khoa", "khoalm24@uef.edu.vn", ["student"], "2024"),
        Account("member5", "Phạm Hoàng Yến", "yenph23@uef.edu.vn", ["student"], "2023"),
        Account("member6", "Vũ Đức Anh", "anhvd22@uef.edu.vn", ["student"], "2022"),
        Account("member7", "Hoàng Ngọc Linh", "linhhn24@uef.edu.vn", ["student"], "2024"),
        Account("applicant", "Đặng Thu Hà", "hadt23@uef.edu.vn", ["student"], "2023"),
        Account("locked", "Bùi Minh Đức", "ducbm25@uef.edu.vn", ["student"], "2025"),
        Account("student-extra-11", "Ngô Phương Thảo", "thaonp24@uef.edu.vn", ["student"], "2024"),
        Account("student-extra-12", "Đỗ Quốc Đạt", "datdq25@uef.edu.vn", ["student"], "2025"),
    ];
}
