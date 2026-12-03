using System.Text.Json.Serialization;

namespace NIOP_Monitoring.Models
{
    public class DeviceLineagePathViewModel
    {
        public string SerialNumber { get; set; } = "";
        public string? DeviceType { get; set; }
        public string? DeviceCategory { get; set; }
        public string? DeviceConfig { get; set; }
        public string? PartNumber { get; set; }
        public Guid? BundleId { get; set; }
        public int? OrderNumber { get; set; }
        public IReadOnlyList<string> OrderNumbers { get; private set; } = Array.Empty<string>();
        [JsonIgnore]
        public string? OrderNumbersJson { set => OrderNumbers = LineageJson.Parse(value); }
        public int OrderCount { get; set; }
        public int? PBKSerialNumber { get; set; }
        public int? TransferNumber { get; set; }
        public string? Location { get; set; }
        public string? Center { get; set; }
        public string? Facility { get; set; }
        public string? PurchaseOrderNumber { get; set; }

    }
}
