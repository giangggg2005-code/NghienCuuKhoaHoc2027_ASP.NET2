using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Collaboration;

/// <summary>
/// Port of backend/src/collaboration/poll-intents.js.
/// Fixed, reviewed Vietnamese/English training corpus. No private messages are training data.
/// </summary>
public static class PollIntents
{
    /// <summary>INTENT_CORPUS: kind → sentences, in the insertion order of the JavaScript object.</summary>
    public static readonly Obj IntentCorpus = new()
    {
        ["Leader"] = new List<object?>
        {
            "Bầu trưởng nhóm dự án",
            "Chọn người làm trưởng nhóm",
            "Bỏ phiếu chọn nhóm trưởng",
            "Ai sẽ lãnh đạo nhóm của chúng ta",
            "Bầu bạn đại diện làm trưởng nhóm",
            "Chọn lại trưởng nhóm vì hòa phiếu",
            "Bầu ban lãnh đạo nhóm",
            "Chọn người giữ quyền trưởng nhóm",
            "Đề cử ứng viên trưởng nhóm",
            "Bình chọn người dẫn dắt nhóm",
            "Ai làm leader của nhóm",
            "Bầu nhóm trưởng chính thức trước khi duyệt nhóm",
            "Bỏ phiếu bầu đại diện nhóm trưởng",
            "elect our team leader",
            "vote for group leader",
            "choose the team captain",
            "ai sẽ làm nhóm trưởng nhiệm kỳ này",
            "tìm người đứng đầu nhóm",
        },
        ["Work"] = new List<object?>
        {
            "Phân công nhiệm vụ cho thành viên",
            "Ai sẽ làm phần thiết kế giao diện",
            "Giao việc viết báo cáo cho bạn nào",
            "Chọn người phụ trách khảo sát",
            "Phân chia công việc lập trình backend",
            "Bình chọn ai nhận nhiệm vụ kiểm thử",
            "Chọn phương án phân công và tạo nhiệm vụ",
            "Ai chịu trách nhiệm hoàn thành báo cáo",
            "Giao công việc phân tích dữ liệu cho thành viên",
            "Ai nhận việc thiết kế poster",
            "Chia việc cho nhóm để hoàn thành đúng hạn",
            "Bình chọn người làm bản thuyết trình",
            "Ai phụ trách viết tài liệu hướng dẫn",
            "assign tasks to team members",
            "choose who will implement the frontend",
            "vote for task assignment",
            "Ai sẽ nhận phần công việc này",
            "Chọn bạn làm khảo sát và giao hạn chót",
        },
        ["Topic"] = new List<object?>
        {
            "Chọn đề tài dự án",
            "Bình chọn đề tài nghiên cứu",
            "Chọn chủ đề Project Design",
            "Chúng ta nên đăng ký đề tài nào",
            "Chọn đề tài gửi giảng viên duyệt",
            "Bỏ phiếu giữa các đề tài của lớp học phần",
            "Đăng ký đề tài mới cho nhóm",
            "Bình chọn phương án đề tài",
            "Đề tài nào phù hợp với dự án",
            "Chọn lại đề tài bị từ chối",
            "Chọn đề xuất dự án để xin duyệt",
            "Thống nhất chủ đề nghiên cứu của nhóm",
            "choose a project topic",
            "vote for research topic",
            "select project subject",
            "Chọn tên đề tài chính thức trong danh sách",
            "Nhóm nên thực hiện đề tài nào",
        },
        ["General"] = new List<object?>
        {
            "Chọn giờ họp nhóm",
            "Họp thứ hai hay thứ ba",
            "Chọn địa điểm gặp mặt",
            "Bình chọn màu sắc logo",
            "Chọn tên sản phẩm",
            "Bình chọn phương án thiết kế",
            "Thống nhất ý kiến chung",
            "Có đồng ý phương án này không",
            "Chọn công cụ trao đổi",
            "Bình chọn lịch phỏng vấn",
            "Chọn màu giao diện website",
            "Thảo luận phương án trình bày",
            "Nhóm trưởng hỏi mọi người chọn giờ họp nào",
            "Báo cáo nên dùng biểu đồ nào",
            "Chọn công nghệ React hay Vue",
            "Chọn kênh gửi tài liệu cho trưởng nhóm",
            "select meeting time",
            "vote for logo colors",
            "choose presentation style",
            "Do we agree on this approach",
            "Chọn lịch làm việc của nhóm",
            "Chọn thiết kế trang đăng nhập",
            "Thống nhất buổi tập thuyết trình",
        },
    };
}
