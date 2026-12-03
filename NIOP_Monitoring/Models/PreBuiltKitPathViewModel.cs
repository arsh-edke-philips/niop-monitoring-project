using System.Text.Json.Serialization;

namespace NIOP_Monitoring.Models
{
    public class PreBuiltKitPathViewModel
    {
        public int PBKSerialNumber { get; set; }
        public string? PBKStatus { get; set; }
        public string? Center { get; set; }
        public Guid? BundleId { get; set; }
        public int? BundleNumber { get; set; }
        public IReadOnlyList<string> PartNumbers { get; private set; } = Array.Empty<string>();
        [JsonIgnore]
        public string? PartNumbersJson { set => PartNumbers = LineageJson.Parse(value); }
        public int PartCount { get; set; }
        public IReadOnlyList<string> DeviceSerials { get; private set; } = Array.Empty<string>();
        [JsonIgnore]
        public string? DeviceSerialsJson { set => DeviceSerials = LineageJson.Parse(value); }
        public int DeviceCount { get; set; }
        public DateTime? ExpirationDate { get; set; }
        public string? Kit { get; set; }
        public int? OrderNumber { get; set; }
        public string? OrderStatus { get; set; }
        public string? OrderType { get; set; }
    }
}
