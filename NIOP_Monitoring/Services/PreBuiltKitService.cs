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
            const string query = @"with page as (
                                     select distinct pbk.PackageSerialNumber
                                     from PreBuiltKit pbk
                                     inner join PreBuiltKitDetail pbkd on pbk.Id = pbkd.PreBuiltKitId
                                     inner join PreBuiltKitStatus pbks on pbk.PreBuiltKitStatusId = pbks.Id
                                     inner join Center c on pbk.CenterId = c.Id
                                     inner join Kit k on pbk.KitId = k.Id
                                     where (@Exact = 1 and CONVERT(nvarchar(30), pbk.PackageSerialNumber) = @Search)
                                        or (@Exact = 0 and (@Search = '' or CHARINDEX(@Search, CONCAT(pbk.PackageSerialNumber, ' ', c.Name, N' · ', pbks.Name) COLLATE Latin1_General_100_CI_AS) > 0))
                                     order by pbk.PackageSerialNumber
                                     offset @Offset rows fetch next @FetchSize rows only
                                     )
                                     select distinct pbk.PackageSerialNumber as PBKSerialNumber, pbks.Name as PBKStatus, c.Name as Center,
                                     b.Number as BundleNumber, pbk.ExpirationDate ExpirationDate,
                                     k.Name as Kit, o.Number as OrderNumber, os.Name as OrderStatus, ot.Name as OrderType,
                                     pbkd.PartNumber as PartNumber
                                     from PreBuiltKit pbk
                                     inner join page p on p.PackageSerialNumber = pbk.PackageSerialNumber
                                     inner join PreBuiltKitDetail pbkd
                                     on pbk.Id = pbkd.PreBuiltKitId
                                     inner join PreBuiltKitStatus pbks
                                     on pbks.Id = pbk.PreBuiltKitStatusId
                                     inner join Center c
                                     on pbk.CenterId = c.Id
                                     inner join Kit k
                                     on pbk.KitId = k.Id
                                     left join Bundle b
                                     on b.Id = pbk.BundleId
                                     left join [Order] o
                                     on pbk.OrderId = o.Id
                                     left join OrderStatus os
                                     on o.OrderStatusId = os.Id
                                     left join OrderType ot
                                     on o.OrderTypeId = ot.id  
                                     order by PBKSerialNumber";

            var rows = await _connection.QueryAsync<PreBuiltKitPathViewModel, OrderLineagePathViewModel, string, (PreBuiltKitPathViewModel Pbk, string PartNumber)>(new CommandDefinition(query, page, cancellationToken: ct),
            (pbk, order, partNumber) =>
            {
                pbk.Order = order != null && order.OrderNumber > 0 ? order : null;
                return (pbk, partNumber);
            }, splitOn: "OrderNumber,PartNumber");


            var result = rows
                   .GroupBy(r => r.Pbk.PBKSerialNumber)
                   .Select(g =>
                   {
                       var pbk = g.First().Pbk;
                       pbk.PartNumbers = g.Select(r => r.PartNumber)
                                          .Where(p => !string.IsNullOrEmpty(p))
                                          .Distinct()
                                          .ToList();
                       return pbk;
                   })
                   .ToList();
            return LineagePage<PreBuiltKitPathViewModel>.From(result);
        }
    }
}
