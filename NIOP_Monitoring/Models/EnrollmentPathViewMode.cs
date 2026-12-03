using System.Text.Json.Serialization;

namespace NIOP_Monitoring.Models
{
    public class EnrollmentPathViewModel
    {
        public int EnrollmentNumber { get; set; }
        public Guid EnrollmentId { get; set; }
        public string? EnrollmentStatus { get; set; }
        public string? DeviceType { get; set; }
        public string? BillingMethod { get; set; }
        public string? BillingStatus { get; set; }
        public int PendingAttachmentCount { get; set; }
        public string? Facility { get; set; }
        public IReadOnlyList<string> OrderNumbers { get; private set; } = Array.Empty<string>();
        [JsonIgnore]
        public string? OrderNumbersJson { set => OrderNumbers = LineageJson.Parse(value); }
        public int OrderCount { get; set; }
        public IReadOnlyList<string> AttachmentIds { get; private set; } = Array.Empty<string>();
        [JsonIgnore]
        public string? AttachmentIdsJson { set => AttachmentIds = LineageJson.Parse(value); }
        public int AttachmentCount { get; set; }
        public IReadOnlyList<string> ReportNumbers { get; private set; } = Array.Empty<string>();
        [JsonIgnore]
        public string? ReportNumbersJson { set => ReportNumbers = LineageJson.Parse(value); }
        public IReadOnlyList<string> ReportTypes { get; private set; } = Array.Empty<string>();
        [JsonIgnore]
        public string? ReportTypesJson { set => ReportTypes = LineageJson.Parse(value); }
        public int ReportCount { get; set; }
    }
}
