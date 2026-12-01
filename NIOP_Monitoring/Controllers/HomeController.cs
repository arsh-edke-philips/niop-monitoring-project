using Microsoft.AspNetCore.Mvc;
using NIOP_Monitoring.Models;
using NIOP_Monitoring.Services;
using System.Diagnostics;
using System.Text.Json;

namespace NIOP_Monitoring.Controllers
{
    public class HomeController : Controller
    {
        private readonly ILogger<HomeController> _logger;
        private readonly OrderSummaryService _orderSummaryService;
        private readonly OrderService _orderService;
        private readonly DistributionCenterDeviceService _distributionCenterDeviceService;
        private readonly DeviceService _deviceService;
        private readonly DeviceLineageService _deviceLineageService;
        private readonly OrderLineageService _orderLineageService;
        private readonly EnrollmentLineageService _enrollmentLineageService;
        private readonly ReportLineageService _reportLineageService;
        private readonly PreBuiltKitService _preBuiltKitService;
        private readonly TransferLineageService _transferLineageService;

        public HomeController(ILogger<HomeController> logger, 
            OrderSummaryService service, 
            OrderService orderService, 
            DistributionCenterDeviceService distributionCenterDeviceService, 
            DeviceService deviceService,
            DeviceLineageService deviceLineageService,
            OrderLineageService orderLineageService,
            EnrollmentLineageService enrollmentLineageService,
            ReportLineageService reportLineageService,
            PreBuiltKitService preBuiltKitService,
            TransferLineageService transferLineageService)
        {
            
            _orderSummaryService = service;
            _orderService = orderService;
            _reportLineageService = reportLineageService;
            _transferLineageService = transferLineageService;
            _preBuiltKitService = preBuiltKitService;
            _distributionCenterDeviceService = distributionCenterDeviceService;
            _logger = logger;
            _deviceService = deviceService;
            _orderLineageService = orderLineageService;
            _deviceLineageService = deviceLineageService;
            _enrollmentLineageService = enrollmentLineageService;
        }

        public IActionResult Index()
        {
            return View();
        }

        public async Task<IActionResult> Dashboard()
        {
            var model = new OperationsDashboardViewModel
            {
                Summary = await _orderSummaryService.GetOrderSummary(),
                Orders = await _orderService.GetOrderService(),
                DeviceCounts = await _distributionCenterDeviceService.GetDeviceCountAsync(),
                LocationDeviceCounts = await _distributionCenterDeviceService.GetLocationDeviceCountPerCenterAsync(),
                Devices = await _deviceService.GetDeviceMetrics()
            };
            return View(model);
        }

        [HttpGet]
        public async Task<IActionResult> Lineage(string? kind, CancellationToken ct, string? search = null, int page = 1, bool exact = false)
        {
            if (!ModelState.IsValid || string.IsNullOrEmpty(kind) || search is { Length: > 100 } ||
                page < 1 || (exact && string.IsNullOrWhiteSpace(search)))
            {
                return BadRequest();
            }

            var request = new LineagePageRequest(search?.Trim() ?? "", ((long)page - 1) * LineagePageRequest.PageSize, exact);
            return kind switch
            {
                "device" => Json(await _deviceLineageService.GetDeviceLineage(request, ct)),
                "order" => Json(await _orderLineageService.GetOrderLineagePath(request, ct)),
                "enrollment" => Json(await _enrollmentLineageService.GetEnrollmentLineage(request, ct)),
                "report" => Json(await _reportLineageService.GetReportLineage(request, ct)),
                "prebuilt_kit" => Json(await _preBuiltKitService.GetPreBuiltKitsLineage(request, ct)),
                "transfer" => Json(await _transferLineageService.GetTransferLineage(request, ct)),
                _ => BadRequest()
            };
        }

        public IActionResult Privacy()
        {
            return View();
        }

        [ResponseCache(Duration = 0, Location = ResponseCacheLocation.None, NoStore = true)]
        public IActionResult Error()
        {
            return View(new ErrorViewModel { RequestId = Activity.Current?.Id ?? HttpContext.TraceIdentifier });
        }
    }
}
