using System.Globalization;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Demo;

/// <summary>Port of backend/demo/profiles.js.</summary>
public static class DemoProfiles
{
    /// <summary>demoProfile(user, index): the user_profiles row of one sample account.</summary>
    public static Obj DemoProfile(Obj user, int index)
    {
        var roles = user.Strings("roles");
        var student = roles.Contains("student");
        var number = (index + 1).ToString(CultureInfo.InvariantCulture);
        return new Obj
        {
            ["user_id"] = user.Get("id"),
            ["phone"] = "090000" + number.PadLeft(4, '0'),
            ["birth_date"] = student ? "2005-09-18" : "1990-06-12",
            ["gender"] = "Unspecified",
            ["institution_code"] = (student ? "235051" : "UEF-NS") + number.PadLeft(3, '0'),
            ["faculty"] = student || roles.Contains("lecturer") ? "Công nghệ thông tin" : "",
            ["major"] = student ? "Công nghệ phần mềm" : "",
            ["cohort"] = student ? "2024–2028" : "",
            ["class_name"] = student ? "24DTH01" : "",
            ["organization"] = "Project Design",
            ["job_title"] = student
                ? "Sinh viên"
                : roles.Contains("lecturer")
                    ? "Giảng viên"
                    : roles.Contains("expert")
                        ? "Chuyên gia"
                        : "Quản trị viên",
            ["contact_address"] = "TP. Hồ Chí Minh",
            ["biography"] = "",
        };
    }
}
