using System.Text;
using Microsoft.Data.SqlClient;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Middleware;

/// <summary>Thrown by request parsing so the error handler can answer like Express body-parser/multer.</summary>
public sealed class RequestProblem(int status, string title, string? code = null) : Exception(title)
{
    public int Status { get; } = status;
    public string? Code { get; } = code;
}

/// <summary>Port of backend/src/middleware/problem-details.js.</summary>
public static class ProblemDetails
{
    public static async Task Send(HttpContext ctx, int status, string title, string? code = null)
    {
        var body = new Obj
        {
            ["type"] = "about:blank",
            ["title"] = title,
            ["status"] = status,
            ["code"] = code is null ? Js.Undefined : code,
            ["message"] = title,
            ["traceId"] = ctx.TraceId(),
        };
        ctx.Response.StatusCode = status;
        ctx.Response.ContentType = "application/problem+json; charset=utf-8";
        await ctx.Response.WriteAsync(Js.Stringify(body), Encoding.UTF8);
    }

    public static IResult Result(int status, string title, string? code = null) => new ProblemResult(status, title, code);

    private sealed class ProblemResult(int status, string title, string? code) : IResult
    {
        public Task ExecuteAsync(HttpContext httpContext) => Send(httpContext, status, title, code);
    }

    /// <summary>Global error handler: wraps the pipeline like the Express errorHandler.</summary>
    public static async Task Handle(HttpContext ctx, RequestDelegate next)
    {
        try
        {
            await next(ctx);
        }
        catch (Exception error) when (!ctx.Response.HasStarted)
        {
            await Render(ctx, error);
        }
    }

    public static Task Render(HttpContext ctx, Exception error)
    {
        if (error is AggregateException { InnerExceptions.Count: 1 } aggregate) error = aggregate.InnerExceptions[0];
        switch (error)
        {
            case AppError app:
                return Send(ctx, app.Status, app.Message, app.Code);
            case ValidationError:
                return Send(ctx, 422, "Thông tin chưa hợp lệ. Kiểm tra các trường đã nhập.", "VALIDATION");
            case RequestProblem problem:
                return Send(ctx, problem.Status, problem.Message, problem.Code);
            case UploadLimitError upload:
                return Send(ctx, upload.Code == "LIMIT_FILE_SIZE" ? 413 : 422, "Tệp tải lên không hợp lệ.", "FILE_INVALID");
            case BadHttpRequestException { StatusCode: 413 }:
                return Send(ctx, 413, "Request body too large");
            case SqlException sql when sql.Number is 2601 or 2627:
                return Send(ctx, 409, "Dữ liệu đã tồn tại hoặc vừa thay đổi.", "CONFLICT");
            case OperationCanceledException when ctx.RequestAborted.IsCancellationRequested:
                return Task.CompletedTask;
        }
        Console.Error.WriteLine(Js.Stringify(new Obj
        {
            ["event"] = "request_failed",
            ["traceId"] = ctx.TraceId(),
            ["code"] = error is SqlException s ? "SQL" + s.Number : "INTERNAL",
            ["type"] = error.GetType().Name,
        }));
        if (Environment.GetEnvironmentVariable("PD_LOG_ERRORS") == "true") Console.Error.WriteLine(error);
        return Send(ctx, 500, "Internal Server Error");
    }
}
