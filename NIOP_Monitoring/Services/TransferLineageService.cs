using Dapper;
using NIOP_Monitoring.Models;
using System.Data;
using System.Diagnostics.Contracts;

namespace NIOP_Monitoring.Services
{
    public class TransferLineageService
    {
        private readonly IDbConnection _connection;

        public TransferLineageService(IDbConnection connection)
        {
            _connection = connection;
        }

        public async Task<LineagePage<TransferPathViewModel>> GetTransferLineage(LineagePageRequest page, CancellationToken ct)
        {
            const string query = @"with page as (
                                     select distinct t.Number
                                     from Transfer t
                                     inner join TransferStatus ts on ts.Id = t.TransferStatusId
                                     inner join Center fc on t.FromCenterId = fc.Id
                                     inner join Center tc on t.ToCenterId = tc.Id
                                     inner join TransferDetail td on td.TransferId = t.Id
                                     inner join Device d on td.DeviceId = d.Id
                                     inner join DeviceType dt on d.DeviceTypeId = dt.Id
                                     where (@Exact = 1 and CONVERT(nvarchar(30), t.Number) = @Search)
                                        or (@Exact = 0 and (@Search = '' or CHARINDEX(@Search, CONCAT('Transfer #', t.Number, ' ', fc.Name, N' → ', tc.Name, ' . ', ts.Name) COLLATE Latin1_General_100_CI_AS) > 0))
                                     order by t.Number
                                     offset @Offset rows fetch next @FetchSize rows only
                                     )
                                     select t.Number as TransferNumber, ts.Name as TransferStatus, n.Value as Note, fc.Name as FromCenter, tc.Name as ToCenter,
                                     d.SerialNumber as Device, dt.Name as DeviceType from Transfer t
                                     inner join TransferStatus ts
                                     on ts.Id = t.TransferStatusId
                                     inner join Center fc
                                     on t.FromCenterId = fc.Id
                                     inner join Center tc
                                     on t.ToCenterId = tc.Id
                                     inner join TransferDetail td
                                     on td.TransferId = t.Id
                                     inner join Device d
                                     on td.DeviceId = d.Id
                                     inner join DeviceType dt
                                     on d.DeviceTypeId = dt.Id
                                     inner join page p on p.Number = t.Number
                                     left join Note n
                                     on n.Id = t.NoteId
                                     order by t.Number";

            var rows = await _connection.QueryAsync<TransferPathViewModel, DeviceLineagePathViewModel, TransferPathViewModel>(new CommandDefinition(query, page, cancellationToken: ct), (transfer, device) =>
            {
                transfer.Device.Add(device);
                return transfer;
            }, splitOn: "Device");

            var result = rows.GroupBy(t => t.TransferNumber).Select(g =>
            {
                var transfer = g.First();
                transfer.Device = g.SelectMany(t => t.Device).ToList();
                return transfer;
            }).ToList();

            return LineagePage<TransferPathViewModel>.From(result);
        }
    }
}
