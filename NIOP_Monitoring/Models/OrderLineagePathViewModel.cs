using System.Text.Json.Serialization;

namespace NIOP_Monitoring.Models
{
    public class OrderLineagePathViewModel
    {
        public int OrderNumber { get; set; }
        public IReadOnlyList<string> Kits { get; private set; } = Array.Empty<string>();
        [JsonIgnore]
        public string? KitsJson { set => Kits = LineageJson.Parse(value); }
        public IReadOnlyList<string> PBKSerialNumbers { get; private set; } = Array.Empty<string>();
        [JsonIgnore]
        public string? PBKSerialNumbersJson { set => PBKSerialNumbers = LineageJson.Parse(value); }
        public int PBKCount { get; set; }
        public IReadOnlyList<string> BundleIds { get; private set; } = Array.Empty<string>();
        [JsonIgnore]
        public string? BundleIdsJson { set => BundleIds = LineageJson.Parse(value); }
        public int BundleCount { get; set; }
        public IReadOnlyList<string> DeviceSerials { get; private set; } = Array.Empty<string>();
        [JsonIgnore]
        public string? DeviceSerialsJson { set => DeviceSerials = LineageJson.Parse(value); }
        public int DeviceCount { get; set; }
        public Guid? EnrollmentId { get; set; }
        public int? EnrollmentNumber { get; set; }
        public string? Facility { get; set; }
        public string? Center { get; set; }
        public string? OrderType { get; set; }
        public string? OrderStatus { get; set; }
        public string? CreatedUser { get; set; }

    }
}
