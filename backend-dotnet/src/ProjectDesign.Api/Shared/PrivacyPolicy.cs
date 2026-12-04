using System.Text.RegularExpressions;

namespace ProjectDesign.Api.Shared;

/// <summary>
/// Values owned by shared/privacy-policy.js. The JavaScript file stays the single source
/// (the React frontend imports it); the version is read from it at startup so both sides agree.
/// </summary>
public static class PrivacyPolicy
{
    private static string? version;

    public static string Version => version ?? throw new InvalidOperationException("Privacy policy version was not loaded.");

    public static void Load(string repositoryRoot)
    {
        var text = File.ReadAllText(Path.Combine(repositoryRoot, "shared", "privacy-policy.js"));
        var match = Regex.Match(text, "export const PRIVACY_VERSION = \"([^\"]+)\";");
        if (!match.Success) throw new InvalidOperationException("PRIVACY_VERSION not found in shared/privacy-policy.js.");
        version = match.Groups[1].Value;
    }
}
