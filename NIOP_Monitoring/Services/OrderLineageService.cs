using Dapper;
using NIOP_Monitoring.Models;
using System.Data;

namespace NIOP_Monitoring.Services
{
    public class OrderLineageService
    {
        private readonly IDbConnection _dbConnection;

        public OrderLineageService(IDbConnection dbConnection)
        {
            _dbConnection = dbConnection;
        }

        public async Task<LineagePage<OrderLineagePathViewModel>> GetOrderLineagePath(LineagePageRequest page, CancellationToken ct)
        {
            // const string query = @"select distinct o.Number as OrderNumber, od.BundleId as Bundle, k.Name as Kit, pbk.Id as PreBuiltKit,
            //                           od.DeviceId as Device, f.Name as Facility,
            //                           ot.Name as OrderType, os.Name as OrderStatus, c.Name as Center, o.CreatedUser as CreatedUser
            //                           from [Novus].[dbo].[Order] o
            //                           inner join OrderDetail as od
            //                           on o.Id = od.OrderId
            //                           left join Bundle b
            //                           on b.Id = od.BundleId
            //                           left join Kit k
            //                           on k.Id = b.KitId
            //                           inner join OrderType as ot
            //                           on ot.Id = o.OrderTypeId
            //                           inner join OrderStatus as os
            //                           on os.Id = o.OrderStatusId
            //                           inner join Center as c
            //                           on c.Id = o.CenterId
            //                           Left join Facility as f
            //                           on f.Id = o.FacilityId
            //                           left join PreBuiltKit as pbk
            //                           on o.Id = pbk.OrderId
            //                           where (@Exact = 1 and CONVERT(nvarchar(30), o.Number) = @Search)
            //                              or (@Exact = 0 and (@Search = '' or CHARINDEX(@Search, CONCAT(o.Number, ' ', ot.Name, N' · ', os.Name) COLLATE Latin1_General_100_CI_AS) > 0))
            //                           order by o.Number, od.BundleId, k.Name, pbk.Id, od.DeviceId, f.Name, ot.Name, os.Name, c.Name, o.CreatedUser
            //                           offset @Offset rows fetch next @FetchSize rows only";

            const string query = @"SELECT
                                    o.Number   AS OrderNumber,
                                    ot.Name    AS OrderType,
                                    os.Name    AS OrderStatus,
                                    c.Name     AS Center,
                                    f.Name     AS Facility,
                                    e.Id       AS EnrollmentId,
                                    e.Number   AS EnrollmentNumber,
                                    o.CreatedUser,
                                    dev.DeviceSerialsJson,
                                    dev.DeviceCount,
                                    bun.BundleIdsJson,
                                    bun.BundleCount,
                                    kit.KitsJson,
                                    pbk.PBKSerialNumbersJson,
                                    pbk.PBKCount
                                FROM dbo.[Order] o
                                LEFT JOIN dbo.OrderType   ot ON ot.Id = o.OrderTypeId
                                LEFT JOIN dbo.OrderStatus os ON os.Id = o.OrderStatusId
                                LEFT JOIN dbo.Center      c  ON c.Id  = o.CenterId
                                LEFT JOIN dbo.Facility    f  ON f.Id  = o.FacilityId
                                LEFT JOIN dbo.Enrollment  e  ON e.Id = o.EnrollmentId
                                OUTER APPLY (
                                    SELECT CONCAT('[', STRING_AGG(CASE WHEN d.SerialNumber IS NOT NULL THEN '""' + STRING_ESCAPE(CAST(d.SerialNumber AS NVARCHAR(MAX)), 'json') + '""' END, ',')
                                            WITHIN GROUP (ORDER BY d.SerialNumber), ']') AS DeviceSerialsJson,
                                        COUNT(*) AS DeviceCount
                                    FROM dbo.OrderDetail od
                                    JOIN dbo.Device d ON d.Id = od.DeviceId
                                    WHERE od.OrderId = o.Id
                                ) dev
                                OUTER APPLY (
                                    SELECT CONCAT('[', STRING_AGG(CASE WHEN x.BundleId IS NOT NULL THEN '""' + STRING_ESCAPE(CAST(x.BundleId AS NVARCHAR(MAX)), 'json') + '""' END, ',')
                                            WITHIN GROUP (ORDER BY x.BundleId), ']') AS BundleIdsJson,
                                        COUNT(*) AS BundleCount
                                    FROM (SELECT DISTINCT od.BundleId
                                        FROM dbo.OrderDetail od
                                        WHERE od.OrderId = o.Id AND od.BundleId IS NOT NULL) x
                                ) bun
                                OUTER APPLY (
                                    SELECT CONCAT('[', STRING_AGG(CASE WHEN x.KitName IS NOT NULL THEN '""' + STRING_ESCAPE(CAST(x.KitName AS NVARCHAR(MAX)), 'json') + '""' END, ',')
                                            WITHIN GROUP (ORDER BY x.KitName), ']') AS KitsJson
                                    FROM (SELECT DISTINCT k.Name AS KitName
                                        FROM dbo.OrderDetail od
                                        JOIN dbo.Bundle b ON b.Id = od.BundleId
                                        JOIN dbo.Kit    k ON k.Id = b.KitId
                                        WHERE od.OrderId = o.Id) x
                                ) kit
                                OUTER APPLY (
                                    SELECT CONCAT('[', STRING_AGG(CASE WHEN p.PackageSerialNumber IS NOT NULL THEN '""' + STRING_ESCAPE(CAST(p.PackageSerialNumber AS NVARCHAR(MAX)), 'json') + '""' END, ',')
                                            WITHIN GROUP (ORDER BY p.PackageSerialNumber), ']') AS PBKSerialNumbersJson,
                                        COUNT(*) AS PBKCount
                                    FROM dbo.PreBuiltKit p
                                    WHERE p.OrderId = o.Id
                                ) pbk
                                WHERE (@Exact = 1 AND CONVERT(nvarchar(30), o.Number) = @Search)
                                   OR (@Exact = 0 AND (@Search = '' OR CHARINDEX(@Search, CONCAT(o.Number, ' ', ot.Name, N' · ', os.Name) COLLATE Latin1_General_100_CI_AS) > 0))
                                ORDER BY o.Number, o.Id
                                OFFSET @Offset ROWS FETCH NEXT @FetchSize ROWS ONLY";

            var result = await _dbConnection.QueryAsync<OrderLineagePathViewModel>(new CommandDefinition(query, page, cancellationToken: ct));
            return LineagePage<OrderLineagePathViewModel>.From(result);
        }
    }
}
