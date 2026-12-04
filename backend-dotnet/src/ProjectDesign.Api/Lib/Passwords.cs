using System.Buffers;
using System.Buffers.Binary;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

namespace ProjectDesign.Api.Lib;

/// <summary>
/// Port of backend/src/lib/passwords.js. Hash format: <c>scrypt$32768$8$1$&lt;salt hex&gt;$&lt;key hex&gt;</c>;
/// the salt is the 32-character hex text itself (as Node passes it), key length 64 bytes.
/// Existing password hashes created by the Node backend verify unchanged.
/// </summary>
public static partial class Passwords
{
    private const int N = 32768, R = 8, P = 1, KeyLength = 64;

    public static async Task<string> HashPassword(string password)
    {
        var salt = Convert.ToHexStringLower(RandomNumberGenerator.GetBytes(16));
        var key = await Task.Run(() => Scrypt.DeriveKey(Encoding.UTF8.GetBytes(password), Encoding.UTF8.GetBytes(salt), N, R, P, KeyLength));
        return string.Join("$", "scrypt", "32768", "8", "1", salt, Convert.ToHexStringLower(key));
    }

    public static async Task<bool> VerifyPassword(string password, string? encoded)
    {
        if (string.IsNullOrEmpty(encoded))
        {
            await HashPassword(password);
            return false;
        }
        var parts = encoded.Split('$');
        if (parts.Length < 6) return false;
        var (algorithm, n, r, p, salt, hash) = (parts[0], parts[1], parts[2], parts[3], parts[4], parts[5]);
        if (algorithm != "scrypt" || salt.Length == 0 || !KeyHex().IsMatch(hash) ||
            Js.Number(n) != 32768 || Js.Number(r) != 8 || Js.Number(p) != 1)
            return false;
        var key = await Task.Run(() => Scrypt.DeriveKey(Encoding.UTF8.GetBytes(password), Encoding.UTF8.GetBytes(salt), N, R, P, KeyLength));
        return CryptographicOperations.FixedTimeEquals(key, Convert.FromHexString(hash));
    }

    [GeneratedRegex("^[a-f0-9]{128}\\z")]
    private static partial Regex KeyHex();
}

/// <summary>scrypt (RFC 7914) — .NET has no built-in implementation.</summary>
public static class Scrypt
{
    public static byte[] DeriveKey(byte[] password, byte[] salt, int n, int r, int p, int keyLength)
    {
        if (n < 2 || (n & (n - 1)) != 0) throw new ArgumentException("N must be a power of two greater than 1.", nameof(n));
        var blockSize = 128 * r;
        var b = Rfc2898DeriveBytes.Pbkdf2(password, salt, 1, HashAlgorithmName.SHA256, p * blockSize);
        var words = 32 * r;
        var v = ArrayPool<uint>.Shared.Rent(checked(n * words));
        var x = new uint[words];
        var scratch = new uint[words];
        try
        {
            for (var i = 0; i < p; i++)
            {
                var block = b.AsSpan(i * blockSize, blockSize);
                for (var k = 0; k < words; k++) x[k] = BinaryPrimitives.ReadUInt32LittleEndian(block[(k * 4)..]);
                RoMix(x, scratch, v, n, r);
                for (var k = 0; k < words; k++) BinaryPrimitives.WriteUInt32LittleEndian(block[(k * 4)..], x[k]);
            }
        }
        finally
        {
            Array.Clear(v, 0, n * words);
            ArrayPool<uint>.Shared.Return(v);
        }
        return Rfc2898DeriveBytes.Pbkdf2(password, b, 1, HashAlgorithmName.SHA256, keyLength);
    }

    private static void RoMix(uint[] x, uint[] scratch, uint[] v, int n, int r)
    {
        var words = 32 * r;
        for (var i = 0; i < n; i++)
        {
            Array.Copy(x, 0, v, i * words, words);
            BlockMix(x, scratch, r);
        }
        for (var i = 0; i < n; i++)
        {
            var j = (int)(x[(2 * r - 1) * 16] & (uint)(n - 1));
            var offset = j * words;
            for (var k = 0; k < words; k++) x[k] ^= v[offset + k];
            BlockMix(x, scratch, r);
        }
    }

    private static void BlockMix(uint[] b, uint[] y, int r)
    {
        Span<uint> x = stackalloc uint[16];
        b.AsSpan((2 * r - 1) * 16, 16).CopyTo(x);
        for (var i = 0; i < 2 * r; i++)
        {
            for (var k = 0; k < 16; k++) x[k] ^= b[i * 16 + k];
            Salsa20_8(x);
            // Even blocks go to the first half, odd blocks to the second half.
            var target = (i / 2 + (i % 2) * r) * 16;
            x.CopyTo(y.AsSpan(target, 16));
        }
        Array.Copy(y, b, 32 * r);
    }

    private static void Salsa20_8(Span<uint> b)
    {
        uint x0 = b[0], x1 = b[1], x2 = b[2], x3 = b[3], x4 = b[4], x5 = b[5], x6 = b[6], x7 = b[7],
             x8 = b[8], x9 = b[9], x10 = b[10], x11 = b[11], x12 = b[12], x13 = b[13], x14 = b[14], x15 = b[15];
        for (var i = 0; i < 4; i++)
        {
            x4 ^= uint.RotateLeft(x0 + x12, 7); x8 ^= uint.RotateLeft(x4 + x0, 9);
            x12 ^= uint.RotateLeft(x8 + x4, 13); x0 ^= uint.RotateLeft(x12 + x8, 18);
            x9 ^= uint.RotateLeft(x5 + x1, 7); x13 ^= uint.RotateLeft(x9 + x5, 9);
            x1 ^= uint.RotateLeft(x13 + x9, 13); x5 ^= uint.RotateLeft(x1 + x13, 18);
            x14 ^= uint.RotateLeft(x10 + x6, 7); x2 ^= uint.RotateLeft(x14 + x10, 9);
            x6 ^= uint.RotateLeft(x2 + x14, 13); x10 ^= uint.RotateLeft(x6 + x2, 18);
            x3 ^= uint.RotateLeft(x15 + x11, 7); x7 ^= uint.RotateLeft(x3 + x15, 9);
            x11 ^= uint.RotateLeft(x7 + x3, 13); x15 ^= uint.RotateLeft(x11 + x7, 18);
            x1 ^= uint.RotateLeft(x0 + x3, 7); x2 ^= uint.RotateLeft(x1 + x0, 9);
            x3 ^= uint.RotateLeft(x2 + x1, 13); x0 ^= uint.RotateLeft(x3 + x2, 18);
            x6 ^= uint.RotateLeft(x5 + x4, 7); x7 ^= uint.RotateLeft(x6 + x5, 9);
            x4 ^= uint.RotateLeft(x7 + x6, 13); x5 ^= uint.RotateLeft(x4 + x7, 18);
            x11 ^= uint.RotateLeft(x10 + x9, 7); x8 ^= uint.RotateLeft(x11 + x10, 9);
            x9 ^= uint.RotateLeft(x8 + x11, 13); x10 ^= uint.RotateLeft(x9 + x8, 18);
            x12 ^= uint.RotateLeft(x15 + x14, 7); x13 ^= uint.RotateLeft(x12 + x15, 9);
            x14 ^= uint.RotateLeft(x13 + x12, 13); x15 ^= uint.RotateLeft(x14 + x13, 18);
        }
        b[0] += x0; b[1] += x1; b[2] += x2; b[3] += x3; b[4] += x4; b[5] += x5; b[6] += x6; b[7] += x7;
        b[8] += x8; b[9] += x9; b[10] += x10; b[11] += x11; b[12] += x12; b[13] += x13; b[14] += x14; b[15] += x15;
    }
}
