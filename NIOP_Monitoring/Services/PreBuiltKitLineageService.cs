using Dapper;
using NIOP_Monitoring.Models;
using System.Data;

namespace NIOP_Monitoring.Services
{
    public class PreBuiltKitService
    {
        private readonly IDbConnection _connection;

        public PreBuiltKitService(IDbConnection connection)
        {
            _connection = connection;
        }

        public async Task<LineagePage<PreBuiltKitPathViewModel>> GetPreBuiltKitsLineage(LineagePageRequest page, CancellationToken ct)
        {
            // const string query = @"with page as (
            //                          select distinct pbk.PackageSerialNumber
            //                          from PreBuiltKit pbk
            //                          inner join PreBuiltKitDetail pbkd on pbk.Id = pbkd.PreBuiltKitId
            //                          inner join PreBuiltKitStatus pbks on pbk.PreBuiltKitStatusId = pbks.Id
            //                          inner join Center c on pbk.CenterId = c.Id
            //                          inner join Kit k on pbk.KitId = k.Id
            //                          where (@Exact = 1 and CONVERT(nvarchar(30), pbk.PackageSerialNumber) = @Search)
            //                             or (@Exact = 0 and (@Search = '' or CHARINDEX(@Search, CONCAT(pbk.PackageSerialNumber, ' ', c.Name, N' · ', pbks.Name) COLLATE Latin1_General_100_CI_AS) > 0))
            //                          order by pbk.PackageSerialNumber
            //                          offset @Offset rows fetch next @FetchSize rows only
            //                          )
            //                          select distinct pbk.PackageSerialNumber as PBKSerialNumber, pbks.Name as PBKStatus, c.Name as Center,
            //                          b.Number as BundleNumber, pbk.ExpirationDate ExpirationDate,
            //                          k.Name as Kit, o.Number as OrderNumber, os.Name as OrderStatus, ot.Name as OrderType,
            //                          pbkd.PartNumber as PartNumber
            //                          from PreBuiltKit pbk
            //                          inner join page p on p.PackageSerialNumber = pbk.PackageSerialNumber
            //                          inner join PreBuiltKitDetail pbkd
            //                          on pbk.Id = pbkd.PreBuiltKitId
            //                          inner join PreBuiltKitStatus pbks
            //                          on pbks.Id = pbk.PreBuiltKitStatusId
            //                          inner join Center c
            //                          on pbk.CenterId = c.Id
            //                          inner join Kit k
            //                          on pbk.KitId = k.Id
            //                          left join Bundle b
            //                          on b.Id = pbk.BundleId
            //                          left join [Order] o
            //                          on pbk.OrderId = o.Id
            //                          left join OrderStatus os
            //                          on o.OrderStatusId = os.Id
            //                          left join OrderType ot
            //                          on o.OrderTypeId = ot.id  
            //                          order by PBKSerialNumber";

            const string query = @"SELECT
                                    pbk.PackageSerialNumber AS PBKSerialNumber,
                                    pbks.Name               AS PBKStatus,
                                    c.Name                  AS Center,
                                    pbk.BundleId,
                                    b.Number                AS BundleNumber,
                                    pbk.ExpirationDate,
                                    k.Name                  AS Kit,
                                    o.Number                AS OrderNumber,
                                    os.Name                 AS OrderStatus,
                                    ot.Name                 AS OrderType,
                                    dev.DeviceSerialsJson,
                                    dev.DeviceCount,
                                    prt.PartNumbersJson,
                                    prt.PartCount
                                FROM dbo.PreBuiltKit pbk
                                LEFT JOIN dbo.PreBuiltKitStatus pbks ON pbks.Id = pbk.PreBuiltKitStatusId
                                LEFT JOIN dbo.Center            c    ON c.Id    = pbk.CenterId
                                LEFT JOIN dbo.Kit               k    ON k.Id    = pbk.KitId
                                LEFT JOIN dbo.Bundle            b    ON b.Id    = pbk.BundleId
                                LEFT JOIN dbo.[Order]           o    ON o.Id    = pbk.OrderId
                                LEFT JOIN dbo.OrderStatus       os   ON os.Id   = o.OrderStatusId
                                LEFT JOIN dbo.OrderType         ot   ON ot.Id   = o.OrderTypeId
                                OUTER APPLY (
                                    SELECT CONCAT('[', STRING_AGG(CASE WHEN x.SerialNumber IS NOT NULL THEN '""' + STRING_ESCAPE(CAST(x.SerialNumber AS NVARCHAR(MAX)), 'json') + '""' END, ',')
                                            WITHIN GROUP (ORDER BY x.SerialNumber), ']') AS DeviceSerialsJson,
                                        COUNT(*) AS DeviceCount
                                    FROM (SELECT DISTINCT d.SerialNumber
                                        FROM dbo.PreBuiltKitDetail pd
                                        JOIN dbo.Device d ON d.Id = pd.DeviceId
                                        WHERE pd.PreBuiltKitId = pbk.Id) x
                                ) dev
                                OUTER APPLY (
                                    SELECT CONCAT('[', STRING_AGG(CASE WHEN x.PartNumber IS NOT NULL THEN '""' + STRING_ESCAPE(CAST(x.PartNumber AS NVARCHAR(MAX)), 'json') + '""' END, ',')
                                            WITHIN GROUP (ORDER BY x.PartNumber), ']') AS PartNumbersJson,
                                        COUNT(*) AS PartCount
                                    FROM (SELECT DISTINCT pd.PartNumber
                                        FROM dbo.PreBuiltKitDetail pd
                                        WHERE pd.PreBuiltKitId = pbk.Id AND pd.PartNumber IS NOT NULL) x
                                ) prt
                                WHERE (@Exact = 1 AND CONVERT(nvarchar(30), pbk.PackageSerialNumber) = @Search)
                                   OR (@Exact = 0 AND (@Search = '' OR CHARINDEX(@Search, CONCAT(pbk.PackageSerialNumber, ' ', c.Name, N' · ', pbks.Name) COLLATE Latin1_General_100_CI_AS) > 0))
                                ORDER BY pbk.PackageSerialNumber, pbk.Id
                                OFFSET @Offset ROWS FETCH NEXT @FetchSize ROWS ONLY";

            var result = await _connection.QueryAsync<PreBuiltKitPathViewModel>(new CommandDefinition(query, page, cancellationToken: ct));
            return LineagePage<PreBuiltKitPathViewModel>.From(result);
        }
    }
}
