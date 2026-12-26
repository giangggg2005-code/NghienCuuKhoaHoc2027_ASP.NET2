using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Demo;

namespace ProjectDesign.Api.Tests;

/// <summary>Port of backend/test/account-security.test.js.</summary>
public class AccountSecurityParityTests
{
    [Fact]
    public void Temporary_credentials_are_independent_random_values_satisfying_the_password_rules()
    {
        var values = Enumerable.Range(0, 200).Select(_ => Security.TemporaryPassword()).ToHashSet(StringComparer.Ordinal);
        Assert.Equal(200, values.Count);
        foreach (var value in values)
        {
            Assert.True(value.Length >= 16, value);
            Assert.Equal(value, Security.PasswordInput().Parse(value));
        }
    }

    [Fact]
    public void Recovery_mail_payload_is_authenticated_ciphertext_and_detects_wrong_keys_and_tampering()
    {
        var key = new string('s', 40);
        var token = new string('a', 64);
        var sealedValue = Security.SealRecovery(token, key);
        Assert.DoesNotContain(token, sealedValue);
        Assert.Equal(token, Security.OpenRecovery(sealedValue, key));
        Assert.NotEqual(sealedValue, Security.SealRecovery(token, key));
        Assert.ThrowsAny<Exception>(() => Security.OpenRecovery(sealedValue, new string('x', 40)));
        var parts = sealedValue.Split('.');
        parts[1] = "AAAAAAAAAAAAAAAAAAAAAA";
        Assert.ThrowsAny<Exception>(() => Security.OpenRecovery(string.Join(".", parts), key));
    }

    [Fact]
    public void The_supplied_standard_roster_has_6_admins_10_lecturers_12_students_and_valid_individual_sample_passwords()
    {
        var accounts = StandardImport.StandardAccounts;
        Assert.Equal(28, accounts.Count);
        Assert.Equal(28, accounts.Select(a => a.Str("email")).Distinct(StringComparer.Ordinal).Count());
        foreach (var (role, n) in new[] { ("admin", 6), ("lecturer", 10), ("student", 12) })
            Assert.Equal(n, accounts.Count(a => a.Strings("roles").Contains(role)));
        Assert.Equal(28, accounts.Select(a => StandardImport.SamplePassword(a.Str("email")!)).Distinct(StringComparer.Ordinal).Count());
        foreach (var a in accounts)
            Security.PasswordInput().Parse(StandardImport.SamplePassword(a.Str("email")!));
    }
}
