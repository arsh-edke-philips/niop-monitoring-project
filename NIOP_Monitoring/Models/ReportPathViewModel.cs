namespace NIOP_Monitoring.Models
{
    public class ReportPathViewModel
    {
        public int ReportNumber { get; set; }
        public string? ReportStatus { get; set; }
        public string? ReportType { get; set; }
        public DateTime? CreatedDate { get; set; }
        public bool? OnHold { get; set; }
        public string? OnHoldBy { get; set; }
        public string? OnHoldReason { get; set; }
        public Guid? AttachmentId { get; set; }
        public string? AttachmentType { get; set; }
        public string? ObjectType { get; set; }
        public string? ContentType { get; set; }
        public Guid? EnrollmentId { get; set; }
        public int? EnrollmentNumber { get; set; }
        public string? EnrollmentStatus { get; set; }
        public string? DeviceType { get; set; }
        public string? Facility { get; set; }
    }
}
