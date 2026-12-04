namespace ProjectDesign.Api.Lib;

/// <summary>Safe business error rendered as problem+json (mirrors backend/src/lib/errors.js).</summary>
public sealed class AppError(int status, string? code, string message) : Exception(message)
{
    public int Status { get; } = status;
    public string? Code { get; } = code;
}

/// <summary>Input rejected by a schema (the Node backend's ZodError → 422 VALIDATION).</summary>
public sealed class ValidationError(string? detail = null) : Exception(detail ?? "Validation failed");

public static class Errors
{
    public static void Ensure(bool condition, int status, string code, string message)
    {
        if (!condition) throw new AppError(status, code, message);
    }

    public static void Ensure(object? condition, int status, string code, string message)
    {
        if (!Js.Truthy(condition)) throw new AppError(status, code, message);
    }
}
