using Dapper;
using NIOP_Monitoring.Models;
using System.Data;

namespace NIOP_Monitoring.Services
{
    public class DeviceLineageService
    {
        private readonly IDbConnection _connection;

        public DeviceLineageService (IDbConnection connection)
        {
            _connection = connection;
        }

        public async Task<LineagePage<DeviceLineagePathViewModel>> GetDeviceLineage(LineagePageRequest page, CancellationToken ct)
        {
            // const string query = @" select d.SerialNumber as Device, d.PartNumber as Part, od.BundleId as Bundle, od.OrderId as [Order], l.Name as Location,
            //                           c.Name as Center, dt.Name as DeviceType, dc.Name as DeviceCategory, dcfg.Name as deviceConfig, f.Name as Facility,
            //                           d.PurchaseOrderNumber as PurchaseOrderNumber from Device d
            //                           inner join DeviceType dt
            //                           on dt.Id = d.DeviceTypeId
            //                           inner join DeviceCategory dc
            //                           on dt.DeviceCategoryId = dc.Id
            //                           inner join DeviceConfig dcfg
            //                           on d.DeviceConfigId = dcfg.Id
            //                           inner join Location l
            //                           on l.Id = d.LocationId
            //                           inner join Center c
            //                           on c.Id = d.CenterId
            //                           left join Facility f
            //                           on f.Id = d.FacilityId
            //                           left join OrderDetail od
            //                           on d.Id = od.DeviceId
            //                           where (@Exact = 1 and d.SerialNumber COLLATE Latin1_General_100_CI_AS = @Search)
            //                              or (@Exact = 0 and (@Search = '' or CHARINDEX(@Search, CONCAT(d.SerialNumber, ' ', dt.Name, ', ', d.PartNumber) COLLATE Latin1_General_100_CI_AS) > 0))
            //                           order by d.SerialNumber, d.Id, od.Id
            //                           offset @Offset rows fetch next @FetchSize rows only";

            const string query = @"WITH paged AS (
                                    SELECT d.Id AS DeviceId, d.SerialNumber, pbkd.Id AS PbkdId
                                    FROM dbo.Device d
                                    LEFT JOIN dbo.PreBuiltKitDetail pbkd ON pbkd.DeviceId = d.Id
                                    LEFT JOIN dbo.DeviceType        dt   ON dt.Id = d.DeviceTypeId
                                    WHERE d.SerialNumber IS NOT NULL
                                    AND NOT EXISTS (
                                        SELECT 1 FROM dbo.Device d2
                                        WHERE d2.SerialNumber = d.SerialNumber AND d2.Id > d.Id
                                    )
                                    AND (
                                        (@Exact = 1 AND d.SerialNumber COLLATE Latin1_General_100_CI_AS = @Search)
                                        OR
                                        (@Exact = 0 AND (
                                            @Search = ''
                                            OR CHARINDEX(
                                                @Search,
                                                CONCAT(d.SerialNumber, ' ', dt.Name, ', ', d.PartNumber)
                                                    COLLATE Latin1_General_100_CI_AS
                                            ) > 0
                                        ))
                                    )
                                    ORDER BY d.SerialNumber, d.Id, pbkd.Id
                                    OFFSET @Offset ROWS FETCH NEXT @FetchSize ROWS ONLY
                                )
                                SELECT
                                    d.SerialNumber,
                                    d.PartNumber,
                                    lo.BundleId,
                                    lo.OrderNumber,
                                    ords.OrderNumbersJson,
                                    ords.OrderCount,
                                    pbk.PackageSerialNumber   AS PBKSerialNumber,
                                    l.Name               AS Location,
                                    c.Name               AS Center,
                                    dt.Name              AS DeviceType,
                                    RTRIM(dc.Name)       AS DeviceCategory,
                                    dcfg.Name            AS DeviceConfig,
                                    f.Name               AS Facility,
                                    lt.TransferNumber,
                                    d.PurchaseOrderNumber
                                FROM paged p
                                JOIN dbo.Device d ON d.Id = p.DeviceId
                                LEFT JOIN dbo.PreBuiltKitDetail pbkd ON pbkd.Id = p.PbkdId
                                LEFT JOIN dbo.PreBuiltKit    pbk  ON pbk.Id = pbkd.PreBuiltKitId
                                LEFT JOIN dbo.DeviceType     dt   ON dt.Id   = d.DeviceTypeId
                                LEFT JOIN dbo.DeviceCategory dc   ON dc.Id   = dt.DeviceCategoryId
                                LEFT JOIN dbo.DeviceConfig   dcfg ON dcfg.Id = d.DeviceConfigId
                                LEFT JOIN dbo.Location       l    ON l.Id    = d.LocationId
                                LEFT JOIN dbo.Center         c    ON c.Id    = d.CenterId
                                LEFT JOIN dbo.Facility       f    ON f.Id    = d.FacilityId
                                OUTER APPLY (
                                    SELECT TOP (1) od.BundleId, o.Number AS OrderNumber
                                    FROM dbo.OrderDetail od
                                    JOIN dbo.[Order] o ON o.Id = od.OrderId
                                    WHERE od.DeviceId = d.Id
                                    ORDER BY od.Id DESC
                                ) lo
                                OUTER APPLY (
                                    SELECT CONCAT('[', STRING_AGG(CASE WHEN x.Number IS NOT NULL THEN '""' + STRING_ESCAPE(CAST(x.Number AS NVARCHAR(MAX)), 'json') + '""' END, ',')
                                            WITHIN GROUP (ORDER BY x.Number), ']') AS OrderNumbersJson,
                                        COUNT(*) AS OrderCount
                                    FROM (SELECT DISTINCT o.Number
                                        FROM dbo.OrderDetail od
                                        JOIN dbo.[Order] o ON o.Id = od.OrderId
                                        WHERE od.DeviceId = d.Id) x
                                ) ords
                                OUTER APPLY (
                                    SELECT TOP (1) t.Number AS TransferNumber
                                    FROM dbo.TransferDetail td
                                    JOIN dbo.Transfer t ON t.Id = td.TransferId
                                    WHERE td.DeviceId = d.Id
                                    ORDER BY td.Id DESC
                                ) lt
                                ORDER BY p.SerialNumber, p.DeviceId, p.PbkdId
                                OPTION (RECOMPILE)";

            var result = await _connection.QueryAsync<DeviceLineagePathViewModel>(new CommandDefinition(query, page,commandTimeout:90, cancellationToken: ct));
            return LineagePage<DeviceLineagePathViewModel>.From(result);
        }
    }
}
