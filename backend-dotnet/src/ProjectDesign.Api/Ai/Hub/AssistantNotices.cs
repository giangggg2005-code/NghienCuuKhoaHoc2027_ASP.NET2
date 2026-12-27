using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Ai.Hub;

/// <summary>
/// Port of backend/src/ai/notices.js (commit f378870): ghi thông báo nhỏ cho trợ lý AI.
///
/// Thông báo này khác với thông báo chuẩn của hệ thống: nó hiện trực tiếp trên nhân vật trợ lý và không gửi thư.
/// Mọi nội dung đều cần người dùng tự kiểm tra trước khi dùng.
/// </summary>
public static class AssistantNotices
{
    /// <summary>assistantNotice(db, tx, userId, topic, title, body, link = ""): id của thông báo mới.</summary>
    public static async Task<string> AssistantNotice(
        Database db, Tx? tx, string userId, string topic, string title, string body, string link = "")
    {
        var id = Repository.NewId();
        Task Insert(Tx connection) => db.Exec(
            "INSERT dbo.ai_notices(id,user_id,topic,title,body,link) VALUES(@id,@userId,@topic,@title,@body,@link)",
            new { id, userId, topic, title, body, link }, connection);
        // Khi không có transaction của request, tự mở một transaction riêng để thông báo được ghi trọn vẹn.
        if (tx is not null) await Insert(tx);
        else await db.Transaction(Insert);
        return id;
    }
}
