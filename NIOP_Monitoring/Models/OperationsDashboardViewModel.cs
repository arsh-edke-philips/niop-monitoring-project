namespace NIOP_Monitoring.Models
{
    public class OperationsDashboardViewModel
    {
        public SummaryMetricsViewModel Summary { get; set; } = new();
        public OrderMetricsViewModel Orders { get; set; } = new();
        public DeviceMetricsViewModel Devices { get; set; } = new();
        public List<CenterDeviceAddedCount> DeviceCounts { get; set; } = new();
        public List<LocationDeviceCountPerCenter> LocationDeviceCounts { get; set; } = new();
    }
}
