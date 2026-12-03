using System.Text.Json.Serialization;

namespace NIOP_Monitoring.Models
{
    public class TransferPathViewModel
    {
        public int TransferNumber { get; set; }
        public string? TransferStatus { get; set; }
        public string? FromCenter { get; set; }
        public string? ToCenter { get; set; }
        public string? Note { get; set; }
        public IReadOnlyList<string> DeviceSerials { get; private set; } = Array.Empty<string>();
        [JsonIgnore]
        public string? DeviceSerialsJson { set => DeviceSerials = LineageJson.Parse(value); }
        public int DeviceCount { get; set; }
        public IReadOnlyList<string> DeviceTypes { get; private set; } = Array.Empty<string>();
        [JsonIgnore]
        public string? DeviceTypesJson { set => DeviceTypes = LineageJson.Parse(value); }
    }
}
